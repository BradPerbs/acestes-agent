// First, before anything else: a Finder/Dock launch on macOS (and a
// desktop-file launch on Linux) starts with a minimal PATH that knows no
// `node`, so script CLIs like `pi` die at spawn and their model lists come
// back empty, while `npm run dev` inherits the terminal's PATH and works.
// See shell-path.js.
require('./shell-path').ensureShellPath();

const { app, BrowserWindow, screen, session, shell } = require('electron');

// Keep Chromium's GPU tile/Skia cache bounded on high-RAM machines and disable
// unused browser subsystems before app.whenReady().
app.commandLine.appendSwitch('force-gpu-mem-available-mb', '128');
app.commandLine.appendSwitch('disable-features', 'BackForwardCache,OptimizationHints,MediaRouter');
const { windowIcon } = require('./app-icon');
const fs = require('fs');
const path = require('path');
const ipc = require('./ipc');
const aiWindows = require('./ai/windows');
const buddy = require('./ai/buddy');
const speech = require('./ai/speech');
const transport = require('./transport');
const scheduler = require('./runs/scheduler');
const tray = require('./tray');
const failover = require('./failover');
const channels = require('./channels');
const fleet = require('./fleet');
const cloud = require('./cloud');
const appPreview = require('./ai/app-preview');

/*
 * One copy of the app per user. Closing the window can leave the process up
 * in the tray (a job on the books, a paired chat app), and a second launch
 * beside it finds the first one's files held: Chromium's localStorage above
 * all, which the newcomer then keeps in memory and empty, so the tabs and
 * every setting stored there come up as if the app were new. Both would also
 * poll the same chat apps and run the same jobs. So a second launch tells the
 * first, which brings its window back ('second-instance' below), and goes.
 *
 * Packaged builds only: a run from a checkout shares the userData folder with
 * the installed app, and starting one beside the other is the point of it.
 */
const firstInstance = !app.isPackaged || app.requestSingleInstanceLock();
if (!firstInstance) app.quit();

let mainWindow = null;
// Set by the tray's Quit and by before-quit: the one way out once jobs
// keep the process up after the window closes.
let quitting = false;

const getWindow = () => mainWindow;

const windowStateFile = () => path.join(app.getPath('userData'), 'window-state.json');

function loadWindowState() {
    try {
        const state = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
        if (!Number.isFinite(state.width) || !Number.isFinite(state.height)) return null;

        // A position remembered on a monitor that has since been unplugged
        // would open the window off-screen, with no way to grab it.
        const visible = Number.isFinite(state.x) && Number.isFinite(state.y)
            && screen.getAllDisplays().some(({ workArea }) =>
                state.x < workArea.x + workArea.width
                && state.x + state.width > workArea.x
                && state.y < workArea.y + workArea.height
                && state.y + state.height > workArea.y);

        return {
            width: Math.max(900, Math.round(state.width)),
            height: Math.max(600, Math.round(state.height)),
            ...(visible ? { x: Math.round(state.x), y: Math.round(state.y) } : {}),
            maximized: Boolean(state.maximized),
        };
    } catch {
        return null; // First run, or an unreadable file. Use the defaults.
    }
}

function saveWindowState(window) {
    try {
        // getNormalBounds reports the pre-maximize rectangle, so restoring a
        // maximized window and then un-maximizing lands where it used to be.
        fs.writeFileSync(windowStateFile(), JSON.stringify({
            ...window.getNormalBounds(),
            maximized: window.isMaximized(),
        }));
    } catch (error) {
        console.error('Failed to save window state:', error.message);
    }
}

