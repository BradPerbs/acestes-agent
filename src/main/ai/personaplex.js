/**
 * Full-duplex speech-to-speech engine (Kyutai Moshi / NVIDIA PersonaPlex).
 *
 * Speaks the native Moshi/PersonaPlex WebSocket binary framing protocol on `/api/chat`:
 *   0x00  Server -> Client  Handshake ACK (model ready, session live)
 *   0x01  Bidirectional     Ogg-Opus audio frames (continuous 24 kHz / 48 kHz stream)
 *   0x02  Server -> Client  Streaming UTF-8 text tokens spoken by the model
 *   0x03  Bidirectional     Control frame
 *   0x04  Server -> Client  Metadata JSON
 *   0x05  Server -> Client  UTF-8 error message
 *
 * Also manages an automatic local GPU server (`python -m moshi.server`) inside
 * an isolated venv under userData/personaplex:
 *   - Automatically detects NVIDIA GPU via `nvidia-smi` and installs CUDA PyTorch
 *     (never CPU-only Windows PyTorch!) + `bitsandbytes` (for 8-bit models) +
 *     `hf_transfer` (for high-speed downloads).
 *   - Defaults to ungated `kyutai/moshika-pytorch-q8` (~8 GB VRAM, zero API keys).
 *   - Streams real-time stage, download %, MB/s speed, GPU info, and live logs
 *     to Settings so the user always sees exact progress.
 */

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const wsClient = require('./ws-client');
const tones = require('./buddy-tone');

let electron = {};
try {
    electron = require('electron');
} catch {
    // Plain Node test run.
}

const DEFAULT_URL = 'ws://127.0.0.1:8998/api/chat';
const DEFAULT_VOICE = 'NATF2.pt';
const DEFAULT_MODEL = 'kyutai/moshika-pytorch-q8';
const SAMPLE_RATE = 24000;
const SECRET = 'personaplex';
const HF_SECRET = 'huggingface';
const REPO_URL = 'https://github.com/NVIDIA/personaplex.git';
const PYTORCH_CUDA_INDEX = 'https://download.pytorch.org/whl/cu124';

const MSG_HANDSHAKE = 0x00;
const MSG_AUDIO = 0x01;
const MSG_TEXT = 0x02;
const MSG_CONTROL = 0x03;
const MSG_METADATA = 0x04;
const MSG_ERROR = 0x05;

/**
 * Full-duplex speech-to-speech models that speak the identical `/api/chat` Ogg-Opus protocol.
 * Moshika/Moshiko q8 (~8.1 GB, CC-BY-4.0) are ungated, need ZERO API keys, and fit easily on 12-16 GB GPUs.
 */
const MODELS = [
    { id: 'kyutai/moshika-pytorch-q8', label: 'Moshika 8-bit (Female, ~8 GB VRAM, no key)', gated: false, package: 'moshi', quant: true, approxGb: 8.1 },
    { id: 'kyutai/moshiko-pytorch-q8', label: 'Moshiko 8-bit (Male, ~8 GB VRAM, no key)', gated: false, package: 'moshi', quant: true, approxGb: 8.1 },
    { id: 'kyutai/moshika-pytorch-bf16', label: 'Moshika BF16 (Female, ~15 GB VRAM, no key)', gated: false, package: 'moshi', quant: false, approxGb: 15.4 },
    { id: 'kyutai/moshiko-pytorch-bf16', label: 'Moshiko BF16 (Male, ~15 GB VRAM, no key)', gated: false, package: 'moshi', quant: false, approxGb: 15.4 },
    { id: 'nvidia/personaplex-7b-v1', label: 'NVIDIA PersonaPlex 7B (18 voices, HF token)', gated: true, package: 'personaplex', quant: false, approxGb: 15.4 },
];
const MODEL_IDS = new Set(MODELS.map(m => m.id));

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

function cleanModel(value) {
    const raw = String(value || '').trim();
    return MODEL_IDS.has(raw) ? raw : DEFAULT_MODEL;
}

function modelInfo(id) {
    return MODELS.find(m => m.id === cleanModel(id)) || MODELS[0];
}

function cleanVoice(value) {
    const raw = String(value || '').trim();
    if (!raw) return DEFAULT_VOICE;
    if (VOICE_IDS.has(raw)) return raw;
    if (/^[A-Za-z0-9._-]{1,64}\.pt$/.test(raw)) return raw;
    return DEFAULT_VOICE;
}

