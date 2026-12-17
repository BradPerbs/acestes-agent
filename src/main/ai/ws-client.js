/**
 * Minimal zero-dependency RFC 6455 WebSocket client for Electron's main process.
 *
 * Used by PersonaPlex (personaplex.js) because NVIDIA's local `moshi.server`
 * serves WSS with a self-signed certificate by default, which Chromium's
 * renderer WebSocket rejects, and because API keys stay in main.
 */

const crypto = require('crypto');
const http = require('http');
const https = require('https');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OP_CONT = 0x0;
const OP_TEXT = 0x1;
const OP_BINARY = 0x2;
const OP_CLOSE = 0x8;
const OP_PING = 0x9;
const OP_PONG = 0xA;

/** Build one masked client-to-server RFC 6455 frame. */
function encodeFrame(opcode, payload) {
    const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || '');
    const length = data.length;
    let headerSize = 2;
    if (length >= 126 && length <= 65535) headerSize += 2;
    else if (length > 65535) headerSize += 8;

    const frame = Buffer.allocUnsafe(headerSize + 4 + length);
    frame[0] = 0x80 | (opcode & 0x0f);

    let offset = 2;
    if (length < 126) {
        frame[1] = 0x80 | length;
    } else if (length <= 65535) {
        frame[1] = 0x80 | 126;
        frame.writeUInt16BE(length, 2);
        offset = 4;
    } else {
        frame[1] = 0x80 | 127;
        frame.writeUInt32BE(Math.floor(length / 0x100000000), 2);
        frame.writeUInt32BE(length >>> 0, 6);
        offset = 10;
    }

    const mask = crypto.randomBytes(4);
    mask.copy(frame, offset);
    offset += 4;
    for (let i = 0; i < length; i += 1) {
        frame[offset + i] = data[i] ^ mask[i & 3];
    }
    return frame;
}

/**
 * Connect to a ws:// or wss:// endpoint and return a lightweight handle:
 * `{ sendBinary, sendText, close, isOpen }`.
 */
