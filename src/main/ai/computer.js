/**
 * Computer use: the agent's hands on this desktop, where whoever is
 * supervising can see them.
 *
 * desktop-helper.exe (tools/DesktopHelper.cs) does the seeing, moving and
 * clicking on Windows, and desktop-helper (tools/mac/) on macOS, speaking the
 * same protocol. This is the policy in front of either, since a helper that
 * does what it is told is only as careful as whatever is telling it:
 *
 *   switched on   per agent, and off until someone switches it on
 *   in person     conversations with the user only. A job's run is refused:
 *                 nobody is watching it, and a locked screen shows nothing.
 *   one driver    one conversation has the mouse at a time, for its turn
 *   per app       the first time a conversation reaches for an app, the user
 *                 is asked, with a word of warning for the apps that reach
 *                 further than they look (a terminal, Explorer, Settings)
 *   hands off     the user clicking or typing outside Acestes, or moving the
 *                 mouse while an action is under way, pauses the agent until
 *                 they say to carry on. Esc stops the turn outright.
 *   not Acestes   its own windows are never listed, read or touched; the
 *                 helper refuses them itself, so the agent cannot approve its
 *                 own card
 *
 * The agent sees a window as its accessibility tree (UI Automation on
 * Windows, the accessibility API on macOS), numbered, and acts on elements by
 * number: the helper aims at the element, checks nothing covers
 * it, and glides the real cursor there before clicking, so the person
 * watching sees where it is going before it gets there.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const captcha = require('./captcha');

/** How fast the cursor travels, keys go in, and windows settle, per agent. */
const PACES = {
    slow: {
        glide: 550, cps: 14, clickSettle: 120, pressMs: 25, keyHold: 20, keyGap: 40, keyAfter: 80,
        scrollGap: 40, scrollAfter: 100, settleAfter: 1500, settleBetween: 800, settlePoll: 70,
        hideMs: 60, batchType: false, fastCapture: false,
    },
    normal: {
        glide: 260, cps: 40, clickSettle: 70, pressMs: 18, keyHold: 14, keyGap: 25, keyAfter: 45,
        scrollGap: 24, scrollAfter: 60, settleAfter: 1000, settleBetween: 500, settlePoll: 45,
        hideMs: 35, batchType: false, fastCapture: false,
    },
    fast: {
        glide: 120, cps: 90, clickSettle: 35, pressMs: 12, keyHold: 10, keyGap: 16, keyAfter: 25,
        scrollGap: 14, scrollAfter: 30, settleAfter: 650, settleBetween: 280, settlePoll: 30,
        hideMs: 20, batchType: false, fastCapture: false,
    },
    turbo: {
        glide: 0, cps: 400, clickSettle: 10, pressMs: 6, keyHold: 4, keyGap: 6, keyAfter: 10,
        scrollGap: 5, scrollAfter: 15, settleAfter: 280, settleBetween: 90, settlePoll: 20,
        hideMs: 10, batchType: true, fastCapture: true,
    },
};

const OPTION_ALLOW = 'Allow in this conversation';
const OPTION_DENY = 'Don\'t allow';

/** The approval modes that never ask: Never ask, and Full access. */
const UNASKED = new Set(['never', 'full']);

/**
 * Apps that reach further than they look, by process. Not refused: the user
 * decides, knowing what a yes gives away.
 */
const WARNINGS = [
    {
        processes: ['cmd.exe', 'powershell.exe', 'pwsh.exe', 'windowsterminal.exe', 'wt.exe', 'conhost.exe',
            'openconsole.exe', 'mintty.exe', 'alacritty.exe', 'wezterm-gui.exe', 'putty.exe', 'mobaxterm.exe',
            'wsl.exe', 'bash.exe', 'kitty.exe', 'tabby.exe'],
        warning: 'This is a terminal: controlling it is the same as running any command.',
    },
    {
        processes: ['code.exe', 'code - insiders.exe', 'cursor.exe', 'windsurf.exe', 'devenv.exe', 'idea64.exe',
            'pycharm64.exe', 'webstorm64.exe', 'rider64.exe', 'goland64.exe', 'clion64.exe', 'zed.exe'],
        warning: 'This is an IDE: it can run code and has a terminal inside, so controlling it is the same as running any command.',
    },
    {
        processes: ['explorer.exe'],
        warning: 'Explorer can open, move or delete any of your files.',
    },
    {
        processes: ['systemsettings.exe', 'control.exe', 'mmc.exe', 'regedit.exe', 'taskmgr.exe', 'msconfig.exe',
            'services.exe', 'gpedit.exe'],
        warning: 'This can change how Windows is set up.',
    },
    {
        processes: ['1password.exe', 'keepass.exe', 'keepassxc.exe', 'bitwarden.exe', 'dashlane.exe', 'enpass.exe',
            'lastpass.exe', 'proton pass.exe'],
        warning: 'This holds your passwords.',
        unmapped: true,
    },
    {
        processes: ['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe', 'vivaldi.exe', 'arc.exe',
            'librewolf.exe', 'waterfox.exe'],
        warning: 'A browser reaches every site you are signed in to. For web work the Playwright browser is safer.',
        browser: true,
    },
    // The same on a Mac, where an app goes by its own name.
    {
        processes: ['terminal', 'iterm2', 'warp', 'ghostty', 'alacritty', 'kitty', 'wezterm', 'wezterm-gui', 'hyper',
            'tabby', 'script editor', 'automator', 'shortcuts'],
        warning: 'This is a terminal: controlling it is the same as running any command.',
    },
    {
        processes: ['code', 'visual studio code', 'code - insiders', 'cursor', 'windsurf', 'xcode', 'intellij idea',
            'pycharm', 'webstorm', 'rider', 'goland', 'clion', 'zed', 'nova', 'bbedit'],
        warning: 'This is an IDE: it can run code and has a terminal inside, so controlling it is the same as running any command.',
    },
    {
        processes: ['finder'],
        warning: 'Finder can open, move or delete any of your files.',
    },
    {
        processes: ['system settings', 'system preferences', 'activity monitor', 'disk utility', 'console',
            'directory utility', 'migration assistant'],
        warning: 'This can change how macOS is set up.',
    },
    {
        processes: ['keychain access', 'passwords', '1password', '1password 7', 'bitwarden', 'keepassxc', 'dashlane',
            'enpass', 'proton pass'],
        warning: 'This holds your passwords.',
        unmapped: true,
    },
    {
        processes: ['safari', 'google chrome', 'firefox', 'microsoft edge', 'brave browser', 'arc', 'opera', 'vivaldi',
            'chromium', 'orion', 'librewolf'],
        warning: 'A browser reaches every site you are signed in to. For web work the Playwright browser is safer.',
        browser: true,
    },
];

function warningFor(processName) {
    const name = String(processName || '').toLowerCase();
    return WARNINGS.find(entry => entry.processes.includes(name))?.warning || '';
}

/**
 * Whether what the agent does in an app may be written into the map of
 * procedures it keeps of that app (see procedures.js). Not a password
 * manager, whose controls are named after the accounts in it. A browser is
 * mapped, but by the site its window shows and not as one app: see `pageOf`.
 */
function mapped(processName) {
    const name = String(processName || '').toLowerCase();
    return !WARNINGS.some(entry => entry.unmapped && entry.processes.includes(name));
}

/** Whether an app is a browser, whose work is filed by site. */
function isBrowser(processName) {
    const name = String(processName || '').toLowerCase();
    return WARNINGS.some(entry => entry.browser && entry.processes.includes(name));
}

/** A map is filed under a name this long at most (procedures.js), and a site's is its host whole. */
const MAX_SITE = 60;
/** A browser's own pages: the new tab, its settings, its history. */
const BROWSER_PAGE = /^(chrome|edge|brave|opera|vivaldi|about):/i;

/**
 * Which page a browser window shows, from a read of it: `{ site }`, the host
 * of an http page ("console.example.com", without a leading "www."), `{ own:
 * true }` for one of the browser's own pages, or null when the read does not
 * say. Both helpers give a page as a `document` whose value is its address;
 * a frame inside it is one too, deeper, so the outermost one is the page
 * (Chrome's new tab is `chrome://new-tab-page` with a frame from the web in
 * it). Of two as far out as each other, a page from the web is taken over
 * one of the browser's own, which is how a side panel sits beside a page.
 *
 * This is what keeps a browser's maps apart: every site is the same process,
 * and one map of "chrome" would hold a mail client, a bank and a ticket desk
 * in the same steps, each able to write into what the agent is shown on the
 * others. Filed by host, what a site's pages say stays in that site's map. A
 * window whose page cannot be told is left out, never guessed at.
 */
function pageOf(nodes) {
    const onWeb = node => /^https?:\/\//i.test(String(node.v).trim());
    let page = null;
    for (const node of Array.isArray(nodes) ? nodes : []) {
        if (node?.r !== 'document' || !node.v) continue;
        const depth = node.d || 0;
        const held = page ? page.d || 0 : Infinity;
        if (depth < held || (depth === held && onWeb(node) && !onWeb(page))) page = node;
    }
    if (!page) return null;
    const address = String(page.v).trim();
    if (BROWSER_PAGE.test(address)) return { own: true };
    if (!onWeb(page)) return null;
    let host = '';
    try {
        host = new URL(address).host.toLowerCase().replace(/^www\./, '');
    } catch {
        return null;
    }
    return host && host.length <= MAX_SITE ? { site: host } : null;
}

/** A step refused by the rules in front of the helper, which says nothing about the app. */
const NOT_THE_APP = /^The user (?:took control|pressed Esc|stopped this turn|did not allow|has not answered)/;

/* ------------------------------------------------------------------ *
 * The helper process
 * ------------------------------------------------------------------ */

let helperCommand = null;
let helper = null;
let platform = process.platform;

/** The systems there is a helper for. */
const SUPPORTED = ['win32', 'darwin'];

/** Where the helper is, in a build and in a checkout. See hello.js, which this follows. */
function findHelper() {
    let appPath = '';
    try {
        appPath = require('electron').app.getAppPath();
    } catch {
        // Not under Electron: a test, which names its own helper.
    }
    const name = platform === 'darwin' ? 'desktop-helper' : 'desktop-helper.exe';
    const candidates = [
        process.resourcesPath && path.join(process.resourcesPath, 'resources', name),
        process.resourcesPath && path.join(process.resourcesPath, name),
        appPath && path.join(appPath, 'resources', name),
        path.join(__dirname, '..', '..', '..', 'resources', name),
    ].filter(Boolean);
    const found = candidates.find(candidate => fs.existsSync(candidate));
    return found ? { file: found, args: [] } : null;
}

/**
 * The helper, started on first use and kept for the session. It exits by
 * itself when this process does, because its stdin closes.
 */
function ensureHelper() {
    if (helper) return helper.ready;
    const command = helperCommand || findHelper();
    if (!command) {
        return Promise.reject(new Error('The desktop helper is missing from this build. In a checkout, run npm run build:desktop.'));
    }

    const child = spawn(command.file, [...command.args, '--protect', String(process.pid)], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
    });
    const state = { child, pending: new Map(), seq: 0, ready: null };
    let announce;
    let fail;
    state.ready = new Promise((resolve, reject) => {
        announce = resolve;
        fail = reject;
    });
    helper = state;

    readline.createInterface({ input: child.stdout }).on('line', (line) => {
        let message;
        try {
            message = JSON.parse(line);
        } catch {
            return;
        }
        if (message.event) {
            if (message.event === 'ready') {
                announce(message);
                // A helper started afresh knows nothing of push to talk or the idle overlay.
                if (pushToTalkMods) armPushToTalk();
                if (idleOverlayConfig?.on) {
                    call('idle_overlay', idleOverlayConfig, 5000).catch(() => {});
                }
                if (screenStreamConfig?.on) {
                    call('screen_stream', screenStreamConfig, 5000).catch(() => {});
                }
            } else {
                onEvent(message);
            }
            return;
        }
        const waiting = state.pending.get(message.id);
        if (!waiting) return;
        state.pending.delete(message.id);
        clearTimeout(waiting.timer);
        // Stopped because it ran past its time: said as that, with what the
        // helper knows of how far it got.
        if (waiting.late && message.code === 'cancelled') {
            const detail = String(message.error || '').replace(/^Stopped by the app\.\s*/, '');
            waiting.resolve({ ...message, code: 'timeout', error: `It took longer than allowed, so it was stopped.${detail ? ` ${detail}` : ''}` });
            return;
        }
        waiting.resolve(message);
    });
    child.stderr.on('data', (chunk) => console.error('desktop helper:', String(chunk).trim()));
    // A request written as the helper goes arrives as a broken pipe, emitted
    // rather than thrown. Unheard, it would take the whole app down with it;
    // the exit below is what answers everything that was waiting.
    child.stdin.on('error', () => {});

    const gone = (reason) => {
        detach(state);
        fail(new Error(reason));
        for (const waiting of state.pending.values()) {
            clearTimeout(waiting.timer);
            waiting.resolve({ ok: false, code: 'helper-exited', error: reason });
        }
        state.pending.clear();
    };
    child.on('error', error => gone(`The desktop helper could not start: ${error.message}`));
    child.on('exit', (code) => {
        gone(`The desktop helper stopped (exit ${code}).`);
        // Push to talk is wanted whether or not anything else calls on the
        // helper, so a helper that went is started again for it.
        if (pushToTalkMods && helper === null) reviveForPushToTalk();
    });
    return state.ready;
}

/* ------------------------------------------------------------------ *
 * Push to talk, for the buddy (buddy.js): a chord of modifiers the helper
 * watches for while the buddy is on, driving or not. Kept here, so a
 * helper that is started afresh (after a timeout, or a crash) is told again.
 * ------------------------------------------------------------------ */

let pushToTalkMods = '';
// The key that, pressed with the chord held, is told as `next` ('space'), or none.
let pushToTalkNext = '';
// Last requested native idle overlay state, re-applied if the helper restarts.
let idleOverlayConfig = null;
// Last requested live 4-5 FPS screen stream config, plus rolling latest frame for Skydive live omni.
let screenStreamConfig = null;
let latestStreamFrame = null;
const screenFrameListeners = new Set();
// When the helper was last started again for push to talk: a helper that
// dies as it starts is not started forever.
const revivals = [];