/** Normalize a user-provided server URL into a clean ws:// or wss:// /api/chat base URL. */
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

function hasCachedHfToken() {
    const home = process.env.USERPROFILE || process.env.HOME || '';
    if (process.env.HF_TOKEN) return true;
    if (!home) return false;
    try {
        const file = path.join(home, '.cache', 'huggingface', 'token');
        return fs.existsSync(file) && Boolean(fs.readFileSync(file, 'utf8').trim());
    } catch {
        return false;
    }
}

/** Open a live full-duplex WebSocket session speaking the Moshi/PersonaPlex binary protocol. */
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
            // Wait for 0x00 handshake ready frame from server.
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
                    onError(payload.toString('utf8') || 'Voice server reported an error.');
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

/** Fast TCP reachability probe for a voice server endpoint. */
function probe(baseUrl = DEFAULT_URL, { timeout = 1200 } = {}) {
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
            done({ reachable: false, error: `No voice server responded on ${parsed.host}` });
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
 * Local GPU Server Manager (userData/personaplex)
 * ------------------------------------------------------------------ */

let cachedGpu = null;
let gpuProbePromise = null;

function detectGpu() {
    if (cachedGpu) return Promise.resolve(cachedGpu);
    if (gpuProbePromise) return gpuProbePromise;
    gpuProbePromise = new Promise((resolve) => {
        execFile('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { timeout: 3000, windowsHide: true }, (err, stdout) => {
            gpuProbePromise = null;
            if (err || !stdout) {
                cachedGpu = { hasNvidia: false, name: '', vramMb: 0 };
                resolve(cachedGpu);
                return;
            }
            const first = String(stdout).trim().split(/\r?\n/)[0] || '';
            const [name, vramStr] = first.split(',').map(s => s.trim());
            cachedGpu = {
                hasNvidia: Boolean(name),
                name: name || '',
                vramMb: Number(vramStr) || 0,
            };
            resolve(cachedGpu);
        });
    });
    return gpuProbePromise;
}

let localProc = null;
let installProc = null;
let installCancelled = false;
let installWatcher = null;
let downloadWatcher = null;
let readyPoller = null;
let installPromise = null;
let startingModel = DEFAULT_MODEL;
const localListeners = new Set();

let localState = {
    state: 'stopped', // stopped | installing | downloading | loading | running | error
    stage: '',
    percent: null,
    downloadedMb: 0,
    totalMb: 0,
    speedMbps: 0,
    pid: 0,
    port: 8998,
    model: DEFAULT_MODEL,
    cuda: null, // true | false | null
    gpu: null,
    message: '',
    logs: [],
};

let logPushTimer = null;

function notifyLocal(patch = {}) {
    if (logPushTimer) {
        clearTimeout(logPushTimer);
        logPushTimer = null;
    }
    localState = { ...localState, ...patch };
    const snap = localStatus(localState.model);
    for (const fn of localListeners) {
        try { fn(snap); } catch { /* ignore listener errors */ }
    }
}

