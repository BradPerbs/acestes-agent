const { app } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
// Lazy proxy so limit checks and binary discovery do not load ~90 Zod tool schemas.
let catalogModule = null;
const loadCatalog = () => (catalogModule || (catalogModule = require('../tools')));
const catalog = new Proxy({}, {
    get(_target, prop) { return loadCatalog()[prop]; },
    has(_target, prop) { return prop in loadCatalog(); },
    ownKeys() { return Reflect.ownKeys(loadCatalog()); },
    getOwnPropertyDescriptor(_target, prop) { return Object.getOwnPropertyDescriptor(loadCatalog(), prop); },
});
const sandboxLib = require('../sandbox');

/**
 * The Claude Code provider.
 *
 * Drives @anthropic-ai/claude-agent-sdk, which is the Claude Code harness as a
 * library. The CLI it spawns is the user's own install, found by `findClaude`
 * below, and on a machine already signed in to Claude Code it uses that login:
 * the common case here stores no credential of ours at all, which is the point
 * of leading with this provider rather than a raw API client.
 *
 * Nothing is bundled. The SDK ships the CLI as an optional platform package
 * carrying a 253MB binary, which the build excludes; see the `files` list in
 * package.json. That is the whole reason the installer is the size it is, and
 * a copy frozen at whatever version shipped is worse than the one the user
 * keeps updated anyway.
 *
 * Everything specific to that SDK lives in this file. The tool catalog, the
 * prompt and the orchestrator above it are written against a neutral shape, so
 * adding a second provider means writing a sibling of this file and nothing
 * else.
 *
 * The SDK is ESM and this process is CommonJS, so it is reached through a
 * dynamic import, resolved once and reused.
 */

/**
 * The name of our in-process MCP server, which the SDK prefixes onto every
 * tool: `run_command` reaches the model as `mcp__remote__run_command`.
 *
 * Deliberately says what the tools do rather than whose product they ship in.
 * A model reading `mcp__remote__read_file` knows the file is on the far end of
 * a session; a brand name in that slot tells it nothing and reads as noise.
 */
const SERVER_NAME = 'remote';

/**
 * The scale, low to high, for filtering what a model says it supports.
 *
 * Taken from the settings rather than written again here, so a level this
 * reports can always be saved: a runtime that grows a sixth one would
 * otherwise have it offered in the menu and silently refused by the store.
 */
const EFFORT_LEVELS = [...require('../settings').EFFORTS];

/** The first of these names the env has a value for, or ''. */
function envValue(env, ...names) {
    for (const name of names) {
        if (env?.[name]) return env[name];
    }
    return '';
}

/** Entries of a directory, or none if it is missing or unreadable. */
function readdir(readdirSync, directory) {
    try {
        return readdirSync(directory);
    } catch {
        return [];
    }
}

/** Segment by segment, so 2.1.221 sorts above 2.1.99 rather than below it. */
function compareVersions(left, right) {
    for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
        const difference = (left[i] || 0) - (right[i] || 0);
        if (difference) return difference;
    }
    return 0;
}

/**
 * The copies of Claude Code that editor extensions carry, newest first.
 *
 * These come before a standalone install for a reason worth writing down. The
 * extension is updated by the editor, and its directory names the version, so
 * which one is newest can be known without running anything. A standalone
 * install updates itself, and that can quietly stop: a half-finished update
 * leaves a zero-byte file where the new version should be and the old binary
 * still in place, so the machine goes on answering from a months-old model
 * list with nothing to show that anything is wrong.
 *
 * Nothing here reads the installer's own `versions` or staging directories.
 * Those are its business, and on a machine where an update has stalled the
 * newest thing in them is precisely the broken one.
 */
function extensionRoots({ readdirSync, paths, home }) {
    const editors = ['.vscode', '.vscode-insiders', '.cursor', '.windsurf'];
    const found = [];

    for (const editor of editors) {
        const directory = paths.join(home, editor, 'extensions');
        for (const entry of readdir(readdirSync, directory)) {
            // The platform and architecture follow the version in the name.
            // They are not matched on: an editor only ever installs the build
            // for the machine it is on, and guessing at the spelling of that
            // suffix on a platform this has not seen would fail closed. The
            // trailing dash is optional for the same reason, so a build that
            // is not platform-specific still reads as one of these.
            const named = /^anthropic\.claude-code-(\d+(?:\.\d+)*)(?:-|$)/.exec(entry);
            if (!named) continue;

            // Two layouts, in the order the extension itself tries them: a
            // directory per platform and architecture, then a flat one. The
            // per-platform names carry a `-musl` suffix on the Linux builds
            // that need it, so they are read off the disk rather than spelled
            // out here, which would mean repeating the extension's own libc
            // detection to get them wrong somewhere.
            const resources = paths.join(directory, entry, 'resources');
            const targets = paths.join(resources, 'native-binaries');
            const roots = readdir(readdirSync, targets)
                .map(target => paths.join(targets, target));
            roots.push(paths.join(resources, 'native-binary'));

            found.push({ version: named[1].split('.').map(Number), roots });
        }
    }

    return found
        .sort((a, b) => compareVersions(b.version, a.version))
        .flatMap(entry => entry.roots);
}

/**
 * The copies the Claude desktop app downloads for its Code tab, newest first.
 *
 * The app keeps them in its own data folder, `claude-code/<version>/`, and
 * since about 2.1.286 one folder deeper, under a build hash:
 * `claude-code/2.1.295/d2e29494ec83/claude.exe`. Both layouts are read. A
 * person with only the desktop app has Claude Code this way and nowhere else.
 *
 * On Windows the data folder is `%APPDATA%\Claude` for the downloaded
 * installer, but the Store (MSIX) build has its `%APPDATA%` redirected into
 * its package, so the same folder is on disk under
 * `%LOCALAPPDATA%\Packages\Claude_<publisher>\LocalCache\Roaming\Claude`, even
 * though the app's own log names the `%APPDATA%` path. `Claude-3p` is the
 * folder the app uses in its third-party-provider mode. On a Mac the binary
 * sits inside an app bundle in the version folder; that layout is taken from
 * reports rather than seen here. There is no desktop app on Linux.
 */
function desktopAppBinaries({ readdirSync, paths, platform, env, home }) {
    const windows = platform === 'win32';
    if (!windows && platform !== 'darwin') return [];

    const NAMES = ['Claude', 'Claude-3p'];
    const dataFolders = [];
    if (windows) {
        const appData = envValue(env, 'APPDATA', 'AppData');
        if (appData) dataFolders.push(...NAMES.map(name => paths.join(appData, name)));
        const localAppData = envValue(env, 'LOCALAPPDATA', 'LocalAppData');
        const packages = localAppData ? paths.join(localAppData, 'Packages') : '';
        for (const entry of packages ? readdir(readdirSync, packages) : []) {
            if (!/^Claude_/i.test(entry)) continue;
            dataFolders.push(...NAMES.map(name => paths.join(packages, entry, 'LocalCache', 'Roaming', name)));
        }
    } else {
        dataFolders.push(...NAMES.map(name => paths.join(home, 'Library', 'Application Support', name)));
    }

    const binaries = windows
        ? ['claude.exe']
        : [paths.join('claude.app', 'Contents', 'MacOS', 'claude'), 'claude'];
    const found = [];
    for (const folder of dataFolders) {
        const store = paths.join(folder, 'claude-code');
        for (const version of readdir(readdirSync, store)) {
            if (!/^\d+(?:\.\d+)*$/.test(version)) continue;
            const directory = paths.join(store, version);
            const builds = readdir(readdirSync, directory)
                .filter(entry => /^[0-9a-f]{6,64}$/i.test(entry))
                .map(entry => paths.join(directory, entry));
            found.push({
                version: version.split('.').map(Number),
                files: [...builds, directory].flatMap(root => binaries.map(binary => paths.join(root, binary))),
            });
        }
    }
    return found
        .sort((a, b) => compareVersions(b.version, a.version))
        .flatMap(entry => entry.files);
}

/**
 * Every place a Claude Code install puts its binary, best first.
 *
 * Editor extensions lead, newest version first, for the reason given above
 * them. Then PATH, because someone who has put the CLI somewhere of their own
 * has already said where it is. Then the installers' own locations, which is
 * what a packaged app actually needs: Electron inherits the PATH of whatever
 * launched it, and a desktop shortcut has a far shorter one than a shell does,
 * so the binary a terminal finds instantly is routinely invisible here.
 *
 * Real executables only. The SDK spawns what it is handed through
 * `child_process.spawn` with no shell, and Node refuses to start a `.cmd` or
 * `.bat` that way, so accepting an npm shim would mean resolving a path that
 * then fails to launch with nothing useful to say about why. If that ever
 * needs supporting, the SDK takes a `spawnClaudeCodeProcess` option and
 * `cross-spawn` is already a dependency.
 */
