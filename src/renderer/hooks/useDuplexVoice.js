import { useEffect, useRef } from 'react';
import { createOpusDuplexCodec, createPcmResampler } from '../lib/ogg-opus';
import { createEchoGuard, createLevelTrack, createPlayout, createPreRoll } from '../lib/duplex-audio';

/**
 * Continuous full-duplex voice engine for Acestes Desktop Buddy.
 *
 * When unmuted on the primary Buddy window:
 *  1. Opens ONE persistent mono microphone stream with hardware/browser AEC
 *     (`echoCancellation: true`) so you can talk and listen simultaneously.
 *  2. Streams 20 ms Ogg-Opus pages continuously to NVIDIA PersonaPlex (`/api/chat`)
 *     and plays incoming PersonaPlex Ogg-Opus audio immediately (~22 ms jitter buffer).
 *  3. Feeds a glitch-free, anti-aliased 16 kHz resampled stream continuously into
 *     one persistent local STT session (Parakeet / Nemotron). Live `draft` text
 *     shows in the notch and pre-captures the screen; finalized `piece` utterances
 *     (decoded whole by Parakeet once Silero VAD cuts a pause) dispatch cleanly to
 *     the agent or live `<user-steer>` without ever stopping the microphone or
 *     slicing half-spoken drafts.
 *  4. For a live omni model (Skydive), plays its speech through a short playout
 *     buffer so a piece that arrives late does not leave a hole in a word, and
 *     keeps the agent's own voice out of the microphone while it plays: what
 *     the speakers put back into the mic is measured against what was played,
 *     so the user talking over it is heard at once (and stops it), while the
 *     agent never hears, transcribes or interrupts itself.
 */

const CAPTURE_RATE = 48000;
const STT_RATE = 16000;
const PROC_SIZE = 1024;
const OPUS_FRAME_SAMPLES = 960; // exact 20 ms at 48 kHz

const BASE_SPEECH_RMS = 0.014;
const SPEECH_MULTIPLIER = 2.4;
const SPEECH_HOLD_MS = 260;
const RECYCLE_IDLE_MS = 15000;
const RECYCLE_PIECES = 12;
// How much of what was said while the speech model was still loading is kept, in seconds: a request, not the minutes before it.
const STT_HOLD_S = 8;
// A recording that could not be opened, or was lost, is tried again after this long.
const STT_RETRY_MS = 5000;
// How long sound hangs in the room, and in the audio device, after it was played.
const ECHO_TAIL_MS = 320;
// After the user talks over the agent, speech that was already on its way to the speakers is dropped for this long.
const STRAGGLER_MS = 300;
// How much of the speakers this microphone hears, learned and kept between sessions.
const ECHO_KEY = 'acestes.duplexEchoCoupling';

function savedEchoGuard() {
    try {
        const value = Number(window.localStorage?.getItem(ECHO_KEY));
        // Started above what was last seen: the volume may have gone up since.
        if (Number.isFinite(value) && value > 0) return { coupling: Math.min(1, Math.max(0.02, value * 2)), calibrated: true };
    } catch { /* storage is off: learn afresh */ }
    return {};
}

function saveEchoGuard(guard) {
    if (!guard?.settled()) return;
    try {
        window.localStorage?.setItem(ECHO_KEY, guard.coupling().toFixed(4));
    } catch { /* nothing to keep it in */ }
}

/**
 * Float32 PCM streaming player for live voice.
 *
 * PersonaPlex sends 20 ms frames in a steady stream, played as they come.
 * A live omni model sends about a second of speech a second, in pieces: those
 * are `buffered`, started a moment late so the next piece is there in time.
 */
