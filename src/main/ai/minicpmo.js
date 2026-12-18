/**
 * Local GPU server manager for openbmb/MiniCPM-o-4_5 (Full-Duplex Vision + Audio + Voice).
 *
 * Manages an isolated Python 3.11 venv under `userData/minicpmo/venv` and runs
 * `src/main/ai/minicpmo-server.py` on `ws://127.0.0.1:8999/v1/realtime` in 4-bit NF4
 * CUDA quantization (~9.5 GB VRAM, fits cleanly on 12-16 GB GPUs like RTX 4090 Laptop).
 */

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync, execFile } = require('child_process');
const personaplex = require('./personaplex');

let electron = {};
try {
    electron = require('electron');
} catch {
    // Plain Node test run.
}

const DEFAULT_MODEL = 'openbmb/MiniCPM-o-4_5';
const DEFAULT_PORT = 8999;
const DEFAULT_URL = `ws://127.0.0.1:${DEFAULT_PORT}/v1/realtime`;
const PYTORCH_CUDA_INDEX = 'https://download.pytorch.org/whl/cu124';
const APPROX_GB = 19.2;

let proc = null;
let startInFlight = null;
let installProc = null;
let installCancelled = false;
let installPromise = null;
let downloadWatcher = null;
let readyPoller = null;
let logPushTimer = null;
const listeners = new Set();

let state = {
    state: 'stopped', // stopped | installing | downloading | loading | running | error
    stage: '',
    percent: null,
    downloadedMb: 0,
    totalMb: Math.round(APPROX_GB * 1024),
    speedMbps: 0,
    pid: 0,
    port: DEFAULT_PORT,
    model: DEFAULT_MODEL,
    cuda: null,
    gpu: null,
    message: '',
    logs: [],
};

