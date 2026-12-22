import { useEffect, useRef } from 'react';
import { createOpusDuplexCodec } from '../lib/ogg-opus';

/**
 * Continuous full-duplex voice engine for Acestes Desktop Buddy.
 *
 * When unmuted on the primary Buddy window:
 *  1. Opens one persistent 48 kHz mono microphone stream with hardware/browser
 *     AEC (`echoCancellation: true`) so you can talk while Buddy speaks.
 *  2. Streams 20 ms Ogg-Opus pages directly to NVIDIA PersonaPlex (via main's
 *     `/api/chat` WebSocket) AND plays incoming PersonaPlex Ogg-Opus audio
 *     chunks immediately through Web Audio with ~25 ms latency.
 *  3. Simultaneously runs a low-latency energy VAD + 3:1 downsampled (16 kHz)
 *     local streaming STT (Parakeet / Nemotron) so every spoken instruction is
 *     dispatched to the agent (or steers a running computer-use turn!) without
 *     ever stopping the microphone or pressing a key.
 *  4. Detects speech onset (barge-in) immediately to duck/interrupt fallback
 *     TTS so you can always talk over Buddy naturally.
 */

const CAPTURE_RATE = 48000;
const STT_RATE = 16000;
const DECIMATE = 3; // 48000 / 16000 = 3 exact
const PROC_SIZE = 1024; // ~21.3 ms at 48 kHz
const OPUS_FRAME_SAMPLES = 960; // exact 20 ms at 48 kHz

// Adaptive VAD thresholds
const BASE_SPEECH_RMS = 0.016;
const SPEECH_MULTIPLIER = 2.6;
const SILENCE_MS = 580;
const MIN_SPEECH_MS = 160;
const MAX_UTTERANCE_MS = 14000;
const PREROLL_CHUNKS = 14; // ~300 ms pre-roll so initial syllables are never clipped

/** Fast 3:1 boxcar decimator from 48 kHz mono Float32Array to 16 kHz mono Float32Array. */
function downsample48To16(input) {
    const outLen = Math.floor(input.length / DECIMATE);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
        const j = i * DECIMATE;
        out[i] = (input[j] + input[j + 1] + input[j + 2]) / 3;
    }
    return out;
}

/** Low-latency Float32 PCM streaming player for PersonaPlex decoded audio. */
function createFloatPlayer(sampleRate = 48000, onLevel = () => {}) {
    const context = new AudioContext({ sampleRate });
    context.resume?.().catch(() => {});
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(context.destination);

    const active = new Set();
    let nextAt = 0;
    let closed = false;

    function push(samples, rate = sampleRate) {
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
        if (nextAt < now + 0.012) nextAt = now + 0.025;
        // Clamp runaway drift if audio lagged behind.
        if (nextAt > now + 0.35) nextAt = now + 0.03;
        src.start(nextAt);
        nextAt += buffer.duration;
        active.add(src);
        src.onended = () => {
            active.delete(src);
            if (active.size === 0) onLevel(0);
        };
    }

    function duck(muted) {
        if (closed) return;
        try {
            gain.gain.setTargetAtTime(muted ? 0.18 : 1, context.currentTime, 0.03);
        } catch {
            gain.gain.value = muted ? 0.18 : 1;
        }
    }

    function stop() {
        if (closed) return;
        closed = true;
        for (const src of active) {
            try { src.stop(); } catch { /* already ended */ }
        }
        active.clear();
        onLevel(0);
        context.close().catch(() => {});
    }

    return { push, duck, stop };
}

