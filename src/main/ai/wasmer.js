/**
 * Wasmer: portable WebAssembly/WASIX sandboxes powered by Wasmer (https://wasmer.io).
 *
 * Two modes behind one unified provider interface and agent toolset:
 *   sdk   Embedded `@wasmer/sdk/node` runtime inside Acestes. Zero external
 *         daemon, Docker, or CLI required. Composes Wasmer Registry packages
 *         (e.g. `python/python`, `wasmer/bash`, `wasmer/edgejs`, `php/php-32`),
 *         isolates execution in WebAssembly with per-sandbox `/workspace`
 *         filesystem and opt-in host networking, and caches downloaded packages
 *         locally on disk.
 *   cli   Runs packages and commands through a locally installed `wasmer` CLI
 *         with an optional personal access token (`wasmer-token` stored
 *         encrypted in the OS keychain and passed strictly via `WASMER_TOKEN`
 *         env, never CLI args) and configurable registry URL.
 *
 * Secrets never leave the main process and are never logged. Outputs returned
 * to the model pass through `state.scrub`.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const DEFAULT_MODE = 'sdk';
const DEFAULT_PACKAGES = 'python/python';
const DEFAULT_NETWORK = 'disabled';
const DEFAULT_REGISTRY_URL = 'https://registry.wasmer.io/graphql';
const DEFAULT_TIMEOUT_SECS = 60;
const MIN_TIMEOUT_SECS = 5;
const MAX_TIMEOUT_SECS = 600;
const MAX_OUTPUT_CHARS = 65536;
const MAX_FILE_READ_CHARS = 200000;

const MODES = new Set(['sdk', 'cli']);
const NETWORK_MODES = new Set(['disabled', 'host']);

const TOKEN_KEY_NAME = 'wasmer-token';
const TOKEN_KEY_REF = `{{secret:${TOKEN_KEY_NAME}}}`;

const SWITCHED_OFF = 'Wasmer is switched off for this agent. The user can switch it on in Settings, '
    + 'Capabilities, "Wasmer". Say so rather than working around it.';

const CLI_NOT_FOUND = 'Wasmer CLI ("wasmer") was not found on PATH or in ~/.wasmer/bin. '
    + 'Install it from https://wasmer.io or switch Wasmer to Embedded SDK mode in Settings, Capabilities, "Wasmer".';

const LANGUAGES = {
    python: { id: 'python', pkg: 'python/python', cmd: 'python', ext: '.py', buildArgs: (file) => [file] },
    javascript: { id: 'javascript', pkg: 'wasmer/edgejs', cmd: 'node', ext: '.js', buildArgs: (file) => [file] },
    php: { id: 'php', pkg: 'php/php-32', cmd: 'php', ext: '.php', buildArgs: (file) => [file] },
    bash: { id: 'bash', pkg: 'wasmer/bash', cmd: 'bash', ext: '.sh', buildArgs: (file) => [file] },
};

let hooks = {
    fetch: (...args) => globalThis.fetch(...args),
    now: () => Date.now(),
    loadSdk: undefined,
    cacheDir: undefined,
    findCli: undefined,
    runCli: undefined,
};

function configure(next = {}) {
    hooks = { ...hooks, ...next };
}

/* ------------------------------------------------------------------ *
 * Errors & helpers
 * ------------------------------------------------------------------ */

class WasmerProviderError extends Error {
    constructor(message, { status = 0, code = '', kind = 'runtime', data = null } = {}) {
        super(message);
        this.name = 'WasmerProviderError';
        this.status = status;
        this.code = code;
        this.kind = kind;
        this.data = data;
    }
}

function cleanMode(value) {
    return MODES.has(value) ? value : DEFAULT_MODE;
}

function cleanNetwork(value) {
    return NETWORK_MODES.has(value) ? value : DEFAULT_NETWORK;
}

