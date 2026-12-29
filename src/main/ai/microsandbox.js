/**
 * Microsandbox: hardware-isolated microVMs for running code and commands,
 * supporting both local microVMs and Microsandbox Cloud through one unified
 * provider interface (https://microsandbox.dev, https://docs.microsandbox.dev).
 *
 * Two modes behind the same client and agent tools:
 *   local   speaks Microsandbox JSON-RPC 2.0 to a local server (default
 *           http://127.0.0.1:5555/api/v1/rpc) with an optional Bearer API key
 *           stored encrypted in the keychain as `microsandbox-local`.
 *   cloud   speaks Microsandbox Cloud REST API (default
 *           https://api.microsandbox.dev/v1) with a user-supplied Bearer API
 *           key stored encrypted in the keychain as `microsandbox`. Command
 *           execution uses the `msb` CLI agent channel when installed, or a
 *           compatible HTTP `/v1/sandboxes/{id}/exec` gateway.
 *
 * Secrets never leave the main process and are never logged. Outputs returned
 * to the model pass through `state.scrub`.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const DEFAULT_LOCAL_URL = 'http://127.0.0.1:5555';
const DEFAULT_CLOUD_URL = 'https://api.microsandbox.dev';
const DEFAULT_NAMESPACE = 'default';
const DEFAULT_IMAGE = 'microsandbox/python';
const DEFAULT_TIMEOUT_SECS = 60;
const MIN_TIMEOUT_SECS = 5;
const MAX_TIMEOUT_SECS = 600;
const MAX_OUTPUT_CHARS = 65536;

const MODES = new Set(['local', 'cloud']);

const CLOUD_KEY_NAME = 'microsandbox';
const LOCAL_KEY_NAME = 'microsandbox-local';
const CLOUD_KEY_REF = `{{secret:${CLOUD_KEY_NAME}}}`;
const LOCAL_KEY_REF = `{{secret:${LOCAL_KEY_NAME}}}`;

const SWITCHED_OFF = 'Microsandbox is switched off for this agent. The user can switch it on in Settings, '
    + 'Capabilities, "Microsandbox". Say so rather than working around it.';

const NO_CLOUD_KEY = 'There is no Microsandbox Cloud API key. The user can add one in Settings, Capabilities, '
    + '"Microsandbox" (stored encrypted in the keychain as "microsandbox"), or switch Microsandbox to Local mode. '
    + 'Cloud API keys are created at https://dashboard.microsandbox.dev/api-keys.';

let hooks = {
    fetch: (...args) => globalThis.fetch(...args),
    now: () => Date.now(),
    findCli: undefined,
    runCli: undefined,
};

function configure(next = {}) {
    hooks = { ...hooks, ...next };
}

/* ------------------------------------------------------------------ *
 * Errors & helpers
 * ------------------------------------------------------------------ */

class MicrosandboxError extends Error {
    constructor(message, { status = 0, code = '', kind = 'http', data = null } = {}) {
        super(message);
        this.name = 'MicrosandboxError';
        this.status = status;
        this.code = code;
        this.kind = kind;
        this.data = data;
    }
}

function cleanMode(value) {
    return MODES.has(value) ? value : 'local';
}

function cleanUrl(value, fallback) {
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

function cleanNamespace(value) {
    const text = String(value ?? '').trim().replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 64);
    return text || DEFAULT_NAMESPACE;
}

