/**
 * Pure-JS Ogg-Opus container muxer/demuxer + WebCodecs Opus streaming bridge.
 *
 * NVIDIA PersonaPlex (`moshi.server /api/chat`) exchanges Ogg-encapsulated Opus
 * streams over binary WebSocket `0x01` frames. Electron's Chromium runtime ships
 * native WebCodecs (`AudioEncoder` / `AudioDecoder` with Opus), so wrapping raw
 * Opus packets in standard RFC 3533 / RFC 7845 `OggS` pages gives native,
 * zero-dependency, offline-safe full-duplex audio with ~20 ms framing.
 */

// Standard Ogg CRC-32 lookup table (polynomial 0x04C11DB7, MSB-first, no final XOR).
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
    let r = i << 24;
    for (let j = 0; j < 8; j += 1) {
        r = (r & 0x80000000) ? ((r << 1) ^ 0x04c11db7) : (r << 1);
    }
    CRC_TABLE[i] = r >>> 0;
}

/**
 * Stateful, glitch-free streaming resampler from arbitrary `inputRate` to `outputRate` (default 16 kHz).
 *
 * Carries exact leftover samples / fractional phase across callbacks so no samples
 * are ever dropped at non-multiple callback sizes (like 1024 at 48 kHz -> 16 kHz).
 * For exact 3:1 (48 kHz -> 16 kHz), applies a 5-tap low-pass anti-aliasing FIR
 * kernel `[0.1, 0.2, 0.4, 0.2, 0.1]` before decimation.
 */
export function createPcmResampler(inputRate = 48000, outputRate = 16000) {
    if (inputRate === outputRate) {
        return {
            push: (chunk) => new Float32Array(chunk),
            reset: () => {},
        };
    }

    if (inputRate === outputRate * 3) {
        let carry = new Float32Array(0);
        return {
            push: (chunk) => {
                const buf = new Float32Array(carry.length + chunk.length);
                buf.set(carry, 0);
                buf.set(chunk, carry.length);
                if (buf.length < 5) {
                    carry = buf;
                    return new Float32Array(0);
                }
                const outCount = Math.floor((buf.length - 4) / 3);
                const out = new Float32Array(outCount);
                for (let i = 0; i < outCount; i += 1) {
                    const c = 2 + i * 3;
                    out[i] = 0.1 * buf[c - 2] + 0.2 * buf[c - 1] + 0.4 * buf[c] + 0.2 * buf[c + 1] + 0.1 * buf[c + 2];
                }
                carry = buf.slice(outCount * 3);
                return out;
            },
            reset: () => { carry = new Float32Array(0); },
        };
    }

    const step = inputRate / outputRate;
    let phase = 0;
    let prev = 0;
    let hasPrev = false;

    return {
        push: (chunk) => {
            if (!chunk.length) return new Float32Array(0);
            const buf = hasPrev ? new Float32Array(chunk.length + 1) : chunk;
            if (hasPrev) {
                buf[0] = prev;
                buf.set(chunk, 1);
            }
            const maxIdx = buf.length - 1;
            const out = [];
            while (phase < maxIdx) {
                const i0 = Math.floor(phase);
                const frac = phase - i0;
                out.push(buf[i0] + (buf[i0 + 1] - buf[i0]) * frac);
                phase += step;
            }
            phase -= maxIdx;
            prev = buf[maxIdx];
            hasPrev = true;
            return Float32Array.from(out);
        },
        reset: () => {
            phase = 0;
            prev = 0;
            hasPrev = false;
        },
    };
}

export function oggCrc32(bytes) {
    let crc = 0;
    for (let i = 0; i < bytes.length; i += 1) {
        crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
    }
    return crc >>> 0;
}

/** Build an RFC 7845 OpusHead identification header packet (19 bytes). */
export function buildOpusHead({ channels = 1, preSkip = 312, sampleRate = 48000 } = {}) {
    const buf = new Uint8Array(19);
    const view = new DataView(buf.buffer);
    // "OpusHead"
    buf.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0);
    buf[8] = 1; // version
    buf[9] = channels & 0xff;
    view.setUint16(10, preSkip & 0xffff, true);
    view.setUint32(12, sampleRate >>> 0, true);
    view.setInt16(16, 0, true); // output gain
    buf[18] = 0; // channel mapping family 0
    return buf;
}

/** Build an RFC 7845 OpusTags comment header packet. */
export function buildOpusTags(vendor = 'acestes-buddy') {
    const encoder = new TextEncoder();
    const vendorBytes = encoder.encode(vendor);
    const buf = new Uint8Array(8 + 4 + vendorBytes.length + 4);
    const view = new DataView(buf.buffer);
    // "OpusTags"
    buf.set([0x4f, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73], 0);
    view.setUint32(8, vendorBytes.length, true);
    buf.set(vendorBytes, 12);
    view.setUint32(12 + vendorBytes.length, 0, true); // 0 user comments
    return buf;
}