function appendLog(line) {
    const clean = String(line || '').replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').trim();
    if (!clean) return;
    // Collapse consecutive tqdm percentage updates onto the last line so the log stays clean.
    const logs = localState.logs;
    if (logs.length > 0 && /\d+%\|/.test(clean) && /\d+%\|/.test(logs[logs.length - 1])) {
        logs[logs.length - 1] = clean;
    } else {
        localState.logs = [...logs.slice(-50), clean];
    }
    if (!logPushTimer && localListeners.size > 0) {
        logPushTimer = setTimeout(() => {
            logPushTimer = null;
            notifyLocal();
        }, 450);
        logPushTimer.unref?.();
    }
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

function markerPath() {
    return path.join(dataRoot(), 'installed.json');
}

function readMarker() {
    try {
        return JSON.parse(fs.readFileSync(markerPath(), 'utf8'));
    } catch {
        return {};
    }
}

function localInstalled(modelId = '') {
    if (!fs.existsSync(venvPython())) return false;
    if (!fs.existsSync(markerPath())) return false;
    const info = readMarker();
    if (!modelId) return Boolean(info.activePackage || info.moshi || info.personaplex);
    const spec = modelInfo(modelId);
    // Kyutai `moshi` and NVIDIA `moshi-personaplex` share the `moshi` module namespace,
    // so only one can be active in site-packages/moshi at a time.
    if (info.activePackage !== spec.package) return false;
    if (spec.quant && !info.bitsandbytes) return false;
    return true;
}

/** Check real Hugging Face cache bytes on disk for `modelId` (handles active `.incomplete` files on Windows). */
function measureHfModelMb(modelId) {
    try {
        const home = process.env.USERPROFILE || process.env.HOME || os.homedir();
        const repoFolder = `models--${String(modelId || '').replace(/\//g, '--')}`;
        const blobsDir = path.join(home, '.cache', 'huggingface', 'hub', repoFolder, 'blobs');
        if (!fs.existsSync(blobsDir)) return 0;
        let total = 0;
        for (const entry of fs.readdirSync(blobsDir)) {
            const full = path.join(blobsDir, entry);
            try {
                // Opening with read-only fd reads actual written size even while Python holds the write handle on Windows.
                const fd = fs.openSync(full, 'r');
                try {
                    total += fs.fstatSync(fd).size;
                } finally {
                    fs.closeSync(fd);
                }
            } catch {
                try { total += fs.statSync(full).size; } catch { /* ignore */ }
            }
        }
        return total / (1024 * 1024);
    } catch {
        return 0;
    }
}

function stopWatchers() {
    if (logPushTimer) {
        clearTimeout(logPushTimer);
        logPushTimer = null;
    }
    if (installWatcher) {
        clearInterval(installWatcher);
        installWatcher = null;
    }
    if (downloadWatcher) {
        clearInterval(downloadWatcher);
        downloadWatcher = null;
    }
    if (readyPoller) {
        clearInterval(readyPoller);
        readyPoller = null;
    }
}

/** Measure size of a directory tree in MB (bounded depth for fast 1-second polling). */
function measureDirMb(dir, depth = 0) {
    if (depth > 4) return 0;
    let total = 0;
    try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            try {
                if (entry.isDirectory()) total += measureDirMb(full, depth + 1);
                else if (entry.isFile()) total += fs.statSync(full).size;
            } catch { /* ignore transient temp entries */ }
        }
    } catch {
        return 0;
    }
    return total / (1024 * 1024);
}

/** Find the active uv archive extraction folder created since `startedAt` and return its size in MB. */
function measureActiveUvMb(startedAt) {
    try {
        const base = process.platform === 'win32'
            ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'uv', 'cache', 'archive-v0')
            : path.join(os.homedir(), '.cache', 'uv', 'archive-v0');
        if (!fs.existsSync(base)) return 0;
        let newest = null;
        let newestMtime = startedAt - 10000;
        for (const entry of fs.readdirSync(base)) {
            const full = path.join(base, entry);
            try {
                const st = fs.statSync(full);
                if (st.isDirectory() && st.mtimeMs >= newestMtime) {
                    newestMtime = st.mtimeMs;
                    newest = full;
                }
            } catch { /* ignore */ }
        }
        return newest ? measureDirMb(newest) : 0;
    } catch {
        return 0;
    }
}

function startInstallWatcher({ label, startPct = 20, endPct = 62, approxMb = 2500 }) {
    if (installWatcher) {
        clearInterval(installWatcher);
        installWatcher = null;
    }
    const startedAt = Date.now();
    let lastMb = 0;
    let lastAt = startedAt;
    let speed = 0;

    installWatcher = setInterval(() => {
        if (!installProc || installCancelled) {
            clearInterval(installWatcher);
            installWatcher = null;
            return;
        }
        const now = Date.now();
        const elapsedSec = Math.max(1, Math.round((now - startedAt) / 1000));
        const nowMb = measureActiveUvMb(startedAt);
        const dtSec = Math.max(0.2, (now - lastAt) / 1000);
        const deltaMb = Math.max(0, nowMb - lastMb);
        if (deltaMb > 0.5) speed = Math.round((deltaMb / dtSec) * 10) / 10;
        lastMb = Math.max(lastMb, nowMb);
        lastAt = now;

        const frac = nowMb > 10
            ? Math.min(0.96, nowMb / approxMb)
            : Math.min(0.4, elapsedSec / 180);
        const pct = Math.round(startPct + frac * (endPct - startPct));
        const gbNow = (nowMb / 1024).toFixed(2);
        const gbTot = (approxMb / 1024).toFixed(1);
        const detail = nowMb > 15
            ? `${gbNow} / ${gbTot} GB${speed > 0.2 ? `, ${speed} MB/s` : ''}`
            : `downloading wheel, ${elapsedSec}s`;
        notifyLocal({
            state: 'installing',
            stage: 'cuda',
            percent: pct,
            downloadedMb: Math.round(nowMb),
            totalMb: approxMb,
            speedMbps: speed,
            message: `${label} (${detail})`,
        });
    }, 1000);
    installWatcher.unref?.();
}

