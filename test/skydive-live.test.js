/**
 * Skydive Live Vision + Voice + Two-Tier Tool Executor tests.
 *
 * Covers:
 *  1. live-omni.js Gemini Live BidiGenerateContent protocol (audio + video + barge-in + NON_BLOCKING toolCall)
 *  2. live-omni.js OpenAI Realtime / Local Omni (vllm-omni MiniCPM-o) protocol (16->24kHz PCM + input_image + toolCall)
 *  3. skydive-tools.js frame->screen coordinate mapping, Tier-1 fast reflexes, Tier-2 delegation, and trace recording
 *  4. Buddy Skydive end-to-end: unmute starts 4 FPS screen stream, streams frames, runs fast clicks + zero-lag delegation
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const Module = require('module');
const os = require('os');
const path = require('path');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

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

function serverTextFrame(obj) {
    const data = Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj), 'utf8');
    const len = data.length;
    let header;
    if (len < 126) {
        header = Buffer.from([0x81, len]);
    } else {
        header = Buffer.alloc(4);
        header[0] = 0x81;
        header[1] = 126;
        header.writeUInt16BE(len, 2);
    }
    return Buffer.concat([header, data]);
}

function startMockJsonWsServer() {
    const received = [];
    let clientSocket = null;
    let lastRequest = null;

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
                } else if (len === 127) {
                    if (buf.length < 14) return;
                    len = buf.readUInt32BE(6);
                    offset = 10;
                }
                const total = offset + (masked ? 4 : 0) + len;
                if (buf.length < total) return;
                const mask = masked ? buf.subarray(offset, offset + 4) : null;
                const raw = buf.subarray(offset + (masked ? 4 : 0), total);
                const payload = Buffer.alloc(len);
                for (let i = 0; i < len; i += 1) payload[i] = mask ? (raw[i] ^ mask[i & 3]) : raw[i];
                buf = buf.subarray(total);
                if (opcode === 0x1) {
                    try { received.push(JSON.parse(payload.toString('utf8'))); } catch { /* ignore */ }
                }
            }
        });
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({
                url: `ws://127.0.0.1:${port}/v1/realtime`,
                received,
                getLastRequest: () => lastRequest,
                sendJson: (obj) => clientSocket?.write(serverTextFrame(obj)),
                close: () => new Promise(done => {
                    try { clientSocket?.destroy(); } catch { /* ignore */ }
                    server.close(() => done());
                }),
            });
        });
    });
}

