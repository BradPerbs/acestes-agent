/**
 * Judge0: bring-your-own-key sandboxed code execution across 60+ programming
 * languages via Judge0 CE / Extra CE (https://www.judge0.com).
 *
 * No shared credentials are bundled. Two modes behind one unified client:
 *   self-hosted  custom Judge0 CE / Extra base URL (default
 *                http://localhost:2358) with optional `X-Auth-Token` (keychain
 *                secret `judge0-token`) and optional `X-Auth-User` (keychain
 *                secret `judge0-user`).
 *   rapidapi     RapidAPI hosted Judge0 (`judge0-ce.p.rapidapi.com` or
 *                `judge0-extra-ce.p.rapidapi.com`) with user-supplied
 *                `X-RapidAPI-Key` (keychain secret `judge0-rapidapi`) and
 *                `X-RapidAPI-Host`.
 *
 * Submissions use `POST /submissions?base64_encoded=false&wait=true` with
 * automatic async polling fallback (`GET /submissions/{token}`) when the
 * instance disables synchronous wait or returns a queued/processing status.
 */

const DEFAULT_BASE_URL = 'http://localhost:2358';
const RAPIDAPI_HOSTS = [
    'judge0-ce.p.rapidapi.com',
    'judge0-extra-ce.p.rapidapi.com',
];
const DEFAULT_RAPIDAPI_HOST = RAPIDAPI_HOSTS[0];
const DEFAULT_TIMEOUT_SECS = 30;
const MIN_TIMEOUT_SECS = 5;
const MAX_TIMEOUT_SECS = 300;
const MAX_OUTPUT_CHARS = 65536;

const MODES = new Set(['self-hosted', 'rapidapi']);

const TOKEN_KEY_NAME = 'judge0-token';
const USER_KEY_NAME = 'judge0-user';
const RAPIDAPI_KEY_NAME = 'judge0-rapidapi';

const TOKEN_KEY_REF = `{{secret:${TOKEN_KEY_NAME}}}`;
const USER_KEY_REF = `{{secret:${USER_KEY_NAME}}}`;
const RAPIDAPI_KEY_REF = `{{secret:${RAPIDAPI_KEY_NAME}}}`;

const SWITCHED_OFF = 'Judge0 is switched off for this agent. The user can switch it on in Settings, '
    + 'Capabilities, "Judge0". Say so rather than working around it.';

const NO_RAPIDAPI_KEY = 'There is no Judge0 RapidAPI key. The user can add their own X-RapidAPI-Key in Settings, '
    + 'Capabilities, "Judge0" (stored encrypted in the keychain as "judge0-rapidapi"), or switch Judge0 to '
    + 'Self-hosted mode.';

const POLL_DEFAULTS = { intervalMs: 500, maxAttempts: 40 };

let hooks = {
    fetch: (...args) => globalThis.fetch(...args),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    now: () => Date.now(),
    poll: POLL_DEFAULTS,
};

function configure(next = {}) {
    const { poll, ...rest } = next;
    hooks = { ...hooks, ...rest };
    if (poll) hooks.poll = { ...POLL_DEFAULTS, ...poll };
}

/* ------------------------------------------------------------------ *
 * Errors & helpers
 * ------------------------------------------------------------------ */

class Judge0Error extends Error {
    constructor(message, { status = 0, code = '', kind = 'http', data = null } = {}) {
        super(message);
        this.name = 'Judge0Error';
        this.status = status;
        this.code = code;
        this.kind = kind;
        this.data = data;
    }
}

function cleanMode(value) {
    return MODES.has(value) ? value : 'self-hosted';
}