function armPushToTalk() {
    call('ptt', { on: true, mods: pushToTalkMods, next: pushToTalkNext }, 10000).then((answer) => {
        if (!answer.ok) console.error('Push to talk could not start:', answer.error);
    }).catch(() => {});
}

function reviveForPushToTalk() {
    const now = Date.now();
    while (revivals.length && now - revivals[0] > 60000) revivals.shift();
    if (revivals.length >= 5) {
        console.error('The desktop helper keeps stopping; push to talk is off until the buddy is switched on again.');
        return;
    }
    revivals.push(now);
    // Started, and armed by its own `ready`.
    setTimeout(() => {
        if (pushToTalkMods && helper === null) ensureHelper().catch(() => {});
    }, 1000).unref?.();
}

/**
 * Watch for the chord (`'ctrl+alt'`), or stop watching (`''`). `next` is a
 * key ('space') that, pressed while the chord is held, is told as a `next`
 * event and kept from the apps. Windows only: the Mac helper does not watch
 * modifiers on their own yet.
 */
async function pushToTalk(mods = '', { next = '' } = {}) {
    const wanted = String(mods || '').trim().toLowerCase();
    if (wanted && platform !== 'win32') return { ok: false, code: 'unsupported', error: 'Push to talk works on Windows only for now.' };
    revivals.length = 0;
    if (!wanted) {
        pushToTalkMods = '';
        pushToTalkNext = '';
        if (!helper) return { ok: true, on: false };
        return call('ptt', { on: false }, 10000);
    }
    // Started first, and only then wanted: a helper this starts is told
    // once, below, not again by its own `ready`.
    try {
        await ensureHelper();
    } catch {
        // Told why by the call below; wanted all the same, so a helper
        // started later for anything else is armed.
    }
    pushToTalkMods = wanted;
    pushToTalkNext = String(next || '').trim().toLowerCase();
    return call('ptt', { on: true, mods: wanted, next: pushToTalkNext }, 10000);
}

/**
 * Show or hide the native Win32 idle overlay (resting notch + cursor mark)
 * inside desktop-helper.exe so Buddy does not need a full-screen Chromium
 * BrowserWindow while idle.
 */
async function idleOverlay(config = {}) {
    const on = Boolean(config?.on);
    if (!on) {
        idleOverlayConfig = null;
        if (!helper) return { ok: true, on: false };
        return call('idle_overlay', { on: false }, 5000);
    }
    if (platform !== 'win32') return { ok: false, code: 'unsupported' };
    try {
        await ensureHelper();
    } catch (error) {
        return { ok: false, code: 'helper-failed', error: error.message };
    }
    const payload = { ...config, on: true };
    idleOverlayConfig = payload;
    return call('idle_overlay', payload, 5000);
}

/**
 * Start or stop the live diff-gated screen frame stream in desktop-helper.exe (1-5 FPS).
 * Frames are only encoded and emitted when pixels or cursor move past threshold.
 */
async function screenStream(config = {}) {
    const on = Boolean(config?.on);
    if (!on) {
        screenStreamConfig = null;
        if (!helper) return { ok: true, on: false };
        return call('screen_stream', { on: false }, 5000);
    }
    if (platform !== 'win32') return { ok: false, code: 'unsupported' };
    try {
        await ensureHelper();
    } catch (error) {
        return { ok: false, code: 'helper-failed', error: error.message };
    }
    const payload = {
        on: true,
        fps: Math.max(1, Math.min(5, Number(config.fps) || 4)),
        maxLong: Math.max(320, Math.min(1568, Number(config.maxLong) || 1024)),
        quality: Math.max(30, Math.min(92, Number(config.quality) || 65)),
        threshold: Number.isFinite(Number(config.threshold)) ? Number(config.threshold) : 0.014,
        heartbeatMs: Math.max(1000, Math.min(30000, Number(config.heartbeatMs) || 4000)),
        cursor: config.cursor !== false,
    };
    screenStreamConfig = payload;
    return call('screen_stream', payload, 5000);
}

/** Subscribe to live diff-gated screen frames from desktop-helper.exe. */
function onScreenFrame(listener) {
    if (typeof listener !== 'function') return () => {};
    screenFrameListeners.add(listener);
    return () => screenFrameListeners.delete(listener);
}

/** Most recent live screen frame captured by `screenStream`, or null. */
function latestScreenFrame() {
    return latestStreamFrame;
}

const REFLEX_APP_ALIASES = {
    'google chrome': 'chrome',
    'chrome browser': 'chrome',
    'microsoft edge': 'msedge',
    'edge': 'msedge',
    'firefox': 'firefox',
    'mozilla firefox': 'firefox',
    'vs code': 'code',
    'vscode': 'code',
    'visual studio code': 'code',
    'file explorer': 'explorer',
    'windows explorer': 'explorer',
    'windows terminal': 'wt',
    'terminal': 'wt',
    'command prompt': 'cmd',
    'calculator': 'calc',
    'task manager': 'taskmgr',
    'paint': 'mspaint',
    'settings': 'ms-settings:',
    'windows settings': 'ms-settings:',
};

let reflexDriveTimer = null;

function clearReflexDriveTimer() {
    if (reflexDriveTimer) {
        clearTimeout(reflexDriveTimer);
        reflexDriveTimer = null;
    }
}

function scheduleReflexRelease() {
    clearReflexDriveTimer();
    reflexDriveTimer = setTimeout(() => {
        reflexDriveTimer = null;
        if (drivers.size === 0 && driving) {
            driving = false;
            helperPaused = false;
            if (helper) call('drive', { on: false }, 5000).catch(() => {});
        }
    }, 2000);
    reflexDriveTimer.unref?.();
}

async function ensureReflexDrive() {
    clearReflexDriveTimer();
    if (driving && !helperPaused) return { ok: true };
    const res = await call('drive', {
        on: true,
        badge: false,
        voiceKey: VOICE_KEY.key,
        voiceMods: VOICE_KEY.mods,
        label: 'Buddy is acting · Esc to stop',
        paused: 'Paused · you have control',
        stopped: 'Stopped',
    }, 10000);
    if (res?.ok) {
        driving = true;
        helperPaused = false;
    }
    return res;
}

function normalizeReflexApp(raw) {
    const cleaned = String(raw || '').trim().replace(/^["']|["']$/g, '');
    if (!cleaned) return '';
    return REFLEX_APP_ALIASES[cleaned.toLowerCase()] || cleaned;
}

/**
 * Fast Tier-1 Skydive reflex action directly through desktop-helper.exe (Turbo timing, 0 ms glide).
 * Used by the live multimodal voice+vision model for instant click/type/keys/scroll/open_app.
 */
async function reflexAction(kind, params = {}) {
    if (platform !== 'win32') return { ok: false, error: 'Desktop reflexes require Windows.' };
    try {
        await ensureHelper();
    } catch (error) {
        return { ok: false, error: error.message };
    }
    const drove = await ensureReflexDrive();
    if (!drove?.ok) {
        return { ok: false, error: drove?.error || 'Could not take desktop control.' };
    }
    try {
        if (kind === 'click') {
            const x = Math.round(Number(params.x));
            const y = Math.round(Number(params.y));
            if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, error: 'Invalid click coordinates.' };
            const button = ['left', 'right', 'middle'].includes(params.button) ? params.button : 'left';
            const count = params.double ? 2 : 1;
            return await call('click', {
                x,
                y,
                button,
                count,
                glide: 0,
                settle: 10,
                pressMs: 6,
                skipUnder: true,
            }, 6000);
        }
        if (kind === 'tap') {
            const label = String(params.label || '').trim();
            if (!label) return { ok: false, error: 'No UI label provided.' };
            return await call('tap', { label }, 6000);
        }
        if (kind === 'focus') {
            const name = normalizeReflexApp(params.name || params.target);
            if (!name) return { ok: false, error: 'No window name provided.' };
            return await call('focus_match', { name }, 5000);
        }
        if (kind === 'url') {
            const rawUrl = String(params.url || '').trim();
            if (!rawUrl) return { ok: false, error: 'No URL provided.' };
            const target = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
            return await call('launch', { target, args: '' }, 8000);
        }
        if (kind === 'type') {
            const text = String(params.text || '');
            if (!text) return { ok: false, error: 'No text provided.' };
            const res = await call('type', { text, cps: 400, batch: true }, 10000);
            if (res?.ok && params.submit) {
                await call('keys', { keys: 'enter', holdMs: 4, afterMs: 10 }, 5000);
            }
            return res;
        }
        if (kind === 'keys') {
            const keys = String(params.keys || '').trim();
            if (!keys) return { ok: false, error: 'No keys provided.' };
            return await call('keys', { keys, holdMs: 4, afterMs: 10 }, 6000);
        }
        if (kind === 'scroll') {
            const dir = ['up', 'down', 'left', 'right'].includes(String(params.direction || '').toLowerCase())
                ? String(params.direction).toLowerCase()
                : 'down';
            const clicks = Math.max(1, Math.min(20, Math.round(Number(params.amount) || 4)));
            let sx = Number(params.x);
            let sy = Number(params.y);
            if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
                try {
                    const { screen } = require('electron');
                    const dip = screen?.getCursorScreenPoint?.();
                    const phys = dip && screen?.dipToScreenPoint ? screen.dipToScreenPoint(dip) : dip;
                    if (phys && Number.isFinite(phys.x) && Number.isFinite(phys.y)) {
                        sx = phys.x;
                        sy = phys.y;
                    }
                } catch {
                    // Plain Node test run: fall back to latestScreenFrame cursor if present.
                }
            }
            if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
                const c = latestFrame?.cursor;
                if (Array.isArray(c) && c.length >= 2) {
                    sx = Number(c[0]);
                    sy = Number(c[1]);
                }
            }
            const payload = {
                direction: dir,
                amount: clicks,
                glide: 0,
                gap: 5,
                afterMs: 15,
            };
            if (Number.isFinite(sx) && Number.isFinite(sy)) {
                payload.x = Math.round(sx);
                payload.y = Math.round(sy);
            }
            return await call('scroll', payload, 6000);
        }
        if (kind === 'launch') {
            const target = normalizeReflexApp(params.name || params.target);
            if (!target) return { ok: false, error: 'No app name provided.' };
            return await call('launch', { target, args: String(params.args || ''), focusIfOpen: true }, 20000);
        }
        return { ok: false, error: `Unknown reflex action: ${kind}` };
    } finally {
        if (drivers.size === 0) scheduleReflexRelease();
    }
}

/**
 * What is in front, in a few words: the active window, the names of the controls
 * in it, and the other windows open. A read, so it needs no driving. Live voice
 * asks for it with what the user said, so "click send" and "the other window"
 * can be matched to what is really there.
 */
async function glance({ max = 40 } = {}) {
    if (platform !== 'win32') return { ok: false, error: 'Reading the screen by name needs Windows.' };
    return call('glance', { max }, 2500);
}

/**
 * A helper let go, or gone: the next call starts a fresh one, and whoever was
 * driving has to drive that one afresh. Done at once when a helper is given up
 * on, not when it exits a moment later, or a call in between (the look after
 * a failed step) went to the helper on its way out. One already replaced is
 * nobody's concern.
 */
function detach(state) {
    if (helper !== state) return;
    clearReflexDriveTimer();
    helper = null;
    driving = false;
    helperPaused = false;
}

/**
 * How long the helper is given, in milliseconds. A test shortens them.
 *   typeBase     on top of the time the typing itself should take
 *   cancelGrace  for a request that ran past its time to stop when asked
 */
const TIMEOUTS = { typeBase: 15000, cancelGrace: 3000 };
let timeouts = TIMEOUTS;

/**
 * One request, answered with the helper's reply; never rejects.
 *
 * One that runs past its time is asked to stop. An action stops at its next
 * step and says how far it got, and the helper stays, with its badge and
 * every agent's numbers. Killing it outright, as this once did, threw all of
 * that away over typing that was merely long. Only a helper that does not
 * answer even then is let go: that is a read stuck in an app that stopped
 * answering UI Automation, and the next call starts a fresh helper.
 */
async function call(cmd, payload = {}, timeout = 30000) {
    try {
        await ensureHelper();
    } catch (error) {
        return { ok: false, code: 'no-helper', error: error.message };
    }
    const state = helper;
    return new Promise((resolve) => {
        state.seq += 1;
        const id = state.seq;
        const waiting = { resolve, timer: null, late: false };
        const giveUp = () => {
            state.pending.delete(id);
            detach(state);
            try { state.child.kill(); } catch { /* already gone */ }
            resolve({ ok: false, code: 'timeout', error: 'The desktop helper did not answer in time. The app may have stopped responding.' });
        };
        waiting.timer = setTimeout(() => {
            waiting.late = true;
            try {
                state.child.stdin.write(`${JSON.stringify({ cmd: 'cancel', target: id })}\n`);
            } catch { /* gone: its exit answers everything waiting */ }
            waiting.timer = setTimeout(giveUp, timeouts.cancelGrace);
        }, timeout);
        state.pending.set(id, waiting);
        try {
            state.child.stdin.write(`${JSON.stringify({ id, cmd, ...payload })}\n`);
        } catch (error) {
            clearTimeout(waiting.timer);
            state.pending.delete(id);
            resolve({ ok: false, code: 'helper-exited', error: error.message });
        }
    });
}

/* ------------------------------------------------------------------ *
 * Who is driving
 *
 * Several conversations can use the desktop at once. Most of an agent's
 * time is thinking, not moving the mouse, so while one thinks another can
 * act: each action takes the mouse for the second it needs (aim, move,
 * click, look) and hands it back. A conversation is a driver from its first
 * action to the end of its turn, and the badge counts the drivers. The user
 * taking over, or pressing Esc, stops every one of them.
 * ------------------------------------------------------------------ */

