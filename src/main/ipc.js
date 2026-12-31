const { ipcMain, dialog, app, shell, clipboard, powerMonitor, BrowserWindow, Notification } = require('electron');
const fs = require('fs');
const path = require('path');

/** Load a main-process subsystem on first property access rather than at boot. */
function lazy(modulePath) {
    let mod = null;
    const load = () => (mod || (mod = require(modulePath)));
    return new Proxy({}, {
        get(_target, prop) { return load()[prop]; },
        has(_target, prop) { return prop in load(); },
        ownKeys() { return Reflect.ownKeys(load()); },
        getOwnPropertyDescriptor(_target, prop) { return Object.getOwnPropertyDescriptor(load(), prop); },
    });
}

const store = require('./store');
const knownHosts = lazy('./known-hosts');
const keygen = lazy('./keygen');
const certificate = lazy('./certificate');
const hello = lazy('./hello');
const ssh = require('./ssh');
const transport = require('./transport');
const localTerminal = require('./local-terminal');
const serial = lazy('./serial');
const agent = lazy('./agent');
const sftp = lazy('./sftp');
const transfers = require('./transfers');
const remoteEdit = require('./remote-edit');
const screenshot = lazy('./screenshot');
const tunnels = require('./tunnels');
const importer = lazy('./import');
const importCommon = lazy('./import-common');
const vault = require('./vault');
const backup = lazy('./backup');
const monitor = require('./monitor');
const activity = require('./activity');
const sessionLog = lazy('./session-log');
const assistant = require('./ai');
const aiWindows = require('./ai/windows');
const computer = require('./ai/computer');
const spaceyard = lazy('./ai/spaceyard');
const microsandbox = lazy('./ai/microsandbox');
const judge0 = lazy('./ai/judge0');
const wasmer = lazy('./ai/wasmer');
const buddy = require('./ai/buddy');
const tray = require('./tray');
const speech = lazy('./ai/speech');
const updates = require('./updates');
const startup = lazy('./startup');
const failover = require('./failover');
const resources = require('./resources');
const agents = require('./agents');
const groups = require('./groups');
const todos = lazy('./todos');
const git = lazy('./git');
const workspaceFiles = lazy('./ai/workspace-files');
const memory = require('./ai/memory');
const procedures = require('./ai/procedures');
const assistantSettings = require('./ai/settings');
const aiSkills = lazy('./ai/skills');
const accountActions = require('./ai/account-actions');
const aiSecrets = require('./ai/secrets');
const aiFiles = lazy('./ai/files');
const conversationArchive = require('./ai/archive');
const container = lazy('./ai/container');
const headless = require('./ai/headless');
const runs = require('./runs');
const jobs = require('./runs/jobs');
const tasks = require('./runs/tasks');
const jobTemplates = lazy('./runs/job-templates');
const scheduler = require('./runs/scheduler');
const channels = require('./channels');
const fleet = require('./fleet');
const cloud = require('./cloud');
const mcpLibrary = lazy('./ai/mcp-library');
const mcpProbe = require('./ai/mcp-probe');
const proxy = lazy('./proxy');
const { parseAddress } = require('./address');
const { describeTunnel } = require('./tunnel-config');
const { describeProxy, nameProxy } = require('./proxy-config');

/**
 * Channels that still answer while the app is locked: the unlock flow itself,
 * and the status the lock screen reads to know it should be showing.
 */
/**
 * Preview counts for the backup sections beyond the store, in the same
 * {total, new, existing} shape `store.previewImport` returns, so the Backup
 * page renders one row per section from a single summary object.
 */
function previewBackupSections(payload) {
    const byId = (incoming, existingIds) => {
        const ids = new Set(existingIds);
        let fresh = 0;
        let conflicting = 0;
        for (const record of Array.isArray(incoming) ? incoming : []) {
            if (record?.id && ids.has(record.id)) conflicting++;
            else fresh++;
        }
        return { total: fresh + conflicting, new: fresh, existing: conflicting };
    };
    const byName = (incoming, existingNames) => {
        const names = new Set(existingNames);
        let fresh = 0;
        let conflicting = 0;
        for (const name of Object.keys(incoming || {})) {
            if (names.has(name)) conflicting++;
            else fresh++;
        }
        return { total: fresh + conflicting, new: fresh, existing: conflicting };
    };
    const singleton = (present) => (present
        ? { total: 1, new: 0, existing: 1 }
        : { total: 0, new: 0, existing: 0 });

    let memoryIds = [];
    try {
        for (const key of Object.keys(payload?.memory || {})) {
            for (const entry of memory.list(key)) memoryIds.push(entry.id);
        }
    } catch {
        memoryIds = [];
    }
    const memoryEntries = [];
    for (const list of Object.values(payload?.memory || {})) {
        if (Array.isArray(list)) memoryEntries.push(...list);
    }

    return {
        agents: byId(payload?.agents?.agents, agents.snapshot().agents.map(agent => agent.id)),
        conversations: byId(payload?.conversations, assistant.conversationIds()),
        assistant: singleton(Boolean(payload?.assistant)),
        // Keyed `<owner>/<name>`; a backup from before owners, by bare name,
        // comes in shared, and is counted the way it will be imported.
        secrets: byName(
            Object.fromEntries(Object.entries(payload?.secrets || {})
                .map(([key, value]) => [key.includes('/') ? key : `/${key}`, value])),
            aiSecrets.keys(),
        ),
        memory: byId(memoryEntries, memoryIds),
        jobs: byId(payload?.jobs, jobs.list().map(job => job.id)),
        sessionLog: singleton(Boolean(payload?.sessionLog)),
    };
}

const ALLOWED_WHILE_LOCKED = new Set(['app-lock-status', 'app-lock-unlock']);

/**
 * Register a channel behind the lock.
 *
 * Refusing here rather than in the renderer is the whole point: the lock screen
 * is a React component, and a component can be stepped around by anything with
 * a handle on the page. A locked main process cannot be, so no host list, key
 * or session is reachable until the password has actually been proven.
 *
 * A throw is deliberate over an error object. A caller that ignores the result
 * gets a rejected promise rather than something it might render as data.
 */
function handle(channel, listener) {
    ipcMain.handle(channel, (event, ...args) => {
        if (vault.isLocked() && !ALLOWED_WHILE_LOCKED.has(channel)) {
            throw new Error('The app is locked');
        }
        return listener(event, ...args);
    });
}

/**
 * What to store alongside a key's certificate, and whether to accept it at all.
 *
 * Read once here rather than on every render: the renderer cannot parse SSH
 * wire format, and the answers (who it lets you log in as, when it stops
 * working) are the ones a keychain has to show. A certificate that cannot be
 * read, or that belongs to some other key, is refused at the point it is
 * pasted. The alternative is storing it and finding out on a server, where it
 * arrives as "permission denied" with nothing to connect it to.
 */
function describeCertificate(key) {
    const text = String(key.certificate || '').trim();
    if (!text) return { certificate: '', certificateInfo: null };

    // Throws with its own message on anything malformed, which the save
    // reports; there is nothing useful to store for a certificate we cannot
    // read, and silently blanking it would look like it had been saved.
    const details = certificate.parse(text);

    // Checked against the public half when there is one, because that works
    // while editing a key whose private key was left alone. Falling back to the
    // private key covers a fresh import that pasted no public key.
    let matches = certificate.matchesPublicKey(text, key.publicKey);
    if (matches === null && key.privateKey) {
        matches = certificate.matchesKey(text, key.privateKey, key.passphrase);
    }
    if (matches === false) {
        throw new Error('That certificate was issued for a different key');
    }

    if (details.kind === 'host') {
        throw new Error('That is a host certificate; a key needs a user certificate to log in with');
    }

    return {
        certificate: text,
        certificateInfo: {
            type: details.type,
            keyId: details.keyId,
            principals: details.principals,
            validAfter: details.validAfter,
            validBefore: details.validBefore,
            caFingerprint: details.caFingerprint,
            serial: details.serial,
        },
    };
}

// A private key file is a few KB at the very outside. The cap is here so that
// pointing the picker at a disk image reports what it is instead of reading the
// whole thing into memory to find out it is not a key.
const MAX_KEY_BYTES = 256 * 1024;

/**
 * The certificate OpenSSH keeps next to a key, if there is one.
 *
 * `ssh` looks for `<identity>-cert.pub` beside the key it was given, and this
 * looks in the same place. Anything that is not a certificate line is ignored
 * rather than reported: a file that happens to sit there under that name is not
 * an error in the import, it is just not a certificate.
 */
function readCertificateFile(privateKeyPath) {
    const certPath = `${privateKeyPath}-cert.pub`;
    try {
        if (fs.statSync(certPath).size > MAX_KEY_BYTES) return '';
        const text = fs.readFileSync(certPath, 'utf8').trim();
        return text.includes('-cert-v01@openssh.com') ? text : '';
    } catch {
        return '';
    }
}

// requestId -> resolve, for host key prompts awaiting a user decision.
const pendingHostKeyPrompts = new Map();
// requestId -> resolve, for keyboard-interactive rounds awaiting answers.
const pendingAuthPrompts = new Map();
// pendingKeyId -> freshly generated private key, awaiting a save.
const pendingKeys = new Map();
// token -> decrypted backup payload, awaiting a restore decision. Held here so
// the credentials inside a backup never have to cross the bridge to be counted.
const pendingBackups = new Map();
let promptCounter = 0;