function connect({
    url,
    headers = {},
    insecure = false,
    timeout = 15000,
    onOpen = () => {},
    onMessage = () => {},
    onError = () => {},
    onClose = () => {},
} = {}) {
    const parsed = new URL(url);
    const secure = parsed.protocol === 'wss:' || parsed.protocol === 'https:';
    const key = crypto.randomBytes(16).toString('base64');
    const expectedAccept = crypto.createHash('sha1').update(key + GUID).digest('base64');

    let socket = null;
    let open = false;
    let closed = false;
    let buffer = Buffer.alloc(0);
    let fragOpcode = 0;
    let fragChunks = [];

    const finish = (code = 1000, reason = '') => {
        if (closed) return;
        closed = true;
        open = false;
        const active = socket;
        socket = null;
        if (active && !active.destroyed) {
            try { active.destroy(); } catch { /* already gone */ }
        }
        onClose(code, reason);
    };

    const fail = (error) => {
        if (closed) return;
        onError(error instanceof Error ? error : new Error(String(error)));
        finish(1006, error?.message || 'connection error');
    };

    const transport = secure ? https : http;
    const port = parsed.port ? Number(parsed.port) : (secure ? 443 : 80);
    const reqOptions = {
        hostname: parsed.hostname,
        port,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'GET',
        headers: {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': key,
            Host: parsed.host,
            ...headers,
        },
        ...(secure && insecure ? { rejectUnauthorized: false } : {}),
    };

    const req = transport.request(reqOptions);
    const timer = timeout > 0 ? setTimeout(() => {
        req.destroy(new Error(`Timed out connecting to ${parsed.host}`));
    }, timeout) : null;

    const clearTimer = () => {
        if (timer) clearTimeout(timer);
    };

    req.on('error', (error) => {
        clearTimer();
        fail(error);
    });

    req.on('response', (res) => {
        clearTimer();
        let body = '';
        res.on('data', (chunk) => {
            if (body.length < 400) body += String(chunk);
        });
        res.on('end', () => {
            fail(new Error(`Server rejected WebSocket upgrade (${res.statusCode})${body ? `: ${body.trim().slice(0, 180)}` : ''}`));
        });
    });

    const pump = () => {
        while (buffer.length >= 2) {
            const first = buffer[0];
            const second = buffer[1];
            const fin = (first & 0x80) !== 0;
            const opcode = first & 0x0f;
            const masked = (second & 0x80) !== 0;
            let length = second & 0x7f;
            let offset = 2;

            if (length === 126) {
                if (buffer.length < 4) return;
                length = buffer.readUInt16BE(2);
                offset = 4;
            } else if (length === 127) {
                if (buffer.length < 10) return;
                const high = buffer.readUInt32BE(2);
                const low = buffer.readUInt32BE(6);
                length = high * 0x100000000 + low;
                offset = 10;
            }

            const maskBytes = masked ? 4 : 0;
            const total = offset + maskBytes + length;
            if (buffer.length < total) return;

            let payload = buffer.subarray(offset + maskBytes, total);
            if (masked) {
                const mask = buffer.subarray(offset, offset + 4);
                const unmasked = Buffer.allocUnsafe(length);
                for (let i = 0; i < length; i += 1) unmasked[i] = payload[i] ^ mask[i & 3];
                payload = unmasked;
            } else {
                payload = Buffer.from(payload);
            }
            buffer = buffer.subarray(total);

            if (opcode === OP_PING) {
                if (socket && !socket.destroyed) socket.write(encodeFrame(OP_PONG, payload));
                continue;
            }
            if (opcode === OP_PONG) continue;
            if (opcode === OP_CLOSE) {
                const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
                const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
                if (socket && !socket.destroyed) {
                    try { socket.write(encodeFrame(OP_CLOSE, payload.subarray(0, 2))); } catch { /* closing */ }
                }
                finish(code, reason);
                return;
            }

            if (opcode === OP_CONT) {
                if (!fragOpcode) continue;
                fragChunks.push(payload);
                if (fin) {
                    const combined = Buffer.concat(fragChunks);
                    const isBinary = fragOpcode === OP_BINARY;
                    fragOpcode = 0;
                    fragChunks = [];
                    onMessage(isBinary ? combined : combined.toString('utf8'), isBinary);
                }
            } else if (opcode === OP_TEXT || opcode === OP_BINARY) {
                if (!fin) {
                    fragOpcode = opcode;
                    fragChunks = [payload];
                } else {
                    const isBinary = opcode === OP_BINARY;
                    onMessage(isBinary ? payload : payload.toString('utf8'), isBinary);
                }
            }
        }
    };

    req.on('upgrade', (res, sock, head) => {
        clearTimer();
        if (closed) {
            sock.destroy();
            return;
        }
        const accept = String(res.headers['sec-websocket-accept'] || '').trim();
        if (accept !== expectedAccept) {
            sock.destroy();
            fail(new Error('Invalid WebSocket handshake response from server.'));
            return;
        }
        socket = sock;
        socket.setNoDelay?.(true);
        open = true;
        onOpen();

        if (head && head.length > 0) {
            buffer = Buffer.concat([buffer, head]);
            pump();
        }
        socket.on('data', (chunk) => {
            if (closed) return;
            buffer = buffer.length ? Buffer.concat([buffer, chunk]) : Buffer.from(chunk);
            pump();
        });
        socket.on('error', (error) => fail(error));
        socket.on('close', () => finish(1000, ''));
    });

    req.end();

    return {
        isOpen: () => open && !closed,
        sendBinary(data) {
            if (!open || closed || !socket || socket.destroyed) return false;
            try {
                socket.write(encodeFrame(OP_BINARY, data));
                return true;
            } catch {
                return false;
            }
        },
        sendText(text) {
            if (!open || closed || !socket || socket.destroyed) return false;
            try {
                socket.write(encodeFrame(OP_TEXT, Buffer.from(String(text || ''), 'utf8')));
                return true;
            } catch {
                return false;
            }
        },
        close(code = 1000, reason = '') {
            if (closed) return;
            clearTimer();
            if (!socket) {
                closed = true;
                try { req.destroy(); } catch { /* ignore */ }
                onClose(code, reason);
                return;
            }
            const reasonBuf = Buffer.from(String(reason || ''), 'utf8');
            const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
            payload.writeUInt16BE(code, 0);
            reasonBuf.copy(payload, 2);
            try { socket.write(encodeFrame(OP_CLOSE, payload)); } catch { /* ignore */ }
            finish(code, reason);
        },
    };
}

module.exports = { connect, encodeFrame };