/**
 * Wrap one complete packet in a single RFC 3533 Ogg page with valid CRC-32.
 * Supports packets of any size using 255-byte lacing segments.
 */
export function buildOggPage({
    payload,
    headerType = 0x00,
    granulePosition = 0,
    serial = 0x41434553,
    sequence = 0,
}) {
    const data = payload instanceof Uint8Array ? payload : new Uint8Array(payload);
    const segments = [];
    let remaining = data.length;
    while (remaining >= 255) {
        segments.push(255);
        remaining -= 255;
    }
    segments.push(remaining);

    const headerLen = 27 + segments.length;
    const page = new Uint8Array(headerLen + data.length);
    const view = new DataView(page.buffer);

    // "OggS" capture pattern
    page.set([0x4f, 0x67, 0x67, 0x53], 0);
    page[4] = 0; // stream_structure_version
    page[5] = headerType & 0xff;
    // 64-bit little-endian granule position
    const low = granulePosition >>> 0;
    const high = Math.floor(granulePosition / 0x100000000) >>> 0;
    view.setUint32(6, low, true);
    view.setUint32(10, high, true);
    view.setUint32(14, serial >>> 0, true);
    view.setUint32(18, sequence >>> 0, true);
    view.setUint32(22, 0, true); // CRC placeholder
    page[26] = segments.length & 0xff;
    for (let i = 0; i < segments.length; i += 1) page[27 + i] = segments[i];
    page.set(data, headerLen);

    view.setUint32(22, oggCrc32(page), true);
    return page;
}

const isPrefix = (bytes, ascii) => {
    if (bytes.length < ascii.length) return false;
    for (let i = 0; i < ascii.length; i += 1) {
        if (bytes[i] !== ascii.charCodeAt(i)) return false;
    }
    return true;
};

/**
 * Incremental streaming Ogg-Opus demuxer.
 *
 * Feeds arbitrary byte chunks (e.g., from PersonaPlex `0x01` WebSocket frames),
 * synchronizes on `OggS`, reassembles laced packets across segments/pages,
 * skips `OpusHead` / `OpusTags` metadata headers (reporting header info via
 * `onHeader`), and delivers raw Opus packets to `onPacket(Uint8Array)`.
 */
export function createOggPageParser({ onPacket = () => {}, onHeader = () => {} } = {}) {
    let buf = new Uint8Array(0);
    let pendingParts = [];

    const append = (chunk) => {
        const next = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        if (!next.length) return;
        if (!buf.length) {
            buf = next;
        } else {
            const joined = new Uint8Array(buf.length + next.length);
            joined.set(buf, 0);
            joined.set(next, buf.length);
            buf = joined;
        }

        while (buf.length >= 27) {
            // Scan forward to "OggS" sync pattern.
            let sync = -1;
            for (let i = 0; i <= buf.length - 4; i += 1) {
                if (buf[i] === 0x4f && buf[i + 1] === 0x67 && buf[i + 2] === 0x67 && buf[i + 3] === 0x53) {
                    sync = i;
                    break;
                }
            }
            if (sync < 0) {
                buf = buf.subarray(Math.max(0, buf.length - 3));
                return;
            }
            if (sync > 0) buf = buf.subarray(sync);
            if (buf.length < 27) return;

            const segCount = buf[26];
            const headerLen = 27 + segCount;
            if (buf.length < headerLen) return;

            let bodyLen = 0;
            for (let i = 0; i < segCount; i += 1) bodyLen += buf[27 + i];
            const pageLen = headerLen + bodyLen;
            if (buf.length < pageLen) return;

            const headerType = buf[5];
            const isContinued = (headerType & 0x01) !== 0;
            if (!isContinued && pendingParts.length > 0) pendingParts = [];

            let offset = headerLen;
            for (let i = 0; i < segCount; i += 1) {
                const segLen = buf[27 + i];
                if (segLen > 0) pendingParts.push(buf.slice(offset, offset + segLen));
                offset += segLen;
                // A lacing value < 255 terminates the current packet.
                if (segLen < 255) {
                    let total = 0;
                    for (const part of pendingParts) total += part.length;
                    const packet = new Uint8Array(total);
                    let pos = 0;
                    for (const part of pendingParts) {
                        packet.set(part, pos);
                        pos += part.length;
                    }
                    pendingParts = [];
                    if (packet.length > 0) {
                        if (isPrefix(packet, 'OpusHead')) {
                            const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
                            onHeader({
                                type: 'head',
                                channels: packet[9] || 1,
                                preSkip: packet.length >= 12 ? view.getUint16(10, true) : 312,
                                sampleRate: packet.length >= 16 ? view.getUint32(12, true) : 48000,
                            });
                        } else if (isPrefix(packet, 'OpusTags')) {
                            onHeader({ type: 'tags' });
                        } else {
                            onPacket(packet);
                        }
                    }
                }
            }

            buf = buf.subarray(pageLen);
        }
    };

    const reset = () => {
        buf = new Uint8Array(0);
        pendingParts = [];
    };

    return { append, reset };
}

