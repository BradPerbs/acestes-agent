/**
 * NVIDIA PersonaPlex full-duplex speech-to-speech engine (github.com/NVIDIA/personaplex).
 *
 * Speaks PersonaPlex's native Moshi WebSocket binary framing protocol on `/api/chat`:
 *   0x00  Server -> Client  Handshake ACK (voice & text prompts loaded, session live)
 *   0x01  Bidirectional     Ogg-Opus audio frames (continuous 24 kHz / 48 kHz stream)
 *   0x02  Server -> Client  Streaming UTF-8 text tokens spoken by the model
 *   0x03  Bidirectional     Control frame
 *   0x04  Server -> Client  Metadata JSON
 *   0x05  Server -> Client  UTF-8 error message
 *
 * Also manages an optional local PersonaPlex server (`python -m moshi.server`)
 * running inside an isolated venv under userData/personaplex so a user with an
 * NVIDIA GPU can install and launch PersonaPlex directly from Settings, or point
 * Acestes at any remote PersonaPlex endpoint (RunPod, Baseten, Modal, LAN box).
 */

const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const wsClient = require('./ws-client');
const tones = require('./buddy-tone');

let electron = {};
try {
    electron = require('electron');
} catch {
    // Plain Node test run.
}

const DEFAULT_URL = 'wss://127.0.0.1:8998/api/chat';
const DEFAULT_VOICE = 'NATF2.pt';
const DEFAULT_MODEL = 'kyutai/moshika-pytorch-bf16';
const SAMPLE_RATE = 24000;
const SECRET = 'personaplex';
const HF_SECRET = 'huggingface';
const REPO_URL = 'https://github.com/NVIDIA/personaplex.git';

/**
 * Full-duplex speech-to-speech models that speak the identical `/api/chat` Ogg-Opus protocol.
 * Moshika & Moshiko (Kyutai, CC-BY-4.0) are completely ungated and require ZERO API keys!
 */
const MODELS = [
    { id: 'kyutai/moshika-pytorch-bf16', label: 'Moshika (Female, no key needed)', gated: false, package: 'moshi' },
    { id: 'kyutai/moshiko-pytorch-bf16', label: 'Moshiko (Male, no key needed)', gated: false, package: 'moshi' },
    { id: 'nvidia/personaplex-7b-v1', label: 'NVIDIA PersonaPlex 7B (18 voices, HF token)', gated: true, package: 'personaplex' },
];
const MODEL_IDS = new Set(MODELS.map(m => m.id));

function cleanModel(value) {
    const raw = String(value || '').trim();
    return MODEL_IDS.has(raw) ? raw : DEFAULT_MODEL;
}

function modelInfo(id) {
    return MODELS.find(m => m.id === cleanModel(id)) || MODELS[0];
}

/** Check whether the user already logged in via `huggingface-cli login` on this computer. */
function hasCachedHfToken() {
    const home = process.env.USERPROFILE || process.env.HOME || '';
    const candidates = [
        process.env.HF_TOKEN ? 'env' : '',
        home ? path.join(home, '.cache', 'huggingface', 'token') : '',
    ].filter(Boolean);
    for (const c of candidates) {
        if (c === 'env') return true;
        try {
            if (fs.existsSync(c) && fs.readFileSync(c, 'utf8').trim()) return true;
        } catch { /* ignore */ }
    }
    return false;
}

const MSG_HANDSHAKE = 0x00;
const MSG_AUDIO = 0x01;
const MSG_TEXT = 0x02;
const MSG_CONTROL = 0x03;
const MSG_METADATA = 0x04;
const MSG_ERROR = 0x05;

