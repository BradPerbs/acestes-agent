/**
 * Full-duplex PersonaPlex voice, Ogg-Opus framing, and Buddy mute-toggle tests.
 *
 * Covers:
 *  1. RFC 6455 WebSocket client + PersonaPlex /api/chat binary framing (0x00/0x01/0x02/0x05)
 *  2. Ogg-Opus RFC 3533/7845 muxer & incremental demuxer round-trip (including split & >255B packets)
 *  3. Buddy full-duplex mode: Ctrl+Alt toggle, Ctrl+Alt+T ignore, Ctrl+Alt+Space switch,
 *     click mute button, live steer while working, voice stop, speak-while-acting, and barge-in.
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const Module = require('module');
const path = require('path');
const { pathToFileURL } = require('url');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

let failures = 0;
async function test(name, fn) {
    try {
        await fn();
        console.log(`  ok  ${name}`);
    } catch (error) {
        failures += 1;
        console.log(`  FAIL ${name}\n       ${error.stack || error.message}`);
    }
}

/** Tiny unmasked server-to-client WebSocket frame helper for local test server. */
function serverFrame(opcode, payload) {
    const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || '');
    const len = data.length;
    let header;
    if (len < 126) {
        header = Buffer.from([0x80 | opcode, len]);
    } else {
        header = Buffer.alloc(4);
        header[0] = 0x80 | opcode;
        header[1] = 126;
        header.writeUInt16BE(len, 2);
    }
    return Buffer.concat([header, data]);
}