function cleanUrl(value, fallback = DEFAULT_BASE_URL) {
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

function cleanRapidApiHost(value) {
    const text = String(value ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!text || !/^[a-z0-9.-]+$/.test(text)) return DEFAULT_RAPIDAPI_HOST;
    return text.slice(0, 160);
}

function clampTimeoutMs(seconds, fallbackSecs = DEFAULT_TIMEOUT_SECS) {
    const num = Number(seconds);
    const secs = Number.isFinite(num) && num > 0
        ? Math.min(MAX_TIMEOUT_SECS, Math.max(MIN_TIMEOUT_SECS, Math.floor(num)))
        : fallbackSecs;
    return secs * 1000;
}

function clipOutput(text, max = MAX_OUTPUT_CHARS) {
    if (text === null || text === undefined) return '';
    const str = String(text);
    if (str.length <= max) return str;
    return `${str.slice(0, max)}\n...[truncated]`;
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
    const name = String(error?.name || '');
    const msg = String(error?.message || '').toLowerCase();
    return name === 'TimeoutError' || msg.includes('timed out') || msg.includes('timeout');
}

function isAbortError(error, externalSignal) {
    if (externalSignal?.aborted) return true;
    return String(error?.name || '') === 'AbortError';
}

function explain(error, { mode = 'self-hosted', endpoint = '' } = {}) {
    if (!(error instanceof Judge0Error)) {
        return `Judge0: ${error?.message || error}`;
    }
    const label = mode === 'rapidapi'
        ? `RapidAPI Judge0 (${endpoint})`
        : `Judge0 server (${endpoint || DEFAULT_BASE_URL})`;
    switch (error.kind) {
        case 'auth':
            return mode === 'rapidapi'
                ? 'RapidAPI rejected your X-RapidAPI-Key or subscription (401/403). Check your key and RapidAPI host in Settings, Capabilities, "Judge0".'
                : `The ${label} rejected the authentication headers (401/403). Check X-Auth-Token / X-Auth-User in Settings.`;
        case 'rate_limit':
            return `Judge0 rate limit exceeded (429) on ${label}. Wait a moment or check your RapidAPI plan quota.`;
        case 'timeout':
            return `Request to ${label} timed out. Increase the timeout or check whether the Judge0 workers are busy.`;
        case 'aborted':
            return 'The Judge0 request was cancelled.';
        case 'unreachable':
            return `Could not reach ${label}: ${error.message}`;
        default:
            return error.message || `Judge0 failed (HTTP ${error.status || 'unknown'}).`;
    }
}

function decodeBase64Field(value) {
    if (value === null || value === undefined) return null;
    try {
        return Buffer.from(String(value), 'base64').toString('utf8');
    } catch {
        return String(value);
    }
}

function normalizeSubmission(raw, { base64Encoded = false, durationMs = 0 } = {}) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const decode = value => {
        if (value === null || value === undefined) return null;
        return base64Encoded ? decodeBase64Field(value) : String(value);
    };
    const statusObj = data.status && typeof data.status === 'object'
        ? { id: Number(data.status.id) || 0, description: String(data.status.description || '') }
        : { id: Number(data.status_id) || 0, description: '' };
    return {
        ...(data.token ? { token: String(data.token) } : {}),
        stdout: decode(data.stdout),
        stderr: decode(data.stderr),
        compile_output: decode(data.compile_output),
        ...(data.message != null ? { message: decode(data.message) } : {}),
        status: statusObj,
        time: data.time != null ? String(data.time) : null,
        memory: data.memory != null ? Number(data.memory) : null,
        ...(data.exit_code != null ? { exit_code: Number(data.exit_code) } : {}),
        durationMs,
    };
}

function isWaitDisabledError(error) {
    if (!(error instanceof Judge0Error) || error.status !== 400) return false;
    const text = `${error.message} ${JSON.stringify(error.data || '')}`.toLowerCase();
    return text.includes('wait') && (text.includes('not allowed') || text.includes('disabled') || text.includes('synchronous'));
}

/* ------------------------------------------------------------------ *
 * Unified Judge0 HTTP client
 * ------------------------------------------------------------------ */