/** All 18 official NVIDIA PersonaPlex voice prompt presets. */
const VOICES = [
    { id: 'NATF0.pt', label: 'Natural Female 0', group: 'Natural Female' },
    { id: 'NATF1.pt', label: 'Natural Female 1', group: 'Natural Female' },
    { id: 'NATF2.pt', label: 'Natural Female 2', group: 'Natural Female' },
    { id: 'NATF3.pt', label: 'Natural Female 3', group: 'Natural Female' },
    { id: 'NATM0.pt', label: 'Natural Male 0', group: 'Natural Male' },
    { id: 'NATM1.pt', label: 'Natural Male 1', group: 'Natural Male' },
    { id: 'NATM2.pt', label: 'Natural Male 2', group: 'Natural Male' },
    { id: 'NATM3.pt', label: 'Natural Male 3', group: 'Natural Male' },
    { id: 'VARF0.pt', label: 'Variety Female 0', group: 'Variety Female' },
    { id: 'VARF1.pt', label: 'Variety Female 1', group: 'Variety Female' },
    { id: 'VARF2.pt', label: 'Variety Female 2', group: 'Variety Female' },
    { id: 'VARF3.pt', label: 'Variety Female 3', group: 'Variety Female' },
    { id: 'VARF4.pt', label: 'Variety Female 4', group: 'Variety Female' },
    { id: 'VARM0.pt', label: 'Variety Male 0', group: 'Variety Male' },
    { id: 'VARM1.pt', label: 'Variety Male 1', group: 'Variety Male' },
    { id: 'VARM2.pt', label: 'Variety Male 2', group: 'Variety Male' },
    { id: 'VARM3.pt', label: 'Variety Male 3', group: 'Variety Male' },
    { id: 'VARM4.pt', label: 'Variety Male 4', group: 'Variety Male' },
];

const VOICE_IDS = new Set(VOICES.map(v => v.id));

function cleanVoice(value) {
    const raw = String(value || '').trim();
    if (!raw) return DEFAULT_VOICE;
    if (VOICE_IDS.has(raw)) return raw;
    if (/^[A-Za-z0-9._-]{1,64}\.pt$/.test(raw)) return raw;
    return DEFAULT_VOICE;
}

/** Normalize a user-provided PersonaPlex URL into a clean ws:// or wss:// /api/chat base URL. */
function cleanUrl(value, fallback = DEFAULT_URL) {
    const text = String(value ?? '').trim();
    if (!text) return fallback;
    try {
        const parsed = new URL(text);
        if (!['ws:', 'wss:', 'http:', 'https:'].includes(parsed.protocol)) return fallback;
        if (parsed.username || parsed.password) return fallback;
        const proto = parsed.protocol === 'http:' ? 'ws:' : parsed.protocol === 'https:' ? 'wss:' : parsed.protocol;
        let pathname = parsed.pathname.replace(/\/+$/, '');
        if (!pathname || pathname === '/') pathname = '/api/chat';
        return `${proto}//${parsed.host}${pathname}`.slice(0, 300);
    } catch {
        return fallback;
    }
}

/** True for loopback addresses where PersonaPlex commonly uses a self-signed certificate. */
function isLocalAddress(url) {
    try {
        const host = new URL(url).hostname.toLowerCase();
        return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
    } catch {
        return false;
    }
}

/** Build the full `/api/chat?...` WebSocket URI with voice_prompt and text_prompt query params. */
function buildChatUrl(baseUrl, { voicePrompt = DEFAULT_VOICE, textPrompt = '', seed = null } = {}) {
    const clean = cleanUrl(baseUrl, DEFAULT_URL);
    const parsed = new URL(clean);
    parsed.searchParams.set('voice_prompt', cleanVoice(voicePrompt));
    if (textPrompt) parsed.searchParams.set('text_prompt', String(textPrompt).slice(0, 1200));
    if (Number.isInteger(seed)) parsed.searchParams.set('seed', String(seed));
    return parsed.toString();
}