function claudeCandidates({
    platform = process.platform,
    env = process.env,
    home = os.homedir(),
    readdirSync = fs.readdirSync,
} = {}) {
    const windows = platform === 'win32';
    // Both halves named outright rather than leaning on the host's `path` and
    // `path.delimiter`, which are the same thing in production and are not
    // under test: the platform is an argument here, so the separators have to
    // follow it rather than the machine running the check.
    const paths = windows ? path.win32 : path.posix;
    const name = windows ? 'claude.exe' : 'claude';
    const pathEntries = String(envValue(env, 'PATH', 'Path', 'path'))
        .split(windows ? ';' : ':')
        .filter(Boolean);
    const roots = [
        ...extensionRoots({ readdirSync, paths, home }),
        ...pathEntries,
        paths.join(home, '.local', 'bin'),
    ];

    const appData = windows ? envValue(env, 'APPDATA', 'AppData') : '';
    const localAppData = windows ? envValue(env, 'LOCALAPPDATA', 'LocalAppData') : '';
    const programFiles = windows ? envValue(env, 'ProgramFiles', 'PROGRAMFILES') : '';

    if (windows) {
        if (localAppData) roots.push(paths.join(localAppData, 'Programs', 'claude'));
    } else {
        roots.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin');
    }

    // What the installer that predated the native one used, still the only
    // copy on a machine that has not been through an update since.
    roots.push(paths.join(home, '.claude', 'local'));

    if (windows) {
        // winget installs Claude Code as a portable package: the exe in a
        // folder of its own under Packages, and a link to it under Links. The
        // Links folder is added to PATH by that install, which an app already
        // running never sees, so both are named here. The package folder is
        // for a machine where winget could not make the link and put the
        // package folder on PATH instead. Per user first, then machine-wide.
        for (const base of [localAppData && paths.join(localAppData, 'Microsoft', 'WinGet'), programFiles && paths.join(programFiles, 'WinGet')]) {
            if (!base) continue;
            roots.push(paths.join(base, 'Links'));
            const packages = paths.join(base, 'Packages');
            for (const entry of readdir(readdirSync, packages)) {
                if (/^Anthropic\.ClaudeCode_/i.test(entry)) roots.push(paths.join(packages, entry));
            }
        }
    }

    const candidates = roots.filter(Boolean).map(root => paths.join(root, name));

    if (windows) {
        // `npm i -g @anthropic-ai/claude-code` leaves only `claude.cmd` shims
        // on PATH, which cannot be spawned (see above), but the package's
        // postinstall copies the real binary to `bin/claude.exe` inside it.
        // Looked for under every PATH folder, since an npm prefix (nvm, a
        // custom one) is a PATH folder with `node_modules` beside its shims,
        // and under npm's default prefix, which a PATH read when the app
        // started may not have had yet.
        const prefixes = [...pathEntries, appData && paths.join(appData, 'npm')];
        for (const prefix of prefixes.filter(Boolean)) {
            candidates.push(paths.join(prefix, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', name));
        }
    }

    // The Claude desktop app's own copy is not one of these: it is the
    // Claude Desktop agent's, a runtime of its own (providers/claude-desktop.js).

    return [...new Set(candidates)];
}

/**
 * Where the Claude Desktop agent looks: only the desktop app's own copies.
 * Same arguments as `claudeCandidates`, for the same reason.
 */
function desktopClaudeCandidates({
    platform = process.platform,
    env = process.env,
    home = os.homedir(),
    readdirSync = fs.readdirSync,
} = {}) {
    const paths = platform === 'win32' ? path.win32 : path.posix;
    return [...new Set(desktopAppBinaries({ readdirSync, paths, platform, env, home }))];
}

/**
 * Below this, a Windows candidate is not a Claude Code binary.
 *
 * The npm package ships a few hundred bytes of shell script at `bin/claude.exe`
 * and only replaces it with the real binary in its postinstall. An install
 * that skipped that (`--ignore-scripts`, `--omit=optional`) leaves the stub,
 * which exists and will not launch. 4096 is the size the package's own
 * installer uses to tell the stub from the binary. Windows only: on the other
 * platforms a small `claude` can be a real launcher script.
 */
const WINDOWS_STUB_SIZE = 4096;

/**
 * The user's own Claude Code, or '' if this machine has none.
 *
 * Nothing is bundled. Codex and OpenCode have always run the CLI already on
 * the machine, under the login already on it, and this is the same bargain:
 * the app carries no copy of a runtime, ships no credential, and does not go
 * stale the week Claude Code updates.
 */
/**
 * The MCP servers from the agent's inventory, in the shape the SDK takes.
 * Shared with every other runtime: see mcp-config.js.
 */
const { agentServers } = require('../mcp-config');

function findClaude(options = {}) {
    return firstUsable(claudeCandidates, options);
}

/** The Claude desktop app's own Claude Code, for the Claude Desktop agent, or ''. */
function findDesktopClaude(options = {}) {
    return firstUsable(desktopClaudeCandidates, options);
}

/**
 * The binary a run uses: the desktop app's copy for the Claude Desktop agent,
 * the user's own install for Claude Code. Every function here that starts the
 * CLI goes through this, so the one module serves both agents, told apart by
 * the provider on the settings (claude-desktop.js always sets it).
 */
function executableFor(settings = {}) {
    return settings?.provider === 'claude-desktop' ? findDesktopClaude() : findClaude();
}

/** What to say when that binary is not there, in the terms of the agent asked for. */
function missingMessage(settings = {}) {
    return settings?.provider === 'claude-desktop'
        ? 'The Claude desktop app\'s Claude Code was not found. Open the Code tab in the Claude app once, so it downloads it.'
        : 'Claude Code is not installed on this machine.';
}

function firstUsable(listCandidates, options = {}) {
    const platform = options.platform || process.platform;
    const accessSync = options.accessSync || fs.accessSync;
    const statSync = options.statSync || fs.statSync;
    const candidates = listCandidates({
        platform,
        env: options.env || process.env,
        home: options.home || os.homedir(),
        readdirSync: options.readdirSync || fs.readdirSync,
    });

    const smallest = platform === 'win32' ? WINDOWS_STUB_SIZE : 1;
    for (const candidate of candidates) {
        try {
            accessSync(candidate, platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK);
            // An update that died part way through leaves a real file of zero
            // bytes behind, which passes every existence check and then will
            // not start. That is not a hypothetical: it is what a stalled
            // self-update looks like on disk, and the symptom without this is
            // an assistant that cannot say why it will not run. On Windows the
            // npm package's placeholder is skipped the same way.
            if (statSync(candidate).size >= smallest) return candidate;
        } catch {
            // Keep looking.
        }
    }
    return '';
}

/**
 * What the installed Claude Code says it can run, as the app needs it.
 *
 * The alternative was a list of models written here and kept in step by hand,
 * which is wrong twice over: it goes stale the week a model ships, and it
 * offers every effort level for every model when support is per model. The
 * runtime knows both, so it is asked.
 *
 * `effort` is three-valued, and read from what the row says rather than from
 * what it omits. A list of levels is those levels. `supportsEffort` with no
 * list is the whole scale. A row that mentions neither has no effort setting:
 * the runtime leaves both fields off for those (Haiku, at the time of
 * writing) rather than setting the flag false, so treating silence as "offer
 * everything" would draw a dial that does nothing.
 *
 * `resolved` is the wire id an alias stands for: the rows are named `opus[1m]`
 * and `sonnet`, and this is what lets a model id saved before any of this
 * existed be recognised as the row that covers it.
 */
function describeModels(rows) {
    if (!Array.isArray(rows)) return [];

    return rows
        .filter(row => row && typeof row.value === 'string' && row.value)
        // The runtime's own "Default (recommended)" row is the same choice as
        // making no choice, which is already the first row of every one of
        // these menus. Two rows meaning "whatever it is set to" is one too
        // many, and the other one is ours to label.
        .filter(row => row.value !== 'default')
        .map(row => {
            const label = row.displayName || row.value;
            const levels = Array.isArray(row.supportedEffortLevels)
                ? row.supportedEffortLevels.filter(level => EFFORT_LEVELS.includes(level))
                : null;

            return {
                value: row.value,
                resolved: row.resolvedModel || row.value,
                label,
                // The name, minus what the composer chip has no room for: the
                // word "Claude", which the panel already implies, and the
                // qualifier in brackets, since "Opus (1M context)" sitting next
                // to an effort level turns that row into a sentence. The menu
                // still shows the full name.
                short: label.replace(/^Claude\s+/i, '').replace(/\s*\([^)]*\)\s*$/, ''),
                description: String(row.description || '').slice(0, 200),
                effort: levels || (row.supportsEffort === true ? null : []),
            };
        })
        .slice(0, 24);
}

/**
 * Claude Code's own tools, which operate on *this* machine rather than on any
 * server. Named so they can be taken away: the local-tools switch in the
 * settings is there for anyone who wants this panel to reach servers and
 * nothing else, and `canUseTool` still gates them when it is on.
 */
const LOCAL_TOOLS = [
    'Bash', 'BashOutput', 'KillShell',
    'Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit',
    'Glob', 'Grep',
    'TodoWrite', 'SlashCommand', 'ExitPlanMode',
];

/**
 * Claude Code's tools for handing work to a subagent and checking on one.
 * `Task` is the older name for `Agent`, still listed alongside it.
 *
 * Not local tools, though they ship with the CLI: starting a subagent touches
 * nothing, and every call the subagent makes comes back through `canUseTool`
 * exactly as the parent's would, under the same switch and the same approval
 * mode. With local tools off a subagent can reach the servers and nothing
 * else, which is the same deal the conversation itself has.
 */
const AGENT_TOOLS = ['Agent', 'Task', 'TaskOutput', 'TaskStop'];

/**
 * The approval mode, applied to the CLI's own tools and to the agent's MCP
 * servers the way it applies to ours. One rule for every runtime, in the
 * catalog: see `nativeAutoApproved` there.
 */
const nativeAutoApproved = catalog.nativeAutoApproved;

/**
 * The tools that reach the web, kept apart from the list above on purpose.
 * Reading a page is not touching this machine, and an assistant that cannot
 * look anything up reads to the user as one with no internet, which is how the
 * old arrangement was reported. They are offered whichever way the switch is
 * set, and each call still stops at the approval card.
 */
const WEB_TOOLS = ['WebFetch', 'WebSearch'];

/** Claude Code's own tools that may be used with the local-tools switch off. */
const OPEN_TOOLS = new Set([...WEB_TOOLS, ...AGENT_TOOLS]);

let sdkPromise = null;

function loadSdk() {
    if (!sdkPromise) {
        sdkPromise = import('@anthropic-ai/claude-agent-sdk').catch((error) => {
            // Cleared so a later attempt can retry: the usual cause is a
            // half-finished install, which is fixable without a restart.
            sdkPromise = null;
            throw new Error(`The Claude Agent SDK could not be loaded: ${error.message}`);
        });
    }
    return sdkPromise;
}

/**
 * An async iterable the caller pushes into.
 *
 * The SDK takes the conversation as a stream of user messages rather than one
 * string, which is what keeps a single session alive across turns and what
 * makes `canUseTool` and `interrupt` work at all. This is the writable end of
 * that stream.
 */
function createInputStream() {
    const waiting = [];
    let pending = null;
    let done = false;

    return {
        push(text, images = []) {
            if (done) return;
            const message = {
                type: 'user',
                message: { role: 'user', content: userContent(text, images) },
                parent_tool_use_id: null,
                session_id: '',
            };
            if (pending) {
                const resolve = pending;
                pending = null;
                resolve({ value: message, done: false });
            } else {
                waiting.push(message);
            }
        },
        close() {
            if (done) return;
            done = true;
            if (pending) {
                const resolve = pending;
                pending = null;
                resolve({ value: undefined, done: true });
            }
        },
        async *[Symbol.asyncIterator]() {
            for (;;) {
                if (waiting.length > 0) {
                    yield waiting.shift();
                    continue;
                }
                if (done) return;
                const next = await new Promise((resolve) => { pending = resolve; });
                if (next.done) return;
                yield next.value;
            }
        },
    };
}

/**
 * One user turn as the API wants it: a plain string when there is only text,
 * otherwise the images as blocks with the text after them.
 *
 * Images first because that is the order the model reads best when the words
 * are about the picture, which in a chat they nearly always are. No text block
 * at all when there is no text: an empty one is refused by the API, and a
 * screenshot sent on its own is a perfectly good question.
 */
function userContent(text, images = []) {
    if (!images.length) return text;
    const blocks = images.map(image => ({
        type: 'image',
        source: { type: 'base64', media_type: image.mediaType, data: image.data },
    }));
    if (text) blocks.push({ type: 'text', text });
    return blocks;
}

/**
 * Our tools the model reaches for in most conversations, loaded up front.
 *
 * Claude Code keeps MCP tools behind ToolSearch, and every lookup is a whole
 * model round trip, four seconds or so, before the tool can be called. A
 * week of this app's sessions had a lookup in a quarter of all prompts (the
 * editor extension, with its own tools loaded, in one in fourteen), and
 * these were what was being looked up, most often first. Loaded, they cost
 * about four thousand tokens of the cached prefix instead. The rest of the
 * catalog stays deferred: it is large, and most of it is rarely needed.
 */
const ALWAYS_LOADED = new Set([
    'remember', 'recall', 'forget',
    // tell_user too: it is for a model whose notes are summarised, and one
    // that must look it up first will just write the note instead.
    'ask_user', 'tell_user',
    'search_conversations', 'read_conversation',
    'run_command', 'read_terminal', 'send_input', 'list_sessions', 'list_hosts', 'connect_host',
    'run_local_command', 'read_local_file', 'write_local_file', 'edit_local_file',
    'list_local_directory', 'search_local_files',
    'list_secrets', 'list_snippets',
]);

/** Whether one of our tools is loaded up front rather than found by ToolSearch. */
function alwaysLoaded(definition, { computerUse = false, sandboxTools = false } = {}) {
    // With computer use on, those tools are the point of the conversation.
    // Switching it on or off restarts the session, so this is read once per
    // session.
    if (definition.group === 'computer') return computerUse;
    if (definition.group === 'sandbox') return sandboxTools;
    return ALWAYS_LOADED.has(definition.name);
}

/** Our catalog, as the in-process MCP server the SDK expects. */
function buildToolServer(sdk, toolContext, onEvent) {
    // Cloud sandboxes are worked with the same tools, so they load them up
    // front too.
    const settings = toolContext()?.settings;
    const computerUse = Boolean(settings?.computerUse || settings?.spaceyard);
    const sandboxTools = Boolean(settings?.microsandbox || settings?.judge0 || settings?.wasmer);
    const extras = definition => (alwaysLoaded(definition, { computerUse, sandboxTools }) ? { alwaysLoad: true } : undefined);
    // Bundle toggles: only offered tools cost tokens.
    const definitions = settings ? catalog.visibleTools(settings) : catalog.TOOLS;
    const tools = definitions.map(definition => sdk.tool(
        definition.name,
        definition.description,
        definition.shape,
        async (input) => {
            try {
                const result = await catalog.invoke(definition, input || {}, toolContext());
                return {
                    content: catalog.contentOf(result),
                    isError: Boolean(result.isError),
                };
            } catch (error) {
                // Handed back as a tool error rather than thrown. A thrown
                // error ends the turn; a returned one lets the model read what
                // went wrong and try something else, which is nearly always
                // the better outcome.
                onEvent({ type: 'tool-failed', name: definition.name, message: error.message });
                return {
                    content: [{ type: 'text', text: `The ${definition.name} tool failed: ${error.message}` }],
                    isError: true,
                };
            }
        },
        extras(definition),
    ));

    return sdk.createSdkMcpServer({ name: SERVER_NAME, version: '1.0.0', tools });
}

/** `mcp__remote__run_command` back to `run_command`, or null if not ours. */
function localName(toolName) {
    const prefix = `mcp__${SERVER_NAME}__`;
    return toolName.startsWith(prefix) ? toolName.slice(prefix.length) : null;
}

/**
 * Ask the installed Claude Code what it can run, without starting a chat.
 *
 * The list is part of the runtime's initialisation handshake, so the only way
 * to read it is to bring a session up. This does that and nothing else: no
 * tools, no prompt, no message ever pushed, and the process is torn down as
 * soon as the answer arrives. Nothing is sent to a model, so it costs a second
 * of startup and no tokens.
 *
 * Done this way rather than off the back of the first conversation because the
 * menus that need the list are open long before anyone sends a message, and a
 * model picker that fills itself in only after you have used it is not a model
 * picker.
 */
async function listModels({ settings = {} } = {}) {
    // Before the SDK is loaded, so a machine without Claude Code pays neither
    // the import nor the spawn. An empty list is the right answer here rather
    // than a throw: the menus ask for this on their own, long before anyone
    // has chosen this provider, and a missing CLI is not an error until they do.
    const executable = executableFor(settings);
    if (!executable) return null;

    const sdk = await loadSdk();

    const input = createInputStream();
    const abortController = new AbortController();

    const env = await authEnv(settings);

    const stream = sdk.query({
        prompt: input,
        options: {
            pathToClaudeCodeExecutable: executable,
            allowedTools: [],
            permissionMode: 'default',
            abortController,
            env,
            cwd: app.getPath('userData'),
            settingSources: [],
        },
    });

    // The transport only advances while something is reading it, so the
    // handshake this is waiting for arrives on the back of this loop.
    const pump = (async () => {
        try {
            for await (const message of stream) {
                if (message?.type === 'system' && message.subtype === 'init') break;
            }
        } catch {
            // Torn down below, or never started. Either way the await says so.
        }
    })();

    try {
        return describeModels(await stream.supportedModels());
    } finally {
        input.close();
        abortController.abort();
        try {
            await stream.return?.();
        } catch {
            // Already gone.
        }
        await pump.catch(() => {});
    }
}

/**
 * A name for a conversation, from a small model with nothing to call.
 *
 * Haiku whatever the conversation runs on, the way Claude Code names its own
 * sessions: it is the cheap one, and a title is a few words. No tools, one
 * turn, and no session written to disk for a history to list. See titles.js.
 *
 * `model: 'agent'` asks on the model and effort in `settings` instead (the
 * one the person picked, or the CLI's default): for a question that needs
 * judgement rather than a few words, such as reading what a person was doing
 * from a recording (teach.js). An effort given there decides how hard it
 * thinks, in place of `think`.
 */
async function title({ settings = {}, instruction, prompt, signal, think = 'default', model = 'haiku' } = {}) {
    const own = model === 'agent';
    const effort = own && settings.effort ? settings.effort : '';
    const executable = executableFor(settings);
    if (!executable) return '';

    const sdk = await loadSdk();
    const abortController = new AbortController();
    const stop = () => abortController.abort();
    signal?.addEventListener('abort', stop, { once: true });

    const env = await authEnv(settings);

    const stream = sdk.query({
        prompt,
        options: {
            pathToClaudeCodeExecutable: executable,
            ...(own ? (settings.model ? { model: settings.model } : {}) : { model: model || 'haiku' }),
            ...(effort ? { effort } : {}),
            systemPrompt: instruction,
            tools: [],
            allowedTools: [],
            permissionMode: 'default',
            maxTurns: 1,
            persistSession: false,
            // How much the model thinks first: as it likes by default, not at
            // all (false), or up to a number of tokens. A long question with
            // its steps spelled out (tidying the memory, see memory-tidy.js)
            // is answered minutes sooner with a cap and barely worse.
            ...(!effort && think === false ? { thinking: { type: 'disabled' } } : {}),
            ...(!effort && Number.isFinite(think) ? { thinking: { type: 'enabled', budgetTokens: think } } : {}),
            abortController,
            env,
            cwd: app.getPath('userData'),
            settingSources: [],
        },
    });

    let text = '';
    try {
        for await (const message of stream) {
            if (message?.type === 'assistant') {
                for (const block of message.message?.content || []) {
                    if (block?.type === 'text') text += block.text || '';
                }
            }
            if (message?.type === 'result') {
                if (typeof message.result === 'string' && message.result) text = message.result;
                break;
            }
        }
    } finally {
        signal?.removeEventListener('abort', stop);
        abortController.abort();
        try {
            await stream.return?.();
        } catch {
            // Already gone.
        }
    }
    return text;
}

/**
 * The instruction for a `/btw` side question, after Claude Code's own: the
 * answer comes from what the conversation already holds, in one reply, with
 * nothing to call.
 */
const BTW_INSTRUCTION = [
    'The user is asking a quick side question ("by the way") while the main conversation goes on.',
    'Answer it directly and briefly from what this conversation already contains and what you know.',
    'You have no tools in this reply and cannot run, read or change anything: do not offer to, and do not describe calling a tool.',
    'This exchange is not added to the conversation, so do not refer to it later or continue the main task here.',
].join(' ');

/**
 * A `/btw` side question, the way Claude Code answers one: on a fork of the
 * conversation's own session, so the model sees everything said so far, with
 * no tools, one turn, and nothing written back. The session the conversation
 * runs on is not touched, so this can be asked while a turn is still going.
 *
 * With no session yet (nothing sent, or a runtime that was just replaced)
 * the transcript text given as `context` stands in for it.
 *
 * Takes the same folder and account as the conversation's own query: a
 * Claude Code session is stored per project folder and per config folder,
 * and resuming it from anywhere else finds nothing.
 */
async function btw({ settings = {}, sessionId = '', question = '', context = '', signal } = {}) {
    const executable = executableFor(settings);
    if (!executable) throw new Error(missingMessage(settings));

    const sdk = await loadSdk();
    const abortController = new AbortController();
    const stop = () => abortController.abort();
    signal?.addEventListener('abort', stop, { once: true });

    const env = await authEnv(settings);
    const root = conversationRoot(settings);
    const prompt = sessionId || !context
        ? question
        : `The conversation so far:\n\n${context}\n\n---\n\nSide question: ${question}`;

    const stream = sdk.query({
        prompt,
        options: {
            pathToClaudeCodeExecutable: executable,
            ...(settings.model ? { model: settings.model } : {}),
            ...(sessionId ? { resume: sessionId, forkSession: true } : {}),
            // A resumed session does not carry its system prompt, so this
            // one is the whole of it for the fork: the history is what
            // gives the model the context.
            systemPrompt: BTW_INSTRUCTION,
            tools: [],
            allowedTools: [],
            mcpServers: {},
            permissionMode: 'default',
            canUseTool: async () => ({ behavior: 'deny', message: 'No tools in a side question.' }),
            maxTurns: 1,
            persistSession: false,
            thinking: { type: 'disabled' },
            abortController,
            env,
            cwd: root.cwd,
            additionalDirectories: root.additionalDirectories,
            settingSources: root.settingSources,
        },
    });

    let text = '';
    let failure = '';
    try {
        for await (const message of stream) {
            if (message?.type === 'assistant') {
                for (const block of message.message?.content || []) {
                    if (block?.type === 'text') text += block.text || '';
                }
            }
            if (message?.type === 'result') {
                if (typeof message.result === 'string' && message.result) text = message.result;
                if (message.is_error && !text) failure = (message.errors || []).join(' ') || 'The side question failed.';
                break;
            }
        }
    } catch (error) {
        if (!abortController.signal.aborted) throw new Error(describeFailure(error));
    } finally {
        signal?.removeEventListener('abort', stop);
        abortController.abort();
        try {
            await stream.return?.();
        } catch {
            // Already gone.
        }
    }
    if (failure) throw new Error(failure);
    return text.trim();
}

/**
 * Where the conversation query runs: the first folder granted for writing,
 * else our own data directory.
 *
 * The rest of the writable grants ride as `additionalDirectories`, the SDK's
 * own flag for them (Codex takes the same two the same way). With local
 * tools off there is no project root at all: the repo must not become the
 * CLI's write root, so the query stays home with no extra directories.
 *
 * `settingSources` is `['project']` in the granted folder and `[]` at home.
 * Per the SDK, 'project' must be included to load CLAUDE.md files, and
 * leaving 'user' out keeps the machine-global Claude settings out: the
 * project's own instructions apply, nothing else's.
 */
function conversationRoot(settings) {
    // A model lent to another computer (fleet/brain.js) has no folder here:
    // the grants it carries are paths on that computer's disk. An empty
    // folder of its own rather than ours, since the CLI tells the model
    // where it starts and our data folder there would only mislead it.
    if (settings?.forwarded) {
        const cwd = path.join(os.tmpdir(), 'acestes-lent-model');
        try {
            fs.mkdirSync(cwd, { recursive: true });
        } catch {
            return { cwd: app.getPath('userData'), additionalDirectories: undefined, settingSources: [] };
        }
        return { cwd, additionalDirectories: undefined, settingSources: [] };
    }
    const writable = settings?.allowLocalTools === false
        ? []
        : sandboxLib.writableFolders(settings?.sandbox);
    if (writable.length === 0) {
        return { cwd: app.getPath('userData'), additionalDirectories: undefined, settingSources: [] };
    }
    return {
        cwd: writable[0],
        additionalDirectories: writable.length > 1 ? writable.slice(1) : undefined,
        settingSources: ['project'],
    };
}

/**
 * The system prompt as the SDK takes it.
 *
 * Given the prompt in two blocks, they go as an array with the SDK's boundary
 * between them: what comes before it is cached on its own, so the part that
 * is the same in every conversation is read from the cache by a new one, and
 * a change to what follows (a note remembered, a sandbox switched) leaves it
 * there. One string is hashed whole, and a different last line in it is a
 * different prompt from the first byte. Falls back to the string when there
 * are no blocks (a prompt handed over whole, as a lent model's is) or the
 * installed SDK has no boundary to give.
 */
function systemPromptOption(systemPrompt, blocks, boundary) {
    if (!blocks?.fixed || !boundary) return systemPrompt || '';
    return blocks.dynamic ? [blocks.fixed, boundary, blocks.dynamic] : [blocks.fixed];
}

/**
 * Start a conversation.
 *
 *   settings         the resolved settings, as they are at this moment. Only
 *                    the ones the SDK takes as query options are read from
 *                    here, because those are fixed once the query is running
 *   getSettings      the current settings, read again on every tool call. The
 *                    approval policy has to be live: someone who tightens it
 *                    while a run is going has just told us something about the
 *                    next tool call, not about the next conversation
 *   systemPrompt     built by the caller as the query starts, and fixed
 *                    for as long as it runs
 *   systemPromptBlocks  the same prompt as `{ fixed, dynamic }`, when the
 *                    caller has it that way; see `systemPromptOption`
 *   toolContext      a function returning the context tool handlers run with,
 *                    called per invocation so a tool always sees the session
 *                    that is in front of the user now, not when the
 *                    conversation started
 *   requestApproval  asks the user about one tool call, resolving
 *                    { approved, message }
 *   onEvent          where transcript events go
 *   resumeSessionId  a prior SDK session to continue, if there is one
 */
async function start({
    settings,
    getSettings = () => settings,
    systemPrompt,
    systemPromptBlocks,
    toolContext,
    requestApproval,
    onEvent,
    resumeSessionId = '',
}) {
    const executable = executableFor(settings);
    if (!executable) {
        throw new Error(missingMessage(settings));
    }

    const sdk = await loadSdk();

    const input = createInputStream();
    const abortController = new AbortController();
    // Bare provider CLI: none of the app's tools attached. The agent's own
    // MCP servers stay (they are the user's config, not Acestes additions),
    // and canUseTool below keeps gating the CLI's native tools.
    const bare = Boolean(settings.bareProvider);
    const server = bare ? null : buildToolServer(sdk, toolContext, onEvent);

    // Pointed at the account's CLAUDE_CONFIG_DIR when one other than the
    // machine's own is chosen: see accounts.js. Its sessions live there too,
    // which is why a change of account starts the conversation's query again.
    // A key from our own store when the user put one there; else the login
    // already on this machine; else the fleet's shared sign-in. See authEnv.
    const env = await authEnv(settings);
    // The CLI's own word for when a turn is over, background subagents and
    // all. Off unless asked for; see `createTurnTracker`.
    env.CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS = '1';

    /** Tool arguments with every stored secret reference resolved, and the names of any that are not stored. */
    const fillSecrets = (toolInput) => {
        const store = toolContext()?.secrets;
        if (!store?.resolveDeep || !store.unresolvedDeep) return { input: toolInput, missing: [] };
        const missing = store.unresolvedDeep(toolInput);
        return { input: missing.length > 0 ? toolInput : store.resolveDeep(toolInput), missing };
    };

    const root = conversationRoot(settings);

    const prompt = systemPromptOption(systemPrompt, systemPromptBlocks, sdk.SYSTEM_PROMPT_DYNAMIC_BOUNDARY);

    const options = {
        ...(prompt.length ? { systemPrompt: prompt } : {}),
        // The agent's own MCP servers first and the app's tools last, so a
        // server that happens to share the name cannot shadow them. Bare:
        // own servers only, none of the app's tools.
        // Lent to another computer (`forwarded`, see fleet/brain.js): only the
        // app's tools, every one of which runs over there. The agent's own
        // servers and the CLI's own tools would act on this computer instead.
        mcpServers: {
            ...(settings.forwarded ? {} : agentServers(settings.mcpServers, settings.sandbox, settings.agentId)),
            ...(server ? { [SERVER_NAME]: server } : {}),
        },
        // Nothing is pre-approved. Every call goes through canUseTool below,
        // which is what puts the approval policy in one place instead of
        // splitting it between a list here and a callback there.
        allowedTools: [],
        disallowedTools: settings.allowLocalTools && !settings.forwarded ? [] : LOCAL_TOOLS,
        permissionMode: 'default',
        canUseTool: async (toolName, toolInput) => {
            const local = localName(toolName);
            const current = getSettings();

            // The computer the conversation is on checks each call against
            // its own blocked list, approval mode and folders before running
            // it, and asks there when it has to (fleet/brain.js).
            if (local && current.forwarded) return { behavior: 'allow', updatedInput: toolInput };

            if (!local) {
                if ((!current.allowLocalTools || current.forwarded) && !OPEN_TOOLS.has(toolName)) {
                    return {
                        behavior: 'deny',
                        message: current.forwarded
                            ? `${toolName} would run on the computer lending the model, not the one this conversation is on. Use the app's tools instead.`
                            : `${toolName} acts on the user's own computer, which this assistant is not set up to do. `
                                + 'Use the remote tools to work on the servers instead.',
                    };
                }
                // The blocked list applies to the CLI's own shell exactly as
                // to ours, whatever the approval mode says.
                if (toolName === 'Bash') {
                    const blocked = catalog.blockedReason('run_local_command', { command: toolInput?.command || '' }, current);
                    if (blocked) {
                        onEvent({ type: 'tool-blocked', name: toolName, rule: blocked });
                        return { behavior: 'deny', message: catalog.blockedMessage(blocked) };
                    }
                }
                // A `{{secret:name}}` in the arguments for one of the agent's
                // own MCP servers is filled in here, after the card and
                // before the server, so a password typed into a browser form
                // is a reference in the model's context and in the
                // transcript, and the value only where it is typed. Only for
                // those servers: the CLI's own tools write files and run
                // shells, where a secret has no business being spelled out.
                const filled = toolName.startsWith('mcp__') ? fillSecrets(toolInput) : { input: toolInput, missing: [] };
                if (filled.missing.length > 0) {
                    return {
                        behavior: 'deny',
                        message: `No secret is stored under ${filled.missing.map(name => `"${name}"`).join(', ')}. `
                            + 'Check list_secrets, or ask the user for it with ask_user and a secret name, then call this again.',
                    };
                }
                if (nativeAutoApproved(toolName, toolInput, current)) {
                    return { behavior: 'allow', updatedInput: filled.input };
                }
                const verdict = await requestApproval({ toolName, name: toolName, input: toolInput, local: true });
                return verdict.approved
                    ? { behavior: 'allow', updatedInput: filled.input }
                    : { behavior: 'deny', message: verdict.message || 'The user declined that.' };
            }

            // Refused outright, before the approval path rather than inside
            // it: there is no answer the user could give that would let this
            // run, so asking would only be a card whose buttons both mean no.
            const blocked = catalog.blockedReason(local, toolInput, current);
            if (blocked) {
                onEvent({ type: 'tool-blocked', name: local, rule: blocked });
                return { behavior: 'deny', message: catalog.blockedMessage(blocked) };
            }

            if (catalog.isAutoApproved(local, toolInput, current)) {
                return { behavior: 'allow', updatedInput: toolInput };
            }

            const verdict = await requestApproval({ toolName, name: local, input: toolInput, local: false });
            return verdict.approved
                ? { behavior: 'allow', updatedInput: verdict.input || toolInput }
                : { behavior: 'deny', message: verdict.message || 'The user declined that.' };
        },
        includePartialMessages: true,
        // A subagent's words as well as its calls, for its own transcript.
        forwardSubagentText: true,
        // 0 is "no ceiling", which the SDK spells as leaving it out.
        maxTurns: settings.maxTurns > 0 ? settings.maxTurns : undefined,
        abortController,
        env,
        // Where the conversation works: the first folder granted for
        // writing, else our own directory. A resumed session carries on
        // there (the stored id with no session behind it starts fresh, and
        // nothing is migrated). The rest of the writable grants ride as
        // additional directories, which is the SDK's own flag for them.
        //
        // Project instruction files in that folder (CLAUDE.md) apply, so the
        // model hears the project it works in; that needs the 'project'
        // source, which the SDK requires for CLAUDE.md. The machine-global
        // user settings stay out, which is what excluding 'user' is there
        // for. With no project the query keeps the old isolation whole.
        cwd: root.cwd,
        additionalDirectories: root.additionalDirectories,
        settingSources: root.settingSources,
    };

    options.pathToClaudeCodeExecutable = executable;

    if (settings.model) options.model = settings.model;
    if (settings.effort) options.effort = settings.effort;
    if (resumeSessionId) options.resume = resumeSessionId;

    const stream = sdk.query({ prompt: input, options });
    const turns = createTurnTracker(onEvent, {
        onUnwanted: () => stream.interrupt().catch(() => {}),
        onBackground: tasks => onEvent({ type: 'background-tasks', tasks }),
    });
    const contextMeter = createContextMeter(onEvent);

    // The two things only the running CLI can answer, asked once each.
    let askedForInit = false;

    // The pump runs for the life of the conversation, not for one turn: the
    // SDK yields every turn's messages on the same iterator.
    const pump = (async () => {
        try {
            for await (const message of stream) {
                contextMeter.see(message);
                turns.handle(message);

                // Asked once the session is up rather than at start, because
                // it is a control request and there is nothing to answer it
                // until the CLI has initialised. What comes back decides
                // whether this is a subscription, and therefore whether a
                // dollar figure means anything to this user at all.
                if (!askedForInit && message.type === 'system' && message.subtype === 'init') {
                    askedForInit = true;
                    stream.accountInfo()
                        .then(info => onEvent({
                            type: 'account',
                            subscriptionType: info?.subscriptionType || '',
                            apiProvider: info?.apiProvider || '',
                            apiKeySource: info?.apiKeySource || '',
                        }))
                        .catch(() => {
                            // An older CLI without the control request. The
                            // panel just falls back to showing nothing.
                        });

                    // The model list, from the same moment and for the same
                    // reason: it is a control request, so there is nothing to
                    // answer it until the CLI is up. What comes back replaces
                    // the built-in list everywhere it is offered.
                    stream.supportedModels()
                        .then(rows => onEvent({ type: 'models', models: describeModels(rows) }))
                        .catch(() => {
                            // Older CLI again. The built-in list stands.
                        });
                }
            }
        } catch (error) {
            if (!abortController.signal.aborted) {
                const message = describeFailure(error);
                const signIn = message === SIGN_IN_NEEDED ? { code: 'signInNeeded', provider: 'claude-code' } : {};
                onEvent({ type: 'error', message, ...signIn });
            }
        } finally {
            onEvent({ type: 'closed' });
        }
    })();

    return {
        send(text, images = []) {
            turns.began();
            input.push(text, images);
        },
        /**
         * Change the model without restarting anything.
         *
         * The SDK takes both of these as live control requests, so a switch
         * from the composer applies to the next response in the same
         * conversation rather than the next conversation. Failures are
         * swallowed: the setting is already saved, and the worst case is that
         * it takes effect when this conversation is replaced.
         */
        async setModel(model) {
            try {
                await stream.setModel(model || undefined);
            } catch {
                // Older CLI, or the session has already ended.
            }
        },
        async setEffort(effort) {
            try {
                await stream.applyFlagSettings({ effortLevel: effort });
            } catch {
                // As above.
            }
        },
        async interrupt() {
            // Stop means the subagents too. An interrupt alone leaves a
            // background one running, and when it finished the CLI would
            // start a turn of its own to report back on work the user had
            // just called off.
            if (typeof stream.stopTask === 'function') {
                await Promise.all(turns.agents().map(taskId => stream.stopTask(taskId).catch(() => {})));
            }
            turns.stopped();
            try {
                await stream.interrupt();
            } catch {
                // Nothing was running, or the process has already gone.
            }
        },
        async close() {
            input.close();
            abortController.abort();
            try {
                await stream.return?.();
            } catch {
                // Already finished.
            }
            await pump.catch(() => {});
        },
    };
}

/**
 * A task the CLI runs beside the conversation that reports back into it: a
 * subagent, as opposed to a shell left running in the background, which
 * reports to nobody and can run for as long as the machine is up.
 */
function isAgentTask(task) {
    const type = String(task?.task_type || '');
    return /agent|workflow|teammate/.test(type) || (!type && Boolean(task?.subagent_type));
}

/**
 * The CLI's live background tasks as the panel shows them: `kind` is
 * 'agent' for a subagent (or workflow, or teammate), 'monitor' for a
 * watcher, 'shell' for a command left running, and 'task' for anything
 * else the CLI runs on its own.
 */
function backgroundTasks(tasks) {
    return (Array.isArray(tasks) ? tasks : []).filter(task => task?.task_id).map((task) => {
        const type = String(task.task_type || '');
        let kind = 'task';
        if (isAgentTask(task)) kind = 'agent';
        else if (/monitor/.test(type)) kind = 'monitor';
        else if (/bash|command|shell/.test(type)) kind = 'shell';
        return { id: String(task.task_id), kind, type, description: String(task.description || '') };
    });
}

/** Every token one request carried: what went in, cached or not, and what came back. */
function usageTokens(usage) {
    if (!usage) return 0;
    const number = value => Number(value) || 0;
    return number(usage.input_tokens) + number(usage.cache_read_input_tokens)
        + number(usage.cache_creation_input_tokens) + number(usage.output_tokens);
}

/**
 * The context window a turn's result gives for one model: its `modelUsage`
 * entry, matched with the `[1m]` style suffix ignored, or the entry that
 * did the most work when none matches.
 */
function contextWindowOf(modelUsage, model = '') {
    const entries = Object.entries(modelUsage || {});
    if (entries.length === 0) return 0;
    const bare = id => String(id || '').replace(/\[[^\]]*\]/g, '');
    const match = model && entries.find(([key, value]) => key === model
        || bare(key) === bare(model) || bare(value?.canonicalModel) === bare(model));
    const busiest = entries.reduce((best, entry) => (
        (Number(entry[1]?.inputTokens) || 0) > (Number(best[1]?.inputTokens) || 0) ? entry : best));
    return Number((match || busiest)[1]?.contextWindow) || 0;
}