function register(getWindow) {
    // A record saved without an owner goes to the selected agent, so no
    // agent is handed another's inventory. See store.adoptUnowned.
    store.setOwnerResolver(() => agents.activeId());

    const notify = (channel, payload) => {
        const window = getWindow();
        if (window && !window.isDestroyed()) {
            window.webContents.send(channel, payload);
        }
        // A runtime switched on or off, or a sign-in made or ended: the other
        // computers hear at once whether this one can lend its model.
        if (channel === 'ai-settings' || /account/i.test(channel)) fleet.checkLending().catch(() => {});
    };

    transfers.setNotifier(notify);

    // The reachability poller. Given the window as well as the notifier because
    // it raises Windows notifications of its own, and a toast that is clicked
    // has to be able to bring the app forward.
    monitor.start(notify, getWindow);

    // Schedules the daily release check. A locked app still finds out there is
    // a new build.
    updates.start(notify);

    remoteEdit.setNotifier(notify);

    // The assistant is the one thing drawn in more than one window: a
    // conversation can be lifted into a window of its own, and the events
    // that draw it have to reach whichever window is showing it. Every window
    // gets them; each filters by the conversations it holds.
    const broadcast = (channel, payload) => {
        for (const window of BrowserWindow.getAllWindows()) {
            if (!window.isDestroyed()) window.webContents.send(channel, payload);
        }
    };
    assistant.setNotifier(broadcast);
    // Whether any window is up, so the assistant can open a session through
    // a pane when there is one and headless when there is not; and whether a
    // conversation is in front of the person, for its notifications.
    assistant.setWindowProbe(
        () => BrowserWindow.getAllWindows().some(window => !window.isDestroyed()),
        () => Boolean(BrowserWindow.getFocusedWindow()),
        (conversationId) => aiWindows.sight(conversationId),
    );
    headless.setNotifier(broadcast);
    runs.setNotifier(broadcast);
    jobs.setNotifier(broadcast);
    tasks.setNotifier(broadcast);

    /**
     * Notifications still on screen or in the notification centre. Held
     * because a Notification the garbage collector takes loses its click
     * handler: Windows still shows the toast, and clicking it does nothing.
     * The newest few are kept; one older than that has long since gone.
     */
    const liveToasts = new Set();
    const KEEP_TOASTS = 30;
    const keepToast = (notification) => {
        liveToasts.add(notification);
        while (liveToasts.size > KEEP_TOASTS) liveToasts.delete(liveToasts.values().next().value);
    };

    const bringForward = (window) => {
        if (!window || window.isDestroyed()) return;
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
    };

    /**
     * An OS notification from the assistant: a run finished out of sight,
     * or stopped on a question. It comes with the app's own chime rather
     * than the system's, so it sounds the same wherever notification sounds
     * are set, and once.
     *
     * Clicking it opens the chat it is about as the tab in front: in
     * whichever window already holds its tab, or as a new tab in the main
     * window when it has none (closed since, or a job's run that was never
     * in one). A job's notification with no run behind it opens the Jobs
     * page; anything else, the Runs page.
     */
    const toastFromAssistant = ({ title, body, conversationId = '', runId = '', jobId = '', kind = '' }) => {
        // The buddy's own turns are told in its notch and aloud, beside the
        // cursor: a notification for each one as well would only be noise.
        if (conversationId && buddy.isOn() && buddy.owns(conversationId)) return;
        const anyWindow = () => {
            const window = getWindow();
            if (window && !window.isDestroyed()) return window;
            return BrowserWindow.getAllWindows().find(entry => !entry.isDestroyed()) || null;
        };
        // The chat to land on. A job's toast names only its run, so the
        // conversation is looked up from that.
        const chatFor = () => {
            if (conversationId) return conversationId;
            if (!runId) return '';
            try { return runs.get(runId)?.conversationId || ''; } catch { return ''; }
        };
        try {
            if (!Notification.isSupported()) return;
            const notification = new Notification({
                title: String(title || 'Acestes Agent'),
                body: String(body || ''),
                silent: true,
            });
            notification.on('click', () => {
                liveToasts.delete(notification);
                const chat = chatFor();
                if (chat) {
                    // The window that will hold the tab comes forward, not
                    // the main window on its way to a detached one.
                    bringForward(aiWindows.windowOf(chat) || anyWindow());
                    aiWindows.show([chat], { focus: true });
                    return;
                }
                const window = anyWindow();
                if (!window) return;
                bringForward(window);
                window.webContents.send('ai-navigate', { nav: jobId && !runId ? 'jobs' : 'runs' });
            });
            notification.on('failed', () => liveToasts.delete(notification));
            keepToast(notification);
            notification.show();
            // A finished task sounds the way Settings says; anything that
            // needs the user keeps the app's chime.
            let chime = { sound: 'chime' };
            if (kind === 'done') {
                try {
                    const { doneSound, doneSoundVolume } = assistantSettings.get();
                    chime = { sound: doneSound, volume: doneSoundVolume };
                } catch {
                    // Unreadable settings: the chime it always was.
                }
            }
            if (chime.sound !== 'off') anyWindow()?.webContents.send('ai-chime', chime);
        } catch (error) {
            console.error('Could not show a notification:', error.message);
        }
    };
    assistant.setToaster(toastFromAssistant);
    // The agent opening conversations as tabs: in the window beside the
    // chat that asked, which only the window registry knows.
    assistant.setTabOpener(
        (conversationIds, options) => aiWindows.show(conversationIds, options),
        (conversationId) => aiWindows.showing(conversationId),
    );
    // Computer use asks the user before it touches an app, and the app it is
    // about may be covering the chat. The window holding the conversation is
    // brought forward for the question.
    computer.configure({
        surface: (conversationId) => {
            // The buddy asks in its notch, where it is answered by voice:
            // the app is not brought up over what the person is doing.
            if (buddy.owns(conversationId)) return;
            const window = aiWindows.windowOf(conversationId) || getWindow();
            if (!window || window.isDestroyed()) return;
            if (window.isMinimized()) window.restore();
            // Windows does not hand the foreground to an app in the background
            // that merely asks; a moment on top is the dependable way to be seen.
            window.setAlwaysOnTop(true);
            window.show();
            // A Mac activates the app, not just the window, or the question
            // shows without the keyboard.
            if (process.platform === 'darwin') app.focus({ steal: true });
            window.focus();
            window.setAlwaysOnTop(false);
        },
        // The agent's screenshots leave Acestes out: it never sees its own
        // chat, or the cards it is waiting on. Only for the moment of the
        // capture, so the user's own screen sharing still shows the app.
        hideFromCapture: (on) => {
            for (const window of BrowserWindow.getAllWindows()) {
                // The buddy's windows are kept out of capture all the time.
                if (window.isDestroyed() || buddy.isBuddyWindow(window)) continue;
                window.setContentProtection(Boolean(on));
            }
        },
        // The push-to-talk chord and native idle overlay wake, for the buddy.
        ptt: message => buddy.onPtt(message),
        idleWake: message => buddy.onIdleWake(message),
    });
    // The buddy: beside the cursor whenever an agent is at work on the
    // desktop, and, on for good, Acestes in the background with Ctrl+Alt to
    // talk. Drawn by the same bundle as this window. See ai/buddy.js.
    buddy.configure({
        ai: assistant,
        computer,
        settings: assistant.settings,
        // The ElevenLabs key, read from the keychain at the moment of use.
        secrets: aiSecrets,
        // Who it can talk to; and the one picked in its notch, saved as
        // Settings saves it, so Settings and the panel show it too.
        agents,
        setSettings: (patch) => {
            const next = assistant.settings.set(patch);
            notify('ai-settings', assistant.settings.get());
            return next;
        },
        // Its conversation as a tab in the app, in the background; and, from
        // the notch, brought up in front, as a notification's click does.
        showConversation: id => assistant.showConversation(id),
        openConversation: (id) => {
            bringForward(aiWindows.windowOf(id) || getWindow());
            aiWindows.show([id], { focus: true });
        },
        isLocked: () => vault.isLocked(),
        urlOf: () => getWindow()?.webContents.getURL() || '',
        changed: on => tray.buddy(on),
    });

    // The scheduler: fires jobs through the assistant, probes through the
    // agent's local tools, and delivers results through the toast above.
    scheduler.start({
        runJob: (job, options) => assistant.startJobRun(job, options),
        runTask: (task, options) => assistant.startTaskRun(task, options),
        resumeRun: (run) => assistant.resumeJobRun(run),
        probe: (job, probe) => assistant.probeForJob(job, probe),
        notifyUser: toastFromAssistant,
        jobsNotifier: broadcast,
        // A job whose delivery asks for the paired chat apps.
        deliverToChannel: (job, run) => channels.deliverJob(job, run),
        // With Acestes on several computers, whether this one runs a job this
        // time: one of them does, the job's own first. See fleet/placement.js.
        gate: (job, options) => fleet.gateJob(job, options),
    });
    // Talking to the agent from a chat app: the Telegram, Discord, Slack and
    // Matrix gateways, listening in
    // this process whether or not a window is up. See channels/.
    channels.start(broadcast);
    // This computer as a device among the user's other Acestes installs, and
    // the relay they meet at when this one hosts it. See fleet/.
    fleet.start(broadcast);
    // A monitored host crossing is a door a job can wait on.
    monitor.onAlert((alert) => scheduler.event(alert.event, {
        hostId: alert.hostId,
        detail: `${alert.name} (${alert.address}) is ${alert.event === 'host-online' ? 'back online' : 'offline'}${alert.message ? `: ${alert.message}` : ''}.`,
    }));
    // The agent list is drawn in every window, and a conversation lifted
    // into its own window can change it: an agent adding an MCP server to
    // itself has to show up on the main window's MCP page as it happens.
    agents.setNotifier(broadcast);
    agents.watch();
    groups.setNotifier(broadcast);
    groups.watch();
    // Accounts and their limits are drawn on the settings page and in the
    // composer, which can be in different windows.
    accountActions.setNotifier(broadcast);
    cloud.setHooks({
        notify: broadcast,
        focusWindow: () => {
            const win = getWindow();
            if (win && !win.isDestroyed()) {
                if (win.isMinimized()) win.restore();
                win.show();
                win.focus();
            }
        },
        onModelsChanged: (provider) => {
            broadcast('ai-settings', assistant.settings.get());
            assistant.models({ provider, refresh: true }).catch(() => {});
        },
    });
    cloud.init();
    mcpProbe.setNotifier(broadcast);
    memory.setNotifier(notify);
    procedures.setNotifier(notify);
    aiWindows.setMainNotifier(notify);
    tunnels.setNotifier(notify);
    activity.setNotifier(notify);

    // Waking from sleep is when a session is most likely to be dead and a
    // retry most likely to succeed, so tabs are told rather than waiting out
    // their keepalive timeout.
    powerMonitor.on('resume', () => notify('system-resume', { reason: 'resume' }));
    powerMonitor.on('unlock-screen', () => notify('system-resume', { reason: 'unlock' }));

    // Closing a tab must stop its in-flight transfers, drop its scratch files
    // and tear down its port forwards; all of them outlive the IPC call that
    // started them, and a forward left running would hold its local port.
    ssh.onDestroy((tabId) => {
        transfers.cleanup(tabId);
        remoteEdit.cleanup(tabId);
        tunnels.cleanup(tabId);
    });

    /**
     * Ask the user whether to trust an unknown or changed host key. Resolves
     * false if the window is gone, so a connection can never be silently
     * trusted without a human decision.
     */
    const requestTrust = (details) => new Promise((resolve) => {
        const window = getWindow();
        if (!window || window.isDestroyed()) {
            resolve(false);
            return;
        }
        const requestId = `hk-${++promptCounter}`;
        pendingHostKeyPrompts.set(requestId, resolve);
        window.webContents.send('host-key-prompt', { requestId, ...details });
    });


    /**
     * Put a keyboard-interactive round in front of the user: a one-time code,
     * a push-approval choice, an expired-password change. Resolves null if the
     * window is gone, which the connection layer treats as a cancellation
     * rather than sending the server an empty answer.
     *
     * This is the one path where a secret travels renderer → main. The store's
     * rule is that secrets never travel the *other* way; an answer the user has
     * just typed has to start where the keyboard is. It is passed straight to
     * the server and never persisted.
     */
    const requestKeyboardInteractive = (details) => new Promise((resolve) => {
        const window = getWindow();
        if (!window || window.isDestroyed()) {
            resolve(null);
            return;
        }
        const requestId = `ki-${++promptCounter}`;
        pendingAuthPrompts.set(requestId, resolve);
        window.webContents.send('auth-prompt', { requestId, ...details });
    });

    handle('auth-prompt-response', (event, { requestId, answers }) => {
        const resolve = pendingAuthPrompts.get(requestId);
        if (!resolve) return false;

        pendingAuthPrompts.delete(requestId);
        // A cancel sends no answers at all, which is distinct from answering
        // with empty strings, since the former ends the attempt, the latter spends it.
        resolve(Array.isArray(answers) ? answers.map(answer => String(answer ?? '')) : null);
        return true;
    });

    /* ---------------- Store: hosts ---------------- */

    handle('get-hosts', () => store.getHosts());
    handle('save-host', (event, host) => store.saveHost(host));

    /**
     * An address typed into a picker rather than a host chosen from it.
     *
     * Parsed here rather than taken apart in the renderer, for the reason every
     * other record is built in main: what gets dialled is decided on this side
     * of the bridge. What goes back is an ordinary redacted host, held in
     * memory for this app run only, which the pane then connects by id like any
     * other. See store.openQuickConnect.
     */
    handle('host-quick-connect', (event, address) => {
        const parsed = parseAddress(address);
        const host = parsed.ok ? store.openQuickConnect(parsed) : null;

        return host
            ? { success: true, message: '', host }
            : { success: false, message: 'That is not an address this can dial', host: null };
    });

    handle('delete-host', (event, hostId) => store.deleteHost(hostId));
    handle('duplicate-host', (event, hostId) => store.duplicateHost(hostId));
    // Tagging a selection, in one write. Reads nothing but the tags, so it is
    // not a back door into a host record the way a full save would be.
    handle('tag-hosts', (event, payload) => store.tagHosts(payload));

    /* ---------------- Store: folders ---------------- */

    handle('get-folders', () => store.getFolders());
    handle('save-folder', (event, folder) => store.saveFolder(folder));
    handle('delete-folder', (event, folderId) => store.deleteFolder(folderId));

    /* ---------------- Store: arranging ---------------- */

    // One write for a whole drag: moving a card can renumber every card around it.
    handle('arrange-items', (event, changes) => store.arrangeItems(changes));

    /* ---------------- Store: keychain ---------------- */

    handle('get-keys', () => store.getKeys());

    handle('save-key', (event, key) => {
        const { pendingKeyId, ...rest } = key;
        // A freshly generated private key is claimed by reference so it never
        // has to travel through the renderer.
        if (pendingKeyId && pendingKeys.has(pendingKeyId)) {
            rest.privateKey = pendingKeys.get(pendingKeyId);
            pendingKeys.delete(pendingKeyId);
        }

        // The key names its own algorithm and fingerprints its own public half,
        // so neither is taken from the form: an import has no type picker to
        // read, and a generated key would only be restating what came back from
        // ssh-keygen. Whatever cannot be read leaves the stored value alone.
        return store.saveKey({ ...rest, ...keygen.identify(rest), ...describeCertificate(rest) });
    });

    // A Hello key's material is in the TPM, not in the store, so deleting the
    // record has to take the credential with it or it is left orphaned there
    // with nothing able to name it again.
    handle('delete-key', async (event, keyId) => {
        const credential = store.getKeys().find(key => key.id === keyId)?.helloCredential;
        const removed = store.deleteKey(keyId);
        if (credential) await hello.remove(credential);
        return removed;
    });

    /* ---------------- Store: Windows Hello keys ---------------- */

    handle('hello-supported', () => hello.isSupported());

    /**
     * Enrol a Windows Hello credential and save it as a keychain entry.
     *
     * The credential is named after the record that will point at it, so the
     * two cannot drift apart, and it is created before the record is written:
     * a cancelled prompt should leave nothing behind, where a record with no
     * credential would be a key that looks usable and is not.
     */
    handle('create-hello-key', async (event, { name, comment } = {}) => {
        const id = `key-${Date.now()}`;
        const credential = `cloudblast-${id}`;
        const enrolled = await hello.create(credential, comment || 'windows-hello');

        try {
            return store.saveKey({
                id,
                name: name || 'Windows Hello',
                type: 'RSA',
                hello: true,
                helloCredential: credential,
                helloPublicKey: enrolled.spki,
                publicKey: enrolled.publicKey,
                fingerprint: enrolled.fingerprint,
                comment: comment || '',
            });
        } catch (error) {
            // The record is what makes the credential reachable; without one it
            // is an orphan in the TPM that nothing will ever ask for again.
            await hello.remove(credential);
            throw error;
        }
    });

    handle('generate-key', async (event, options) => {
        const { privateKey, publicKey, fingerprint } = await keygen.generate(options);
        const pendingKeyId = `pending-${++promptCounter}`;
        pendingKeys.set(pendingKeyId, privateKey);
        return { publicKey, fingerprint, pendingKeyId };
    });

    /**
     * Take a key off disk, the way `ssh -i` would find it.
     *
     * Pasting a private key into a textarea was the only way in, which meant
     * opening `id_ed25519` in something else first and putting the whole of it
     * on the clipboard. Picking the file instead reads it here, so the private
     * half is held by the same map a generated one is and never crosses the
     * bridge: the renderer is handed an id, a fingerprint and the public halves.
     *
     * The two files OpenSSH keeps beside a key come with it. `id_ed25519.pub`
     * is where the fingerprint and the algorithm are most reliably read from,
     * and `id_ed25519-cert.pub` is exactly what `ssh` picks up on its own, so
     * requiring either to be found and pasted separately would be busywork.
     *
     * `replaces` is the id handed out by an earlier pick in the same form. A
     * second choice drops the first rather than leaving a private key sitting
     * in memory for a file the user changed their mind about.
     */
    handle('import-key-file', async (event, { replaces } = {}) => {
        if (replaces) pendingKeys.delete(replaces);

        const sshDir = path.join(app.getPath('home'), '.ssh');
        const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
            title: 'Choose a private key',
            // Only when it is there: a defaultPath that does not exist opens
            // somewhere arbitrary rather than the folder it names.
            defaultPath: fs.existsSync(sshDir) ? sshDir : undefined,
            // Hidden files, because `.ssh` itself is one on every platform.
            properties: ['openFile', 'showHiddenFiles'],
            // "All files" leads, since the keys people came here for have no
            // extension at all: an extension filter hides `id_ed25519`.
            filters: [
                { name: 'All files', extensions: ['*'] },
                { name: 'PEM and PuTTY keys', extensions: ['pem', 'key', 'ppk'] },
            ],
        });

        const filePath = filePaths?.[0];
        if (canceled || !filePath) return { success: false, canceled: true };

        try {
            const { size } = await fs.promises.stat(filePath);
            if (size > MAX_KEY_BYTES) {
                return {
                    success: false,
                    message: `That file is ${Math.round(size / 1024)} KB. No private key is `
                        + 'anywhere near that big, so this is something else.',
                };
            }
        } catch (error) {
            return { success: false, message: error.message };
        }

        const inspected = importCommon.inspectIdentityFile(filePath);

        if (inspected.state === 'ppk') {
            return {
                success: false,
                message: 'That is a PuTTY .ppk file, which this cannot read as it stands. '
                    + 'PuTTYgen can export it as an OpenSSH key, and that file imports fine.',
            };
        }

        if (inspected.state !== 'ready' && inspected.state !== 'encrypted') {
            return { success: false, message: inspected.reason || 'That file is not a private key' };
        }

        const pendingKeyId = `pending-${++promptCounter}`;
        pendingKeys.set(pendingKeyId, inspected.text);

        const publicHalf = importCommon.readPublicKey(filePath);

        return {
            success: true,
            pendingKeyId,
            file: path.basename(filePath),
            type: inspected.type || '',
            // Worth saying out loud in the form: an encrypted key saved without
            // its passphrase is a key that cannot dial, and the failure comes
            // much later, at the far end of a connection attempt.
            encrypted: inspected.state === 'encrypted',
            fingerprint: publicHalf?.fingerprint || inspected.fingerprint || '',
            publicKey: publicHalf?.text || '',
            certificate: readCertificateFile(filePath),
        };
    });

    /* ---------------- Store: snippets ---------------- */

    // Normalised in the store, so a malformed record from the renderer cannot
    // reach the palette or be written to disk in a shape nothing can read.
    handle('get-snippets', () => store.getSnippets());
    // Slash skills: `SKILL.md` folders from ~/.claude/skills and
    // ~/.agents/skills, listed as metadata. The full text is resolved in main
    // on send, so this never carries instruction bodies.
    handle('get-skills', () => aiSkills.list());
    handle('save-snippet', (event, snippet) => store.saveSnippet(snippet));
    handle('delete-snippet', (event, snippetId) => store.deleteSnippet(snippetId));

    /* ---------------- Store: proxies ----------------
     *
     * Normalised in the store like the snippets above, and for a sharper reason:
     * these records decide where a socket is opened and what credential is handed
     * over on the way, so a malformed one must never reach the client.
     */

    handle('get-proxies', () => store.getProxies());
    handle('save-proxy', (event, record) => store.saveProxy(record));
    handle('delete-proxy', (event, proxyId) => store.deleteProxy(proxyId));
    // Copied in main, where the password is: a copy made by saving the redacted
    // record back would come out unable to authenticate.
    handle('duplicate-proxy', (event, proxyId) => store.duplicateProxy(proxyId));

    /**
     * Check a proxy, saved or still being typed.
     *
     * The draft form is the one that matters: an editor that can only check what
     * is already stored cannot help anyone get the settings right. A password
     * typed into the form travels renderer to main here, which is the same
     * direction, and the same exception, as a keyboard-interactive answer. The
     * store's rule is that secrets never travel the other way.
     */
    handle('proxies-test', async (event, payload = {}) => {
        const { chain, error } = store.resolveTestChain(payload || {});
        if (error) return { success: false, message: error };

        const result = await proxy.test(chain);
        const last = chain[chain.length - 1];

        activity.record({
            category: 'connection',
            action: 'proxy.test',
            outcome: result.success ? 'success' : 'failure',
            target: nameProxy(last),
            subject: describeProxy(last),
            detail: 'Proxy check',
            message: result.success ? '' : (result.message || ''),
        });

        return result;
    });

    handle('store-status', () => ({
        encryptionAvailable: store.isEncryptionAvailable(),
        protection: vault.status().protection,
        keystoreAvailable: vault.keystoreAvailable(),
    }));

    /* ---------------- App lock ---------------- */

    handle('app-lock-status', () => vault.status());

    /**
     * Record one lock event. A refused unlock is the entry that earns this its
     * place: a run of them is the only sign this file ever gives that someone
     * sat down in front of a locked app and started guessing.
     */
    const logLock = (action, result, detail = '') => {
        activity.record({
            category: 'security',
            action,
            outcome: result?.success ? 'info' : 'failure',
            target: 'App lock',
            detail,
            message: result?.success ? '' : (result?.message || ''),
        });
        return result;
    };

    handle('app-lock-unlock', (event, password) =>
        logLock('lock.unlock', vault.unlock(password)));
    handle('app-lock-set', (event, password) =>
        logLock('lock.enable', vault.set(password), 'An opening password is now required'));
    handle('app-lock-change', (event, { current, next }) =>
        logLock('lock.change', vault.change(current, next)));
    handle('app-lock-disable', (event, password) =>
        logLock('lock.disable', vault.disable(password), 'Stored secrets are no longer behind a password'));

    // Locking drops every live session first. Leaving them up would keep the
    // shells the password is meant to be guarding attached and running. The
    // ad-hoc records go with them: they hold a login in memory, which is the
    // one secret locking the app would otherwise leave sitting where it was.
    handle('app-lock-lock', () => {
        const result = vault.lock();
        if (result.success) {
            transport.destroyAll();
            store.forgetQuickConnects();
            notify('app-locked', {});
        }
        return logLock('lock.lock', result);
    });

    /* ---------------- Host keys ---------------- */

    handle('host-key-response', (event, { requestId, accepted }) => {
        const resolve = pendingHostKeyPrompts.get(requestId);
        if (resolve) {
            pendingHostKeyPrompts.delete(requestId);
            resolve(Boolean(accepted));
        }
        return true;
    });

    handle('known-hosts-list', () => knownHosts.list());

    /** Untrusting a key means the next connection will ask again; worth a line. */
    const logForget = (target, detail, removed) => {
        if (removed) {
            activity.record({
                category: 'security',
                action: 'hostkey.forget',
                outcome: 'info',
                target,
                detail,
            });
        }
        return removed;
    };

    handle('known-hosts-forget', (event, { host, port }) =>
        logForget(`${host}:${port || 22}`, 'All trusted keys removed', knownHosts.forget(host, port)));
    handle('known-hosts-forget-id', (event, id) =>
        logForget(id, 'All trusted keys removed', knownHosts.forgetById(id)));
    handle('known-hosts-forget-key', (event, { id, fingerprint }) =>
        logForget(id, `Key ${fingerprint} removed`, knownHosts.forgetFingerprint(id, fingerprint)));

    /* ---------------- Sessions ---------------- */

    // Still named for SSH because these are the channels a pane's session runs
    // on, whatever it turns out to be: the dispatcher reads the host record and
    // picks between ssh.js, telnet.js and serial.js. See transport.js.
    handle('ssh-connect', async (event, payload) => {
        // Both prompts below are raised mid-handshake, so they are stamped with
        // the pane that is dialling. The renderer asks the question inside that
        // pane rather than over the whole window, and a question with no pane
        // left to ask it in can be answered for: see App.jsx.
        const tabId = payload?.tabId || null;

        const result = await transport.connect(payload, {
            window: getWindow(),
            requestTrust: (details) => requestTrust({ tabId, ...details }),
            requestKeyboardInteractive: (details) =>
                requestKeyboardInteractive({ tabId, ...details }),
        });
        // Forwards belong to the session, not the app run, so they are armed on
        // every successful dial, including the reconnect after a drop, where
        // the previous session's listeners have already been torn down.
        //
        // Only SSH carries them: a forward is a channel on an SSH connection,
        // and there is nothing to open one on over telnet or a serial line.
        if (result.success && transport.protocolOf(payload.tabId) === 'ssh') {
            tunnels.autoStart(payload.tabId, payload.hostId);
        }
        return result;
    });

    handle('ssh-disconnect', (event, tabId) => transport.destroy(tabId));

    // Shells on this computer, beside a conversation. Opening an id that is
    // already running attaches to it; see local-terminal.js. The port arrives
    // on `ssh-port`, and input and resizes go the way they do for any pane.
    handle('local-terminal-shells', async (event, options) =>
        (await localTerminal.listShells({ fresh: Boolean(options?.fresh) }))
            .map(shell => ({ id: shell.id, label: shell.label, path: shell.file })));
    handle('local-terminal-folders', (event, agentId) => localTerminal.listFolders(String(agentId || '')));
    // The files in the folders granted to one agent, for the `@` picker.
    // Listed server-side so the renderer never learns a path it was not
    // granted: the walk itself stays inside the agent's envelope.
    handle('workspace-files', (event, agentId) =>
        workspaceFiles.listWorkspaceFiles(agents.sandbox(String(agentId || ''))));
    handle('local-terminal-open', (event, payload) =>
        localTerminal.open(payload || {}, { window: BrowserWindow.fromWebContents(event.sender) || getWindow() }));
    handle('local-terminal-close', (event, id) => localTerminal.destroy(String(id || '')));
    handle('local-terminal-close-group', (event, group) => localTerminal.destroyGroup(String(group || '')));
    handle('ssh-detect-os', (event, tabId) => ssh.detectOS(tabId));

    // Sessions the agent opened with no window up, and adopting one as a tab.
    // The window asking is the one that gets the port.
    handle('sessions-headless', () => headless.list());
    handle('ssh-attach', (event, tabId) => headless.attach(tabId, BrowserWindow.fromWebContents(event.sender) || getWindow()));

    /* ---------------- Serial ports ---------------- */

    // Read live on every call rather than cached: a USB adapter enumerates
    // under a different name each time it is plugged into a different socket,
    // so a remembered list would offer ports that stopped existing when the
    // cable moved.
    handle('serial-list-ports', () => serial.listPorts());

    /* ---------------- Port forwarding ---------------- */

    /** Name a forward the way its row in the tunnels view does. */
    const describeForward = (tabId, tunnelId) => {
        const found = tunnels.list(tabId).find(entry => entry.id === tunnelId);
        if (!found) return tunnelId;
        return found.name ? `${found.name} (${describeTunnel(found)})` : describeTunnel(found);
    };

    const logTunnel = (action, tabId, tunnelId, result) => {
        activity.record({
            category: 'connection',
            action,
            outcome: result?.success ? 'info' : 'failure',
            target: describeForward(tabId, tunnelId),
            detail: 'Port forward',
            message: result?.success ? '' : (result?.message || ''),
            ...ssh.describe(tabId),
        });
        return result;
    };

    handle('tunnels-list', (event, tabId) => tunnels.list(tabId));
    // Called after the host's tunnel list is edited, so what runs matches what
    // is configured without needing a reconnect.
    handle('tunnels-sync', (event, { tabId, hostId }) => tunnels.sync(tabId, hostId));
    handle('tunnels-start', (event, { tabId, tunnelId }) =>
        logTunnel('tunnel.start', tabId, tunnelId, tunnels.start(tabId, tunnelId)));
    handle('tunnels-stop', (event, { tabId, tunnelId }) =>
        logTunnel('tunnel.stop', tabId, tunnelId, tunnels.stop(tabId, tunnelId)));
    handle('tunnels-start-all', (event, tabId) => tunnels.startAll(tabId));
    handle('tunnels-stop-all', (event, tabId) => tunnels.stopAll(tabId));


    /* ---------------- Import from other apps ---------------- */

    handle('import-paths', () => importer.defaultPaths());
    handle('import-detect', () => importer.detect());
    handle('import-scan', (event, options) => importer.scan(options || {}));
    // Only the selections cross the bridge; the files (or the registry) are
    // re-read here, so no host key or private key is ever taken on the
    // renderer's word.
    handle('import-apply', (event, options) => {
        const result = importer.apply(options || {});
        const sourceLabels = { putty: 'PuTTY', kitty: 'KiTTY', mobaxterm: 'MobaXterm' };
        activity.record({
            category: 'data',
            action: 'import.apply',
            outcome: result?.success === false ? 'failure' : 'success',
            target: sourceLabels[options?.source] || 'OpenSSH config',
            // The per-host saves are already logged one by one by the store;
            // this is the line that says the batch happened at all.
            detail: [
                result?.hosts?.imported ? `${result.hosts.imported} host(s)` : '',
                result?.keys?.imported ? `${result.keys.imported} key(s)` : '',
                result?.knownHosts?.imported ? `${result.knownHosts.imported} known host(s)` : '',
                result?.folders?.created ? `${result.folders.created} folder(s)` : '',
                // Which hosts are now relayed through a bastion is a routing
                // change, not a count of records, so it is named separately.
                result?.hosts?.relayed ? `${result.hosts.relayed} linked to a jump host` : '',
            ].filter(Boolean).join(' · ') || 'Nothing imported',
            message: result?.notes?.join('; ') || '',
        });
        return result;
    });

    /* ---------------- Backup ----------------
     *
     * The decrypted payload never crosses the bridge. `inspect` holds it here
     * under a token and hands back counts, exactly as a freshly generated key
     * is claimed by reference, so the renderer can show what a file contains
     * and offer a merge choice without ever holding the credentials in it.
     */

    handle('backup-export', async (event, { passphrase } = {}) => {
        const problem = backup.validatePassphrase(passphrase);
        if (problem) return { success: false, message: problem };

        // Before the dialog: a locked vault would export blanks, and finding
        // that out after picking a filename is a worse way to learn it.
        let payload;
        try {
            // Flush first: the history file lags the live conversations by seconds.
            conversationArchive.flush();
            payload = {
                ...store.exportAll(),
                knownHosts: knownHosts.exportAll(),
                agents: agents.exportAll(),
                conversations: conversationArchive.read(),
                assistant: assistantSettings.exportAll(),
                secrets: aiSecrets.exportAll(),
                memory: memory.exportAll(),
                procedures: procedures.exportAll(),
                jobs: jobs.exportAll(),
                sessionLog: sessionLog.exportAll(),
            };
        } catch (error) {
            return { success: false, message: error.message };
        }

        const stamp = new Date().toISOString().slice(0, 10);
        const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
            title: 'Save encrypted backup',
            defaultPath: `cloudblast-backup-${stamp}.cbbackup`,
            filters: [{ name: 'CloudBlast backup', extensions: ['cbbackup'] }],
        });
        if (canceled || !filePath) return { success: false, canceled: true };

        try {
            backup.writeFile(filePath, backup.seal(payload, passphrase));
        } catch (error) {
            activity.record({
                category: 'security',
                action: 'backup.export',
                outcome: 'failure',
                target: filePath,
                message: error.message,
            });
            return { success: false, message: `Could not write the backup: ${error.message}` };
        }

        // Worth a line precisely because it is the one operation that takes
        // every stored credential off this machine in a single file.
        activity.record({
            category: 'security',
            action: 'backup.export',
            target: filePath,
            detail: `${payload.hosts.length} host(s), ${payload.keys.length} key(s)`,
        });

        return {
            success: true,
            path: filePath,
            counts: {
                hosts: payload.hosts.length,
                folders: payload.folders.length,
                keys: payload.keys.length,
                snippets: payload.snippets.length,
                proxies: payload.proxies.length,
                knownHosts: Object.keys(payload.knownHosts).length,
                agents: payload.agents.agents.length,
                conversations: payload.conversations.length,
                secrets: Object.keys(payload.secrets).length,
                memory: Object.values(payload.memory).reduce((sum, entries) => sum + entries.length, 0),
                jobs: payload.jobs.length,
            },
        };
    });

    handle('backup-inspect', async (event, { passphrase, filePath } = {}) => {
        let target = filePath;
        if (!target) {
            const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
                title: 'Open encrypted backup',
                properties: ['openFile'],
                filters: [
                    { name: 'CloudBlast backup', extensions: ['cbbackup'] },
                    { name: 'All Files', extensions: ['*'] },
                ],
            });
            if (canceled || filePaths.length === 0) return { success: false, canceled: true };
            target = filePaths[0];
        }

        let envelope;
        try {
            envelope = backup.readFile(target);
        } catch (error) {
            return { success: false, message: error.message };
        }

        let payload;
        try {
            payload = backup.unseal(envelope, passphrase);
        } catch (error) {
            return { success: false, message: error.message };
        }
        if (!payload) {
            return { success: false, message: 'Wrong passphrase, or the file has been altered' };
        }

        const token = `backup-${++promptCounter}`;
        pendingBackups.set(token, payload);

        return {
            success: true,
            token,
            path: target,
            createdAt: envelope.createdAt || '',
            appVersion: envelope.app || '',
            summary: { ...store.previewImport(payload), ...previewBackupSections(payload) },
            knownHosts: Object.keys(payload.knownHosts || {}).length,
        };
    });

    handle('backup-restore', (event, { token, overwrite } = {}) => {
        const payload = pendingBackups.get(token);
        if (!payload) {
            return { success: false, message: 'That backup is no longer open. Choose the file again.' };
        }
        pendingBackups.delete(token);

        try {
            const overwrite = Boolean(overwrite);
            // The store first: a locked vault throws here, before anything
            // else has been touched.
            const result = store.importAll(payload, { overwrite });
            const hostKeys = knownHosts.importAll(payload.knownHosts, { overwrite });
            const agentResult = agents.importAll(payload.agents, { overwrite });
            const secretResult = aiSecrets.importAll(payload.secrets, { overwrite });
            const assistantResult = assistantSettings.importAll(payload.assistant, { overwrite });
            const memoryResult = memory.importAll(payload.memory, { overwrite });
            // A backup from before the maps of procedures has none, which reads as nothing to add.
            const procedureResult = procedures.importAll(payload.procedures, { overwrite });
            const jobResult = jobs.importAll(payload.jobs, { overwrite });
            const sessionLogResult = sessionLog.importAll(payload.sessionLog, { overwrite });
            const conversationResult = assistant.importConversations(payload.conversations, { overwrite });

            // A restore writes records straight into the stores rather than
            // through the save paths, so nothing else would report it.
            activity.record({
                category: 'security',
                action: 'backup.restore',
                target: 'Encrypted backup',
                detail: [
                    `${result.hosts.added} host(s) added`,
                    result.hosts.replaced ? `${result.hosts.replaced} replaced` : '',
                    `${result.keys.added} key(s) added`,
                    agentResult.added ? `${agentResult.added} agent(s) added` : '',
                    conversationResult.added ? `${conversationResult.added} conversation(s) added` : '',
                    jobResult.added ? `${jobResult.added} job(s) added` : '',
                    overwrite ? 'existing records overwritten' : 'existing records kept',
                ].filter(Boolean).join(' · '),
            });

            return {
                success: true,
                ...result,
                knownHosts: hostKeys,
                agents: agentResult,
                secrets: secretResult,
                assistant: assistantResult,
                memory: memoryResult,
                procedures: procedureResult,
                jobs: jobResult,
                sessionLog: sessionLogResult,
                conversations: conversationResult,
            };
        } catch (error) {
            activity.record({
                category: 'security',
                action: 'backup.restore',
                outcome: 'failure',
                target: 'Encrypted backup',
                message: error.message,
            });
            return { success: false, message: error.message };
        }
    });

    /** Drop a payload the user decided not to restore, rather than holding it. */
    handle('backup-discard', (event, token) => {
        pendingBackups.delete(token);
        return true;
    });

    /* ---------------- Host monitoring ---------------- */

    handle('monitor-status', () => monitor.status());

    handle('monitor-configure', (event, patch) => monitor.configure(patch || {}));

    handle('monitor-check-now', () => monitor.checkNow());

    /* ---------------- SSH agent ---------------- */

    handle('agent-status', (event, agentPath) => agent.probe(agentPath));
    handle('agent-default-path', () => ({
        path: agent.defaultAgentPath(),
        location: agent.describeLocation(agent.defaultAgentPath()),
    }));
    // Resize travels over the session's MessagePort, not IPC.

    /* ---------------- SFTP: browsing ---------------- */

    handle('sftp-init', (event, tabId) => sftp.init(tabId));
    handle('sftp-close', (event, tabId) => sftp.close(tabId));
    handle('sftp-list', (event, { tabId, remotePath }) => sftp.list(tabId, remotePath));
    handle('sftp-home', (event, tabId) => sftp.home(tabId));
    handle('sftp-realpath', (event, { tabId, remotePath }) => sftp.realpath(tabId, remotePath));
    handle('sftp-stat', (event, { tabId, remotePath, follow }) =>
        sftp.stat(tabId, remotePath, { follow }));
    handle('sftp-disk-usage', (event, { tabId, remotePath }) =>
        sftp.diskUsage(tabId, remotePath));

    /* ---------------- SFTP: mutations ----------------
     *
     * Every one of these changes something on a server, which is the half of
     * "who changed what" that happens outside this app's own store. They are
     * logged here rather than inside sftp.js because this is where the user's
     * intent is still legible: one entry per action taken, not one per file a
     * recursive walk happened to touch.
     */

    const logFile = async (action, tabId, target, detail, run) => {
        const result = await run();
        activity.record({
            category: 'files',
            action,
            outcome: result?.success ? 'success' : 'failure',
            target,
            detail,
            message: result?.success ? '' : (result?.message || ''),
            ...ssh.describe(tabId),
        });
        return result;
    };

    handle('sftp-mkdir', (event, { tabId, remotePath }) =>
        logFile('file.mkdir', tabId, remotePath, 'Folder created', () => sftp.mkdir(tabId, remotePath)));

    handle('sftp-create-file', (event, { tabId, remotePath }) =>
        logFile('file.create', tabId, remotePath, 'File created', () => sftp.createFile(tabId, remotePath)));

    handle('sftp-delete', (event, { tabId, remotePaths }) => {
        const targets = Array.isArray(remotePaths) ? remotePaths : [remotePaths];
        return logFile(
            'file.delete',
            tabId,
            targets[0] || '',
            targets.length > 1 ? `and ${targets.length - 1} more` : '',
            () => sftp.remove(tabId, remotePaths),
        );
    });

    handle('sftp-rename', (event, { tabId, oldPath, newPath }) =>
        logFile('file.rename', tabId, oldPath, `to ${newPath}`, () =>
            sftp.rename(tabId, oldPath, newPath)));

    handle('sftp-chmod', (event, { tabId, remotePath, mode, recursive }) =>
        logFile(
            'file.chmod',
            tabId,
            remotePath,
            `${((mode || 0) & 0o7777).toString(8).padStart(4, '0')}${recursive ? ', recursively' : ''}`,
            () => sftp.chmod(tabId, remotePath, mode, { recursive }),
        ));

    handle('sftp-copy', (event, { tabId, sources, destinationDir, move }) => {
        const list = Array.isArray(sources) ? sources : [sources];
        return logFile(
            move ? 'file.move' : 'file.copy',
            tabId,
            list[0] || '',
            [`to ${destinationDir}`, list.length > 1 ? `and ${list.length - 1} more` : '']
                .filter(Boolean).join(' · '),
            () => sftp.transferRemote(tabId, sources, destinationDir, { move }),
        );
    });

    /* ---------------- Activity log ----------------
     *
     * Behind the same lock as everything else: the log names every server this
     * machine reaches and every path that was touched on them, which is worth
     * as much to someone snooping as the host list itself.
     */

    handle('activity-list', (event, options) => activity.list(options || {}));
    handle('activity-summary', () => activity.summary());
    handle('activity-clear', () => activity.clear());

    handle('activity-export', async () => {
        const stamp = new Date().toISOString().slice(0, 10);
        const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
            title: 'Export activity log',
            defaultPath: `cloudblast-activity-${stamp}.json`,
            filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (canceled || !filePath) return { success: false, canceled: true };

        const entries = activity.exportAll();
        try {
            fs.writeFileSync(filePath, JSON.stringify({
                exportedAt: new Date().toISOString(),
                exportedBy: activity.actor(),
                entries,
            }, null, 2), 'utf8');
        } catch (error) {
            return { success: false, message: `Could not write the log: ${error.message}` };
        }

        return { success: true, path: filePath, count: entries.length };
    });

    /* ---------------- Session transcripts ----------------
     *
     * The output half of the audit trail. Everything here is about files on
     * this machine and the setting that governs them; the bytes themselves
     * never come back through the bridge, so the renderer can start, stop and
     * find a transcript without ever being handed its contents.
     */

    handle('session-log-config', () => sessionLog.getConfig());
    handle('session-log-configure', (event, patch) => sessionLog.setConfig(patch || {}));
    handle('session-log-status', (event, tabId) => sessionLog.status(tabId));
    handle('session-log-list', (event, options) => sessionLog.list(options || {}));

    // Recording this one session while the global setting is off. The host is
    // resolved from the live session rather than passed in, so the renderer
    // cannot name a file after a server it is not actually connected to.
    handle('session-log-start', (event, tabId) => {
        const session = ssh.get(tabId);
        if (!session) return { success: false, message: 'That session is not connected' };

        const filePath = sessionLog.start(tabId, {
            hostName: session.hostName,
            address: session.address,
            hostId: session.hostId,
            force: true,
        });

        return filePath
            ? { success: true, ...sessionLog.status(tabId) }
            : { success: false, message: 'Could not open a log file. Check the folder in Settings.' };
    });

    handle('session-log-stop', (event, tabId) => {
        const filePath = sessionLog.close(tabId, { reason: 'stopped' });
        return { success: Boolean(filePath), path: filePath || '', ...sessionLog.status(tabId) };
    });

    handle('session-log-choose-directory', async () => {
        const { directory } = sessionLog.getConfig();
        const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
            title: 'Where to keep session logs',
            defaultPath: directory,
            properties: ['openDirectory', 'createDirectory'],
        });
        if (canceled || !filePaths?.[0]) return { success: false, canceled: true };

        return { success: true, config: sessionLog.setConfig({ directory: filePaths[0] }) };
    });

    /** Back to the default folder, without having to navigate to it in a picker. */
    handle('session-log-reset-directory', () =>
        ({ success: true, config: sessionLog.setConfig({ directory: '' }) }));

    handle('session-log-reveal', async (event, filePath) => {
        // Only ever a path this module handed out, so it is checked against the
        // log directory rather than trusted: `showItemInFolder` on an arbitrary
        // string would let the renderer point Explorer anywhere.
        const { directory } = sessionLog.getConfig();
        const resolved = path.resolve(String(filePath || ''));
        const root = path.resolve(directory);

        if (resolved !== root && !resolved.startsWith(root + path.sep)) {
            return { success: false, message: 'That file is not in the session log folder' };
        }

        if (!fs.existsSync(resolved)) return { success: false, message: 'That log is no longer there' };
        shell.showItemInFolder(resolved);
        return { success: true };
    });

    handle('session-log-open-folder', async () => {
        const { directory } = sessionLog.getConfig();
        try {
            fs.mkdirSync(directory, { recursive: true });
        } catch (error) {
            return { success: false, message: error.message };
        }
        const failure = await shell.openPath(directory);
        return failure ? { success: false, message: failure } : { success: true };
    });

    /* ---------------- SFTP: transfers ---------------- */

    handle('sftp-transfer-enqueue', (event, { tabId, ...options }) =>
        transfers.enqueue(tabId, options));
    handle('sftp-transfer-list', (event, tabId) => transfers.list(tabId));
    handle('sftp-transfer-cancel', (event, id) => transfers.cancel(id));
    handle('sftp-transfer-cancel-all', (event, tabId) => transfers.cancelAll(tabId));
    handle('sftp-transfer-retry', (event, id) => transfers.retry(id));
    handle('sftp-transfer-clear', (event, tabId) => transfers.clearFinished(tabId));
    handle('sftp-conflict-response', (event, { requestId, decision }) =>
        transfers.resolveConflict(requestId, decision));

    /* ---------------- SFTP: local editing ---------------- */

    handle('sftp-edit-open', (event, { tabId, remotePath }) =>
        remoteEdit.open(tabId, remotePath));
    handle('sftp-edit-stop', (event, { tabId, remotePath }) =>
        remoteEdit.stop(tabId, remotePath));
    handle('sftp-edit-list', (event, tabId) => remoteEdit.list(tabId));

    /* ---------------- Local filesystem (SFTP targets only) ---------------- */

    handle('local-home', () => ({ success: true, path: app.getPath('downloads') }));
    handle('local-reveal', (event, localPath) => {
        shell.showItemInFolder(localPath);
        return { success: true };
    });

    /* ---------------- External links ---------------- */

    // Terminal output is whatever the far end chose to send, and a link in it
    // is a click target the user did not author. So the scheme is allowlisted
    // rather than filtered: `file:` would open a local path, and the
    // shell:/javascript:/ms-msdt: family are handed to the OS to interpret.
    // Only the two schemes a link in a log is ever meant to be get through.
    handle('open-external', async (event, url) => {
        let parsed;
        try {
            parsed = new URL(String(url));
        } catch {
            return { success: false, message: 'Not a valid URL' };
        }

        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return {
                success: false,
                message: `Refusing to open a ${parsed.protocol.replace(':', '')} link`,
            };
        }

        // `href` rather than the original string: it is the parsed form, so
        // nothing that survived parsing but was not part of the URL goes on
        // to the shell.
        await shell.openExternal(parsed.href);
        return { success: true };
    });

    /* ---------------- Dialogs ---------------- */

    handle('show-save-dialog', (event, { defaultPath, filters, title }) =>
        dialog.showSaveDialog(getWindow(), {
            defaultPath,
            title,
            filters: filters || [{ name: 'All Files', extensions: ['*'] }],
        }));

    handle('show-open-dialog', (event, { properties, filters, defaultPath, title }) =>
        dialog.showOpenDialog(getWindow(), {
            properties: properties || ['openFile'],
            defaultPath,
            title,
            // A directory picker with file filters shows an empty list on Windows.
            filters: properties?.includes('openDirectory')
                ? undefined
                : filters || [{ name: 'All Files', extensions: ['*'] }],
        }));

    /* ---------------- Clipboard ---------------- */

    // The terminal needs clipboard access for copy/paste. Routed through main
    // rather than navigator.clipboard so it works in the sandboxed renderer
    // without a permission prompt.
    handle('clipboard-read-text', () => clipboard.readText());
    handle('clipboard-write-text', (event, text) => {
        clipboard.writeText(typeof text === 'string' ? text : '');
        return true;
    });

    /* ---------------- Screenshots ---------------- */

    handle('screenshot-capture', (event, options) =>
        screenshot.capture(getWindow(), options));
    handle('screenshot-get', (event, id) => screenshot.get(id));
    handle('screenshot-copy', (event, id) => screenshot.copy(id));
    handle('screenshot-save', (event, id) => screenshot.save(id));
    handle('screenshot-reveal', (event, filePath) => screenshot.reveal(filePath));
    handle('screenshot-close', (event) => screenshot.closeViewer(event.sender));

    /* ---------------- Updates ----------------
     *
     * Behind the lock like everything else, which costs nothing: the lock
     * screen shows no title bar and no settings, so there is no update UI to
     * reach while locked. The check on the timer runs in main regardless, so a
     * locked app still knows about a new build by the time it is unlocked.
     */

    handle('updates-status', () => updates.status());
    handle('updates-check', () => updates.check({ manual: true }));
    handle('updates-download', () => updates.download());
    handle('updates-install', () => updates.install());
    handle('updates-open', () => updates.open());
    handle('updates-dismiss', () => updates.dismiss());

    /* ---------------- Assistant ---------------- */

    handle('ai-status', (event, agentId) => assistant.status(typeof agentId === 'string' ? agentId.slice(0, 80) : ''));
    // Brings the runtime up on its own if it has not been asked yet, so a
    // model menu is right the first time it is opened rather than after the
    // first message. Cached from then on; `ai-models` announces the answer.
    handle('ai-model-list', (event, options) => assistant.models(options || {}));
    // Asked by the settings page before an agent is switched on, so a tick that
    // could not have worked is refused while the person is still looking at it.
    handle('ai-detect', (event, provider) => assistant.detect(provider));
    // The installed and newest version of each agent's CLI, for the settings
    // page's update check. Reads only; nothing is installed.
    handle('ai-agent-versions', (event, options) => assistant.agentVersions(options || {}));

    /* ---------------- Agent accounts and limits ---------------- */

    // Every account of every runtime that can hold more than one, and the
    // limits and usage kept for each. See ai/account-actions.js.
    handle('ai-accounts', () => accountActions.overview());
    // Every day of usage kept, per account, for the full-page Usage view.
    handle('ai-usage-history', () => require('./ai/limits').history());
    handle('ai-accounts-add', (event, payload) => accountActions.add(payload));
    handle('ai-accounts-rename', (event, { id, label } = {}) => accountActions.rename(id, label));
    handle('ai-accounts-remove', (event, id) => accountActions.remove(id));
    // Folders in the home directory that look like another login, offered
    // as suggestions when adding one.
    handle('ai-accounts-discover', (event, provider) => accountActions.discover(provider));
    handle('ai-accounts-pick-folder', async () => {
        const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
            title: 'Choose the folder this account signs in from',
            properties: ['openDirectory', 'showHiddenFiles'],
        });
        return canceled ? '' : filePaths[0] || '';
    });
    // Asks the runtime, without sending a message, who the account is and
    // how much of its plan is left. `provider` alone checks every account.
    handle('ai-accounts-check', (event, { provider, accountId } = {}) => (provider
        ? accountActions.check(provider, accountId)
        : accountActions.checkAll()));
    handle('ai-accounts-login', (event, { provider, accountId } = {}) => accountActions.startLogin(provider, accountId));
    handle('ai-accounts-login-submit', (event, { provider, accountId, code } = {}) => accountActions.submitLogin(provider, accountId, code));
    handle('ai-accounts-login-cancel', (event, { provider, accountId } = {}) => accountActions.cancelLogin(provider, accountId));
    // The fleet's shared Claude Code sign-in: whether there is one, making
    // one (the claude.com page shows a code to paste back), and dropping it.
    // The token itself never crosses the bridge.
    handle('ai-fleet-token', () => accountActions.fleetTokenState());
    handle('ai-fleet-token-start', () => accountActions.startFleetToken());
    handle('ai-fleet-token-submit', (event, code) => accountActions.submitFleetToken(code));
    handle('ai-fleet-token-cancel', () => accountActions.cancelFleetToken());
    handle('ai-fleet-token-clear', () => accountActions.clearFleetToken());
    handle('ai-settings-set', (event, patch, agentId = '') => {
        const targetId = typeof agentId === 'string' && agentId.trim() ? agentId.trim().slice(0, 80) : '';
        const before = assistant.settings.get(targetId || undefined);
        // A key in the patch is stored on its own, encrypted, and never
        // written into the settings file. `apiKeyFor` names the runtime.
        if (patch && typeof patch === 'object' && 'apiKey' in patch) {
            const stored = assistant.settings.setApiKey(patch.apiKeyFor || 'openai', patch.apiKey);
            if (stored.error) return { ...assistant.settings.get(targetId || undefined), keyError: stored.error };
        }
        const next = assistant.settings.set(patch, targetId || undefined);
        // Tells any live conversation which of these it has to restart for.
        // The model chip in the composer is expected to change the answer to
        // the next question, not to the next conversation.
        assistant.reconfigure(before, next, next.agentId);
        // A change on the Acestes agent may have fanned out to other agents
        // (global propagation in settings): their conversations restart too,
        // deferred to the next message like any other settings change.
        for (const moved of assistant.settings.takePropagation()) {
            if (moved.agentId !== next.agentId) assistant.reconfigure(moved.before, moved.after, moved.agentId);
        }
        // A mode chosen here is the latest one chosen: new conversations
        // start in it, as they do after a pick on a composer's chip.
        if (before.approval !== next.approval && next.agentId === agents.activeId()) {
            assistant.startModel.remember({ approval: next.approval });
        }

        // Only the settings that widen what the assistant may do are logged. The model and the effort are changed from a chip in the
        // composer several times an hour, and a security log that fills up
        // with them is a security log nobody reads.
        const changes = [];
        if (before.approval !== next.approval) {
            changes.push({ field: 'approvals', from: before.approval, to: next.approval });
        }
        if (before.allowLocalTools !== next.allowLocalTools) {
            changes.push({
                field: 'local tools',
                from: before.allowLocalTools ? 'allowed' : 'blocked',
                to: next.allowLocalTools ? 'allowed' : 'blocked',
            });
        }
        if (Boolean(before.computerUse) !== Boolean(next.computerUse)) {
            changes.push({
                field: 'computer use',
                from: before.computerUse ? 'on' : 'off',
                to: next.computerUse ? 'on' : 'off',
            });
        }
        // Spending on the user's Spaceyard account is a reach of its own.
        if (Boolean(before.spaceyard) !== Boolean(next.spaceyard)) {
            changes.push({
                field: 'cloud sandboxes',
                from: before.spaceyard ? 'on' : 'off',
                to: next.spaceyard ? 'on' : 'off',
            });
        }
        if (Boolean(before.microsandbox) !== Boolean(next.microsandbox)) {
            changes.push({
                field: 'microsandbox',
                from: before.microsandbox ? 'on' : 'off',
                to: next.microsandbox ? 'on' : 'off',
            });
        }
        if (Boolean(before.judge0) !== Boolean(next.judge0)) {
            changes.push({
                field: 'judge0',
                from: before.judge0 ? 'on' : 'off',
                to: next.judge0 ? 'on' : 'off',
            });
        }
        if (Boolean(before.wasmer) !== Boolean(next.wasmer)) {
            changes.push({
                field: 'wasmer',
                from: before.wasmer ? 'on' : 'off',
                to: next.wasmer ? 'on' : 'off',
            });
        }
        // Not a widening, but the one setting here that deletes things, so
        // the record of who chose it sits beside what it deleted.
        if ((before.historyDays || 0) !== (next.historyDays || 0)) {
            const days = value => (value > 0 ? `${value} days` : 'forever');
            changes.push({ field: 'conversation history', from: days(before.historyDays || 0), to: days(next.historyDays || 0) });
        }
        if (changes.length > 0) {
            activity.record({
                category: 'security',
                action: 'assistant.configure',
                outcome: 'info',
                target: agents.get(next.agentId)?.name || 'Assistant',
                detail: `Approvals: ${next.approval}`
                    + `${next.allowLocalTools ? ', local tools allowed' : ''}`
                    + `${next.computerUse ? ', computer use on' : ''}`
                    + `${next.spaceyard ? ', cloud sandboxes on' : ''}`
                    + `${next.microsandbox ? ', microsandbox on' : ''}`
                    + `${next.judge0 ? ', judge0 on' : ''}`
                    + `${next.wasmer ? ', wasmer on' : ''}`
                    + `${next.historyDays > 0 ? `, conversations kept ${next.historyDays} days` : ''}`,
                changes,
            });
        }

        // The settings page and the panel both show some of this, and they are
        // on screen at the same time. Always broadcast the active agent's
        // settings here so listeners bound to the active agent never receive
        // another agent's slice; agent-scoped views re-read their own agent.
        notify('ai-settings', assistant.settings.get());

        // The buddy follows its switch, and who it talks to. See ai/buddy.js.
        buddy.sync().catch(error => console.error('The buddy could not follow its settings:', error.message));

        return next;
    });
    // A conversation a person opens starts on the starred model, else the last
    // one used anywhere in the app. Done here rather than left to the tab, so
    // a message typed before the tab has heard what that is still goes on it.
    handle('ai-conversation-start', (event, payload) => {
        const created = assistant.create(payload || {});
        if (!created?.conversationId) return created;
        const pinned = assistant.startOnPick(created.conversationId);
        return pinned ? { ...created, pinned } : created;
    });
    // The last-used model, effort and mode, this agent's star, and what its
    // next conversation starts on given them.
    handle('ai-start-model', (event, agentId) => {
        const id = typeof agentId === 'string' ? agentId.slice(0, 80) : '';
        return {
            ...assistant.startModel.get(),
            starred: assistant.settings.get(id).starred || null,
            pick: assistant.startPick(id),
        };
    });
    // A model picked in a composer, before or after there is a conversation.
    handle('ai-start-model-remember', (event, pin) => assistant.startModel.remember(pin));
    // The star in one agent's model menu: a pin, or null to let go of it.
    // The settings page shows the star, so it hears about it like any other
    // setting, as the selected agent's (the page shows that one).
    handle('ai-start-model-star', (event, { agentId, pin } = {}) => {
        const next = assistant.starModel(typeof agentId === 'string' ? agentId.slice(0, 80) : '', pin || null);
        notify('ai-settings', assistant.settings.get());
        return next;
    });
    // A whole-app star from an older build becomes every agent's own.
    try {
        assistant.adoptLegacyStar();
    } catch (error) {
        console.error('Could not hand the old star to the agents:', error.message);
    }
    // Every window: a detached chat's menu shows the star too.
    assistant.startModel.onChange(held => broadcast('ai-start-model', held));
    handle('ai-conversation-list', (event, filter) => assistant.list(filter || {}));
    handle('ai-conversation-recent', (event, filter) => assistant.listRecent(filter || {}));
    handle('ai-conversation-older', (event, filter) => assistant.listOlder(filter || {}));
    handle('ai-bot-threads', () => assistant.listBotThreads());
    handle('ai-group-threads', () => assistant.listGroupThreads());
    handle('ai-conversation-meta', (event, conversationId) => assistant.meta(conversationId));
    handle('ai-conversation-history', (event, conversationId, options) => assistant.history(conversationId, options || {}));
    handle('ai-conversation-image', (event, file) => assistant.historyImage(String(file || '')));
    handle('ai-conversation-park', (event, conversationId) => assistant.park(conversationId));
    handle('ai-conversation-warm', (event, conversationId) => assistant.warm(String(conversationId || '')));
    handle('ai-conversation-search', (event, filter) => assistant.search(filter || {}));
    handle('ai-conversation-pin', (event, { conversationId, pinned } = {}) =>
        assistant.pin(String(conversationId || ''), Boolean(pinned)));
    handle('ai-conversation-close', (event, conversationId) => assistant.close(conversationId));
    // The runtime, model, effort and mode one conversation is pinned to. A
    // mode moved from the chip is logged as one moved on the settings page.
    handle('ai-conversation-model', (event, { conversationId, patch } = {}) => {
        const result = assistant.setConversationModel(String(conversationId || ''), patch || {});
        if (result?.mode) {
            activity.record({
                category: 'security',
                action: 'assistant.configure',
                outcome: 'info',
                target: 'Assistant',
                detail: `Approvals: ${result.mode.to}, for one conversation`,
                changes: [{ field: 'approvals', from: result.mode.from, to: result.mode.to }],
            });
        }
        return result;
    });
    // What one turn did to files: the lines, for the card's review, and
    // undoing it. See ai/checkpoints.js.
    handle('ai-turn-changes', (event, { conversationId, turnId } = {}) =>
        assistant.turnChanges(String(conversationId || ''), turnId));
    handle('ai-turn-revert', (event, { conversationId, turnId } = {}) =>
        assistant.revertTurn(String(conversationId || ''), turnId));
    // A new conversation holding this one up to the end of a turn, on the
    // model new conversations start on, like any other a person opens.
    handle('ai-conversation-branch', (event, { conversationId, turnId } = {}) => {
        const result = assistant.branch(String(conversationId || ''), turnId);
        if (result?.success) assistant.startOnPick(result.conversationId);
        return result;
    });
    // A conversation as Markdown text, for the clipboard. `full` is the
    // debugging cut: settings, every tool input, results untruncated.
    handle('ai-conversation-markdown', (event, { conversationId, full } = {}) =>
        assistant.exportMarkdown(String(conversationId || ''), { full: Boolean(full) }) || '');
    // A conversation as Markdown, saved where the user says.
    handle('ai-conversation-export', async (event, conversationId) => {
        const markdown = assistant.exportMarkdown(conversationId);
        if (!markdown) return { success: false, message: 'That conversation is gone' };
        const title = markdown.split('\n')[0].replace(/^#\s*/, '').replace(/[^\w\s-]+/g, '').trim().slice(0, 60) || 'conversation';
        const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
            title: 'Export conversation',
            defaultPath: `${title}.md`,
            filters: [{ name: 'Markdown', extensions: ['md'] }],
        });
        if (canceled || !filePath) return { success: false, canceled: true };
        try {
            fs.writeFileSync(filePath, markdown, 'utf8');
            return { success: true, filePath };
        } catch (error) {
            return { success: false, message: error.message };
        }
    });
    handle('ai-scope', (event, payload) => assistant.setScope(payload?.conversationId, payload || {}));
    handle('ai-send', async (event, payload) => {
        const result = await assistant.send(
            payload?.conversationId,
            payload?.text,
            payload?.images,
            payload?.mentions,
            payload?.files,
            { interactive: true, replyTo: payload?.replyTo || null },
        );
        // What a person sends with is what they are using: the next
        // conversation they open starts there, unless a model is starred.
        if (result?.success) assistant.rememberUsed(payload?.conversationId);
        return result;
    });
    // A `/btw` side question: answered beside the conversation, never in it.
    handle('ai-btw', (event, payload) => assistant.btw(
        String(payload?.conversationId || ''),
        String(payload?.question || '').slice(0, 20000),
    ));
    handle('ai-interrupt', (event, conversationId) => assistant.interrupt(conversationId));

    // The buddy's windows: one is listening and says what it hears, one reads
    // the reply out and says when it has. Taken from those windows only.
    // See ai/buddy.js.
    ipcMain.on('buddy-ready', (event) => {
        buddy.ready(event.sender);
    });
    ipcMain.on('buddy-heard', (event, payload) => {
        if (buddy.isBuddyWindow(event.sender)) buddy.heard(event.sender, payload || {});
    });
    ipcMain.on('buddy-spoke', (event, payload) => {
        if (buddy.isBuddyWindow(event.sender)) buddy.spoke(event.sender, payload || {});
    });
    // For its card in Settings: whether it is on, and whether the agent it
    // talks to may use this computer; and switching that on from the card.
    handle('buddy-status', () => buddy.status());
    handle('buddy-allow-computer', () => {
        const { agentId } = buddy.status();
        const before = assistant.settings.get(agentId || undefined);
        const next = assistant.settings.set({ computerUse: true }, agentId || undefined);
        assistant.reconfigure(before, next, next.agentId);
        for (const moved of assistant.settings.takePropagation()) {
            if (moved.agentId !== next.agentId) assistant.reconfigure(moved.before, moved.after, moved.agentId);
        }
        activity.record({
            category: 'security',
            action: 'assistant.configure',
            outcome: 'info',
            target: 'Assistant',
            detail: 'Computer use on, for the buddy',
            changes: [{ field: 'computer use', from: before.computerUse ? 'on' : 'off', to: 'on' }],
        });
        notify('ai-settings', assistant.settings.get());
        return buddy.status();
    });
    // Its voice: the ElevenLabs, OpenRouter, PersonaPlex, or HuggingFace key
    // goes into the keychain as a shared secret (typed once, never sent back).
    handle('buddy-voice-key', (event, value, engine) => {
        const names = {
            elevenlabs: 'elevenlabs',
            openrouter: 'openrouter',
            personaplex: 'personaplex',
            huggingface: 'huggingface',
        };
        const name = names[engine] || 'elevenlabs';
        const stored = aiSecrets.set(name, String(value ?? '').trim(), '');
        if (stored?.error) return { ...buddy.status(), keyError: stored.error };
        return buddy.status();
    });
    handle('buddy-voices', () => buddy.voices());
    handle('buddy-speech-models', () => buddy.speechModels());
    // Full-duplex voice (PersonaPlex + live mute toggle): mute/unmute button,
    // streaming Ogg-Opus audio from renderer, VAD/utterance events, and local
    // PersonaPlex server controls.
    ipcMain.on('buddy-toggle-mute', (event) => {
        if (buddy.isBuddyWindow(event.sender)) buddy.toggleMute(event.sender);
    });
    ipcMain.on('buddy-duplex-audio', (event, payload) => {
        if (buddy.isBuddyWindow(event.sender)) buddy.duplexAudio(event.sender, payload || {});
    });
    ipcMain.on('buddy-duplex-event', (event, payload) => {
        if (buddy.isBuddyWindow(event.sender)) buddy.duplexEvent(event.sender, payload || {});
    });
    handle('buddy-personaplex-probe', (event, url) => buddy.probePersonaPlex(url));
    handle('buddy-personaplex-status', () => buddy.personaPlexStatus());
    handle('buddy-personaplex-install', () => buddy.installPersonaPlex());
    handle('buddy-personaplex-start', () => buddy.startPersonaPlex());
    handle('buddy-personaplex-stop', () => buddy.stopPersonaPlex());
    // The notch's agents: where they are, so that place alone takes the
    // mouse, and the one clicked. See `hit` and `choose` in ai/buddy.js.
    ipcMain.on('buddy-hit', (event, rect) => {
        if (buddy.isBuddyWindow(event.sender)) buddy.hit(event.sender, rect || null);
    });
    ipcMain.on('buddy-pick-agent', (event, payload) => {
        buddy.pick(event.sender, payload || {});
    });
    // The notch dragged somewhere else, and kept there. See `moveNotch`.
    ipcMain.on('buddy-place', (event, payload) => {
        buddy.moveNotch(event.sender, payload || {});
    });
    // The cursor this moment, asked once a frame by the mark as it follows.
    ipcMain.handle('buddy-cursor-now', (event) => buddy.cursorNow(event.sender));
    // The notch's buttons while the agent works: stop it, or open its chat.
    ipcMain.on('buddy-stop', (event) => {
        buddy.stopTurn(event.sender);
    });
    ipcMain.on('buddy-open', (event) => {
        buddy.openInApp(event.sender);
    });
    handle('buddy-voice-try', (event, options) => buddy.tryVoice({
        voiceId: String(options?.voiceId || ''),
        model: String(options?.model || ''),
        // In the tone picked, and the voice it would say it in.
        tone: String(options?.tone || ''),
        note: typeof options?.note === 'string' ? options.note : null,
        engine: ['system', 'elevenlabs', 'openrouter'].includes(options?.engine) ? options.engine : '',
    }));

    /* ---------------- Channels ---------------- */

    // Telegram, Discord, Slack and Matrix, each by name. A bot's credentials
    // cross the bridge once, renderer to main, when they are pasted; they are
    // never sent back. See channels/config.js.
    handle('channels-status', () => channels.status());
    handle('channels-connect', (event, name, credentials) => channels.connect(String(name || ''), credentials));
    handle('channels-disconnect', (event, name) => channels.disconnect(String(name || '')));
    handle('channels-pair', (event, name) => channels.pair(String(name || '')));
    handle('channels-pair-cancel', (event, name) => channels.cancelPair(String(name || '')));
    handle('channels-unpair', (event, name) => channels.unpair(String(name || '')));
    handle('channels-update', (event, name, patch) => channels.update(String(name || ''), patch));
    handle('channels-test', (event, name) => channels.test(String(name || '')));

    /* ---------------- Devices ---------------- */

    // The user's other Acestes installs. No key crosses the bridge: the
    // renderer sees device names and states, and the invite code, which is
    // meant to be copied to the other machine.
    handle('fleet-status', () => fleet.status());
    handle('fleet-create', (event, options) => fleet.createFleet(options || {}));
    handle('fleet-invite', (event, options) => fleet.invite(options || {}));
    handle('fleet-peek', (event, code) => fleet.peek(String(code || '')));
    handle('fleet-probe', (event, url) => fleet.probe(String(url || '')));
    handle('fleet-connected', (event, on) => fleet.setConnected(Boolean(on)));
    handle('fleet-join', (event, options) => fleet.join(options || {}));
    handle('fleet-remove', (event, deviceId) => fleet.remove(String(deviceId || '')));
    handle('fleet-leave', () => fleet.leave());
    handle('fleet-rename', (event, name) => fleet.rename(String(name || '')));
    handle('fleet-lock', (event, on) => fleet.setLock(Boolean(on)));
    handle('fleet-placement', (event, jobId, where) => fleet.setPlacement(String(jobId || ''), String(where || 'any')));
    handle('fleet-placement-of', (event, jobId) => fleet.placementOf(String(jobId || '')));
    handle('fleet-sync-now', () => fleet.syncNow());
    // Which computer a conversation runs on, for a mirror's header.
    handle('ai-remote-of', (event, conversationId) => assistant.remoteOf(conversationId));
    handle('fleet-hub', (event, options) => fleet.setHub(options || {}));

    // The two answers the window owes the main process: whether a tool call may
    // go ahead, and whether it managed to open or close the session it was
    // asked to.
    handle('ai-approval-response', (event, payload) => assistant.respondToApproval(payload || {}));
    handle('ai-action-response', (event, payload) => assistant.respondToAction(payload || {}));
    // And a third: the answer to a question the agent asked with ask_user.
    handle('ai-question-response', (event, payload) => assistant.respondToQuestion(payload || {}));
    // A live chart: the points so far for a window opening it mid-watch, and
    // its stop button. The samples themselves arrive on `ai-metric`.
    handle('ai-metric-snapshot', (event, watchId) => assistant.metricSnapshot(watchId));
    handle('ai-metric-stop', (event, watchId) => assistant.stopMetric(watchId));
    // Live app preview probe: check if a local or Spaceyard preview URL is up.
    handle('ai-preview-probe', (event, url) => assistant.probePreview(url));

    /* ---------------- Runs ---------------- */

    handle('runs-list', (event, filter) => runs.list(filter || {}));
    handle('runs-get', (event, runId) => {
        const run = runs.get(runId);
        return run ? { ...run, steps: runs.steps(runId) } : null;
    });
    handle('runs-usage', (event, filter) => runs.usage(filter || {}));
    handle('runs-trace', (event, runId) => runs.trace(runId));
    handle('runs-cancel', (event, runId) => assistant.cancelRun(runId));
    handle('runs-remove', (event, runId) => runs.remove(runId));

    /* ---------------- Jobs ---------------- */

    handle('jobs-list', (event, filter) => jobs.list(filter || {}).map(assistant.publicJob));
    handle('jobs-create', (event, spec) => {
        const result = jobs.create({ ...(spec || {}), createdBy: 'user' });
        return result.error ? result : { job: assistant.publicJob(result.job) };
    });
    handle('jobs-update', (event, payload) => {
        const result = jobs.update(payload?.id, payload?.patch || {});
        return result.error ? result : { job: assistant.publicJob(result.job) };
    });
    handle('jobs-remove', (event, jobId) => jobs.remove(jobId));
    handle('jobs-run-now', (event, jobId) => scheduler.runNow(jobId));
    // The token is shown once, to be pasted where the webhook is sent from.
    handle('jobs-token', (event, jobId) => jobs.get(jobId)?.token || '');
    // "grok 4.6 xhigh" to a runtime, a model and an effort, for the dialog.
    handle('jobs-resolve-model', (event, { agentId, query } = {}) => assistant.resolveModel(agentId, query));
    // The next few times a schedule fires, before it is saved.
    handle('jobs-preview', (event, { schedule, count } = {}) => jobs.preview(schedule, { count: Number(count) || 3 }));
    // The job library: templates, and one filled in as a spec to review or
    // save. Nothing is created until the page sends the spec to jobs-create.
    handle('jobs-templates', (event, filter) => jobTemplates.list(filter || {}));
    handle('jobs-template-instantiate', (event, { template, values, tz, agentId, name } = {}) => (
        jobTemplates.instantiate(template, values || {}, { tz, agentId, name })
    ));

    /* ---------------- Tasks Board ---------------- */

    handle('tasks-list', (event, filter) => tasks.list(filter || {}));
    handle('tasks-get', (event, taskId) => tasks.getWithEvents(taskId));
    handle('tasks-create', (event, spec) => {
        const result = tasks.create({ ...(spec || {}), createdBy: 'user' });
        if (!result.error) scheduler.wake();
        return result;
    });
    handle('tasks-create-plan', (event, payload) => {
        const result = tasks.createPlan(payload?.tasks || [], { ...(payload?.common || {}), createdBy: 'user' });
        if (!result.error) scheduler.wake();
        return result;
    });
    handle('tasks-update', (event, payload) => tasks.update(payload?.id, payload?.patch || {}));
    handle('tasks-comment', (event, payload) => {
        const taskId = payload?.id || payload?.taskId;
        const text = String(payload?.text || '').trim();
        if (!taskId || !text) return { error: 'A task id and message are required.' };
        const existing = tasks.get(taskId);
        if (existing?.status === 'blocked' && payload?.unblock !== false) {
            return assistant.unblockTask(taskId, text);
        }
        return tasks.postEvent(taskId, {
            kind: payload?.kind || 'comment',
            author: 'user',
            authorName: 'You',
            text,
        });
    });
    handle('tasks-unblock', (event, payload) => assistant.unblockTask(payload?.id || payload?.taskId, payload?.answer || ''));
    handle('tasks-reopen', (event, payload) => tasks.reopen(payload?.id || payload?.taskId, { note: payload?.note || '' }));
    handle('tasks-run-now', (event, payload) => {
        const id = typeof payload === 'string' ? payload : (payload?.id || payload?.taskId);
        return tasks.runNow(id, { force: Boolean(payload?.force) });
    });
    handle('tasks-cancel', (event, payload) => {
        const id = typeof payload === 'string' ? payload : (payload?.id || payload?.taskId);
        const existing = tasks.get(id);
        if (existing?.conversationId && assistant.isBusy(existing.conversationId)) {
            assistant.interrupt(existing.conversationId).catch(() => {});
        }
        return tasks.cancel(id, { reason: typeof payload === 'object' ? (payload?.reason || '') : '' });
    });
    handle('tasks-remove', (event, taskId) => ({ ok: tasks.remove(taskId) }));

    /* ---------------- Connectors library (MCP) ---------------- */

    handle('mcp-library-list', (event, filter) => mcpLibrary.list(filter || {}));
    handle('mcp-library-search', (event, payload) => {
        if (payload && typeof payload === 'object') {
            return mcpLibrary.search(payload.query || '', {
                limit: payload.limit,
                cursor: payload.cursor,
                browse: Boolean(payload.browse),
            });
        }
        return mcpLibrary.search(payload || '');
    });
    // A template plus its values to a server record, without saving it: the
    // page saves through agents-save like any other edit.
    handle('mcp-library-instantiate', async (event, { template, values, name, fallback, agentId } = {}) => {
        const found = await mcpLibrary.resolve(template, fallback || null);
        if (!found) return { error: 'No such template.' };
        // A token typed into the form is stored as the agent the server is
        // for: the one named, else the one selected, whose page this is.
        const owner = agents.get(String(agentId || ''))?.id || agents.activeId();
        return mcpLibrary.instantiate(found, values || {}, { name: name || '', agentId: owner });
    });

    /* ---------------- Agents ---------------- */

    /* ---------------- Secrets ---------------- */

    // Names only ever cross the bridge. A value goes in once, from the
    // settings page or a question card, and comes back to nobody.
    // Each is the agent's the page is showing, the selected one unless it
    // names another: an agent's keychain holds its own secrets, and the
    // shared ones every agent may use.
    const secretOwner = (agentId) => (agents.get(String(agentId || ''))?.id || agents.activeId());
    handle('secrets-list', (event, agentId) => aiSecrets.list(secretOwner(agentId)));
    handle('secrets-set', (event, { name, value, agentId } = {}) =>
        aiSecrets.set(String(name || ''), String(value ?? ''), secretOwner(agentId)));
    // A shared one is removed as shared: it is on the page, so it is the
    // user's to delete, whichever agent they are looking through.
    handle('secrets-remove', (event, { name, agentId, shared } = {}) =>
        aiSecrets.remove(String(name || ''), shared ? '' : secretOwner(agentId)));

    // Cloud sandboxes: the Spaceyard key, kept as the shared secret
    // `spaceyard` (typed once, never sent back; empty removes it), and a
    // check that Spaceyard takes it. An agent's own `spaceyard` secret, saved
    // from a chat, counts too, as it does when the agent uses it. See
    // ai/spaceyard.js.
    handle('spaceyard-status', (event, agentId) => ({ hasKey: aiSecrets.has(spaceyard.KEY_NAME, secretOwner(agentId)) }));
    handle('spaceyard-key', (event, value, agentId) => {
        const stored = aiSecrets.set(spaceyard.KEY_NAME, String(value ?? '').trim(), '');
        const status = { hasKey: aiSecrets.has(spaceyard.KEY_NAME, secretOwner(agentId)) };
        return stored?.error ? { ...status, keyError: stored.error } : status;
    });
    handle('spaceyard-check', (event, agentId) => spaceyard.check(aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId))));
    handle('spaceyard-sandboxes', (event, conversationId) => assistant.sandboxes(String(conversationId || '')));
    handle('spaceyard-stream', async (event, { uuid, viewOnly = false, ttl = 3600, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.stream(key, uuid, { viewOnly: Boolean(viewOnly), ttl });
        if (!result.ok && (result.status === 404 || result.status === 409)) {
            assistant.sandboxGone(uuid);
        }
        return result;
    });
    handle('spaceyard-files-list', async (event, { uuid, path: dirPath, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.listFiles(key, uuid, { path: dirPath });
        if (!result.ok && result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-files-read', async (event, { uuid, path: filePath, forceBase64 = false, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.readFile(key, uuid, { path: filePath, forceBase64: Boolean(forceBase64) });
        if (!result.ok && result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-files-write', async (event, { uuid, path: filePath, content, encoding = 'utf8', mode, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.writeFile(key, uuid, { path: filePath, content, encoding, mode });
        if (!result.ok && result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-files-mkdir', async (event, { uuid, path: dirPath, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.mkdir(key, uuid, { path: dirPath });
        if (!result.ok && result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-files-delete', async (event, { uuid, path: targetPath, recursive = false, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.deleteFile(key, uuid, { path: targetPath, recursive: Boolean(recursive) });
        if (!result.ok && result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-ports-list', async (event, { uuid, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.listPorts(key, uuid);
        if (result.ok) assistant.setSandboxPorts(uuid, result.ports);
        else if (result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-ports-expose', async (event, { uuid, port, ttl, rotate, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.exposePort(key, uuid, { port, ttl, rotate });
        if (result.ok) assistant.upsertSandboxPort(uuid, result);
        else if (result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });
    handle('spaceyard-ports-revoke', async (event, { uuid, port, agentId } = {}) => {
        const key = aiSecrets.read(spaceyard.KEY_NAME, secretOwner(agentId));
        const result = await spaceyard.revokePort(key, uuid, { port });
        if (result.ok) assistant.removeSandboxPort(uuid, port);
        else if (result.status === 409) assistant.sandboxGone(uuid);
        return result;
    });

    // Microsandbox: encrypted keys stored in keychain (`microsandbox` for cloud,
    // `microsandbox-local` for optional local auth) and Test Connection check.
    handle('microsandbox-status', (event, agentId) => {
        const owner = secretOwner(agentId);
        return {
            hasCloudKey: aiSecrets.has(microsandbox.CLOUD_KEY_NAME, owner),
            hasLocalKey: aiSecrets.has(microsandbox.LOCAL_KEY_NAME, owner),
        };
    });
    handle('microsandbox-key', (event, { mode = 'cloud', value = '', agentId } = {}) => {
        const owner = secretOwner(agentId);
        const keyName = mode === 'local' ? microsandbox.LOCAL_KEY_NAME : microsandbox.CLOUD_KEY_NAME;
        const stored = aiSecrets.set(keyName, String(value ?? '').trim(), '');
        const status = {
            hasCloudKey: aiSecrets.has(microsandbox.CLOUD_KEY_NAME, owner),
            hasLocalKey: aiSecrets.has(microsandbox.LOCAL_KEY_NAME, owner),
        };
        return stored?.error ? { ...status, keyError: stored.error } : status;
    });
    handle('microsandbox-check', (event, { agentId, mode, localUrl, cloudUrl, namespace, timeout } = {}) => {
        const owner = secretOwner(agentId);
        const current = assistant.settings.get(agentId);
        const targetMode = microsandbox.cleanMode(mode || current.microsandboxMode);
        const keyName = targetMode === 'cloud' ? microsandbox.CLOUD_KEY_NAME : microsandbox.LOCAL_KEY_NAME;
        return microsandbox.check({
            mode: targetMode,
            localUrl: localUrl ?? current.microsandboxLocalUrl,
            cloudUrl: cloudUrl ?? current.microsandboxCloudUrl,
            namespace: namespace ?? current.microsandboxNamespace,
            timeout: timeout ?? current.microsandboxTimeout,
            apiKey: aiSecrets.read(keyName, owner),
        });
    });

    // Judge0: bring-your-own-key encrypted credentials (`judge0-token`,
    // `judge0-user`, `judge0-rapidapi`) and Test Connection check.
    handle('judge0-status', (event, agentId) => {
        const owner = secretOwner(agentId);
        return {
            hasToken: aiSecrets.has(judge0.TOKEN_KEY_NAME, owner),
            hasUser: aiSecrets.has(judge0.USER_KEY_NAME, owner),
            hasRapidApiKey: aiSecrets.has(judge0.RAPIDAPI_KEY_NAME, owner),
        };
    });
    handle('judge0-key', (event, { kind = 'rapidapi', value = '', agentId } = {}) => {
        const owner = secretOwner(agentId);
        const keyName = kind === 'token'
            ? judge0.TOKEN_KEY_NAME
            : (kind === 'user' ? judge0.USER_KEY_NAME : judge0.RAPIDAPI_KEY_NAME);
        const stored = aiSecrets.set(keyName, String(value ?? '').trim(), '');
        const status = {
            hasToken: aiSecrets.has(judge0.TOKEN_KEY_NAME, owner),
            hasUser: aiSecrets.has(judge0.USER_KEY_NAME, owner),
            hasRapidApiKey: aiSecrets.has(judge0.RAPIDAPI_KEY_NAME, owner),
        };
        return stored?.error ? { ...status, keyError: stored.error } : status;
    });
    handle('judge0-check', (event, { agentId, mode, baseUrl, rapidApiHost, timeout } = {}) => {
        const owner = secretOwner(agentId);
        const current = assistant.settings.get(agentId);
        const targetMode = judge0.cleanMode(mode || current.judge0Mode);
        return judge0.check({
            mode: targetMode,
            baseUrl: baseUrl ?? current.judge0BaseUrl,
            rapidApiHost: rapidApiHost ?? current.judge0RapidApiHost,
            timeout: timeout ?? current.judge0Timeout,
            authToken: aiSecrets.read(judge0.TOKEN_KEY_NAME, owner),
            authUser: aiSecrets.read(judge0.USER_KEY_NAME, owner),
            rapidApiKey: aiSecrets.read(judge0.RAPIDAPI_KEY_NAME, owner),
        });
    });

    // Wasmer: embedded WebAssembly/WASIX SDK or local CLI, optional personal
    // access token stored encrypted in keychain (`wasmer-token`), and Test Connection.
    handle('wasmer-status', (event, agentId) => {
        const owner = secretOwner(agentId);
        return {
            hasToken: aiSecrets.has(wasmer.TOKEN_KEY_NAME, owner),
        };
    });
    handle('wasmer-key', (event, { value = '', agentId } = {}) => {
        const owner = secretOwner(agentId);
        const stored = aiSecrets.set(wasmer.TOKEN_KEY_NAME, String(value ?? '').trim(), '');
        const status = {
            hasToken: aiSecrets.has(wasmer.TOKEN_KEY_NAME, owner),
        };
        return stored?.error ? { ...status, keyError: stored.error } : status;
    });
    handle('wasmer-check', (event, { agentId, mode, registryUrl, timeout } = {}) => {
        const owner = secretOwner(agentId);
        const current = assistant.settings.get(agentId);
        const targetMode = wasmer.cleanMode(mode || current.wasmerMode);
        return wasmer.check({
            mode: targetMode,
            registryUrl: registryUrl ?? current.wasmerRegistryUrl,
            timeout: timeout ?? current.wasmerTimeout,
            apiKey: aiSecrets.read(wasmer.TOKEN_KEY_NAME, owner),
        });
    });

    /* ---------------- Files ---------------- */

    // The agent's files, as the Files page shows them: the agent's own and
    // the shared ones. The user may change either; see ai/files.js. Paths
    // to add come from the user's own dialog or drop, never from a page that
    // names one on its own, and the bytes on disk are opened or copied out
    // here rather than handed across.
    const fileOwner = secretOwner;
    const filesChanged = (agentId) => notify('inventory-changed', { kind: 'files', agentId: fileOwner(agentId) });
    const addPaths = async (agentId, paths) => {
        const owner = fileOwner(agentId);
        const result = { added: [], errors: [] };
        for (const filePath of paths) {
            const kept = await aiFiles.add({ fromPath: filePath, source: filePath }, owner);
            if (kept.error) result.errors.push({ path: filePath, message: kept.error });
            else result.added.push(kept.file);
        }
        if (result.added.length) filesChanged(owner);
        return result;
    };
    handle('files-list', (event, agentId) => aiFiles.list(fileOwner(agentId)));
    handle('files-add', async (event, agentId) => {
        const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
            title: 'Add files',
            properties: ['openFile', 'multiSelections'],
        });
        if (canceled || !filePaths?.length) return { canceled: true, added: [], errors: [] };
        return addPaths(agentId, filePaths);
    });
    // Dropped on the page: the paths preload resolved from the File objects.
    handle('files-add-paths', async (event, { agentId, paths } = {}) => (
        addPaths(agentId, (Array.isArray(paths) ? paths : []).map(String).filter(Boolean).slice(0, 100))
    ));
    handle('files-update', async (event, { agentId, id, patch } = {}) => {
        const result = await aiFiles.update(String(id || ''), fileOwner(agentId), patch || {}, { asUser: true });
        if (!result.error) filesChanged(agentId);
        return result;
    });
    handle('files-remove', async (event, { agentId, id } = {}) => {
        const result = await aiFiles.remove(String(id || ''), fileOwner(agentId), { asUser: true });
        if (!result.error) filesChanged(agentId);
        return result;
    });
    // Opened with whatever the OS opens that kind of file with. On the
    // stored copy itself, so an edit made there is the file's new contents.
    handle('files-open', async (event, { agentId, id } = {}) => {
        const where = aiFiles.pathOf(String(id || ''), fileOwner(agentId));
        if (!where) return { success: false, message: 'That file is not in this inventory.' };
        const problem = await shell.openPath(where);
        return problem ? { success: false, message: problem } : { success: true };
    });
    handle('files-reveal', (event, { agentId, id } = {}) => {
        const where = aiFiles.pathOf(String(id || ''), fileOwner(agentId));
        if (!where) return { success: false, message: 'That file is not in this inventory.' };
        shell.showItemInFolder(where);
        return { success: true };
    });
    handle('files-export', async (event, { agentId, id } = {}) => {
        const owner = fileOwner(agentId);
        const file = aiFiles.get(String(id || ''), owner);
        const where = aiFiles.pathOf(String(id || ''), owner);
        if (!file || !where) return { success: false, message: 'That file is not in this inventory.' };
        const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
            title: 'Save a copy',
            defaultPath: path.join(app.getPath('downloads'), file.name),
        });
        if (canceled || !filePath) return { success: false, canceled: true };
        try {
            await fs.promises.copyFile(where, filePath);
        } catch (error) {
            return { success: false, message: `Could not write the file: ${error.message}` };
        }
        return { success: true, path: filePath };
    });

    handle('agents-list', () => agents.snapshot());
    handle('agents-select', (event, id) => {
        const result = agents.select(String(id || ''));
        // The settings on screen are the selected agent's, so a change of
        // agent is a change of settings to everything showing them.
        notify('ai-settings', assistant.settings.get());
        return result;
    });
    handle('agents-save', (event, payload) => {
        // A server whose definition changed has to be asked again before
        // the page can say anything about it; a status earned by the old
        // command would be a lie about the new one.
        const before = payload?.id ? (agents.get(payload.id)?.mcpServers || []).map(server => ({ ...server })) : [];
        const result = agents.save(payload || {});
        if (payload?.id && Array.isArray(payload.mcpServers)) {
            const after = agents.get(payload.id)?.mcpServers || [];
            for (const server of before) {
                const now = after.find(entry => entry.id === server.id);
                if (!now || JSON.stringify(now) !== JSON.stringify(server)) mcpProbe.forget(server.id);
            }
        }
        return result;
    });
    // Whether the agent's MCP servers answer: what is already known, and a
    // fresh handshake with one of them or with all.
    handle('agents-server-statuses', (event, agentId) => mcpProbe.known(String(agentId || '')));
    handle('agents-server-check', (event, { agentId, serverId } = {}) => (
        serverId
            ? mcpProbe.check(String(agentId || ''), String(serverId))
            : mcpProbe.checkAll(String(agentId || ''))
    ));
    handle('agents-remove', (event, id) => {
        const gone = String(id || '');
        const result = agents.remove(gone);
        // Its chats go to whichever agent is selected now rather than to
        // nobody: a conversation with no agent is one no page would list.
        if (!result.error) {
            assistant.reassign(gone, result.activeId);
            memory.moveAll(gone, result.activeId);
            procedures.moveAll(gone, result.activeId);
            // Its terminals go with it: they belonged to the project, and no
            // chat left shows them. Anything running in one (a dev server) is
            // ended along with the shell.
            localTerminal.destroyGroup(localTerminal.groupForAgent(gone));
            aiFiles.moveAll(gone, result.activeId);
            notify('ai-settings', assistant.settings.get());
            // Its container and workspace go with it. Best effort: Docker may
            // not be running, and an orphan container is a `docker rm` away.
            container.remove(gone).catch(() => {});
            // Its to-do list too: no project left to show it.
            todos.forget(gone);
            groups.pruneAgent(gone);
        }
        return result;
    });

    handle('groups-list', () => groups.snapshot());
    handle('groups-create', (event, payload) => {
        const valid = new Set(agents.snapshot().agents.map(a => a.id));
        return groups.create(payload || {}, valid);
    });
    handle('groups-update', (event, payload) => {
        const valid = new Set(agents.snapshot().agents.map(a => a.id));
        const res = groups.update(payload || {}, valid);
        if (res?.group?.conversationId) {
            const conv = assistant.get(res.group.conversationId);
            if (conv && conv.kind === 'group') {
                conv.title = res.group.name;
                conv.memberAgentIds = res.group.memberAgentIds.slice();
                conversationArchive.save(conv.id);
            }
        }
        return res;
    });
    handle('groups-remove', (event, id) => {
        const res = groups.remove(String(id || ''));
        if (res?.removed && res?.group?.conversationId) {
            assistant.close(res.group.conversationId).catch(() => {});
        }
        return res;
    });

    // The project panel: each project's to-do list, and git in its folders.
    // Every git call names the project, and git.js refuses a repository
    // that is not one of that project's folders.
    handle('todos-list', (event, agentId) => todos.list(agentId));
    handle('todos-add', (event, { agentId, text } = {}) => todos.add(agentId, text));
    handle('todos-update', (event, { agentId, id, patch } = {}) => todos.update(agentId, id, patch || {}));
    handle('todos-remove', (event, { agentId, id } = {}) => todos.remove(agentId, id));
    handle('todos-clear-done', (event, agentId) => todos.clearDone(agentId));

    const gitAgent = (agentId) => {
        const agent = agents.get(String(agentId || ''));
        if (!agent) throw new Error('No such project.');
        return agent;
    };
    handle('git-repos', (event, agentId) => git.repos(gitAgent(agentId)));
    handle('git-status', (event, { agentId, repo } = {}) => git.status(gitAgent(agentId), repo));
    handle('git-diff', (event, { agentId, repo, path: file, untracked } = {}) => (
        git.diff(gitAgent(agentId), repo, file, { untracked: Boolean(untracked) })
    ));
    handle('git-commit', (event, { agentId, repo, message, paths } = {}) => (
        git.commit(gitAgent(agentId), repo, { message, paths })
    ));
    handle('git-push', (event, { agentId, repo } = {}) => git.push(gitAgent(agentId), repo));

    /* ---------------- Sandbox ---------------- */

    // Whether Docker is there, and whether this agent's container is. Asked
    // by the settings page before the container switch is offered.
    handle('sandbox-status', (event, agentId) => container.status(String(agentId || agents.activeId())));
    // A fresh container from the same envelope: what "reset" means.
    handle('sandbox-reset', async (event, agentId) => {
        const id = String(agentId || agents.activeId());
        const result = await container.reset(id, agents.sandbox(id));
        return result.ok ? { ok: true } : { ok: false, error: result.message };
    });
    // A folder to grant. The dialog is the grant: the path comes from the
    // user's own click, never from the agent.
    handle('sandbox-choose-folder', async () => {
        const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
            title: 'Choose a folder the agent may use',
            properties: ['openDirectory', 'createDirectory'],
        });
        if (canceled || !filePaths?.[0]) return { canceled: true };
        return { path: filePaths[0] };
    });

    /* ---------------- Memory ---------------- */

    // What an agent remembers, for the page that shows it. An entry saved
    // from here is the user's own note; the agent's arrive through its tools.
    handle('memory-list', (event, agentId) => memory.list(String(agentId || agents.activeId())));
    handle('memory-save', (event, { agentId, id, text, tags, kind } = {}) => {
        const owner = String(agentId || agents.activeId());
        return id
            ? memory.update(owner, id, { text, tags, kind })
            : memory.add(owner, { text, tags, kind, source: 'user' });
    });
    handle('memory-remove', (event, { agentId, id } = {}) =>
        memory.remove(String(agentId || agents.activeId()), String(id || ''), { reason: 'Deleted on the Memory page' }));
    // Out of the bin, where a deleted or tidied-away note waits a month.
    handle('memory-restore', (event, { agentId, id } = {}) =>
        memory.restore(String(agentId || agents.activeId()), String(id || '')));
    // By meaning as well as by word, the same search the agent's recall runs.
    handle('memory-search', (event, { agentId, query, limit } = {}) =>
        memory.search(String(agentId || agents.activeId()), String(query || ''), limit || 20));
    handle('memory-status', (event, agentId) => memory.status(String(agentId || agents.activeId())));

    // Tidying: where it stands (and what the last one changed), one now, and
    // the last one taken back. See memory-tidy.js.
    handle('memory-tidy-state', (event, agentId) => {
        const owner = String(agentId || agents.activeId());
        return { ...memory.tidyState(owner), running: assistant.memoryTidyRunning(owner) };
    });
    handle('memory-tidy', (event, agentId) =>
        assistant.tidyMemory(String(agentId || agents.activeId()), { manual: true }));
    handle('memory-tidy-undo', (event, agentId) => memory.undoTidy(String(agentId || agents.activeId())));

    // One agent's notebook as a JSON file, and a file like it read into
    // another. The file is plain text on purpose: the notes are what the
    // page shows anyway, and nothing secret belongs in them.
    handle('memory-export', async (event, agentId) => {
        const owner = String(agentId || agents.activeId());
        const name = agents.get(owner)?.name || '';
        const payload = memory.exportAgent(owner, { name });
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'agent';
        const stamp = new Date().toISOString().slice(0, 10);
        const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
            title: 'Export memory',
            defaultPath: `${slug}-memory-${stamp}.json`,
            filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (canceled || !filePath) return { success: false, canceled: true };
        try {
            fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
        } catch (error) {
            return { success: false, message: `Could not write the file: ${error.message}` };
        }
        return { success: true, path: filePath, count: payload.entries.length };
    });

    handle('memory-import', async (event, agentId) => {
        const owner = String(agentId || agents.activeId());
        const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
            title: 'Import memory',
            properties: ['openFile'],
            filters: [
                { name: 'JSON', extensions: ['json'] },
                { name: 'All Files', extensions: ['*'] },
            ],
        });
        if (canceled || !filePaths?.[0]) return { success: false, canceled: true };

        let payload;
        try {
            // A full notebook is a few megabytes; anything far past that is
            // not one, and is not worth reading whole to find that out.
            if (fs.statSync(filePaths[0]).size > 64 * 1024 * 1024) {
                return { success: false, message: 'That file is too large to be a memory export' };
            }
            payload = JSON.parse(fs.readFileSync(filePaths[0], 'utf8').replace(/^﻿/, ''));
        } catch {
            return { success: false, message: 'That file is not valid JSON' };
        }

        const result = memory.importAgent(owner, payload);
        if (!result) return { success: false, message: 'That file holds no notes' };

        // What an agent remembers goes into every conversation it has, so a
        // batch of it arriving from a file is worth a line.
        activity.record({
            category: 'data',
            action: 'memory.import',
            target: agents.get(owner)?.name || 'Agent',
            detail: `${result.added} note(s) added, ${result.updated} updated, ${result.skipped} skipped`
                + ` from ${path.basename(filePaths[0])}`,
        });
        return { success: true, ...result };
    });

    /* ---------------- Procedures ---------------- */

    // The maps an agent keeps of how apps go, for the page that shows them.
    // The agent and its refiner write them (see ai/procedures.js); from here
    // a person takes a step, a transition or a whole map out, and undoes the
    // last change. What they change is theirs, and is not put on trial.
    handle('procedures-list', (event, agentId) => procedures.list(String(agentId || agents.activeId())));
    handle('procedures-edit', (event, { agentId, app, edits } = {}) =>
        procedures.apply(String(agentId || agents.activeId()), String(app || ''), edits || {}, {
            by: 'user',
            reason: 'Changed on the Memory page',
        }));
    handle('procedures-undo', (event, { agentId, app } = {}) =>
        procedures.undo(String(agentId || agents.activeId()), String(app || '')));
    handle('procedures-remove', (event, { agentId, app } = {}) =>
        procedures.remove(String(agentId || agents.activeId()), String(app || '')));

    /* ---------------- Assistant: windows of its own ---------------- */

    // The composer's microphone, transcribed here, by the engine and model
    // chosen in Settings. See ai/speech.js.
    speech.setNotifier(state => broadcast('ai-speech', state));
    handle('ai-transcribe', async (event, payload) => {
        const current = assistant.settings.get();
        if (!current.voiceInput) return { text: '', error: 'Voice input is switched off in Settings.' };
        try {
            return await speech.transcribe(payload?.samples, {
                engine: current.voiceEngine,
                model: current.voiceModel,
                language: current.voiceLanguage,
                appLanguage: payload?.language || '',
            });
        } catch (error) {
            return { text: '', error: error.message };
        }
    });
    handle('ai-speech-status', (event, options) => speech.status({ fresh: Boolean(options?.fresh) }));
    // Installing Faster-Whisper's package is the user's to start, from Settings.
    handle('ai-speech-install', () => speech.install());
    // A live engine's model (Parakeet, Nemotron), fetched ahead of the first
    // use, from Settings: the one named, or the one chosen.
    handle('ai-speech-download', async (event, engine) => {
        const live = speech.liveEngine(engine) || speech.liveEngine(assistant.settings.get().voiceEngine) || speech.parakeet;
        try {
            await live.download();
            return { ok: true };
        } catch (error) {
            return { ok: false, error: error.message };
        }
    });

    // Live dictation (Parakeet or Nemotron, as Settings says): audio streamed
    // in while the user talks, the words so far sent back to the window that
    // is listening, the rest handed over on stop. See ai/live-speech.js.
    handle('ai-dictation-start', (event) => {
        const current = assistant.settings.get();
        if (!current.voiceInput) return { error: 'Voice input is switched off in Settings.' };
        const sender = event.sender;
        return speech.dictation.start(current.voiceEngine, {
            language: current.voiceLanguage || '',
            onUpdate: (update) => {
                if (!sender.isDestroyed()) sender.send('ai-dictation', update);
            },
        });
    });
    ipcMain.on('ai-dictation-audio', (event, id, samples) => {
        if (vault.isLocked()) return;
        speech.dictation.audio(id, samples);
    });
    handle('ai-dictation-stop', (event, id) => speech.dictation.stop(id));
    handle('ai-dictation-cancel', (event, id) => speech.dictation.cancel(id));

    // Lifting tabs into a window, and what that window is told. See
    // `ai/windows.js`. The parent is whichever window asked, so a window
    // detached from a detached window opens beside that one.
    handle('ai-window-open', (event, payload) =>
        aiWindows.open(BrowserWindow.fromWebContents(event.sender) || getWindow(), payload?.conversationIds || []));
    handle('ai-window-tabs', (event) => aiWindows.tabs(event.sender));
    handle('ai-window-tabs-set', (event, conversationIds) => aiWindows.setTabs(event.sender, conversationIds));
    handle('ai-window-reattach', (event, conversationIds) => aiWindows.reattach(event.sender, conversationIds));
    handle('ai-window-close', (event) => aiWindows.closeWindow(event.sender));
    handle('ai-in-view-set', (event, conversationIds) => aiWindows.setInView(event.sender, conversationIds));

    // The main window saying which terminals are open and which is in front,
    // relayed to every detached window; and a detached window asking to be
    // taken to a page only the main window has.
    handle('ai-context-set', (event, context) => aiWindows.setContext(context));
    handle('ai-context', () => aiWindows.getContext());
    handle('ai-navigate-main', (event, nav) => {
        const window = getWindow();
        if (!window || window.isDestroyed()) return { success: false };
        if (window.isMinimized()) window.restore();
        window.focus();
        window.webContents.send('ai-navigate', { nav: String(nav || '') });
        return { success: true };
    });

    /* ---------------- Acestes Cloud ---------------- */

    handle('cloud-status', () => cloud.status());
    handle('cloud-login', async (event, options) => {
        const result = await cloud.startLogin(options || {});
        return {
            started: Boolean(result?.started),
            already: Boolean(result?.already),
            authUrl: result?.authUrl || '',
        };
    });
    handle('cloud-login-cancel', () => cloud.cancelLogin());
    handle('cloud-sync', (event, options) => cloud.sync(options || {}));
    handle('cloud-logout', () => cloud.logout());
    handle('cloud-config', (event, patch) => cloud.setConfig(patch || {}));
    handle('cloud-bridge-sync', () => cloud.bridgeSync());
    handle('cloud-open', (event, subpath) => cloud.openCloud(subpath || ''));

    /* ---------------- Startup ---------------- */

    // Read from the system on every call rather than cached, because the user
    // can turn this off somewhere that is not this app.
    handle('startup-status', () => startup.status());
    handle('startup-set-enabled', (event, enabled) => startup.setEnabled(enabled));

    /* ---------------- Failover ---------------- */

    // Restart after a crash or hang, and resume the work cut short. See failover.js.
    handle('failover-status', () => failover.status());
    handle('failover-set-enabled', (event, enabled) => failover.setEnabled(enabled));

    /* ---------------- Resources ---------------- */

    handle('app-memory', () => resources.memory());
    handle('keep-awake-status', () => resources.awakeStatus());
    handle('keep-awake-set', (event, on) => resources.setAwake(Boolean(on)));

    /* ---------------- Window ---------------- */

    // The window the call came from, not the main window: the assistant's own
    // windows are frameless too and draw the same three buttons.
    const windowOf = (event) => BrowserWindow.fromWebContents(event.sender) || getWindow();

    ipcMain.on('window-minimize', (event) => windowOf(event)?.minimize());
    ipcMain.on('window-maximize', (event) => {
        const window = windowOf(event);
        if (!window) return;
        if (window.isMaximized()) window.unmaximize();
        else window.maximize();
    });
    ipcMain.on('window-close', (event) => windowOf(event)?.close());
    ipcMain.on('open-devtools', (event) => windowOf(event)?.webContents.toggleDevTools());
    ipcMain.on('reload-window', (event) => windowOf(event)?.reload());
    ipcMain.on('force-quit', () => app.quit());
}

/** Deny any prompt still waiting when the window goes away, and drop unsaved keys. */
function cancelPendingPrompts() {
    for (const resolve of pendingHostKeyPrompts.values()) resolve(false);
    pendingHostKeyPrompts.clear();
    // null, not an empty answer set: a round nobody can answer must end the
    // attempt rather than hand the server blanks and spend a login try.
    for (const resolve of pendingAuthPrompts.values()) resolve(null);
    pendingAuthPrompts.clear();
    pendingKeys.clear();
    // Decrypted credentials from a backup nobody is going to restore now.
    pendingBackups.clear();
    // A turn a chat app is following is ended by this too, and the chat is
    // told so rather than left watching a typing indicator.
    channels.appClosing();
    // A tool call waiting on an approval nobody can give any more. Ending the
    // conversations denies them, which is the right answer once the window
    // that would have said yes has gone.
    assistant.shutdown();
    // A sign-in waiting on a browser holds a listener open; it goes too.
    accountActions.shutdown();
    cloud.cancelLogin();
}

module.exports = { register, cancelPendingPrompts };