/** Build a crisp role prompt for PersonaPlex as the live voice front-end of Acestes Buddy. */
function buildPersonaPrompt({ agentName = 'Acestes', tone = null, customPrompt = '' } = {}) {
    const custom = String(customPrompt || '').trim();
    if (custom) return custom.slice(0, 1200);
    const style = tone ? tones.direction(tone) : '';
    return [
        `You are ${agentName || 'Acestes'}, a fast, natural desktop voice copilot talking live with the user while your hands execute tasks on their computer in parallel.`,
        'Keep replies short, natural, and conversational (one brief sentence at a time).',
        'Acknowledge requests quickly ("on it", "got it, opening that now"), handle interruptions smoothly, and stay helpful while tasks run in the background.',
        style ? `Voice style: ${style}.` : '',
    ].filter(Boolean).join(' ');
}

/**
 * Open a live full-duplex PersonaPlex WebSocket session.
 *
 * Outgoing Ogg-Opus chunks sent before the server's `0x00` handshake ready
 * frame are held in order (keeping BOS `OpusHead` + `OpusTags` intact) and
 * flushed the moment the server signals ready.
 */
function createSession({
    url = DEFAULT_URL,
    voicePrompt = DEFAULT_VOICE,
    textPrompt = '',
    apiKey = '',
    insecure = null,
    timeout = 20000,
    connectFn = wsClient.connect,
    onReady = () => {},
    onAudio = () => {},
    onText = () => {},
    onMetadata = () => {},
    onError = () => {},
    onClose = () => {},
} = {}) {
    const chatUrl = buildChatUrl(url, { voicePrompt, textPrompt });
    const allowSelfSigned = typeof insecure === 'boolean' ? insecure : isLocalAddress(chatUrl);
    const headers = {};
    if (apiKey) headers.Authorization = `Api-Key ${apiKey}`;

    let ready = false;
    let closed = false;
    const queuedHeaders = [];
    let queuedAudio = [];
    let headerCount = 0;

    const sendFrame = (kind, payload) => {
        if (closed || !socket || !socket.isOpen()) return false;
        const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
        const frame = Buffer.allocUnsafe(1 + body.length);
        frame[0] = kind;
        body.copy(frame, 1);
        return socket.sendBinary(frame);
    };

    const flushPending = () => {
        for (const hdr of queuedHeaders) sendFrame(MSG_AUDIO, hdr);
        queuedHeaders.length = 0;
        for (const chunk of queuedAudio) sendFrame(MSG_AUDIO, chunk);
        queuedAudio = [];
    };

    const socket = connectFn({
        url: chatUrl,
        headers,
        insecure: allowSelfSigned,
        timeout,
        onOpen: () => {
            // Wait for 0x00 handshake from PersonaPlex before streaming audio.
        },
        onMessage: (data, isBinary) => {
            if (closed) return;
            if (!isBinary) {
                onText(String(data || ''));
                return;
            }
            const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
            if (buf.length === 0) return;
            const kind = buf[0];
            const payload = buf.subarray(1);
            switch (kind) {
                case MSG_HANDSHAKE:
                    if (!ready) {
                        ready = true;
                        flushPending();
                        onReady();
                    }
                    break;
                case MSG_AUDIO:
                    if (payload.length > 0) onAudio(new Uint8Array(payload));
                    break;
                case MSG_TEXT:
                    if (payload.length > 0) onText(payload.toString('utf8'));
                    break;
                case MSG_METADATA:
                    try {
                        onMetadata(JSON.parse(payload.toString('utf8')));
                    } catch {
                        // Ignore malformed metadata frames.
                    }
                    break;
                case MSG_ERROR:
                    onError(payload.toString('utf8') || 'PersonaPlex reported an error.');
                    break;
                case MSG_CONTROL:
                default:
                    break;
            }
        },
        onError: (error) => {
            if (!closed) onError(error?.message || String(error));
        },
        onClose: (code, reason) => {
            if (closed) return;
            closed = true;
            ready = false;
            onClose(code, reason);
        },
    });

    return {
        url: chatUrl,
        isReady: () => ready && !closed,
        isClosed: () => closed,
        /**
         * Stream an Ogg-Opus page (`Uint8Array` or `Buffer`) upstream.
         * The first two pages (OpusHead + OpusTags) are always preserved if
         * buffered before `0x00` ready; excess pre-ready speech pages are
         * bounded so latency stays zero on connect.
         */
        sendAudio(chunk, { isHeader = false } = {}) {
            if (closed || !chunk || chunk.length === 0) return false;
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            if (ready) return sendFrame(MSG_AUDIO, bytes);
            if (isHeader || headerCount < 2) {
                headerCount += 1;
                queuedHeaders.push(bytes);
            } else {
                queuedAudio.push(bytes);
                if (queuedAudio.length > 12) queuedAudio.shift();
            }
            return true;
        },
        sendControl(byte) {
            if (!ready || closed) return false;
            return sendFrame(MSG_CONTROL, Buffer.from([byte & 0xff]));
        },
        close() {
            if (closed) return;
            closed = true;
            ready = false;
            queuedHeaders.length = 0;
            queuedAudio = [];
            socket.close(1000, 'client closed');
        },
    };
}