function startDownloadWatcher(modelId) {
    stopWatchers();
    const spec = modelInfo(modelId);
    const totalMb = Math.round((spec.approxGb || 8.1) * 1024);
    let lastMb = measureHfModelMb(modelId);
    let lastAt = Date.now();

    downloadWatcher = setInterval(() => {
        if (!localProc || localState.state === 'running' || localState.state === 'stopped' || localState.state === 'error') {
            clearInterval(downloadWatcher);
            downloadWatcher = null;
            return;
        }
        const nowMb = measureHfModelMb(modelId);
        const now = Date.now();
        const dtSec = Math.max(0.2, (now - lastAt) / 1000);
        const deltaMb = Math.max(0, nowMb - lastMb);
        // NVIDIA PersonaPlex prints "loading mimi"/"loading moshi" before downloading weights;
        // keep showing download progress whenever HF cache bytes are actively growing.
        const activelyDownloading = deltaMb > 0.25;
        if (localState.stage !== 'downloading' && !activelyDownloading) return;
        const speed = activelyDownloading ? Math.round((deltaMb / dtSec) * 10) / 10 : localState.speedMbps;
        lastMb = nowMb;
        lastAt = now;
        const pct = Math.min(99, Math.round((nowMb / totalMb) * 100));
        const gbNow = (nowMb / 1024).toFixed(2);
        const gbTot = (totalMb / 1024).toFixed(1);
        notifyLocal({
            state: 'downloading',
            stage: 'downloading',
            percent: pct,
            downloadedMb: Math.round(nowMb),
            totalMb,
            speedMbps: speed,
            message: nowMb > 5
                ? `Downloading ${spec.id.split('/')[1]} (${gbNow} / ${gbTot} GB${speed > 0.2 ? `, ${speed} MB/s` : ''})`
                : `Connecting to Hugging Face for ${spec.id.split('/')[1]}...`,
        });
    }, 1000);
    downloadWatcher.unref?.();
}

function onLocalChange(fn) {
    localListeners.add(fn);
    return () => localListeners.delete(fn);
}

function localStatus(modelId = '') {
    const targetModel = modelId || localState.model || DEFAULT_MODEL;
    const marker = readMarker();
    return {
        installed: localInstalled(targetModel),
        hasCachedHfToken: hasCachedHfToken(),
        cuda: localState.cuda !== null ? localState.cuda : (typeof marker.cuda === 'boolean' ? marker.cuda : null),
        gpu: localState.gpu || cachedGpu,
        state: localState.state,
        stage: localState.stage,
        percent: localState.percent,
        downloadedMb: localState.downloadedMb,
        totalMb: localState.totalMb,
        speedMbps: localState.speedMbps,
        pid: localState.pid,
        port: localState.port,
        model: targetModel,
        message: localState.message,
        logs: localState.logs.slice(-24),
        folder: dataRoot(),
    };
}

function runStep(cmd, args, { cwd, env, onLine } = {}) {
    return new Promise((resolve, reject) => {
        if (installCancelled) {
            reject(new Error('Installation stopped.'));
            return;
        }
        const child = spawn(cmd, args, {
            cwd,
            env: { ...process.env, PYTHONUNBUFFERED: '1', ...(env || {}) },
            windowsHide: true,
        });
        installProc = child;
        const feed = (chunk) => {
            for (const line of String(chunk || '').split(/[\r\n]+/)) {
                if (!line.trim()) continue;
                appendLog(line);
                onLine?.(line);
            }
        };
        child.stdout?.on('data', feed);
        child.stderr?.on('data', feed);
        child.on('error', (err) => {
            if (installProc === child) installProc = null;
            reject(err);
        });
        child.on('exit', (code) => {
            if (installProc === child) installProc = null;
            if (installCancelled) reject(new Error('Installation stopped.'));
            else if (code === 0) resolve();
            else reject(new Error(`${cmd} exited with code ${code}`));
        });
    });
}