/**
 * How full the context is, for the composer's ring: the latest main-thread
 * reply's tokens over the model's window. Claude Code says the window only in
 * a turn's result, so the first reading of a conversation comes then; after
 * that each reply moves it, against the window last reported for the model.
 * A subagent's replies are its own context, not this one's.
 */
function createContextMeter(onEvent) {
    let used = 0;
    let cached = 0;
    let prompt = 0;
    let model = '';
    const windows = new Map();
    let last = '';

    const report = () => {
        const limit = windows.get(model) || 0;
        if (!used || !limit) return;
        const key = `${used}/${limit}/${cached}`;
        if (key === last) return;
        last = key;
        onEvent({
            type: 'context', used, limit, percent: Math.round((used / limit) * 100), model,
            // Cache-read tokens behind this reading, when reported: the
            // composer's tooltip shows the hit rate from it.
            // `prompt` is what went in, cached or not, which is what the
            // hit rate divides by: the reply's own tokens are no hit or miss.
            ...(cached > 0 ? { cached, prompt } : {}),
        });
    };

    return {
        see(message) {
            if (message?.type === 'assistant' && !message.parent_tool_use_id && message.message?.usage) {
                const tokens = usageTokens(message.message.usage);
                if (tokens > 0) {
                    used = tokens;
                    cached = Number(message.message.usage.cache_read_input_tokens) || 0;
                    prompt = Math.max(0, tokens - (Number(message.message.usage.output_tokens) || 0));
                    model = message.message.model || model;
                    report();
                }
                return;
            }
            if (message?.type === 'result' && message.modelUsage) {
                const window = contextWindowOf(message.modelUsage, model);
                if (window > 0) windows.set(model, window);
                report();
            }
        },
    };
}

