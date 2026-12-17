/**
 * Tests for the Desktop Harness Bridge (`cloud-bridge.js`) and Cloud tool Zod
 * schema conversion (`tools.buildCloudToolDefinitions`).
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-test-cloud-bridge-'));

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '3.5.0', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: {
        isEncryptionAvailable: () => false,
    },
    shell: { openExternal: async () => {} },
    ipcMain: { handle: () => {}, on: () => {} },
    BrowserWindow: { getAllWindows: () => [] },
    Notification: class { show() {} },
};

let mockAi = {
    models: async () => [],
    hostCloudRun: async () => { throw new Error('Not configured'); },
};

const originalLoad = Module._load;
Module._load = function patched(request, parent, isMain) {
    if (request === 'electron') return electronStub;
    if (request === './ai' && parent?.filename?.endsWith('cloud-bridge.js')) return mockAi;
    return originalLoad.call(this, request, parent, isMain);
};

const tools = require(path.join(ROOT, 'ai', 'tools'));
const cloudBridge = require(path.join(ROOT, 'cloud-bridge'));
const aiSettings = require(path.join(ROOT, 'ai', 'settings'));

let passed = 0;
let failed = 0;

async function run(name, fn) {
    try {
        await fn();
        passed += 1;
        console.log(`  ok  ${name}`);
    } catch (err) {
        failed += 1;
        console.error(`  FAIL  ${name}`);
        console.error(err);
    }
}

async function main() {
    await run('buildCloudToolDefinitions converts OpenAI JSON schema into Zod shapes and visibleTools honors cloudTools', () => {
        const defs = tools.buildCloudToolDefinitions([
            {
                type: 'function',
                function: {
                    name: 'sandbox_command',
                    description: 'Run shell command on Cloud Computer',
                    parameters: {
                        type: 'object',
                        properties: {
                            command: { type: 'string', description: 'Shell command' },
                            timeout: { type: 'number' },
                            os: { type: 'string', enum: ['linux', 'windows'] },
                        },
                        required: ['command'],
                    },
                },
            },
        ]);

        assert.equal(defs.length, 1);
        assert.equal(defs[0].name, 'sandbox_command');
        assert.equal(defs[0].description, 'Run shell command on Cloud Computer');
        assert.ok(defs[0].shape.command);
        assert.ok(defs[0].shape.timeout);
        assert.ok(defs[0].shape.os);

        const visible = tools.visibleTools({ cloudTools: defs, allowLocalTools: false });
        assert.deepEqual(visible, defs);
    });

    await run('cloudBridge syncs models, claims a queued job, proxies a Cloud tool, streams deltas, and completes', async () => {
        const received = {
            sync: null,
            events: [],
            toolCalls: [],
            complete: null,
            disconnected: false,
        };
        let jobDelivered = false;

        const server = http.createServer((req, res) => {
            let body = '';
            req.on('data', chunk => { body += chunk; });
            req.on('end', () => {
                const json = body ? JSON.parse(body) : {};
                res.setHeader('Content-Type', 'application/json');
                if (req.url === '/api/desktop/bridge/sync') {
                    received.sync = json;
                    res.end(JSON.stringify({
                        ok: true,
                        bridgeId: 'bridge_test_1',
                        deviceName: json.deviceName,
                        enabled: true,
                        betaEnabled: true,
                        modelCount: (json.models || []).length,
                    }));
                    return;
                }
                if (req.url === '/api/desktop/bridge/poll') {
                    if (!jobDelivered) {
                        jobDelivered = true;
                        res.end(JSON.stringify({
                            ok: true,
                            betaEnabled: true,
                            enabled: true,
                            job: {
                                bridgeJobId: 'job_test_1',
                                conversationId: 'conv_1',
                                runtime: 'antigravity',
                                accountId: 'default',
                                modelId: 'gemini-4-neon-high',
                                effort: 'high',
                                systemPrompt: 'You are a cloud bot.',
                                promptText: 'Check the computer.',
                                providerSessionId: '',
                                images: [],
                                tools: [
                                    {
                                        type: 'function',
                                        function: {
                                            name: 'screenshot',
                                            description: 'Take screenshot',
                                            parameters: { type: 'object', properties: {} },
                                        },
                                    },
                                ],
                            },
                        }));
                    } else {
                        res.end(JSON.stringify({ ok: true, betaEnabled: true, enabled: true, job: null }));
                    }
                    return;
                }
                if (req.url === '/api/desktop/bridge/event') {
                    received.events.push(...(json.events || []));
                    res.end(JSON.stringify({ ok: true, cancelled: false }));
                    return;
                }
                if (req.url === '/api/desktop/bridge/tool') {
                    received.toolCalls.push(json);
                    res.end(JSON.stringify({
                        text: '{"ok":true}',
                        isError: false,
                        pausedForQuestion: false,
                        images: [{ mediaType: 'image/jpeg', data: 'abc123' }],
                    }));
                    return;
                }
                if (req.url === '/api/desktop/bridge/complete') {
                    received.complete = json;
                    res.end(JSON.stringify({ ok: true }));
                    return;
                }
                if (req.url === '/api/desktop/bridge/disconnect') {
                    received.disconnected = true;
                    res.end(JSON.stringify({ ok: true }));
                    return;
                }
                res.statusCode = 404;
                res.end(JSON.stringify({ error: 'Not found' }));
            });
        });

        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const port = server.address().port;

        aiSettings.set({ providers: ['antigravity', 'acestes-cloud'] });

        let capturedToolResult = null;
        mockAi.models = async ({ provider }) => {
            if (provider === 'antigravity') {
                return [{ value: 'gemini-4-neon-high', label: 'Gemini 4 Neon', short: 'Gemini 4', effort: ['high'] }];
            }
            return [];
        };

        mockAi.hostCloudRun = async ({ forwardTool, onEvent }) => ({
            runtime: 'antigravity',
            model: 'gemini-4-neon-high',
            session: {
                send: () => {
                    setTimeout(async () => {
                        onEvent({ type: 'session', sessionId: 'sess_agy_99' });
                        capturedToolResult = await forwardTool('screenshot', {});
                        onEvent({ type: 'text-delta', text: 'All ' });
                        onEvent({ type: 'text-delta', text: 'good!' });
                        onEvent({ type: 'assistant-text', text: 'All good!' });
                        onEvent({ type: 'result', subtype: 'success', usage: { input_tokens: 120, output_tokens: 45 } });
                    }, 30);
                },
                interrupt: async () => {},
                close: async () => {},
            },
        });

        cloudBridge.configure({
            getCredentials: () => ({ token: 'ac_live_test', apiBaseUrl: `http://127.0.0.1:${port}` }),
            getBridgeConfig: () => ({ enabled: true, deviceKey: 'desk-test-1', runtimes: ['antigravity'] }),
            isBetaEnabled: () => true,
            onStatusChange: () => {},
        });

        await cloudBridge.start();

        // Wait up to 4s for the poll + turn completion
        const deadline = Date.now() + 4500;
        while (!received.complete && Date.now() < deadline) {
            await new Promise(r => setTimeout(r, 80));
        }

        await cloudBridge.stop({ disconnect: true });
        await new Promise(resolve => server.close(resolve));

        assert.ok(received.sync, 'expected bridge sync');
        assert.deepEqual(received.sync.sharedRuntimes, ['antigravity']);
        assert.equal(received.sync.models.length, 1);
        assert.equal(received.sync.models[0].modelId, 'gemini-4-neon-high');

        assert.equal(received.toolCalls.length, 1);
        assert.equal(received.toolCalls[0].name, 'screenshot');
        assert.deepEqual(capturedToolResult.images, [{ mediaType: 'image/jpeg', data: 'abc123' }]);

        assert.ok(received.complete, 'expected bridge complete call');
        assert.equal(received.complete.status, 'completed');
        assert.equal(received.complete.finalText, 'All good!');
        assert.equal(received.complete.providerSessionId, 'sess_agy_99');
        assert.equal(received.complete.inputTokens, 120);
        assert.equal(received.complete.outputTokens, 45);
        assert.equal(received.complete.streamedText, true);
        assert.equal(received.disconnected, true);

        const streamedCombined = received.events
            .filter(e => e.type === 'assistant-delta')
            .map(e => e.text)
            .join('');
        assert.equal(streamedCombined, 'All good!');
    });

    try { fs.rmSync(userData, { recursive: true, force: true }); } catch {}
    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
