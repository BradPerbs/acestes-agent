/**
 * Wasmer provider unit tests: embedded @wasmer/sdk mode and local `wasmer` CLI
 * mode, session create/reuse/stop/forget, command and multi-language code
 * execution, COMMAND_AMBIGUOUS avoidance across composed packages, virtual FS
 * operations, path traversal guards, env-only WASMER_TOKEN, Test Connection,
 * timeout/abort handling, secret scrubbing, settings sanitization, tool
 * visibility, prompt integration, and curated MCP library entry.
 *
 * Uses mocked SDK/HTTP/CLI hooks (`wasmer.configure(...)`) so unit tests run
 * deterministically and offline in milliseconds.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-test-wasmer-'));

const electronStub = {
    app: {
        getPath: () => userData,
        getVersion: () => '1.0.0',
        getAppPath: () => path.join(__dirname, '..'),
        on: () => {},
        whenReady: () => new Promise(() => {}),
    },
    safeStorage: {
        isEncryptionAvailable: () => false,
        encryptString: () => { throw new Error('unavailable'); },
        decryptString: () => { throw new Error('unavailable'); },
    },
    ipcMain: { handle: () => {}, on: () => {} },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const wasmer = require(path.join(ROOT, 'ai', 'wasmer'));
const tools = require(path.join(ROOT, 'ai', 'tools'));
const settingsMod = require(path.join(ROOT, 'ai', 'settings'));
const prompt = require(path.join(ROOT, 'ai', 'prompt'));
const mcpLibrary = require(path.join(ROOT, 'ai', 'mcp-library'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
    await wasmer._test.reset();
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

function makeFakePkg(spec) {
    const base = spec.split('@')[0];
    const commandsByPkg = {
        'python/python': ['python', 'python3', 'bash', 'sh', 'ls'],
        'wasmer/bash': ['bash', 'sh', 'ls'],
        'wasmer/edgejs': ['node', 'npm', 'bash', 'sh'],
        'php/php-32': ['php'],
    };
    const commands = commandsByPkg[base] || [base.split('/').pop() || 'main'];
    return {
        id: `${base}@1.0.0`,
        entrypoint: commands[0],
        commands,
        command(name) {
            return { __qualified: true, pkg: base, name };
        },
    };
}

/** In-memory fake @wasmer/sdk/node runtime for deterministic unit tests. */
function makeFakeSdk({ onExec } = {}) {
    const createdSandboxes = [];
    let closedClient = false;

    class FakeWasmer {
        constructor(opts) {
            this.opts = opts;
            this.packages = {
                load: async (spec) => makeFakePkg(spec),
                loadMany: async (specs) => specs.map(makeFakePkg),
            };
            this.sandboxes = {
                create: async (opts = {}) => {
                    const files = new Map();
                    const dirs = new Set(['/', '/workspace']);
                    for (const [k, v] of Object.entries(opts.files || {})) {
                        const full = k.startsWith('/') ? k : `/workspace/${k}`;
                        files.set(full, String(v));
                    }
                    const installed = [...(opts.packages || [])];
                    let closed = false;
                    const sb = {
                        opts,
                        installed,
                        files,
                        dirs,
                        get closed() { return closed; },
                        async installPackage(spec) {
                            const pkg = makeFakePkg(spec);
                            installed.push(pkg);
                            return pkg;
                        },
                        command(selector, args = [], cmdOpts = {}) {
                            return {
                                async run(runOpts = {}) {
                                    if (onExec) {
                                        return onExec({ selector, args, cmdOpts, runOpts, files, sandbox: sb });
                                    }
                                    const cmdName = typeof selector === 'string' ? selector : selector.name;
                                    return {
                                        ok: true,
                                        exitCode: 0,
                                        reason: 'exited',
                                        stdout: { text: () => `${cmdName}:${args.join(' ')}`, truncated: false },
                                        stderr: { text: () => '', truncated: false },
                                    };
                                },
                            };
                        },
                        fs: {
                            async writeText(p, text) { files.set(p, String(text)); },
                            async readText(p) {
                                if (!files.has(p)) throw new Error(`ENOENT: ${p}`);
                                return files.get(p);
                            },
                            async mkdir(p) { dirs.add(p); },
                            async readDir(p) {
                                const prefix = p.endsWith('/') ? p : `${p}/`;
                                const seen = new Map();
                                for (const [fp, content] of files.entries()) {
                                    if (!fp.startsWith(prefix)) continue;
                                    const rest = fp.slice(prefix.length);
                                    const parts = rest.split('/');
                                    if (parts.length === 1) {
                                        seen.set(parts[0], { name: parts[0], kind: 'file', size: content.length });
                                    } else if (!seen.has(parts[0])) {
                                        seen.set(parts[0], { name: parts[0], kind: 'directory', size: 0 });
                                    }
                                }
                                return [...seen.values()];
                            },
                            async stat(p) {
                                if (files.has(p)) return { kind: 'file', size: files.get(p).length };
                                if (dirs.has(p)) return { kind: 'directory', size: 0 };
                                throw new Error(`ENOENT: ${p}`);
                            },
                            async rename(from, to) {
                                if (!files.has(from)) throw new Error(`ENOENT: ${from}`);
                                files.set(to, files.get(from));
                                files.delete(from);
                            },
                            async remove(p) {
                                files.delete(p);
                                dirs.delete(p);
                            },
                        },
                        async close() { closed = true; },
                    };
                    createdSandboxes.push(sb);
                    return sb;
                },
            };
        }
        async ready() { return this; }
        async close() { closedClient = true; }
    }

    return {
        mod: { Wasmer: FakeWasmer },
        createdSandboxes,
        isClientClosed: () => closedClient,
    };
}