function cleanSandboxName(value) {
    const text = String(value ?? '').trim().replace(/[^A-Za-z0-9_.-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
    return text;
}

function clampTimeoutMs(seconds, fallbackSecs = DEFAULT_TIMEOUT_SECS) {
    const num = Number(seconds);
    const secs = Number.isFinite(num) && num > 0
        ? Math.min(MAX_TIMEOUT_SECS, Math.max(MIN_TIMEOUT_SECS, Math.floor(num)))
        : fallbackSecs;
    return secs * 1000;
}

function rpcUrlFor(baseUrl) {
    const clean = cleanUrl(baseUrl, DEFAULT_LOCAL_URL);
    if (/\/api\/v1\/rpc$/i.test(clean) || /\/rpc$/i.test(clean)) return clean;
    return `${clean}/api/v1/rpc`;
}

function clipOutput(text, max = MAX_OUTPUT_CHARS) {
    const str = String(text ?? '');
    if (str.length <= max) return { text: str, truncated: false };
    return { text: `${str.slice(0, max)}\n...[truncated]`, truncated: true };
}

/** Combine a timeout and an optional external AbortSignal cleanly. */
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
    const name = String(error?.name || '');
    const msg = String(error?.message || '').toLowerCase();
    return name === 'TimeoutError' || msg.includes('timed out') || msg.includes('timeout');
}

function isAbortError(error, externalSignal) {
    if (externalSignal?.aborted) return true;
    return String(error?.name || '') === 'AbortError';
}

function explain(error, { mode = 'local', endpoint = '' } = {}) {
    if (!(error instanceof MicrosandboxError)) {
        return `Microsandbox: ${error?.message || error}`;
    }
    const label = mode === 'cloud' ? 'Microsandbox Cloud' : `local Microsandbox server (${endpoint || DEFAULT_LOCAL_URL})`;
    switch (error.kind) {
        case 'auth':
            return mode === 'cloud'
                ? 'Microsandbox Cloud rejected the API key (401/403). Check your key in Settings, Capabilities, "Microsandbox".'
                : `The ${label} rejected the API key (401/403). Check your optional local API key in Settings.`;
        case 'timeout':
            return `Request to ${label} timed out. Increase the timeout or verify the server is responsive.`;
        case 'aborted':
            return 'The Microsandbox request was cancelled.';
        case 'unreachable':
            return mode === 'cloud'
                ? `Could not reach Microsandbox Cloud (${endpoint || DEFAULT_CLOUD_URL}): ${error.message}`
                : `Could not reach the ${label}. Start the local server (e.g. "msb server start") or check the server URL in Settings.`;
        default:
            return error.message || `Microsandbox failed (HTTP ${error.status || 'unknown'}).`;
    }
}

/** Extract normalized stdout/stderr/exitCode from Microsandbox RPC or REST exec payloads. */
function parseExecResult(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    let stdout = '';
    let stderr = '';

    if (Array.isArray(data.output)) {
        const outParts = [];
        const errParts = [];
        for (const chunk of data.output) {
            if (!chunk || typeof chunk !== 'object') {
                if (typeof chunk === 'string') outParts.push(chunk);
                continue;
            }
            const stream = String(chunk.stream || chunk.type || 'stdout').toLowerCase();
            const text = String(chunk.text ?? chunk.data ?? chunk.line ?? '');
            if (stream === 'stderr' || stream === 'error') errParts.push(text);
            else outParts.push(text);
        }
        stdout = outParts.join('\n');
        stderr = errParts.join('\n');
    } else {
        if (typeof data.stdout === 'string') stdout = data.stdout;
        else if (typeof data.output === 'string') stdout = data.output;
        if (typeof data.stderr === 'string') stderr = data.stderr;
    }

    let exitCode = null;
    if (Number.isInteger(data.exit_code)) exitCode = data.exit_code;
    else if (Number.isInteger(data.exitCode)) exitCode = data.exitCode;
    else if (Number.isInteger(data.code)) exitCode = data.code;
    else if (typeof data.success === 'boolean') exitCode = data.success ? 0 : 1;
    else if (String(data.status || '').toLowerCase() === 'error') exitCode = 1;
    else exitCode = 0;

    const success = typeof data.success === 'boolean' ? data.success : exitCode === 0;
    return { stdout, stderr, exitCode, success, status: data.status || (success ? 'completed' : 'error') };
}

/** Map language aliases for REPL vs command execution. */
function normalizeLanguage(lang) {
    const raw = String(lang || 'python').trim().toLowerCase();
    if (['py', 'python', 'python3'].includes(raw)) return { id: 'python', repl: 'python', cmd: 'python3', flag: '-c' };
    if (['js', 'javascript', 'node', 'nodejs'].includes(raw)) return { id: 'node', repl: 'node', cmd: 'node', flag: '-e' };
    if (['ts', 'typescript'].includes(raw)) return { id: 'typescript', repl: null, cmd: 'node', flag: '-e' };
    if (['bash'].includes(raw)) return { id: 'bash', repl: null, cmd: 'bash', flag: '-c' };
    if (['sh', 'shell'].includes(raw)) return { id: 'sh', repl: null, cmd: 'sh', flag: '-c' };
    return { id: raw || 'python', repl: raw || 'python', cmd: 'sh', flag: '-c' };
}

/** Locate the local `msb` CLI binary when installed. */
function findMsbCli() {
    if (hooks.findCli !== undefined) {
        return typeof hooks.findCli === 'function' ? hooks.findCli() : hooks.findCli;
    }
    const exe = process.platform === 'win32' ? 'msb.exe' : 'msb';
    const candidates = [
        path.join(os.homedir(), '.local', 'bin', exe),
        path.join(os.homedir(), '.microsandbox', 'bin', exe),
    ];
    for (const candidate of candidates) {
        try {
            if (fs.existsSync(candidate)) return candidate;
        } catch {
            // Ignore unreadable candidate.
        }
    }
    const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
    for (const dir of pathDirs) {
        const candidate = path.join(dir, exe);
        try {
            if (fs.existsSync(candidate)) return candidate;
        } catch {
            // Ignore.
        }
    }
    return null;
}

/** Execute a command via the `msb` CLI with credentials passed strictly via env. */
function runMsbCli(binPath, args, { env = {}, timeoutMs = 60000, signal } = {}) {
    if (typeof hooks.runCli === 'function') {
        return hooks.runCli(binPath, args, { env, timeoutMs, signal });
    }
    return new Promise((resolve, reject) => {
        const started = hooks.now();
        const child = spawn(binPath, args, {
            env: { ...process.env, ...env },
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
        });
        let stdout = '';
        let stderr = '';
        let settled = false;
        const finish = (err, value) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            if (signal) signal.removeEventListener('abort', onAbort);
            if (err) reject(err);
            else resolve(value);
        };
        const onAbort = () => {
            try { child.kill(); } catch { /* ignore */ }
            finish(new MicrosandboxError('Microsandbox command cancelled.', { kind: 'aborted' }));
        };
        if (signal) {
            if (signal.aborted) {
                onAbort();
                return;
            }
            signal.addEventListener('abort', onAbort, { once: true });
        }
        const timer = timeoutMs > 0
            ? setTimeout(() => {
                try { child.kill(); } catch { /* ignore */ }
                finish(new MicrosandboxError(`Timed out after ${Math.round(timeoutMs / 1000)}s.`, { kind: 'timeout' }));
            }, timeoutMs)
            : null;
        child.stdout.on('data', (chunk) => {
            if (stdout.length < MAX_OUTPUT_CHARS * 2) stdout += chunk.toString('utf8');
        });
        child.stderr.on('data', (chunk) => {
            if (stderr.length < MAX_OUTPUT_CHARS * 2) stderr += chunk.toString('utf8');
        });
        child.on('error', (error) => {
            finish(new MicrosandboxError(`Failed to run msb CLI: ${error.message}`, { kind: 'unreachable' }));
        });
        child.on('close', (code) => {
            finish(null, {
                stdout,
                stderr,
                exitCode: Number.isInteger(code) ? code : 1,
                success: code === 0,
                durationMs: Math.max(0, hooks.now() - started),
            });
        });
    });
}