function runCapture(cmd, args) {
    return new Promise((resolve) => {
        execFile(cmd, args, { timeout: 15000, windowsHide: true }, (err, stdout, stderr) => {
            resolve({ ok: !err, stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
        });
    });
}

async function hasTool(name) {
    const res = await runCapture(name, ['--version']);
    return res.ok;
}

/** Verify whether the venv currently has CUDA-enabled PyTorch installed. */
async function probeVenvCuda() {
    if (!fs.existsSync(venvPython())) return { ok: false, cuda: false, version: '' };
    const res = await runCapture(venvPython(), ['-c', 'import torch; print(torch.__version__, torch.cuda.is_available())']);
    if (!res.ok) return { ok: false, cuda: false, version: '' };
    const [version, avail] = res.stdout.split(/\s+/);
    return { ok: true, cuda: avail === 'True', version: version || '' };
}

/**
 * Install (or repair CPU->CUDA) the local full-duplex voice runtime in `userData/personaplex/venv`.
 * Always installs CUDA PyTorch when an NVIDIA GPU is detected, plus `bitsandbytes` & `hf_transfer`.
 */
async function installLocal({ model = DEFAULT_MODEL } = {}) {
    if (installPromise) return installPromise;
    const spec = modelInfo(model);
    installCancelled = false;
    installPromise = (async () => {
        const root = dataRoot();
        const repoDir = path.join(root, 'repo');
        const venvDir = path.join(root, 'venv');
        fs.mkdirSync(root, { recursive: true });

        const gpu = await detectGpu();
        notifyLocal({
            state: 'installing',
            stage: 'setup',
            percent: 5,
            model: spec.id,
            gpu,
            message: gpu.hasNvidia
                ? `Detected ${gpu.name} (${Math.round(gpu.vramMb / 1024)} GB VRAM). Preparing environment...`
                : 'Preparing Python environment...',
        });

        const useUv = await hasTool('uv');
        if (!fs.existsSync(venvPython())) {
            notifyLocal({ state: 'installing', percent: 15, message: 'Creating isolated Python 3.11 environment...' });
            if (useUv) await runStep('uv', ['venv', venvDir, '--python', '3.11']);
            else await runStep('python', ['-m', 'venv', venvDir]);
        }

        const pipInstall = (packages, extraArgs = []) => {
            if (useUv) return runStep('uv', ['pip', 'install', '--python', venvPython(), ...extraArgs, ...packages]);
            return runStep(venvPython(), ['-m', 'pip', 'install', ...extraArgs, ...packages]);
        };

        const marker = readMarker();

        // 1. Install CUDA PyTorch FIRST on NVIDIA GPUs so Windows never gets CPU-only torch!
        //    torch==2.4.1+cu124 satisfies BOTH Kyutai moshi and NVIDIA moshi-personaplex cleanly.
        const torchNow = await probeVenvCuda();
        const needCudaUpgrade = gpu.hasNvidia && !torchNow.cuda;
        if (!torchNow.ok || needCudaUpgrade) {
            const torchSpec = 'torch==2.4.1';
            const label = gpu.hasNvidia
                ? `Installing CUDA PyTorch for ${gpu.name}`
                : 'Installing PyTorch';
            notifyLocal({
                state: 'installing',
                stage: 'cuda',
                percent: 20,
                message: `${label} (one-time ~2.4 GB download)...`,
            });
            startInstallWatcher({ label, startPct: 20, endPct: 62, approxMb: 2500 });
            try {
                if (gpu.hasNvidia) {
                    await pipInstall([torchSpec], ['--index-url', PYTORCH_CUDA_INDEX, '--force-reinstall']);
                } else {
                    await pipInstall([torchSpec]);
                }
            } finally {
                if (installWatcher) {
                    clearInterval(installWatcher);
                    installWatcher = null;
                }
            }
        }

        // Pin the installed CUDA torch version via a constraints file so step 2 NEVER
        // re-downloads or upgrades/downgrades torch (prevents a duplicate 2.4 GB download).
        const afterTorch = await probeVenvCuda();
        const constraintFile = path.join(root, 'torch-constraint.txt');
        const constraintArgs = [];
        if (afterTorch.ok && afterTorch.version) {
            fs.writeFileSync(constraintFile, `torch==${afterTorch.version}\n`, 'utf8');
            constraintArgs.push('-c', constraintFile);
        }

        // 2. Install moshi / PersonaPlex + bitsandbytes (for 8-bit models) + hf_transfer (for fast downloads).
        notifyLocal({ state: 'installing', stage: 'packages', percent: 68, message: `Installing ${spec.package === 'personaplex' ? 'NVIDIA PersonaPlex' : 'Moshi'} & fast downloader...` });
        const cudaExtra = [
            ...constraintArgs,
            ...(gpu.hasNvidia ? ['--extra-index-url', PYTORCH_CUDA_INDEX] : []),
        ];
        if (spec.package === 'personaplex') {
            if (!fs.existsSync(repoDir)) {
                await runStep('git', ['clone', '--depth', '1', REPO_URL, repoDir]);
            }
            // Uninstall Kyutai moshi so its server.py never collides with NVIDIA moshi-personaplex.
            if (useUv) await runCapture('uv', ['pip', 'uninstall', '--python', venvPython(), 'moshi']);
            else await runCapture(venvPython(), ['-m', 'pip', 'uninstall', '-y', 'moshi']);
            const ppExtra = [...cudaExtra, ...(useUv ? ['--reinstall-package', 'moshi-personaplex'] : ['--force-reinstall', '--no-deps'])];
            await pipInstall([path.join(repoDir, 'moshi'), 'hf_transfer', 'accelerate'], ppExtra);
            marker.activePackage = 'personaplex';
            marker.personaplex = true;
            marker.moshi = false;
        } else {
            // Uninstall NVIDIA moshi-personaplex so its server.py (which requests voices.tgz) never collides with Kyutai moshi.
            if (useUv) await runCapture('uv', ['pip', 'uninstall', '--python', venvPython(), 'moshi-personaplex']);
            else await runCapture(venvPython(), ['-m', 'pip', 'uninstall', '-y', 'moshi-personaplex']);
            const pkgs = ['moshi', 'hf_transfer'];
            if (spec.quant) pkgs.push('bitsandbytes>=0.45.0');
            const moshiExtra = [...cudaExtra, ...(useUv ? ['--reinstall-package', 'moshi'] : [])];
            await pipInstall(pkgs, moshiExtra);
            marker.activePackage = 'moshi';
            marker.moshi = true;
            marker.personaplex = false;
            if (spec.quant) marker.bitsandbytes = true;
        }

        // 3. Re-verify CUDA PyTorch wasn't downgraded back to +cpu by a dependency.
        const verify = await probeVenvCuda();
        if (gpu.hasNvidia && !verify.cuda) {
            const torchSpec = spec.package === 'personaplex' ? 'torch==2.4.1' : 'torch==2.5.1';
            notifyLocal({ state: 'installing', percent: 85, message: 'Restoring CUDA PyTorch wheel...' });
            await pipInstall([torchSpec], ['--index-url', PYTORCH_CUDA_INDEX, '--force-reinstall', '--no-deps']);
        }
        const finalCheck = await probeVenvCuda();
        marker.cuda = finalCheck.cuda;
        marker.torch = finalCheck.version;
        marker.installedAt = Date.now();
        fs.writeFileSync(markerPath(), JSON.stringify(marker), 'utf8');

        notifyLocal({
            state: 'stopped',
            stage: 'installed',
            percent: 100,
            cuda: finalCheck.cuda,
            gpu,
            message: finalCheck.cuda
                ? `Ready on ${gpu.name || 'CUDA GPU'} (PyTorch ${finalCheck.version}).`
                : `Installed (PyTorch ${finalCheck.version || 'CPU'}).`,
        });
        return localStatus(spec.id);
    })().catch((error) => {
        if (installCancelled) {
            notifyLocal({ state: 'stopped', stage: '', percent: null, pid: 0, message: 'Stopped.' });
            return localStatus(spec.id);
        }
        notifyLocal({ state: 'error', stage: 'error', percent: null, message: error.message });
        throw error;
    }).finally(() => {
        installPromise = null;
    });
    return installPromise;
}

/** Parse live tqdm / moshi.server log lines into structured UI stage & progress updates. */
function handleServerLine(line, spec, port) {
    appendLog(line);
    const lower = line.toLowerCase();

    if (/retrieving checkpoint/i.test(line)) {
        notifyLocal({
            state: 'downloading',
            stage: 'downloading',
            message: `Checking / downloading ${spec.id.split('/')[1]}...`,
        });
        return;
    }
    if (/loading mimi/i.test(line)) {
        notifyLocal({
            state: 'loading',
            stage: 'mimi',
            percent: 78,
            message: 'Loading Mimi neural audio codec onto GPU...',
        });
        return;
    }
    if (/loading moshi/i.test(line)) {
        notifyLocal({
            state: 'loading',
            stage: 'moshi',
            percent: 88,
            message: `Loading ${spec.id.split('/')[1]} weights onto GPU...`,
        });
        return;
    }
    if (/warming up the model/i.test(line)) {
        notifyLocal({
            state: 'loading',
            stage: 'warmup',
            percent: 96,
            message: 'Warming up CUDA kernels (almost ready)...',
        });
        return;
    }
    if (/access the web ui|running on http|listening on|uvicorn running/i.test(line)) {
        stopWatchers();
        notifyLocal({
            state: 'running',
            stage: 'running',
            percent: 100,
            message: `Running on ${cachedGpu?.name || 'GPU'} (127.0.0.1:${port})`,
        });
        return;
    }
    // Parse tqdm download progress bars: e.g. `42%|#### | 3.21G/7.80G [00:35<00:48, 95.1MB/s]`
    const tqdm = line.match(/(\d{1,3})%\|[^|]*\|\s*([^\s[\]]+)\s*\[[^\]]*,\s*([^\]]+)\]/);
    if (tqdm && localState.stage === 'downloading') {
        const pct = Math.min(99, Number(tqdm[1]) || 0);
        notifyLocal({
            state: 'downloading',
            stage: 'downloading',
            percent: pct,
            message: `Downloading ${spec.id.split('/')[1]} (${pct}%, ${tqdm[2]}, ${tqdm[3].trim()})`,
        });
        return;
    }
    if (/torch not compiled with cuda|out of memory|cuda out of memory|filenotfounderror|modulenotfounderror/i.test(lower)) {
        notifyLocal({ message: line.slice(0, 180) });
    }
}