/** The first message of a turn the CLI is starting. */
function startsTurn(message) {
    return (message.type === 'system' && message.subtype === 'init')
        || message.type === 'stream_event'
        || message.type === 'assistant';
}

/**
 * Where a turn ends, now that one can outlive its first result.
 *
 * Claude Code can send a subagent off in the background. The model says it
 * is waiting, its turn ends with a result like any other, and when the
 * subagent reports back the CLI starts the next turn itself, with no message
 * from anyone, to pass on what it found. Taken at face value that first result
 * ends the conversation's turn: the panel stops working, the agent's answer
 * arrives minutes later into a chat that looks finished, and a job or a
 * delegation waiting on the turn takes "I'll let you know" as the reply.
 *
 * So a result is held, and the turn stays open until the CLI says it is idle,
 * which it does only once its own wait for background agents is over. Not
 * only while a subagent is out: ten that all finish before the parent's reply
 * do still have to be reported, and the CLI starts that turn a moment after
 * the result. A turn starting while a result is held is that report, and the
 * held result is dropped for the one that will follow it. With nothing out
 * and no word from the CLI after `settle` ms, the result stands.
 *
 * A CLI too old to say when it is idle is never held for, since nothing would
 * release the turn; the turn it then starts by itself is announced instead,
 * so the panel at least goes back to working.
 *
 * Stopping is the exception. A stopped subagent reports too, and the CLI
 * starts a turn to say so, which would have the agent talking again a moment
 * after the user told it to stop. Until the next message such a turn is not
 * shown, and `onUnwanted` is called to cut it short; what it would have said
 * is in the session's history for the next turn to read.
 */