function createFloatPlayer(sampleRate = 48000, onLevel = () => {}) {
    const context = new AudioContext({ sampleRate });
    context.resume?.().catch(() => {});
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(context.destination);

    const active = new Set();
    const playout = createPlayout();
    // What the speakers played and when, for telling the user's voice from the agent's own.
    const played = createLevelTrack();
    let nextAt = 0;
    let playingUntil = 0;
    let runStartedMs = 0;
    let closed = false;

    function push(samples, rate = sampleRate, { buffered = false } = {}) {
        if (closed || !samples?.length) return;
        let sum = 0;
        for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
        onLevel(Math.min(1, Math.sqrt(sum / samples.length) * 5));

        const buffer = context.createBuffer(1, samples.length, rate);
        buffer.getChannelData(0).set(samples);
        const src = context.createBufferSource();
        src.buffer = buffer;
        src.connect(gain);

        const now = context.currentTime;
        const nowMs = performance.now();
        let at;
        if (buffered) {
            const slot = playout.schedule(now, buffer.duration);
            at = slot.at;
            if (slot.fresh) runStartedMs = nowMs + (at - now) * 1000;
        } else {
            if (nextAt < now + 0.012) nextAt = now + 0.022;
            if (nextAt > now + 0.3) nextAt = now + 0.025;
            at = nextAt;
            nextAt += buffer.duration;
        }
        src.start(at);
        // When it reaches the speakers, on the clock the microphone frames are read on.
        const heardMs = nowMs + Math.max(0, at - now) * 1000 + (context.outputLatency || 0) * 1000;
        played.add(heardMs, samples, rate);
        const finishMs = heardMs + buffer.duration * 1000 + ECHO_TAIL_MS;
        if (finishMs > playingUntil) playingUntil = finishMs;
        active.add(src);
        src.onended = () => {
            active.delete(src);
            if (active.size === 0) onLevel(0);
        };
    }

    function clear() {
        for (const src of active) {
            try { src.stop(); } catch { /* already ended */ }
        }
        active.clear();
        playout.reset();
        played.cut(performance.now());
        nextAt = 0;
        playingUntil = 0;
        runStartedMs = 0;
        onLevel(0);
    }

    /** Speech is playing, or was a moment ago and is still in the room. */
    function isEchoWindow() {
        return !closed && (active.size > 0 || performance.now() < playingUntil);
    }

    /** How loud the speakers were just now: what an echo in the microphone is measured against. */
    function playedLevel(nowMs) {
        return played.peak(nowMs, ECHO_TAIL_MS + 20);
    }

    /** The first moment of a reply, before the echo canceller has caught up with it. */
    function settling(nowMs) {
        return runStartedMs > 0 && nowMs - runStartedMs < 400;
    }

    function stop() {
        if (closed) return;
        closed = true;
        clear();
        context.close().catch(() => {});
    }

    return { push, clear, isEchoWindow, playedLevel, settling, stop };
}

/** Convert incoming mono 16-bit signed LE PCM bytes into normalized Float32 samples. */
function int16BytesToFloat32(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const count = Math.floor(u8.byteLength / 2);
    const view = new DataView(u8.buffer, u8.byteOffset, count * 2);
    const out = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
        out[i] = view.getInt16(i * 2, true) / 32768;
    }
    return out;
}