/* ------------------------------------------------------------------ *
 * Unified HTTP/JSON-RPC + Cloud REST client
 * ------------------------------------------------------------------ */

let rpcSeq = 1;

function client(options = {}) {
    const mode = cleanMode(options.mode);
    const localUrl = cleanUrl(options.localUrl, DEFAULT_LOCAL_URL);
    const cloudUrl = cleanUrl(options.cloudUrl, DEFAULT_CLOUD_URL);
    const namespace = cleanNamespace(options.namespace);
    const defaultTimeoutMs = clampTimeoutMs(options.timeout ?? DEFAULT_TIMEOUT_SECS);
    const apiKey = String(options.apiKey || '').trim();

    const endpoint = mode === 'cloud' ? cloudUrl : rpcUrlFor(localUrl);

    const request = async (url, { method = 'GET', body = null, headers = {}, timeoutMs = defaultTimeoutMs, signal } = {}) => {
        const guard = makeSignal(timeoutMs, signal);
        try {
            let response;
            try {
                response = await hooks.fetch(url, {
                    method,
                    headers: {
                        Accept: 'application/json',
                        ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
                        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
                        ...headers,
                    },
                    ...(body !== null ? { body: JSON.stringify(body) } : {}),
                    signal: guard.signal,
                });
            } catch (error) {
                if (isTimeoutError(error, guard.isTimedOut())) {
                    throw new MicrosandboxError(`Timed out after ${Math.round(timeoutMs / 1000)}s.`, { kind: 'timeout' });
                }
                if (isAbortError(error, signal)) {
                    throw new MicrosandboxError('Request cancelled.', { kind: 'aborted' });
                }
                throw new MicrosandboxError(error?.message || 'Network error', { kind: 'unreachable' });
            }

            if (response.status === 204) return { status: 204, json: null };

            let json = null;
            let rawText = '';
            try {
                if (typeof response.json === 'function') {
                    json = await response.json();
                } else if (typeof response.text === 'function') {
                    rawText = await response.text();
                    json = rawText ? JSON.parse(rawText) : null;
                }
            } catch {
                // Non-JSON body; status code carries the context.
            }

            if (response.ok) return { status: response.status, json };

            const status = Number(response.status) || 0;
            const errMsg = json?.error?.message || json?.message || rawText || `Microsandbox answered HTTP ${status}.`;
            const errCode = String(json?.error?.code || '');
            if (status === 401 || status === 403) {
                throw new MicrosandboxError(errMsg, { status, code: errCode || 'unauthorized', kind: 'auth', data: json });
            }
            if (status === 404) {
                throw new MicrosandboxError(errMsg, { status, code: errCode || 'not_found', kind: 'not_found', data: json });
            }
            throw new MicrosandboxError(errMsg, { status, code: errCode, kind: 'http', data: json });
        } finally {
            guard.cleanup();
        }
    };

    const rpc = async (methodName, params = {}, { timeoutMs = defaultTimeoutMs, signal } = {}) => {
        const id = String(rpcSeq++);
        const { json } = await request(rpcUrlFor(localUrl), {
            method: 'POST',
            body: {
                jsonrpc: '2.0',
                method: methodName,
                params,
                id,
            },
            timeoutMs,
            signal,
        });
        if (!json || typeof json !== 'object') {
            throw new MicrosandboxError('Microsandbox server returned an empty or non-JSON RPC response.', { kind: 'rpc' });
        }
        if (json.error) {
            const rpcCode = Number(json.error.code) || 0;
            const rpcMessage = String(json.error.message || 'JSON-RPC error');
            const authLike = /unauthorized|invalid api key|forbidden|auth/i.test(rpcMessage);
            throw new MicrosandboxError(rpcMessage, {
                status: authLike ? 401 : 0,
                code: String(rpcCode),
                kind: authLike ? 'auth' : 'rpc',
                data: json.error.data ?? null,
            });
        }
        return json.result;
    };

    /* ---------------- Local mode ---------------- */
    if (mode === 'local') {
        return {
            mode,
            endpoint,
            async check({ timeoutMs = defaultTimeoutMs, signal } = {}) {
                const result = await rpc('sandbox.metrics.get', { namespace }, { timeoutMs, signal });
                const list = Array.isArray(result?.sandboxes)
                    ? result.sandboxes
                    : (Array.isArray(result) ? result : []);
                return {
                    ok: true,
                    mode: 'local',
                    endpoint,
                    namespace,
                    running: list.length,
                };
            },
            async list({ ns = namespace, timeoutMs = defaultTimeoutMs, signal } = {}) {
                const result = await rpc('sandbox.metrics.get', { namespace: cleanNamespace(ns) }, { timeoutMs, signal });
                const items = Array.isArray(result?.sandboxes)
                    ? result.sandboxes
                    : (Array.isArray(result) ? result : []);
                return {
                    mode: 'local',
                    namespace: cleanNamespace(ns),
                    sandboxes: items.map(item => ({
                        name: String(item?.name || item?.sandbox || ''),
                        namespace: String(item?.namespace || cleanNamespace(ns)),
                        running: item?.running !== false,
                        status: item?.running === false ? 'stopped' : String(item?.status || 'running'),
                        ...(item?.cpu_usage !== undefined ? { cpuUsage: item.cpu_usage } : {}),
                        ...(item?.memory_usage !== undefined ? { memoryUsageMb: item.memory_usage } : {}),
                    })),
                };
            },
            async start({ name, ns = namespace, image = DEFAULT_IMAGE, memory, cpus, env, timeoutMs = defaultTimeoutMs, signal } = {}) {
                const sandboxName = cleanSandboxName(name);
                if (!sandboxName) throw new MicrosandboxError('A sandbox name is required.', { kind: 'config' });
                const targetNs = cleanNamespace(ns);
                const config = {
                    image: String(image || DEFAULT_IMAGE).trim() || DEFAULT_IMAGE,
                    ...(Number.isFinite(Number(memory)) && Number(memory) > 0 ? { memory: Math.floor(Number(memory)) } : {}),
                    ...(Number.isFinite(Number(cpus)) && Number(cpus) > 0 ? { cpus: Number(cpus) } : {}),
                    ...(env && typeof env === 'object' && Object.keys(env).length
                        ? { envs: Object.entries(env).map(([k, v]) => `${k}=${v}`) }
                        : {}),
                };
                const result = await rpc('sandbox.start', {
                    sandbox: sandboxName,
                    namespace: targetNs,
                    config,
                }, { timeoutMs, signal });
                return {
                    id: sandboxName,
                    sandbox: sandboxName,
                    namespace: targetNs,
                    mode: 'local',
                    image: config.image,
                    status: String(result?.status || 'running'),
                };
            },
            async exec({ name, ns = namespace, command, args = [], timeoutMs = defaultTimeoutMs, signal } = {}) {
                const sandboxName = cleanSandboxName(name);
                if (!sandboxName) throw new MicrosandboxError('A sandbox name is required.', { kind: 'config' });
                const cmd = String(command || '').trim();
                if (!cmd) throw new MicrosandboxError('A command is required.', { kind: 'config' });
                const argList = Array.isArray(args) ? args.map(String) : [];
                const started = hooks.now();
                const result = await rpc('sandbox.command.run', {
                    sandbox: sandboxName,
                    namespace: cleanNamespace(ns),
                    command: cmd,
                    args: argList,
                    timeout: Math.max(1, Math.round(timeoutMs / 1000)),
                }, { timeoutMs, signal });
                const parsed = parseExecResult(result);
                return {
                    sandbox: sandboxName,
                    namespace: cleanNamespace(ns),
                    mode: 'local',
                    ...parsed,
                    durationMs: Math.max(0, hooks.now() - started),
                };
            },
            async runCode({ name, ns = namespace, language = 'python', code, timeoutMs = defaultTimeoutMs, signal } = {}) {
                const sandboxName = cleanSandboxName(name);
                if (!sandboxName) throw new MicrosandboxError('A sandbox name is required.', { kind: 'config' });
                const source = String(code ?? '');
                if (!source.trim()) throw new MicrosandboxError('Code is required.', { kind: 'config' });
                const lang = normalizeLanguage(language);
                const started = hooks.now();

                if (lang.repl) {
                    try {
                        const result = await rpc('sandbox.repl.run', {
                            sandbox: sandboxName,
                            namespace: cleanNamespace(ns),
                            language: lang.repl,
                            code: source,
                            timeout: Math.max(1, Math.round(timeoutMs / 1000)),
                        }, { timeoutMs, signal });
                        const parsed = parseExecResult(result);
                        return {
                            sandbox: sandboxName,
                            namespace: cleanNamespace(ns),
                            mode: 'local',
                            language: lang.id,
                            ...parsed,
                            durationMs: Math.max(0, hooks.now() - started),
                        };
                    } catch (error) {
                        // Fall back to command execution if the server has no REPL support for this language.
                        const fallbackable = error instanceof MicrosandboxError
                            && error.kind === 'rpc'
                            && (error.code === '-32601' || error.code === '-32600' || /not enabled|not found|unsupported/i.test(error.message));
                        if (!fallbackable) throw error;
                    }
                }

                const ran = await this.exec({
                    name: sandboxName,
                    ns,
                    command: lang.cmd,
                    args: [lang.flag, source],
                    timeoutMs,
                    signal,
                });
                return { ...ran, language: lang.id };
            },
            async stop({ name, ns = namespace, timeoutMs = defaultTimeoutMs, signal } = {}) {
                const sandboxName = cleanSandboxName(name);
                if (!sandboxName) throw new MicrosandboxError('A sandbox name is required.', { kind: 'config' });
                const result = await rpc('sandbox.stop', {
                    sandbox: sandboxName,
                    namespace: cleanNamespace(ns),
                }, { timeoutMs, signal });
                return {
                    sandbox: sandboxName,
                    namespace: cleanNamespace(ns),
                    mode: 'local',
                    status: String(result?.status || 'stopped'),
                };
            },
        };
    }

    /* ---------------- Cloud mode ---------------- */
    const requireKey = () => {
        if (!apiKey) throw new MicrosandboxError(NO_CLOUD_KEY, { status: 401, code: 'missing_api_key', kind: 'auth' });
    };

    return {
        mode,
        endpoint,
        async check({ timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            try {
                const { json } = await request(`${cloudUrl}/v1/me/org`, { method: 'GET', timeoutMs, signal });
                return {
                    ok: true,
                    mode: 'cloud',
                    endpoint: cloudUrl,
                    org: json && typeof json === 'object'
                        ? { id: json.id || '', name: json.name || '', slug: json.slug || '', role: json.role || '' }
                        : null,
                };
            } catch (error) {
                if (error instanceof MicrosandboxError && error.kind === 'not_found') {
                    // Self-hosted or proxy endpoint without /v1/me/org: fall back to /v1/sandboxes.
                    const { json } = await request(`${cloudUrl}/v1/sandboxes?limit=1`, { method: 'GET', timeoutMs, signal });
                    const items = Array.isArray(json?.data) ? json.data : [];
                    return {
                        ok: true,
                        mode: 'cloud',
                        endpoint: cloudUrl,
                        running: items.length,
                    };
                }
                throw error;
            }
        },
        async list({ timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            const { json } = await request(`${cloudUrl}/v1/sandboxes`, { method: 'GET', timeoutMs, signal });
            const items = Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []);
            return {
                mode: 'cloud',
                sandboxes: items.map(item => ({
                    id: String(item?.id || ''),
                    name: String(item?.name || ''),
                    slug: String(item?.slug || ''),
                    status: String(item?.status || ''),
                    compute: String(item?.compute || ''),
                    ephemeral: Boolean(item?.ephemeral),
                    createdAt: item?.created_at || '',
                })),
                hasMore: Boolean(json?.has_more),
            };
        },
        async getByName(name, { timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            const sandboxName = cleanSandboxName(name);
            if (!sandboxName) return null;
            try {
                const { json } = await request(`${cloudUrl}/v1/sandboxes/by-name/${encodeURIComponent(sandboxName)}`, {
                    method: 'GET',
                    timeoutMs,
                    signal,
                });
                return json || null;
            } catch (error) {
                if (error instanceof MicrosandboxError && error.kind === 'not_found') return null;
                throw error;
            }
        },
        async start({ name, image = DEFAULT_IMAGE, memory, cpus, env, ephemeral = false, timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            const sandboxName = cleanSandboxName(name);
            if (!sandboxName) throw new MicrosandboxError('A sandbox name is required.', { kind: 'config' });

            // Reuse existing cloud sandbox when already present.
            const existing = await this.getByName(sandboxName, { timeoutMs, signal });
            if (existing?.id) {
                const currentStatus = String(existing.status || '').toLowerCase();
                if (currentStatus === 'running') {
                    return {
                        id: String(existing.id),
                        sandbox: String(existing.name || sandboxName),
                        mode: 'cloud',
                        status: 'running',
                        reused: true,
                        image: String(image || DEFAULT_IMAGE),
                    };
                }
                const { json: started } = await request(
                    `${cloudUrl}/v1/sandboxes/${encodeURIComponent(existing.id)}/start?wait_for=ready`,
                    { method: 'POST', body: {}, timeoutMs, signal },
                );
                return {
                    id: String(started?.id || existing.id),
                    sandbox: String(started?.name || sandboxName),
                    mode: 'cloud',
                    status: String(started?.status || 'running'),
                    reused: true,
                    image: String(image || DEFAULT_IMAGE),
                };
            }

            const resources = {};
            if (Number.isFinite(Number(cpus)) && Number(cpus) > 0) resources.cpus = Math.floor(Number(cpus));
            if (Number.isFinite(Number(memory)) && Number(memory) > 0) resources.memory_mb = Math.floor(Number(memory));

            const envList = env && typeof env === 'object'
                ? Object.entries(env).map(([k, v]) => ({ name: String(k), value: String(v) }))
                : [];

            const body = {
                spec: {
                    source: 'oci',
                    reference: String(image || DEFAULT_IMAGE).trim() || DEFAULT_IMAGE,
                    name: sandboxName,
                    ...(Object.keys(resources).length ? { resources } : {}),
                    ...(envList.length ? { env: envList } : {}),
                    lifecycle: { ephemeral: Boolean(ephemeral) },
                },
            };

            const { json: created } = await request(
                `${cloudUrl}/v1/sandboxes?start=true&wait_for=ready`,
                { method: 'POST', body, timeoutMs, signal },
            );
            return {
                id: String(created?.id || sandboxName),
                sandbox: String(created?.name || sandboxName),
                mode: 'cloud',
                status: String(created?.status || 'running'),
                reused: false,
                image: body.spec.reference,
            };
        },
        async exec({ name, id, command, args = [], timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            const sandboxRef = String(id || cleanSandboxName(name) || '').trim();
            const sandboxName = cleanSandboxName(name) || sandboxRef;
            if (!sandboxRef) throw new MicrosandboxError('A sandbox name or id is required.', { kind: 'config' });
            const cmd = String(command || '').trim();
            if (!cmd) throw new MicrosandboxError('A command is required.', { kind: 'config' });
            const argList = Array.isArray(args) ? args.map(String) : [];

            const msbCli = findMsbCli();
            if (msbCli) {
                const cliEnv = {
                    MSB_BACKEND: 'remote',
                    MSB_API_KEY: apiKey,
                    ...(cloudUrl !== DEFAULT_CLOUD_URL ? { MSB_API_URL: cloudUrl } : {}),
                };
                const ran = await runMsbCli(msbCli, ['exec', sandboxName, '--', cmd, ...argList], {
                    env: cliEnv,
                    timeoutMs,
                    signal,
                });
                return {
                    sandbox: sandboxName,
                    id: sandboxRef,
                    mode: 'cloud',
                    ...ran,
                    status: ran.success ? 'completed' : 'error',
                };
            }

            // Direct HTTP exec endpoint (supported by compatible Cloud exec gateways and HTTP mocks).
            const started = hooks.now();
            try {
                const { json } = await request(
                    `${cloudUrl}/v1/sandboxes/${encodeURIComponent(sandboxRef)}/exec`,
                    {
                        method: 'POST',
                        body: { command: cmd, args: argList, timeout_ms: timeoutMs },
                        timeoutMs,
                        signal,
                    },
                );
                const parsed = parseExecResult(json);
                return {
                    sandbox: sandboxName,
                    id: sandboxRef,
                    mode: 'cloud',
                    ...parsed,
                    durationMs: Math.max(0, hooks.now() - started),
                };
            } catch (error) {
                if (error instanceof MicrosandboxError && (error.status === 404 || error.status === 405)) {
                    throw new MicrosandboxError(
                        'Microsandbox Cloud REST manages sandbox lifecycle, while command execution uses the msb CLI '
                        + 'agent channel. Install the Microsandbox CLI (https://docs.microsandbox.dev/cli/overview) or '
                        + 'use a Microsandbox server endpoint that exposes HTTP exec.',
                        { status: error.status, code: 'cli_required', kind: 'config' },
                    );
                }
                throw error;
            }
        },
        async runCode({ name, id, language = 'python', code, timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            const source = String(code ?? '');
            if (!source.trim()) throw new MicrosandboxError('Code is required.', { kind: 'config' });
            const lang = normalizeLanguage(language);
            const ran = await this.exec({
                name,
                id,
                command: lang.cmd,
                args: [lang.flag, source],
                timeoutMs,
                signal,
            });
            return { ...ran, language: lang.id };
        },
        async stop({ name, id, destroy = false, timeoutMs = defaultTimeoutMs, signal } = {}) {
            requireKey();
            const sandboxId = String(id || '').trim();
            const sandboxName = cleanSandboxName(name);
            if (!sandboxId && !sandboxName) {
                throw new MicrosandboxError('A sandbox name or id is required.', { kind: 'config' });
            }
            const basePath = sandboxId
                ? `${cloudUrl}/v1/sandboxes/${encodeURIComponent(sandboxId)}`
                : `${cloudUrl}/v1/sandboxes/by-name/${encodeURIComponent(sandboxName)}`;
            if (destroy) {
                const { json } = await request(basePath, { method: 'DELETE', timeoutMs, signal });
                return {
                    id: sandboxId || String(json?.id || ''),
                    sandbox: sandboxName || String(json?.name || ''),
                    mode: 'cloud',
                    destroyed: true,
                    status: String(json?.status || 'deleting'),
                };
            }
            const { json } = await request(`${basePath}/stop`, { method: 'POST', body: {}, timeoutMs, signal });
            return {
                id: sandboxId || String(json?.id || ''),
                sandbox: sandboxName || String(json?.name || ''),
                mode: 'cloud',
                stopped: true,
                status: String(json?.status || 'stopped'),
            };
        },
    };
}

/* ------------------------------------------------------------------ *
 * Conversation session manager (for agent tools)
 * ------------------------------------------------------------------ */

const sessions = new Map(); // conversationId -> { id, name, mode, namespace, image }

function forget(conversationId) {
    sessions.delete(conversationId);
}

function defaultSessionName(conversationId) {
    const suffix = String(conversationId || 'session').replace(/[^A-Za-z0-9]/g, '').slice(-10) || 'default';
    return `acestes-${suffix}`.toLowerCase();
}

function resolveKey(state, mode) {
    const ref = mode === 'cloud' ? CLOUD_KEY_REF : LOCAL_KEY_REF;
    const value = state.resolveSecrets(ref);
    return value && value !== ref ? String(value).trim() : '';
}

function apiFor(state) {
    const getSettings = () => state.settings() || {};
    const scrub = text => (typeof state.scrub === 'function' ? state.scrub(String(text ?? '')) : String(text ?? ''));

    const refusal = () => {
        if (!getSettings().microsandbox) return SWITCHED_OFF;
        return '';
    };

    const makeClient = (modeOverride, timeoutOverride) => {
        const s = getSettings();
        const mode = cleanMode(modeOverride || s.microsandboxMode);
        const apiKey = resolveKey(state, mode);
        if (mode === 'cloud' && !apiKey) return { error: NO_CLOUD_KEY };
        return {
            mode,
            namespace: cleanNamespace(s.microsandboxNamespace),
            defaultImage: String(s.microsandboxImage || DEFAULT_IMAGE).trim() || DEFAULT_IMAGE,
            client: client({
                mode,
                localUrl: s.microsandboxLocalUrl,
                cloudUrl: s.microsandboxCloudUrl,
                namespace: s.microsandboxNamespace,
                timeout: timeoutOverride ?? s.microsandboxTimeout ?? DEFAULT_TIMEOUT_SECS,
                apiKey,
            }),
        };
    };

    const ensureSession = async (built, { sandbox, image, memory, cpus, env, namespace, signal } = {}) => {
        const tracked = sessions.get(state.id);
        const requestedName = cleanSandboxName(sandbox);
        if (!requestedName && tracked && tracked.mode === built.mode) {
            return tracked;
        }
        if (requestedName && tracked && tracked.mode === built.mode && tracked.name === requestedName) {
            return tracked;
        }
        const name = requestedName || defaultSessionName(state.id);
        const ns = cleanNamespace(namespace || built.namespace);
        const started = await built.client.start({
            name,
            ns,
            image: image || built.defaultImage,
            memory,
            cpus,
            env,
            signal,
        });
        const record = {
            id: started.id || name,
            name: started.sandbox || name,
            mode: built.mode,
            namespace: ns,
            image: started.image || image || built.defaultImage,
        };
        sessions.set(state.id, record);
        return record;
    };

    return {
        async start({ sandbox, image, memory, cpus, env, namespace, mode, timeout, signal } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const built = makeClient(mode, timeout);
            if (built.error) return { error: built.error };
            try {
                const name = cleanSandboxName(sandbox) || defaultSessionName(state.id);
                const ns = cleanNamespace(namespace || built.namespace);
                const started = await built.client.start({
                    name,
                    ns,
                    image: image || built.defaultImage,
                    memory,
                    cpus,
                    env,
                    signal,
                });
                const record = {
                    id: started.id || name,
                    name: started.sandbox || name,
                    mode: built.mode,
                    namespace: ns,
                    image: started.image || image || built.defaultImage,
                };
                sessions.set(state.id, record);
                return {
                    ...started,
                    activeSession: record.name,
                };
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },

        async list({ namespace, mode, timeout, signal } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const built = makeClient(mode, timeout);
            if (built.error) return { error: built.error };
            try {
                const listed = await built.client.list({ ns: namespace || built.namespace, signal });
                const tracked = sessions.get(state.id);
                return {
                    ...listed,
                    ...(tracked && tracked.mode === built.mode ? { activeSession: tracked.name } : {}),
                };
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },

        async exec({ command, args, sandbox, image, namespace, mode, timeout, signal } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const built = makeClient(mode, timeout);
            if (built.error) return { error: built.error };
            try {
                const active = await ensureSession(built, { sandbox, image, namespace, signal });
                const ran = await built.client.exec({
                    name: active.name,
                    id: active.id,
                    ns: namespace || active.namespace,
                    command,
                    args,
                    timeoutMs: timeout ? clampTimeoutMs(timeout) : undefined,
                    signal,
                });
                const out = clipOutput(scrub(ran.stdout));
                const err = clipOutput(scrub(ran.stderr));
                return {
                    sandbox: ran.sandbox,
                    mode: ran.mode,
                    exitCode: ran.exitCode,
                    success: ran.success,
                    durationMs: ran.durationMs,
                    stdout: out.text,
                    stderr: err.text,
                    ...(out.truncated || err.truncated ? { truncated: true } : {}),
                };
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },

        async runCode({ language = 'python', code, sandbox, image, namespace, mode, timeout, signal } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const built = makeClient(mode, timeout);
            if (built.error) return { error: built.error };
            try {
                const active = await ensureSession(built, { sandbox, image, namespace, signal });
                const ran = await built.client.runCode({
                    name: active.name,
                    id: active.id,
                    ns: namespace || active.namespace,
                    language,
                    code,
                    timeoutMs: timeout ? clampTimeoutMs(timeout) : undefined,
                    signal,
                });
                const out = clipOutput(scrub(ran.stdout));
                const err = clipOutput(scrub(ran.stderr));
                return {
                    sandbox: ran.sandbox,
                    mode: ran.mode,
                    language: ran.language,
                    exitCode: ran.exitCode,
                    success: ran.success,
                    durationMs: ran.durationMs,
                    stdout: out.text,
                    stderr: err.text,
                    ...(out.truncated || err.truncated ? { truncated: true } : {}),
                };
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },

        async stop({ sandbox, destroy = false, namespace, mode, timeout, signal } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const built = makeClient(mode, timeout);
            if (built.error) return { error: built.error };
            const tracked = sessions.get(state.id);
            const targetName = cleanSandboxName(sandbox) || (tracked?.mode === built.mode ? tracked.name : '');
            const targetId = !sandbox && tracked?.mode === built.mode ? tracked.id : '';
            if (!targetName && !targetId) {
                return { error: 'No Microsandbox session is active in this conversation. Pass a sandbox name to stop.' };
            }
            try {
                const stopped = await built.client.stop({
                    name: targetName,
                    id: targetId,
                    ns: namespace || tracked?.namespace || built.namespace,
                    destroy: Boolean(destroy),
                    signal,
                });
                if (tracked && (tracked.name === targetName || (targetId && tracked.id === targetId))) {
                    sessions.delete(state.id);
                }
                return stopped;
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },
    };
}

/** Settings UI "Test Connection" check for either local or cloud mode. */
async function check(options = {}) {
    const mode = cleanMode(options.mode);
    const localUrl = cleanUrl(options.localUrl, DEFAULT_LOCAL_URL);
    const cloudUrl = cleanUrl(options.cloudUrl, DEFAULT_CLOUD_URL);
    const apiKey = String(options.apiKey || '').trim();
    if (mode === 'cloud' && !apiKey) {
        return { ok: false, kind: 'auth', error: 'Add a Microsandbox Cloud API key before testing the connection.' };
    }
    const c = client({
        mode,
        localUrl,
        cloudUrl,
        namespace: options.namespace,
        timeout: options.timeout ?? 15,
        apiKey,
    });
    try {
        return await c.check({ signal: options.signal });
    } catch (error) {
        return {
            ok: false,
            mode,
            kind: error instanceof MicrosandboxError ? error.kind : 'http',
            status: error instanceof MicrosandboxError ? error.status : 0,
            error: explain(error, { mode, endpoint: c.endpoint }),
        };
    }
}

module.exports = {
    DEFAULT_LOCAL_URL,
    DEFAULT_CLOUD_URL,
    DEFAULT_NAMESPACE,
    DEFAULT_IMAGE,
    DEFAULT_TIMEOUT_SECS,
    MODES,
    CLOUD_KEY_NAME,
    LOCAL_KEY_NAME,
    MicrosandboxError,
    cleanMode,
    cleanUrl,
    cleanNamespace,
    cleanSandboxName,
    clampTimeoutMs,
    rpcUrlFor,
    configure,
    client,
    apiFor,
    check,
    forget,
    _test: {
        parseExecResult,
        normalizeLanguage,
        reset: () => {
            sessions.clear();
            rpcSeq = 1;
            hooks = {
                fetch: (...args) => globalThis.fetch(...args),
                now: () => Date.now(),
                findCli: undefined,
                runCli: undefined,
            };
        },
    },
};