// conversationId -> { name, pausedBy }
const drivers = new Map();
// Conversations whose turn the user stopped. An action already under way
// when the stop came (a batch half done, one queued for the mouse) would
// otherwise take the desktop back after it was let go, and with the turn
// over nothing would ever let go of it again: the badge and the buddy's
// notch stayed up for good. Cleared by the next turn (see `resume`).
const halted = new Set();
// Whether the helper's badge and hooks are on, and whether it has paused
// itself on the user's hand since they were last switched on.
let driving = false;
let helperPaused = false;
// The one mouse, as a queue: each action runs whole before the next starts.
let mouse = Promise.resolve();
// conversationId -> the window it was last working in, which is where
// typing and keys aimed at nothing in particular go, whoever acted since.
const homes = new Map();

// How many actions are queued for the mouse right now, so the one holding
// it can hurry when others are waiting.
let waiting = 0;

function withMouse(work) {
    waiting += 1;
    const start = () => {
        waiting -= 1;
        return work();
    };
    const turn = mouse.then(start, start);
    mouse = turn.catch(() => {});
    return turn;
}

/** Longer text types faster, so no one action keeps the mouse for long. */
const TYPE_SECONDS = 2.5;
/** The most keys a second either helper types (DesktopHelper.cs, Input.swift). */
const MAX_CPS = 400;
// conversationId -> Set of process names the user allowed
const consents = new Map();
// conversationId -> the latest screenshot's frame: which window, the screen
// region it shows, the scale it was shrunk by, and whether the agent is
// working from pictures ('image') or from the tree ('tree') just now.
const frames = new Map();

/**
 * How big a picture the model is sent: within what every current model
 * accepts without shrinking it again, so a pixel in it is a pixel it sees.
 */
const IMAGE = { maxLong: 1568, maxPixels: 1150000 };

/**
 * How long the look after an action waits for the window to stop changing,
 * in milliseconds; less between the steps of a batch, which only need what a
 * step set off to have landed before the next one aims.
 */
const SETTLE = { after: 1500, between: 800 };

/**
 * A round of scrolling to the end, in milliseconds: up to `wait` for the
 * next rows to come in (none coming is how the end is known), then until the
 * window has held still for `quiet`, never past `limit`. Asked of the helper
 * a slice at a time, so another agent's request can come in between.
 */
const SCROLL_ROUND = { wait: 2000, quiet: 300, limit: 5000 };
const WATCH_SLICE = 400;

// conversationId -> Map of hwnd -> { nodes, limit }: the last read this agent
// had of each window, which the read after an action is set against so that
// only what changed goes back.
const seen = new Map();

/**
 * What the Windows helper does and the Mac one does not yet: numbers that
 * stay with their controls (so one read can be set against the last),
 * numbered pictures, waiting for a window to settle, and the newer actions.
 */
const windowsOnly = () => platform === 'win32';
const WINDOWS_ONLY = 'This works on Windows only for now.';

let hooks = {
    isBusy: () => false,
    interrupt: () => {},
    surface: () => {},
    // Keeps Acestes's own windows out of a screenshot, and lets them back in.
    hideFromCapture: () => {},
    // Told who is driving whenever that changes, for the buddy.
    driversChanged: () => {},
    // Told what an action is aimed at, by name, for the buddy.
    aimed: () => {},
    // Told the user's hand stopped the drivers ('took-over' or 'escape'), for
    // the buddy.
    held: () => {},
    // Told the voice shortcut was pressed while driving, with who is driving.
    voice: () => {},
    // Told what an agent did in an app and whether it went through, for the
    // map of procedures it keeps of that app. See procedures.js.
    acted: () => {},
    // The push-to-talk chord pressed, let go, or spoilt by another key:
    // `{ state: 'down' | 'up' | 'cancel', seq, driving }`. See buddy.js.
    ptt: () => {},
    // Native Win32 idle overlay noticed cursor approaching the notch.
    idleWake: () => {},
    // How a captcha service is reached. A test hands in its own.
    fetch: (...args) => globalThis.fetch(...args),
};

/**
 * How long a captcha is given, in milliseconds. A widget takes a moment to
 * decide after its box is ticked, and a grid refills after its tiles are
 * clicked. A test shortens all of it.
 */
const CAPTCHA_TIMING = {
    settle: 700,
    patience: 10000,
    quiet: 4000,
    tiles: [250, 600],
    refill: 1200,
    afterVerify: 2500,
    solver: { first: 4000, every: 3000, limit: 180000 },
};
let captchaTiming = CAPTCHA_TIMING;

function configure(next = {}) {
    const { captchaTiming: timing, ...rest } = next;
    hooks = { ...hooks, ...rest };
    if (timing) captchaTiming = { ...CAPTCHA_TIMING, ...timing, solver: { ...CAPTCHA_TIMING.solver, ...(timing.solver || {}) } };
}

/** The user's hand stops everyone: taking over pauses every driver, Esc ends every driver's turn. */
function pauseAll(code) {
    helperPaused = true;
    for (const [id, entry] of drivers) {
        if (entry.pausedBy === code) continue;
        entry.pausedBy = code;
        if (code === 'escape') Promise.resolve().then(() => hooks.interrupt(id)).catch(() => {});
    }
    try {
        hooks.held([...drivers.keys()], code);
    } catch (error) {
        console.error('Could not tell the buddy the drivers stopped:', error.message);
    }
}

function onEvent(message) {
    if (message.event === 'took-over' || message.event === 'escape') pauseAll(message.event);
    // The voice shortcut, seen by the helper's keyboard hook while driving
    // and kept from the app in front (see VOICE_KEY).
    if (message.event === 'voice' && drivers.size > 0) {
        try {
            hooks.voice([...drivers.keys()]);
        } catch (error) {
            console.error('Could not start listening:', error.message);
        }
    }
    if (message.event === 'ptt') {
        try {
            hooks.ptt(message);
        } catch (error) {
            console.error('Could not hand on push to talk:', error.message);
        }
    }
    if (message.event === 'buddy-idle-wake') {
        try {
            hooks.idleWake(message);
        } catch (error) {
            console.error('Could not wake buddy from idle overlay:', error.message);
        }
    }
    if (message.event === 'screen_frame') {
        latestStreamFrame = {
            seq: Number(message.seq) || 0,
            at: Number(message.at) || Date.now(),
            width: Number(message.width) || 0,
            height: Number(message.height) || 0,
            region: Array.isArray(message.region) ? message.region : [0, 0, 1920, 1080],
            scale: Number(message.scale) || 1,
            pointer: Array.isArray(message.pointer) ? message.pointer : null,
            cursor: Array.isArray(message.cursor) ? message.cursor : null,
            diff: Number(message.diff) || 0,
            mediaType: message.mediaType || 'image/jpeg',
            data: String(message.data || ''),
        };
        for (const fn of screenFrameListeners) {
            try { fn(latestStreamFrame); } catch { /* ignore listener errors */ }
        }
    }
}

/** Whoever is watching who drives (the buddy) hears it on every change. */
function announce() {
    try {
        hooks.driversChanged([...drivers.keys()]);
    } catch (error) {
        console.error('Could not tell who is driving:', error.message);
    }
}

/**
 * The voice shortcut, which steers the agents at work by voice (see `voice`
 * in buddy.js). The helper's keyboard hook sees it while driving, tells us,
 * and keeps it from the app in front, so it is neither a save there nor the
 * user taking over. The same keys start the composer's microphone in the app.
 */
const VOICE_KEY = { key: 's', mods: 'ctrl' };

/**
 * Switch the helper's driving on: its hooks, and the voice shortcut. Its own
 * badge at the top of the screen stays off; the buddy (buddy.js) says
 * who is driving, and that the user's hand paused or stopped them. The labels
 * still go, for a helper built before `badge` was understood.
 */
function badge() {
    const names = [...drivers.values()].map(entry => entry.name);
    const label = names.length > 1
        ? `${names.length} agents are using your computer · Esc to stop`
        : `${names[0] || 'The agent'} is using your computer · Esc to stop`;
    return call('drive', {
        on: true,
        badge: false,
        voiceKey: VOICE_KEY.key,
        voiceMods: VOICE_KEY.mods,
        label,
        paused: 'Paused · you have control',
        stopped: 'Stopped',
    }, 10000);
}

const PAUSED = {
    'took-over': 'The user took control of the mouse or keyboard, so the agent stopped. Stop here: say in one line what '
        + 'you were doing and what is left, and wait for them to tell you to carry on.',
    escape: 'The user pressed Esc to stop. Stop here and wait for them.',
};

/**
 * A conversation's turn is over: it stops being a driver. The last one out
 * takes the badge and the hooks with it; otherwise the badge recounts.
 */
function release(conversationId) {
    if (!drivers.delete(conversationId)) return;
    // A mouse button this agent pressed and never let go goes with its turn.
    if (helper && windowsOnly()) call('letgo', { owner: conversationId }, 5000).catch(() => {});
    announce();
    if (drivers.size === 0) {
        const wasDriving = driving;
        driving = false;
        helperPaused = false;
        if (wasDriving && helper) call('drive', { on: false }, 5000).catch(() => {});
    } else if (driving && !helperPaused) {
        badge().catch(() => {});
    }
}

/**
 * The user stopped a conversation's turn: it lets go now, and nothing still
 * running from that turn takes the desktop again.
 */
function halt(conversationId) {
    halted.add(conversationId);
    release(conversationId);
}

/** A new turn: the conversation may take the desktop again. */
function resume(conversationId) {
    halted.delete(conversationId);
}

const STOPPED = 'The user stopped this turn, so this was not done. Stop here and wait for them.';

/** A conversation thrown away forgets what it was allowed, and its numbers. */
function forget(conversationId) {
    halted.delete(conversationId);
    release(conversationId);
    consents.delete(conversationId);
    frames.delete(conversationId);
    homes.delete(conversationId);
    seen.delete(conversationId);
    if (helper) call('forget', { whose: conversationId }, 5000).catch(() => {});
}

/* ------------------------------------------------------------------ *
 * One conversation's hands
 * ------------------------------------------------------------------ */

/**
 * What the computer tools reach through, for one conversation. `state`
 * supplies what only the conversation knows, read fresh on every call:
 * its id and title, what kind of run it is, the agent's settings and name,
 * how to put a question to the user, and how to fill in a secret.
 */