function createWindow() {
    const state = loadWindowState();

    mainWindow = new BrowserWindow({
        width: state?.width || 1200,
        height: state?.height || 800,
        ...(state?.x !== undefined ? { x: state.x, y: state.y } : {}),
        minWidth: 900,
        minHeight: 600,
        ...windowIcon(),
        // Everywhere but macOS the window is frameless and the title bar draws
        // its own three buttons. macOS keeps its traffic lights: a frameless
        // window there loses them outright, and nothing this app could draw
        // instead would behave the way the rest of the system does. So it gets
        // an inset title bar, positioned to sit centred in the app's own 40px
        // bar, and TitleBar.jsx leaves a gap on the left for them.
        ...(process.platform === 'darwin'
            ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 14 } }
            : { frame: false }),
        // What the frame shows before the renderer has painted anything. The
        // window colour the app starts in (the matte charcoal Dark palette,
        // INITIAL_APP_COLORS in renderer/lib/app-colors.js), so the first
        // frame is not a different dark.
        backgroundColor: '#131315',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    // The renderer displays untrusted remote output; it must never navigate
    // away from the app or spawn windows.
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://')) shell.openExternal(url);
        return { action: 'deny' };
    });

    mainWindow.webContents.on('will-navigate', (event, url) => {
        const isDevServer = !app.isPackaged && url.startsWith('http://localhost:5173');
        if (!isDevServer) event.preventDefault();
    });

    if (state?.maximized) mainWindow.maximize();

    // With failover on: reloaded when its process dies or hangs, and the
    // system's shutdown heard through it on Windows. See failover.js.
    failover.watchWindow(mainWindow);

    // 'close' fires while the window is still alive, so its bounds are
    // still readable; 'closed' is too late.
    mainWindow.on('close', (event) => {
        saveWindowState(mainWindow);
        // localStorage reaches the disk on Chromium's own schedule, and with
        // the process kept up in the tray that can be long after the window
        // has gone. A kill in between (an installer, a shutdown) would take
        // the open tabs with it, so they are written out now.
        mainWindow.webContents.session.flushStorageData();
        // With the buddy on, Acestes lives in the background: closing the
        // window puts it away, conversations and all, rather than ending
        // them. The tray brings it back; its Quit ends it.
        if (!quitting && buddy.isOn()) {
            event.preventDefault();
            mainWindow.hide();
        }
    });
    // Windows signing out or shutting down is a quit, whatever the buddy says.
    mainWindow.on('session-end', () => {
        quitting = true;
    });

    // Trim Chromium's decoded image/font/CSS caches when the window goes out
    // of sight or sits unfocused for a minute.
    let blurTrimTimer = null;
    const clearBlurTrim = () => {
        if (blurTrimTimer) {
            clearTimeout(blurTrimTimer);
            blurTrimTimer = null;
        }
    };
    const trimRendererCache = () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        try { mainWindow.webContents.send('memory-trim'); } catch { /* closing */ }
    };
    mainWindow.on('minimize', trimRendererCache);
    mainWindow.on('hide', trimRendererCache);
    mainWindow.on('focus', clearBlurTrim);
    mainWindow.on('blur', () => {
        clearBlurTrim();
        blurTrimTimer = setTimeout(() => {
            blurTrimTimer = null;
            trimRendererCache();
        }, 60_000);
        blurTrimTimer.unref?.();
    });

    mainWindow.on('closed', () => {
        clearBlurTrim();
        ipc.cancelPendingPrompts();
        // The assistant's own windows draw conversations the main window
        // runs; with it gone they have nothing to show and nothing to hand
        // their tabs back to.
        aiWindows.closeAll();
        // And the buddy's windows, which would otherwise keep the app alive
        // (closed for real means quitting, or the buddy not on for good), and
        // the Faster-Whisper worker, if voice input started one.
        buddy.shutdown();
        speech.shutdown();
        mainWindow = null;
    });

    const builtIndex = path.join(__dirname, '..', '..', 'dist', 'renderer', 'index.html');

    if (!app.isPackaged) {
        // Fall back to the built renderer when the dev server isn't running, so
        // `npm start` works without Vite.
        mainWindow.webContents.once('did-fail-load', () => mainWindow.loadFile(builtIndex));
        mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173');
        if (process.env.ACESTES_DEVTOOLS === '1') mainWindow.webContents.openDevTools();
    } else {
        mainWindow.loadFile(builtIndex);
    }
}

/** The window brought back, or made again: from the tray, or a second launch. */
function showMainWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
    } else {
        createWindow();
    }
}