/** Fast reachability probe for a PersonaPlex server (TCP connect + optional HTTP check). */
function probe(baseUrl = DEFAULT_URL, { timeout = 1500 } = {}) {
    const clean = cleanUrl(baseUrl, DEFAULT_URL);
    const parsed = new URL(clean);
    const secure = parsed.protocol === 'wss:';
    const port = parsed.port ? Number(parsed.port) : (secure ? 443 : 80);
    const started = Date.now();

    return new Promise((resolve) => {
        let settled = false;
        const done = (result) => {
            if (settled) return;
            settled = true;
            resolve({ url: clean, latencyMs: Date.now() - started, ...result });
        };

        const sock = net.connect({ host: parsed.hostname, port });
        const timer = setTimeout(() => {
            sock.destroy();
            done({ reachable: false, error: `No PersonaPlex server responded on ${parsed.host}` });
        }, timeout);

        sock.once('connect', () => {
            clearTimeout(timer);
            sock.destroy();
            done({ reachable: true });
        });
        sock.once('error', (error) => {
            clearTimeout(timer);
            done({ reachable: false, error: error.message });
        });
    });
}

/* ------------------------------------------------------------------ *
 * Optional local PersonaPlex server manager (userData/personaplex)
 * ------------------------------------------------------------------ */

let localProc = null;
let localState = { state: 'stopped', pid: 0, port: 8998, message: '', logs: [] };
let localListeners = new Set();
let installPromise = null;

function notifyLocal(patch = {}) {
    localState = { ...localState, ...patch };
    const snap = { ...localState, logs: localState.logs.slice(-30) };
    for (const fn of localListeners) {
        try { fn(snap); } catch { /* listener error */ }
    }
}

function appendLog(line) {
    const clean = String(line || '').trim();
    if (!clean) return;
    localState.logs = [...localState.logs.slice(-60), clean];
}

function dataRoot() {
    try {
        return path.join(electron.app.getPath('userData'), 'personaplex');
    } catch {
        return path.join(process.cwd(), '.personaplex');
    }
}

function venvPython() {
    const base = path.join(dataRoot(), 'venv');
    return process.platform === 'win32'
        ? path.join(base, 'Scripts', 'python.exe')
        : path.join(base, 'bin', 'python');
}

function localInstalled(modelId = '') {
    if (!fs.existsSync(venvPython())) return false;
    const marker = path.join(dataRoot(), 'installed.json');
    if (!fs.existsSync(marker)) return false;
    if (!modelId) return true;
    try {
        const info = JSON.parse(fs.readFileSync(marker, 'utf8'));
        const wantedPkg = modelInfo(modelId).package;
        if (wantedPkg === 'personaplex') return Boolean(info.personaplex);
        return Boolean(info.moshi || info.personaplex);
    } catch {
        return true;
    }
}