/** Start a mock NVIDIA PersonaPlex /api/chat WebSocket server on an ephemeral port. */
function startMockPersonaPlexServer() {
    const received = [];
    let lastRequest = null;
    let clientSocket = null;

    const server = http.createServer((req, res) => {
        res.writeHead(200);
        res.end('ok');
    });

    server.on('upgrade', (req, socket) => {
        lastRequest = { url: req.url, headers: req.headers };
        clientSocket = socket;
        const key = req.headers['sec-websocket-key'];
        const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
        socket.write(
            'HTTP/1.1 101 Switching Protocols\r\n'
            + 'Upgrade: websocket\r\n'
            + 'Connection: Upgrade\r\n'
            + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
        );

        let buf = Buffer.alloc(0);
        socket.on('data', (chunk) => {
            buf = Buffer.concat([buf, chunk]);
            while (buf.length >= 6) {
                const opcode = buf[0] & 0x0f;
                const masked = (buf[1] & 0x80) !== 0;
                let len = buf[1] & 0x7f;
                let offset = 2;
                if (len === 126) {
                    if (buf.length < 8) return;
                    len = buf.readUInt16BE(2);
                    offset = 4;
                }
                const total = offset + (masked ? 4 : 0) + len;
                if (buf.length < total) return;
                const mask = masked ? buf.subarray(offset, offset + 4) : null;
                const raw = buf.subarray(offset + (masked ? 4 : 0), total);
                const payload = Buffer.alloc(len);
                for (let i = 0; i < len; i += 1) payload[i] = mask ? (raw[i] ^ mask[i & 3]) : raw[i];
                buf = buf.subarray(total);
                if (opcode === 0x2) received.push(payload);
            }
        });
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({
                port,
                url: `ws://127.0.0.1:${port}/api/chat`,
                received,
                getLastRequest: () => lastRequest,
                sendReady: () => clientSocket?.write(serverFrame(0x2, Buffer.from([0x00]))),
                sendAudio: (bytes) => clientSocket?.write(serverFrame(0x2, Buffer.concat([Buffer.from([0x01]), Buffer.from(bytes)]))),
                sendText: (text) => clientSocket?.write(serverFrame(0x2, Buffer.concat([Buffer.from([0x02]), Buffer.from(text, 'utf8')]))),
                sendError: (msg) => clientSocket?.write(serverFrame(0x2, Buffer.concat([Buffer.from([0x05]), Buffer.from(msg, 'utf8')]))),
                close: () => new Promise(done => {
                    try { clientSocket?.destroy(); } catch { /* ignore */ }
                    server.close(() => done());
                }),
            });
        });
    });
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
    console.log('\npersonaplex & full-duplex buddy');

    const personaplex = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'personaplex'));

    await test('buildChatUrl normalizes http/ws URLs and encodes voice_prompt + text_prompt', () => {
        const uri = personaplex.buildChatUrl('https://gpu.example.com:8998', {
            voicePrompt: 'NATM1.pt',
            textPrompt: 'You are Acestes.',
        });
        const parsed = new URL(uri);
        assert.strictEqual(parsed.protocol, 'wss:');
        assert.strictEqual(parsed.pathname, '/api/chat');
        assert.strictEqual(parsed.searchParams.get('voice_prompt'), 'NATM1.pt');
        assert.strictEqual(parsed.searchParams.get('text_prompt'), 'You are Acestes.');
    });

    await test('PersonaPlex session speaks binary 0x00/0x01/0x02/0x05 protocol and preserves BOS headers', async () => {
        const mock = await startMockPersonaPlexServer();
        try {
            const probed = await personaplex.probe(mock.url);
            assert.strictEqual(probed.reachable, true);

            let readyCount = 0;
            const gotAudio = [];
            const gotText = [];
            const gotErrors = [];

            const session = personaplex.createSession({
                url: mock.url,
                voicePrompt: 'NATF2.pt',
                textPrompt: 'Fast desktop copilot',
                apiKey: 'secret-token',
                onReady: () => { readyCount += 1; },
                onAudio: (chunk) => gotAudio.push(Buffer.from(chunk)),
                onText: (tok) => gotText.push(tok),
                onError: (err) => gotErrors.push(err),
            });

            // Queue Ogg BOS headers before 0x00 Ready arrives.
            session.sendAudio(Buffer.from('OggS-HEAD'), { isHeader: true });
            session.sendAudio(Buffer.from('OggS-TAGS'), { isHeader: true });
            session.sendAudio(Buffer.from('OggS-FRAME1'));

            await wait(60);
            assert.strictEqual(mock.received.length, 0, 'buffered until 0x00 ready');
            assert.strictEqual(mock.getLastRequest().headers.authorization, 'Api-Key secret-token');

            mock.sendReady();
            await wait(60);
            assert.strictEqual(readyCount, 1);
            assert.strictEqual(session.isReady(), true);
            assert.strictEqual(mock.received.length, 3, 'flushed headers + audio in order');
            assert.strictEqual(mock.received[0][0], 0x01);
            assert.strictEqual(mock.received[0].subarray(1).toString(), 'OggS-HEAD');
            assert.strictEqual(mock.received[1].subarray(1).toString(), 'OggS-TAGS');
            assert.strictEqual(mock.received[2].subarray(1).toString(), 'OggS-FRAME1');

            mock.sendAudio(Buffer.from([0x4f, 0x67, 0x67, 0x53, 0x01]));
            mock.sendText('On it, ');
            mock.sendText('opening now.');
            mock.sendError('GPU warning');
            await wait(60);

            assert.strictEqual(gotAudio.length, 1);
            assert.deepStrictEqual(gotAudio[0], Buffer.from([0x4f, 0x67, 0x67, 0x53, 0x01]));
            assert.strictEqual(gotText.join(''), 'On it, opening now.');
            assert.deepStrictEqual(gotErrors, ['GPU warning']);

            session.close();
        } finally {
            await mock.close();
        }
    });

    await test('Ogg-Opus pure-JS muxer and incremental demuxer round-trip split and >255B packets', async () => {
        const ogg = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'ogg-opus.js')).href);
        const head = ogg.buildOggPage({ payload: ogg.buildOpusHead({ channels: 1, sampleRate: 48000 }), headerType: 0x02, granulePosition: 0, serial: 42, sequence: 0 });
        const tags = ogg.buildOggPage({ payload: ogg.buildOpusTags('acestes-test'), headerType: 0x00, granulePosition: 0, serial: 42, sequence: 1 });

        const bigPayload = new Uint8Array(400);
        for (let i = 0; i < bigPayload.length; i += 1) bigPayload[i] = (i * 7) & 0xff;
        const dataPage = ogg.buildOggPage({ payload: bigPayload, headerType: 0x00, granulePosition: 960, serial: 42, sequence: 2 });

        const stream = new Uint8Array(head.length + tags.length + dataPage.length);
        stream.set(head, 0);
        stream.set(tags, head.length);
        stream.set(dataPage, head.length + tags.length);

        const headers = [];
        const packets = [];
        const parser = ogg.createOggPageParser({
            onHeader: h => headers.push(h),
            onPacket: p => packets.push(p),
        });

        // Feed in tiny 13-byte fragments to verify streaming reassembly.
        for (let offset = 0; offset < stream.length; offset += 13) {
            parser.append(stream.subarray(offset, offset + 13));
        }
        assert.strictEqual(headers.length, 2);
        assert.strictEqual(headers[0].type, 'head');
        assert.strictEqual(headers[0].sampleRate, 48000);
        assert.strictEqual(headers[1].type, 'tags');
        assert.strictEqual(packets.length, 1);
        assert.deepStrictEqual(packets[0], bigPayload);

        // Verify glitch-free 48 kHz -> 16 kHz resampling across 1024-sample chunks (zero dropped samples).
        const resampler = ogg.createPcmResampler(48000, 16000);
        let totalOut = 0;
        const totalIn = 1024 * 30; // 30720 samples = exact 10240 output samples (minus 2-sample FIR tail)
        for (let offset = 0; offset < totalIn; offset += 1024) {
            const block = new Float32Array(1024);
            for (let i = 0; i < 1024; i += 1) block[i] = Math.sin(2 * Math.PI * 440 * (offset + i) / 48000);
            totalOut += resampler.push(block).length;
        }
        assert.ok(totalOut >= 10238 && totalOut <= 10240, `expected ~10240 samples without drops, got ${totalOut}`);
    });

    // Stub Electron for Buddy full-duplex integration tests.
    const windows = [];
    class FakeWindow {
        constructor(options) {
            this.options = options;
            this.sent = [];
            this.destroyed = false;
            this.webContents = {
                send: (channel, payload) => this.sent.push({ channel, payload }),
                setWindowOpenHandler: () => {},
                on: () => {},
            };
            windows.push(this);
        }
        setAlwaysOnTop() {}
        setIgnoreMouseEvents() {}
        setContentProtection() {}
        once() {}
        loadURL() {}
        isDestroyed() { return this.destroyed; }
        showInactive() {}
        setBounds() {}
        destroy() { this.destroyed = true; }
    }
    const DISPLAYS = [{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }];
    const electronStub = {
        BrowserWindow: FakeWindow,
        screen: {
            getAllDisplays: () => DISPLAYS,
            getPrimaryDisplay: () => DISPLAYS[0],
            getCursorScreenPoint: () => ({ x: 500, y: 500 }),
            getDisplayNearestPoint: () => DISPLAYS[0],
            dipToScreenPoint: p => p,
            screenToDipPoint: p => p,
            on: () => {},
        },
    };
    const realLoad = Module._load;
    Module._load = function (request, parent, isMain) {
        if (request === 'electron') return electronStub;
        return realLoad.call(this, request, parent, isMain);
    };

    const buddy = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'buddy'));
    const asked = [];
    const busy = new Set();
    let observer = null;
    let fakeSession = null;

    buddy.configure({
        ai: {
            create: () => ({ conversationId: 'duplex-conv-1' }),
            startOnPick: () => {},
            warm: async id => asked.push(['warm', id]),
            has: () => true,
            isBusy: id => busy.has(id),
            send: async (...args) => { asked.push(['send', ...args]); return { success: true }; },
            steer: async (...args) => { asked.push(['steer', ...args]); return { success: true, steered: true }; },
            interrupt: async id => { asked.push(['interrupt', id]); return true; },
            observe: (fn) => { observer = fn; return () => { observer = null; }; },
        },
        computer: {
            pushToTalk: async () => ({ ok: true }),
            look: async () => ({
                ok: true,
                image: { name: 'screen.jpg', mediaType: 'image/jpeg', data: '/9j/' },
                width: 1200,
                height: 675,
                pointer: [400, 300],
                frame: { hwnd: 0, screen: true, region: [0, 0, 1920, 1080], scale: 0.625, width: 1200, height: 675, mode: 'image' },
            }),
            seed: () => {},
            frameToScreen: () => ({ x: 400, y: 300 }),
            screenToFrame: () => ({ x: 400, y: 300 }),
        },
        personaplex: {
            ...personaplex,
            createSession: (opts) => {
                fakeSession = {
                    opts,
                    sentAudio: [],
                    closed: false,
                    isReady: () => true,
                    sendAudio: (chunk, meta) => { fakeSession.sentAudio.push({ chunk, meta }); return true; },
                    close: () => { fakeSession.closed = true; },
                };
                return fakeSession;
            },
        },
        settings: {
            get: () => ({
                buddy: true,
                buddyMode: 'duplex',
                buddyNotch: true,
                buddySpeak: true,
                buddyVoice: 'system',
                buddyPersonaPlexEnabled: true,
                buddyPersonaPlexUrl: 'wss://127.0.0.1:8998/api/chat',
                buddyPersonaPlexVoice: 'NATF2.pt',
                voiceInput: true,
                voiceEngine: 'parakeet',
                computerUse: true,
            }),
        },
        agents: {
            snapshot: () => ({
                agents: [
                    { id: 'a1', name: 'Acestes', color: 'violet' },
                    { id: 'a2', name: 'Coder', color: 'cyan' },
                ],
            }),
        },
        urlOf: () => 'http://localhost:5173/',
    });
    buddy._test.setPlatform('win32');

    await test('full-duplex Buddy toggles mute via Ctrl+Alt tap and notch button, ignores Ctrl+Alt+T', async () => {
        buddy._test.reset();
        await buddy.sync();
        windows.forEach(w => buddy.ready(w.webContents));

        assert.strictEqual(buddy._test.state().talk, 'duplex');
        assert.strictEqual(buddy._test.state().muted, true, 'starts muted');

        // Ctrl+Alt+T (spoiled chord) must NOT unmute.
        buddy.onPtt({ state: 'down', seq: 1 });
        buddy.onPtt({ state: 'cancel', seq: 2 });
        buddy.onPtt({ state: 'up', seq: 3 });
        assert.strictEqual(buddy._test.state().muted, true, 'spoiled shortcut did not unmute');

        // Clean Ctrl+Alt tap unmutes and opens PersonaPlex session.
        buddy.onPtt({ state: 'down', seq: 4 });
        buddy.onPtt({ state: 'up', seq: 5 });
        assert.strictEqual(buddy._test.state().muted, false, 'Ctrl+Alt tap unmuted');
        assert.ok(fakeSession && !fakeSession.closed, 'PersonaPlex session started');

        // Simulate PersonaPlex 0x00 ready + incoming audio + incoming text token.
        fakeSession.opts.onReady();
        assert.strictEqual(buddy._test.state().duplex.engine, 'personaplex');
        assert.strictEqual(buddy._test.state().duplex.connected, true);

        fakeSession.opts.onText('Sure, doing that now.');
        assert.strictEqual(buddy._test.state().duplex.text, 'Sure, doing that now.');

        fakeSession.opts.onAudio(new Uint8Array([1, 2, 3, 4]));
        assert.strictEqual(buddy._test.state().duplex.speaking, true);
        assert.ok(windows[0].sent.some(m => m.channel === 'buddy-duplex-audio'));

        // Outgoing Ogg-Opus mic page routes directly into PersonaPlex session.
        buddy.duplexAudio(windows[0].webContents, { chunk: new Uint8Array([9, 8, 7]), isHeader: true });
        assert.strictEqual(fakeSession.sentAudio.length, 1);

        // Clicking mute button mutes and closes PersonaPlex session cleanly.
        buddy.toggleMute(windows[0].webContents);
        assert.strictEqual(buddy._test.state().muted, true);
        assert.strictEqual(fakeSession.closed, true);
    });

    await test('full-duplex Buddy dispatches without slow TTS, pre-captures screen, steers live, and supports voice stop', async () => {
        buddy.toggleMute(windows[0].webContents);
        assert.strictEqual(buddy._test.state().muted, false);

        // 1. Interim words pre-capture screen and live utterance dispatches immediately.
        buddy.duplexEvent(windows[0].webContents, { type: 'interim', text: 'open Chrome' });
        buddy.duplexEvent(windows[0].webContents, { type: 'utterance', text: 'open Chrome and search weather' });
        await wait(20);
        const sentCall = asked.filter(a => a[0] === 'send').pop();
        assert.ok(sentCall, 'dispatched to ai.send');
        assert.strictEqual(sentCall[2], 'open Chrome and search weather');
        assert.ok(sentCall[6].note.includes('full-duplex'), 'briefed for full-duplex live mode');

        // 2. Agent narrates before tool call -> shown in notch, zero slow TTS API calls in duplex mode!
        busy.add('duplex-conv-1');
        observer?.({ type: 'assistant-text', text: 'Opening Chrome now.' }, { conversationId: 'duplex-conv-1', remembering: false });
        observer?.({ type: 'tool-call', name: 'open_app', input: { app: 'chrome' } }, { conversationId: 'duplex-conv-1', remembering: false });
        assert.strictEqual(buddy._test.state().phase, 'acting');
        assert.strictEqual(buddy._test.state().said, 'Opening Chrome now.');
        assert.strictEqual(buddy._test.state().say, null, 'no slow TTS API in full-duplex mode');

        // 3. Utterance while agent is busy -> steers live without stopping mic!
        buddy.duplexEvent(windows[0].webContents, { type: 'speech-start' });
        assert.strictEqual(buddy._test.state().duplex.userSpeaking, true);
        buddy.duplexEvent(windows[0].webContents, { type: 'utterance', text: 'make it Tokyo instead' });
        await wait(20);
        const steerCall = asked.filter(a => a[0] === 'steer').pop();
        assert.ok(steerCall, 'steered running turn');
        assert.ok(steerCall[2].includes('make it Tokyo instead'));
        assert.strictEqual(buddy._test.state().muted, false, 'mic stayed live');

        // 4. Saying "stop" while busy interrupts immediately.
        buddy.duplexEvent(windows[0].webContents, { type: 'utterance', text: 'stop' });
        await wait(10);
        assert.ok(asked.some(a => a[0] === 'interrupt' && a[1] === 'duplex-conv-1'));
    });

    await test('smart auto lifecycle starts local server on unmute, auto-connects on ready, and auto-stops after idle', async () => {
        let localState = { state: 'stopped', stage: '', model: personaplex.DEFAULT_MODEL };
        const listeners = new Set();
        let startCalls = 0;
        let stopCalls = 0;
        let lastSessionUrl = '';
        let sessionObj = null;

        buddy._test.reset();
        buddy._test.setTiming({ ppIdle: 40 });
        buddy.configure({
            personaplex: {
                ...personaplex,
                localInstalled: () => true,
                localStatus: () => ({ ...localState }),
                onLocalChange: (fn) => {
                    listeners.add(fn);
                    return () => listeners.delete(fn);
                },
                startLocal: async () => {
                    startCalls += 1;
                    localState = { state: 'loading', stage: 'moshi', model: personaplex.DEFAULT_MODEL };
                    for (const fn of listeners) fn({ ...localState });
                    return { ...localState };
                },
                stopLocal: () => {
                    stopCalls += 1;
                    localState = { state: 'stopped', stage: '', model: personaplex.DEFAULT_MODEL };
                    for (const fn of listeners) fn({ ...localState });
                    return { ...localState };
                },
                createSession: (opts) => {
                    lastSessionUrl = opts.url;
                    sessionObj = {
                        opts,
                        closed: false,
                        isReady: () => false,
                        sendAudio: () => true,
                        close: () => { sessionObj.closed = true; },
                    };
                    return sessionObj;
                },
            },
        });

        await buddy.sync();
        windows.forEach(w => buddy.ready(w.webContents));

        // Unmuting in 'auto' mode triggers local server start and waits while loading (does not dial prematurely).
        buddy.toggleMute(windows[0].webContents);
        assert.strictEqual(startCalls, 1, 'auto-started local GPU server on unmute');
        assert.strictEqual(sessionObj, null, 'waited for server to finish loading before dialing');

        // When server finishes loading onto GPU, Buddy automatically connects over plain ws:// even if wss:// was saved.
        localState = { state: 'running', stage: 'running', model: personaplex.DEFAULT_MODEL };
        for (const fn of listeners) fn({ ...localState });
        assert.ok(sessionObj && !sessionObj.closed, 'auto-connected once server reached running');
        assert.ok(lastSessionUrl.startsWith('ws://127.0.0.1:8998'), `normalized local URL to ws://, got ${lastSessionUrl}`);

        // Muting schedules idle VRAM sleep and stops the local server automatically.
        buddy.toggleMute(windows[0].webContents);
        assert.strictEqual(stopCalls, 0, 'does not stop immediately on mute');
        await wait(70);
        assert.strictEqual(stopCalls, 1, 'auto-stopped local server after idle timeout to free VRAM');
    });

    console.log(`\n${failures ? `${failures} failed` : 'all passed'}`);
    process.exit(failures ? 1 : 0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