function createTurnTracker(onEvent, { onUnwanted = () => {}, onBackground = () => {}, settle = 3000 } = {}) {
    // Whether a turn is running that the app knows about.
    let open = false;
    // Whether a turn has ever ended. Nothing before the first one is a
    // turn the CLI started by itself.
    let ended = false;
    // Stopped, and not spoken to since.
    let quiet = false;
    // Inside a turn the CLI started while quiet.
    let muted = false;
    let reportsIdle = false;
    let held = null;
    // Subagents running in the background: task id -> description.
    let background = new Map();
    // Every subagent this session has started, so the CLI's other tasks
    // (shells, mostly) stay out of the transcript.
    const agents = new Set();
    let timer = null;

    const disarm = () => {
        clearTimeout(timer);
        timer = null;
    };
    const finish = (event) => {
        disarm();
        held = null;
        open = false;
        ended = true;
        onEvent(event);
    };
    // Only with nothing out: a subagent at work can take as long as it
    // takes, and the CLI's idle is the one word that ends that wait.
    const arm = () => {
        if (!held || timer || background.size > 0) return;
        const waiting = held;
        timer = setTimeout(() => {
            timer = null;
            if (held === waiting) finish(waiting);
        }, settle);
        timer.unref?.();
    };

    return {
        /** The app has sent a message, so the turn is its own. */
        began() {
            open = true;
            quiet = false;
            muted = false;
        },
        /** The subagents still running, to stop along with the turn. */
        agents: () => [...background.keys()],
        /** The turn was stopped; whatever was held for it is moot. */
        stopped() {
            disarm();
            held = null;
            open = false;
            ended = true;
            quiet = true;
            // Stopped along with it. The CLI's own count follows when it
            // has caught up, and replaces this either way.
            background = new Map();
        },
        handle(message) {
            if (message.type === 'system') {
                switch (message.subtype) {
                    case 'session_state_changed':
                        reportsIdle = true;
                        if (message.state === 'idle' && held) finish(held);
                        return;
                    // The whole set, every time it changes: replaced rather
                    // than patched, so a missed start or end cannot leave a
                    // turn held open for good.
                    case 'background_tasks_changed':
                        // Every task, shells and monitors too, for the badge
                        // over the composer ("1 background shell running").
                        // Only the subagents hold a turn open, below.
                        onBackground(backgroundTasks(message.tasks));
                        background = new Map((message.tasks || [])
                            .filter(isAgentTask)
                            .map(task => [task.task_id, task.description || '']));
                        arm();
                        return;
                    case 'task_started':
                        if (message.skip_transcript || !isAgentTask(message)) return;
                        agents.add(message.task_id);
                        if (message.is_backgrounded) background.set(message.task_id, message.description || '');
                        break;
                    case 'task_progress':
                    case 'task_notification':
                        if (!agents.has(message.task_id)) return;
                        if (message.subtype === 'task_notification') background.delete(message.task_id);
                        break;
                    default:
                        break;
                }
            }

            if (muted) {
                if (message.type === 'result') muted = false;
                return;
            }

            const parentTurn = !message.parent_tool_use_id && startsTurn(message);

            // The report the held result was waiting for: the same turn,
            // carried on.
            if (held && parentTurn) {
                disarm();
                held = null;
            }

            if (!open && ended && parentTurn) {
                if (quiet) {
                    muted = true;
                    onUnwanted();
                    return;
                }
                open = true;
                onEvent({ type: 'turn-resumed' });
            }

            if (message.type === 'result') {
                const event = resultEvent(message);
                if (reportsIdle) {
                    held = event;
                    arm();
                } else {
                    finish(event);
                }
                return;
            }

            translate(message, onEvent);
        },
    };
}

