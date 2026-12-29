/**
 * Microsandbox provider unit tests: unified local JSON-RPC and Microsandbox
 * Cloud REST/HTTP modes, session create/reuse/stop, command and code execution,
 * auth errors, unreachable server, timeouts, cancellation, secret scrubbing,
 * settings sanitization, and tool/prompt wiring.
 *
 * Uses mocked HTTP (`microsandbox.configure({ fetch })`) so no live server or
 * cloud account is required.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-test-microsandbox-'));

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', getAppPath: () => path.join(__dirname, '..'), on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: { isEncryptionAvailable: () => false, encryptString: () => { throw new Error('unavailable'); }, decryptString: () => { throw new Error('unavailable'); } },
    ipcMain: { handle: () => {}, on: () => {} },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const microsandbox = require(path.join(ROOT, 'ai', 'microsandbox'));
const tools = require(path.join(ROOT, 'ai', 'tools'));
const settingsMod = require(path.join(ROOT, 'ai', 'settings'));
const prompt = require(path.join(ROOT, 'ai', 'prompt'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
    microsandbox._test.reset();
    try {
        await fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.stack || error.message}`);
    }
}

const jsonReply = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
});

function makeState(overrides = {}, secretMap = {}) {
    const s = {
        microsandbox: true,
        microsandboxMode: 'local',
        microsandboxLocalUrl: 'http://127.0.0.1:5555',
        microsandboxCloudUrl: 'https://api.microsandbox.dev',
        microsandboxNamespace: 'default',
        microsandboxImage: 'microsandbox/python',
        microsandboxTimeout: 30,
        ...overrides,
    };
    return {
        id: 'conv-msb-1',
        settings: () => s,
        resolveSecrets: (text) => {
            for (const [k, v] of Object.entries(secretMap)) {
                if (text === `{{secret:${k}}}`) return v;
            }
            return text;
        },
        scrub: (text) => {
            let out = String(text ?? '');
            for (const v of Object.values(secretMap)) {
                if (v && out.includes(v)) out = out.split(v).join('••••');
            }
            return out;
        },
    };
}

async function run() {
    console.log('microsandbox');

    await check('local mode: Test Connection succeeds without API key and sends JSON-RPC to /api/v1/rpc', async () => {
        const calls = [];
        microsandbox.configure({
            fetch: async (url, init) => {
                calls.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) });
                return jsonReply(200, {
                    jsonrpc: '2.0',
                    id: '1',
                    result: { sandboxes: [{ name: 'py-1', namespace: 'default', running: true }] },
                });
            },
        });
        const res = await microsandbox.check({ mode: 'local', localUrl: 'http://127.0.0.1:5555' });
        assert.strictEqual(res.ok, true);
        assert.strictEqual(res.mode, 'local');
        assert.strictEqual(res.running, 1);
        assert.strictEqual(calls.length, 1);
        assert.strictEqual(calls[0].url, 'http://127.0.0.1:5555/api/v1/rpc');
        assert.strictEqual(calls[0].headers.Authorization, undefined);
        assert.strictEqual(calls[0].body.method, 'sandbox.metrics.get');
    });

    await check('local mode: optional API key is sent as Bearer header', async () => {
        let authHeader = '';
        microsandbox.configure({
            fetch: async (url, init) => {
                authHeader = init.headers.Authorization || '';
                return jsonReply(200, { jsonrpc: '2.0', id: '1', result: { sandboxes: [] } });
            },
        });
        const res = await microsandbox.check({ mode: 'local', localUrl: 'http://localhost:5555', apiKey: 'local-secret-123' });
        assert.strictEqual(res.ok, true);
        assert.strictEqual(authHeader, 'Bearer local-secret-123');
    });

    await check('local mode: unreachable server returns clear inline error', async () => {
        microsandbox.configure({
            fetch: async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:5555'); },
        });
        const res = await microsandbox.check({ mode: 'local', localUrl: 'http://127.0.0.1:5555' });
        assert.strictEqual(res.ok, false);
        assert.strictEqual(res.kind, 'unreachable');
        assert.match(res.error, /msb server start/i);
    });

    await check('local mode: 401 returns invalid API key error', async () => {
        microsandbox.configure({
            fetch: async () => jsonReply(401, { error: { message: 'unauthorized' } }),
        });
        const res = await microsandbox.check({ mode: 'local', apiKey: 'bad-key' });
        assert.strictEqual(res.ok, false);
        assert.strictEqual(res.kind, 'auth');
        assert.strictEqual(res.status, 401);
        assert.match(res.error, /401\/403/);
    });

    await check('local mode: session create, reuse, exec, REPL runCode with fallback, list, stop, and secret scrubbing', async () => {
        const rpcMethods = [];
        let clock = 1000;
        microsandbox.configure({
            now: () => { clock += 25; return clock; },
            fetch: async (url, init) => {
                const req = JSON.parse(init.body);
                rpcMethods.push(req.method);
                if (req.method === 'sandbox.start') {
                    return jsonReply(200, { jsonrpc: '2.0', id: req.id, result: { status: 'running', sandbox: req.params.sandbox } });
                }
                if (req.method === 'sandbox.command.run') {
                    return jsonReply(200, {
                        jsonrpc: '2.0',
                        id: req.id,
                        result: {
                            status: 'completed',
                            exit_code: 0,
                            output: [
                                { stream: 'stdout', text: 'out: local-secret-9999' },
                                { stream: 'stderr', text: 'warn line' },
                            ],
                        },
                    });
                }
                if (req.method === 'sandbox.repl.run') {
                    // Simulate REPL disabled for nodejs to test clean command fallback.
                    if (req.params.language === 'node') {
                        return jsonReply(200, {
                            jsonrpc: '2.0',
                            id: req.id,
                            error: { code: -32600, message: 'Node.js language support is not enabled' },
                        });
                    }
                    return jsonReply(200, {
                        jsonrpc: '2.0',
                        id: req.id,
                        result: {
                            status: 'completed',
                            output: [{ stream: 'stdout', text: '42' }],
                        },
                    });
                }
                if (req.method === 'sandbox.metrics.get') {
                    return jsonReply(200, {
                        jsonrpc: '2.0',
                        id: req.id,
                        result: { sandboxes: [{ name: 'worker-1', namespace: 'default', running: true }] },
                    });
                }
                if (req.method === 'sandbox.stop') {
                    return jsonReply(200, { jsonrpc: '2.0', id: req.id, result: { status: 'stopped' } });
                }
                return jsonReply(404, {});
            },
        });

        const api = microsandbox.apiFor(makeState({}, { 'microsandbox-local': 'local-secret-9999' }));
        const started = await api.start({ sandbox: 'worker-1', image: 'microsandbox/python', memory: 512, cpus: 1 });
        assert.strictEqual(started.sandbox, 'worker-1');
        assert.strictEqual(started.activeSession, 'worker-1');

        // Reuse session without starting again.
        const ran = await api.exec({ command: 'sh', args: ['-c', 'echo hi'] });
        assert.strictEqual(ran.sandbox, 'worker-1');
        assert.strictEqual(ran.exitCode, 0);
        assert.strictEqual(ran.success, true);
        assert.strictEqual(ran.stdout, 'out: ••••'); // secret scrubbed
        assert.strictEqual(ran.stderr, 'warn line');
        assert.strictEqual(ran.durationMs, 25);

        // REPL python succeeds directly.
        const py = await api.runCode({ language: 'python', code: 'print(6 * 7)' });
        assert.strictEqual(py.stdout, '42');
        assert.strictEqual(py.language, 'python');

        // REPL node falls back to sandbox.command.run cleanly.
        const js = await api.runCode({ language: 'javascript', code: 'console.log(1)' });
        assert.strictEqual(js.language, 'node');
        assert.strictEqual(js.exitCode, 0);

        const listed = await api.list();
        assert.strictEqual(listed.activeSession, 'worker-1');
        assert.strictEqual(listed.sandboxes.length, 1);

        const stopped = await api.stop();
        assert.strictEqual(stopped.status, 'stopped');
        assert.deepStrictEqual(rpcMethods, [
            'sandbox.start',
            'sandbox.command.run',
            'sandbox.repl.run',
            'sandbox.repl.run',
            'sandbox.command.run',
            'sandbox.metrics.get',
            'sandbox.stop',
        ]);
    });

    await check('cloud mode: Test Connection checks /v1/me/org with Bearer key and handles missing/invalid key', async () => {
        const missing = await microsandbox.check({ mode: 'cloud', apiKey: '' });
        assert.strictEqual(missing.ok, false);
        assert.strictEqual(missing.kind, 'auth');

        const seen = [];
        microsandbox.configure({
            fetch: async (url, init) => {
                seen.push({ url, auth: init.headers.Authorization });
                if (init.headers.Authorization === 'Bearer msb_bad') {
                    return jsonReply(401, { error: { code: 'invalid_api_key', message: 'unauthorized' } });
                }
                return jsonReply(200, { id: 'org_1', name: 'Acme Labs', slug: 'acme', role: 'owner' });
            },
        });

        const bad = await microsandbox.check({ mode: 'cloud', apiKey: 'msb_bad' });
        assert.strictEqual(bad.ok, false);
        assert.strictEqual(bad.kind, 'auth');
        assert.strictEqual(bad.status, 401);

        const ok = await microsandbox.check({ mode: 'cloud', apiKey: 'msb_valid_key_123' });
        assert.strictEqual(ok.ok, true);
        assert.strictEqual(ok.mode, 'cloud');
        assert.strictEqual(ok.org.name, 'Acme Labs');
        assert.strictEqual(seen[1].url, 'https://api.microsandbox.dev/v1/me/org');
        assert.strictEqual(seen[1].auth, 'Bearer msb_valid_key_123');
    });

    await check('cloud mode: create, reuse, HTTP exec, list, and stop/destroy via official REST endpoints', async () => {
        const calls = [];
        const sandboxes = new Map();
        microsandbox.configure({
            findCli: () => null, // exercise pure HTTP cloud path
            fetch: async (url, init) => {
                const body = init.body ? JSON.parse(init.body) : null;
                calls.push({ method: init.method, url, auth: init.headers.Authorization, body });
                const parsed = new URL(url);
                if (parsed.pathname === '/v1/sandboxes/by-name/cloud-box' && init.method === 'GET') {
                    const found = sandboxes.get('cloud-box');
                    return found ? jsonReply(200, found) : jsonReply(404, { error: { code: 'sandbox_not_found', message: 'not found' } });
                }
                if (parsed.pathname === '/v1/sandboxes' && init.method === 'POST') {
                    const rec = { id: 'sb_cloud_1', name: body.spec.name, status: 'running', slug: 'cloud-box', compute: 'shared', ephemeral: false };
                    sandboxes.set(rec.name, rec);
                    return jsonReply(200, rec);
                }
                if (parsed.pathname === '/v1/sandboxes/sb_cloud_1/exec' && init.method === 'POST') {
                    return jsonReply(200, { stdout: 'hello from cloud msb_cloud_secret_888\n', stderr: '', exit_code: 0 });
                }
                if (parsed.pathname === '/v1/sandboxes' && init.method === 'GET') {
                    return jsonReply(200, { data: [...sandboxes.values()], has_more: false });
                }
                if (parsed.pathname === '/v1/sandboxes/sb_cloud_1' && init.method === 'DELETE') {
                    sandboxes.delete('cloud-box');
                    return jsonReply(200, { id: 'sb_cloud_1', name: 'cloud-box', status: 'deleting' });
                }
                return jsonReply(404, { error: { message: 'unexpected route' } });
            },
        });

        const api = microsandbox.apiFor(
            makeState({ microsandboxMode: 'cloud' }, { microsandbox: 'msb_cloud_secret_888' }),
        );
        const started = await api.start({ sandbox: 'cloud-box', image: 'python:3.12', cpus: 2, memory: 1024 });
        assert.strictEqual(started.id, 'sb_cloud_1');
        assert.strictEqual(started.mode, 'cloud');
        assert.strictEqual(started.reused, false);

        const ran = await api.exec({ command: 'python3', args: ['-c', 'print(1)'] });
        assert.strictEqual(ran.mode, 'cloud');
        assert.strictEqual(ran.exitCode, 0);
        assert.strictEqual(ran.stdout, 'hello from cloud ••••\n');

        const listed = await api.list();
        assert.strictEqual(listed.sandboxes.length, 1);
        assert.strictEqual(listed.sandboxes[0].id, 'sb_cloud_1');

        const destroyed = await api.stop({ destroy: true });
        assert.strictEqual(destroyed.destroyed, true);
        assert.strictEqual(calls.every(c => c.auth === 'Bearer msb_cloud_secret_888'), true);
    });

    await check('cloud mode: msb CLI exec passes API key strictly via env and never CLI args', async () => {
        let cliCall = null;
        microsandbox.configure({
            findCli: () => '/usr/local/bin/msb',
            runCli: async (bin, args, opts) => {
                cliCall = { bin, args, opts };
                return { stdout: 'cli ok\n', stderr: '', exitCode: 0, success: true, durationMs: 12 };
            },
            fetch: async (url) => {
                if (url.includes('/by-name/')) {
                    return jsonReply(200, { id: 'sb_cli_1', name: 'cli-box', status: 'running' });
                }
                return jsonReply(200, {});
            },
        });

        const api = microsandbox.apiFor(
            makeState({ microsandboxMode: 'cloud' }, { microsandbox: 'msb_env_only_secret' }),
        );
        await api.start({ sandbox: 'cli-box' });
        const ran = await api.exec({ command: 'uname', args: ['-a'] });
        assert.strictEqual(ran.stdout, 'cli ok\n');
        assert.strictEqual(cliCall.bin, '/usr/local/bin/msb');
        assert.deepStrictEqual(cliCall.args, ['exec', 'cli-box', '--', 'uname', '-a']);
        assert.strictEqual(cliCall.args.join(' ').includes('msb_env_only_secret'), false);
        assert.strictEqual(cliCall.opts.env.MSB_BACKEND, 'remote');
        assert.strictEqual(cliCall.opts.env.MSB_API_KEY, 'msb_env_only_secret');
    });

    await check('timeout and AbortSignal cancellation propagate cleanly', async () => {
        microsandbox.configure({
            fetch: async (url, init) => new Promise((resolve, reject) => {
                init.signal.addEventListener('abort', () => {
                    const err = new Error('aborted');
                    err.name = 'AbortError';
                    reject(err);
                });
            }),
        });

        const ac = new AbortController();
        setTimeout(() => ac.abort(), 15);
        const cancelled = await microsandbox.check({ mode: 'local', timeout: 10, signal: ac.signal });
        assert.strictEqual(cancelled.ok, false);
        assert.strictEqual(cancelled.kind, 'aborted');

        // Timeout check using a short AbortSignal timeout error simulation.
        microsandbox.configure({
            fetch: async () => {
                const err = new Error('The operation timed out');
                err.name = 'TimeoutError';
                throw err;
            },
        });
        const timedOut = await microsandbox.check({ mode: 'cloud', apiKey: 'msb_123', timeout: 5 });
        assert.strictEqual(timedOut.ok, false);
        assert.strictEqual(timedOut.kind, 'timeout');
        assert.match(timedOut.error, /timed out/i);
    });

    await check('tools visibility, settings sanitization, and prompt integration', async () => {
        const offTools = tools.visibleTools({ microsandbox: false }).map(t => t.name);
        assert.strictEqual(offTools.includes('microsandbox_exec'), false);

        const onTools = tools.visibleTools({ microsandbox: true }).map(t => t.name);
        assert.strictEqual(onTools.includes('microsandbox_start'), true);
        assert.strictEqual(onTools.includes('microsandbox_exec'), true);
        assert.strictEqual(onTools.includes('microsandbox_run_code'), true);
        assert.strictEqual(onTools.includes('microsandbox_list'), true);
        assert.strictEqual(onTools.includes('microsandbox_stop'), true);

        const sanitized = settingsMod._test.sanitize({
            microsandbox: true,
            microsandboxMode: 'cloud',
            microsandboxLocalUrl: 'javascript:alert(1)',
            microsandboxCloudUrl: 'https://api.microsandbox.dev/',
            microsandboxTimeout: 9999,
        });
        assert.strictEqual(sanitized.microsandbox, true);
        assert.strictEqual(sanitized.microsandboxMode, 'cloud');
        assert.strictEqual(sanitized.microsandboxLocalUrl, 'http://127.0.0.1:5555');
        assert.strictEqual(sanitized.microsandboxCloudUrl, 'https://api.microsandbox.dev');
        assert.strictEqual(sanitized.microsandboxTimeout, 600);

        const built = prompt.build({ microsandbox: true, microsandboxMode: 'cloud' });
        assert.match(built, /## Microsandbox/);
        assert.match(built, /microsandbox_run_code/);
    });

    fs.rmSync(userData, { recursive: true, force: true });
    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