function client(options = {}) {
    const mode = cleanMode(options.mode);
    const rapidApiHost = cleanRapidApiHost(options.rapidApiHost);
    const baseUrl = mode === 'rapidapi'
        ? `https://${rapidApiHost}`
        : cleanUrl(options.baseUrl, DEFAULT_BASE_URL);
    const defaultTimeoutMs = clampTimeoutMs(options.timeout ?? DEFAULT_TIMEOUT_SECS);
    const authToken = String(options.authToken || '').trim();
    const authUser = String(options.authUser || '').trim();
    const rapidApiKey = String(options.rapidApiKey || '').trim();

    const buildHeaders = (hasBody) => {
        const headers = {
            Accept: 'application/json',
            ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        };
        if (mode === 'rapidapi') {
            headers['X-RapidAPI-Key'] = rapidApiKey;
            headers['X-RapidAPI-Host'] = rapidApiHost;
        } else {
            if (authToken) headers['X-Auth-Token'] = authToken;
            if (authUser) headers['X-Auth-User'] = authUser;
        }
        return headers;
    };

    const requireCredentials = () => {
        if (mode === 'rapidapi' && !rapidApiKey) {
            throw new Judge0Error(NO_RAPIDAPI_KEY, { status: 401, code: 'missing_api_key', kind: 'auth' });
        }
    };

    const request = async (route, { method = 'GET', body = null, timeoutMs = defaultTimeoutMs, signal } = {}) => {
        requireCredentials();
        const guard = makeSignal(timeoutMs, signal);
        try {
            let response;
            try {
                response = await hooks.fetch(baseUrl + route, {
                    method,
                    headers: buildHeaders(body !== null),
                    ...(body !== null ? { body: JSON.stringify(body) } : {}),
                    signal: guard.signal,
                });
            } catch (error) {
                if (isTimeoutError(error, guard.isTimedOut())) {
                    throw new Judge0Error(`Timed out after ${Math.round(timeoutMs / 1000)}s.`, { kind: 'timeout' });
                }
                if (isAbortError(error, signal)) {
                    throw new Judge0Error('Request cancelled.', { kind: 'aborted' });
                }
                throw new Judge0Error(error?.message || 'Network error', { kind: 'unreachable' });
            }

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
                // Non-JSON body; fall back to status text.
            }

            if (response.ok) return { status: response.status, json };

            const status = Number(response.status) || 0;
            const errMsg = (typeof json?.error === 'string' ? json.error : json?.error?.message)
                || json?.message
                || rawText
                || `Judge0 answered HTTP ${status}.`;
            if (status === 401 || status === 403) {
                throw new Judge0Error(errMsg, { status, code: 'unauthorized', kind: 'auth', data: json });
            }
            if (status === 429) {
                throw new Judge0Error(errMsg, { status, code: 'rate_limit', kind: 'rate_limit', data: json });
            }
            throw new Judge0Error(errMsg, { status, kind: 'http', data: json });
        } finally {
            guard.cleanup();
        }
    };

    return {
        mode,
        endpoint: baseUrl,
        async languages({ timeoutMs = defaultTimeoutMs, signal } = {}) {
            const { json } = await request('/languages', { method: 'GET', timeoutMs, signal });
            if (!Array.isArray(json)) {
                throw new Judge0Error('Judge0 returned an unexpected /languages payload.', { kind: 'http', data: json });
            }
            return json
                .filter(item => item && typeof item === 'object' && Number.isFinite(Number(item.id)))
                .map(item => ({ id: Number(item.id), name: String(item.name || '') }));
        },

        async about({ timeoutMs = defaultTimeoutMs, signal } = {}) {
            const { json } = await request('/about', { method: 'GET', timeoutMs, signal });
            return json && typeof json === 'object' ? json : {};
        },

        async check({ timeoutMs = defaultTimeoutMs, signal } = {}) {
            const langs = await this.languages({ timeoutMs, signal });
            let version = '';
            try {
                const info = await this.about({ timeoutMs: Math.min(timeoutMs, 10000), signal });
                version = String(info?.version || '');
            } catch {
                // /about may be disabled on some reverse proxies; /languages already confirmed connectivity and auth.
            }
            return {
                ok: true,
                mode,
                endpoint: baseUrl,
                languageCount: langs.length,
                ...(version ? { version } : {}),
            };
        },

        async submit(payload = {}, { wait = true, base64Encoded = false, timeoutMs = defaultTimeoutMs, signal } = {}) {
            const started = hooks.now();
            const deadline = started + timeoutMs;
            const encode = value => (base64Encoded ? Buffer.from(String(value), 'utf8').toString('base64') : String(value));

            const body = {
                language_id: Number(payload.language_id),
                source_code: encode(payload.source_code ?? ''),
                ...(payload.stdin !== undefined && payload.stdin !== null ? { stdin: encode(payload.stdin) } : {}),
                ...(payload.expected_output !== undefined && payload.expected_output !== null
                    ? { expected_output: encode(payload.expected_output) }
                    : {}),
                ...(Number.isFinite(Number(payload.cpu_time_limit)) ? { cpu_time_limit: Number(payload.cpu_time_limit) } : {}),
                ...(Number.isFinite(Number(payload.wall_time_limit)) ? { wall_time_limit: Number(payload.wall_time_limit) } : {}),
                ...(Number.isFinite(Number(payload.memory_limit)) ? { memory_limit: Number(payload.memory_limit) } : {}),
                ...(payload.compiler_options ? { compiler_options: String(payload.compiler_options) } : {}),
                ...(payload.command_line_arguments ? { command_line_arguments: String(payload.command_line_arguments) } : {}),
            };

            const b64 = base64Encoded ? 'true' : 'false';
            let response;
            if (wait) {
                try {
                    response = await request(`/submissions?base64_encoded=${b64}&wait=true`, {
                        method: 'POST',
                        body,
                        timeoutMs,
                        signal,
                    });
                } catch (error) {
                    if (!isWaitDisabledError(error)) throw error;
                    // Fall back to async submission + polling if the server disables wait=true.
                    response = await request(`/submissions?base64_encoded=${b64}&wait=false`, {
                        method: 'POST',
                        body,
                        timeoutMs: Math.max(1000, deadline - hooks.now()),
                        signal,
                    });
                }
            } else {
                response = await request(`/submissions?base64_encoded=${b64}&wait=false`, {
                    method: 'POST',
                    body,
                    timeoutMs,
                    signal,
                });
            }

            let data = response?.json || {};
            const token = String(data?.token || '').trim();
            const statusId = Number(data?.status?.id ?? data?.status_id ?? 0);
            const needsPoll = Boolean(token) && (statusId === 0 || statusId === 1 || statusId === 2);

            if (needsPoll) {
                const { intervalMs, maxAttempts } = hooks.poll || POLL_DEFAULTS;
                const fields = 'token,stdout,stderr,compile_output,message,status,time,memory,exit_code';
                for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
                    if (signal?.aborted) {
                        throw new Judge0Error('Request cancelled.', { kind: 'aborted' });
                    }
                    const remaining = deadline - hooks.now();
                    if (remaining <= 0) {
                        throw new Judge0Error(`Timed out waiting for Judge0 submission ${token}.`, { kind: 'timeout' });
                    }
                    if (attempt > 0 || statusId === 1 || statusId === 2 || statusId === 0) {
                        await hooks.sleep(Math.min(intervalMs, Math.max(10, remaining)));
                    }
                    const afterSleep = deadline - hooks.now();
                    if (afterSleep <= 0) {
                        throw new Judge0Error(`Timed out waiting for Judge0 submission ${token}.`, { kind: 'timeout' });
                    }
                    const polled = await request(
                        `/submissions/${encodeURIComponent(token)}?base64_encoded=${b64}&fields=${fields}`,
                        { method: 'GET', timeoutMs: Math.max(1000, afterSleep), signal },
                    );
                    data = polled?.json || {};
                    const nextStatus = Number(data?.status?.id ?? data?.status_id ?? 0);
                    if (nextStatus >= 3) break;
                }
                const finalStatus = Number(data?.status?.id ?? data?.status_id ?? 0);
                if (finalStatus === 0 || finalStatus === 1 || finalStatus === 2) {
                    throw new Judge0Error(`Judge0 submission ${token} did not finish before the timeout.`, { kind: 'timeout' });
                }
            }

            return normalizeSubmission(data, {
                base64Encoded,
                durationMs: Math.max(0, hooks.now() - started),
            });
        },
    };
}