function dataRoot() {
    if (process.env.ACESTES_MINICPMO_DIR) return process.env.ACESTES_MINICPMO_DIR;
    try {
        const userData = electron.app.getPath('userData');
        const own = path.join(userData, 'minicpmo');
        const ownVenv = path.join(own, 'venv');
        if (fs.existsSync(ownVenv)) return own;
        // When running a dev profile (--user-data-dir=.../acestes-agent-dev), reuse the
        // existing CUDA PyTorch + MiniCPM-o venv from the primary acestes-agent folder.
        const shared = path.join(path.dirname(userData), 'acestes-agent', 'minicpmo');
        if (shared !== own && fs.existsSync(path.join(shared, 'venv'))) return shared;
        return own;
    } catch {
        return path.join(process.cwd(), '.minicpmo');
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

function cppRoot() {
    if (process.env.ACESTES_MINICPMO_CPP_DIR) return process.env.ACESTES_MINICPMO_CPP_DIR;
    try {
        const userData = electron.app.getPath('userData');
        const own = path.join(userData, 'minicpmo-cpp');
        if (fs.existsSync(path.join(own, 'bin'))) return own;
        const shared = path.join(path.dirname(userData), 'acestes-agent', 'minicpmo-cpp');
        if (shared !== own && fs.existsSync(path.join(shared, 'bin'))) return shared;
        return own;
    } catch {
        return path.join(process.cwd(), '.minicpmo-cpp');
    }
}

function cppInstalled() {
    const root = cppRoot();
    const exe = path.join(root, 'bin', process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
    const models = path.join(root, 'models');
    if (!fs.existsSync(exe) || !fs.existsSync(models)) return false;
    if (!fs.existsSync(path.join(models, 'audio', 'MiniCPM-o-4_5-audio-F16.gguf'))) return false;
    if (!fs.existsSync(path.join(models, 'vision', 'MiniCPM-o-4_5-vision-F16.gguf'))) return false;
    try {
        return fs.readdirSync(models).some((f) => f.endsWith('.gguf') && !/audio|vision|tts/i.test(f));
    } catch {
        return false;
    }
}

function localInstalled() {
    if (cppInstalled() && fs.existsSync(venvPython())) return true;
    if (!fs.existsSync(venvPython())) return false;
    const info = readMarker();
    if (info.minicpmo) return true;
    // Also detect an already-prepared venv containing minicpmo-utils + stepaudio2.
    const site = path.join(dataRoot(), 'venv', process.platform === 'win32' ? 'Lib' : 'lib', 'site-packages', 'stepaudio2');
    return fs.existsSync(site);
}

function stopWatchers() {
    if (logPushTimer) { clearTimeout(logPushTimer); logPushTimer = null; }
    if (downloadWatcher) { clearInterval(downloadWatcher); downloadWatcher = null; }
    if (readyPoller) { clearInterval(readyPoller); readyPoller = null; }
}

function localStatus() {
    const info = readMarker();
    return {
        installed: localInstalled(),
        cuda: state.cuda !== null ? state.cuda : (typeof info.cuda === 'boolean' ? info.cuda : null),
        gpu: state.gpu,
        state: state.state,
        stage: state.stage,
        percent: state.percent,
        downloadedMb: state.downloadedMb,
        totalMb: state.totalMb,
        speedMbps: state.speedMbps,
        pid: state.pid,
        port: state.port,
        model: state.model,
        message: state.message,
        logs: state.logs.slice(-24),
        folder: dataRoot(),
    };
}

function notify(patch = {}) {
    if (logPushTimer) { clearTimeout(logPushTimer); logPushTimer = null; }
    state = { ...state, ...patch };
    const snap = localStatus();
    for (const fn of listeners) {
        try { fn(snap); } catch { /* ignore */ }
    }
}

function appendLog(line) {
    const clean = String(line || '').replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').trim();
    if (!clean) return;
    try {
        fs.appendFileSync(path.join(dataRoot(), 'server.log'), `${new Date().toISOString()} ${clean}\n`, 'utf8');
    } catch { /* ignore */ }
    const logs = state.logs;
    if (logs.length > 0 && /\d+%\|/.test(clean) && /\d+%\|/.test(logs[logs.length - 1])) {
        logs[logs.length - 1] = clean;
    } else {
        state.logs = [...logs.slice(-50), clean];
    }
    if (!logPushTimer && listeners.size > 0) {
        logPushTimer = setTimeout(() => {
            logPushTimer = null;
            notify();
        }, 450);
        logPushTimer.unref?.();
    }
}

function onLocalChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function measureHfModelMb(modelId = DEFAULT_MODEL) {
    try {
        const home = process.env.USERPROFILE || process.env.HOME || os.homedir();
        const repoFolder = `models--${String(modelId).replace(/\//g, '--')}`;
        const blobsDir = path.join(home, '.cache', 'huggingface', 'hub', repoFolder, 'blobs');
        if (!fs.existsSync(blobsDir)) return 0;
        let total = 0;
        for (const entry of fs.readdirSync(blobsDir)) {
            const full = path.join(blobsDir, entry);
            try {
                const fd = fs.openSync(full, 'r');
                try { total += fs.fstatSync(fd).size; } finally { fs.closeSync(fd); }
            } catch {
                try { total += fs.statSync(full).size; } catch { /* ignore */ }
            }
        }
        return total / (1024 * 1024);
    } catch {
        return 0;
    }
}

function runCapture(cmd, args) {
    return new Promise((resolve) => {
        execFile(cmd, args, { timeout: 15000, windowsHide: true }, (err, stdout, stderr) => {
            resolve({ ok: !err, stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
        });
    });
}

function runStep(cmd, args, { cwd, env } = {}) {
    return new Promise((resolve, reject) => {
        if (installCancelled) return reject(new Error('Installation stopped.'));
        const child = spawn(cmd, args, {
            cwd,
            env: { ...process.env, PYTHONUNBUFFERED: '1', ...(env || {}) },
            windowsHide: true,
        });
        installProc = child;
        const feed = (chunk) => {
            for (const line of String(chunk || '').split(/[\r\n]+/)) {
                if (line.trim()) appendLog(line);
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

async function probeVenvCuda() {
    if (!fs.existsSync(venvPython())) return { ok: false, cuda: false, version: '' };
    const res = await runCapture(venvPython(), ['-c', 'import torch; print(torch.__version__, torch.cuda.is_available())']);
    if (!res.ok) return { ok: false, cuda: false, version: '' };
    const [version, avail] = res.stdout.split(/\s+/);
    return { ok: true, cuda: avail === 'True', version: version || '' };
}

function probePort(port, timeout = 600) {
    return new Promise((resolve) => {
        const sock = net.createConnection({ host: '127.0.0.1', port });
        let done = false;
        const finish = (ok) => {
            if (done) return;
            done = true;
            try { sock.destroy(); } catch { /* ignore */ }
            resolve(ok);
        };
        sock.setTimeout(timeout);
        sock.once('connect', () => finish(true));
        sock.once('timeout', () => finish(false));
        sock.once('error', () => finish(false));
    });
}

async function installLocal() {
    if (installPromise) return installPromise;
    installCancelled = false;
    installPromise = (async () => {
        const root = dataRoot();
        const venvDir = path.join(root, 'venv');
        fs.mkdirSync(root, { recursive: true });

        const gpu = await personaplex.detectGpu();
        notify({
            state: 'installing',
            stage: 'setup',
            percent: 5,
            gpu,
            message: gpu.hasNvidia
                ? `Detected ${gpu.name} (${Math.round(gpu.vramMb / 1024)} GB VRAM). Preparing MiniCPM-o 4.5 environment...`
                : 'Preparing MiniCPM-o 4.5 Python environment...',
        });

        const useUv = (await runCapture('uv', ['--version'])).ok;
        if (!fs.existsSync(venvPython())) {
            notify({ state: 'installing', percent: 12, message: 'Creating isolated Python 3.11 environment...' });
            if (useUv) await runStep('uv', ['venv', venvDir, '--python', '3.11']);
            else await runStep('python', ['-m', 'venv', venvDir]);
        }

        const pipInstall = (packages, extraArgs = []) => {
            if (useUv) return runStep('uv', ['pip', 'install', '--python', venvPython(), ...extraArgs, ...packages]);
            return runStep(venvPython(), ['-m', 'pip', 'install', ...extraArgs, ...packages]);
        };

        const torchNow = await probeVenvCuda();
        if (!torchNow.ok || (gpu.hasNvidia && !torchNow.cuda)) {
            notify({
                state: 'installing',
                stage: 'cuda',
                percent: 28,
                message: gpu.hasNvidia
                    ? `Installing CUDA PyTorch 2.4.1 for ${gpu.name}...`
                    : 'Installing PyTorch...',
            });
            if (gpu.hasNvidia) {
                await pipInstall(['torch==2.4.1', 'torchaudio==2.4.1'], ['--index-url', PYTORCH_CUDA_INDEX]);
            } else {
                await pipInstall(['torch==2.4.1', 'torchaudio==2.4.1']);
            }
        }

        const afterTorch = await probeVenvCuda();
        const constraintFile = path.join(root, 'torch-constraint.txt');
        const cArgs = [];
        if (afterTorch.ok && afterTorch.version) {
            const taVer = afterTorch.version.includes('+cu124') ? '2.4.1+cu124' : '2.4.1';
            fs.writeFileSync(constraintFile, `torch==${afterTorch.version}\ntorchaudio==${taVer}\n`, 'utf8');
            cArgs.push('-c', constraintFile);
        }

        notify({ state: 'installing', stage: 'packages', percent: 65, message: 'Installing MiniCPM-o 4.5 runtime, CosyVoice2 TTS, and 4-bit CUDA quantizer...' });
        const extra = [...cArgs, ...(gpu.hasNvidia ? ['--extra-index-url', PYTORCH_CUDA_INDEX] : [])];
        await pipInstall([
            'minicpmo-utils[all]==1.0.5',
            'transformers==4.51.0',
            'bitsandbytes>=0.45.0',
            'accelerate',
            'websockets',
            'hf-xet',
            'setuptools<81',
            'numpy==1.26.4',
            'scipy<1.15',
            'numba<0.61',
            'scikit-learn<1.6',
            'onnx==1.17.0',
            'ml-dtypes==0.5.0',
        ], extra);

        const finalCheck = await probeVenvCuda();
        const marker = {
            minicpmo: true,
            cuda: finalCheck.cuda,
            torch: finalCheck.version,
            installedAt: Date.now(),
        };
        fs.writeFileSync(markerPath(), JSON.stringify(marker), 'utf8');

        notify({
            state: 'stopped',
            stage: 'installed',
            percent: 100,
            cuda: finalCheck.cuda,
            gpu,
            message: `MiniCPM-o 4.5 ready on ${gpu.name || 'GPU'} (PyTorch ${finalCheck.version}).`,
        });
        return localStatus();
    })().catch((error) => {
        if (installCancelled) {
            notify({ state: 'stopped', stage: '', percent: null, pid: 0, message: 'Stopped.' });
            return localStatus();
        }
        notify({ state: 'error', stage: 'error', percent: null, message: error.message });
        throw error;
    }).finally(() => {
        installPromise = null;
    });
    return installPromise;
}

function handleLine(line, port, gpuName) {
    appendLog(line);
    if (/\[Stage\] loading/i.test(line)) {
        const cached = measureHfModelMb(state.model);
        const total = Math.round(APPROX_GB * 1024);
        if (cached < total * 0.9) {
            notify({
                state: 'downloading',
                stage: 'downloading',
                percent: Math.min(99, Math.round((cached / total) * 100)),
                message: `Downloading ${state.model} (~${APPROX_GB} GB)...`,
            });
        } else {
            notify({ state: 'loading', stage: 'loading', percent: 75, message: `Loading ${state.model} (4-bit NF4) onto ${gpuName}...` });
        }
        return;
    }
    if (/\[Stage\] model_loaded/i.test(line)) {
        notify({ state: 'loading', stage: 'tts', percent: 88, message: 'Model loaded on GPU. Initializing CosyVoice2 full-duplex TTS...' });
        return;
    }
    if (/\[Stage\] init_tts/i.test(line)) {
        notify({ state: 'loading', stage: 'tts', percent: 92, message: 'Initializing CosyVoice2 streaming voice synthesizer...' });
        return;
    }
    if (/\[Stage\] ready/i.test(line)) {
        stopWatchers();
        notify({
            state: 'running',
            stage: 'running',
            percent: 100,
            message: `MiniCPM-o 4.5 live on ${gpuName} (127.0.0.1:${port})`,
        });
    }
}

async function startLocal(opts = {}) {
    if (startInFlight) return startInFlight;
    startInFlight = startLocalImpl(opts).finally(() => { startInFlight = null; });
    return startInFlight;
}

async function startLocalImpl({ port = DEFAULT_PORT, model = DEFAULT_MODEL, fps = 4, quant = '4bit' } = {}) {
    if (proc && ['running', 'loading', 'downloading', 'installing'].includes(state.state) && state.model === model) {
        return localStatus();
    }
    if (proc) stopLocal();

    const gpu = await personaplex.detectGpu();
    const gpuName = gpu.name || 'GPU';

    // Reuse an already-listening local MiniCPM-o server on this port instead of spawning a duplicate GPU copy.
    if (await probePort(port, 400)) {
        notify({
            state: 'running',
            stage: 'running',
            percent: 100,
            port,
            model,
            gpu,
            cuda: gpu.hasNvidia,
            message: `MiniCPM-o 4.5 live on ${gpuName} (127.0.0.1:${port})`,
        });
        return localStatus();
    }

    const useCpp = cppInstalled();
    const torchInfo = useCpp ? { ok: true, cuda: true } : await probeVenvCuda();
    if (!localInstalled() || (!useCpp && gpu.hasNvidia && !torchInfo.cuda)) {
        await installLocal();
    }

    const serverScript = path.join(__dirname, useCpp ? 'minicpmo-cpp-server.py' : 'minicpmo-server.py');
    const cachedMb = useCpp ? Math.round(APPROX_GB * 1024) : measureHfModelMb(model);
    const totalMb = Math.round(APPROX_GB * 1024);
    const alreadyCached = useCpp || cachedMb >= totalMb * 0.9;

    notify({
        state: alreadyCached ? 'loading' : 'downloading',
        stage: alreadyCached ? 'loading' : 'downloading',
        percent: alreadyCached ? 70 : Math.min(99, Math.round((cachedMb / totalMb) * 100)),
        downloadedMb: Math.round(cachedMb),
        totalMb,
        speedMbps: 0,
        port,
        model,
        gpu,
        cuda: gpu.hasNvidia,
        logs: [],
        message: useCpp
            ? `Loading MiniCPM-o 4.5 (llama.cpp-omni CUDA) onto ${gpuName}...`
            : (alreadyCached
                ? `Loading ${model} (4-bit NF4) onto ${gpuName}...`
                : `Downloading ${model} (~${APPROX_GB} GB, runs in ~9.5 GB VRAM 4-bit)...`),
    });

    const cRoot = cppRoot();
    const args = useCpp
        ? [
            serverScript,
            '--host', '127.0.0.1',
            '--port', String(port),
            '--bin-dir', path.join(cRoot, 'bin'),
            '--model-dir', path.join(cRoot, 'models'),
            '--ref-audio', path.join(cRoot, 'ref_en_dlc_1.wav'),
        ]
        : [
            serverScript,
            '--host', '127.0.0.1',
            '--port', String(port),
            '--model', model,
            '--quant', gpu.hasNvidia ? quant : 'bf16',
            '--device', gpu.hasNvidia ? 'cuda' : 'cpu',
            '--fps', String(Math.max(1, Math.min(5, Number(fps) || 4))),
        ];
    const child = spawn(venvPython(), args, {
        cwd: dataRoot(),
        env: {
            ...process.env,
            PYTHONUNBUFFERED: '1',
            CUDA_DEVICE_ORDER: 'PCI_BUS_ID',
            HF_HUB_ENABLE_HF_TRANSFER: '0',
            HF_HUB_DOWNLOAD_TIMEOUT: '30',
        },
        windowsHide: true,
    });
    proc = child;
    notify({ pid: child.pid || 0 });

    const onChunk = (chunk) => {
        for (const line of String(chunk || '').split(/[\r\n]+/)) {
            if (line.trim()) handleLine(line, port, gpuName);
        }
    };
    child.stdout?.on('data', onChunk);
    child.stderr?.on('data', onChunk);
    child.on('error', (error) => {
        if (proc === child) proc = null;
        stopWatchers();
        notify({ state: 'error', stage: 'error', pid: 0, message: error.message });
    });
    child.on('exit', (code) => {
        if (proc === child) proc = null;
        stopWatchers();
        if (state.state !== 'stopped') {
            const tail = state.logs.slice(-3).join(' | ');
            notify({
                state: code === 0 ? 'stopped' : 'error',
                stage: code === 0 ? '' : 'error',
                pid: 0,
                message: code === 0
                    ? 'MiniCPM-o server stopped.'
                    : `MiniCPM-o exited (code ${code})${tail ? `: ${tail.slice(0, 180)}` : ''}`,
            });
        }
    });

    let lastMb = cachedMb;
    let lastAt = Date.now();
    downloadWatcher = setInterval(() => {
        if (proc !== child || state.state === 'running' || state.state === 'stopped' || state.state === 'error') {
            clearInterval(downloadWatcher);
            downloadWatcher = null;
            return;
        }
        const nowMb = measureHfModelMb(model);
        const now = Date.now();
        const dtSec = Math.max(0.2, (now - lastAt) / 1000);
        const deltaMb = Math.max(0, nowMb - lastMb);
        const growing = deltaMb > 0.25;
        if (state.stage !== 'downloading' && !growing) return;
        const speed = growing ? Math.round((deltaMb / dtSec) * 10) / 10 : state.speedMbps;
        lastMb = nowMb;
        lastAt = now;
        const pct = Math.min(99, Math.round((nowMb / totalMb) * 100));
        const gbNow = (nowMb / 1024).toFixed(2);
        const gbTot = (totalMb / 1024).toFixed(1);
        notify({
            state: 'downloading',
            stage: 'downloading',
            percent: pct,
            downloadedMb: Math.round(nowMb),
            totalMb,
            speedMbps: speed,
            message: nowMb > 5
                ? `Downloading MiniCPM-o 4.5 (${gbNow} / ${gbTot} GB${speed > 0.2 ? `, ${speed} MB/s` : ''})`
                : 'Connecting to Hugging Face for openbmb/MiniCPM-o-4_5...',
        });
    }, 1000);
    downloadWatcher.unref?.();

    readyPoller = setInterval(async () => {
        if (proc !== child || state.state === 'running') {
            clearInterval(readyPoller);
            readyPoller = null;
            return;
        }
        if (await probePort(port, 500) && proc === child) {
            stopWatchers();
            notify({
                state: 'running',
                stage: 'running',
                percent: 100,
                message: `MiniCPM-o 4.5 live on ${gpuName} (127.0.0.1:${port})`,
            });
        }
    }, 1200);
    readyPoller.unref?.();

    return localStatus();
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

function killByPid(pid) {
    const num = Number(pid);
    if (!Number.isFinite(num) || num <= 0) return;
    if (process.platform === 'win32') {
        try {
            spawnSync('taskkill', ['/PID', String(num), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 4000 });
        } catch { /* ignore */ }
    } else {
        try { process.kill(num, 'SIGKILL'); } catch { /* ignore */ }
    }
}

function killExternalServer() {
    for (const pidFile of [path.join(dataRoot(), 'server.pid'), path.join(cppRoot(), 'server.pid')]) {
        try {
            if (fs.existsSync(pidFile)) {
                const raw = fs.readFileSync(pidFile, 'utf8').trim();
                fs.unlinkSync(pidFile);
                if (raw) killByPid(raw);
            }
        } catch { /* ignore */ }
    }
    // Also terminate any stray/attached minicpmo server or llama-server process holding GPU VRAM on Windows.
    if (process.platform === 'win32') {
        try {
            spawnSync(
                'powershell',
                [
                    '-NoProfile', '-Command',
                    'Get-CimInstance Win32_Process -Filter "Name=\'python.exe\' OR Name=\'llama-server.exe\'" '
                    + '| Where-Object { $_.Name -eq \'llama-server.exe\' -or $_.CommandLine -like \'*minicpmo*server.py*\' } '
                    + '| ForEach-Object { taskkill /PID $_.ProcessId /T /F 2>$null | Out-Null }',
                ],
                { windowsHide: true, stdio: 'ignore', timeout: 6000 },
            );
        } catch { /* ignore */ }
    }
}

function stopLocal() {
    installCancelled = true;
    stopWatchers();
    if (installProc) {
        const p = installProc;
        installProc = null;
        killTree(p);
    }
    const child = proc;
    proc = null;
    if (child) killTree(child);
    killExternalServer();
    notify({ state: 'stopped', stage: '', percent: null, pid: 0, message: 'Stopped (VRAM freed).' });
    return localStatus();
}

module.exports = {
    DEFAULT_MODEL,
    DEFAULT_PORT,
    DEFAULT_URL,
    localInstalled,
    localStatus,
    onLocalChange,
    installLocal,
    startLocal,
    stopLocal,
};