/** The end of a turn, as the app records it. */
function resultEvent(message) {
    return {
        type: 'result',
        subtype: message.subtype,
        // A turn can fail and still be a `success` subtype: the signed-out
        // answer above is one. `is_error` is what says so.
        isError: message.subtype !== 'success' || message.is_error === true,
        text: message.result || '',
        costUsd: message.total_cost_usd || 0,
        usage: message.usage || null,
        // Per model, for the usage page's breakdown by model.
        modelUsage: message.modelUsage || null,
        turns: message.num_turns || 0,
        sessionId: message.session_id,
    };
}

/**
 * One length-delimited field of a protobuf message, by number, or null.
 * Only as much of the format as `blockKind` needs: varints are skipped,
 * fixed-width fields stepped over, anything else ends the read.
 */
function protoField(bytes, wanted) {
    const varint = (at) => {
        let value = 0;
        let scale = 1;
        while (at < bytes.length) {
            const byte = bytes[at];
            at += 1;
            value += (byte & 0x7f) * scale;
            if (byte < 0x80) return [value, at];
            scale *= 128;
            if (scale > 2 ** 56) return [0, -1];
        }
        return [0, -1];
    };
    let at = 0;
    while (at < bytes.length) {
        const [key, next] = varint(at);
        if (next < 0) return null;
        at = next;
        const number = Math.floor(key / 8);
        const wire = key % 8;
        if (wire === 0) {
            const [, after] = varint(at);
            if (after < 0) return null;
            at = after;
        } else if (wire === 2) {
            const [length, start] = varint(at);
            if (start < 0 || start + length > bytes.length) return null;
            if (number === wanted) return bytes.subarray(start, start + length);
            at = start + length;
        } else if (wire === 1) {
            at += 8;
        } else if (wire === 5) {
            at += 4;
        } else {
            return null;
        }
    }
    return null;
}

/**
 * The kind the server stamped on a thinking block's signature: 'thinking',
 * or 'narration' for a note written between tool calls. Read the way the CLI
 * reads it (field 2, then 1, then 8); '' for anything it cannot read.
 */
function blockKind(signature) {
    try {
        const none = Buffer.alloc(0);
        const outer = protoField(Buffer.from(String(signature || ''), 'base64'), 2) || none;
        const kind = protoField(protoField(outer, 1) || none, 8);
        return kind ? kind.toString('utf8') : '';
    } catch {
        return '';
    }
}

/**
 * Which of a message's blocks are narration rather than thinking.
 *
 * On Claude Opus 5.5 and Fable 5.1 and later, a note the model writes to the
 * user between tool calls no longer arrives as text: the server returns a
 * short summary of it as a `thinking` block. Read as thinking, those notes
 * were drawn as a thought and never kept, so a long turn said nothing, and a
 * user who asked something mid-turn saw no answer. The CLI lists them as
 * `narration_block_indexes` beside the message; a CLI from before that field
 * lists nothing, so the signature is read instead.
 */
function narrationIndexes(message, blocks) {
    const listed = Array.isArray(message.narration_block_indexes)
        ? message.narration_block_indexes.filter(index => Number.isInteger(index) && blocks[index]?.type === 'thinking')
        : [];
    if (listed.length) return listed;
    const found = [];
    blocks.forEach((block, index) => {
        if (block?.type === 'thinking' && block.signature && blockKind(block.signature) === 'narration') found.push(index);
    });
    return found;
}

/**
 * One SDK message, as one or more transcript events.
 *
 * A subagent's messages arrive on the same stream, marked with the call that
 * started it, and are passed on with that mark: its calls, its results and
 * its words. They make up the subagent's own transcript, which opens from
 * the parent's row for it, and are kept out of the parent's, where its words
 * would read as though the parent had said them. Its streaming is not passed
 * on at all; the finished blocks are enough for a transcript nobody is
 * reading word by word.
 */
function translate(message, onEvent) {
    const parentId = message.parent_tool_use_id || '';

    switch (message.type) {
        case 'system':
            if (message.subtype === 'init') {
                onEvent({ type: 'session', sessionId: message.session_id, model: message.model });
            } else if (message.subtype === 'task_started') {
                onEvent({
                    type: 'task-started',
                    taskId: message.task_id,
                    toolUseId: message.tool_use_id || '',
                    description: message.description || '',
                    agent: message.subagent_type || '',
                    background: Boolean(message.is_backgrounded),
                    prompt: String(message.prompt || '').slice(0, 20000),
                });
            } else if (message.subtype === 'task_progress') {
                onEvent({
                    type: 'task-progress',
                    taskId: message.task_id,
                    toolUseId: message.tool_use_id || '',
                    description: message.description || '',
                    lastTool: localName(message.last_tool_name || '') || message.last_tool_name || '',
                    toolUses: message.usage?.tool_uses || 0,
                });
            } else if (message.subtype === 'task_notification') {
                onEvent({
                    type: 'task-ended',
                    taskId: message.task_id,
                    toolUseId: message.tool_use_id || '',
                    status: message.status || 'completed',
                    summary: String(message.summary || '').slice(0, 500),
                    toolUses: message.usage?.tool_uses || 0,
                });
            }
            break;

        case 'stream_event': {
            if (parentId) break;
            const event = message.event;
            if (event?.type === 'content_block_delta') {
                if (event.delta?.type === 'text_delta') {
                    onEvent({ type: 'text-delta', text: event.delta.text });
                } else if (event.delta?.type === 'thinking_delta') {
                    onEvent({ type: 'thinking-delta', text: event.delta.thinking });
                }
            } else if (event?.type === 'content_block_start' && event.content_block?.type === 'thinking') {
                onEvent({ type: 'thinking-start' });
            } else if (event?.type === 'content_block_start' && event.content_block?.type === 'tool_use') {
                // The call's name, before the model has written its input,
                // which for a whole file can take a minute: the chat says a
                // call is being written rather than nothing at all.
                const tool = event.content_block.name || '';
                onEvent({ type: 'activity', phase: 'composing', tool: localName(tool) || tool });
            }
            break;
        }

        case 'assistant': {
            // Signed out, the CLI does not fail: it answers every message
            // with a canned "Not logged in · Please run /login", marked with
            // this error, and a result that says success. "/login" means
            // nothing in this app, and on a machine whose only Claude Code is
            // the desktop app's copy there is no `claude` to run it in either
            // (that app signs its copy in itself and shares nothing). So it is
            // passed on as an error the chat can offer a sign-in for.
            if (message.error === 'authentication_failed') {
                forgetOwnLogin();
                onEvent({ type: 'error', code: 'signInNeeded', provider: 'claude-code', message: SIGN_IN_NEEDED });
                break;
            }
            const blocks = message.message?.content || [];
            // What it said between tool calls, as the runtime hands it over
            // on models that summarise those notes (see `narrationIndexes`).
            // They are its words to the user, not its thinking: shown and
            // kept as such, or a whole turn reads as silence.
            // In the order they came: a run of text blocks is one message, a
            // note is one of its own.
            const narrated = new Set(narrationIndexes(message, blocks));
            const mark = parentId ? { parentId } : {};
            let text = '';
            const flush = () => {
                if (text.trim()) onEvent({ type: 'assistant-text', text, ...mark });
                text = '';
            };
            blocks.forEach((block, index) => {
                if (block?.type === 'text') {
                    text += block.text || '';
                } else if (narrated.has(index)) {
                    const said = String(block.thinking || '').trim();
                    if (!said) return;
                    flush();
                    onEvent({ type: 'assistant-text', text: said, narration: true, ...mark });
                }
            });
            flush();
            for (const block of blocks) {
                if (block.type !== 'tool_use') continue;
                onEvent({
                    type: 'tool-call',
                    id: block.id,
                    name: localName(block.name) || block.name,
                    rawName: block.name,
                    local: !localName(block.name),
                    input: block.input,
                    ...(parentId ? { parentId } : {}),
                });
            }
            break;
        }

        case 'user': {
            const blocks = message.message?.content;
            if (!Array.isArray(blocks)) break;
            for (const block of blocks) {
                if (block.type !== 'tool_result') continue;
                onEvent({
                    type: 'tool-result',
                    id: block.tool_use_id,
                    isError: Boolean(block.is_error),
                    text: flattenResult(block.content),
                    ...(parentId ? { parentId } : {}),
                });
            }
            break;
        }

        // What a subscription actually spends: a share of the plan's window,
        // not dollars. Arrives unprompted whenever the figure moves.
        //
        // The utilization arrives as a fraction of the window, 0 to 1 (the
        // CLI's own warning thresholds are written 0.9 and 0.75), and leaves
        // as a percentage, which is what every other limit figure here is.
        case 'rate_limit_event': {
            const raw = message.rate_limit_info?.utilization;
            onEvent({
                type: 'rate-limit',
                status: message.rate_limit_info?.status || '',
                window: message.rate_limit_info?.rateLimitType || '',
                utilization: typeof raw === 'number' ? (raw <= 1 ? raw * 100 : raw) : null,
                resetsAt: message.rate_limit_info?.resetsAt || 0,
            });
            break;
        }

        case 'result':
            onEvent(resultEvent(message));
            break;

        default:
            break;
    }
}