function onLocalChange(fn) {
    localListeners.add(fn);
    return () => localListeners.delete(fn);
}

function localStatus(modelId = '') {
    return {
        installed: localInstalled(modelId),
        hasCachedHfToken: hasCachedHfToken(),
        state: localState.state,
        pid: localState.pid,
        port: localState.port,
        message: localState.message,
        logs: localState.logs.slice(-20),
        folder: dataRoot(),
    };
}

function runStep(cmd, args, { cwd, env } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(cmd, args, {
            cwd,
            env: { ...process.env, ...(env || {}) },
            windowsHide: true,
        });
        child.stdout?.on('data', chunk => String(chunk).split(/\r?\n/).forEach(appendLog));
        child.stderr?.on('data', chunk => String(chunk).split(/\r?\n/).forEach(appendLog));
        child.on('error', reject);
        child.on('exit', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`${cmd} exited with code ${code}`));
        });
    });
}

async function hasTool(name) {
    try {
        await runStep(name, ['--version']);
        return true;
    } catch {
        return false;
    }
}

/**
 * Install the local full-duplex voice runtime into an isolated venv under userData/personaplex.
 * - For ungated Kyutai Moshi (`moshika` / `moshiko`): installs PyPI `moshi` directly (no git clone, no HF key!).
 * - For gated NVIDIA PersonaPlex 7B: clones `NVIDIA/personaplex` and installs its `moshi/` package.
 */
async function installLocal({ model = DEFAULT_MODEL } = {}) {
    if (installPromise) return installPromise;
    const spec = modelInfo(model);
    installPromise = (async () => {
        const root = dataRoot();
        const repoDir = path.join(root, 'repo');
        const venvDir = path.join(root, 'venv');
        fs.mkdirSync(root, { recursive: true });
        notifyLocal({ state: 'installing', message: 'Preparing local full-duplex voice environment...' });

        const useUv = await hasTool('uv');
        if (!fs.existsSync(venvPython())) {
            notifyLocal({ state: 'installing', message: 'Creating Python virtual environment...' });
            if (useUv) await runStep('uv', ['venv', venvDir, '--python', '3.11']);
            else await runStep('python', ['-m', 'venv', venvDir]);
        }

        const markerPath = path.join(root, 'installed.json');
        let marker = {};
        try { marker = JSON.parse(fs.readFileSync(markerPath, 'utf8')); } catch { marker = {}; }

        if (spec.package === 'personaplex') {
            if (!fs.existsSync(repoDir)) {
                notifyLocal({ state: 'installing', message: 'Cloning NVIDIA/personaplex...' });
                await runStep('git', ['clone', '--depth', '1', REPO_URL, repoDir]);
            }
            notifyLocal({ state: 'installing', message: 'Installing NVIDIA PersonaPlex (moshi)...' });
            if (useUv) await runStep('uv', ['pip', 'install', '--python', venvPython(), path.join(repoDir, 'moshi')]);
            else await runStep(venvPython(), ['-m', 'pip', 'install', path.join(repoDir, 'moshi')]);
            marker.personaplex = true;
            marker.moshi = true;
        } else {
            notifyLocal({ state: 'installing', message: 'Installing Moshi full-duplex server (no API key needed)...' });
            if (useUv) await runStep('uv', ['pip', 'install', '--python', venvPython(), 'moshi']);
            else await runStep(venvPython(), ['-m', 'pip', 'install', 'moshi']);
            marker.moshi = true;
        }

        marker.installedAt = Date.now();
        fs.writeFileSync(markerPath, JSON.stringify(marker), 'utf8');
        notifyLocal({ state: 'stopped', message: 'Installed and ready to launch.' });
        return localStatus(spec.id);
    })().catch((error) => {
        notifyLocal({ state: 'error', message: error.message });
        throw error;
    }).finally(() => {
        installPromise = null;
    });
    return installPromise;
}