function apiFor(state) {
    const settings = () => state.settings() || {};
    /**
     * How fast the cursor travels and the keys go in: the agent's own pace,
     * nearly twice as quick while another agent is queued for the mouse (so
     * the one waiting gets it sooner), and never exactly the same twice, the
     * way a hand is not.
     */
    const pace = () => {
        const base = PACES[settings().computerPace] || PACES.turbo;
        const hurry = waiting > 0 ? 0.55 : 1;
        const vary = base.glide > 0 ? (0.85 + Math.random() * 0.3) : 1;
        return {
            ...base,
            glide: Math.round(base.glide * hurry * vary),
            cps: Math.min(MAX_CPS, Math.round(base.cps / hurry)),
        };
    };

    /** May this conversation use the computer at all. */
    const allowed = () => {
        if (!SUPPORTED.includes(platform)) return 'Computer use works on Windows and macOS only for now.';
        if (!settings().computerUse) {
            return 'Computer use is switched off for this agent. The user can switch it on in Settings, under the agent, '
                + '"Use this computer". Say so rather than working around it.';
        }
        if (state.runKind() !== 'interactive') {
            return 'Computer use is only for conversations with the user. This is a background run: nobody is watching it, '
                + 'and a locked screen cannot be read.';
        }
        return '';
    };

    /**
     * Become one of this turn's drivers. The desktop is shared: others may
     * be driving too, and the mouse is taken per action, not held here. The
     * badge is switched on, or recounted when another agent joins, or put
     * back after the user's hand paused it and this is a new turn.
     */
    const drive = async () => {
        // Late, from a turn the user stopped: not taken back.
        if (halted.has(state.id)) return STOPPED;
        let me = drivers.get(state.id);
        if (!me) {
            me = { name: state.agentName() || 'The agent', pausedBy: '', counted: false };
            drivers.set(state.id, me);
            announce();
        }
        if (me.pausedBy) return PAUSED[me.pausedBy];
        if (!driving || helperPaused || !me.counted) {
            const answer = await badge();
            if (!answer.ok) return answer.error || 'The desktop helper did not start.';
            driving = true;
            helperPaused = false;
            me.counted = true;
        }
        return '';
    };

    /** Every request carries whose it is, so each agent keeps its own numbers. */
    const callFor = (cmd, payload = {}, timeout) => call(cmd, { ...payload, owner: state.id }, timeout);

    /** Whether the user allowed this app to this conversation, or to the one that started it. */
    const allowedApp = (app) => {
        const family = [state.id, ...(typeof state.lineage === 'function' ? state.lineage() : [])];
        return family.some(id => consents.get(id)?.has(app));
    };

    /** The window in front after an action is where this agent is working now. */
    const remember = async (knownWindow = null) => {
        if (pace().fastCapture && knownWindow && !knownWindow.protected) {
            homes.set(state.id, knownWindow);
            return;
        }
        const answer = await callFor('foreground');
        if (answer.ok && answer.window && !answer.window.protected) homes.set(state.id, answer.window);
    };

    /**
     * The user's say-so for one app, once per conversation. A conversation
     * another one started for the same job (to work side by side) has what
     * its parent was allowed, so the user is not asked again per agent.
     * Acestes is brought forward for the question, since the app it is about
     * may well be covering it.
     */
    const consent = async (window) => {
        if (!window) return '';
        const app = String(window.process || '').toLowerCase();
        if (!app) return '';
        if (allowedApp(app)) return '';
        // Full access, or Never ask: the user said not to be asked, and that
        // covers this question too. A card here stopped a turn mid-task and
        // waited for someone to open the app and answer it.
        if (UNASKED.has(settings().approval)) {
            grant(app);
            return '';
        }

        const title = String(window.title || '').slice(0, 80);
        const warning = warningFor(app);
        hooks.surface(state.id);
        const reply = await state.ask({
            question: `Let the agent control ${window.process}${title ? ` ("${title}")` : ''} in this conversation?`
                + (warning ? ` ${warning}` : ''),
            options: [OPTION_ALLOW, OPTION_DENY],
        });
        if (!reply?.answered) return reply?.message || 'The user has not answered whether the agent may control that app.';
        if (reply.answer !== OPTION_ALLOW) {
            return `The user did not allow controlling ${window.process}. Do not try it again unless they ask.`;
        }
        grant(app);
        return '';
    };

    const grant = (app) => {
        if (!consents.has(state.id)) consents.set(state.id, new Set());
        consents.get(state.id).add(String(app).toLowerCase());
    };

    /** A failure from the helper, as the agent should read it. */
    const explain = (answer) => {
        if (answer.code === 'took-over' || answer.code === 'escape') {
            pauseAll(answer.code);
            return PAUSED[answer.code];
        }
        return answer.error || 'The desktop helper could not do that.';
    };

    /** The windows, front to back, as the agent sees them. */
    const listWindows = async () => {
        const answer = await callFor('windows');
        if (!answer.ok) return { error: explain(answer) };
        return { windows: answer.windows };
    };

    /** A window by the id list_windows gave, part of its title, or its app; the front one when none is named. */
    const pickWindow = async (query) => {
        const listed = await listWindows();
        if (listed.error) return listed;
        const { windows } = listed;
        if (windows.length === 0) return { error: 'There are no windows open apart from Acestes.' };
        const wanted = String(query ?? '').trim();
        if (!wanted) return { window: windows[0] };
        const byId = windows.find(window => String(window.hwnd) === wanted);
        if (byId) return { window: byId };
        const lower = wanted.toLowerCase();
        const byName = windows.find(window => window.process.toLowerCase() === lower || window.process.toLowerCase() === `${lower}.exe`)
            || windows.find(window => window.title.toLowerCase().includes(lower));
        if (byName) return { window: byName };
        return { error: `No window matches "${wanted}". list_windows shows what is open.` };
    };

    /**
     * A point in the latest screenshot, as a point on the screen. The
     * screenshot was shrunk to what the model is sent, so its pixels are
     * scaled back up and moved to where the picture was taken from.
     */
    const toScreen = (x, y) => {
        const frame = frames.get(state.id);
        if (!frame) {
            return { error: 'x and y are pixels of a screenshot. Take one first, or name an element from read_screen.' };
        }
        if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) {
            return { error: `(${x}, ${y}) is outside your latest screenshot, which is ${frame.width}×${frame.height}.` };
        }
        return {
            x: frame.region[0] + Math.round(x / frame.scale),
            y: frame.region[1] + Math.round(y / frame.scale),
            frame,
        };
    };

    /** Aim at an element or a point, and check the user allowed the app it is in. */
    const aim = async ({ element, x, y }) => {
        if (!element && !(Number.isFinite(x) && Number.isFinite(y))) {
            return { error: 'Say where: an element id from read_screen, or x and y in your latest screenshot.' };
        }
        let point = null;
        if (!element) {
            point = toScreen(x, y);
            if (point.error) return point;
        }
        const target = await callFor('target', element
            ? { element }
            : { x: point.x, y: point.y, hwnd: point.frame.screen ? 0 : point.frame.hwnd });
        if (!target.ok) return { error: explain(target) };
        // A window that moved or changed size since its picture was taken
        // would put the click somewhere the picture never showed.
        if (point && !point.frame.screen && target.frame && target.frame.join(',') !== point.frame.region.join(',')) {
            return { error: 'The window moved or changed size since your screenshot. Take another before clicking by position.' };
        }
        const refused = await consent(target.window);
        if (refused) return { error: refused };
        if (target.label) hooks.aimed(state.id, target.label);
        aimedAt = { label: target.label || '', window: target.window };
        return { target };
    };

    /**
     * What this agent just did and where, said to whoever keeps its map of
     * how the app goes (procedures.js): the action, the app and window it
     * was in, the control it was aimed at by name, and whether it went
     * through. Never what was typed, only how much. A step the rules stopped
     * (the user's hand, an app not allowed) says nothing about the app and
     * is not told.
     *
     * In a browser the app is the site, by its host, as this agent's latest
     * read of that window had it (`pageOf`): the page the action was aimed
     * at, since the look after an action comes after this. The browser's own
     * pages go under the browser, and a window never read is not told.
     */
    let aimedAt = null;
    const tell = (does, input = {}, result = {}, window = null) => {
        const where = window || aimedAt?.window || homes.get(state.id) || null;
        const label = aimedAt?.label || '';
        aimedAt = null;
        if (!where?.process || !mapped(where.process)) return;
        if (result.error && NOT_THE_APP.test(result.error)) return;
        let site = '';
        if (isBrowser(where.process)) {
            const page = pageOf(seen.get(state.id)?.get(where.hwnd)?.nodes);
            if (!page) return;
            site = page.site || '';
        }
        try {
            hooks.acted(state.id, {
                does,
                app: site || where.process,
                ...(site ? { web: true } : {}),
                title: where.title || '',
                label: does === 'wait_for' ? String(input.text || '') : label,
                keys: does === 'keys' || does === 'hold_key' ? String(input.keys || '') : '',
                typed: does === 'type' ? String(input.text || '').length : 0,
                ok: !result.error,
                error: result.error || '',
            });
        } catch (error) {
            console.error('Could not note what was done:', error.message);
        }
    };

    /**
     * A picture of a window, or of the monitor it is on. Acestes is kept out
     * of it, and it becomes the frame the next x and y are read against.
     *
     * On Windows the window's controls are boxed and numbered on it, from a
     * read taken the moment before, and that read comes back with it: the
     * model sees where things are and still clicks by number, which is surer
     * than pixels. A picture asked for clean stays clean after actions too.
     */
    const snap = async (window, { screen = false, marks, full = true } = {}) => {
        const p = pace();
        const numbered = windowsOnly() && (marks ?? frames.get(state.id)?.marks ?? true);
        hooks.hideFromCapture(true);
        if (p.hideMs > 0) await new Promise(resolve => setTimeout(resolve, p.hideMs));
        let answer;
        try {
            answer = await callFor('capture', {
                hwnd: window.hwnd,
                monitor: screen,
                ...IMAGE,
                ...(p.fastCapture ? { format: 'jpeg', fast: true } : {}),
                ...(numbered ? { marks: true, maxNodes: 300 } : {}),
            }, 20000);
        } finally {
            hooks.hideFromCapture(false);
        }
        if (!answer.ok) return { error: explain(answer) };
        frames.set(state.id, {
            hwnd: window.hwnd,
            screen,
            region: answer.region,
            scale: answer.scale,
            width: answer.width,
            height: answer.height,
            mode: 'image',
            marks: numbered,
        });
        return {
            screenshot: {
                of: screen ? `the screen ${window.process} is on` : `"${window.title}" (${window.process})`,
                size: `${answer.width}×${answer.height}`,
                note: answer.marked
                    ? 'The numbered boxes are elements: click them by element, which is surer than x and y. x and y '
                        + 'for click, scroll and drag are pixels of this picture.'
                    : 'x and y for click, scroll and drag are pixels of this picture.',
            },
            image: { mediaType: answer.mediaType, data: answer.data },
            ...(Array.isArray(answer.nodes) ? { screen: describe(answer, { full, limit: 300 }) } : {}),
        };
    };

    /** Everything an action does first: allowed, holding the mouse. */
    const begin = async () => allowed() || drive();

    const brief = window => (window ? { id: window.hwnd, title: window.title, app: window.process } : undefined);

    const settled = (answer, extra = {}) => ({
        ...extra,
        ...(answer.under ? { under: answer.under } : {}),
    });

    /** A read, as the agent gets it back. */
    const present = (answer) => {
        const spotted = captcha.spotIn(answer.nodes);
        return {
            window: brief(answer.window),
            elements: formatTree(answer.nodes),
            ...(answer.truncated ? { truncated: 'Stopped before the end. Read part of it with under: <id>.' } : {}),
            ...(answer.nodes.length <= 6 ? {
                sparse: 'Very little is exposed here: some apps (Electron, games, canvas) do not describe their '
                    + 'insides to the accessibility API. Take a screenshot to see it; keyboard shortcuts may still work.',
            } : {}),
            ...(spotted ? { captcha: `There is ${spotted} here. solve_captcha gets through it; do not click it yourself.` } : {}),
        };
    };

    /**
     * A read as the agent gets it back: whole, or, after an action, only what
     * changed since this agent last read the same window, which is most of
     * the time a few lines where the whole read was a few hundred. Whole the
     * first time, when much changed, and on a Mac, whose helper does not yet
     * keep numbers from read to read. A read of part of a window (under, or
     * with what is scrolled away) is not one to set the next against.
     */
    const describe = (answer, { full = false, partial = false, limit = 300 } = {}) => {
        const hwnd = answer.window?.hwnd;
        const mine = seen.get(state.id) || new Map();
        const before = hwnd ? mine.get(hwnd) : null;
        const changes = !full && before && windowsOnly()
            ? changesBetween(before.nodes, answer.nodes, { truncated: Boolean(answer.truncated) })
            : null;
        if (hwnd && !partial) {
            mine.set(hwnd, { nodes: answer.nodes, limit });
            seen.set(state.id, mine);
        }
        if (changes === null) return present(answer);
        const spotted = captcha.spotIn(answer.nodes);
        return {
            window: brief(answer.window),
            changes,
            ...(spotted ? { captcha: `There is ${spotted} here. solve_captcha gets through it; do not click it yourself.` } : {}),
        };
    };

    /**
     * Until this agent's window stops changing, so that what an action set
     * off has finished before it is looked at, and no turn goes on reading a
     * dialog half open. Windows only; a failure here costs nothing but the wait.
     */
    const settle = async (max = null) => {
        if (!windowsOnly()) return;
        const p = pace();
        const limit = max ?? p.settleAfter;
        const window = homes.get(state.id);
        await callFor('settle', { hwnd: window ? window.hwnd : 0, max: limit, poll: p.settlePoll }, limit + 5000);
    };

    /**
     * This agent's own window after an action, the way the agent has been
     * looking at it: read, or pictured when it has been working from
     * screenshots of that window. Its own, not whichever is in front: with
     * another agent at work, the window in front can be theirs a moment
     * later, and handing that back had an agent chasing a paste that had
     * gone exactly where it meant it to. The agent looked after nearly every
     * action anyway, and each look was a turn of its own. An app the user
     * has not allowed is named but not looked at. Only what changed comes
     * back, unless `full`.
     */
    const look = async (window = null, { full = false } = {}) => {
        let target = window || homes.get(state.id) || null;
        if (!target) {
            const front = await callFor('foreground');
            target = front.ok ? front.window : null;
        }
        if (!target || target.protected) return {};
        const app = String(target.process || '').toLowerCase();
        if (!allowedApp(app)) {
            return { now: `${target.process} is in front ("${target.title}"). read_screen it to carry on; the user is asked first.` };
        }
        const frame = frames.get(state.id);
        if (frame?.mode === 'image' && (frame.screen || frame.hwnd === target.hwnd) && state.canSee()) {
            const picture = await snap(target, { screen: frame.screen, full });
            if (!picture.error) return picture;
        }
        // As many as the agent's own last read of it held, so a longer read
        // is not set against a shorter one and found to have lost its tail.
        const limit = Math.max(300, seen.get(state.id)?.get(target.hwnd)?.limit || 0);
        const answer = await callFor('tree', { hwnd: target.hwnd, maxNodes: limit }, 45000);
        return answer.ok ? { screen: describe(answer, { full, limit }) } : {};
    };

    const clickAt = async (target, { button = 'left', count = 1, modifiers = '', skipUnder = false } = {}) => {
        const p = pace();
        const answer = await callFor('click', {
            x: target.x,
            y: target.y,
            rect: target.rect,
            button,
            count,
            modifiers,
            glide: p.glide,
            settle: p.clickSettle,
            pressMs: p.pressMs,
            ...(skipUnder ? { skipUnder: true } : {}),
        });
        return answer.ok ? { answer } : { error: explain(answer) };
    };

    /**
     * Where typing, keys or a scroll aimed at nothing in particular go: the
     * window this agent was last working in, brought back to the front if
     * another agent has been at work since; the window in front when it has
     * none yet, or it has closed. Only if the user allowed its app.
     */
    const front = async () => {
        const home = homes.get(state.id);
        if (home) {
            const focused = await callFor('focus', { hwnd: home.hwnd });
            if (focused.ok && focused.window) {
                const denied = await consent(focused.window);
                return denied ? { error: denied } : { window: focused.window };
            }
            if (focused.code !== 'gone') return { error: explain(focused) };
            homes.delete(state.id);
        }
        const answer = await callFor('foreground');
        if (!answer.ok) return { error: explain(answer) };
        const denied = await consent(answer.window);
        return denied ? { error: denied } : { window: answer.window };
    };

    /* The actions themselves, each one step: no taking the mouse, no look after. */

    const doClick = async ({ element, x, y, button, count, modifiers, skipUnder }) => {
        const aimed = await aim({ element, x, y });
        if (aimed.error) return aimed;
        const clicked = await clickAt(aimed.target, { button, count, modifiers, skipUnder });
        if (clicked.error) return clicked;
        return settled(clicked.answer, {
            clicked: element ? `element ${element}` : `${x},${y}`,
            ...(clicked.answer.window ? { _window: clicked.answer.window } : {}),
        });
    };

    const doType = async ({ text, element, x, y, replace }, { raw = false } = {}) => {
        if (element || (Number.isFinite(x) && Number.isFinite(y))) {
            const aimed = await aim({ element, x, y });
            if (aimed.error) return aimed;
            const clicked = await clickAt(aimed.target);
            if (clicked.error) return clicked;
        } else {
            const shown = await front();
            if (shown.error) return shown;
        }
        if (replace) {
            // Select all: Command on a Mac, where Control+A goes to the start of the line.
            const cleared = await callFor('keys', { keys: platform === 'darwin' ? 'cmd+a' : 'ctrl+a' });
            if (!cleared.ok) return { error: explain(cleared) };
        }
        // A secret is filled in here, at the last moment. The model wrote
        // the reference; the transcript keeps the reference. Text that came
        // off the screen (a captcha's letters) is typed as it is: a page could
        // show a reference and have the secret typed into its own form.
        const filled = raw ? String(text ?? '') : state.resolveSecrets(String(text ?? ''));
        if (!filled) return { error: 'Nothing to type.' };
        // Short text at the pace, so it can be followed; long text (an
        // address, a paragraph) sped up to be done in a couple of seconds, as
        // far as the helper goes. The time allowed is reckoned at the speed
        // it will really type: reckoned at a speed it never reached, anything
        // over about 1,200 characters ran out of time partway through.
        const p = pace();
        const cps = Math.min(MAX_CPS, Math.max(p.cps, Math.ceil(filled.length / TYPE_SECONDS)));
        const answer = await callFor('type', {
            text: filled,
            cps,
            ...(p.batchType ? { batch: true } : {}),
        }, timeouts.typeBase + Math.ceil((filled.length / cps) * 1500));
        if (!answer.ok) return { error: explain(answer) };
        return { typed: `${answer.typed} characters`, ...(answer.window ? { _window: answer.window } : {}) };
    };

    /** The window keys go to: the one named, brought forward, or this agent's own. Null when it may, an error when not. */
    const keysTo = async (window) => {
        if (window) {
            const picked = await pickWindow(window);
            if (picked.error) return picked;
            const denied = await consent(picked.window);
            if (denied) return { error: denied };
            const focused = await callFor('focus', { hwnd: picked.window.hwnd });
            if (!focused.ok) return { error: explain(focused) };
            return null;
        }
        const shown = await front();
        return shown.error ? shown : null;
    };

    const doKeys = async ({ keys, window, repeat }) => {
        if (!keys) return { error: 'Name the keys, like "ctrl+s" or "enter".' };
        const refused = await keysTo(window);
        if (refused) return refused;
        const p = pace();
        const answer = await callFor('keys', {
            keys,
            repeat,
            holdMs: p.keyHold,
            gapMs: p.keyGap,
            afterMs: p.keyAfter,
        });
        if (!answer.ok) return { error: explain(answer) };
        return { pressed: keys, ...(answer.window ? { _window: answer.window } : {}) };
    };

    /** Keys held down for a while and let go: a game's controls, a key that does something only while it is down. */
    const doHold = async ({ keys, seconds, window }) => {
        if (!windowsOnly()) return { error: WINDOWS_ONLY };
        if (!keys) return { error: 'Name the keys to hold, like "shift" or "right".' };
        const hold = Math.round(Math.min(10, Math.max(0.1, Number(seconds) || 1)) * 1000);
        const refused = await keysTo(window);
        if (refused) return refused;
        const answer = await callFor('keys', { keys, hold }, hold + 15000);
        if (!answer.ok) return { error: explain(answer) };
        return { held: `${keys} for ${hold / 1000}s` };
    };

    /**
     * The cursor rested on a control, without a click, for a moment: what
     * only shows under a pointer (a tooltip, a menu that opens on hover, a
     * row's own buttons) has time to show.
     */
    const doHover = async ({ element, x, y, seconds }) => {
        if (!windowsOnly()) return { error: WINDOWS_ONLY };
        const aimed = await aim({ element, x, y });
        if (aimed.error) return aimed;
        const answer = await callFor('move', { x: aimed.target.x, y: aimed.target.y, rect: aimed.target.rect, glide: pace().glide });
        if (!answer.ok) return { error: explain(answer) };
        const dwell = Math.min(10, Math.max(0, Number(seconds ?? 0.8)));
        if (dwell > 0) await new Promise(resolve => setTimeout(resolve, dwell * 1000));
        return settled(answer, { hovered: element ? `element ${element}` : `${x},${y}` });
    };

    /**
     * A mouse button pressed and kept down, or let go: a press held while
     * something else happens, or a gesture made in parts. Pressing needs a
     * place; letting go happens where the cursor is unless given one. The
     * helper lets go of anything still down when the turn ends.
     */
    const doMouse = async ({ action, button = 'left', element, x, y }) => {
        if (!windowsOnly()) return { error: WINDOWS_ONLY };
        if (action !== 'down' && action !== 'up') return { error: 'Say down or up.' };
        const placed = element || (Number.isFinite(x) && Number.isFinite(y));
        if (action === 'down' && !placed) return { error: 'Say where to press: an element, or x and y in your latest screenshot.' };
        let target = null;
        if (placed) {
            const aimed = await aim({ element, x, y });
            if (aimed.error) return aimed;
            target = aimed.target;
        }
        const answer = await callFor('button', {
            down: action === 'down',
            button,
            ...(target ? { x: target.x, y: target.y, rect: target.rect } : {}),
            glide: pace().glide,
        });
        if (!answer.ok) return { error: explain(answer) };
        const where = target ? ` at ${element ? `element ${element}` : `${x},${y}`}` : '';
        return settled(answer, action === 'down' ? { pressed: `the ${button} button${where}, held down` } : { released: `the ${button} button${where}` });
    };

    const doScroll = async ({ element, x, y, direction, amount, toEnd, seconds }) => {
        if (!direction) return { error: 'Say which way to scroll.' };
        if (toEnd && !windowsOnly()) return { error: WINDOWS_ONLY };
        let target;
        if (element || (Number.isFinite(x) && Number.isFinite(y))) {
            const aimed = await aim({ element, x, y });
            if (aimed.error) return aimed;
            target = aimed.target;
        } else {
            const shown = await front();
            if (shown.error) return shown;
            const w = shown.window;
            target = { x: Math.round(w.x + w.width / 2), y: Math.round(w.y + w.height / 2), window: w };
        }
        if (toEnd) return scrollToEnd(target, { direction, amount, seconds });
        const p = pace();
        const answer = await callFor('scroll', {
            x: target.x,
            y: target.y,
            rect: target.rect,
            direction,
            amount,
            glide: p.glide,
            gap: p.scrollGap,
            afterMs: p.scrollAfter,
        });
        if (!answer.ok) return { error: explain(answer) };
        return settled(answer, { scrolled: `${direction} ${amount || 3}`, ...(answer.window ? { _window: answer.window } : {}) });
    };

    /** Whether a round of scrolling to the end brought anything: the helper's watch, asked a slice at a time. */
    const watchRound = async (hwnd) => {
        let fresh = true;
        for (let slice = 0; slice < 100; slice += 1) {
            const answer = await callFor('settle', { hwnd: hwnd || 0, from: 'action', ...SCROLL_ROUND, slice: WATCH_SLICE, fresh }, WATCH_SLICE + 5000);
            fresh = false;
            if (!answer.ok || answer.done) return answer;
        }
        return null;
    };

    /**
     * Scrolling on to the end of a list, a feed or a page in one go: until
     * the view no longer moves and nothing more loads in. Each round scrolls
     * a long way and waits for the window to hold still. A round that moves
     * nothing waits a moment longer for the list to grow, as a feed or a
     * catalog does near its end, and when nothing comes, that is the end.
     * Nothing moved but something changed anyway, three rounds running, is
     * an animation where the list ends, not more of it. On foodpanda this
     * loaded the whole list in 9 s, where End and a pause, eight times over,
     * took 23 s and loaded nothing.
     */
    const scrollToEnd = async (target, { direction, amount, seconds }) => {
        const limit = Math.min(60, Math.max(1, Number(seconds) || 20)) * 1000;
        const started = Date.now();
        const hwnd = target.window?.hwnd || homes.get(state.id)?.hwnd || 0;
        let rounds = 0;
        let restless = 0;
        const said = () => `${direction} ${rounds} time${rounds === 1 ? '' : 's'}`;
        for (;;) {
            if (halted.has(state.id)) return { error: STOPPED };
            const answer = await callFor('scroll', {
                x: target.x,
                y: target.y,
                ...(rounds === 0 && target.rect ? { rect: target.rect } : {}),
                direction,
                amount: amount || 25,
                gap: 15,
                watch: true,
                glide: pace().glide,
            });
            if (!answer.ok) {
                const error = explain(answer);
                return { error: rounds ? `${error} It had scrolled ${said()} before that.` : error };
            }
            rounds += 1;
            const after = await watchRound(hwnd);
            if (!after?.ok) return { scrolled: said() };
            if (!after.changed) return { scrolled: `${said()}, to the end: nothing moved and nothing more loaded` };
            restless = after.changedAt > 150 ? restless + 1 : 0;
            if (restless >= 3) return { scrolled: `${said()}: it stopped moving, though something there keeps changing` };
            if (Date.now() - started >= limit) {
                return { scrolled: `${said()} in ${Math.round(limit / 1000)}s and was still going: there may be more` };
            }
        }
    };

    const doDrag = async ({ fromElement, fromX, fromY, toElement, toX, toY, path }) => {
        if (Array.isArray(path) && path.length) return dragThrough(path);
        const from = await aim({ element: fromElement, x: fromX, y: fromY });
        if (from.error) return from;
        const to = await aim({ element: toElement, x: toX, y: toY });
        if (to.error) return to;
        const answer = await callFor('drag', {
            x: from.target.x,
            y: from.target.y,
            toX: to.target.x,
            toY: to.target.y,
            glide: pace().glide,
        });
        if (!answer.ok) return { error: explain(answer) };
        return settled(answer, { dragged: true });
    };

    /**
     * A drag through every point of a path, in the latest screenshot's
     * pixels: a shape drawn, a signature, a slider dragged one way and back.
     * The window it starts in is aimed at, and asked about, like any click.
     */
    const dragThrough = async (path) => {
        if (!windowsOnly()) return { error: WINDOWS_ONLY };
        if (path.length < 2) return { error: 'A path needs two points at least.' };
        const first = await aim({ x: path[0].x, y: path[0].y });
        if (first.error) return first;
        const points = [];
        for (const point of path) {
            const at = toScreen(point.x, point.y);
            if (at.error) return at;
            points.push([at.x, at.y]);
        }
        const answer = await callFor('drag', { path: points, glide: pace().glide }, 30000);
        if (!answer.ok) return { error: explain(answer) };
        return settled(answer, { dragged: `through ${points.length} points` });
    };

    /**
     * Until something shows up, or with gone, until it has gone (a spinner,
     * "Loading…", a progress dialog). Searched without renumbering anything,
     * so the numbers the agent holds, and the steps after this one, stay good.
     */
    const doWait = async ({ text, role, window, seconds, timeout, gone }) => {
        if (!text) return { error: 'Say what to wait for.' };
        const picked = await pickWindow(window);
        if (picked.error) return picked;
        const denied = await consent(picked.window);
        if (denied) return { error: denied };
        const limit = Math.min(60, Math.max(1, seconds || timeout || 10));
        const deadline = Date.now() + limit * 1000;
        do {
            const answer = await callFor('tree', { hwnd: picked.window.hwnd, find: String(text), role: role || '' }, 45000);
            if (!answer.ok) return { error: explain(answer) };
            if (gone && !answer.found) return { gone: `nothing matching "${text}" is there now`, window: picked.window };
            if (!gone && answer.found) return { found: `${answer.found.r} "${answer.found.n}"`, window: picked.window };
            await new Promise(resolve => setTimeout(resolve, 400));
        } while (Date.now() < deadline);
        const span = `${limit} second${limit === 1 ? '' : 's'}`;
        return {
            error: gone
                ? `"${text}" was still there after ${span}.`
                : `Nothing matching "${text}" appeared within ${span}.`,
        };
    };

    const doPause = async ({ seconds }) => {
        const wait = Math.min(30, Math.max(0.1, Number(seconds) || 1));
        await new Promise(resolve => setTimeout(resolve, wait * 1000));
        return { paused: `${wait}s` };
    };

    const STEPS = {
        click: doClick,
        type: doType,
        keys: doKeys,
        scroll: doScroll,
        drag: doDrag,
        wait_for: doWait,
        pause: doPause,
        hover: doHover,
        mouse_down: step => doMouse({ ...step, action: 'down' }),
        mouse_up: step => doMouse({ ...step, action: 'up' }),
        hold_key: doHold,
    };

    /* ---------------------------------------------------------------- *
     * Captchas. The helper finds a widget by the address of its frame and
     * says what its checkbox and challenge show; captcha.js asks the user's
     * service what a picture needs; this does the rest with the real mouse.
     * ---------------------------------------------------------------- */

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const between = ([low, high]) => low + Math.random() * (high - low);

    /** Esc, or a hand on the mouse, heard between the steps of a long job. */
    const stopped = () => {
        const code = drivers.get(state.id)?.pausedBy;
        return code ? PAUSED[code] : '';
    };

    const CAPTCHA_NAMES = { recaptcha: 'reCAPTCHA', hcaptcha: 'hCaptcha', turnstile: 'Cloudflare check', arkose: 'Arkose puzzle' };
    const named = widget => CAPTCHA_NAMES[widget?.kind] || 'captcha';

    const scanCaptchas = async (window) => {
        const answer = await callFor('captcha', { hwnd: window.hwnd }, 45000);
        if (!answer.ok) return { error: explain(answer) };
        return { widgets: answer.widgets || [], images: answer.images || [] };
    };

    /** Where a captcha stands, from one scan: a challenge open, a box to tick, passed, quiet, or nothing to answer. */
    const judge = (scan) => {
        const widgets = scan.widgets || [];
        const challenge = widgets.find(widget => widget.visible && widget.part === 'challenge');
        if (challenge) return { stage: 'challenge', widget: challenge };
        const boxes = widgets.filter(widget => widget.part === 'checkbox');
        const open = boxes.find(widget => widget.visible && widget.checkbox && widget.checkbox.visible !== false
            && widget.checkbox.state !== 'checked');
        if (open) return { stage: 'checkbox', widget: open };
        const ticked = boxes.find(widget => widget.checkbox?.state === 'checked');
        if (ticked) return { stage: 'passed', widget: ticked };
        // Turnstile shows no box while it checks, and none once it has passed.
        const quiet = boxes.find(widget => widget.visible && widget.kind === 'turnstile');
        if (quiet) return { stage: 'quiet', widget: quiet };
        return { stage: 'none' };
    };

    /**
     * Somewhere on a box a person might press, not its exact middle. A wide
     * one is a label with the square at its left end (Turnstile's), so the
     * square is what is aimed at.
     */
    const pointIn = ([x, y, width, height]) => {
        const square = width > height * 2.5;
        const spanX = square ? height : width;
        const middleX = square ? x + height / 2 : x + width / 2;
        const wobble = size => ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * size * 0.36;
        return { x: Math.round(middleX + wobble(spanX)), y: Math.round(y + height / 2 + wobble(height)) };
    };

    /** A press the way a hand makes one: the helper's natural reach, never faster than a person would. */
    const pressAt = async ({ x, y }, rect) => {
        const answer = await callFor('click', {
            x, y, ...(rect ? { rect } : {}), natural: true, glide: Math.max(420, pace().glide), settle: 80,
        });
        return answer.ok ? {} : { error: explain(answer) };
    };

    /** An element from the scan, aimed at afresh; where the scan saw it, if its frame was redrawn since. */
    const pressElement = async (id, rect) => {
        const target = await callFor('target', { element: id });
        let box = rect;
        if (target.ok) {
            const refused = await consent(target.window);
            if (refused) return { error: refused };
            box = target.rect || rect;
        } else if (!['gone', 'unknown-element'].includes(target.code) || !rect) {
            return { error: explain(target) };
        }
        return pressAt(pointIn(box), box);
    };

    /** A picture of part of the screen for a service: Acestes kept out of it, as for a screenshot. */
    const grab = async (region) => {
        hooks.hideFromCapture(true);
        await sleep(60);
        let answer;
        try {
            answer = await callFor('capture', { region, ...IMAGE, format: 'jpeg' }, 20000);
        } finally {
            hooks.hideFromCapture(false);
        }
        return answer.ok ? answer : { error: explain(answer) };
    };

    /** Corners in the latest screenshot, as a region of the screen. */
    const cornersToRegion = ({ x0, y0, x1, y1 }) => {
        const frame = frames.get(state.id);
        if (!frame) return { error: 'x0, y0, x1 and y1 are pixels of a screenshot. Take one first.' };
        const left = Math.max(0, Math.min(x0, x1));
        const top = Math.max(0, Math.min(y0, y1));
        const right = Math.min(frame.width, Math.max(x0, x1));
        const bottom = Math.min(frame.height, Math.max(y0, y1));
        if (right - left < 8 || bottom - top < 8) return { error: 'That region is too small, or outside your latest screenshot.' };
        return {
            region: [
                frame.region[0] + Math.round(left / frame.scale),
                frame.region[1] + Math.round(top / frame.scale),
                Math.round((right - left) / frame.scale),
                Math.round((bottom - top) / frame.scale),
            ],
        };
    };

    const hasCorners = input => ['x0', 'y0', 'x1', 'y1'].every(key => Number.isFinite(input[key]));

    /** A service's points on a picture, as points on the screen, dropping any outside it. */
    const onScreen = (points, shot) => points
        .filter(point => point.x >= 0 && point.y >= 0 && point.x < shot.width && point.y < shot.height)
        .map(point => ({ x: shot.region[0] + Math.round(point.x / shot.scale), y: shot.region[1] + Math.round(point.y / shot.scale) }));

    const took = (solver, solved) => `${solver.label} answered in ${solved.seconds}s${solved.cost ? ` for $${solved.cost}` : ''}`;

    /** Each point pressed in turn, with a person's pause between. */
    const pressAll = async (points) => {
        for (const [index, point] of points.entries()) {
            const stop = stopped();
            if (stop) return { error: stop };
            const pressed = await pressAt(point);
            if (pressed.error) return pressed;
            if (index < points.length - 1) await sleep(between(captchaTiming.tiles));
        }
        return {};
    };

    // What a challenge's own button to send the answer is called, in the
    // languages a browser is likeliest to be in. reCAPTCHA and hCaptcha are
    // found by the id and the class they give it, before any of these. The
    // same button reads Skip until something is chosen, so Skip is kept apart:
    // pressing it after an answer means the answer never landed.
    const SEND = /verif|submit|next|confirm|done|continue|avanti|conferma|invia|weiter|bestätig|suivant|valider|siguiente|verificar|próximo|enviar|далее|проверить|确认|验证|下一/i;
    const SKIP = /skip|salta|überspringen|passer|omitir|saltar|pular|пропустить|跳过/i;
    const VERIFY = new RegExp(`${SEND.source}|${SKIP.source}`, 'i');
    const REFRESH = /refresh|reload|new challenge|aggiorna|ricarica|nuova sfida|neu laden|aktualisier|actualiser|nouveau|actualizar|recargar|atualizar|обнов|刷新|换一/i;

    const usable = widget => (widget.buttons || []).filter(button => button.visible !== false && button.enabled !== false);

    const verifyButton = (widget) => {
        const buttons = usable(widget);
        return buttons.find(button => button.aid === 'recaptcha-verify-button')
            || buttons.find(button => /\bbutton-submit\b/.test(button.cls || ''))
            || buttons.find(button => VERIFY.test(button.name || ''));
    };

    const refreshButton = (widget) => {
        const buttons = usable(widget);
        return buttons.find(button => button.aid === 'recaptcha-reload-button')
            || buttons.find(button => /\brefresh\b/.test(button.cls || ''))
            || buttons.find(button => REFRESH.test(button.name || ''));
    };

    /** A button that, as it reads now, would throw the challenge away rather than send an answer. */
    const onlySkips = button => Boolean(button) && SKIP.test(button.name || '') && !SEND.test(button.name || '');

    // What kind of puzzle a round is, from its own words. hCaptcha deals a
    // different one each round: a grid, a point on one picture, a piece to
    // drag into place, now and then a shape to draw around. The drag words
    // count only where a sentence starts ("Drag the…", "Sposta la…"), so a
    // grid asking for "things that can move" stays a grid.
    const DRAG_START = /(?:^|[.!?:]\s+)(?:please\s+|per favore\s+|bitte\s+)?(?:drag|move|slide|sposta|trascina|fai scorrere|zieh|verschieb|schieb|fais glisser|glisse|déplace|arrastra|mueve|desliza|arraste|mova|deslize|перетащ|перемест|передвин|拖|移动|滑动)/i;
    const AREA = /\b(?:draw|trace|outline|circle around)\b|disegna|traccia|contorna|zeichne|umrand|dessine|entoure|dibuja|rodea|desenhe|нарисуй|обвед|画出|圈出/i;

    const puzzleKind = (widget) => {
        const words = String(widget.text || '').slice(0, 300);
        if (DRAG_START.test(words)) return 'drag';
        if (AREA.test(words)) return 'area';
        return 'click';
    };

    /** Drags from each first point to the point after it, with a person's pause between. */
    const dragAll = async (pairs) => {
        for (const [index, [from, to]] of pairs.entries()) {
            const stop = stopped();
            if (stop) return { error: stop };
            const answer = await callFor('drag', { x: from.x, y: from.y, toX: to.x, toY: to.y, glide: Math.max(500, pace().glide) });
            if (!answer.ok) return { error: explain(answer) };
            if (index < pairs.length - 1) await sleep(between(captchaTiming.tiles));
        }
        return {};
    };

    /** Throws the round away for a new one, which costs nothing. */
    const refreshRound = async (widget, why) => {
        const refresh = refreshButton(widget);
        if (!refresh) return { note: `${why} There was no button for a new one.`, stuck: true };
        const pressed = await pressElement(refresh.id, refresh.rect);
        if (pressed.error) return pressed;
        return { note: `${why} Pressed "${refresh.name || 'Refresh'}" for a new one.`, refreshed: true };
    };

    /** The challenge as it stands now, rescanned, or null once it has closed. */
    const challengeNow = async (window, kind) => {
        const scan = await scanCaptchas(window);
        if (scan.error) return scan;
        return { widget: scan.widgets.find(widget => widget.visible && widget.part === 'challenge' && widget.kind === kind) || null };
    };

    /**
     * One round of an image challenge. Its words say what kind of puzzle it
     * is; a click puzzle's picture goes to the service for where to click, a
     * drag puzzle's for where each piece starts and where it goes, and one
     * this cannot answer is swapped for a new one without paying for it.
     * Then the challenge is read again: if its button still reads Skip after
     * an answer, the answer did not land, and the round is refreshed rather
     * than skipped. A place on one of the challenge's own buttons is left
     * alone: pressing Verify is this code's call.
     */
    const solveChallenge = async (window, widget, solver) => {
        const focused = await callFor('focus', { hwnd: window.hwnd });
        if (!focused.ok) return { error: explain(focused) };
        const kind = puzzleKind(widget);
        if (kind === 'area') return refreshRound(widget, 'This round asked for a shape drawn around something, which cannot be answered yet.');

        const shot = await grab(widget.rect);
        if (shot.error) return shot;
        const words = String(widget.text || '').slice(0, 240);
        const asked = `Follow the instruction at the top of the picture${words ? ` ("${words}")` : ''}. `;
        const comment = kind === 'drag'
            ? `${asked}This is a DRAG puzzle. Click exactly two points for each piece that must move: first the middle `
                + 'of the piece, then the middle of the place it must be dropped. Usually only one piece moves. Do not click any button.'
            : `${asked}Click the middle of every image or object that matches, once each. Do not click any button.`;
        const solved = await captcha.solve({
            service: solver.id, key: solver.key, kind: 'points', image: shot.data, comment,
            fetch: hooks.fetch, timing: captchaTiming.solver, stopped,
        });
        if (solved.error) return solved;
        const cost = Number(solved.cost) || 0;
        const buttons = (widget.buttons || []).filter(button => Array.isArray(button.rect) && button.rect[2] > 0);
        const onButton = point => buttons.some(({ rect: [bx, by, bw, bh] }) => point.x >= bx && point.x <= bx + bw && point.y >= by && point.y <= by + bh);
        const points = onScreen(solved.points, shot).filter(point => !onButton(point));

        let did;
        if (kind === 'drag') {
            const pairs = [];
            for (let i = 0; i + 1 < points.length; i += 2) pairs.push([points[i], points[i + 1]]);
            if (!pairs.length) {
                const again = await refreshRound(widget, `${took(solver, solved)} with ${points.length} point${points.length === 1 ? '' : 's'}, not a piece and a place for a drag puzzle.`);
                return { ...again, cost };
            }
            const dragged = await dragAll(pairs);
            if (dragged.error) return dragged;
            did = `dragged ${pairs.length} piece${pairs.length === 1 ? '' : 's'}`;
        } else {
            const pressed = await pressAll(points);
            if (pressed.error) return pressed;
            did = `pressed ${points.length} place${points.length === 1 ? '' : 's'}`;
        }
        // Some grids fade new pictures in where the chosen ones were, and the
        // button only changes from Skip once the page has taken the answer.
        await sleep(captchaTiming.refill);
        const now = await challengeNow(window, widget.kind);
        if (now.error) return now;
        const head = `${took(solver, solved)} for a ${kind} puzzle: ${did}`;
        if (!now.widget) return { note: `${head}, and the challenge closed.`, cost };
        const verify = verifyButton(now.widget);
        if (points.length && onlySkips(verify)) {
            const again = await refreshRound(now.widget, `${head}, but the button still read "${verify.name}", so the answer did not land.`);
            return { ...again, cost };
        }
        if (verify) {
            const sent = await pressElement(verify.id, verify.rect);
            if (sent.error) return sent;
        }
        return {
            note: `${head}${verify ? `, then "${verify.name || 'Verify'}".` : ', and found no Verify button to press.'}`,
            cost,
        };
    };

    /** Scans again until the widget moves on from `stage`, or patience runs out. */
    const settleFrom = async (window, stage, patience = captchaTiming.patience) => {
        const deadline = Date.now() + patience;
        let scan;
        do {
            await sleep(captchaTiming.settle);
            const stop = stopped();
            if (stop) return { error: stop };
            scan = await scanCaptchas(window);
            if (scan.error || judge(scan).stage !== stage) return scan;
        } while (Date.now() < deadline);
        return scan;
    };

    /**
     * Find the captcha and see it through: tick its box, and while an image
     * challenge is open, answer it round by round. Stops when it passes, when
     * it needs something only the user has, or after `rounds`.
     */
    const autoCaptcha = async (window, { service, rounds, budget }) => {
        const done = [];
        const failWith = message => ({ error: done.length ? `${message} Before that: ${done.join(' ')}` : message });
        const finish = async (solved, what) => ({ solved, what, ...(done.length ? { done } : {}), ...(await look(window)) });

        let scan = await scanCaptchas(window);
        if (scan.error) return scan;
        if (!scan.widgets.length) {
            const picture = scan.images.find(image => image.visible);
            if (picture) {
                return {
                    error: `The captcha here is a picture ("${picture.name}"). Call solve_captcha again with into: the field `
                        + 'its answer goes in, by its number from read_screen.',
                };
            }
            return {
                error: 'No captcha was found in this window. If one is on screen that this does not know, take a screenshot '
                    + 'and call solve_captcha with its corners (x0, y0, x1, y1) and what it asks (instruction).',
            };
        }

        let solver = null;
        let acted = false;
        let spent = 0;
        let stuck = 0;
        const cap = Math.min(1, Math.max(0.001, Number(budget) || 0.02));
        const limit = Math.min(10, Math.max(1, rounds || 6));
        for (let round = 0; round < limit; round++) {
            const stop = stopped();
            if (stop) return failWith(stop);
            const now = judge(scan);

            if (now.stage === 'passed') return finish(true, `The ${named(now.widget)} is ticked: it passed.`);

            if (now.stage === 'none') {
                if (acted) return finish(true, 'The captcha went away once it was answered, which is how it shows it passed.');
                const kinds = [...new Set(scan.widgets.map(named))].join(' and ');
                return finish(false, `There is a ${kinds} on the page, but nothing to answer yet. An invisible one comes up `
                    + 'only when the form is sent: send it, and call solve_captcha again if a challenge appears.');
            }

            if (now.stage === 'checkbox') {
                const box = now.widget.checkbox;
                const pressed = await pressElement(box.id, box.rect);
                if (pressed.error) return failWith(pressed.error);
                done.push(`Ticked the ${named(now.widget)} checkbox.`);
                acted = true;
                scan = await settleFrom(window, 'checkbox');
                if (scan.error) return failWith(scan.error);
                continue;
            }

            if (now.stage === 'quiet') {
                const later = await settleFrom(window, 'quiet', captchaTiming.quiet);
                if (later.error) return failWith(later.error);
                if (judge(later).stage === 'quiet') {
                    const says = String(later.widgets.find(widget => widget.kind === 'turnstile')?.text || '').trim().slice(0, 200);
                    return finish(true, 'The Cloudflare check shows no checkbox, which is how it looks once it has passed'
                        + `${says ? `. It says: "${says}"` : ''}. Check that the page carried on.`);
                }
                scan = later;
                continue;
            }

            // An image challenge is open.
            if (now.widget.kind === 'arkose') {
                return finish(false, 'This is an Arkose (FunCaptcha) puzzle, which this cannot answer yet. Ask the user to '
                    + 'solve it with ask_user, then carry on.');
            }
            if (!solver) {
                solver = captcha.pick({ resolve: state.resolveSecrets, kind: 'points', wanted: service });
                if (solver.error) {
                    return finish(false, `The ${named(now.widget)} opened an image challenge. ${solver.error} Until then, `
                        + 'ask the user with ask_user to solve it on screen, then carry on.');
                }
            }
            if (spent >= cap) {
                return finish(false, `Stopped at the spending cap: $${spent.toFixed(4)} of $${cap} on this captcha. Ask the user `
                    + 'with ask_user to solve it on screen, or call solve_captcha again with a higher budget if they say so.');
            }
            const answered = await solveChallenge(window, now.widget, solver);
            if (answered.error) return failWith(answered.error);
            spent += answered.cost || 0;
            done.push(answered.note);
            acted = true;
            if (answered.stuck && ++stuck >= 2) {
                return finish(false, 'The challenge keeps dealing puzzles this cannot answer, and has no button for a new one. '
                    + 'Ask the user to solve it with ask_user.');
            }
            await sleep(captchaTiming.afterVerify);
            scan = await scanCaptchas(window);
            if (scan.error) return failWith(scan.error);
        }
        return finish(false, `Still not through after ${limit} rounds ($${spent.toFixed(4)} spent). Ask the user to finish it with ask_user.`);
    };

    /** A picture of text: the service reads it, and what it read is typed into the field, as it is. */
    const textCaptcha = async (window, input) => {
        let region;
        if (input.element) {
            const target = await callFor('target', { element: input.element });
            if (!target.ok) return { error: explain(target) };
            region = target.rect;
            if (!region) return { error: `Element ${input.element} has no place on screen.` };
        } else if (hasCorners(input)) {
            const place = cornersToRegion(input);
            if (place.error) return place;
            region = place.region;
        } else {
            const scan = await scanCaptchas(window);
            if (scan.error) return scan;
            const picture = scan.images.find(image => image.visible);
            if (!picture) {
                return { error: 'No captcha picture was found by itself. Take a screenshot and give its corners (x0, y0, x1, y1).' };
            }
            region = picture.rect;
        }
        const solver = captcha.pick({ resolve: state.resolveSecrets, kind: 'text', wanted: input.service });
        if (solver.error) return { error: `${solver.error} Until then, ask the user what the picture says with ask_user.` };
        const focused = await callFor('focus', { hwnd: window.hwnd });
        if (!focused.ok) return { error: explain(focused) };
        const shot = await grab(region);
        if (shot.error) return shot;
        const solved = await captcha.solve({
            service: solver.id, key: solver.key, kind: 'text', image: shot.data, comment: input.instruction || '',
            fetch: hooks.fetch, timing: captchaTiming.solver, stopped,
        });
        if (solved.error) return solved;
        const typed = await doType({ text: solved.text, element: input.into, replace: true }, { raw: true });
        if (typed.error) return typed;
        return {
            solved: true,
            what: `${took(solver, solved)}, reading "${solved.text}", which was typed into element ${input.into}. Send the form to finish.`,
            ...(await look(window)),
        };
    };

    /** Any other puzzle that asks for clicks: its corners in the screenshot, and what it asks. */
    const regionCaptcha = async (window, input) => {
        const place = cornersToRegion(input);
        if (place.error) return place;
        const solver = captcha.pick({ resolve: state.resolveSecrets, kind: 'points', wanted: input.service });
        if (solver.error) return { error: `${solver.error} Until then, ask the user to solve it with ask_user.` };
        const focused = await callFor('focus', { hwnd: window.hwnd });
        if (!focused.ok) return { error: explain(focused) };
        const shot = await grab(place.region);
        if (shot.error) return shot;
        const solved = await captcha.solve({
            service: solver.id, key: solver.key, kind: 'points', image: shot.data,
            comment: input.instruction || 'Do what the picture asks: click where it says, in the order it says.',
            fetch: hooks.fetch, timing: captchaTiming.solver, stopped,
        });
        if (solved.error) return solved;
        const points = onScreen(solved.points, shot);
        if (!points.length) return { error: `${solver.label} sent back no place to click.` };
        const pressed = await pressAll(points);
        if (pressed.error) return pressed;
        return {
            solved: 'clicked',
            what: `${took(solver, solved)}: pressed ${points.length} place${points.length === 1 ? '' : 's'}. Press the puzzle's `
                + 'own Verify or Submit if it has one, and check that it passed.',
            ...(await look(window)),
        };
    };

    /**
     * An action as a tool: take the mouse, do it, look, and give the mouse
     * back. Held for the action alone, so another agent's action can come
     * next while this one's model thinks about the result.
     */
    const act = (step, does) => async (input = {}) => {
        const refused = await begin();
        if (refused) return { error: refused };
        const done = await withMouse(async () => {
            // Stopped while it waited for another agent's action to finish.
            if (halted.has(state.id)) return { result: { error: STOPPED } };
            const result = await step(input);
            const win = result?._window || null;
            if (result && '_window' in result) delete result._window;
            if (result.error) {
                tell(does, input, result);
                return { result };
            }
            await remember(win);
            tell(does, input, result);
            if (input.read === false) return { result };
            if (!pictured()) return { result, later: true };
            await settle();
            return { result: { ...result, ...(await look()) } };
        });
        if (!done.later) return done.result;
        // Waiting for the window to settle and reading it move nothing and
        // need nothing on top, so they happen after the mouse is handed on:
        // the next agent's action starts while this one's window settles.
        await settle();
        return { ...done.result, ...(await look()) };
    };

    /**
     * A hover as a tool: the look is taken with the mouse still held, since
     * what a hover shows goes again when another agent moves the cursor away.
     */
    const hoverTool = async (input = {}) => {
        const refused = await begin();
        if (refused) return { error: refused };
        return withMouse(async () => {
            if (halted.has(state.id)) return { error: STOPPED };
            const result = await doHover(input);
            if (result.error) {
                tell('hover', input, result);
                return result;
            }
            await remember();
            tell('hover', input, result);
            if (input.read === false) return result;
            await settle();
            return { ...result, ...(await look()) };
        });
    };

    /**
     * Whether the look after an action will be a picture. A picture is of
     * the screen as it is, so it is taken while the mouse is still held,
     * before anyone else brings their own window forward.
     */
    const pictured = () => {
        const frame = frames.get(state.id);
        const home = homes.get(state.id);
        return frame?.mode === 'image' && state.canSee() && (frame.screen || frame.hwnd === home?.hwnd);
    };

    /** The look at the end of a batch, held for a picture and not for a read. */
    const lookAfter = (options = {}) => (pictured() ? withMouse(() => look(null, options)) : look(null, options));

    /** An action that is not one of the steps (opening, pictures, a captcha), with the mouse held throughout. */
    const held = work => async (input = {}) => {
        const refused = await begin();
        if (refused) return { error: refused };
        return withMouse(async () => {
            if (halted.has(state.id)) return { error: STOPPED };
            const result = await work(input);
            const win = result?._window || null;
            if (result && '_window' in result) delete result._window;
            if (!result.error) await remember(win);
            return result;
        });
    };

    return {
        async windows() {
            const refused = allowed();
            if (refused) return { error: refused };
            const listed = await listWindows();
            if (listed.error) return listed;
            return {
                windows: listed.windows.map(window => ({
                    id: window.hwnd,
                    title: window.title,
                    app: window.process,
                    ...(window.foreground ? { front: true } : {}),
                    ...(window.minimized ? { minimized: true } : {}),
                    ...(window.elevated ? { elevated: true } : {}),
                })),
                note: 'Acestes itself is not listed: it is not yours to control.',
            };
        },

        open: held(async ({ app, args = '' }) => {
            const answer = await callFor('launch', { target: app, args }, 30000);
            if (!answer.ok) return { error: explain(answer) };
            // Approving the launch is not approving what it opened. An app
            // that restores its last session (Notepad, Office, an IDE) comes
            // up holding the user's own work, and the question names that
            // window by its title so they can see what they are saying yes to.
            const denied = await consent(answer.window);
            // Looked at before it is told: a browser is filed by the page it
            // opened on, which only the read says.
            const after = denied ? {} : await look(answer.window);
            if (!denied) tell('open', {}, {}, answer.window);
            return {
                window: brief(answer.window),
                ...(answer.note ? { note: answer.note } : {}),
                ...(denied ? { notAllowed: denied } : {}),
                check: 'Read what is in the window before typing into it: an app may reopen the user\'s own documents.',
                ...after,
            };
        }),

        async read({ window, under, maxElements, offscreen }) {
            const refused = allowed();
            if (refused) return { error: refused };
            let payload;
            let read = null;
            if (under) {
                payload = { under };
            } else {
                const picked = await pickWindow(window);
                if (picked.error) return picked;
                const denied = await consent(picked.window);
                if (denied) return { error: denied };
                payload = { hwnd: picked.window.hwnd };
                read = picked.window;
            }
            const limit = maxElements || 300;
            const answer = await callFor('tree', { ...payload, maxNodes: limit, offscreen: Boolean(offscreen) }, 45000);
            if (!answer.ok) {
                if (read) tell('read', {}, {}, read);
                return { error: explain(answer) };
            }
            // Reading the tree again is a sign of going back to it: the
            // actions after this hand back reads, not pictures.
            const frame = frames.get(state.id);
            if (frame) frame.mode = 'tree';
            // Always whole; and what the next action's changes are set against,
            // unless it was a read of only part of the window.
            const described = describe(answer, { full: true, partial: Boolean(under || offscreen), limit });
            // Told once it is read: which site a browser is on is in the read.
            if (read) tell('read', {}, {}, read);
            return described;
        },

        /** A picture of a window, brought to the front first, or of the monitor it is on. */
        screenshot: held(async ({ window, screen, marks }) => {
            if (!state.canSee()) {
                return { error: 'The runtime this agent is on cannot see images. Use read_screen and read_text, or switch to one that can (Claude Code, Codex).' };
            }
            const picked = await pickWindow(window);
            if (picked.error) return picked;
            const denied = await consent(picked.window);
            if (denied) return { error: denied };
            const focused = await callFor('focus', { hwnd: picked.window.hwnd });
            if (!focused.ok) return { error: explain(focused) };
            const targetWindow = focused.window || picked.window;
            const picture = await snap(targetWindow, { screen: Boolean(screen), marks: marks !== false, full: true });
            tell('read', {}, {}, targetWindow);
            return { ...picture, _window: targetWindow };
        }),

        /**
         * Windows put where they are wanted: side by side for two agents, or
         * two apps being worked between, quarters for four, one filling the
         * screen. Each window's app needs the user's say-so, like any other
         * control of it. Screenshots taken before are of windows that have
         * since moved, so pixel positions from them are refused until retaken.
         */
        arrange: held(async ({ windows: wanted = [] }) => {
            const placed = [];
            for (const entry of wanted) {
                const picked = await pickWindow(entry.window);
                if (picked.error) return { error: picked.error, ...(placed.length ? { placed } : {}) };
                const denied = await consent(picked.window);
                if (denied) return { error: denied, ...(placed.length ? { placed } : {}) };
                const answer = await callFor('place', {
                    hwnd: picked.window.hwnd,
                    slot: entry.place,
                    monitor: entry.monitor === undefined ? '' : String(entry.monitor),
                });
                if (!answer.ok) return { error: explain(answer), ...(placed.length ? { placed } : {}) };
                const [x, y, width, height] = answer.bounds;
                placed.push({ ...brief(answer.window), place: entry.place, at: `${x},${y} ${width}×${height}` });
            }
            return { placed };
        }),

        /**
         * A closer look at part of the latest screenshot, at the screen's own
         * resolution. The frame stays the screenshot's: x and y still mean
         * pixels of that, not of this.
         */
        async zoom({ x0, y0, x1, y1 }) {
            const refused = allowed();
            if (refused) return { error: refused };
            if (!state.canSee()) return { error: 'The runtime this agent is on cannot see images.' };
            const frame = frames.get(state.id);
            if (!frame) return { error: 'Take a screenshot first: zoom looks closer at part of it.' };
            const left = Math.max(0, Math.min(x0, x1));
            const top = Math.max(0, Math.min(y0, y1));
            const right = Math.min(frame.width, Math.max(x0, x1));
            const bottom = Math.min(frame.height, Math.max(y0, y1));
            if (right - left < 4 || bottom - top < 4) return { error: 'That region is too small, or outside the screenshot.' };
            const region = [
                frame.region[0] + Math.round(left / frame.scale),
                frame.region[1] + Math.round(top / frame.scale),
                Math.round((right - left) / frame.scale),
                Math.round((bottom - top) / frame.scale),
            ];
            hooks.hideFromCapture(true);
            await new Promise(resolve => setTimeout(resolve, 60));
            let answer;
            try {
                answer = await callFor('capture', { region, ...IMAGE }, 20000);
            } finally {
                hooks.hideFromCapture(false);
            }
            if (!answer.ok) return { error: explain(answer) };
            return {
                zoomed: `(${left}, ${top}) to (${right}, ${bottom}) of your screenshot, at ${answer.width}×${answer.height}`,
                note: 'x and y for click, scroll and drag are still pixels of the full screenshot, not of this.',
                image: { mediaType: answer.mediaType, data: answer.data },
            };
        },

        /** The whole text of an element or a window, a page at a time. */
        async text({ element, window, offset = 0 }) {
            const refused = allowed();
            if (refused) return { error: refused };
            let payload;
            if (element) {
                payload = { element };
            } else {
                const picked = await pickWindow(window);
                if (picked.error) return picked;
                const denied = await consent(picked.window);
                if (denied) return { error: denied };
                payload = { hwnd: picked.window.hwnd };
            }
            const answer = await callFor('text', payload, 45000);
            if (!answer.ok) return { error: explain(answer) };
            const whole = String(answer.text || '');
            const start = Math.max(0, Math.min(Number(offset) || 0, whole.length));
            const end = Math.min(whole.length, start + TEXT_PAGE);
            return {
                length: whole.length,
                ...(start > 0 ? { offset: start } : {}),
                ...(end < whole.length ? { nextOffset: end } : {}),
                text: whole.slice(start, end),
            };
        },

        click: act(doClick, 'click'),
        type: act(doType, 'type'),
        keys: act(doKeys, 'keys'),
        scroll: act(doScroll, 'scroll'),
        drag: act(doDrag, 'drag'),
        hover: hoverTool,
        mouse: act(doMouse, 'mouse'),
        hold: act(doHold, 'hold_key'),

        /**
         * What is on the clipboard: its text a page at a time, the files
         * copied, and whether it holds a picture. A copy a password manager
         * marked private is refused by the helper, whole.
         */
        async clipboard({ offset = 0 } = {}) {
            const refused = allowed();
            if (refused) return { error: refused };
            if (!windowsOnly()) return { error: WINDOWS_ONLY };
            const answer = await callFor('clipboard', {}, 15000);
            if (!answer.ok) return { error: explain(answer) };
            if (answer.private) {
                return { error: 'The clipboard holds a copy its app marked private, the way password managers mark theirs, so it is not read.' };
            }
            const has = typeof answer.text === 'string';
            const whole = has ? answer.text : '';
            const start = Math.max(0, Math.min(Number(offset) || 0, whole.length));
            const end = Math.min(whole.length, start + TEXT_PAGE);
            return {
                ...(has ? { length: whole.length, text: whole.slice(start, end) } : {}),
                ...(start > 0 ? { offset: start } : {}),
                ...(end < whole.length ? { nextOffset: end } : {}),
                ...(answer.files ? { files: answer.files } : {}),
                ...(answer.image ? { picture: 'There is a picture on the clipboard.' } : {}),
                ...(!has && !answer.files && !answer.image ? { empty: 'The clipboard holds nothing that can be read.' } : {}),
            };
        },

        async waitFor(input = {}) {
            const refused = allowed();
            if (refused) return { error: refused };
            const result = await doWait(input);
            tell('wait_for', input, result, result.window);
            if (result.error) return result;
            return { ...(input.gone ? { gone: result.gone } : { found: result.found }), ...(await look(result.window)) };
        },

        /**
         * Several actions in one turn, in order, stopping at the first that
         * fails. The numbers from the last read hold for all of them, since
         * nothing is read in between; the window is read once, at the end.
         * The mouse is taken per step, and not at all for a pause or a wait,
         * so another agent's steps can fall in between. Each step aims afresh
         * and typing goes back to this agent's own window, so they do not
         * trip over each other.
         */
        async steps({ steps = [] }) {
            const refused = await begin();
            if (refused) return { error: refused };
            const done = [];
            // A stop between steps ends the batch there: the rest of it would
            // otherwise go on moving the mouse after the user said stop.
            const stopped = () => ({
                error: done.length
                    ? `${STOPPED} The ${done.length} step${done.length === 1 ? '' : 's'} before it were done.`
                    : STOPPED,
            });
            for (const [index, step] of steps.entries()) {
                const run = STEPS[step?.do];
                if (!run) return { error: `Step ${index + 1}: there is no action "${step?.do}".` };
                if (halted.has(state.id)) return stopped();
                const idle = step.do === 'pause' || step.do === 'wait_for';
                const result = idle ? await run(step) : await withMouse(async () => {
                    if (halted.has(state.id)) return { halted: true };
                    const stepInput = (step.do === 'click' && index < steps.length - 1 && pace().fastCapture)
                        ? { ...step, skipUnder: true }
                        : step;
                    const outcome = await run(stepInput);
                    const win = outcome?._window || null;
                    if (outcome && '_window' in outcome) delete outcome._window;
                    if (!outcome.error) await remember(win);
                    return outcome;
                });
                if (result.halted) return stopped();
                if (step.do !== 'pause') tell(step.do, step, result, result.window);
                if (result.error) {
                    // The whole window, not what changed: a failed batch is
                    // planned again from what is there.
                    const after = await lookAfter({ full: true });
                    const screen = after.screen ? `\n\nThe window now:\n${after.screen.elements || after.screen.changes}` : (after.now ? `\n\n${after.now}` : '');
                    return {
                        error: `Step ${index + 1} of ${steps.length} (${step.do}) failed: ${result.error}`
                            + `${done.length ? ` The ${done.length} before it were done.` : ''}${screen}`,
                    };
                }
                done.push(`${index + 1}. ${Object.entries(result).filter(([key]) => key !== 'window').map(([key, value]) => `${key} ${value}`).join(', ')}`);
                // What a step set off has landed before the next one aims:
                // skip visual settle between type -> keys in turbo mode for instant form submission.
                if (!idle && index < steps.length - 1) {
                    const p = pace();
                    const nextStep = steps[index + 1];
                    if (p.fastCapture && step.do === 'type' && nextStep?.do === 'keys') {
                        await new Promise(resolve => setTimeout(resolve, 12));
                    } else {
                        await settle(p.settleBetween);
                    }
                }
            }
            await settle();
            return { done, ...(await lookAfter()) };
        },

        /**
         * A captcha seen through: found and answered by itself, a picture of
         * text read into a field (into), or any other click puzzle given by
         * its corners in the latest screenshot.
         */
        captcha: held(async (input = {}) => {
            const picked = await pickWindow(input.window);
            if (picked.error) return picked;
            const denied = await consent(picked.window);
            if (denied) return { error: denied };
            // A widget behind another window, or in a minimised one, is not on
            // screen to be seen or pressed.
            const focused = await callFor('focus', { hwnd: picked.window.hwnd });
            if (!focused.ok) return { error: explain(focused) };
            if (input.into) return textCaptcha(picked.window, input);
            if (hasCorners(input)) return regionCaptcha(picked.window, input);
            if (input.element) {
                return { error: 'element names the picture of a text captcha; say where its answer goes with into. For anything else, leave it out and the captcha is found by itself.' };
            }
            return autoCaptcha(picked.window, input);
        }),
    };
}