function cleanUrl(value, fallback = DEFAULT_REGISTRY_URL) {
    const text = String(value ?? '').trim();
    if (!text) return fallback;
    try {
        const parsed = new URL(text);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
        if (parsed.username || parsed.password) return fallback;
        return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`.slice(0, 300);
    } catch {
        return fallback;
    }
}

function cleanPackageSpec(spec) {
    const text = String(spec ?? '').trim();
    if (!text || text.length > 160) return '';
    // Allow registry package specs like "python/python", "wasmer/edgejs@0.2.5", "python/python@=3.13.20"
    if (!/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?(?:@[=^~<>A-Za-z0-9_.-]+)?$/.test(text)) return '';
    return text;
}

function parsePackages(input, fallback = DEFAULT_PACKAGES) {
    const rawList = Array.isArray(input)
        ? input
        : String(input ?? '').split(/[\s,;]+/);
    const out = [];
    const seen = new Set();
    for (const item of rawList) {
        const clean = cleanPackageSpec(item);
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
        if (out.length >= 16) break;
    }
    if (out.length > 0) return out;
    if (!fallback) return [];
    return parsePackages(fallback, '');
}

function cleanPackagesString(value) {
    const list = parsePackages(value, DEFAULT_PACKAGES);
    return list.join(', ');
}

function cleanSandboxName(value) {
    const text = String(value ?? '')
        .trim()
        .replace(/[^A-Za-z0-9_.-]/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64);
    return text;
}

function clampTimeoutMs(seconds, fallbackSecs = DEFAULT_TIMEOUT_SECS) {
    const num = Number(seconds);
    const secs = Number.isFinite(num) && num > 0
        ? Math.min(MAX_TIMEOUT_SECS, Math.max(MIN_TIMEOUT_SECS, Math.floor(num)))
        : fallbackSecs;
    return secs * 1000;
}

function clipOutput(text, max = MAX_OUTPUT_CHARS) {
    const str = String(text ?? '');
    if (str.length <= max) return { text: str, truncated: false };
    return { text: `${str.slice(0, max)}\n...[truncated]`, truncated: true };
}

function normalizeGuestPath(rawPath, defaultPath = '/workspace') {
    const raw = String(rawPath ?? '').trim().replace(/\\/g, '/');
    if (!raw) return defaultPath;
    const base = raw.startsWith('/') ? raw : `/workspace/${raw}`;
    const normalized = path.posix.normalize(base);
    if (!normalized.startsWith('/') || normalized.includes('..')) {
        throw new WasmerProviderError(`Invalid sandbox path: "${rawPath}".`, { kind: 'invalid', code: 'INVALID_PATH' });
    }
    return normalized;
}

function normalizeLanguage(lang) {
    const raw = String(lang || 'python').trim().toLowerCase();
    if (['py', 'python', 'python3'].includes(raw)) return LANGUAGES.python;
    if (['js', 'javascript', 'node', 'nodejs', 'mjs'].includes(raw)) return LANGUAGES.javascript;
    if (['php'].includes(raw)) return LANGUAGES.php;
    if (['bash', 'sh', 'shell'].includes(raw)) return LANGUAGES.bash;
    return null;
}

function packageBaseName(spec) {
    return String(spec || '').split('@')[0].trim().toLowerCase();
}

function makeSignal(timeoutMs, externalSignal) {
    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort(externalSignal?.reason || new Error('aborted'));
    if (externalSignal) {
        if (externalSignal.aborted) {
            controller.abort(externalSignal.reason || new Error('aborted'));
        } else {
            externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }
    }
    const timer = timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort(new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs)
        : null;
    return {
        signal: controller.signal,
        isTimedOut: () => timedOut,
        cleanup: () => {
            if (timer) clearTimeout(timer);
            if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
        },
    };
}

function isTimeoutError(error, timedOut) {
    if (timedOut) return true;
    const code = String(error?.code || '').toUpperCase();
    const name = String(error?.name || '');
    const msg = String(error?.message || '').toLowerCase();
    return code === 'TIMEOUT' || name === 'TimeoutError' || msg.includes('timed out') || msg.includes('timeout');
}

function isAbortError(error, externalSignal) {
    if (externalSignal?.aborted) return true;
    return String(error?.name || '') === 'AbortError';
}

function explain(error, { mode = DEFAULT_MODE, endpoint = '' } = {}) {
    if (error instanceof WasmerProviderError) {
        switch (error.kind) {
            case 'auth':
                return 'Wasmer Registry rejected your personal access token (401/403). Check your token in Settings, Capabilities, "Wasmer".';
            case 'timeout':
                return error.message || 'The Wasmer sandbox operation timed out. Increase the timeout in Settings or pass a higher timeout.';
            case 'aborted':
                return 'The Wasmer operation was cancelled.';
            case 'unreachable':
                return `Could not reach Wasmer Registry (${endpoint || DEFAULT_REGISTRY_URL}): ${error.message}`;
            default:
                return error.message || 'Wasmer sandbox operation failed.';
        }
    }
    const code = String(error?.code || '');
    if (code === 'PACKAGE_NOT_FOUND') {
        return `Wasmer package not found: ${error.message}`;
    }
    if (code === 'COMMAND_NOT_FOUND') {
        return `Command not found in the Wasmer sandbox: ${error.message}. Install a package that provides it (e.g. "python/python", "wasmer/bash", "wasmer/edgejs", or "php/php-32").`;
    }
    if (code === 'TIMEOUT') {
        return `Wasmer command timed out: ${error.message}`;
    }
    return `Wasmer (${mode}): ${error?.message || error}`;
}

function defaultCacheDir() {
    if (hooks.cacheDir) {
        return typeof hooks.cacheDir === 'function' ? hooks.cacheDir() : hooks.cacheDir;
    }
    try {
        const electron = require('electron');
        if (electron?.app?.getPath) {
            return path.join(electron.app.getPath('userData'), 'wasmer-cache');
        }
    } catch {
        // Outside Electron (e.g. unit tests or standalone Node).
    }
    return path.join(os.homedir(), '.wasmer', 'acestes-sdk-cache');
}

/* ------------------------------------------------------------------ *
 * Embedded @wasmer/sdk/node loader & shared client
 * ------------------------------------------------------------------ */

let sharedSdkClient = null;
let sharedSdkCacheDir = '';
let sharedSdkInitPromise = null;

async function loadSdkModule() {
    if (hooks.loadSdk) return hooks.loadSdk();
    try {
        const resolved = require.resolve('@wasmer/sdk/node');
        if (resolved.includes('app.asar') && !resolved.includes('app.asar.unpacked')) {
            const unpacked = resolved.replace('app.asar', 'app.asar.unpacked');
            if (fs.existsSync(unpacked)) {
                return await import(pathToFileURL(unpacked).href);
            }
        }
        return await import(pathToFileURL(resolved).href);
    } catch {
        return await import('@wasmer/sdk/node');
    }
}

async function getSdkClient(cacheDir) {
    const targetDir = cacheDir || defaultCacheDir();
    if (sharedSdkClient && sharedSdkCacheDir === targetDir) {
        return sharedSdkClient;
    }
    if (sharedSdkInitPromise && sharedSdkCacheDir === targetDir) {
        return sharedSdkInitPromise;
    }
    if (sharedSdkClient && sharedSdkCacheDir !== targetDir) {
        try { await sharedSdkClient.close(); } catch { /* ignore */ }
        sharedSdkClient = null;
    }
    sharedSdkCacheDir = targetDir;
    sharedSdkInitPromise = (async () => {
        try {
            fs.mkdirSync(targetDir, { recursive: true });
        } catch {
            // Fall through; SDK handles or surfaces cache errors.
        }
        const mod = await loadSdkModule();
        const WasmerClass = mod?.Wasmer || mod?.default?.Wasmer || mod?.default;
        if (typeof WasmerClass !== 'function') {
            throw new WasmerProviderError('Failed to load @wasmer/sdk/node Wasmer runtime.', { kind: 'runtime' });
        }
        const instance = new WasmerClass({
            cache: { directory: targetDir },
            outputBytes: MAX_OUTPUT_CHARS * 2,
        });
        if (typeof instance.ready === 'function') {
            await instance.ready();
        }
        sharedSdkClient = instance;
        return instance;
    })().finally(() => {
        sharedSdkInitPromise = null;
    });
    return sharedSdkInitPromise;
}

async function closeSharedSdkClient() {
    if (!sharedSdkClient) return;
    const toClose = sharedSdkClient;
    sharedSdkClient = null;
    sharedSdkCacheDir = '';
    try {
        await toClose.close();
    } catch {
        // Ignore close errors during cleanup.
    }
}

/* ------------------------------------------------------------------ *
 * Local Wasmer CLI helpers
 * ------------------------------------------------------------------ */

function findWasmerCli() {
    if (hooks.findCli !== undefined) {
        return typeof hooks.findCli === 'function' ? hooks.findCli() : hooks.findCli;
    }
    const exe = process.platform === 'win32' ? 'wasmer.exe' : 'wasmer';
    const candidates = [
        path.join(os.homedir(), '.wasmer', 'bin', exe),
        path.join(os.homedir(), '.local', 'bin', exe),
    ];
    for (const candidate of candidates) {
        try {
            if (fs.existsSync(candidate)) return candidate;
        } catch {
            // Ignore unreadable candidate.
        }
    }
    const pathEnv = process.env.PATH || '';
    for (const dir of pathEnv.split(path.delimiter)) {
        if (!dir) continue;
        const full = path.join(dir, exe);
        try {
            if (fs.existsSync(full)) return full;
        } catch {
            // Ignore.
        }
    }
    return null;
}

function runWasmerCli(bin, args, { env = {}, timeoutMs = 60000, stdin = '', signal } = {}) {
    if (hooks.runCli) return hooks.runCli(bin, args, { env, timeoutMs, stdin, signal });
    return new Promise((resolve, reject) => {
        const startedAt = hooks.now();
        const child = spawn(bin, args, {
            env: { ...process.env, ...env },
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
        });
        let stdout = '';
        let stderr = '';
        let settled = false;
        let timedOut = false;

        const finish = (err, result) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            if (signal) signal.removeEventListener('abort', onAbort);
            if (err) reject(err);
            else resolve(result);
        };

        const onAbort = () => {
            try { child.kill('SIGTERM'); } catch { /* ignore */ }
            finish(new WasmerProviderError('The Wasmer CLI command was cancelled.', { kind: 'aborted' }));
        };
        if (signal) {
            if (signal.aborted) return onAbort();
            signal.addEventListener('abort', onAbort, { once: true });
        }

        const timer = timeoutMs > 0
            ? setTimeout(() => {
                timedOut = true;
                try { child.kill('SIGTERM'); } catch { /* ignore */ }
                finish(new WasmerProviderError(`Wasmer CLI timed out after ${Math.round(timeoutMs / 1000)}s.`, { kind: 'timeout' }));
            }, timeoutMs)
            : null;

        child.stdout.on('data', chunk => {
            if (stdout.length <= MAX_OUTPUT_CHARS * 2) stdout += chunk.toString('utf8');
        });
        child.stderr.on('data', chunk => {
            if (stderr.length <= MAX_OUTPUT_CHARS * 2) stderr += chunk.toString('utf8');
        });
        child.on('error', err => {
            finish(new WasmerProviderError(err.message || 'Failed to launch wasmer CLI', { kind: 'runtime' }));
        });
        child.on('close', code => {
            if (timedOut) return;
            const exitCode = Number.isInteger(code) ? code : 0;
            finish(null, {
                stdout,
                stderr,
                exitCode,
                success: exitCode === 0,
                reason: 'exited',
                durationMs: Math.max(0, hooks.now() - startedAt),
            });
        });

        try {
            if (stdin) child.stdin.write(stdin);
            child.stdin.end();
        } catch {
            // Ignore EPIPE when child exits before reading stdin.
        }
    });
}

/* ------------------------------------------------------------------ *
 * Wasmer Registry GraphQL reachability & token check
 * ------------------------------------------------------------------ */

async function checkRegistry({ registryUrl = DEFAULT_REGISTRY_URL, apiKey = '', timeoutMs = 15000, signal } = {}) {
    const endpoint = cleanUrl(registryUrl, DEFAULT_REGISTRY_URL);
    const token = String(apiKey || '').trim();
    const guard = makeSignal(timeoutMs, signal);
    const query = token
        ? '{ viewer { username } }'
        : '{ getPackageVersion(name: "python/python") { version } }';
    try {
        let response;
        try {
            response = await hooks.fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ query }),
                signal: guard.signal,
            });
        } catch (error) {
            if (isTimeoutError(error, guard.isTimedOut())) {
                throw new WasmerProviderError(`Timed out reaching Wasmer Registry after ${Math.round(timeoutMs / 1000)}s.`, { kind: 'timeout' });
            }
            if (isAbortError(error, signal)) {
                throw new WasmerProviderError('Wasmer connection check was cancelled.', { kind: 'aborted' });
            }
            throw new WasmerProviderError(error?.message || 'Network error', { kind: 'unreachable' });
        }

        let json = null;
        try {
            if (typeof response.json === 'function') json = await response.json();
            else if (typeof response.text === 'function') {
                const text = await response.text();
                json = text ? JSON.parse(text) : null;
            }
        } catch {
            // Ignore non-JSON body.
        }

        if (response.status === 401 || response.status === 403) {
            throw new WasmerProviderError('Wasmer Registry rejected the token.', { status: response.status, kind: 'auth', data: json });
        }
        if (!response.ok) {
            const msg = json?.errors?.[0]?.message || json?.message || `Wasmer Registry returned HTTP ${response.status}.`;
            throw new WasmerProviderError(msg, { status: response.status, kind: 'http', data: json });
        }
        if (token) {
            const username = json?.data?.viewer?.username || null;
            if (!username) {
                throw new WasmerProviderError('Wasmer token was not accepted by the registry.', { status: 401, kind: 'auth', data: json });
            }
            return { ok: true, endpoint, username, pythonVersion: null };
        }
        return {
            ok: true,
            endpoint,
            username: null,
            pythonVersion: json?.data?.getPackageVersion?.version || null,
        };
    } finally {
        guard.cleanup();
    }
}

/* ------------------------------------------------------------------ *
 * Connection check (Settings -> Test Connection)
 * ------------------------------------------------------------------ */

async function check(options = {}) {
    const mode = cleanMode(options.mode);
    const registryUrl = cleanUrl(options.registryUrl, DEFAULT_REGISTRY_URL);
    const apiKey = String(options.apiKey || '').trim();
    const timeoutMs = clampTimeoutMs(options.timeout ?? 20, 20);
    const signal = options.signal;

    try {
        if (mode === 'cli') {
            const bin = findWasmerCli();
            if (!bin) {
                return { ok: false, mode, kind: 'missing_cli', error: CLI_NOT_FOUND };
            }
            const ver = await runWasmerCli(bin, ['--version'], {
                env: apiKey ? { WASMER_TOKEN: apiKey } : {},
                timeoutMs: Math.min(timeoutMs, 15000),
                signal,
            });
            if (!ver.success) {
                return {
                    ok: false,
                    mode,
                    kind: 'runtime',
                    error: (ver.stderr || ver.stdout || `wasmer --version exited with code ${ver.exitCode}`).trim(),
                };
            }
            const version = String(ver.stdout || ver.stderr || '').trim().split(/\r?\n/)[0] || 'wasmer';
            let username = null;
            if (apiKey) {
                const reg = await checkRegistry({ registryUrl, apiKey, timeoutMs, signal });
                username = reg.username;
            }
            return { ok: true, mode, version, bin, ...(username ? { username } : {}) };
        }

        // Embedded SDK mode: initialize @wasmer/sdk/node and verify registry reachability.
        const sdkClient = await getSdkClient(options.cacheDir);
        if (!sdkClient) {
            throw new WasmerProviderError('Embedded Wasmer SDK did not initialize.', { kind: 'runtime' });
        }
        const reg = await checkRegistry({ registryUrl, apiKey, timeoutMs, signal });
        return {
            ok: true,
            mode: 'sdk',
            registryUrl: reg.endpoint,
            ...(reg.username ? { username: reg.username } : {}),
            ...(reg.pythonVersion ? { pythonVersion: reg.pythonVersion } : {}),
        };
    } catch (error) {
        return {
            ok: false,
            mode,
            status: error?.status || 0,
            kind: error?.kind || 'runtime',
            error: explain(error, { mode, endpoint: registryUrl }),
        };
    }
}

/* ------------------------------------------------------------------ *
 * Per-conversation session management
 * ------------------------------------------------------------------ */

const sessions = new Map();

function sessionStore(conversationId) {
    const key = String(conversationId || 'default');
    let store = sessions.get(key);
    if (!store) {
        store = { active: '', entries: new Map() };
        sessions.set(key, store);
    }
    return store;
}

function defaultSandboxName(conversationId) {
    const suffix = String(conversationId || 'default').replace(/[^A-Za-z0-9]/g, '').slice(-8) || 'session';
    return cleanSandboxName(`acestes-${suffix}`);
}

async function closeSessionEntry(entry) {
    if (!entry) return;
    if (entry.sandbox && typeof entry.sandbox.close === 'function') {
        try { await entry.sandbox.close(); } catch { /* ignore */ }
    }
    if (entry.cliWorkspaceDir) {
        try { fs.rmSync(entry.cliWorkspaceDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
}

async function forget(conversationId) {
    const key = String(conversationId || '');
    const store = sessions.get(key);
    if (!store) return;
    sessions.delete(key);
    for (const entry of store.entries.values()) {
        await closeSessionEntry(entry);
    }
}

/** Pick a Package exporting `commandName` to avoid COMMAND_AMBIGUOUS across composed packages. */
function selectCommandTarget(entry, commandName, preferredPackage = '') {
    const installed = [...entry.packages.values()];
    if (preferredPackage) {
        const wanted = packageBaseName(preferredPackage);
        const match = installed.find(p =>
            packageBaseName(p.spec) === wanted || packageBaseName(p.pkg?.id) === wanted,
        );
        if (match?.pkg && typeof match.pkg.command === 'function') {
            return match.pkg.command(commandName);
        }
    }
    for (const item of installed) {
        const pkg = item.pkg;
        if (!pkg) continue;
        const cmds = Array.isArray(pkg.commands) ? pkg.commands : [];
        if (cmds.includes(commandName) || pkg.entrypoint === commandName) {
            if (typeof pkg.command === 'function') return pkg.command(commandName);
            return commandName;
        }
    }
    return commandName;
}

function hasCommandInstalled(entry, commandName) {
    for (const item of entry.packages.values()) {
        const pkg = item.pkg;
        const cmds = Array.isArray(pkg?.commands) ? pkg.commands : [];
        if (cmds.includes(commandName) || pkg?.entrypoint === commandName) return true;
    }
    return false;
}

function hasPackageInstalled(entry, spec) {
    const target = packageBaseName(spec);
    for (const item of entry.packages.values()) {
        if (packageBaseName(item.spec) === target || packageBaseName(item.pkg?.id) === target) {
            return true;
        }
    }
    return false;
}

function decodeSdkOutput(output, scrub) {
    const rawStdout = typeof output?.stdout?.text === 'function'
        ? output.stdout.text()
        : String(output?.stdout ?? '');
    const rawStderr = typeof output?.stderr?.text === 'function'
        ? output.stderr.text()
        : String(output?.stderr ?? '');
    const out = clipOutput(scrub(rawStdout));
    const err = clipOutput(scrub(rawStderr));
    const exitCode = Number.isInteger(output?.exitCode) ? output.exitCode : (output?.ok ? 0 : 1);
    const reason = String(output?.reason || (exitCode === 0 ? 'exited' : 'exited'));
    return {
        stdout: out.text,
        stderr: err.text,
        exitCode,
        success: Boolean(output?.ok ?? (exitCode === 0 && reason === 'exited')),
        reason,
        truncated: out.truncated || err.truncated || Boolean(output?.stdout?.truncated || output?.stderr?.truncated),
    };
}

/** Resolve a CLI host filesystem path strictly inside a CLI session workspace directory. */
function cliHostPath(workspaceDir, guestPath) {
    const normalized = normalizeGuestPath(guestPath);
    let rel = normalized;
    if (rel === '/workspace') rel = '';
    else if (rel.startsWith('/workspace/')) rel = rel.slice('/workspace/'.length);
    else rel = rel.replace(/^\/+/, '');
    const resolved = path.resolve(workspaceDir, rel);
    const root = path.resolve(workspaceDir);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
        throw new WasmerProviderError(`Path escapes sandbox workspace: "${guestPath}".`, { kind: 'invalid' });
    }
    return { guest: normalized, host: resolved };
}

/* ------------------------------------------------------------------ *
 * Agent-facing conversation API (used by wasmer-tools.js)
 * ------------------------------------------------------------------ */

function apiFor(state) {
    const scrub = text => (state.scrub ? state.scrub(String(text ?? '')) : String(text ?? ''));

    const currentConfig = (overrides = {}) => {
        const s = state.settings();
        if (!s?.wasmer) return { error: SWITCHED_OFF };
        const mode = cleanMode(overrides.mode || s.wasmerMode);
        const network = cleanNetwork(overrides.network || s.wasmerNetwork);
        const registryUrl = cleanUrl(s.wasmerRegistryUrl, DEFAULT_REGISTRY_URL);
        const defaultPackages = parsePackages(s.wasmerPackages, DEFAULT_PACKAGES);
        const timeoutSecs = s.wasmerTimeout ?? DEFAULT_TIMEOUT_SECS;
        const resolvedToken = state.resolveSecrets ? state.resolveSecrets(TOKEN_KEY_REF) : '';
        const apiKey = resolvedToken && resolvedToken !== TOKEN_KEY_REF ? resolvedToken.trim() : '';
        return { mode, network, registryUrl, defaultPackages, timeoutSecs, apiKey };
    };

    const ensureSession = async (cfg, options = {}) => {
        const store = sessionStore(state.id);
        const requestedName = cleanSandboxName(options.sandbox || '');
        const name = requestedName || store.active || defaultSandboxName(state.id);
        const existing = store.entries.get(name);
        if (existing && existing.mode === cfg.mode) {
            existing.lastUsedAt = hooks.now();
            store.active = name;
            return { entry: existing, reused: true };
        }
        if (existing && existing.mode !== cfg.mode) {
            await closeSessionEntry(existing);
            store.entries.delete(name);
        }

        const packages = parsePackages(options.packages, cfg.defaultPackages);
        const network = cleanNetwork(options.network || cfg.network);
        const env = options.env && typeof options.env === 'object' ? { ...options.env } : {};
        const initialFiles = options.files && typeof options.files === 'object' ? { ...options.files } : {};

        if (cfg.mode === 'cli') {
            const bin = findWasmerCli();
            if (!bin) throw new WasmerProviderError(CLI_NOT_FOUND, { kind: 'missing_cli' });
            const workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), `acestes-wasmer-${name}-`));
            for (const [filePath, contents] of Object.entries(initialFiles)) {
                const { host } = cliHostPath(workspaceDir, filePath);
                fs.mkdirSync(path.dirname(host), { recursive: true });
                fs.writeFileSync(host, String(contents ?? ''), 'utf8');
            }
            const pkgMap = new Map();
            for (const spec of packages) {
                pkgMap.set(spec, { spec, pkg: { id: spec, commands: [] } });
            }
            const entry = {
                name,
                mode: 'cli',
                network,
                env,
                packages: pkgMap,
                cliWorkspaceDir: workspaceDir,
                createdAt: hooks.now(),
                lastUsedAt: hooks.now(),
            };
            store.entries.set(name, entry);
            store.active = name;
            return { entry, reused: false };
        }

        // Embedded SDK mode
        const sdkClient = await getSdkClient(options.cacheDir);
        const loaded = packages.length > 0
            ? (typeof sdkClient.packages?.loadMany === 'function'
                ? await sdkClient.packages.loadMany(packages, { signal: options.signal })
                : await Promise.all(packages.map(spec => sdkClient.packages.load(spec, { signal: options.signal }))))
            : [];

        const sandbox = await sdkClient.sandboxes.create({
            packages: loaded,
            ...(Object.keys(initialFiles).length > 0 ? { files: initialFiles } : {}),
            ...(Object.keys(env).length > 0 ? { env } : {}),
            network: { mode: network },
            ...(options.shell ? { shell: options.shell } : {}),
            ...(options.signal ? { signal: options.signal } : {}),
        });

        const pkgMap = new Map();
        for (let i = 0; i < packages.length; i += 1) {
            const spec = packages[i];
            const pkg = loaded[i] || { id: spec, commands: [] };
            pkgMap.set(spec, { spec, pkg });
        }

        const entry = {
            name,
            mode: 'sdk',
            network,
            env,
            packages: pkgMap,
            sandbox,
            createdAt: hooks.now(),
            lastUsedAt: hooks.now(),
        };
        store.entries.set(name, entry);
        store.active = name;
        return { entry, reused: false };
    };

    const ensurePackageOnEntry = async (entry, spec, signal) => {
        if (!spec || hasPackageInstalled(entry, spec)) return;
        if (entry.mode === 'cli') {
            entry.packages.set(spec, { spec, pkg: { id: spec, commands: [] } });
            return;
        }
        const installed = await entry.sandbox.installPackage(spec, signal ? { signal } : undefined);
        entry.packages.set(spec, { spec, pkg: installed || { id: spec, commands: [] } });
    };

    return {
        async start(input = {}) {
            const cfg = currentConfig(input);
            if (cfg.error) return { error: cfg.error };
            try {
                const { entry, reused } = await ensureSession(cfg, input);
                if (reused && Array.isArray(input.packages) && input.packages.length > 0) {
                    for (const spec of parsePackages(input.packages, '')) {
                        await ensurePackageOnEntry(entry, spec, input.signal);
                    }
                }
                if (reused && input.files && typeof input.files === 'object') {
                    for (const [filePath, content] of Object.entries(input.files)) {
                        const guestPath = normalizeGuestPath(filePath);
                        if (entry.mode === 'sdk') {
                            const dir = path.posix.dirname(guestPath);
                            if (dir && dir !== '/' && dir !== '/workspace') {
                                try { await entry.sandbox.fs.mkdir(dir, { recursive: true }); } catch { /* ignore */ }
                            }
                            await entry.sandbox.fs.writeText(guestPath, String(content ?? ''));
                        } else {
                            const { host } = cliHostPath(entry.cliWorkspaceDir, guestPath);
                            fs.mkdirSync(path.dirname(host), { recursive: true });
                            fs.writeFileSync(host, String(content ?? ''), 'utf8');
                        }
                    }
                }
                return {
                    sandbox: entry.name,
                    mode: entry.mode,
                    network: entry.network,
                    packages: [...entry.packages.values()].map(p => p.pkg?.id || p.spec),
                    reused,
                    activeSession: entry.name,
                };
            } catch (error) {
                return { error: scrub(explain(error, { mode: cfg.mode, endpoint: cfg.registryUrl })) };
            }
        },

        async exec(input = {}) {
            const cfg = currentConfig(input);
            if (cfg.error) return { error: cfg.error };
            const command = String(input.command || '').trim();
            const script = typeof input.script === 'string' ? input.script : '';
            if (!command && !script) return { error: 'Pass either command or script to run.' };

            const timeoutMs = clampTimeoutMs(input.timeout ?? cfg.timeoutSecs, cfg.timeoutSecs);
            try {
                const { entry } = await ensureSession(cfg, input);
                if (Array.isArray(input.packages) && input.packages.length > 0) {
                    for (const spec of parsePackages(input.packages, '')) {
                        await ensurePackageOnEntry(entry, spec, input.signal);
                    }
                }

                const startedAt = hooks.now();
                const effectiveCmd = script ? 'bash' : command;
                const effectiveArgs = script
                    ? ['-c', script]
                    : (Array.isArray(input.args) ? input.args.map(String) : []);
                const cwd = input.cwd ? normalizeGuestPath(input.cwd) : '/workspace';
                const callEnv = input.env && typeof input.env === 'object' ? { ...input.env } : undefined;

                if (entry.mode === 'cli') {
                    const bin = findWasmerCli();
                    if (!bin) throw new WasmerProviderError(CLI_NOT_FOUND, { kind: 'missing_cli' });
                    const pkgSpec = cleanPackageSpec(input.package)
                        || (effectiveCmd === 'bash' || effectiveCmd === 'sh' ? 'wasmer/bash' : '')
                        || [...entry.packages.keys()][0]
                        || 'wasmer/bash';
                    const cliArgs = ['run', pkgSpec];
                    if (entry.network === 'host') cliArgs.push('--net');
                    if (cfg.registryUrl && cfg.registryUrl !== DEFAULT_REGISTRY_URL) {
                        cliArgs.push('--registry', cfg.registryUrl);
                    }
                    cliArgs.push('--mapdir', `/workspace:${entry.cliWorkspaceDir}`);
                    if (cwd) cliArgs.push('--cwd', cwd);
                    const mergedEnv = { ...entry.env, ...(callEnv || {}) };
                    for (const [k, v] of Object.entries(mergedEnv)) {
                        cliArgs.push('--env', `${k}=${v}`);
                    }
                    if (effectiveCmd && effectiveCmd !== pkgSpec) {
                        cliArgs.push('--command-name', effectiveCmd);
                    }
                    if (effectiveArgs.length > 0) {
                        cliArgs.push('--', ...effectiveArgs);
                    }
                    const res = await runWasmerCli(bin, cliArgs, {
                        env: cfg.apiKey ? { WASMER_TOKEN: cfg.apiKey } : {},
                        timeoutMs,
                        stdin: typeof input.stdin === 'string' ? input.stdin : '',
                        signal: input.signal,
                    });
                    const out = clipOutput(scrub(res.stdout));
                    const err = clipOutput(scrub(res.stderr));
                    return {
                        sandbox: entry.name,
                        mode: 'cli',
                        command: effectiveCmd,
                        stdout: out.text,
                        stderr: err.text,
                        exitCode: res.exitCode,
                        success: res.success,
                        reason: res.reason,
                        truncated: out.truncated || err.truncated,
                        durationMs: res.durationMs,
                    };
                }

                // Embedded SDK mode
                if ((effectiveCmd === 'bash' || effectiveCmd === 'sh') && !hasCommandInstalled(entry, effectiveCmd)) {
                    await ensurePackageOnEntry(entry, 'wasmer/bash', input.signal);
                }
                const target = selectCommandTarget(entry, effectiveCmd, input.package || '');
                const cmdOpts = {
                    ...(cwd ? { cwd } : {}),
                    ...(callEnv ? { env: callEnv } : {}),
                };
                const cmd = entry.sandbox.command(target, effectiveArgs, cmdOpts);
                const runOpts = {
                    check: false,
                    timeoutMs,
                    outputBytes: MAX_OUTPUT_CHARS * 2,
                    ...(typeof input.stdin === 'string' ? { stdin: input.stdin } : {}),
                };
                const output = await cmd.run(runOpts);
                const parsed = decodeSdkOutput(output, scrub);
                return {
                    sandbox: entry.name,
                    mode: 'sdk',
                    command: effectiveCmd,
                    ...parsed,
                    durationMs: Math.max(0, hooks.now() - startedAt),
                };
            } catch (error) {
                return { error: scrub(explain(error, { mode: cfg.mode, endpoint: cfg.registryUrl })) };
            }
        },

        async runCode(input = {}) {
            const cfg = currentConfig(input);
            if (cfg.error) return { error: cfg.error };
            const code = String(input.code ?? '');
            if (!code.trim()) return { error: 'Source code is required.' };

            const lang = normalizeLanguage(input.language || 'python');
            if (!lang) {
                return {
                    error: `Unsupported Wasmer language "${input.language}". Supported languages: python, javascript, php, bash.`,
                };
            }

            const timeoutMs = clampTimeoutMs(input.timeout ?? cfg.timeoutSecs, cfg.timeoutSecs);
            try {
                const startPackages = Array.isArray(input.packages) && input.packages.length > 0
                    ? input.packages
                    : undefined;
                const { entry } = await ensureSession(cfg, { ...input, packages: startPackages });

                // Ensure the language runtime package is installed (reuse bash if already exported by python/edgejs).
                if (!hasCommandInstalled(entry, lang.cmd)) {
                    await ensurePackageOnEntry(entry, lang.pkg, input.signal);
                }

                const scriptPath = `/workspace/_acestes_run${lang.ext}`;
                if (entry.mode === 'sdk') {
                    await entry.sandbox.fs.writeText(scriptPath, code);
                } else {
                    const { host } = cliHostPath(entry.cliWorkspaceDir, scriptPath);
                    fs.mkdirSync(path.dirname(host), { recursive: true });
                    fs.writeFileSync(host, code, 'utf8');
                }

                const extraArgs = Array.isArray(input.args) ? input.args.map(String) : [];
                const execResult = await this.exec({
                    ...input,
                    sandbox: entry.name,
                    package: entry.mode === 'cli' ? lang.pkg : (hasCommandInstalled(entry, lang.cmd) ? '' : lang.pkg),
                    command: lang.cmd,
                    args: [...lang.buildArgs(scriptPath), ...extraArgs],
                    timeout: Math.round(timeoutMs / 1000),
                });
                if (execResult.error) return execResult;
                return {
                    ...execResult,
                    language: lang.id,
                };
            } catch (error) {
                return { error: scrub(explain(error, { mode: cfg.mode, endpoint: cfg.registryUrl })) };
            }
        },

        async fs(input = {}) {
            const cfg = currentConfig(input);
            if (cfg.error) return { error: cfg.error };
            const action = String(input.action || '').trim().toLowerCase();
            if (!['read', 'write', 'list', 'mkdir', 'remove', 'stat', 'rename'].includes(action)) {
                return { error: `Unknown filesystem action "${input.action}". Use read, write, list, mkdir, remove, stat, or rename.` };
            }

            try {
                const { entry } = await ensureSession(cfg, input);
                const guestPath = normalizeGuestPath(input.path, '/workspace');

                if (entry.mode === 'cli') {
                    const { host } = cliHostPath(entry.cliWorkspaceDir, guestPath);
                    if (action === 'write') {
                        fs.mkdirSync(path.dirname(host), { recursive: true });
                        const text = String(input.content ?? '');
                        fs.writeFileSync(host, text, 'utf8');
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, bytes: Buffer.byteLength(text, 'utf8') };
                    }
                    if (action === 'read') {
                        const raw = fs.readFileSync(host, 'utf8');
                        const clipped = clipOutput(scrub(raw), MAX_FILE_READ_CHARS);
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, content: clipped.text, truncated: clipped.truncated };
                    }
                    if (action === 'list') {
                        const items = fs.readdirSync(host, { withFileTypes: true }).map(d => {
                            const full = path.join(host, d.name);
                            let size = 0;
                            try { size = fs.statSync(full).size; } catch { /* ignore */ }
                            return { name: d.name, kind: d.isDirectory() ? 'directory' : 'file', size };
                        });
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, entries: items };
                    }
                    if (action === 'mkdir') {
                        fs.mkdirSync(host, { recursive: input.recursive !== false });
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, ok: true };
                    }
                    if (action === 'remove') {
                        fs.rmSync(host, { recursive: Boolean(input.recursive), force: false });
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, ok: true };
                    }
                    if (action === 'stat') {
                        const st = fs.statSync(host);
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, kind: st.isDirectory() ? 'directory' : 'file', size: st.size };
                    }
                    if (action === 'rename') {
                        const { guest: toGuest, host: toHost } = cliHostPath(entry.cliWorkspaceDir, input.target);
                        fs.mkdirSync(path.dirname(toHost), { recursive: true });
                        fs.renameSync(host, toHost);
                        return { sandbox: entry.name, mode: 'cli', action, path: guestPath, target: toGuest, ok: true };
                    }
                }

                // Embedded SDK virtual filesystem
                const sfs = entry.sandbox.fs;
                if (action === 'write') {
                    const dir = path.posix.dirname(guestPath);
                    if (dir && dir !== '/' && dir !== '/workspace') {
                        try { await sfs.mkdir(dir, { recursive: true }); } catch { /* ignore if exists */ }
                    }
                    const text = String(input.content ?? '');
                    await sfs.writeText(guestPath, text);
                    return { sandbox: entry.name, mode: 'sdk', action, path: guestPath, bytes: Buffer.byteLength(text, 'utf8') };
                }
                if (action === 'read') {
                    const text = await sfs.readText(guestPath);
                    const clipped = clipOutput(scrub(text), MAX_FILE_READ_CHARS);
                    return { sandbox: entry.name, mode: 'sdk', action, path: guestPath, content: clipped.text, truncated: clipped.truncated };
                }
                if (action === 'list') {
                    const entries = await sfs.readDir(guestPath);
                    return {
                        sandbox: entry.name,
                        mode: 'sdk',
                        action,
                        path: guestPath,
                        entries: Array.from(entries || []).map(e => ({
                            name: String(e.name || ''),
                            kind: e.kind === 'directory' ? 'directory' : 'file',
                            size: Number(e.size) || 0,
                        })),
                    };
                }
                if (action === 'mkdir') {
                    await sfs.mkdir(guestPath, { recursive: input.recursive !== false });
                    return { sandbox: entry.name, mode: 'sdk', action, path: guestPath, ok: true };
                }
                if (action === 'remove') {
                    await sfs.remove(guestPath, { recursive: Boolean(input.recursive) });
                    return { sandbox: entry.name, mode: 'sdk', action, path: guestPath, ok: true };
                }
                if (action === 'stat') {
                    const st = await sfs.stat(guestPath);
                    return {
                        sandbox: entry.name,
                        mode: 'sdk',
                        action,
                        path: guestPath,
                        kind: st?.kind === 'directory' ? 'directory' : 'file',
                        size: Number(st?.size) || 0,
                    };
                }
                if (action === 'rename') {
                    const targetPath = normalizeGuestPath(input.target);
                    await sfs.rename(guestPath, targetPath);
                    return { sandbox: entry.name, mode: 'sdk', action, path: guestPath, target: targetPath, ok: true };
                }
            } catch (error) {
                return { error: scrub(explain(error, { mode: cfg.mode, endpoint: cfg.registryUrl })) };
            }
        },

        async list(input = {}) {
            const cfg = currentConfig(input);
            if (cfg.error) return { error: cfg.error };
            const store = sessionStore(state.id);
            const list = [...store.entries.values()].map(entry => ({
                sandbox: entry.name,
                mode: entry.mode,
                network: entry.network,
                packages: [...entry.packages.values()].map(p => p.pkg?.id || p.spec),
                active: store.active === entry.name,
                createdAt: entry.createdAt,
                lastUsedAt: entry.lastUsedAt,
            }));
            return {
                mode: cfg.mode,
                activeSession: store.active || null,
                sandboxes: list,
            };
        },

        async stop(input = {}) {
            const cfg = currentConfig(input);
            if (cfg.error) return { error: cfg.error };
            const store = sessionStore(state.id);

            if (input.all) {
                const names = [...store.entries.keys()];
                for (const entry of store.entries.values()) {
                    await closeSessionEntry(entry);
                }
                store.entries.clear();
                store.active = '';
                return { stopped: names, status: 'stopped', count: names.length };
            }

            const targetName = cleanSandboxName(input.sandbox || '') || store.active;
            if (!targetName || !store.entries.has(targetName)) {
                return { error: 'No active Wasmer sandbox to stop. Pass a sandbox name or start one first.' };
            }
            const entry = store.entries.get(targetName);
            store.entries.delete(targetName);
            if (store.active === targetName) {
                const remaining = [...store.entries.keys()];
                store.active = remaining[remaining.length - 1] || '';
            }
            await closeSessionEntry(entry);
            return {
                sandbox: targetName,
                mode: entry.mode,
                status: 'stopped',
            };
        },
    };
}

async function shutdown() {
    for (const id of [...sessions.keys()]) {
        await forget(id);
    }
    await closeSharedSdkClient();
}

module.exports = {
    DEFAULT_MODE,
    DEFAULT_PACKAGES,
    DEFAULT_NETWORK,
    DEFAULT_REGISTRY_URL,
    DEFAULT_TIMEOUT_SECS,
    MIN_TIMEOUT_SECS,
    MAX_TIMEOUT_SECS,
    TOKEN_KEY_NAME,
    TOKEN_KEY_REF,
    WasmerProviderError,
    cleanMode,
    cleanNetwork,
    cleanUrl,
    cleanPackageSpec,
    parsePackages,
    cleanPackagesString,
    cleanSandboxName,
    normalizeGuestPath,
    normalizeLanguage,
    configure,
    check,
    apiFor,
    forget,
    shutdown,
    _test: {
        async reset() {
            await shutdown();
            hooks = {
                fetch: (...args) => globalThis.fetch(...args),
                now: () => Date.now(),
                loadSdk: undefined,
                cacheDir: undefined,
                findCli: undefined,
                runCli: undefined,
            };
        },
        sessions,
    },
};
