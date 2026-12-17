import { useEffect, useRef } from 'react';
import { createOpusDuplexCodec } from '../lib/ogg-opus';

/**
 * Continuous full-duplex voice engine for Acestes Desktop Buddy.
 *
 * When unmuted on the primary Buddy window:
 *  1. Opens ONE persistent 48 kHz mono microphone stream with hardware/browser
 *     AEC (`echoCancellation: true`) so you can speak and hear simultaneously.
 *  2. Streams 20 ms Ogg-Opus pages continuously to NVIDIA PersonaPlex (`/api/chat`)
 *     and plays incoming PersonaPlex Ogg-Opus audio immediately through Web Audio
 *     (~25 ms jitter buffer) with zero TTS API calls.
 *  3. Keeps ONE persistent local streaming STT session open continuously on the
 *     3:1 downsampled 16 kHz stream (no start/stop turn cycling!). New clauses
 *     dispatch straight to the agent / live steer after a brief 240 ms stability
 *     beat (or immediately on sentence boundary / long stream), without ever
 *     blocking on `dictationStop()` or stopping the microphone.
 */

const CAPTURE_RATE = 48000;
const DECIMATE = 3; // 48000 / 16000 = 3 exact
const PROC_SIZE = 1024; // ~21.3 ms at 48 kHz
const OPUS_FRAME_SAMPLES = 960; // exact 20 ms at 48 kHz

// Live speech activity & continuous clause commit timing
const BASE_SPEECH_RMS = 0.016;
const SPEECH_MULTIPLIER = 2.5;
const SPEECH_HOLD_MS = 260;
const CLAUSE_STABLE_MS = 240;
const CONTINUOUS_WORDS_FLUSH = 12;
const RECYCLE_IDLE_MS = 3200;
const RECYCLE_CHARS = 360;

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
        if (nextAt < now + 0.012) nextAt = now + 0.022;
        if (nextAt > now + 0.3) nextAt = now + 0.025;
        src.start(nextAt);
        nextAt += buffer.duration;
        active.add(src);
        src.onended = () => {
            active.delete(src);
            if (active.size === 0) onLevel(0);
        };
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

    return { push, stop };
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

        // Adaptive voice activity + continuous streaming STT cursor
        let noiseFloor = 0.005;
        let userSpeaking = false;
        let lastVoiceAt = 0;
        let outLevel = 0;
        let meterEased = 0;

        let sttId = '';
        let sttOpening = false;
        let sttEarly = [];
        let fullTranscript = '';
        let committedLen = 0;
        let clauseTimer = 0;

        const setMeter = (micLevel) => {
            const combined = Math.max(micLevel, outLevel * 0.85);
            meterEased = meterEased * 0.65 + combined * 0.35;
            meterRef?.current?.style.setProperty('--level', meterEased.toFixed(3));
        };

        const openContinuousStt = () => {
            if (!liveSttRef.current || sttId || sttOpening || cancelled) return;
            sttOpening = true;
            sttEarly = [];
            fullTranscript = '';
            committedLen = 0;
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
            fullTranscript = '';
            committedLen = 0;
            window.api.ai.dictationCancel?.(old);
            openContinuousStt();
        };

        const commitDelta = () => {
            clearTimeout(clauseTimer);
            clauseTimer = 0;
            if (cancelled) return;
            const delta = fullTranscript.slice(committedLen).trim();
            if (!delta) return;
            committedLen = fullTranscript.length;
            window.api.buddy.duplexEvent?.({ type: 'utterance', text: delta });
        };

        offDictation = window.api.ai.onDictation?.((update) => {
            if (!sttId || !update?.id || update.id !== sttId || update.error) return;
            const text = String(update.text || '');
            if (!text || text === fullTranscript) return;
            // If the recognizer revised earlier text shorter than committedLen, realign safely.
            if (text.length < committedLen) committedLen = text.length;
            fullTranscript = text;
            const delta = fullTranscript.slice(committedLen).trim();
            if (!delta) return;

            window.api.buddy.duplexEvent?.({ type: 'interim', text: delta });

            const wordCount = delta.split(/\s+/).filter(Boolean).length;
            const endedSentence = /[.!?]$/.test(delta) && wordCount >= 2;
            clearTimeout(clauseTimer);
            if (endedSentence || wordCount >= CONTINUOUS_WORDS_FLUSH) {
                commitDelta();
            } else {
                clauseTimer = setTimeout(commitDelta, CLAUSE_STABLE_MS);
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
                    // Non-fatal codec notice.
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

            // Open ONE continuous streaming STT session immediately so there is zero turn-start lag.
            openContinuousStt();

            context = new AudioContext({ sampleRate: CAPTURE_RATE });
            context.resume?.().catch(() => {});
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

                // 2. Measure live mic energy for indicator & speech-state tracking.
                let sum = 0;
                for (let i = 0; i < input.length; i += 1) sum += input[i] * input[i];
                const rms = Math.sqrt(sum / input.length);
                setMeter(Math.min(1, rms * 6.5));

                // 3. Stream 16 kHz audio continuously into the open STT worker.
                const pcm16 = downsample48To16(input);
                if (liveSttRef.current) {
                    if (sttId) window.api.ai.dictationAudio?.(sttId, pcm16);
                    else if (sttOpening && sttEarly.length < 40) sttEarly.push(pcm16);
                }

                const now = Date.now();
                const threshold = Math.max(BASE_SPEECH_RMS, noiseFloor * SPEECH_MULTIPLIER);
                if (rms >= threshold) {
                    lastVoiceAt = now;
                    if (!userSpeaking) {
                        userSpeaking = true;
                        window.api.buddy.duplexEvent?.({ type: 'speech-start' });
                    }
                } else {
                    if (!userSpeaking) noiseFloor = noiseFloor * 0.96 + rms * 0.04;
                    if (userSpeaking && now - lastVoiceAt >= SPEECH_HOLD_MS) {
                        userSpeaking = false;
                        window.api.buddy.duplexEvent?.({ type: 'speech-end' });
                        // Commit any trailing clause immediately when the voice drops.
                        if (fullTranscript.length > committedLen) commitDelta();
                    }
                    // Quietly recycle long accumulated STT buffer only during silence.
                    if (!userSpeaking && fullTranscript.length >= RECYCLE_CHARS && fullTranscript.length === committedLen && now - lastVoiceAt >= RECYCLE_IDLE_MS) {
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
            clearTimeout(clauseTimer);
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