/**
 * Full-duplex WebCodecs Opus encoder (Ogg-Opus out) + decoder (Ogg-Opus in)
 * for Chromium / Electron renderer windows.
 */
export function createOpusDuplexCodec({
    sampleRate = 48000,
    onEncodedPage = () => {},
    onDecodedAudio = () => {},
    onError = () => {},
} = {}) {
    const supported = typeof globalThis.AudioEncoder === 'function'
        && typeof globalThis.AudioDecoder === 'function'
        && typeof globalThis.AudioData === 'function'
        && typeof globalThis.EncodedAudioChunk === 'function';

    if (!supported) {
        return {
            supported: false,
            start: () => false,
            encodePcm: () => {},
            decodeOgg: () => {},
            close: () => {},
        };
    }

    const serial = (Math.random() * 0xffffffff) >>> 0;
    let sequence = 0;
    let granule = 0;
    let timestampUs = 0;
    let decodeTimestampUs = 0;
    let encoder = null;
    let decoder = null;
    let closed = false;
    let headersSent = false;

    const emitHeaders = () => {
        if (headersSent) return;
        headersSent = true;
        const head = buildOggPage({
            payload: buildOpusHead({ channels: 1, preSkip: 312, sampleRate }),
            headerType: 0x02, // BOS
            granulePosition: 0,
            serial,
            sequence: sequence++,
        });
        const tags = buildOggPage({
            payload: buildOpusTags('acestes-buddy'),
            headerType: 0x00,
            granulePosition: 0,
            serial,
            sequence: sequence++,
        });
        onEncodedPage(head, true);
        onEncodedPage(tags, true);
    };

    const parser = createOggPageParser({
        onPacket: (packet) => {
            if (closed || !decoder || decoder.state !== 'configured') return;
            try {
                decoder.decode(new globalThis.EncodedAudioChunk({
                    type: 'key',
                    timestamp: decodeTimestampUs,
                    data: packet,
                }));
                decodeTimestampUs += 20000;
            } catch (error) {
                onError(error?.message || String(error));
            }
        },
    });

    function start() {
        if (closed) return false;
        try {
            encoder = new globalThis.AudioEncoder({
                output: (chunk) => {
                    if (closed) return;
                    const bytes = new Uint8Array(chunk.byteLength);
                    chunk.copyTo(bytes);
                    // Opus granule is always counted in 48 kHz samples (20 ms = 960).
                    const samples48 = Math.max(1, Math.round(((chunk.duration || 20000) / 1000000) * 48000));
                    granule += samples48;
                    const page = buildOggPage({
                        payload: bytes,
                        headerType: 0x00,
                        granulePosition: granule,
                        serial,
                        sequence: sequence++,
                    });
                    onEncodedPage(page, false);
                },
                error: (error) => onError(error?.message || String(error)),
            });
            encoder.configure({
                codec: 'opus',
                sampleRate,
                numberOfChannels: 1,
                bitrate: 32000,
                opus: { frameDuration: 20000 },
            });

            decoder = new globalThis.AudioDecoder({
                output: (audioData) => {
                    if (closed) {
                        audioData.close();
                        return;
                    }
                    try {
                        const samples = new Float32Array(audioData.numberOfFrames);
                        audioData.copyTo(samples, { planeIndex: 0, format: 'f32-planar' });
                        onDecodedAudio(samples, audioData.sampleRate || sampleRate);
                    } finally {
                        audioData.close();
                    }
                },
                error: (error) => onError(error?.message || String(error)),
            });
            decoder.configure({
                codec: 'opus',
                sampleRate: 48000,
                numberOfChannels: 1,
            });

            emitHeaders();
            return true;
        } catch (error) {
            onError(error?.message || String(error));
            return false;
        }
    }

    /** Feed mono Float32 PCM samples at `sampleRate` into the Opus encoder. */
    function encodePcm(samples) {
        if (closed || !encoder || encoder.state !== 'configured' || !samples?.length) return;
        try {
            const audioData = new globalThis.AudioData({
                format: 'f32-planar',
                sampleRate,
                numberOfFrames: samples.length,
                numberOfChannels: 1,
                timestamp: timestampUs,
                data: samples,
            });
            timestampUs += Math.round((samples.length / sampleRate) * 1000000);
            encoder.encode(audioData);
            audioData.close();
        } catch (error) {
            onError(error?.message || String(error));
        }
    }

    /** Feed incoming Ogg-Opus bytes from PersonaPlex into the Opus decoder. */
    function decodeOgg(bytes) {
        if (closed || !bytes?.length) return;
        parser.append(bytes);
    }

    function close() {
        if (closed) return;
        closed = true;
        parser.reset();
        try { encoder?.close(); } catch { /* ignore */ }
        try { decoder?.close(); } catch { /* ignore */ }
        encoder = null;
        decoder = null;
    }

    return { supported: true, start, encodePcm, decodeOgg, close };
}