/* ------------------------------------------------------------------ *
 * Conversation API (for agent tools)
 * ------------------------------------------------------------------ */

function resolveSecret(state, ref) {
    const value = state.resolveSecrets(ref);
    return value && value !== ref ? String(value).trim() : '';
}

function matchLanguage(languages, query) {
    const needle = String(query || '').trim().toLowerCase();
    if (!needle) return null;
    const exact = languages.find(item => item.name.toLowerCase() === needle);
    if (exact) return exact;
    const starts = languages.find(item => item.name.toLowerCase().startsWith(`${needle} `) || item.name.toLowerCase().startsWith(`${needle}(`));
    if (starts) return starts;
    return languages.find(item => item.name.toLowerCase().includes(needle)) || null;
}

function apiFor(state) {
    const getSettings = () => state.settings() || {};
    const scrub = value => {
        if (value === null || value === undefined) return null;
        return typeof state.scrub === 'function' ? state.scrub(String(value)) : String(value);
    };

    const refusal = () => {
        if (!getSettings().judge0) return SWITCHED_OFF;
        return '';
    };

    const makeClient = (timeoutOverride) => {
        const s = getSettings();
        const mode = cleanMode(s.judge0Mode);
        const rapidApiKey = resolveSecret(state, RAPIDAPI_KEY_REF);
        if (mode === 'rapidapi' && !rapidApiKey) return { error: NO_RAPIDAPI_KEY };
        return {
            mode,
            client: client({
                mode,
                baseUrl: s.judge0BaseUrl,
                rapidApiHost: s.judge0RapidApiHost,
                timeout: timeoutOverride ?? s.judge0Timeout ?? DEFAULT_TIMEOUT_SECS,
                authToken: resolveSecret(state, TOKEN_KEY_REF),
                authUser: resolveSecret(state, USER_KEY_REF),
                rapidApiKey,
            }),
        };
    };

    return {
        async listLanguages({ query = '', timeout, signal } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const built = makeClient(timeout);
            if (built.error) return { error: built.error };
            try {
                const all = await built.client.languages({ signal });
                const needle = String(query || '').trim().toLowerCase();
                const filtered = needle
                    ? all.filter(lang => lang.name.toLowerCase().includes(needle) || String(lang.id) === needle)
                    : all;
                return {
                    mode: built.mode,
                    total: all.length,
                    count: filtered.length,
                    languages: filtered,
                };
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },

        async runCode({
            source_code,
            language_id,
            language,
            stdin,
            expected_output,
            cpu_time_limit,
            wall_time_limit,
            memory_limit,
            compiler_options,
            command_line_arguments,
            timeout,
            signal,
        } = {}) {
            const refused = refusal();
            if (refused) return { error: refused };
            const code = String(source_code ?? '');
            if (!code.trim()) return { error: 'source_code is required.' };
            const built = makeClient(timeout);
            if (built.error) return { error: built.error };

            try {
                let resolvedId = Number.isInteger(Number(language_id)) && Number(language_id) > 0 ? Number(language_id) : 0;
                let resolvedName = '';
                if (!resolvedId) {
                    if (!language) {
                        return { error: 'Provide either language_id (from judge0_list_languages) or a language name (e.g. "Python").' };
                    }
                    const langs = await built.client.languages({ signal });
                    const found = matchLanguage(langs, language);
                    if (!found) {
                        return { error: `No Judge0 language matched "${language}". Call judge0_list_languages to see supported language IDs.` };
                    }
                    resolvedId = found.id;
                    resolvedName = found.name;
                }

                const result = await built.client.submit({
                    language_id: resolvedId,
                    source_code: code,
                    stdin,
                    expected_output,
                    cpu_time_limit,
                    wall_time_limit,
                    memory_limit,
                    compiler_options,
                    command_line_arguments,
                }, {
                    wait: true,
                    base64Encoded: false,
                    timeoutMs: timeout ? clampTimeoutMs(timeout) : undefined,
                    signal,
                });

                return {
                    mode: built.mode,
                    language_id: resolvedId,
                    ...(resolvedName ? { language: resolvedName } : {}),
                    ...(result.token ? { token: result.token } : {}),
                    stdout: result.stdout !== null ? clipOutput(scrub(result.stdout)) : null,
                    stderr: result.stderr !== null ? clipOutput(scrub(result.stderr)) : null,
                    compile_output: result.compile_output !== null ? clipOutput(scrub(result.compile_output)) : null,
                    ...(result.message !== undefined ? { message: scrub(result.message) } : {}),
                    status: result.status,
                    time: result.time,
                    memory: result.memory,
                    ...(result.exit_code !== undefined ? { exit_code: result.exit_code } : {}),
                    durationMs: result.durationMs,
                };
            } catch (error) {
                return { error: explain(error, { mode: built.mode, endpoint: built.client.endpoint }) };
            }
        },
    };
}

/** Settings UI "Test Connection" check for either self-hosted or RapidAPI mode. */
async function check(options = {}) {
    const mode = cleanMode(options.mode);
    const rapidApiKey = String(options.rapidApiKey || '').trim();
    if (mode === 'rapidapi' && !rapidApiKey) {
        return { ok: false, mode, kind: 'auth', error: 'Add your X-RapidAPI-Key before testing the connection.' };
    }
    const c = client({
        mode,
        baseUrl: options.baseUrl,
        rapidApiHost: options.rapidApiHost,
        timeout: options.timeout ?? 15,
        authToken: options.authToken,
        authUser: options.authUser,
        rapidApiKey,
    });
    try {
        return await c.check({ signal: options.signal });
    } catch (error) {
        return {
            ok: false,
            mode,
            kind: error instanceof Judge0Error ? error.kind : 'http',
            status: error instanceof Judge0Error ? error.status : 0,
            error: explain(error, { mode, endpoint: c.endpoint }),
        };
    }
}

module.exports = {
    DEFAULT_BASE_URL,
    RAPIDAPI_HOSTS,
    DEFAULT_RAPIDAPI_HOST,
    DEFAULT_TIMEOUT_SECS,
    MODES,
    TOKEN_KEY_NAME,
    USER_KEY_NAME,
    RAPIDAPI_KEY_NAME,
    Judge0Error,
    cleanMode,
    cleanUrl,
    cleanRapidApiHost,
    clampTimeoutMs,
    configure,
    client,
    apiFor,
    check,
    _test: {
        normalizeSubmission,
        matchLanguage,
        reset: () => {
            hooks = {
                fetch: (...args) => globalThis.fetch(...args),
                sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
                now: () => Date.now(),
                poll: POLL_DEFAULTS,
            };
        },
    },
};
