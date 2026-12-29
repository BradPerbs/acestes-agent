/**
 * Judge0 provider unit tests: bring-your-own-key self-hosted (optional
 * X-Auth-Token / X-Auth-User) and RapidAPI (X-RapidAPI-Key + X-RapidAPI-Host)
 * modes, synchronous wait=true and async polling fallback, language listing
 * and name resolution, auth/rate-limit/timeout/cancellation errors, secret
 * scrubbing, settings sanitization, and tool/prompt wiring.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-test-judge0-'));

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

const judge0 = require(path.join(ROOT, 'ai', 'judge0'));
const tools = require(path.join(ROOT, 'ai', 'tools'));
const settingsMod = require(path.join(ROOT, 'ai', 'settings'));
const prompt = require(path.join(ROOT, 'ai', 'prompt'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
    judge0._test.reset();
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
        judge0: true,
        judge0Mode: 'self-hosted',
        judge0BaseUrl: 'http://localhost:2358',
        judge0RapidApiHost: 'judge0-ce.p.rapidapi.com',
        judge0Timeout: 30,
        ...overrides,
    };
    return {
        id: 'conv-j0-1',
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

const SAMPLE_LANGUAGES = [
    { id: 71, name: 'Python (3.8.1)' },
    { id: 63, name: 'JavaScript (Node.js 12.14.0)' },
    { id: 73, name: 'Rust (1.40.0)' },
];

async function run() {
    console.log('judge0');

    await check('self-hosted mode: Test Connection checks /languages and /about with optional X-Auth headers', async () => {
        const calls = [];
        judge0.configure({
            fetch: async (url, init) => {
                calls.push({ url, headers: init.headers });
                if (url.endsWith('/languages')) return jsonReply(200, SAMPLE_LANGUAGES);
                if (url.endsWith('/about')) return jsonReply(200, { version: '1.14.0' });
                return jsonReply(404, {});
            },
        });
        const res = await judge0.check({
            mode: 'self-hosted',
            baseUrl: 'http://localhost:2358/',
            authToken: 'my-token-123',
            authUser: 'my-user-456',
        });
        assert.strictEqual(res.ok, true);
        assert.strictEqual(res.mode, 'self-hosted');
        assert.strictEqual(res.languageCount, 3);
        assert.strictEqual(res.version, '1.14.0');
        assert.strictEqual(calls[0].url, 'http://localhost:2358/languages');
        assert.strictEqual(calls[0].headers['X-Auth-Token'], 'my-token-123');
        assert.strictEqual(calls[0].headers['X-Auth-User'], 'my-user-456');
        assert.strictEqual(calls[0].headers['X-RapidAPI-Key'], undefined);
    });

    await check('self-hosted mode: synchronous submission with stdin, limits, language name lookup, and secret scrubbing', async () => {
        const calls = [];
        judge0.configure({
            fetch: async (url, init) => {
                const body = init.body ? JSON.parse(init.body) : null;
                calls.push({ method: init.method, url, body });
                if (url.endsWith('/languages')) return jsonReply(200, SAMPLE_LANGUAGES);
                if (url.includes('/submissions?base64_encoded=false&wait=true')) {
                    return jsonReply(201, {
                        token: 'tok-sync-1',
                        stdout: 'result=42 token=my-secret-token-777\n',
                        stderr: null,
                        compile_output: null,
                        status: { id: 3, description: 'Accepted' },
                        time: '0.015',
                        memory: 3420,
                    });
                }
                return jsonReply(404, {});
            },
        });

        const api = judge0.apiFor(makeState({}, { 'judge0-token': 'my-secret-token-777' }));
        const out = await api.runCode({
            language: 'python',
            source_code: 'print(int(input()) * 2)',
            stdin: '21\n',
            cpu_time_limit: 5,
            memory_limit: 128000,
        });
        assert.strictEqual(out.language_id, 71);
        assert.strictEqual(out.language, 'Python (3.8.1)');
        assert.strictEqual(out.stdout, 'result=42 token=••••\n');
        assert.strictEqual(out.stderr, null);
        assert.strictEqual(out.compile_output, null);
        assert.deepStrictEqual(out.status, { id: 3, description: 'Accepted' });
        assert.strictEqual(out.time, '0.015');
        assert.strictEqual(out.memory, 3420);

        const subCall = calls.find(c => c.method === 'POST');
        assert.strictEqual(subCall.body.language_id, 71);
        assert.strictEqual(subCall.body.stdin, '21\n');
        assert.strictEqual(subCall.body.cpu_time_limit, 5);
        assert.strictEqual(subCall.body.memory_limit, 128000);
    });

    await check('async polling fallback when wait=true is disabled (HTTP 400) or returns queued status', async () => {
        let polls = 0;
        judge0.configure({
            sleep: async () => {},
            poll: { intervalMs: 1, maxAttempts: 5 },
            fetch: async (url, init) => {
                if (url.includes('wait=true') && init.method === 'POST') {
                    return jsonReply(400, { error: 'wait not allowed on this instance' });
                }
                if (url.includes('wait=false') && init.method === 'POST') {
                    return jsonReply(201, { token: 'tok-async-9' });
                }
                if (url.includes('/submissions/tok-async-9') && init.method === 'GET') {
                    polls += 1;
                    if (polls === 1) {
                        return jsonReply(200, { token: 'tok-async-9', status: { id: 2, description: 'Processing' } });
                    }
                    return jsonReply(200, {
                        token: 'tok-async-9',
                        stdout: 'async ok\n',
                        stderr: '',
                        compile_output: '',
                        status: { id: 3, description: 'Accepted' },
                        time: '0.020',
                        memory: 4096,
                    });
                }
                return jsonReply(404, {});
            },
        });

        const api = judge0.apiFor(makeState());
        const out = await api.runCode({ language_id: 71, source_code: 'print("async ok")' });
        assert.strictEqual(polls, 2);
        assert.strictEqual(out.stdout, 'async ok\n');
        assert.strictEqual(out.status.description, 'Accepted');
    });

    await check('RapidAPI mode: sends X-RapidAPI-Key and X-RapidAPI-Host for CE and Extra CE', async () => {
        const missing = await judge0.check({ mode: 'rapidapi', rapidApiKey: '' });
        assert.strictEqual(missing.ok, false);
        assert.strictEqual(missing.kind, 'auth');

        const seen = [];
        judge0.configure({
            fetch: async (url, init) => {
                seen.push({ url, headers: init.headers });
                if (url.endsWith('/languages')) return jsonReply(200, SAMPLE_LANGUAGES);
                if (url.endsWith('/about')) return jsonReply(404, {}); // tolerated
                if (url.includes('/submissions')) {
                    return jsonReply(200, {
                        stdout: 'rapid ok\n',
                        stderr: null,
                        compile_output: null,
                        status: { id: 3, description: 'Accepted' },
                        time: '0.01',
                        memory: 2048,
                    });
                }
                return jsonReply(404, {});
            },
        });

        const checked = await judge0.check({
            mode: 'rapidapi',
            rapidApiHost: 'judge0-extra-ce.p.rapidapi.com',
            rapidApiKey: 'rapid-user-key-999',
        });
        assert.strictEqual(checked.ok, true);
        assert.strictEqual(checked.languageCount, 3);
        assert.strictEqual(seen[0].url, 'https://judge0-extra-ce.p.rapidapi.com/languages');
        assert.strictEqual(seen[0].headers['X-RapidAPI-Key'], 'rapid-user-key-999');
        assert.strictEqual(seen[0].headers['X-RapidAPI-Host'], 'judge0-extra-ce.p.rapidapi.com');

        const api = judge0.apiFor(
            makeState(
                { judge0Mode: 'rapidapi', judge0RapidApiHost: 'judge0-ce.p.rapidapi.com' },
                { 'judge0-rapidapi': 'rapid-user-key-999' },
            ),
        );
        const langs = await api.listLanguages({ query: 'rust' });
        assert.strictEqual(langs.count, 1);
        assert.strictEqual(langs.languages[0].id, 73);

        const ran = await api.runCode({ language_id: 73, source_code: 'fn main() {}' });
        assert.strictEqual(ran.mode, 'rapidapi');
        assert.strictEqual(ran.stdout, 'rapid ok\n');
    });

    await check('auth error (401/403), rate limit (429), unreachable, timeout, and cancellation', async () => {
        judge0.configure({
            fetch: async () => jsonReply(403, { message: 'You are not subscribed to this API.' }),
        });
        const authErr = await judge0.check({ mode: 'rapidapi', rapidApiKey: 'bad' });
        assert.strictEqual(authErr.ok, false);
        assert.strictEqual(authErr.kind, 'auth');
        assert.strictEqual(authErr.status, 403);

        judge0.configure({
            fetch: async () => jsonReply(429, { message: 'Too Many Requests' }),
        });
        const rateErr = await judge0.check({ mode: 'rapidapi', rapidApiKey: 'ok' });
        assert.strictEqual(rateErr.ok, false);
        assert.strictEqual(rateErr.kind, 'rate_limit');

        judge0.configure({
            fetch: async () => { throw new Error('connect ECONNREFUSED'); },
        });
        const netErr = await judge0.check({ mode: 'self-hosted', baseUrl: 'http://localhost:2358' });
        assert.strictEqual(netErr.ok, false);
        assert.strictEqual(netErr.kind, 'unreachable');

        judge0.configure({
            fetch: async () => {
                const err = new Error('Request timed out');
                err.name = 'TimeoutError';
                throw err;
            },
        });
        const toErr = await judge0.check({ mode: 'self-hosted', timeout: 5 });
        assert.strictEqual(toErr.ok, false);
        assert.strictEqual(toErr.kind, 'timeout');

        judge0.configure({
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
        const abortErr = await judge0.check({ mode: 'self-hosted', signal: ac.signal });
        assert.strictEqual(abortErr.ok, false);
        assert.strictEqual(abortErr.kind, 'aborted');
    });

    await check('tools visibility, settings sanitization, and prompt integration', async () => {
        const offTools = tools.visibleTools({ judge0: false }).map(t => t.name);
        assert.strictEqual(offTools.includes('judge0_run_code'), false);

        const onTools = tools.visibleTools({ judge0: true }).map(t => t.name);
        assert.strictEqual(onTools.includes('judge0_run_code'), true);
        assert.strictEqual(onTools.includes('judge0_list_languages'), true);

        const sanitized = settingsMod._test.sanitize({
            judge0: true,
            judge0Mode: 'rapidapi',
            judge0BaseUrl: 'ftp://bad-proto',
            judge0RapidApiHost: 'https://judge0-extra-ce.p.rapidapi.com/extra',
            judge0Timeout: 1,
        });
        assert.strictEqual(sanitized.judge0, true);
        assert.strictEqual(sanitized.judge0Mode, 'rapidapi');
        assert.strictEqual(sanitized.judge0BaseUrl, 'http://localhost:2358');
        assert.strictEqual(sanitized.judge0RapidApiHost, 'judge0-extra-ce.p.rapidapi.com');
        assert.strictEqual(sanitized.judge0Timeout, 5);

        const built = prompt.build({ judge0: true });
        assert.match(built, /## Judge0/);
        assert.match(built, /judge0_list_languages/);
    });

    fs.rmSync(userData, { recursive: true, force: true });
    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