/** Tool results arrive as a string or as content blocks; the UI wants text. */
function flattenResult(content) {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    return content
        .map(block => (block?.type === 'text' ? block.text : ''))
        .filter(Boolean)
        .join('\n');
}

/**
 * Turn a failure into something worth showing.
 *
 * Authentication is the one worth naming: on a machine with no Claude Code
 * login and no key, everything else about the panel looks broken, and the fix
 * is one command the user can run.
 */
/**
 * What the chat says when Claude Code is not signed in on this machine. It
 * carries a Sign in button there (see the transcript's Notice); the sentence
 * also names the settings page, for anywhere the button is not drawn.
 */
const SIGN_IN_NEEDED = 'Claude Code is not signed in on this computer. Sign in to use it here '
    + '(Settings > Accounts has the same button). The Claude desktop app\'s sign-in is its own '
    + 'and is not shared with other apps.';

function describeFailure(error) {
    const text = String(error?.message || error || 'Unknown error');
    if (/auth|credential|api[_ -]?key|unauthor|log ?in|sign ?in/i.test(text)) {
        return SIGN_IN_NEEDED;
    }
    if (/ENOENT|not found|spawn/i.test(text)) {
        return 'The Claude Code CLI could not be started. Install Claude Code and check that "claude" runs '
            + `in a terminal, then try again. (${text})`;
    }
    return text;
}

/** The environment a run or a question runs under: this machine's, moved to the account's folder. */
function accountEnv(settings = {}) {
    return { ...process.env, ...(settings.accountEnv || {}) };
}

/**
 * The fleet's shared sign-in: a long-lived token one computer made with
 * `claude setup-token` (see createFleetToken), synced to the others with the
 * keys. Read when a run starts rather than threaded through every caller.
 */
function fleetToken() {
    try {
        return require('../settings').readClaudeFleetToken() || '';
    } catch {
        return '';
    }
}

/**
 * Whether each account folder has a login of its own, by folder, as
 * `{ signedIn, at }`. Asked of `claude auth status`, which costs a second, so
 * kept: ten minutes for a yes, one for a no, so that signing in here takes
 * over from the fleet's sign-in within a minute.
 */
const ownLogins = new Map();
const OWN_LOGIN_TTL = { yes: 10 * 60 * 1000, no: 60 * 1000 };

const loginFolder = settings => (settings.accountEnv && settings.accountEnv.CLAUDE_CONFIG_DIR) || '';

/** A login that is the folder's own, not a token from the environment. */
const ownSignIn = status => Boolean(status?.signedIn) && status.method !== 'oauth_token';

function forgetOwnLogin() {
    ownLogins.clear();
}

async function hasOwnLogin(settings) {
    const folder = loginFolder(settings);
    const known = ownLogins.get(folder);
    if (known && Date.now() - known.at < (known.signedIn ? OWN_LOGIN_TTL.yes : OWN_LOGIN_TTL.no)) return known.signedIn;
    const status = describeAuthStatus((await runAuth(['status', '--json'], { settings })).stdout);
    // No answer at all is a CLI too slow to start, not a verdict: taken as
    // signed out, so the fleet's sign-in is tried rather than nothing, and
    // not kept, so the next run asks again.
    if (!status) return false;
    const signedIn = ownSignIn(status);
    ownLogins.set(folder, { signedIn, at: Date.now() });
    return signedIn;
}

/**
 * The environment a run starts with, credentials and all, first that applies:
 *
 *   a key the user stored in the app       ANTHROPIC_API_KEY
 *   a key or token set outside the app     left as it is
 *   the account's own Claude Code login    nothing to add
 *   the fleet's shared sign-in             CLAUDE_CODE_OAUTH_TOKEN
 *
 * The token goes only where there is no login: the CLI puts it ahead of a
 * stored login, so set everywhere it would quietly move every signed-in
 * computer onto whoever made it.
 */
async function authEnv(settings = {}) {
    const env = accountEnv(settings);
    if (settings.apiKey) {
        env.ANTHROPIC_API_KEY = settings.apiKey;
        return env;
    }
    if (env.ANTHROPIC_API_KEY || env.CLAUDE_CODE_OAUTH_TOKEN) return env;
    const token = fleetToken();
    if (token && !(await hasOwnLogin(settings))) env.CLAUDE_CODE_OAUTH_TOKEN = token;
    return env;
}

/**
 * Whether a run here would have a sign-in to start with: a key, a token, the
 * fleet's shared sign-in or the account's own login. Cheap after the first
 * ask (see hasOwnLogin). Not whether that sign-in still works: a refused one
 * shows up as `signInNeeded` on the run.
 */
async function hasSignIn({ settings = {} } = {}) {
    const env = accountEnv(settings);
    if (settings.apiKey || env.ANTHROPIC_API_KEY || env.CLAUDE_CODE_OAUTH_TOKEN || fleetToken()) return true;
    if (!executableFor(settings)) return false;
    return hasOwnLogin(settings);
}

/** What `claude setup-token` hands back: a long-lived OAuth token. */
const TOKEN_PATTERN = /sk-ant-oat\d{2}-[A-Za-z0-9_-]{20,}/;

/**
 * A terminal's output as text: escape sequences out, cursor steps right as
 * the spaces they stand for, and every other move or erase as a line break,
 * so words and the token come out apart. The CLI moves to the line after the
 * token with a cursor move, not a newline; dropped outright, that glued the
 * next word on ("…AAStore") and the fleet shared a token Anthropic refused.
 */
