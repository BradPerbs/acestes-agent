const { app, BrowserWindow, powerMonitor, powerSaveBlocker } = require('electron');
const os = require('os');

/**
 * What the app costs the machine, and the switch that keeps the machine up.
 *
 * Memory is Electron's own reading of its processes: the main process, one per
 * window, the GPU process and the helpers. The agent runtimes are programs of
 * their own that this app starts, not Electron processes, so they are not in
 * it; Task Manager lists them under their own names.
 *
 * Keeping awake is held here rather than in the renderer so that a reload, or
 * the window going to the tray, does not quietly let the machine sleep. It is
 * never written anywhere: it lasts until it is switched off or the app quits,
 * because a machine that will not sleep a week after someone forgot is worse
 * than having to switch it on again.
 */

/** Electron's process types, folded into the four worth telling apart. */
const KIND = { Browser: 'main', Tab: 'windows', GPU: 'gpu' };

/** Map each live renderer OS PID to a human-readable window role. */
function windowRolesByPid() {
    const roles = new Map();
    let windows = [];
    try {
        windows = BrowserWindow.getAllWindows();
    } catch {
        return roles;
    }
    let buddy = null;
    try {
        buddy = require('./ai/buddy');
    } catch {
        buddy = null;
    }
    for (const win of windows) {
        if (!win || win.isDestroyed()) continue;
        let pid = 0;
        try {
            pid = win.webContents?.getOSProcessId?.() || 0;
        } catch {
            pid = 0;
        }
        if (!pid) continue;
        let role = 'main-window';
        let label = '';
        try {
            const url = String(win.webContents?.getURL?.() || '');
            if (buddy?.isBuddyWindow?.(win) || url.includes('#buddy=')) {
                role = 'buddy';
            } else if (url.includes('#screenshot')) {
                role = 'screenshot';
            } else if (url.includes('#assistant')) {
                role = 'chat-window';
                const title = String(win.getTitle?.() || '').trim();
                if (title && title !== 'Acestes Agent') label = title;
            }
        } catch {
            // Fall back to main-window.
        }
        const existing = roles.get(pid);
        if (!existing) {
            roles.set(pid, { role, label, count: 1 });
        } else {
            existing.count += 1;
            if (role === 'main-window') existing.role = 'main-window';
        }
    }
    return roles;
}

/** Classify one Electron utility/helper process into a clear role + label. */
function describeUtility(metric) {
    const raw = String(metric.serviceName || metric.name || '').trim();
    if (/acestes memory/i.test(raw)) return { role: 'embeddings', label: '' };
    if (/acestes speech/i.test(raw)) {
        const engine = raw.match(/\(([^)]+)\)/)?.[1] || '';
        return { role: 'speech', label: engine };
    }
    if (/network/i.test(raw)) return { role: 'network', label: '' };
    if (/audio/i.test(raw)) return { role: 'audio', label: '' };
    if (/storage/i.test(raw)) return { role: 'storage', label: '' };
    if (/video/i.test(raw)) return { role: 'video', label: '' };
    return { role: 'helper', label: raw.replace(/\.mojom\..*$/, '') };
}

/** `{ total, parts, items, cpu, archive, processes, system }`, bytes & CPU%. */
function memory() {
    const parts = { main: 0, windows: 0, gpu: 0, other: 0 };
    const items = [];
    const windowRoles = windowRolesByPid();
    const mainHeap = process.memoryUsage?.().heapUsed || 0;
    let processes = 0;
    let totalCpu = 0;

    for (const metric of app.getAppMetrics()) {
        // Prefer non-shared privateBytes where available (Windows) so the
        // shared ~70 MB Electron binary is not counted once per process;
        // fall back to workingSetSize on platforms that do not populate it.
        const kb = metric.memory?.privateBytes || metric.memory?.workingSetSize || 0;
        const bytes = kb * 1024;
        const cpu = Number(metric.cpu?.percentCPUUsage) || 0;
        const kind = KIND[metric.type] || 'other';
        parts[kind] += bytes;
        totalCpu += cpu;
        processes += 1;

        let role = kind;
        let label = '';
        let detailBytes = 0;
        if (metric.type === 'Browser') {
            role = 'main';
            detailBytes = mainHeap;
        } else if (metric.type === 'GPU') {
            role = 'gpu';
        } else if (metric.type === 'Tab') {
            const win = windowRoles.get(metric.pid);
            role = win?.role || 'window';
            label = win?.label || '';
        } else {
            const util = describeUtility(metric);
            role = util.role;
            label = util.label;
        }

        items.push({
            pid: metric.pid,
            kind,
            role,
            label,
            bytes,
            detailBytes,
            cpu: Math.round(cpu * 10) / 10,
        });
    }

    items.sort((a, b) => b.bytes - a.bytes);

    let archive = null;
    try {
        archive = require('./ai/archive').stats();
    } catch {
        archive = null;
    }

    return {
        total: parts.main + parts.windows + parts.gpu + parts.other,
        parts,
        items,
        cpu: Math.round(totalCpu * 10) / 10,
        archive,
        processes,
        system: { total: os.totalmem(), free: os.freemem() },
    };
}

let blocker = null;
let since = 0;
let nudger = null;

/**
 * The nudge, in seconds: looked for every `every`, given once nobody has
 * touched the mouse or keyboard for `idle`. Windows' shortest timer for the
 * screen, sleep or the lock is a minute, so the desk never looks empty for
 * longer than `idle + every`, well inside it.
 */
const NUDGE = { every: 15, idle: 30 };

/** `{ awake, since }`: whether the machine is being kept up, and from when. */
function awakeStatus() {
    const awake = blocker !== null && powerSaveBlocker.isStarted(blocker);
    return { awake, since: awake ? since : 0 };
}

/**
 * Nudge the cursor if the desk has been quiet. Not while someone is using it,
 * not on a locked screen (Windows drops the input there), and not while an
 * agent is using the computer: computer.js and the helper both refuse then.
 */
function nudgeIfIdle() {
    if (process.platform !== 'win32') return;
    try {
        if (powerMonitor.getSystemIdleTime() < NUDGE.idle) return;
        if (powerMonitor.getSystemIdleState(NUDGE.idle) === 'locked') return;
    } catch {
        return;
    }
    require('./ai/computer').nudge()
        .then((answer) => {
            if (answer && answer.ok === false) console.error('Keep awake: could not nudge the cursor:', answer.error);
        })
        .catch(() => {});
}

/**
 * Keep the machine from sleeping, or let it again.
 *
 * Two holds, because one is not enough on Windows. `prevent-display-sleep` is
 * a request Windows honours: `prevent-app-suspension` there only keeps this
 * process from being suspended, and a laptop with Modern Standby goes to
 * standby as soon as the screen turns off, whatever else is asked. And on
 * Windows the cursor is nudged a pixel and back while the desk is idle, which
 * also holds off the screen saver, the lock and an "away" status, none of
 * which a power request touches.
 */
function setAwake(on) {
    const { awake } = awakeStatus();
    if (on && !awake) {
        blocker = powerSaveBlocker.start('prevent-display-sleep');
        since = Date.now();
        if (process.platform === 'win32' && !nudger) {
            nudger = setInterval(nudgeIfIdle, NUDGE.every * 1000);
            nudger.unref?.();
        }
    } else if (!on && blocker !== null) {
        if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker);
        blocker = null;
        since = 0;
        if (nudger) {
            clearInterval(nudger);
            nudger = null;
        }
    }
    return awakeStatus();
}

module.exports = { memory, awakeStatus, setAwake };