/** How much of a long text one answer carries. See tools.js, which pages the same way. */
const TEXT_PAGE = 30000;

/** The helper's nodes as the lines the agent reads, indented by depth. */
function formatTree(nodes = []) {
    return nodes.map((node) => {
        const pad = '  '.repeat(node.d || 0);
        if (node.offscreen) return `${pad}… ${node.offscreen} scrolled out of view`;
        if (node.more) return `${pad}… ${node.more} more`;
        return pad + lineOf(node);
    }).join('\n');
}

/** One control as the line the agent reads, without its indent. */
function lineOf(node) {
    let line = `[${node.id}] ${node.r}`;
    if (node.n) line += ` "${node.n}"`;
    if (node.v) line += ` = "${node.v}"`;
    if (node.len) line += ` (${node.len} characters; read_text ${node.id} for all)`;
    if (node.s) line += ` (${node.s})`;
    return line;
}

/** What a control was, in the parts of it that changed. */
function wasOf(before, after) {
    const parts = [];
    if (before.r !== after.r) parts.push(before.r);
    if (before.n !== after.n) parts.push(before.n ? `"${before.n}"` : 'unnamed');
    if (before.v !== after.v || before.len !== after.len) parts.push(before.v ? `= "${before.v}"` : 'empty');
    if (before.s !== after.s) parts.push(before.s ? `(${before.s})` : '(nothing marked)');
    return parts.join(' ');
}