async function main() {
    console.log('\nskydive live vision + voice + two-tier tools');

    const liveOmni = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'live-omni'));
    const skydiveTools = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'skydive-tools'));

    await test('live-omni Local Omni / OpenAI Realtime session streams 24kHz PCM, screen frames, barge-in, and tool calls', async () => {
        const mock = await startMockJsonWsServer();
        try {
            let ready = false;
            let interrupted = 0;
            const gotAudio = [];
            const gotTools = [];
            const gotUser = [];

            const session = liveOmni.createSession({
                provider: 'local-omni',
                url: mock.url,
                model: 'openbmb/MiniCPM-o-4_5',
                voice: 'marin',
                apiKey: 'local-tok',
                onReady: () => { ready = true; },
                onAudio: (buf, rate) => gotAudio.push({ len: buf.length, rate }),
                onInterrupt: () => { interrupted += 1; },
                onUserText: t => gotUser.push(t),
                onToolCall: call => gotTools.push(call),
            });

            await wait(50);
            assert.strictEqual(mock.getLastRequest().headers.authorization, 'Bearer local-tok');
            const setup = mock.received.find(m => m.type === 'session.update');
            assert.ok(setup, 'sent session.update on open');
            assert.ok(setup.session.tools.some(t => t.name === 'click_screen'));
            assert.ok(setup.session.tools.some(t => t.name === 'delegate_to_agent'));

            mock.sendJson({ type: 'session.created' });
            await wait(30);
            assert.strictEqual(ready, true);
            assert.strictEqual(session.isReady(), true);

            // Stream native 16 kHz PCM directly to Local Omni (zero double-resampling distortion).
            const pcm16 = new Int16Array(1600);
            session.sendAudio(pcm16, 16000);
            session.sendFrame('FAKEJPEGBASE64', { minIntervalMs: 1 });
            await wait(40);

            const audioMsg = mock.received.find(m => m.type === 'input_audio_buffer.append');
            assert.ok(audioMsg, 'sent input_audio_buffer.append');
            assert.strictEqual(audioMsg.sample_rate, 16000, 'preserves native 16 kHz PCM for Local Omni');
            assert.strictEqual(Buffer.from(audioMsg.audio, 'base64').length, 1600 * 2, 'clean 16 kHz PCM16');

            const imgMsg = mock.received.find(m => m.type === 'conversation.item.create' && m.item?.content?.[0]?.type === 'input_image');
            assert.ok(imgMsg, 'sent live input_image screen frame');
            assert.ok(imgMsg.item.content[0].image_url.includes('FAKEJPEGBASE64'));

            // Incoming barge-in, 24 kHz audio, user transcript, and native tool call.
            mock.sendJson({ type: 'input_audio_buffer.speech_started' });
            mock.sendJson({ type: 'response.audio.delta', delta: Buffer.from([1, 2, 3, 4]).toString('base64') });
            mock.sendJson({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'Click Save' });
            mock.sendJson({ type: 'response.function_call_arguments.done', call_id: 'c1', name: 'click_screen', arguments: '{"x":320,"y":180,"label":"Save"}' });
            await wait(40);

            assert.strictEqual(interrupted, 1);
            assert.strictEqual(gotAudio.length, 1);
            assert.strictEqual(gotAudio[0].rate, 24000);
            assert.deepStrictEqual(gotUser, ['Click Save']);
            assert.strictEqual(gotTools.length, 1);
            assert.strictEqual(gotTools[0].name, 'click_screen');
            assert.strictEqual(gotTools[0].args.x, 320);

            session.sendToolResult({ id: 'c1', name: 'click_screen', result: { ok: true } });
            await wait(40);
            assert.ok(mock.received.some(m => m.type === 'conversation.item.create' && m.item?.type === 'function_call_output'));
            assert.ok(mock.received.some(m => m.type === 'response.create'));

            session.close();
        } finally {
            await mock.close();
        }
    });

    await test('live-omni Gemini Live session speaks BidiGenerateContent audio + video + NON_BLOCKING toolCall', async () => {
        const sent = [];
        let fakeHandlers = null;
        const fakeConnect = (opts) => {
            fakeHandlers = opts;
            setImmediate(() => opts.onOpen());
            return {
                isOpen: () => true,
                sendText: (txt) => { sent.push(JSON.parse(txt)); return true; },
                close: () => {},
            };
        };

        let ready = false;
        let interrupted = 0;
        const gotAudio = [];
        const gotTools = [];

        const session = liveOmni.createSession({
            provider: 'gemini-live',
            apiKey: 'AIza-test',
            voice: 'Aoede',
            connectFn: fakeConnect,
            onReady: () => { ready = true; },
            onAudio: (buf, rate) => gotAudio.push({ len: buf.length, rate }),
            onInterrupt: () => { interrupted += 1; },
            onToolCall: call => gotTools.push(call),
        });

        await wait(20);
        assert.ok(sent[0]?.setup?.tools?.[0]?.functionDeclarations?.some(f => f.name === 'delegate_to_agent' && f.behavior === 'NON_BLOCKING'));

        fakeHandlers.onMessage(JSON.stringify({ setupComplete: {} }));
        assert.strictEqual(ready, true);

        session.sendAudio(Buffer.alloc(3200), 16000);
        session.sendFrame('JPGDATA', { minIntervalMs: 1 });
        assert.ok(sent.some(m => m.realtimeInput?.audio?.mimeType === 'audio/pcm;rate=16000'));
        assert.ok(sent.some(m => m.realtimeInput?.video?.mimeType === 'image/jpeg' && m.realtimeInput?.video?.data === 'JPGDATA'));

        fakeHandlers.onMessage(JSON.stringify({
            serverContent: {
                interrupted: true,
                modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.from([5, 6, 7, 8]).toString('base64') } }] },
            },
            toolCall: { functionCalls: [{ id: 'g1', name: 'delegate_to_agent', args: { task: 'Fix failing test' } }] },
        }));
        assert.strictEqual(interrupted, 1);
        assert.strictEqual(gotAudio[0].rate, 24000);
        assert.strictEqual(gotTools[0].name, 'delegate_to_agent');

        session.sendToolResult({ id: 'g1', name: 'delegate_to_agent', result: { ok: true } });
        assert.ok(sent.some(m => m.toolResponse?.functionResponses?.[0]?.id === 'g1'));
        session.close();
    });

    await test('skydive-tools maps frame coords accurately, executes Tier-1 reflexes, delegates Tier-2, and records traces', async () => {
        const reflexCalls = [];
        const delegated = [];
        const drawn = [];
        const frame = {
            width: 1024,
            height: 576,
            region: [100, 50, 2048, 1152],
            scale: 0.5,
            pointer: [512, 288],
            cursor: [1124, 626],
            data: Buffer.from('fakejpg').toString('base64'),
        };

        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-skydive-trace-'));
        const origCwd = process.cwd();
        process.chdir(tmpDir);
        try {
            const exec = skydiveTools.createExecutor({
                computer: {
                    reflexAction: async (kind, params) => {
                        reflexCalls.push({ kind, params });
                        return { ok: true };
                    },
                },
                getLatestFrame: () => frame,
                recordTraces: () => true,
                sessionId: () => 'unit-trace',
                onDraw: shape => drawn.push(shape),
                onDelegate: async (task, f) => {
                    delegated.push({ task, hasFrame: Boolean(f?.data) });
                    return { ok: true, status: 'started' };
                },
            });

            // 1. Tier-1 fast click: (200, 100) at scale 0.5 + region (100, 50) -> physical (500, 250).
            const cRes = await exec({ name: 'click_screen', args: { x: 200, y: 100, label: 'Run' }, userText: 'click run' });
            assert.strictEqual(cRes.ok, true);
            assert.strictEqual(cRes.x, 500);
            assert.strictEqual(cRes.y, 250);
            assert.strictEqual(reflexCalls[0].kind, 'click');

            // 2. Tier-1 annotation draw.
            const dRes = await exec({ name: 'draw_on_screen', args: { kind: 'circle', x: 200, y: 100, label: 'Here' } });
            assert.strictEqual(dRes.ok, true);
            assert.strictEqual(drawn.length, 1);
            assert.strictEqual(drawn[0].kind, 'circle');

            // 3. Tier-2 background delegation passes live frame directly.
            const gRes = await exec({ name: 'delegate_to_agent', args: { task: 'Refactor auth.js' } });
            assert.strictEqual(gRes.ok, true);
            assert.strictEqual(delegated[0].task, 'Refactor auth.js');
            assert.strictEqual(delegated[0].hasFrame, true);

            // 4. Trace recorder wrote trace.jsonl + frame jpg for future LoRA fine-tuning.
            const traceFile = path.join(tmpDir, '.skydive-traces', 'unit-trace', 'trace.jsonl');
            assert.ok(fs.existsSync(traceFile), 'trace.jsonl created');
            const lines = fs.readFileSync(traceFile, 'utf8').trim().split('\n').map(l => JSON.parse(l));
            assert.strictEqual(lines.length, 3);
            assert.strictEqual(lines[0].tool, 'click_screen');
            assert.ok(lines[0].frameFile.endsWith('.jpg'));
        } finally {
            process.chdir(origCwd);
        }
    });

    await test('Buddy Skydive mode starts live screen stream on unmute, streams frames, and stops stream on mute', async () => {
        const windows = [];
        class FakeWindow {
            constructor() {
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
        const streamCalls = [];
        const frameListeners = new Set();
        const reflexLog = [];
        const sentAi = [];
        let liveSession = null;

        buddy._test.reset();
        buddy._test.setPlatform('win32');
        buddy.configure({
            ai: {
                create: () => ({ conversationId: 'sky-conv-1' }),
                startOnPick: () => {},
                warm: async () => {},
                has: () => true,
                isBusy: () => false,
                send: async (...args) => { sentAi.push(args); return { success: true }; },
                observe: () => () => {},
            },
            computer: {
                pushToTalk: async () => ({ ok: true }),
                screenStream: async (cfg) => { streamCalls.push(cfg); return { ok: true }; },
                onScreenFrame: (fn) => { frameListeners.add(fn); return () => frameListeners.delete(fn); },
                latestScreenFrame: () => ({ width: 1024, height: 576, region: [0, 0, 1920, 1080], scale: 1024 / 1920, data: 'LIVEFRAME' }),
                reflexAction: async (kind, params) => { reflexLog.push({ kind, params }); return { ok: true }; },
                look: async () => { throw new Error('Should use 0 ms live frame instead of cold look()'); },
                seed: () => {},
                frameToScreen: () => ({ x: 400, y: 300 }),
                screenToFrame: () => ({ x: 400, y: 300 }),
            },
            liveOmni: {
                ...liveOmni,
                createSession: (opts) => {
                    liveSession = {
                        opts,
                        frames: [],
                        pcms: [],
                        toolResults: [],
                        closed: false,
                        isReady: () => true,
                        sendAudio: (buf, rate) => { liveSession.pcms.push({ len: buf.length, rate }); return true; },
                        sendFrame: (b64) => { liveSession.frames.push(b64); return true; },
                        sendToolResult: (r) => { liveSession.toolResults.push(r); return true; },
                        sendContext: () => true,
                        close: () => { liveSession.closed = true; },
                    };
                    return liveSession;
                },
            },
            settings: {
                get: () => ({
                    buddy: true,
                    buddyMode: 'duplex',
                    buddyLiveEngine: 'skydive',
                    buddySkydiveProvider: 'gemini-live',
                    buddySkydiveVision: true,
                    buddySkydiveFps: 4,
                    buddySkydiveReflexes: true,
                    voiceInput: true,
                    computerUse: true,
                }),
            },
            agents: {
                snapshot: () => ({ agents: [{ id: 'a1', name: 'Acestes', color: 'violet' }] }),
            },
            urlOf: () => 'http://localhost:5173/',
        });

        await buddy.sync();
        windows.forEach(w => buddy.ready(w.webContents));

        // Unmute opens Skydive session & turns off duplicate Parakeet STT.
        buddy.toggleMute(windows[0].webContents);
        assert.strictEqual(buddy._test.state().muted, false);
        assert.strictEqual(buddy._test.state().duplex.engine, 'skydive');
        assert.strictEqual(buddy._test.state().liveStt, false);
        assert.ok(liveSession && !liveSession.closed);

        // Ready starts 4 FPS screen stream.
        liveSession.opts.onReady();
        assert.strictEqual(streamCalls[0].on, true);
        assert.strictEqual(streamCalls[0].fps, 4);

        // Diff-gated frame from DesktopHelper streams right into live session.
        for (const fn of frameListeners) fn({ data: 'FRAME_JPEG_1' });
        assert.deepStrictEqual(liveSession.frames, ['FRAME_JPEG_1']);

        // Mic PCM forwards directly to Skydive session.
        buddy.duplexPcm(windows[0].webContents, { pcm: new Uint8Array(640), rate: 16000 });
        assert.strictEqual(liveSession.pcms.length, 1);

        // Incoming barge-in sends { clear: true } to flush WebAudio output immediately.
        liveSession.opts.onInterrupt();
        assert.ok(windows[0].sent.some(m => m.channel === 'buddy-duplex-audio' && m.payload?.clear === true));

        // Live model invokes Tier-1 fast click AND Tier-2 background delegation (with 0 ms live frame!).
        liveSession.opts.onToolCall({ id: 't1', name: 'click_screen', args: { x: 512, y: 288, label: 'Submit' } });
        liveSession.opts.onToolCall({ id: 't2', name: 'delegate_to_agent', args: { task: 'Run full test suite' } });
        await wait(30);

        assert.strictEqual(reflexLog.length, 1);
        assert.strictEqual(reflexLog[0].kind, 'click');
        assert.strictEqual(sentAi.length, 1, 'delegated to Acestes agent using 0 ms live frame');
        assert.strictEqual(liveSession.toolResults.length, 2);

        // Calling sync() while unmuted in Skydive mode must keep liveStt strictly OFF.
        await buddy.sync();
        assert.strictEqual(buddy._test.state().liveStt, false, 'sync() must not re-enable local Parakeet STT in Skydive mode');

        // A stray local-STT utterance must NEVER leak straight to the chat agent in Skydive mode.
        const sentBeforeStray = sentAi.length;
        buddy.duplexEvent(windows[0].webContents, { type: 'utterance', text: 'what model are you' });
        await wait(20);
        assert.strictEqual(sentAi.length, sentBeforeStray, 'Skydive mode must never dispatch stray local-STT utterances to chat model');

        // A live-omni error or disconnect must NOT silently fall back to Parakeet + chat model.
        liveSession.opts.onError('socket dropped');
        assert.strictEqual(buddy._test.state().liveStt, false, 'onError must keep liveStt OFF in Skydive mode');
        assert.strictEqual(buddy._test.state().duplex.engine, 'skydive', 'onError must stay in skydive engine instead of fallback');
        assert.strictEqual(buddy._test.state().duplex.connected, false);

        // Mute stops live screen stream and closes Skydive session.
        buddy.toggleMute(windows[0].webContents);
        assert.strictEqual(liveSession.closed, true);
        assert.strictEqual(streamCalls[streamCalls.length - 1].on, false);
    });

    console.log(`\n${failures ? `${failures} failed` : 'all passed'}`);
    process.exit(failures ? 1 : 0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