export default function useDuplexVoice({
    active,
    primary,
    personaplexActive,
    liveStt = true,
    meterRef,
}) {
    const personaplexRef = useRef(Boolean(personaplexActive));
    personaplexRef.current = Boolean(personaplexActive);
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

        // 20 ms Opus encoder accumulator (960 samples @ 48 kHz)
        let opusBuf = new Float32Array(OPUS_FRAME_SAMPLES);
        let opusFill = 0;

        // Adaptive VAD + streaming STT utterance state
        let noiseFloor = 0.005;
        let speaking = false;
        let speechStartedAt = 0;
        let lastVoiceAt = 0;
        let outLevel = 0;
        let meterEased = 0;
        const preRoll = [];
        let stt = null; // { id, early: Float32Array[], heard: '', opening: Promise, finishing: false }

        const setMeter = (micLevel) => {
            const combined = Math.max(micLevel, outLevel * 0.85);
            meterEased = meterEased * 0.65 + combined * 0.35;
            meterRef?.current?.style.setProperty('--level', meterEased.toFixed(3));
        };

        const openUtterance = () => {
            if (!liveSttRef.current || stt) return;
            const current = {
                id: '',
                early: [...preRoll],
                heard: '',
                finishing: false,
            };
            stt = current;
            Promise.resolve(window.api.ai.dictationStart?.()).then((opened) => {
                if (cancelled || stt !== current) {
                    if (opened?.id) window.api.ai.dictationCancel?.(opened.id);
                    return;
                }
                if (!opened?.id) {
                    stt = null;
                    return;
                }
                current.id = opened.id;
                for (const chunk of current.early) window.api.ai.dictationAudio?.(opened.id, chunk);
                current.early = [];
                if (current.finishing) finishUtterance(current);
            }).catch(() => {
                if (stt === current) stt = null;
            });
        };

        const finishUtterance = (target = stt) => {
            if (!target) return;
            target.finishing = true;
            if (!target.id) return;
            if (stt === target) stt = null;
            const id = target.id;
            const fallbackHeard = target.heard;
            Promise.resolve(window.api.ai.dictationStop?.(id)).then((result) => {
                if (cancelled) return;
                const finalText = String(result?.text || fallbackHeard || '').trim();
                if (finalText) {
                    window.api.buddy.duplexEvent?.({ type: 'utterance', text: finalText });
                } else {
                    window.api.buddy.duplexEvent?.({ type: 'speech-end' });
                }
            }).catch(() => {
                if (fallbackHeard && !cancelled) {
                    window.api.buddy.duplexEvent?.({ type: 'utterance', text: fallbackHeard });
                }
            });
        };

        offDictation = window.api.ai.onDictation?.((update) => {
            if (!stt || !update?.id || update.id !== stt.id) return;
            if (update.error) return;
            const text = String(update.text || '').trim();
            if (text && text !== stt.heard) {
                stt.heard = text;
                window.api.buddy.duplexEvent?.({ type: 'interim', text });
            }
        });

        const begin = async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        channelCount: 1,
                        sampleRate: CAPTURE_RATE,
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

            outPlayer = createFloatPlayer(CAPTURE_RATE, (lvl) => { outLevel = lvl; });
            codec = createOpusDuplexCodec({
                sampleRate: CAPTURE_RATE,
                onEncodedPage: (page, isHeader) => {
                    if (!cancelled && personaplexRef.current) {
                        window.api.buddy.duplexAudio?.(page, isHeader);
                    }
                },
                onDecodedAudio: (samples, rate) => {
                    if (!cancelled) outPlayer?.push(samples, rate);
                },
                onError: () => {
                    // Codec warnings are non-fatal; STT duplex path continues uninterrupted.
                },
            });
            codec.start();

            offAudio = window.api.buddy.onDuplexAudio?.((message) => {
                if (cancelled) return;
                if (message?.chunk) {
                    const bytes = message.chunk instanceof Uint8Array
                        ? message.chunk
                        : new Uint8Array(message.chunk);
                    codec?.decodeOgg(bytes);
                }
            });

            context = new AudioContext({ sampleRate: CAPTURE_RATE });
            context.resume?.().catch(() => {});
            const source = context.createMediaStreamSource(stream);
            processor = context.createScriptProcessor(PROC_SIZE, 1, 1);

            processor.onaudioprocess = (event) => {
                if (cancelled) return;
                const input = event.inputBuffer.getChannelData(0);

                // 1. Stream 20 ms frames to PersonaPlex Opus encoder (continuous full-duplex).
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

                // 2. Measure mic RMS for meter + adaptive VAD.
                let sum = 0;
                for (let i = 0; i < input.length; i += 1) sum += input[i] * input[i];
                const rms = Math.sqrt(sum / input.length);
                const level = Math.min(1, rms * 6.5);
                setMeter(level);

                // 3. Downsample to 16 kHz for local streaming STT & command dispatch.
                const pcm16 = downsample48To16(input);
                preRoll.push(pcm16);
                if (preRoll.length > PREROLL_CHUNKS) preRoll.shift();

                const now = Date.now();
                const threshold = Math.max(BASE_SPEECH_RMS, noiseFloor * SPEECH_MULTIPLIER);

                if (rms >= threshold) {
                    lastVoiceAt = now;
                    if (!speaking) {
                        speaking = true;
                        speechStartedAt = now;
                        window.api.buddy.duplexEvent?.({ type: 'speech-start' });
                        openUtterance();
                    }
                } else if (!speaking) {
                    // Slowly adapt background noise floor during quiet moments.
                    noiseFloor = noiseFloor * 0.96 + rms * 0.04;
                }

                if (stt && !stt.finishing) {
                    if (stt.id) window.api.ai.dictationAudio?.(stt.id, pcm16);
                    else stt.early.push(pcm16);
                }

                if (speaking) {
                    const silentFor = now - lastVoiceAt;
                    const spokeFor = now - speechStartedAt;
                    if (silentFor >= SILENCE_MS || spokeFor >= MAX_UTTERANCE_MS) {
                        speaking = false;
                        if (spokeFor >= MIN_SPEECH_MS && stt) {
                            finishUtterance(stt);
                        } else if (stt) {
                            const dropped = stt;
                            stt = null;
                            if (dropped.id) window.api.ai.dictationCancel?.(dropped.id);
                            window.api.buddy.duplexEvent?.({ type: 'speech-end' });
                        } else {
                            window.api.buddy.duplexEvent?.({ type: 'speech-end' });
                        }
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
            if (stt?.id) window.api.ai.dictationCancel?.(stt.id);
            stt = null;
            if (processor) processor.onaudioprocess = null;
            stream?.getTracks().forEach(track => track.stop());
            context?.close().catch(() => {});
            codec?.close();
            outPlayer?.stop();
            meterRef?.current?.style.setProperty('--level', '0');
        };
    }, [active, primary, meterRef]);
}