/**
 * What changed in a window between two reads of it, in the words the agent
 * reads a window in: controls that appeared, indented as they nest; controls
 * whose name, value or state changed, with what they were; and those no
 * longer there. A control keeps its number from read to read on Windows,
 * which is what lets one read be set against the last. Null when so much
 * changed that the whole read says it better.
 */
function changesBetween(before, after, { truncated = false } = {}) {
    const listed = nodes => nodes.filter(node => node.id);
    const was = new Map(listed(before).map(node => [node.id, node]));
    const now = listed(after);
    const still = new Set(now.map(node => node.id));
    const added = now.filter(node => !was.has(node.id));
    const changed = now.filter(node => was.has(node.id) && lineOf(was.get(node.id)) !== lineOf(node));
    // A read that stopped at its limit says nothing of what lay past it.
    const gone = truncated ? [] : listed(before).filter(node => !still.has(node.id));
    const count = added.length + changed.length + gone.length;
    if (count === 0) return 'Nothing in the window changed.';
    if (count > Math.max(10, Math.ceil(now.length / 2))) return null;

    const parts = [];
    if (added.length) {
        const top = Math.min(...added.map(node => node.d || 0));
        parts.push(`New:\n${added.map(node => `${'  '.repeat(1 + (node.d || 0) - top)}${lineOf(node)}`).join('\n')}`);
    }
    if (changed.length) {
        parts.push(`Changed:\n${changed.map(node => `  ${lineOf(node)}, was ${wasOf(was.get(node.id), node)}`).join('\n')}`);
    }
    if (gone.length) {
        const named = gone.slice(0, 20).map(node => `[${node.id}] ${node.r}${node.n ? ` "${node.n}"` : ''}`);
        parts.push(`Gone: ${named.join(', ')}${gone.length > 20 ? `, and ${gone.length - 20} more` : ''}`);
    }
    if (truncated) parts.push('(The read stops at its limit, so what went past it is not said. read_screen with under reads a part.)');
    return parts.join('\n');
}