// A second launch, turned away in its own process above, lands here.
app.on('second-instance', () => {
    app.whenReady().then(showMainWindow);
});

app.whenReady().then(() => {
    // A second launch on its way out: everything below is the first one's.
    if (!firstInstance) return;

    /*
     * Windows attributes a notification to an Application User Model ID, and
     * without one set it uses the host executable's: toasts from the monitor
     * would arrive branded as Electron, and on some builds be dropped outright.
     * The same id electron-builder writes into the Start Menu shortcut, which
     * is what the toast has to be matched against.
     *
     * Harmless everywhere else; the call is a no-op off Windows.
     */
    app.setAppUserModelId('com.acestes.agent');

    // Before anything can read the run log: whether this launch follows a
    // crash decides what the log keeps open to resume. Starts the watchdog
    // when failover is on.
    failover.init();

    // Local dev servers (Django, Rails, Helmet, Next.js) often send
    // X-Frame-Options or CSP frame-ancestors headers that block iframes.
    // Strip those only for sub-frame loads from allowed local preview origins
    // so live app previews in chat render cleanly without weakening anything else.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        if (details.resourceType === 'subFrame' && details.url) {
            try {
                const parsed = new URL(details.url);
                if ((parsed.protocol === 'http:' || parsed.protocol === 'https:')
                    && appPreview.isLocalPreviewHost(parsed.hostname)) {
                    callback({ responseHeaders: appPreview.stripLocalFrameHeaders(details.responseHeaders) });
                    return;
                }
            } catch {
                // Malformed URL: leave headers untouched.
            }
        }
        callback({ responseHeaders: details.responseHeaders });
    });

    ipc.register(getWindow);
    createWindow();

    // Embeddings warm on demand when the user starts typing in the composer
    // (ai.warm) rather than unconditionally on boot, so an idle window with
    // zero open tabs does not pay for the ONNX utility process.
    mainWindow.webContents.once('did-finish-load', () => {
        // The buddy, when Settings has it on: its windows load the bundle
        // this window just loaded. See ai/buddy.js.
        buddy.sync().catch(error => console.error('The buddy did not start:', error.message));

        // Work the last process left cut short, sent on once there is a
        // window for its approvals to land in. Nothing at all after a launch
        // that does not follow a crash.
        setTimeout(() => {
            failover.afterLaunch(() => require('./ai').resumeInterrupted()).catch(() => {});
        }, 3000);
    });

    // The icon is there from the start, so the way to quit an app that
    // stays up for its jobs is learned before it is needed.
    tray.show({
        onOpen: showMainWindow,
        onQuit: () => {
            quitting = true;
            app.quit();
        },
        // The buddy switched from the tray, for when the window is put away.
        onBuddy: (on) => {
            const assistant = require('./ai');
            assistant.settings.set({ buddy: Boolean(on) });
            const next = assistant.settings.get();
            for (const window of BrowserWindow.getAllWindows()) {
                if (!window.isDestroyed()) window.webContents.send('ai-settings', next);
            }
            buddy.sync().catch(error => console.error('The buddy could not follow the tray:', error.message));
        },
    });

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('before-quit', () => {
    if (!firstInstance) return;
    quitting = true;
    // For good: an agent letting go of the desktop on the way out brings nothing up again.
    buddy.shutdown({ final: true });
    scheduler.stop();
    channels.stop();
    fleet.stop();
    cloud.shutdown();
    transport.destroyAll();
});

app.on('window-all-closed', () => {
    ipc.cancelPendingPrompts();
    // With a job on the books the process stays up, sessions and all: a
    // scheduled run may need the one the agent left open. So it does with a
    // paired chat app, which expects an answer with the window closed, and with
    // a fleet, whose other devices may hand it work. Without any of these the
    // app quits as it always did, everywhere but macOS.
    if (!quitting && (scheduler.keepAlive() || channels.keepAlive() || fleet.keepAlive() || cloud.keepAlive())) return;
    transport.destroyAll();
    if (process.platform !== 'darwin') app.quit();
});