export default function useDuplexVoice({
    active,
    primary,
    personaplexActive,
    pcmActive = false,
    liveStt = true,
    meterRef,
}) {
    const personaplexRef = useRef(Boolean(personaplexActive));
    personaplexRef.current = Boolean(personaplexActive);
    const pcmRef = useRef(Boolean(pcmActive));
    pcmRef.current = Boolean(pcmActive);
    const liveSttRef = useRef(Boolean(liveStt));
    liveSttRef.current = Boolean(liveStt);

    useEffect(() => {
        if (!active || !primary) {
            meterRef?.current?.style.setProperty('--level', '0');
            return undefined;
        }

        let cancelled = false;
        let stream = null;
        let context = null;
        let processor = null;
        let codec = null;
        let outPlayer = null;
        let offAudio = null;
        let offDictation = null;

        let opusBuf = new Float32Array(OPUS_FRAME_SAMPLES);
        let opusFill = 0;
        // 16 kHz mono Int16 PCM chunk buffer for Skydive live omni (~32 ms / 512 samples for minimal framing lag).
        const PCM_CHUNK_SAMPLES = 512;
        let pcmBuf = new Int16Array(PCM_CHUNK_SAMPLES);
        let pcmFill = 0;

        let noiseFloor = 0.005;
        let userSpeaking = false;
        let lastVoiceAt = 0;
        let outLevel = 0;
        let meterEased = 0;
        // Tells the user talking over the agent from the agent's own voice in the microphone.
        const guard = createEchoGuard(savedEchoGuard());
        // The microphone while it is held back from the model: half a second, in case it was the user.
        const preRoll = createPreRoll(STT_RATE / 2);
        let dropSpeechUntil = 0;

        let sttId = '';
        let sttOpening = false;
        let sttEarly = [];
        let sttRetryAt = 0;
        let pieceCount = 0;
        let activeDraft = '';

        const setMeter = (micLevel) => {
            const combined = Math.max(micLevel, outLevel * 0.85);
            meterEased = meterEased * 0.65 + combined * 0.35;
            meterRef?.current?.style.setProperty('--level', meterEased.toFixed(3));
        };

        const openContinuousStt = () => {
            if (!liveSttRef.current || sttId || sttOpening || cancelled || Date.now() < sttRetryAt) return;
            sttOpening = true;
            sttEarly = [];
            pieceCount = 0;
            activeDraft = '';
            // These words are acted on: what was said while the model was still
            // loading is let go, all but the last moments of it.
            Promise.resolve(window.api.ai.dictationStart?.({ hold: STT_HOLD_S })).then((opened) => {
                sttOpening = false;
                if (cancelled) {
                    if (opened?.id) window.api.ai.dictationCancel?.(opened.id);
                    return;
                }
                if (!opened?.id) {
                    sttRetryAt = Date.now() + STT_RETRY_MS;
                    return;
                }
                sttId = opened.id;
                for (const chunk of sttEarly) window.api.ai.dictationAudio?.(sttId, chunk);
                sttEarly = [];
            }).catch(() => {
                sttOpening = false;
                sttRetryAt = Date.now() + STT_RETRY_MS;
            });
        };

        const recycleStt = () => {
            if (!sttId) return;
            const old = sttId;
            sttId = '';
            pieceCount = 0;
            activeDraft = '';
            window.api.ai.dictationCancel?.(old);
            openContinuousStt();
        };

        offDictation = window.api.ai.onDictation?.((update) => {
            if (!sttId || !update?.id || update.id !== sttId) return;
            // The recording is gone (the model did not load, or its process stopped):
            // another is opened with the audio that comes next, after a moment.
            if (update.error) {
                sttId = '';
                pieceCount = 0;
                activeDraft = '';
                sttRetryAt = Date.now() + STT_RETRY_MS;
                return;
            }
            // Finalized Parakeet / Nemotron utterance: clean, full-context, punctuated.
            if (update.piece) {
                const cleanPiece = String(update.piece).trim();
                activeDraft = '';
                if (cleanPiece) {
                    pieceCount += 1;
                    window.api.buddy.duplexEvent?.({ type: 'utterance', text: cleanPiece });
                }
                return;
            }
            // Live in-progress draft: display in notch and pre-capture screen, never commit half-words.
            if (typeof update.draft === 'string') {
                const draft = update.draft.trim();
                activeDraft = draft;
                if (draft) window.api.buddy.duplexEvent?.({ type: 'interim', text: draft });
            }
        });

        const begin = async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        channelCount: 1,
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true,
                    },
                });
            } catch (error) {
                if (!cancelled) {
                    window.api.buddy.duplexEvent?.({
                        type: 'error',
                        message: error?.name === 'NotAllowedError'
                            ? 'Microphone access was denied.'
                            : 'No microphone found.',
                    });
                }
                return;
            }

            if (cancelled) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }

            context = new AudioContext({ sampleRate: CAPTURE_RATE });
            context.resume?.().catch(() => {});
            const actualRate = context.sampleRate || CAPTURE_RATE;
            const resampler = createPcmResampler(actualRate, STT_RATE);

            outPlayer = createFloatPlayer(actualRate, (lvl) => { outLevel = lvl; });
            codec = createOpusDuplexCodec({
                sampleRate: actualRate,
                onEncodedPage: (page, isHeader) => {
                    if (!cancelled && personaplexRef.current) {
                        window.api.buddy.duplexAudio?.(page, isHeader);
                    }
                },
                onDecodedAudio: (samples, rate) => {
                    if (!cancelled) outPlayer?.push(samples, rate);
                },
                onError: () => {
                    // Non-fatal codec notice.
                },
            });
            codec.start();

            offAudio = window.api.buddy.onDuplexAudio?.((message) => {
                if (cancelled) return;
                if (message?.clear) {
                    outPlayer?.clear();
                    return;
                }
                if (message?.pcm) {
                    if (performance.now() < dropSpeechUntil) return;
                    const floats = int16BytesToFloat32(message.pcm);
                    // Live omni speech comes a piece at a time, each about as long as it took to make.
                    if (floats.length > 0) outPlayer?.push(floats, Number(message.rate) || 24000, { buffered: true });
                    return;
                }
                if (message?.chunk) {
                    const bytes = message.chunk instanceof Uint8Array
                        ? message.chunk
                        : new Uint8Array(message.chunk);
                    codec?.decodeOgg(bytes);
                }
            });

            openContinuousStt();

            /** 16 kHz samples to the live omni model, in 32 ms Int16 chunks; `silent` sends their length in zeros. */
            const sendPcm = (samples, silent = false) => {
                for (let i = 0; i < samples.length; i += 1) {
                    if (silent) {
                        pcmBuf[pcmFill] = 0;
                    } else {
                        const s = Math.max(-1, Math.min(1, samples[i]));
                        pcmBuf[pcmFill] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
                    }
                    pcmFill += 1;
                    if (pcmFill === PCM_CHUNK_SAMPLES) {
                        window.api.buddy.duplexPcm?.(new Uint8Array(pcmBuf.buffer.slice(0)), STT_RATE);
                        pcmFill = 0;
                    }
                }
            };

            /** The same samples to local speech recognition. */
            const sendStt = (samples) => {
                if (sttId) window.api.ai.dictationAudio?.(sttId, samples);
                else if (sttOpening && sttEarly.length < 60) sttEarly.push(samples);
            };

            const source = context.createMediaStreamSource(stream);
            processor = context.createScriptProcessor(PROC_SIZE, 1, 1);

            processor.onaudioprocess = (event) => {
                if (cancelled) return;
                const input = event.inputBuffer.getChannelData(0);

                // 1. Stream 20 ms Ogg-Opus frames non-stop to NVIDIA PersonaPlex.
                if (personaplexRef.current && codec?.supported) {
                    let read = 0;
                    while (read < input.length) {
                        const take = Math.min(OPUS_FRAME_SAMPLES - opusFill, input.length - read);
                        opusBuf.set(input.subarray(read, read + take), opusFill);
                        opusFill += take;
                        read += take;
                        if (opusFill === OPUS_FRAME_SAMPLES) {
                            codec.encodePcm(opusBuf);
                            opusBuf = new Float32Array(OPUS_FRAME_SAMPLES);
                            opusFill = 0;
                        }
                    }
                }

                // 2. Measure live mic level for notch glow, echo gate, and speech indicator.
                let sum = 0;
                for (let i = 0; i < input.length; i += 1) sum += input[i] * input[i];
                const rms = Math.sqrt(sum / input.length);
                // While the agent's speech is playing, some of it comes back in at the microphone.
                // The browser's echo canceller takes most of it out; what is left is held back
                // from the model and from speech recognition, unless it is too loud to be an
                // echo of what was just played: then it is the user, and they have the floor.
                const nowMs = performance.now();
                let echoGated = false;
                let bargedIn = false;
                if (pcmRef.current && outPlayer) {
                    if (outPlayer.isEchoWindow()) {
                        const heard = guard.frame(rms, outPlayer.playedLevel(nowMs), noiseFloor, outPlayer.settling(nowMs));
                        if (heard.barge) {
                            bargedIn = true;
                            // What was already on its way here when the user spoke is not played after all.
                            dropSpeechUntil = nowMs + STRAGGLER_MS;
                            outPlayer.clear();
                            // Sent before the words themselves, so the model is listening when they arrive.
                            window.api.buddy.duplexEvent?.({ type: 'barge-in' });
                        } else {
                            echoGated = true;
                        }
                    } else {
                        guard.idle();
                        // If that "user" fell silent the moment the speakers did, it was the agent's own
                        // voice: the guard has now learned how loud that gets, which is worth keeping.
                        if (guard.after(rms, noiseFloor)) saveEchoGuard(guard);
                    }
                }
                setMeter(echoGated ? 0 : Math.min(1, rms * 6.5));

                // 3. Stream clean, glitch-free, anti-aliased 16 kHz PCM into Skydive live omni AND/OR Parakeet.
                const pcm16 = resampler.push(input);
                // The start of what the user said over the agent was held back with the echo: it goes first.
                const earlier = bargedIn ? preRoll.take() : null;
                if (pcm16.length > 0) {
                    if (echoGated) preRoll.push(pcm16);
                    else if (!bargedIn) preRoll.clear();
                }
                if (pcmRef.current && pcm16.length > 0) {
                    if (earlier) for (const chunk of earlier) sendPcm(chunk);
                    sendPcm(pcm16, echoGated);
                }
                if (liveSttRef.current && pcm16.length > 0) {
                    if (!sttId && !sttOpening) openContinuousStt();
                    if (earlier) for (const chunk of earlier) sendStt(chunk);
                    // Silence of the same length keeps the recogniser's clock, and its pauses, true.
                    sendStt(echoGated ? new Float32Array(pcm16.length) : pcm16);
                } else if (!liveSttRef.current && sttId) {
                    const old = sttId;
                    sttId = '';
                    window.api.ai.dictationCancel?.(old);
                }

                const now = Date.now();
                const threshold = Math.max(BASE_SPEECH_RMS, noiseFloor * SPEECH_MULTIPLIER);
                if (!echoGated && rms >= threshold) {
                    lastVoiceAt = now;
                    if (!userSpeaking) {
                        userSpeaking = true;
                        window.api.buddy.duplexEvent?.({ type: 'speech-start' });
                    }
                } else {
                    if (!userSpeaking && !echoGated) noiseFloor = noiseFloor * 0.96 + rms * 0.04;
                    if (userSpeaking && now - lastVoiceAt >= SPEECH_HOLD_MS) {
                        userSpeaking = false;
                        window.api.buddy.duplexEvent?.({ type: 'speech-end' });
                    }
                    // Recycle worker buffer only after a long quiet spell with no active draft.
                    if (!userSpeaking && !activeDraft && pieceCount >= RECYCLE_PIECES && now - lastVoiceAt >= RECYCLE_IDLE_MS) {
                        recycleStt();
                    }
                }
            };

            const silencer = context.createGain();
            silencer.gain.value = 0;
            source.connect(processor);
            processor.connect(silencer);
            silencer.connect(context.destination);

            window.api.buddy.duplexEvent?.({ type: 'ready' });
        };

        begin();

        return () => {
            cancelled = true;
            offAudio?.();
            offDictation?.();
            if (sttId) window.api.ai.dictationCancel?.(sttId);
            sttId = '';
            saveEchoGuard(guard);
            if (processor) processor.onaudioprocess = null;
            stream?.getTracks().forEach(track => track.stop());
            context?.close().catch(() => {});
            codec?.close();
            outPlayer?.stop();
            meterRef?.current?.style.setProperty('--level', '0');
        };
    }, [active, primary, meterRef]);
}