/** Start the local full-duplex server (`python -m moshi.server`), auto-installing if needed. */
async function startLocal({ port = 8998, model = DEFAULT_MODEL, hfToken = '', cpuOffload = false } = {}) {
    if (localProc && localState.state === 'running') return localStatus(model);
    const spec = modelInfo(model);
    if (!localInstalled(spec.id)) {
        await installLocal({ model: spec.id });
    }
    const root = dataRoot();
    const sslDir = path.join(root, 'ssl');
    fs.mkdirSync(sslDir, { recursive: true });

    const args = ['-m', 'moshi.server', '--host', '127.0.0.1', '--port', String(port), '--ssl', sslDir];
    if (spec.package !== 'personaplex') {
        args.push('--hf-repo', spec.id);
    }
    if (cpuOffload) args.push('--cpu-offload');
    const env = { ...process.env };
    if (hfToken) env.HF_TOKEN = hfToken;

    notifyLocal({ state: 'starting', port, message: `Loading ${spec.label}...` });
    const child = spawn(venvPython(), args, { cwd: root, env, windowsHide: true });
    localProc = child;
    notifyLocal({ pid: child.pid || 0 });

    const onLine = (text) => {
        for (const line of String(text || '').split(/\r?\n/)) {
            if (!line.trim()) continue;
            appendLog(line);
            if (/running on|access the web ui|listening on|server started|uvicorn running/i.test(line)) {
                notifyLocal({ state: 'running', message: `Full-duplex voice running on 127.0.0.1:${port}` });
            }
        }
    };
    child.stdout?.on('data', onLine);
    child.stderr?.on('data', onLine);
    child.on('error', (error) => {
        if (localProc === child) localProc = null;
        notifyLocal({ state: 'error', pid: 0, message: error.message });
    });
    child.on('exit', (code) => {
        if (localProc === child) localProc = null;
        if (localState.state !== 'stopped') {
            notifyLocal({
                state: code === 0 ? 'stopped' : 'error',
                pid: 0,
                message: code === 0 ? 'Voice server stopped.' : `Voice server exited (code ${code}).`,
            });
        }
    });

    const deadline = Date.now() + 90000;
    while (localProc === child && Date.now() < deadline) {
        const checked = await probe(`wss://127.0.0.1:${port}/api/chat`, { timeout: 600 });
        if (checked.reachable) {
            notifyLocal({ state: 'running', message: `Full-duplex voice running on 127.0.0.1:${port}` });
            return localStatus(spec.id);
        }
        await new Promise(resolve => setTimeout(resolve, 600));
    }
    return localStatus(spec.id);
}

function stopLocal() {
    if (!localProc) {
        notifyLocal({ state: 'stopped', pid: 0, message: '' });
        return localStatus();
    }
    const child = localProc;
    localProc = null;
    notifyLocal({ state: 'stopped', pid: 0, message: 'Stopped.' });
    try { child.kill(); } catch { /* already gone */ }
    return localStatus();
}

module.exports = {
    DEFAULT_URL,
    DEFAULT_VOICE,
    DEFAULT_MODEL,
    SAMPLE_RATE,
    SECRET,
    HF_SECRET,
    MODELS,
    MODEL_IDS,
    VOICES,
    VOICE_IDS,
    MSG_HANDSHAKE,
    MSG_AUDIO,
    MSG_TEXT,
    MSG_CONTROL,
    MSG_METADATA,
    MSG_ERROR,
    cleanModel,
    modelInfo,
    hasCachedHfToken,
    cleanVoice,
    cleanUrl,
    isLocalAddress,
    buildChatUrl,
    buildPersonaPrompt,
    createSession,
    probe,
    localInstalled,
    localStatus,
    onLocalChange,
    installLocal,
    startLocal,
    stopLocal,
};