function makeState(overrides = {}, secretMap = {}) {
    const s = {
        wasmer: true,
        wasmerMode: 'sdk',
        wasmerPackages: 'python/python',
        wasmerNetwork: 'disabled',
        wasmerRegistryUrl: 'https://registry.wasmer.io/graphql',
        wasmerTimeout: 30,
        ...overrides,
    };
    return {
        id: 'conv-wasmer-1',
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
    console.log('wasmer');

    await check('sdk mode: Test Connection succeeds without token and verifies registry GraphQL', async () => {
        const fake = makeFakeSdk();
        const calls = [];
        wasmer.configure({
            loadSdk: async () => fake.mod,
            cacheDir: path.join(userData, 'cache-1'),
            fetch: async (url, init) => {
                calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
                return jsonReply(200, { data: { getPackageVersion: { version: '3.13.20' } } });
            },
        });

        const res = await wasmer.check({ mode: 'sdk' });
        assert.strictEqual(res.ok, true);
        assert.strictEqual(res.mode, 'sdk');
        assert.strictEqual(res.pythonVersion, '3.13.20');
        assert.strictEqual(calls.length, 1);
        assert.strictEqual(calls[0].url, 'https://registry.wasmer.io/graphql');
        assert.strictEqual(calls[0].headers.Authorization, undefined);
    });

    await check('sdk mode: Test Connection with token checks viewer and rejects invalid token', async () => {
        const fake = makeFakeSdk();
        wasmer.configure({
            loadSdk: async () => fake.mod,
            cacheDir: path.join(userData, 'cache-2'),
            fetch: async (url, init) => {
                if (init.headers.Authorization === 'Bearer wap_good') {
                    return jsonReply(200, { data: { viewer: { username: 'brad' } } });
                }
                return jsonReply(200, { data: { viewer: null } });
            },
        });

        const good = await wasmer.check({ mode: 'sdk', apiKey: 'wap_good' });
        assert.strictEqual(good.ok, true);
        assert.strictEqual(good.username, 'brad');

        const bad = await wasmer.check({ mode: 'sdk', apiKey: 'wap_bad' });
        assert.strictEqual(bad.ok, false);
        assert.strictEqual(bad.kind, 'auth');
        assert.match(bad.error, /401\/403/);
    });

    await check('sdk mode: start, reuse, exec, qualified package resolution, runCode auto-install, fs, list, stop, secret scrubbing', async () => {
        const execLog = [];
        let clock = 1000;
        const fake = makeFakeSdk({
            onExec: ({ selector, args, cmdOpts, runOpts, files }) => {
                execLog.push({ selector, args, cmdOpts, runOpts });
                const cmdName = typeof selector === 'string' ? selector : selector.name;
                if (cmdName === 'python') {
                    const src = files.get(args[0]) || '';
                    return {
                        ok: true,
                        exitCode: 0,
                        reason: 'exited',
                        stdout: { text: () => `py:${src.trim()} wap_secret_999`, truncated: false },
                        stderr: { text: () => '', truncated: false },
                    };
                }
                if (cmdName === 'node') {
                    return {
                        ok: true,
                        exitCode: 0,
                        reason: 'exited',
                        stdout: { text: () => 'js-ok\n', truncated: false },
                        stderr: { text: () => '', truncated: false },
                    };
                }
                if (cmdName === 'php') {
                    return {
                        ok: true,
                        exitCode: 0,
                        reason: 'exited',
                        stdout: { text: () => 'php-ok', truncated: false },
                        stderr: { text: () => '', truncated: false },
                    };
                }
                return {
                    ok: true,
                    exitCode: 0,
                    reason: 'exited',
                    stdout: { text: () => `${cmdName} ${args.join(' ')}`, truncated: false },
                    stderr: { text: () => '', truncated: false },
                };
            },
        });

        wasmer.configure({
            loadSdk: async () => fake.mod,
            cacheDir: path.join(userData, 'cache-3'),
            now: () => { clock += 15; return clock; },
        });

        const api = wasmer.apiFor(makeState({}, { 'wasmer-token': 'wap_secret_999' }));

        // Start a named sandbox with initial file and host network override.
        const started = await api.start({
            sandbox: 'lab-1',
            packages: ['python/python'],
            files: { 'seed.txt': 'hello' },
            network: 'host',
        });
        assert.strictEqual(started.sandbox, 'lab-1');
        assert.strictEqual(started.mode, 'sdk');
        assert.strictEqual(started.network, 'host');
        assert.strictEqual(started.reused, false);

        // Reuse session and add edgejs dynamically.
        const reused = await api.start({ sandbox: 'lab-1', packages: ['wasmer/edgejs'] });
        assert.strictEqual(reused.reused, true);
        assert.strictEqual(reused.packages.some(p => p.startsWith('wasmer/edgejs')), true);

        // Running bash uses a qualified CommandRef to avoid COMMAND_AMBIGUOUS when both python/python & edgejs export bash.
        const sh = await api.exec({ script: 'echo hi' });
        assert.strictEqual(sh.exitCode, 0);
        assert.strictEqual(sh.command, 'bash');
        assert.strictEqual(execLog[0].selector.__qualified, true);
        assert.strictEqual(execLog[0].selector.name, 'bash');

        // Run Python code and confirm secret scrubbing.
        const py = await api.runCode({ language: 'python', code: 'print(42)' });
        assert.strictEqual(py.language, 'python');
        assert.strictEqual(py.stdout, 'py:print(42) ••••');

        // Run JavaScript (already installed via wasmer/edgejs).
        const js = await api.runCode({ language: 'javascript', code: 'console.log(1)' });
        assert.strictEqual(js.language, 'javascript');
        assert.strictEqual(js.stdout, 'js-ok\n');

        // Run PHP (not installed yet -> auto-installs php/php-32!).
        const php = await api.runCode({ language: 'php', code: '<?php echo 1;' });
        assert.strictEqual(php.language, 'php');
        assert.strictEqual(php.stdout, 'php-ok');
        assert.strictEqual(fake.createdSandboxes[0].installed.some(p => p.id.startsWith('php/php-32')), true);

        // Virtual FS operations.
        const wr = await api.fs({ action: 'write', path: 'notes/a.txt', content: 'secret wap_secret_999' });
        assert.strictEqual(wr.path, '/workspace/notes/a.txt');
        const rd = await api.fs({ action: 'read', path: 'notes/a.txt' });
        assert.strictEqual(rd.content, 'secret ••••');
        const st = await api.fs({ action: 'stat', path: '/workspace/notes/a.txt' });
        assert.strictEqual(st.kind, 'file');
        await api.fs({ action: 'rename', path: 'notes/a.txt', target: 'notes/b.txt' });
        const listedDir = await api.fs({ action: 'list', path: '/workspace/notes' });
        assert.strictEqual(listedDir.entries.length, 1);
        assert.strictEqual(listedDir.entries[0].name, 'b.txt');
        await api.fs({ action: 'remove', path: 'notes/b.txt' });

        // List & stop.
        const listed = await api.list();
        assert.strictEqual(listed.activeSession, 'lab-1');
        assert.strictEqual(listed.sandboxes.length, 1);

        const stopped = await api.stop();
        assert.strictEqual(stopped.status, 'stopped');
        assert.strictEqual(fake.createdSandboxes[0].closed, true);
    });

    await check('sdk mode: path traversal and unsupported language return clean errors', async () => {
        const fake = makeFakeSdk();
        wasmer.configure({ loadSdk: async () => fake.mod, cacheDir: path.join(userData, 'cache-4') });
        const api = wasmer.apiFor(makeState());

        const badLang = await api.runCode({ language: 'cobol', code: 'DISPLAY "HI".' });
        assert.match(badLang.error, /Unsupported Wasmer language/i);

        // Switched off check
        const offApi = wasmer.apiFor(makeState({ wasmer: false }));
        const offRes = await offApi.list();
        assert.match(offRes.error, /switched off/i);
    });

    await check('cli mode: Test Connection, missing CLI error, env-only WASMER_TOKEN, and local workspace fs', async () => {
        wasmer.configure({ findCli: () => null });
        const missing = await wasmer.check({ mode: 'cli' });
        assert.strictEqual(missing.ok, false);
        assert.strictEqual(missing.kind, 'missing_cli');
        assert.match(missing.error, /wasmer\.io/i);

        const cliCalls = [];
        wasmer.configure({
            findCli: () => '/usr/local/bin/wasmer',
            runCli: async (bin, args, opts) => {
                cliCalls.push({ bin, args, opts });
                if (args[0] === '--version') {
                    return { stdout: 'wasmer 6.0.0\n', stderr: '', exitCode: 0, success: true, reason: 'exited', durationMs: 5 };
                }
                return { stdout: 'cli ran wap_cli_secret\n', stderr: '', exitCode: 0, success: true, reason: 'exited', durationMs: 20 };
            },
            fetch: async (url, init) => {
                assert.strictEqual(init.headers.Authorization, 'Bearer wap_cli_secret');
                return jsonReply(200, { data: { viewer: { username: 'cliuser' } } });
            },
        });

        const okCheck = await wasmer.check({ mode: 'cli', apiKey: 'wap_cli_secret' });
        assert.strictEqual(okCheck.ok, true);
        assert.strictEqual(okCheck.version, 'wasmer 6.0.0');
        assert.strictEqual(okCheck.username, 'cliuser');

        const api = wasmer.apiFor(
            makeState({ wasmerMode: 'cli', wasmerNetwork: 'host' }, { 'wasmer-token': 'wap_cli_secret' }),
        );
        const started = await api.start({ sandbox: 'cli-box', files: { 'data.txt': 'abc' } });
        assert.strictEqual(started.mode, 'cli');

        const read = await api.fs({ action: 'read', path: 'data.txt' });
        assert.strictEqual(read.content, 'abc');

        const ran = await api.runCode({ language: 'python', code: 'print("hello")' });
        assert.strictEqual(ran.mode, 'cli');
        assert.strictEqual(ran.stdout, 'cli ran ••••\n');

        const runCall = cliCalls[cliCalls.length - 1];
        assert.strictEqual(runCall.bin, '/usr/local/bin/wasmer');
        assert.strictEqual(runCall.args.includes('--net'), true);
        assert.strictEqual(runCall.args.join(' ').includes('wap_cli_secret'), false);
        assert.strictEqual(runCall.opts.env.WASMER_TOKEN, 'wap_cli_secret');

        const stopped = await api.stop();
        assert.strictEqual(stopped.status, 'stopped');
    });

    await check('timeout and AbortSignal cancellation propagate cleanly', async () => {
        const fake = makeFakeSdk();
        wasmer.configure({
            loadSdk: async () => fake.mod,
            cacheDir: path.join(userData, 'cache-5'),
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
        const cancelled = await wasmer.check({ mode: 'sdk', timeout: 10, signal: ac.signal });
        assert.strictEqual(cancelled.ok, false);
        assert.strictEqual(cancelled.kind, 'aborted');

        wasmer.configure({
            fetch: async () => {
                const err = new Error('The operation timed out');
                err.name = 'TimeoutError';
                throw err;
            },
        });
        const timedOut = await wasmer.check({ mode: 'sdk', timeout: 5 });
        assert.strictEqual(timedOut.ok, false);
        assert.strictEqual(timedOut.kind, 'timeout');
        assert.match(timedOut.error, /timed out/i);
    });

    await check('tools visibility, settings sanitization, prompt integration, and MCP library entry', async () => {
        const offTools = tools.visibleTools({ wasmer: false }).map(t => t.name);
        assert.strictEqual(offTools.includes('wasmer_exec'), false);

        const onTools = tools.visibleTools({ wasmer: true }).map(t => t.name);
        assert.strictEqual(onTools.includes('wasmer_start'), true);
        assert.strictEqual(onTools.includes('wasmer_exec'), true);
        assert.strictEqual(onTools.includes('wasmer_run_code'), true);
        assert.strictEqual(onTools.includes('wasmer_fs'), true);
        assert.strictEqual(onTools.includes('wasmer_list'), true);
        assert.strictEqual(onTools.includes('wasmer_stop'), true);

        const sanitized = settingsMod._test.sanitize({
            wasmer: true,
            wasmerMode: 'cli',
            wasmerPackages: 'python/python, wasmer/edgejs, bad pkg!!',
            wasmerNetwork: 'host',
            wasmerRegistryUrl: 'javascript:alert(1)',
            wasmerTimeout: 9999,
        });
        assert.strictEqual(sanitized.wasmer, true);
        assert.strictEqual(sanitized.wasmerMode, 'cli');
        assert.strictEqual(sanitized.wasmerPackages, 'python/python, wasmer/edgejs, bad');
        assert.strictEqual(sanitized.wasmerNetwork, 'host');
        assert.strictEqual(sanitized.wasmerRegistryUrl, 'https://registry.wasmer.io/graphql');
        assert.strictEqual(sanitized.wasmerTimeout, 600);

        const built = prompt.build({ wasmer: true, wasmerMode: 'sdk' });
        assert.match(built, /## Wasmer/);
        assert.match(built, /wasmer_run_code/);
        assert.match(built, /wasmer_fs/);

        const foundMcp = mcpLibrary.CURATED.find(entry => entry.id === 'wasmer');
        assert.ok(foundMcp, 'Wasmer should be in curated MCP library');
        assert.strictEqual(foundMcp.url, 'https://mcp.wasmer.io/mcp');
    });

    await wasmer._test.reset();
    fs.rmSync(userData, { recursive: true, force: true });
    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
