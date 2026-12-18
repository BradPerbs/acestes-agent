import { useEffect, useRef } from 'react';
import { createOpusDuplexCodec, createPcmResampler } from '../lib/ogg-opus';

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

/** Low-latency Float32 PCM streaming player for PersonaPlex decoded audio. */
function createFloatPlayer(sampleRate = 48000, onLevel = () => {}) {
    const context = new AudioContext({ sampleRate });
    context.resume?.().catch(() => {});
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(context.destination);

    const active = new Set();
    let nextAt = 0;
    let playingUntil = 0;
    let closed = false;

    function push(samples, rate = sampleRate, maxLeadSec = 0.3) {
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
        if (nextAt < now + 0.012) nextAt = now + 0.022;
        if (nextAt > now + maxLeadSec) nextAt = now + 0.025;
        src.start(nextAt);
        nextAt += buffer.duration;
        // Track playback window + 320ms room-echo tail so WebAudio playback never loops back into the mic.
        const finishMs = performance.now() + Math.max(0, nextAt - now) * 1000 + 320;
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
        nextAt = 0;
        playingUntil = 0;
        onLevel(0);
    }

    function isEchoWindow() {
        return !closed && (active.size > 0 || performance.now() < playingUntil);
    }

    function stop() {
        if (closed) return;
        closed = true;
        clear();
        context.close().catch(() => {});
    }

    return { push, clear, isEchoWindow, stop };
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
        let bargeFrames = 0;

        let sttId = '';
        let sttOpening = false;
        let sttEarly = [];
        let pieceCount = 0;
        let activeDraft = '';

        const setMeter = (micLevel) => {
            const combined = Math.max(micLevel, outLevel * 0.85);
            meterEased = meterEased * 0.65 + combined * 0.35;
            meterRef?.current?.style.setProperty('--level', meterEased.toFixed(3));
        };

        const openContinuousStt = () => {
            if (!liveSttRef.current || sttId || sttOpening || cancelled) return;
            sttOpening = true;
            sttEarly = [];
            pieceCount = 0;
            activeDraft = '';
            Promise.resolve(window.api.ai.dictationStart?.()).then((opened) => {
                sttOpening = false;
                if (cancelled) {
                    if (opened?.id) window.api.ai.dictationCancel?.(opened.id);
                    return;
                }
                if (!opened?.id) return;
                sttId = opened.id;
                for (const chunk of sttEarly) window.api.ai.dictationAudio?.(sttId, chunk);
                sttEarly = [];
            }).catch(() => {
                sttOpening = false;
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
            if (!sttId || !update?.id || update.id !== sttId || update.error) return;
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
                    const floats = int16BytesToFloat32(message.pcm);
                    // Live omni PCM arrives in ~0.5-1.5s chunks: allow up to 4.0s queue lead
                    // so consecutive chunks play back-to-back instead of overlapping on top of each other.
                    if (floats.length > 0) outPlayer?.push(floats, Number(message.rate) || 24000, 4.0);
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
                // Chromium/Electron WebRTC AEC does not cancel AudioContext.destination playback on Windows speakers.
                // Gate laptop speaker echo (typically 0.03-0.08 RMS) while still allowing strong close-mic barge-in.
                let echoGated = false;
                if (pcmRef.current && outPlayer?.isEchoWindow?.()) {
                    if (rms >= 0.115) {
                        bargeFrames += 1;
                        if (bargeFrames >= 3) {
                            outPlayer.clear();
                            bargeFrames = 0;
                        }
                    } else {
                        bargeFrames = 0;
                        echoGated = true;
                    }
                } else {
                    bargeFrames = 0;
                }
                setMeter(echoGated ? 0 : Math.min(1, rms * 6.5));

                // 3. Stream clean, glitch-free, anti-aliased 16 kHz PCM into Skydive live omni AND/OR Parakeet.
                const pcm16 = resampler.push(input);
                if (pcmRef.current && pcm16.length > 0) {
                    for (let i = 0; i < pcm16.length; i += 1) {
                        if (echoGated) {
                            pcmBuf[pcmFill] = 0;
                        } else {
                            const s = Math.max(-1, Math.min(1, pcm16[i]));
                            pcmBuf[pcmFill] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
                        }
                        pcmFill += 1;
                        if (pcmFill === PCM_CHUNK_SAMPLES) {
                            window.api.buddy.duplexPcm?.(new Uint8Array(pcmBuf.buffer.slice(0)), STT_RATE);
                            pcmFill = 0;
                        }
                    }
                }
                if (liveSttRef.current && pcm16.length > 0) {
                    if (!sttId && !sttOpening) openContinuousStt();
                    if (sttId) window.api.ai.dictationAudio?.(sttId, pcm16);
                    else if (sttOpening && sttEarly.length < 60) sttEarly.push(pcm16);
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
            if (processor) processor.onaudioprocess = null;
            stream?.getTracks().forEach(track => track.stop());
            context?.close().catch(() => {});
            codec?.close();
            outPlayer?.stop();
            meterRef?.current?.style.setProperty('--level', '0');
        };
    }, [active, primary, meterRef]);
}