/**
 * Start the local full-duplex voice server (`python -m moshi.server`).
 * Non-blocking once spawned: streams live progress over `onLocalChange` as it
 * installs CUDA PyTorch (if needed), downloads weights, loads onto GPU, and warms up.
 */
async function startLocal({ port = 8998, model = DEFAULT_MODEL, hfToken = '', cpuOffload = false } = {}) {
    const spec = modelInfo(model);
    if (localProc && localState.state === 'running' && startingModel === spec.id) {
        return localStatus(spec.id);
    }
    // If switching models while running, restart cleanly.
    if (localProc) stopLocal();

    const gpu = await detectGpu();
    const torchInfo = await probeVenvCuda();
    const needsInstall = !localInstalled(spec.id) || (gpu.hasNvidia && !torchInfo.cuda);
    if (needsInstall) {
        await installLocal({ model: spec.id });
    }

    const root = dataRoot();
    // Write a tiny launcher wrapper that works around Kyutai moshi 0.2.13 casting
    // quantized `weight_scb` scales to half/bfloat16 when loading q8 safetensors on CUDA.
    const launcherPath = path.join(root, 'launch_server.py');
    const launcherSource = [
        'import runpy, sys, torch',
        'try:',
        '    import moshi.models.loaders as _loaders',
        '    import moshi.utils.quantize as _q',
        '    _orig_get_lm = _loaders.get_moshi_lm',
        '    def _patched_get_lm(*args, **kwargs):',
        '        m = _orig_get_lm(*args, **kwargs)',
        '        for mod in m.modules():',
        '            if isinstance(mod, _q.QLinear) and getattr(mod, "weight_scb", None) is not None:',
        '                if mod.weight_scb.dtype != torch.float32:',
        '                    mod.weight_scb.data = mod.weight_scb.data.float()',
        '        return m',
        '    _loaders.get_moshi_lm = _patched_get_lm',
        '    _orig_fwd = _q.QLinear.forward',
        '    def _patched_fwd(self, x):',
        '        if self.weight_scb.dtype != torch.float32:',
        '            self.weight_scb.data = self.weight_scb.data.float()',
        '        y = _orig_fwd(self, x)',
        '        return y.to(x.dtype) if y.dtype != x.dtype else y',
        '    _q.QLinear.forward = _patched_fwd',
        'except Exception:',
        '    pass',
        'sys.argv[0] = "moshi.server"',
        'runpy.run_module("moshi.server", run_name="__main__")',
        '',
    ].join('\n');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(launcherPath, launcherSource, 'utf8');

    const args = [launcherPath, '--host', '127.0.0.1', '--port', String(port), '--static', 'none'];
    if (spec.package !== 'personaplex') {
        args.push('--hf-repo', spec.id);
    }
    if (spec.quant && gpu.hasNvidia) {
        // bitsandbytes 8-bit QLinear operates in float16; --half keeps KV cache dtype aligned.
        args.push('--half');
    }
    if (!gpu.hasNvidia) {
        args.push('--device', 'cpu');
    }
    if (cpuOffload && spec.package === 'personaplex') {
        args.push('--cpu-offload');
    }

    const env = {
        ...process.env,
        PYTHONUNBUFFERED: '1',
        HF_HUB_ENABLE_HF_TRANSFER: '0',
        HF_HUB_DOWNLOAD_TIMEOUT: '30',
        // Keep CUDA allocator tight on 16 GB GPUs.
        PYTORCH_CUDA_ALLOC_CONF: 'expandable_segments:True',
        // Windows PyTorch lacks Triton for torch.compile; CUDA Graphs still run at full speed.
        ...(process.platform === 'win32' ? { NO_TORCH_COMPILE: '1' } : {}),
    };
    if (hfToken) env.HF_TOKEN = hfToken;

    startingModel = spec.id;
    const cachedMb = measureHfModelMb(spec.id);
    const totalMb = Math.round((spec.approxGb || 8.1) * 1024);
    const alreadyCached = cachedMb >= totalMb * 0.9;

    notifyLocal({
        state: alreadyCached ? 'loading' : 'downloading',
        stage: alreadyCached ? 'mimi' : 'downloading',
        percent: alreadyCached ? 70 : Math.min(99, Math.round((cachedMb / totalMb) * 100)),
        downloadedMb: Math.round(cachedMb),
        totalMb,
        speedMbps: 0,
        port,
        model: spec.id,
        gpu,
        cuda: gpu.hasNvidia,
        logs: [],
        message: alreadyCached
            ? `Loading ${spec.id.split('/')[1]} onto ${gpu.name || 'GPU'}...`
            : `Starting download of ${spec.id.split('/')[1]} (~${spec.approxGb} GB)...`,
    });

    const child = spawn(venvPython(), args, { cwd: root, env, windowsHide: true });
    localProc = child;
    notifyLocal({ pid: child.pid || 0 });

    const onChunk = (chunk) => {
        for (const line of String(chunk || '').split(/[\r\n]+/)) {
            if (!line.trim()) continue;
            handleServerLine(line, spec, port);
        }
    };
    child.stdout?.on('data', onChunk);
    child.stderr?.on('data', onChunk);
    child.on('error', (error) => {
        if (localProc === child) localProc = null;
        stopWatchers();
        notifyLocal({ state: 'error', stage: 'error', pid: 0, message: error.message });
    });
    child.on('exit', (code) => {
        if (localProc === child) localProc = null;
        stopWatchers();
        if (localState.state !== 'stopped') {
            const tail = localState.logs.slice(-3).join(' | ');
            notifyLocal({
                state: code === 0 ? 'stopped' : 'error',
                stage: code === 0 ? '' : 'error',
                pid: 0,
                message: code === 0
                    ? 'Voice server stopped.'
                    : `Voice server exited (code ${code})${tail ? `: ${tail.slice(0, 160)}` : ''}`,
            });
        }
    });

    startDownloadWatcher(spec.id);

    // Poll local TCP port cleanly until server accepts WebSocket connections.
    readyPoller = setInterval(async () => {
        if (localProc !== child || localState.state === 'running') {
            clearInterval(readyPoller);
            readyPoller = null;
            return;
        }
        const checked = await probe(`ws://127.0.0.1:${port}/api/chat`, { timeout: 500 });
        if (checked.reachable && localProc === child) {
            stopWatchers();
            notifyLocal({
                state: 'running',
                stage: 'running',
                percent: 100,
                message: `Running on ${cachedGpu?.name || 'GPU'} (127.0.0.1:${port})`,
            });
        }
    }, 1200);
    readyPoller.unref?.();

    return localStatus(spec.id);
}

function killTree(child) {
    if (!child) return;
    if (process.platform === 'win32' && child.pid) {
        try {
            spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).unref?.();
        } catch { /* ignore */ }
    }
    try { child.kill(); } catch { /* already gone */ }
}

function stopLocal() {
    installCancelled = true;
    stopWatchers();
    if (installProc) {
        const proc = installProc;
        installProc = null;
        killTree(proc);
    }
    if (!localProc) {
        notifyLocal({ state: 'stopped', stage: '', percent: null, pid: 0, message: '' });
        return localStatus();
    }
    const child = localProc;
    localProc = null;
    notifyLocal({ state: 'stopped', stage: '', percent: null, pid: 0, message: 'Stopped (VRAM freed).' });
    killTree(child);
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
    detectGpu,
    localInstalled,
    localStatus,
    onLocalChange,
    installLocal,
    startLocal,
    stopLocal,
};