function plainTerminalText(raw) {
    return String(raw || '')
        .replace(/\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
        .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
        .replace(/\x1b\[(\d*)C/g, (match, count) => ' '.repeat(Math.min(Number(count) || 1, 8)))
        .replace(/\x1b\[[0-9;?]*[ABDEFGHJKSTdf]/g, '\n')
        .replace(/\x1b\[[0-9;?>=]*[ -\/]*[@-~]/g, '')
        .replace(/\x1b./g, '')
        .replace(/[\b]/g, '');
}

/**
 * Make a sign-in for the fleet to share, with `claude setup-token`.
 *
 * That command is a terminal program: it opens the browser on claude.com,
 * where the person approves, and the page shows a code to paste back into it;
 * then it prints a token good for a year. So it runs in a pseudo-terminal, wide
 * enough that the token is never wrapped, the address goes out for the page to
 * offer, `submit(code)` types the code in, and the token is picked out of what
 * it prints. The token goes to the caller and nowhere else: not to
 * `onProgress`, not to a log.
 *
 *   onProgress   `{ url }` once, `{ waiting: true }` when it asks for the code
 *
 * Resolves `{ ok, token, message }`. `cancel` ends the CLI.
 */
function createFleetToken({ settings = {}, onProgress = () => {} } = {}) {
    const executable = executableFor(settings);
    if (!executable) {
        return { done: Promise.resolve({ ok: false, message: missingMessage(settings) }), submit() {}, cancel() {} };
    }

    let child = null;
    let finished = false;
    let cancelled = false;
    let sawUrl = false;
    let asked = false;
    let buffer = '';
    let resolveDone = () => {};
    const done = new Promise((resolve) => { resolveDone = resolve; });

    const finish = (verdict) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        try { child?.kill(); } catch { /* already gone */ }
        resolveDone(verdict);
    };

    // As long as `login` waits for a password.
    const timer = setTimeout(() => finish({ ok: false, message: 'The sign-in took too long. Try again.' }), 10 * 60 * 1000);
    timer.unref?.();

    try {
        const pty = require('@lydell/node-pty');
        child = pty.spawn(executable, ['setup-token'], {
            name: 'xterm-256color',
            cols: 400,
            rows: 60,
            cwd: app.getPath('userData'),
            env: accountEnv(settings),
        });
    } catch (error) {
        finish({ ok: false, message: describeFailure(error) });
        return { done, submit() {}, cancel() {} };
    }

    child.onData((data) => {
        buffer = (buffer + plainTerminalText(data)).slice(-20000);
        const url = /https:\/\/\S+/.exec(buffer)?.[0];
        if (url && !sawUrl && /oauth|authorize/i.test(url)) {
            sawUrl = true;
            onProgress({ url });
        }
        if (!asked && /paste\s*code/i.test(buffer)) {
            asked = true;
            onProgress({ waiting: true });
        }
        const token = TOKEN_PATTERN.exec(buffer)?.[0];
        // Printed in one piece at that width; a moment's grace in case the
        // write was split mid-token.
        if (token) setTimeout(() => finish({ ok: true, token: TOKEN_PATTERN.exec(buffer)?.[0] || token, message: '' }), 300);
    });
    child.onExit(({ exitCode }) => {
        const token = TOKEN_PATTERN.exec(buffer)?.[0];
        if (token) finish({ ok: true, token, message: '' });
        else if (cancelled) finish({ ok: false, message: 'Cancelled.' });
        else {
            const last = buffer.split(/\r?\n/).map(line => line.trim()).filter(Boolean).pop() || '';
            finish({ ok: false, message: /error|invalid|fail/i.test(last) ? last.slice(0, 300) : `The sign-in stopped (exit ${exitCode}).` });
        }
    });

    return {
        done,
        submit(code) {
            const clean = String(code || '').trim();
            if (!clean || finished) return false;
            child.write(clean);
            setTimeout(() => { if (!finished) child.write('\r'); }, 150);
            return true;
        },
        cancel() {
            cancelled = true;
            try { child?.kill(); } catch { /* already gone */ }
            setTimeout(() => finish({ ok: false, message: 'Cancelled.' }), 500);
        },
    };
}

/**
 * Run one `claude auth` subcommand and collect what it prints.
 *
 * Resolves `{ code, stdout, stderr }` and never rejects: a CLI that is
 * missing or that times out is an answer with a code on it.
 */
function runAuth(args, { settings = {}, timeout = 20000, env = {} } = {}) {
    const executable = executableFor(settings);
    if (!executable) return Promise.resolve({ code: -1, stdout: '', stderr: missingMessage(settings) });
    return new Promise((resolve) => {
        execFile(executable, ['auth', ...args], {
            env: { ...accountEnv(settings), ...env },
            timeout,
            windowsHide: true,
            maxBuffer: 1024 * 1024,
        }, (error, stdout, stderr) => {
            const code = error ? (typeof error.code === 'number' ? error.code : -1) : 0;
            resolve({ code, stdout: String(stdout || ''), stderr: String(stderr || '') });
        });
    });
}

/**
 * Who an account is signed in as, from `claude auth status --json`.
 *
 * The CLI answers from the account's own folder, costs no tokens and starts
 * no session. It exits 1 when nobody is signed in and still prints the JSON,
 * so the text is read whatever the code says.
 */
function describeAuthStatus(text) {
    let parsed = null;
    try {
        parsed = JSON.parse(String(text || '').trim());
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;
    return {
        signedIn: Boolean(parsed.loggedIn),
        email: parsed.email || '',
        plan: parsed.subscriptionType || '',
        organization: parsed.orgName || '',
        method: parsed.authMethod && parsed.authMethod !== 'none' ? parsed.authMethod : '',
    };
}

async function authStatus({ settings = {} } = {}) {
    const own = describeAuthStatus((await runAuth(['status', '--json'], { settings })).stdout);
    if (own) ownLogins.set(loginFolder(settings), { signedIn: ownSignIn(own), at: Date.now() });
    if (!own || ownSignIn(own)) return own;
    // Signed out here, but the fleet shares a sign-in: that is what a run
    // would use, so it is what the account page is told. The CLI does not
    // check a token's worth when asked this, so `fleet` says where it came
    // from rather than that it works.
    const token = fleetToken();
    if (!token) return own;
    const shared = describeAuthStatus((await runAuth(['status', '--json'], {
        settings,
        env: { CLAUDE_CODE_OAUTH_TOKEN: token },
    })).stdout);
    return shared?.signedIn ? { ...shared, fleet: true } : own;
}

/** The SDK's /usage request, under whatever name this version gives it. */
const USAGE_REQUEST = 'usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET';

/**
 * Who the account is and how much of its plan is left, without a turn.
 *
 * The identity comes from `auth status`. The plan windows come from the same
 * figures the CLI's own /usage screen draws, asked for over the SDK's control
 * channel with a session that is brought up, asked and put down, the way
 * `listModels` reads the model list: no prompt is ever sent.
 *
 * That request is marked experimental in the SDK and may be renamed, so it is
 * looked for rather than assumed. Where it is missing the answer has no
 * windows, and the page keeps the ones the last turn's rate-limit events left.
 */
async function readLimits({ settings = {} } = {}) {
    const executable = executableFor(settings);
    if (!executable) return { identity: null, windows: [], error: missingMessage(settings) };

    const identity = await authStatus({ settings });
    // No JSON at all is a CLI that did not answer (slow to start, timed
    // out), not an account that is signed out.
    if (!identity) return { identity: null, windows: [], error: 'Claude Code did not answer. Try again in a moment.' };
    if (!identity.signedIn) return { identity, windows: [] };
    // Plan windows are a claude.ai subscription's. A Console login is billed
    // per token and has none to report.
    if (identity.method && identity.method !== 'claude.ai') return { identity, windows: [], planless: true };

    const sdk = await loadSdk();
    const input = createInputStream();
    const abortController = new AbortController();
    const stream = sdk.query({
        prompt: input,
        options: {
            pathToClaudeCodeExecutable: executable,
            allowedTools: [],
            permissionMode: 'default',
            abortController,
            env: await authEnv(settings),
            cwd: app.getPath('userData'),
            settingSources: [],
        },
    });
    const pump = (async () => {
        try {
            for await (const message of stream) {
                if (message?.type === 'system' && message.subtype === 'init') break;
            }
        } catch {
            // Torn down below.
        }
    })();

    try {
        if (typeof stream[USAGE_REQUEST] !== 'function') return { identity, windows: [], unsupported: true };
        const usage = await stream[USAGE_REQUEST]();
        return {
            identity: { ...identity, plan: usage?.subscription_type || identity.plan },
            windows: require('../limits').fromClaudeUsage(usage),
        };
    } catch (error) {
        return { identity, windows: [], error: describeFailure(error) };
    } finally {
        input.close();
        abortController.abort();
        try {
            await stream.return?.();
        } catch {
            // Already gone.
        }
        await pump.catch(() => {});
    }
}

/**
 * Sign an account in, with `claude auth login`.
 *
 * The CLI opens the browser itself and waits for it to come back on a
 * listener of its own; the login lands in the account's folder because the
 * variable points it there. What it prints is passed on line by line, and the
 * first address in it is picked out for the page to offer, since the browser
 * does not always open on its own.
 *
 *   onProgress   called with `{ line }` for each line and `{ url }` once
 *
 * Resolves `{ ok, message }`. `cancel` kills the CLI.
 */
function login({ settings = {}, onProgress = () => {} } = {}) {
    const executable = executableFor(settings);
    if (!executable) {
        return { done: Promise.resolve({ ok: false, message: missingMessage(settings) }), cancel() {} };
    }

    let child = null;
    let cancelled = false;
    let sawUrl = false;
    let tail = '';

    const done = new Promise((resolve) => {
        try {
            child = spawn(executable, ['auth', 'login', '--claudeai'], {
                env: accountEnv(settings),
                stdio: ['pipe', 'pipe', 'pipe'],
                windowsHide: true,
            });
        } catch (error) {
            resolve({ ok: false, message: describeFailure(error) });
            return;
        }

        // Ten minutes to find a password; after that the listener goes.
        const timer = setTimeout(() => child.kill(), 10 * 60 * 1000);
        timer.unref?.();

        const read = (chunk) => {
            const text = chunk.toString('utf8');
            tail = (tail + text).slice(-2000);
            for (const line of text.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
                onProgress({ line: line.slice(0, 500) });
                const url = /https:\/\/\S+/.exec(line)?.[0];
                if (url && !sawUrl) {
                    sawUrl = true;
                    onProgress({ url });
                }
            }
        };
        child.stdout.on('data', read);
        child.stderr.on('data', read);
        child.on('error', (error) => {
            clearTimeout(timer);
            resolve({ ok: false, message: describeFailure(error) });
        });
        child.on('close', (code) => {
            clearTimeout(timer);
            if (cancelled) resolve({ ok: false, message: 'Cancelled.' });
            else if (code === 0) resolve({ ok: true, message: '' });
            else resolve({ ok: false, message: tail.trim().split(/\r?\n/).pop() || `The sign-in stopped (exit ${code}).` });
        });
    });

    return {
        done,
        cancel() {
            cancelled = true;
            try { child?.kill(); } catch { /* already gone */ }
        },
    };
}

/** Sign an account out, removing its login from its folder. */
async function logout({ settings = {} } = {}) {
    const result = await runAuth(['logout'], { settings, timeout: 15000 });
    return { ok: result.code === 0 };
}

/**
 * Whether this agent is on this machine, for the tick that switches it on.
 *
 * The same lookup `start` does, run before anything is switched on rather than
 * on the first message. Switching an agent on and finding out days later, in
 * the middle of a question, that it was never installed is the failure this
 * exists to stop: the tick either takes or says why, in the moment the person
 * is looking at the setting.
 *
 * No spawn and no network, only the fs walk `findClaude` already does, so this
 * is a few milliseconds and does not need a timeout.
 */
function detect() {
    return { ok: Boolean(findClaude()), reason: 'notFound' };
}

module.exports = {
    start,
    systemPromptOption,
    title,
    btw,
    listModels,
    detect,
    readLimits,
    login,
    logout,
    authStatus,
    hasSignIn,
    createFleetToken,
    forgetOwnLogin,
    describeAuthStatus,
    findClaude,
    plainTerminalText,
    TOKEN_PATTERN,
    nativeAutoApproved,
    claudeCandidates,
    findDesktopClaude,
    desktopClaudeCandidates,
    translate,
    userContent,
    createTurnTracker,
    backgroundTasks,
    createContextMeter,
    contextWindowOf,
    alwaysLoaded,
    ALWAYS_LOADED,
    LOCAL_TOOLS,
    WEB_TOOLS,
    AGENT_TOOLS,
    SERVER_NAME,
    // The SDK takes image blocks in a user turn, which is the whole of what
    // "attach a screenshot" needs. Codex takes them as files instead (see its
    // provider); the agents driven through a text prompt have no slot at all,
    // and the composer only offers the button where main says it works.
    supportsImages: true,
    conversationRoot,
};