/**
 * Keeping the computer awake (resources.js): the cursor a pixel over and back,
 * which Windows counts as someone at the desk. Never while an agent has the
 * desktop, and the helper refuses it too while driving or recording, so a
 * turn that starts in between is not nudged under.
 */
async function nudge() {
    if (platform !== 'win32' || drivers.size > 0) return { ok: true, nudged: false };
    return call('nudge', {}, 5000);
}

/* ------------------------------------------------------------------ *
 * The buddy's eyes (buddy.js): what the person was looking at when they
 * spoke, and the agent's pictures read back as places on the screen.
 * ------------------------------------------------------------------ */

/**
 * A picture of the monitor the cursor is on, with where it points ringed,
 * to go with what the person said. Acestes is left out of it, as it is out
 * of every screenshot. `frame` is what `seed` makes the agent's latest
 * screenshot, so its first click can go by this picture's pixels.
 */
async function look() {
    if (platform !== 'win32') return { ok: false, error: 'The buddy works on Windows only for now.' };
    hooks.hideFromCapture(true);
    await new Promise(resolve => setTimeout(resolve, 12));
    let answer;
    try {
        // Fast JPEG capture: smallest payload and ~8x faster encode than PNG.
        answer = await call('capture', { cursor: true, ...IMAGE, format: 'jpeg', fast: true }, 20000);
    } finally {
        hooks.hideFromCapture(false);
    }
    if (!answer.ok) return { ok: false, error: answer.error || 'Could not take a picture of the screen.' };
    return {
        ok: true,
        image: { name: 'screen.jpg', mediaType: answer.mediaType, data: answer.data },
        width: answer.width,
        height: answer.height,
        pointer: Array.isArray(answer.pointer) ? answer.pointer : null,
        frame: {
            hwnd: 0,
            screen: true,
            region: answer.region,
            scale: answer.scale,
            width: answer.width,
            height: answer.height,
            mode: 'image',
        },
    };
}

/** The picture the person's words went with, as this conversation's latest screenshot. */
function seed(conversationId, frame) {
    if (!conversationId || !frame || !Array.isArray(frame.region)) return;
    frames.set(conversationId, { ...frame });
}

/** A pixel of a conversation's latest screenshot, as a point on the screen (physical pixels), or null. */
function frameToScreen(conversationId, x, y) {
    const frame = frames.get(conversationId);
    if (!frame || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const inX = Math.max(0, Math.min(frame.width - 1, x));
    const inY = Math.max(0, Math.min(frame.height - 1, y));
    return {
        x: frame.region[0] + Math.round(inX / frame.scale),
        y: frame.region[1] + Math.round(inY / frame.scale),
    };
}

/** A point on the screen (physical pixels) as a pixel of a conversation's latest screenshot, or null when it is not in it. */
function screenToFrame(conversationId, x, y) {
    const frame = frames.get(conversationId);
    if (!frame || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const inX = Math.round((x - frame.region[0]) * frame.scale);
    const inY = Math.round((y - frame.region[1]) * frame.scale);
    if (inX < 0 || inY < 0 || inX >= frame.width || inY >= frame.height) return null;
    return { x: inX, y: inY, width: frame.width, height: frame.height };
}

function shutdown() {
    // Not started again for push to talk on the way out.
    clearReflexDriveTimer();
    pushToTalkMods = '';
    idleOverlayConfig = null;
    screenStreamConfig = null;
    latestStreamFrame = null;
    if (!helper) return;
    try { helper.child.kill(); } catch { /* already gone */ }
    helper = null;
}

module.exports = {
    PACES,
    VOICE_KEY,
    configure,
    apiFor,
    release,
    halt,
    resume,
    forget,
    nudge,
    shutdown,
    formatTree,
    warningFor,
    mapped,
    isBrowser,
    pageOf,
    pushToTalk,
    idleOverlay,
    screenStream,
    onScreenFrame,
    latestScreenFrame,
    reflexAction,
    glance,
    look,
    seed,
    frameToScreen,
    screenToFrame,
    _test: {
        useHelper: (command) => {
            shutdown();
            helperCommand = command;
        },
        setPlatform: (value) => { platform = value; },
        timeouts: (next) => { timeouts = { ...TIMEOUTS, ...next }; },
        helperPid: () => helper?.child.pid,
        changesBetween,
        drivers: () => drivers,
        halted: () => halted,
        homes: () => homes,
        reset: () => {
            shutdown();
            drivers.clear();
            halted.clear();
            homes.clear();
            driving = false;
            helperPaused = false;
            mouse = Promise.resolve();
            consents.clear();
            frames.clear();
            seen.clear();
            captchaTiming = CAPTCHA_TIMING;
            timeouts = TIMEOUTS;
        },
    },
};
