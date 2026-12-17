const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const spawn = require('cross-spawn');
const { app } = require('electron');

const mcpHost = require('../mcp-host');
const mcpConfig = require('../mcp-config');
const sandboxLib = require('../sandbox');
const acp = require('./acp');
// Pictures staged for the turn, as files the CLI is pointed at. Shared with
// the Codex provider, whose headless run takes them the same way (see Grok).
const { stageImages } = require('./codex');

/**
 * The Antigravity provider.
 *
 * Antigravity CLI (`agy`) is Google's terminal agent, and the successor to
 * Gemini CLI for Google AI plans. It has no session protocol of its own yet,
 * but its print mode streams: `--input-format stream-json` takes the turn on
 * stdin and `--output-format stream-json` answers with `init`, `step_update`
 * and `result` lines. This runs one process per turn, the way the Grok and
 * Kimi providers do, and carries the conversation from turn to turn with
 * `--conversation <id>`.
 *
 * Two things differ from the other agents here, and both come from the CLI.
 *
 * Tools reach it through a workspace MCP config. There is no flag for an MCP
 * server, so `.agents/mcp_config.json` is written into our own working
 * directory at the top of every turn, pointing at `mcp-host`. The process
 * stays in that directory: agy only reads the file from the directory it runs
 * in, and the file is not written into a repository. A folder the agent may
 * write is handed over with `--add-dir` instead. The user's own `~/.gemini`
 * is never written to.
 *
 * It cannot be asked. A headless run has no channel for approvals: anything
 * that needs one is soft-denied and listed in the result's `denied_actions`.
 * So under "never ask" the run is started with permissions skipped, which is
 * what that setting means everywhere else; under any other mode nothing is
 * pre-approved, and what it would have done is reported in the conversation
 * rather than lost. Our own tools are gated by mcp-host either way.
 *
 * Its default login lives in the OS keyring, one per machine. Additional
 * accounts run with an isolated home and SSH_CONNECTION set (plus D-Bus
 * cleared on Linux), which switches `agy` to file-based token storage inside
 * that folder and signs in through `agy acp --login`. The plan's windows are
 * read with `/usage`, which spends no quota.
 */

const SERVER_NAME = 'remote';
const LABEL = 'Antigravity';
const IDLE_TIMEOUT = 30 * 60 * 1000;
const CLI_MANIFEST_BASE = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests';
const MANIFEST_TIMEOUT = 30 * 1000;
const DOWNLOAD_TIMEOUT = 5 * 60 * 1000;
const AUTH_PROMPT_PATTERN = /Authentication required\.\s*Please visit the URL to log in|Waiting for authentication \(timeout/i;
const AUTH_PASTE_PATTERN = /paste\s+the\s+authorization\s+code|paste\s+.*code.*press\s+enter/i;

/**
 * The effort suffix `agy models` bakes into each slug (`claude-opus-5-5-medium`),
 * and the base model underneath it. The CLI also accepts the base with `--effort`,
 * but rejects a suffixed slug paired with a different `--effort` as conflicting,
 * and an `--effort` the base has no variant for (`claude-opus-5-5` has no `xhigh`).
 */
const EFFORT_SUFFIX = /-(low|medium|high|xhigh|max|ultra)$/i;

/** The base model of a slug, without its baked-in tier (`claude-opus-5-5-medium` gives `claude-opus-5-5`). */
function baseModelOf(value) {
    const text = String(value || '');
    const suffix = EFFORT_SUFFIX.exec(text);
    return suffix ? text.slice(0, -suffix[0].length) : text;
}

/**
 * The `--effort` sent for an app level.
 *
 * No model in the current lineup offers above `high` (`agy models` lists only
 * low/medium/high variants, and `claude-opus-5-5` reports exactly those as
 * available), so higher stored stops ride as `high` rather than hard-erroring
 * the turn the way a mismatched `--effort` does. Revisit when `agy models`
 * shows higher variants: their levels then belong here verbatim and in
 * `EFFORT_ORDER` below.
 */
const EFFORT_MAP = { low: 'low', medium: 'medium', high: 'high', xhigh: 'high', max: 'high', ultra: 'high' };

/** The effort order `describeModels` reports per base model in. */
const EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max'];

let override = null;
let installing = null;

function envValue(env, ...names) {
    for (const name of names) {
        if (env?.[name]) return env[name];
    }
    return '';
}

function defaultUserData() {
    try { return app.getPath('userData'); } catch { return ''; }
}

function managedAgyDir({ userData, paths = path } = {}) {
    const root = userData !== undefined ? userData : defaultUserData();
    return root ? paths.join(root, 'agent-bins', 'antigravity') : '';
}

function filePresent(target, { accessSync, statSync } = {}) {
    if (!target) return false;
    try {
        if (accessSync) {
            accessSync(target, fs.constants.F_OK);
            return true;
        }
        const stat = (statSync || fs.statSync)(target);
        return stat.isFile() && stat.size > 0;
    } catch {
        return false;
    }
}

/**
 * Where the Antigravity desktop app installs itself on each platform.
 *
 * The desktop app ships its own Electron executable and language server rather
 * than the `agy` CLI binary, but both surfaces share the same OS keyring login.
 * Detecting the desktop app lets Acestes recognize an existing Antigravity
 * installation and pull Google's companion `agy` CLI automatically so models,
 * usage, and headless runs work without manual terminal setup.
 */
function desktopCandidates({ env = process.env, home = os.homedir(), platform = process.platform } = {}) {
    const windows = platform === 'win32';
    const paths = windows ? path.win32 : path.posix;
    const found = [];
    if (windows) {
        const local = envValue(env, 'LOCALAPPDATA', 'LocalAppData') || paths.join(home, 'AppData', 'Local');
        const programFiles = envValue(env, 'ProgramFiles', 'PROGRAMFILES') || 'C:\\Program Files';
        const programFilesX86 = envValue(env, 'ProgramFiles(x86)', 'PROGRAMFILES(X86)');
        const roots = [
            paths.join(local, 'Programs', 'antigravity'),
            paths.join(local, 'Programs', 'Antigravity'),
            paths.join(local, 'Antigravity'),
            paths.join(programFiles, 'Antigravity'),
            paths.join(programFiles, 'antigravity'),
            ...(programFilesX86 ? [paths.join(programFilesX86, 'Antigravity')] : []),
        ];
        for (const root of [...new Set(roots)]) {
            found.push({
                exe: paths.join(root, 'Antigravity.exe'),
                asar: paths.join(root, 'resources', 'app.asar'),
                root,
            });
        }
    } else if (platform === 'darwin') {
        for (const root of ['/Applications/Antigravity.app', paths.join(home, 'Applications', 'Antigravity.app')]) {
            found.push({
                exe: paths.join(root, 'Contents', 'MacOS', 'Antigravity'),
                asar: paths.join(root, 'Contents', 'Resources', 'app.asar'),
                root,
            });
        }
    } else {
        const roots = [
            '/opt/Antigravity',
            '/opt/antigravity',
            '/usr/lib/antigravity',
            paths.join(home, '.local', 'share', 'antigravity'),
            paths.join(home, 'Antigravity'),
            paths.join(home, 'Applications', 'Antigravity'),
        ];
        for (const root of roots) {
            for (const bin of ['Antigravity', 'antigravity']) {
                found.push({ exe: paths.join(root, bin), asar: paths.join(root, 'resources', 'app.asar'), root });
            }
        }
        for (const exe of ['/usr/bin/antigravity', '/usr/local/bin/antigravity']) {
            found.push({ exe, asar: '', root: paths.dirname(exe) });
        }
    }
    return found;
}

/**
 * Custom desktop install paths recorded in Antigravity's own shims
 * (`agy-node.cmd` / `agentapi.bat` on Windows, `agy-node` / `agentapi` on Unix).
 * Only returned when the referenced binary actually exists on disk, so stale
 * shims left behind after uninstall never read as an installed app.
 */
function shimDesktopCandidates({
    env = process.env,
    home = os.homedir(),
    platform = process.platform,
    readFileSync = fs.readFileSync,
} = {}) {
    const windows = platform === 'win32';
    const paths = windows ? path.win32 : path.posix;
    const shims = [];
    if (windows) {
        const appData = envValue(env, 'APPDATA', 'AppData') || paths.join(home, 'AppData', 'Roaming');
        shims.push(
            paths.join(appData, 'Antigravity', 'bin', 'agy-node.cmd'),
            paths.join(home, '.gemini', 'antigravity', 'bin', 'agentapi.bat'),
        );
    } else if (platform === 'darwin') {
        shims.push(
            paths.join(home, 'Library', 'Application Support', 'Antigravity', 'bin', 'agy-node'),
            paths.join(home, '.gemini', 'antigravity', 'bin', 'agentapi'),
        );
    } else {
        const configHome = envValue(env, 'XDG_CONFIG_HOME') || paths.join(home, '.config');
        shims.push(
            paths.join(configHome, 'Antigravity', 'bin', 'agy-node'),
            paths.join(home, '.gemini', 'antigravity', 'bin', 'agentapi'),
        );
    }

    const found = [];
    const exePattern = windows
        ? /"([^"\r\n]+?(?:Antigravity|language_server)\.exe)"/gi
        : /["']?(\/[^"'\s\r\n]+?(?:\/Antigravity|\/antigravity|\/language_server))["']?/g;

    for (const shim of shims) {
        let text = '';
        try { text = String(readFileSync(shim, 'utf8')); } catch { continue; }
        let match;
        exePattern.lastIndex = 0;
        while ((match = exePattern.exec(text)) !== null) {
            const target = match[1];
            if (/language_server(\.exe)?$/i.test(target)) {
                // `<root>/resources/bin/language_server.exe` or `<app>/Contents/Resources/bin/language_server`
                const resourcesDir = paths.dirname(paths.dirname(target));
                const root = platform === 'darwin' ? paths.dirname(paths.dirname(resourcesDir)) : paths.dirname(resourcesDir);
                const appExe = windows
                    ? paths.join(root, 'Antigravity.exe')
                    : platform === 'darwin'
                        ? paths.join(root, 'Contents', 'MacOS', 'Antigravity')
                        : paths.join(root, 'Antigravity');
                const asar = paths.join(resourcesDir, 'app.asar');
                found.push({ exe: appExe, asar, root });
                found.push({ exe: target, asar, root });
            } else {
                const root = platform === 'darwin'
                    ? paths.dirname(paths.dirname(paths.dirname(target)))
                    : paths.dirname(target);
                const asar = platform === 'darwin'
                    ? paths.join(root, 'Contents', 'Resources', 'app.asar')
                    : paths.join(root, 'resources', 'app.asar');
                found.push({ exe: target, asar, root });
            }
        }
    }
    return found;
}

/** The installed Antigravity desktop app (`{ exe, asar, root }`), or null. */
function findAntigravityDesktop(options = {}) {
    const platform = options.platform || process.platform;
    const probe = { accessSync: options.accessSync, statSync: options.statSync };
    const candidates = [
        ...desktopCandidates(options),
        ...shimDesktopCandidates(options),
    ];
    for (const candidate of candidates) {
        if (filePresent(candidate.exe, probe)) return candidate;
    }
    if (platform === 'linux' && !options.accessSync && !options.statSync) {
        const onPath = acp.findBinary(['antigravity'], { env: options.env, platform });
        if (onPath) return { exe: onPath, asar: '', root: path.posix.dirname(onPath) };
    }
    return null;
}

function findAgy({ env = process.env, home = os.homedir(), platform = process.platform, userData } = {}) {
    const windows = platform === 'win32';
    const paths = windows ? path.win32 : path.posix;
    const extra = [];
    if (windows) {
        const local = envValue(env, 'LOCALAPPDATA', 'LocalAppData') || paths.join(home, 'AppData', 'Local');
        const appData = envValue(env, 'APPDATA', 'AppData') || paths.join(home, 'AppData', 'Roaming');
        extra.push(
            paths.join(local, 'agy', 'bin'),
            paths.join(appData, 'Antigravity', 'bin'),
            paths.join(home, '.gemini', 'antigravity', 'bin'),
            paths.join(local, 'Programs', 'antigravity', 'bin'),
            paths.join(local, 'Programs', 'antigravity', 'resources', 'bin'),
        );
    } else if (platform === 'darwin') {
        extra.push(
            paths.join(home, '.gemini', 'antigravity', 'bin'),
            '/Applications/Antigravity.app/Contents/Resources/bin',
            paths.join(home, 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'bin'),
        );
    } else {
        extra.push(
            paths.join(home, '.gemini', 'antigravity', 'bin'),
            '/opt/Antigravity/resources/bin',
            '/opt/antigravity/resources/bin',
        );
    }
    const useHostManaged = userData !== undefined || (home === os.homedir() && platform === process.platform);
    const managed = useHostManaged ? managedAgyDir({ userData, paths }) : '';
    if (managed) extra.push(managed);
    extra.push(...acp.commonRoots({ env, home, platform }));
    return acp.findBinary(['agy'], { extra, env, platform });
}

/** The release-manifest platform key Google's official CLI installer uses. */
function platformSlug({ platform = process.platform, arch = process.arch, isMusl } = {}) {
    const cpu = arch === 'arm64' ? 'arm64' : arch === 'x64' ? 'amd64' : '';
    if (!cpu) return '';
    if (platform === 'win32') return `windows_${cpu}`;
    if (platform === 'darwin') return `darwin_${cpu}`;
    if (platform === 'linux') {
        const musl = typeof isMusl === 'boolean'
            ? isMusl
            : (fs.existsSync('/lib/libc.musl-x86_64.so.1') || fs.existsSync('/lib/libc.musl-aarch64.so.1'));
        return musl ? `linux_${cpu}_musl` : `linux_${cpu}`;
    }
    return '';
}

function isTrustedDownloadUrl(raw) {
    try {
        const parsed = new URL(String(raw || ''));
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        return host === 'storage.googleapis.com'
            || host === 'antigravity.google'
            || host.endsWith('.antigravity.google')
            || host.endsWith('.run.app');
    } catch {
        return false;
    }
}

/** Candidate destination paths for the companion `agy` CLI, preferred first. */
function installTargets({ env = process.env, home = os.homedir(), platform = process.platform, userData } = {}) {
    const windows = platform === 'win32';
    const paths = windows ? path.win32 : path.posix;
    const binName = windows ? 'agy.exe' : 'agy';
    const targets = [];
    if (windows) {
        const local = envValue(env, 'LOCALAPPDATA', 'LocalAppData') || paths.join(home, 'AppData', 'Local');
        targets.push(paths.join(local, 'agy', 'bin', binName));
    } else {
        targets.push(paths.join(home, '.local', 'bin', binName));
    }
    const managed = managedAgyDir({ userData, paths });
    if (managed) targets.push(paths.join(managed, binName));
    return [...new Set(targets)];
}

/**
 * Download and SHA-512 verify Google's official `agy` CLI binary.
 *
 * Mirrors the official `install.ps1` / `install.sh` scripts (same manifest
 * endpoint, same SHA-512 verification, same install folder) without mutating
 * shell profiles or registry PATH entries.
 */
async function installAgy({
    env = process.env,
    home = os.homedir(),
    platform = process.platform,
    arch = process.arch,
    userData,
    isMusl,
    fetchFn = fetch,
    manifestBase = CLI_MANIFEST_BASE,
    extractTarFn,
} = {}) {
    const slug = platformSlug({ platform, arch, isMusl });
    if (!slug) throw new Error(`Unsupported platform for Antigravity CLI: ${platform}/${arch}`);

    const manifestUrl = `${manifestBase}/${slug}.json`;
    const manifestResponse = await fetchFn(manifestUrl, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(MANIFEST_TIMEOUT),
    });
    if (!manifestResponse.ok) {
        throw new Error(`Antigravity CLI manifest returned HTTP ${manifestResponse.status}`);
    }
    const manifest = await manifestResponse.json();
    const downloadUrl = String(manifest?.url || '');
    const expectedSha = String(manifest?.sha512 || '').trim().toLowerCase();
    if (!isTrustedDownloadUrl(downloadUrl)) {
        throw new Error('Antigravity CLI manifest did not provide a valid download URL.');
    }
    if (!/^[0-9a-f]{128}$/.test(expectedSha)) {
        throw new Error('Antigravity CLI manifest did not provide a valid SHA-512 checksum.');
    }

    // Pick the first writable target directory before downloading ~200MB.
    const targets = installTargets({ env, home, platform, userData });
    let targetPath = '';
    for (const candidate of targets) {
        try {
            fs.mkdirSync(path.dirname(candidate), { recursive: true });
            const probe = path.join(path.dirname(candidate), `.agy-probe-${process.pid}-${Date.now()}`);
            fs.writeFileSync(probe, '');
            fs.unlinkSync(probe);
            targetPath = candidate;
            break;
        } catch {
            // Try the fallback directory.
        }
    }
    if (!targetPath) {
        throw new Error('No writable folder available to install the Antigravity CLI.');
    }

    const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-agy-'));
    const isTarGz = /\.tar\.gz(?:$|\?)/i.test(downloadUrl);
    const stagingPayload = path.join(stagingDir, isTarGz ? 'agy.tar.gz' : (platform === 'win32' ? 'agy.exe' : 'agy'));
    const tmpTarget = path.join(path.dirname(targetPath), `.agy-install-${process.pid}-${Date.now()}.tmp`);

    try {
        const binaryResponse = await fetchFn(downloadUrl, {
            redirect: 'follow',
            signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT),
        });
        if (!binaryResponse.ok) {
            throw new Error(`Antigravity CLI download returned HTTP ${binaryResponse.status}`);
        }

        const hash = crypto.createHash('sha512');
        const writer = fs.createWriteStream(stagingPayload);
        try {
            if (binaryResponse.body && typeof binaryResponse.body[Symbol.asyncIterator] === 'function') {
                for await (const chunk of binaryResponse.body) {
                    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                    hash.update(buffer);
                    if (!writer.write(buffer)) {
                        await new Promise((resolve, reject) => {
                            const onDrain = () => { writer.off('error', onError); resolve(); };
                            const onError = (err) => { writer.off('drain', onDrain); reject(err); };
                            writer.once('drain', onDrain);
                            writer.once('error', onError);
                        });
                    }
                }
            } else {
                const buffer = Buffer.from(await binaryResponse.arrayBuffer());
                hash.update(buffer);
                writer.write(buffer);
            }
            await new Promise((resolve, reject) => {
                const onFinish = () => { writer.off('error', onError); resolve(); };
                const onError = (err) => { writer.off('finish', onFinish); reject(err); };
                writer.once('finish', onFinish);
                writer.once('error', onError);
                writer.end();
            });
        } catch (error) {
            writer.destroy();
            if (!writer.closed) {
                await new Promise(resolve => writer.once('close', resolve));
            }
            throw error;
        }

        const actualSha = hash.digest('hex').toLowerCase();
        if (actualSha !== expectedSha) {
            throw new Error('Antigravity CLI checksum verification failed.');
        }

        let sourceBinary = stagingPayload;
        if (isTarGz) {
            if (typeof extractTarFn === 'function') {
                sourceBinary = await extractTarFn(stagingPayload, stagingDir);
            } else {
                const extracted = spawnSync('tar', ['-xzf', stagingPayload, '-C', stagingDir, 'antigravity'], { windowsHide: true });
                if (extracted.error || extracted.status !== 0) {
                    throw new Error(`Could not extract Antigravity CLI archive: ${extracted.error?.message || extracted.stderr?.toString() || 'tar failed'}`);
                }
                sourceBinary = path.join(stagingDir, 'antigravity');
            }
            if (!fs.existsSync(sourceBinary)) {
                throw new Error('Extracted Antigravity CLI binary was not found in archive.');
            }
        }

        // Copy into the target directory first so the final rename is atomic on
        // the same filesystem and findAgy() never observes a half-written file.
        fs.copyFileSync(sourceBinary, tmpTarget);
        if (platform !== 'win32') {
            try { fs.chmodSync(tmpTarget, 0o755); } catch { /* best effort */ }
        }
        fs.renameSync(tmpTarget, targetPath);
        if (platform === 'darwin') {
            try { spawnSync('xattr', ['-d', 'com.apple.quarantine', targetPath], { stdio: 'ignore' }); } catch { /* best effort */ }
        }
        return targetPath;
    } finally {
        try { fs.unlinkSync(tmpTarget); } catch { /* already moved or absent */ }
        try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
}

/**
 * Ensure `agy` is available on disk. When only the Antigravity desktop app is
 * installed, downloads Google's official companion CLI once so it reuses the
 * desktop app's existing keyring sign-in.
 */
async function ensureAgy(options = {}) {
    const existing = findAgy(options);
    if (existing) return existing;
    if (!findAntigravityDesktop(options)) return '';
    const custom = Boolean(options.fetchFn || options.installFn || options.home || options.platform || options.userData !== undefined);
    const runInstall = () => (typeof options.installFn === 'function' ? options.installFn(options) : installAgy(options));
    if (custom) return runInstall();
    if (!installing) {
        installing = runInstall().finally(() => { installing = null; });
    }
    return installing;
}

function commandFor(args) {
    if (override) return { command: override.command, args: [...override.args, ...args] };
    const binary = findAgy();
    return binary ? { command: binary, args } : null;
}

async function resolveCommand(args) {
    const direct = commandFor(args);
    if (direct) return direct;
    if (!findAntigravityDesktop()) return null;
    try {
        await ensureAgy();
    } catch {
        return null;
    }
    return commandFor(args);
}

function workspace(settings) {
    let root;
    try { root = app.getPath('userData'); } catch { root = os.tmpdir(); }
    const folder = settings?.cloudBridge ? 'antigravity-cloud-bridge' : 'antigravity';
    const directory = path.join(root, 'agent-workspaces', folder);
    try { fs.mkdirSync(path.join(directory, '.agents'), { recursive: true }); } catch { /* the spawn says so */ }
    return directory;
}

/**
 * Writable grants to pass as `--add-dir`.
 *
 * The process cwd stays `workspace()`, because that is the only place agy
 * reads `.agents/mcp_config.json` from. Adding the grant makes it part of
 * the workspace without writing that file into the repository. A read-only
 * grant is left out: `--add-dir` makes the folder writable. Local tools off
 * adds nothing, so the switch that says this machine is not to be written
 * still holds.
 */
function addedDirectories(settings) {
    if (settings?.allowLocalTools === false) return [];
    return sandboxLib.writableFolders(settings?.sandbox);
}

/** The workspace MCP config: the agent's own servers, then ours. */
function writeMcpConfig(directory, settings, host) {
    const servers = {};
    const own = mcpConfig.agentServers(
        (settings.mcpServers || []).filter(entry => entry?.name !== SERVER_NAME),
        settings.sandbox,
        settings.agentId,
    );
    for (const [name, spec] of Object.entries(own)) {
        servers[name] = spec.type === 'http'
            ? { serverUrl: spec.url, ...(spec.headers ? { headers: spec.headers } : {}) }
            : { command: spec.command, args: spec.args || [], ...(spec.env ? { env: spec.env } : {}) };
    }
    if (host) servers[SERVER_NAME] = { serverUrl: host.url, headers: { Authorization: `Bearer ${host.token}` } };
    fs.writeFileSync(path.join(directory, '.agents', 'mcp_config.json'), JSON.stringify({ mcpServers: servers }, null, 2));
}

function runArguments({ model, effort, conversationId, skipPermissions, directories = [] }) {
    // The tier rides as `--effort` on the base model, never as a suffixed slug:
    // an old stored `claude-opus-5-5-medium` still normalises to its base, so
    // `--model` and `--effort` can never name two different tiers the way
    // `claude-opus-5-5-medium` with `--effort high` did.
    const base = baseModelOf(model);
    return [
        '--input-format', 'stream-json',
        '--output-format', 'stream-json',
        '--print-timeout', '12h',
        ...(base ? ['--model', base] : []),
        ...(EFFORT_MAP[effort] ? ['--effort', EFFORT_MAP[effort]] : []),
        ...(conversationId ? ['--conversation', conversationId] : []),
        ...(skipPermissions ? ['--dangerously-skip-permissions'] : []),
        ...directories.flatMap(directory => ['--add-dir', directory]),
    ];
}

/** Whether an error output indicates an unsigned-in Antigravity account. */
function isAuthFailure(text = '', stderr = '') {
    const combined = `${text || ''}\n${stderr || ''}`;
    return /auth|log ?in|sign ?in|credential|unauthenticated|401/i.test(combined);
}

/** What went wrong, from the result, the stderr error line, or the exit. */
function describeFailure(text, stderr = '') {
    const structured = /AGY_ERROR:\s*(\{.*\})/.exec(stderr)?.[1];
    let message = String(text || '');
    if (structured) {
        try { message = JSON.parse(structured).message || message; } catch { /* as it was */ }
    }
    if (isAuthFailure(message, stderr)) {
        return 'Antigravity is not signed in. Sign in from Settings > Accounts (or run "agy" in a terminal), then try again.';
    }
    if (/ENOENT|not found|spawn/i.test(message)) {
        return `Antigravity could not be started. Check that "agy" runs in a terminal. (${message})`;
    }
    const last = stderr.trim().split(/\r?\n/).filter(line => line && !line.startsWith('AGY_ERROR')).pop();
    return message || last || 'Antigravity stopped without saying why.';
}

/** A result's token usage, in the shape the limits page reads. */
function usageOf(usage) {
    if (!usage) return null;
    const input = Number(usage.input_tokens) || 0;
    const output = Number(usage.output_tokens) || 0;
    const thinking = Number(usage.thinking_tokens) || 0;
    const total = Number(usage.total_tokens) || 0;
    // Older/scripted payloads keep thinking outside output_tokens (total = input + output + thinking);
    // current `agy` builds already include thinking_tokens inside output_tokens (total = input + output).
    const separateThinking = thinking > 0 && (total === 0 || total >= input + output + thinking);
    return {
        input_tokens: input,
        output_tokens: output + (separateThinking ? thinking : 0),
        cache_read_input_tokens: Number(usage.cache_read_tokens) || 0,
    };
}

/**
 * The model's context window, for the composer's ring.
 *
 * `agy` print mode reports per-round token usage on `step_update` but does not
 * include the model's window size in `init` or `result`, and `/context` is
 * refused in print mode. Known Antigravity model families map to their
 * published windows; unknown models report 0 (tokens shown, no guessed percent).
 */
function contextWindowFor(model) {
    const id = String(model || '').toLowerCase();
    if (!id) return 0;
    if (/\[1m\]/.test(id)) return 1000000;
    if (/^gemini-/.test(id)) return 1000000;
    if (/^claude-/.test(id)) return 200000;
    if (/^gpt-oss-/.test(id)) return 128000;
    return 0;
}

/** Total context occupancy of one model round, and how much of it came from cache. */
function contextTokensOf(usage) {
    if (!usage || typeof usage !== 'object') return { used: 0, cached: 0 };
    const input = Number(usage.input_tokens) || 0;
    const output = Number(usage.output_tokens) || 0;
    const thinking = Number(usage.thinking_tokens) || 0;
    const cached = Number(usage.cache_read_tokens) || 0;
    const total = Number(usage.total_tokens) || 0;
    const separateThinking = thinking > 0 && (total === 0 || total >= input + output + thinking);
    const nonCached = input + output + (separateThinking ? thinking : 0);
    // In `agy`, `cache_read_tokens` is reported alongside uncached `input_tokens`
    // (total_tokens = input_tokens + output_tokens without cache_read_tokens).
    // Guard against a future build that folds cache_read_tokens into total_tokens.
    const used = total >= nonCached + cached ? total : nonCached + cached;
    return { used, cached };
}

/** Unwrap `agy`'s lazy `call_mcp_tool` wrapper into the underlying tool call. */
function unwrapTool(rawName, rawParameters) {
    const params = rawParameters && typeof rawParameters === 'object' ? rawParameters : {};
    if (rawName === 'call_mcp_tool' && params.ToolName) {
        const server = String(params.ServerName || '').trim();
        const toolName = String(params.ToolName || '').trim();
        const innerArgs = params.Arguments && typeof params.Arguments === 'object' ? params.Arguments : {};
        const ours = acp._test.ourTool({ server, toolName });
        if (ours) return { name: ours, rawName: toolName, local: false, input: innerArgs };
        const qualified = server ? `mcp__${server}__${toolName}` : toolName;
        return { name: qualified, rawName: toolName, local: true, input: innerArgs };
    }
    const ours = acp._test.ourTool({ title: rawName, toolName: rawName });
    return { name: ours || rawName, rawName, local: !ours, input: params };
}

const TERMINAL_TOOL_STATES = new Set(['DONE', 'ERROR', 'FAILED', 'CANCELED', 'CANCELLED', 'DENIED', 'SKIPPED']);

/** What a headless run skipped for want of an approval, in one sentence. */
function deniedNotice(denied) {
    if (!Array.isArray(denied) || denied.length === 0) return '';
    const names = denied.slice(0, 4).map((entry) => {
        if (typeof entry === 'string') return entry;
        const tool = entry?.tool || entry?.name || entry?.action || 'an action';
        const target = entry?.target || entry?.command || entry?.path || entry?.parameters?.CommandLine || '';
        return target ? `${tool} (${String(target).slice(0, 60)})` : tool;
    });
    const more = denied.length > names.length ? ` and ${denied.length - names.length} more` : '';
    return `Antigravity skipped ${denied.length} action${denied.length === 1 ? '' : 's'} that need approval: ${names.join(', ')}${more}. `
        + 'Headless runs cannot ask, so set approvals to "Never ask" for this agent to let it act, or allow them in Antigravity\'s own settings.';
}

/**
 * The prompt with staged pictures named in it.
 *
 * A headless run takes text, not image blocks, so pictures ride as files the
 * run is pointed at: written out for the turn by `stageImages` (see codex),
 * named here, removed when the turn ends. The agent opens them with its own
 * file tools, the same way it opens anything else the prompt points at.
 */
function promptWithImages(text, paths = []) {
    const body = String(text || '').trim();
    if (!paths.length) return body;
    const lines = paths.map(file => `- ${file}`);
    return [
        body || 'See the attached images.',
        '',
        'Attached images (open each file to view it):',
        ...lines,
    ].join('\n');
}

/** One turn's stdout, as the transcript's events. */
function createTranslator(onEvent, { model = '', idPrefix = 'step' } = {}) {
    const steps = new Map();
    let conversationId = '';
    let result = null;
    let toolsSeen = null;
    let activeModel = String(model || '');
    let explicitLimit = 0;
    let lastContext = '';
    const roundTotals = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, seen: false };

    const flush = (step) => {
        if (step?.text?.trim() && !step.flushed) {
            step.flushed = true;
            onEvent({ type: 'assistant-text', text: step.text });
        }
    };

    const reportContext = (usage) => {
        const { used, cached } = contextTokensOf(usage);
        if (used <= 0) return;
        const reportedLimit = Number(usage?.context_window ?? usage?.contextWindow) || explicitLimit;
        const limit = reportedLimit > 0 ? reportedLimit : contextWindowFor(activeModel);
        const key = `${used}/${limit}/${cached}`;
        if (key === lastContext) return;
        lastContext = key;
        onEvent({
            type: 'context',
            used,
            limit,
            percent: limit > 0 ? Math.round((used / limit) * 100) : null,
            model: activeModel,
            ...(cached > 0 ? { cached } : {}),
        });
    };

    const closeOpenTools = (reason = '') => {
        for (const step of steps.values()) {
            if (step.type === 'tool' && step.announced && !step.finished) {
                step.finished = true;
                onEvent({
                    type: 'tool-result',
                    id: step.id,
                    isError: Boolean(reason),
                    text: reason,
                });
            }
        }
    };

    return {
        get conversationId() { return conversationId; },
        get result() { return result; },
        get tools() { return toolsSeen; },
        get turnUsage() {
            return roundTotals.seen
                ? {
                    input_tokens: roundTotals.input_tokens,
                    output_tokens: roundTotals.output_tokens,
                    cache_read_input_tokens: roundTotals.cache_read_input_tokens,
                }
                : null;
        },
        finish(reason = '') {
            for (const step of steps.values()) flush(step);
            closeOpenTools(reason);
        },
        line(message) {
            if (message?.conversation_id && !conversationId) conversationId = message.conversation_id;
            switch (message?.event) {
                case 'init':
                    conversationId = message.init?.conversation_id || message.conversation_id || conversationId;
                    toolsSeen = Array.isArray(message.init?.tools) ? message.init.tools : null;
                    if (message.init?.model) activeModel = String(message.init.model);
                    if (Number(message.init?.context_window ?? message.init?.contextWindow) > 0) {
                        explicitLimit = Number(message.init.context_window ?? message.init.contextWindow);
                    }
                    return;
                case 'step_update': {
                    const update = message.step_update || {};
                    if (update.conversation_id && !conversationId) conversationId = update.conversation_id;
                    const index = update.step_index ?? steps.size;
                    const step = steps.get(index) || {
                        id: `${idPrefix}-${index}`,
                        text: '',
                        announced: false,
                        finished: false,
                        usageRecorded: false,
                        type: update.step_type,
                    };
                    steps.set(index, step);
                    const type = update.step_type || step.type;
                    step.type = type;
                    // A new step closes the text of the ones before it, even
                    // those that never said DONE, so the transcript keeps the
                    // order things happened in.
                    for (const [other, earlier] of steps) {
                        if (other !== index) flush(earlier);
                    }

                    if (update.usage && !step.usageRecorded && update.state === 'DONE') {
                        step.usageRecorded = true;
                        const round = usageOf(update.usage);
                        if (round) {
                            roundTotals.seen = true;
                            roundTotals.input_tokens += round.input_tokens;
                            roundTotals.output_tokens += round.output_tokens;
                            roundTotals.cache_read_input_tokens += round.cache_read_input_tokens;
                        }
                        reportContext(update.usage);
                    }

                    if (type === 'agent_response') {
                        if (update.text_delta) {
                            step.text += update.text_delta;
                            onEvent({ type: 'text-delta', text: update.text_delta });
                        }
                        if (update.state === 'DONE') flush(step);
                        return;
                    }
                    if (/think|reason/.test(String(type))) {
                        if (update.text_delta) {
                            if (!step.thinking) {
                                step.thinking = true;
                                onEvent({ type: 'thinking-start' });
                            }
                            onEvent({ type: 'thinking-delta', text: update.text_delta });
                        }
                        return;
                    }
                    if (type === 'tool') {
                        const info = update.tool_info || {};
                        const rawName = info.name || update.tool_name || 'tool';
                        const state = String(update.state || '').toUpperCase();
                        const terminal = TERMINAL_TOOL_STATES.has(state);
                        const hasParams = info.parameters && typeof info.parameters === 'object' && Object.keys(info.parameters).length > 0;
                        // Wait for parameters if a preliminary placeholder arrives before the call is active.
                        if (!step.announced && (hasParams || terminal || !['PENDING', 'GENERATING'].includes(state))) {
                            step.announced = true;
                            const unwrapped = unwrapTool(rawName, info.parameters);
                            onEvent({
                                type: 'tool-call',
                                id: step.id,
                                name: unwrapped.name,
                                rawName: unwrapped.rawName,
                                local: unwrapped.local,
                                input: unwrapped.input,
                            });
                        }
                        if (terminal && step.announced && !step.finished) {
                            step.finished = true;
                            const failedState = state !== 'DONE';
                            const errorText = info.error?.message ?? (typeof info.error === 'string' ? info.error : '');
                            onEvent({
                                type: 'tool-result',
                                id: step.id,
                                isError: Boolean(info.error) || failedState,
                                text: String(info.output ?? errorText ?? (failedState ? state.toLowerCase() : '')),
                            });
                        }
                    }
                    return;
                }
                case 'result':
                    for (const step of steps.values()) flush(step);
                    closeOpenTools();
                    result = message.result || message;
                    if (result.conversation_id) conversationId = result.conversation_id;
                    if (!roundTotals.seen && result?.usage && (Number(result.num_turns) || 0) <= 1) {
                        reportContext(result.usage);
                    }
                    return;
                default:
            }
        },
    };
}

async function start({
    settings,
    getSettings = () => settings,
    systemPrompt,
    toolContext,
    requestApproval,
    onEvent,
    resumeSessionId = '',
}) {
    if (!(await resolveCommand([]))) {
        throw new Error('Antigravity is not installed on this machine. Install the Antigravity app or CLI, then try again.');
    }
    // Bare provider CLI: none of the app tools attached (writeMcpConfig
    // already skips ours without a host). The agent's own servers stay.
    const host = settings?.bareProvider ? null : await mcpHost.acquire({ toolContext, requestApproval, onEvent });
    let conversationId = resumeSessionId;
    let preamble = systemPrompt || '';
    let running = null;
    let child = null;
    let cancelled = false;
    let warnedTools = false;
    let turnCount = 0;
    let queue = Promise.resolve();

    async function turn(text, images = []) {
        turnCount += 1;
        const current = getSettings();
        // Config stays in the app directory even when a grant appears
        // mid-conversation. The grant rides as `--add-dir` below.
        const directory = workspace(current);
        writeMcpConfig(directory, current, host);

        // Pictures ride as files the run is pointed at: staged for the turn,
        // named in the prompt, removed afterwards (see Grok). A headless run
        // takes text, not image blocks, and the agent opens them with its own
        // file tools, the same way it opens anything else the prompt points at.
        const staged = await stageImages(images || []);
        const prompt = promptWithImages(text, staged.paths);
        const body = preamble ? `${preamble}\n\n---\n\n${prompt}` : prompt;
        preamble = '';
        try {

        const command = await resolveCommand(runArguments({
            model: current.model,
            effort: current.effort,
            conversationId,
            skipPermissions: sandboxLib.unattended(current),
            directories: addedDirectories(current),
        }));
        if (!command) {
            throw new Error('Antigravity is not installed on this machine. Install the Antigravity app or CLI, then try again.');
        }
        const translator = createTranslator(onEvent, {
            model: baseModelOf(current.model),
            idPrefix: turnCount > 1 ? `step-t${turnCount}` : 'step',
        });
        let stderr = '';
        let authPrompted = false;
        let lastActivity = Date.now();
        cancelled = false;

        const exit = await new Promise((resolve) => {
            try {
                child = spawn(command.command, command.args, {
                    cwd: directory,
                    env: { ...process.env, ...(current.accountEnv || {}) },
                    stdio: ['pipe', 'pipe', 'pipe'],
                    windowsHide: true,
                });
            } catch (error) {
                resolve({ code: -1, error });
                return;
            }
            let buffer = '';
            child.stdout.setEncoding('utf8');
            child.stdout.on('data', (chunk) => {
                lastActivity = Date.now();
                buffer += chunk;
                let index = buffer.indexOf('\n');
                while (index >= 0) {
                    const line = buffer.slice(0, index).trim();
                    buffer = buffer.slice(index + 1);
                    index = buffer.indexOf('\n');
                    if (!line || line[0] !== '{') continue;
                    try { translator.line(JSON.parse(line)); } catch { /* a stray line */ }
                }
            });
            child.stderr.setEncoding('utf8');
            child.stderr.on('data', (chunk) => {
                stderr = (stderr + chunk).slice(-4000);
                // Print mode waits up to 60s for an interactive OAuth code when
                // the account has no token yet. Stop immediately so the chat
                // reports signInNeeded instead of hanging.
                if (!authPrompted && AUTH_PROMPT_PATTERN.test(stderr)) {
                    authPrompted = true;
                    acp.stopProcess(child);
                }
            });
            child.on('error', error => resolve({ code: -1, error }));
            child.on('close', code => resolve({ code }));

            child.stdin.write(`${JSON.stringify({ event: 'user', message: { content: body || 'Continue.' } })}\n`);
            child.stdin.end();

            const watchdog = setInterval(() => {
                if (host && mcpHost.pending(host.token) > 0) return;
                if (Date.now() - lastActivity > IDLE_TIMEOUT) acp.stopProcess(child);
            }, 30 * 1000);
            watchdog.unref?.();
            child.on('close', () => clearInterval(watchdog));
        });
        child = null;

        // Close any still-open tool steps so a cancelled or failed run never
        // leaves a tool row pulsing as running in the transcript.
        translator.finish(cancelled ? 'cancelled' : '');

        if (translator.conversationId && translator.conversationId !== conversationId) {
            conversationId = translator.conversationId;
            onEvent({ type: 'session', sessionId: conversationId, model: current.model || '' });
        }

        // The workspace config can be passed over (a known CLI bug); say so
        // once, rather than leaving the model to explain missing tools.
        // Current `agy` releases lazy-load MCP servers behind `call_mcp_tool`,
        // so that tool's presence means MCP servers are reachable too.
        const tools = translator.tools;
        const hasMcpTools = Array.isArray(tools) && tools.some((name) => {
            const label = String(name);
            return label === 'call_mcp_tool' || acp._test.ourTool({ title: label }) || label.includes(SERVER_NAME);
        });
        if (host && !warnedTools && Array.isArray(tools) && tools.length && !hasMcpTools) {
            warnedTools = true;
            onEvent({ type: 'notice', tone: 'warn', text: 'Antigravity did not load the app\'s tools from its workspace config, so it cannot reach your servers this turn.' });
        }

        const result = translator.result;
        const turnUsage = translator.turnUsage || usageOf(result?.usage);
        const notice = deniedNotice(result?.denied_actions);
        if (notice) onEvent({ type: 'notice', tone: 'warn', text: notice });

        if (cancelled) {
            onEvent({ type: 'result', subtype: 'cancelled', isError: false, costUsd: 0, usage: turnUsage });
            return;
        }
        const failed = authPrompted || exit.error || !result || (result.status && !['SUCCESS', 'WAITING'].includes(result.status));
        if (failed) {
            const rawError = exit.error?.message || result?.error?.message || result?.error || '';
            const needsAuth = authPrompted || isAuthFailure(rawError, stderr);
            onEvent({
                type: 'error',
                ...(needsAuth ? { code: 'signInNeeded', provider: 'antigravity' } : {}),
                message: describeFailure(rawError, stderr),
            });
        }
        onEvent({
            type: 'result',
            subtype: failed ? 'error' : 'success',
            isError: Boolean(failed),
            costUsd: 0,
            usage: turnUsage,
            turns: 1,
            sessionId: conversationId,
        });
        } finally {
            await staged.cleanup();
        }
    }

    if (conversationId) onEvent({ type: 'session', sessionId: conversationId, model: settings.model || '' });

    return {
        send(text, images = []) {
            queue = queue.then(() => (running = turn(text, images))).catch((error) => {
                onEvent({ type: 'error', message: describeFailure(error?.message) });
                onEvent({ type: 'result', subtype: 'error', isError: true, costUsd: 0 });
            });
        },
        // Both are flags on the next run, read from the settings when it starts.
        async setModel() {},
        async setEffort() {},
        async interrupt() {
            cancelled = true;
            acp.stopProcess(child);
        },
        async close() {
            cancelled = true;
            acp.stopProcess(child);
            await running?.catch(() => {});
            if (host) await mcpHost.release(host.token);
        },
    };
}

/** Run one print-mode command and parse its JSON answer, or null. */
function runJson(args, settings = {}, timeout = 30000) {
    const command = commandFor(args);
    if (!command) return Promise.resolve(null);
    return new Promise((resolve) => {
        let stdout = '';
        let stderr = '';
        let settled = false;
        let child;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(value);
        };
        try {
            child = spawn(command.command, command.args, {
                cwd: workspace(),
                env: { ...process.env, ...(settings.accountEnv || {}) },
                stdio: ['ignore', 'pipe', 'pipe'],
                windowsHide: true,
            });
        } catch {
            resolve(null);
            return;
        }
        const timer = setTimeout(() => { acp.stopProcess(child); finish(null); }, timeout);
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk) => { stdout += chunk; });
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk) => {
            stderr = (stderr + chunk).slice(-4000);
            // Unsigned-in print runs wait up to 60s for an OAuth code on stderr.
            // Stop immediately so readLimits reports signedIn: false right away.
            if (AUTH_PROMPT_PATTERN.test(stderr)) {
                acp.stopProcess(child);
                finish({ status: 'ERROR', error: 'Authentication required' });
            }
        });
        child.on('error', () => finish(null));
        child.on('close', () => {
            const text = stdout.trim();
            try {
                finish(JSON.parse(text));
            } catch {
                // Some commands print one JSON line after others.
                const last = text.split(/\r?\n/).reverse().find(line => line.trim().startsWith('{') || line.trim().startsWith('['));
                try { finish(last ? JSON.parse(last) : null); } catch { finish(null); }
            }
        });
    });
}

/** `agy models`, as the composer's rows.
 *
 * The subcommand takes no `--output-format` flag and prints one
 * `slug<TAB>label` line per model (`Fetching…` goes to stderr). Older
 * shapes (a JSON array, `{ models: […] }`) are still accepted so the
 * scripted `agy` in the tests keeps working.
 */
function describeModels(answer) {
    if (typeof answer === 'string') {
        const text = answer.trim();
        // Tolerate a JSON payload (the scripted `agy` in tests) as well as
        // the real TSV.
        if (text.startsWith('[') || text.startsWith('{')) {
            try { answer = JSON.parse(text); } catch { answer = text; }
        }
        if (typeof answer === 'string') {
            answer = answer.split(/\r?\n/)
                .map(line => line.trim())
                .filter(line => line && !/^fetching/i.test(line))
                .map((line) => {
                    const [slug, ...rest] = line.split('\t');
                    const label = rest.join('\t').trim() || slug.trim();
                    return { slug: slug.trim(), display_name: label };
                })
                .filter(entry => entry.slug);
        }
    }
    const list = Array.isArray(answer) ? answer
        : Array.isArray(answer?.models) ? answer.models
            : Array.isArray(answer?.structured_output?.models) ? answer.structured_output.models : [];
    // One row per base model. `agy models` lists each tier as its own slug
    // (`gemini-3.8-flash-low/medium/high`), and a row per slug would show
    // three near-identical models while the slider offered stops the tier
    // rejects. The row carries the tiers seen as its scale, so the slider
    // draws exactly those; a base seen with no tier carries none, and the
    // turn runs it with its default rather than guessing.
    const groups = new Map();
    for (const entry of list) {
        const slug = typeof entry === 'string' ? entry : entry?.slug || entry?.id || entry?.model || entry?.name;
        if (!slug) continue;
        const rawLabel = typeof entry === 'string' ? slug : entry.display_name || entry.displayName || entry.name || slug;
        const found = EFFORT_SUFFIX.exec(String(slug));
        const tier = found ? found[1].toLowerCase() === 'ultra' ? 'max' : found[1].toLowerCase() : '';
        const base = baseModelOf(slug);
        // Only the tier in parentheses comes off the label (`Gemini 3.8 Flash
        // (High)` gives `Gemini 3.8 Flash`); anything else parenthesised stays.
        const label = String(rawLabel).replace(/\s*\((low|medium|high|xhigh|max|ultra)\)\s*$/i, '');
        let group = groups.get(base);
        if (!group) {
            group = {
                value: base,
                resolved: base,
                label,
                short: label.replace(/\s*\([^)]*\)\s*$/, ''),
                description: '',
                preferred: false,
                levels: new Set(),
            };
            groups.set(base, group);
        }
        if (tier && EFFORT_ORDER.includes(tier)) group.levels.add(tier);
        if (!group.description && entry?.description) group.description = String(entry.description).slice(0, 200);
        if (entry?.default || entry?.is_default || entry?.current) group.preferred = true;
    }
    return [...groups.values()].map(group => ({
        value: group.value,
        resolved: group.resolved,
        label: group.label,
        short: group.short || group.label,
        description: group.description,
        preferred: group.preferred,
        effort: EFFORT_ORDER.filter(level => group.levels.has(level)),
    })).slice(0, 60);
}

/** Run one plain-text subcommand (`agy models`) and return its stdout, or null. */
function runText(args, settings = {}, timeout = 30000) {
    const command = commandFor(args);
    if (!command) return Promise.resolve(null);
    return new Promise((resolve) => {
        let stdout = '';
        let stderr = '';
        let settled = false;
        let child;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(value);
        };
        try {
            child = spawn(command.command, command.args, {
                cwd: workspace(),
                env: { ...process.env, ...(settings.accountEnv || {}) },
                stdio: ['ignore', 'pipe', 'pipe'],
                windowsHide: true,
            });
        } catch {
            resolve(null);
            return;
        }
        const timer = setTimeout(() => { acp.stopProcess(child); finish(null); }, timeout);
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk) => { stdout += chunk; });
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk) => {
            stderr = (stderr + chunk).slice(-4000);
            if (AUTH_PROMPT_PATTERN.test(stderr)) {
                acp.stopProcess(child);
                finish(null);
            }
        });
        child.on('error', () => finish(null));
        child.on('close', (code) => {
            if (code !== 0 || !stdout.trim()) finish(null);
            else finish(stdout);
        });
    });
}

async function listModels({ settings = {} } = {}) {
    if (!(await resolveCommand(['models']))) return null;
    const rows = describeModels(await runText(['models'], settings));
    return rows.length ? rows : null;
}

/**
 * The plan's windows from `/usage`, which starts no turn.
 *
 * Current `agy` returns `command.data.groups`, with one group for Gemini models
 * (`gemini-5h`, `gemini-weekly`) and a second group for third-party models
 * (`3p-5h`, `3p-weekly`, "Claude and GPT models"). Both groups give their
 * buckets the same generic names ("Five Hour Limit Remaining", "Weekly Limit
 * Remaining"), so the enclosing group name and bucket id are carried through
 * to keep them apart; otherwise the second group's 0% buckets overwrite the
 * primary Gemini windows.
 */
function windowsFrom(answer, now = Date.now()) {
    const windows = [];
    const byId = new Map();
    const seen = new Set();
    const parseReset = (raw) => {
        const parsed = Date.parse(raw || '');
        // `agy` sends Unix epoch (1970-01-01T00:00:00Z) for untouched buckets.
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    };
    const visit = (node, key = '', groupName = '') => {
        if (!node || typeof node !== 'object' || seen.has(node)) return;
        seen.add(node);
        const num = (value) => (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null);
        const remaining = num(node.remaining_fraction ?? node.remainingFraction);
        const usedPercent = num(node.used_percent ?? node.usedPercent ?? node.percent_used);
        if (remaining !== null || usedPercent !== null) {
            const used = usedPercent !== null ? usedPercent : (1 - remaining) * 100;
            const resetSeconds = num(node.reset_in_seconds);
            const resetsAt = resetSeconds !== null
                ? now + resetSeconds * 1000
                : parseReset(node.reset_time || node.resets_at);
            const bucketId = String(node.id || '');
            const spanHint = `${node.window || ''} ${bucketId} ${node.name || ''} ${key || ''}`.toLowerCase();
            const groupHint = `${groupName || ''} ${bucketId} ${node.name || ''} ${key || ''}`.toLowerCase();
            const base = /week/.test(spanHint)
                ? 'seven_day'
                : /5.?h|five|hour/.test(spanHint)
                    ? 'five_hour'
                    : `window_${spanHint.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || windows.length}`;
            const secondary = /non.?gemini|claude|gpt|(^|[^a-z0-9])3p([^a-z0-9]|$)|other/.test(groupHint);
            const label = secondary
                ? (/claude/.test(groupHint) && /gpt/.test(groupHint) ? 'Claude & GPT' : 'Other models')
                : '';
            const id = secondary ? `other:${base}` : base;
            if (Number.isFinite(used)) {
                const entry = {
                    id,
                    label,
                    minutes: base === 'seven_day' ? 10080 : base === 'five_hour' ? 300 : null,
                    used: Math.max(0, Math.min(100, Math.round(used))),
                    resetsAt,
                    status: used >= 100 ? 'rejected' : '',
                };
                if (!byId.has(id)) {
                    byId.set(id, entry);
                    windows.push(entry);
                }
            }
            return;
        }
        const nextGroup = Array.isArray(node.buckets) && typeof node.name === 'string' && node.name
            ? node.name
            : groupName;
        if (Array.isArray(node)) {
            for (const item of node) visit(item, key, nextGroup);
            return;
        }
        for (const [child, value] of Object.entries(node)) visit(value, child, nextGroup);
    };
    visit(answer);
    return windows;
}

async function readLimits({ settings = {} } = {}) {
    if (!(await resolveCommand([]))) return { identity: null, windows: [], error: 'Antigravity is not installed on this machine.' };
    const answer = await runJson(['-p', '/usage', '--output-format', 'json'], settings, 45000);
    if (!answer) return { identity: null, windows: [], error: 'Antigravity did not answer /usage. Check that it is signed in.' };
    if (answer.status === 'ERROR' || answer.error) {
        return { identity: { signedIn: false, email: '', plan: '', organization: '', method: '' }, windows: [] };
    }
    const payload = answer.structured_output || (() => {
        try { return JSON.parse(answer.response); } catch { return answer; }
    })();
    const find = (node, names) => {
        if (!node || typeof node !== 'object') return '';
        for (const name of names) if (typeof node[name] === 'string' && node[name]) return node[name];
        for (const value of Object.values(node)) {
            const found = find(value, names);
            if (found) return found;
        }
        return '';
    };
    return {
        identity: {
            signedIn: true,
            email: find(payload, ['email', 'account_email']),
            plan: find(payload, ['plan_tier', 'plan', 'tier']),
            organization: '',
            method: 'google',
        },
        windows: windowsFrom(payload),
    };
}

/**
 * Sign an Antigravity account in with `agy acp --login`.
 *
 * For an added account, `accountEnv` points `agy` at its isolated home with
 * SSH_CONNECTION set, so `agy acp --login` uses file-based token storage,
 * prints the Google OAuth URL, and waits for the authorization code (or full
 * redirect URL) on stdin. On the default account, `agy` opens the browser on
 * its own and finishes via its local callback unless it asks for a code.
 */
function login({ settings = {}, onProgress = () => {} } = {}) {
    let child = null;
    let cancelled = false;
    let finished = false;
    let sawUrl = false;
    let asked = false;
    let tail = '';
    const openUrl = Boolean(settings?.accountEnv?.SSH_CONNECTION);

    const done = (async () => {
        const command = await resolveCommand(['acp', '--login']);
        if (cancelled) {
            finished = true;
            return { ok: false, message: 'Cancelled.' };
        }
        if (!command) {
            finished = true;
            return { ok: false, message: 'Antigravity is not installed on this machine. Install the Antigravity app or CLI, then try again.' };
        }
        return new Promise((resolve) => {
            let settled = false;
            let timer = null;
            const finish = (verdict) => {
                if (settled) return;
                settled = true;
                finished = true;
                clearTimeout(timer);
                resolve(verdict);
            };
            try {
                child = spawn(command.command, command.args, {
                    cwd: workspace(),
                    env: { ...process.env, ...(settings.accountEnv || {}) },
                    stdio: ['pipe', 'pipe', 'pipe'],
                    windowsHide: true,
                });
            } catch (error) {
                finish({ ok: false, message: describeFailure(error?.message) });
                return;
            }
            timer = setTimeout(() => {
                acp.stopProcess(child);
                finish({ ok: false, message: 'The sign-in took too long. Try again.' });
            }, 10 * 60 * 1000);
            timer.unref?.();

            const read = (chunk) => {
                const text = chunk.toString('utf8');
                tail = (tail + text).slice(-4000);
                for (const line of text.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
                    onProgress({ line: line.slice(0, 500) });
                    const url = /https:\/\/\S+/.exec(line)?.[0];
                    if (url && !sawUrl) {
                        sawUrl = true;
                        onProgress({ url, openUrl });
                    }
                }
                if (!asked && AUTH_PASTE_PATTERN.test(tail)) {
                    asked = true;
                    onProgress({ asking: true });
                }
            };
            child.stdout.on('data', read);
            child.stderr.on('data', read);
            child.on('error', (error) => finish({ ok: false, message: describeFailure(error?.message) }));
            child.on('close', (code) => {
                if (cancelled) finish({ ok: false, message: 'Cancelled.' });
                else if (code === 0) finish({ ok: true, message: '' });
                else {
                    const last = tail.trim().split(/\r?\n/).map(entry => entry.trim()).filter(Boolean).pop() || '';
                    finish({ ok: false, message: last || `The sign-in stopped (exit ${code}).` });
                }
            });
        });
    })();

    return {
        done,
        submit(code) {
            const clean = String(code || '').trim();
            if (!clean || finished || !child || !child.stdin || child.stdin.destroyed) return false;
            try {
                child.stdin.write(`${clean}\n`);
                return true;
            } catch {
                return false;
            }
        },
        cancel() {
            cancelled = true;
            acp.stopProcess(child);
        },
    };
}

/** Sign a managed Antigravity account out, best effort before deleting its folder. */
async function logout({ settings = {} } = {}) {
    if (!(await resolveCommand([]))) return { ok: false };
    const answer = await runJson(['-p', '/logout', '--output-format', 'json'], settings, 10000);
    return { ok: Boolean(answer && answer.status !== 'ERROR' && !answer.error) };
}

/**
 * Where a title is asked from: an empty folder of its own, so the workspace's
 * `.agents/mcp_config.json` (our tools, the agent's servers) is not started
 * for a question that needs none of them.
 */
function titleDirectory() {
    const directory = path.join(os.tmpdir(), 'acestes-agy-title');
    try { fs.mkdirSync(directory, { recursive: true }); } catch { /* the spawn says so */ }
    return directory;
}

/** The arguments of a one-shot naming run. */
function titleArguments({ model, effort } = {}) {
    const base = baseModelOf(model);
    return [
        '--input-format', 'stream-json',
        '--output-format', 'stream-json',
        '--disable-slash-commands',
        '--print-timeout', '90s',
        ...(base ? ['--model', base] : []),
        ...(effort ? ['--effort', effort] : []),
    ];
}

/**
 * One print run with the question on stdin, the way a turn takes its prompt
 * (so a long, multi-line prompt never rides on a command line), resolving
 * `{ result, stderr }` or null when it could not run.
 */
function askOnce(args, text, settings, signal) {
    const command = commandFor(args);
    if (!command) return Promise.resolve(null);
    return new Promise((resolve) => {
        let child;
        let stderr = '';
        let result = null;
        let settled = false;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            signal?.removeEventListener('abort', stop);
            resolve(value);
        };
        const stop = () => { acp.stopProcess(child); finish(null); };
        try {
            child = spawn(command.command, command.args, {
                cwd: titleDirectory(),
                env: { ...process.env, ...(settings.accountEnv || {}) },
                stdio: ['pipe', 'pipe', 'pipe'],
                windowsHide: true,
            });
        } catch {
            resolve(null);
            return;
        }
        if (signal?.aborted) { stop(); return; }
        signal?.addEventListener('abort', stop, { once: true });

        let buffer = '';
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk) => {
            buffer += chunk;
            let index = buffer.indexOf('\n');
            while (index >= 0) {
                const line = buffer.slice(0, index).trim();
                buffer = buffer.slice(index + 1);
                index = buffer.indexOf('\n');
                if (!line || line[0] !== '{') continue;
                try {
                    const message = JSON.parse(line);
                    if (message?.event === 'result' && message.result) result = message.result;
                } catch { /* a stray line */ }
            }
        });
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk) => {
            stderr = (stderr + chunk).slice(-4000);
            // Not signed in: the run would wait a minute for a pasted code.
            if (AUTH_PROMPT_PATTERN.test(stderr)) stop();
        });
        child.on('error', () => finish(null));
        child.on('close', () => finish({ result, stderr }));
        child.stdin.on('error', () => {});
        child.stdin.end(`${JSON.stringify({ event: 'user', message: { content: text } })}\n`);
    });
}

/**
 * A name for a conversation, from a one-shot `agy` run with nothing to do.
 *
 * Same account and model as the chat, low effort, slash commands off, nothing
 * pre-approved, in an empty folder. A model with no tiers (the Orchestrators)
 * refuses `--effort` before any turn starts, and is asked again without it.
 * agy has no `--ephemeral`, so the question lands in the user's Antigravity
 * history like any print run; it is deleted again with `agy conversations
 * clean` once answered. See titles.js.
 */
async function title({ settings = {}, instruction, prompt, signal } = {}) {
    const text = `${instruction}\n\n${prompt}`;
    let answer = await askOnce(titleArguments({ model: settings.model, effort: 'low' }), text, settings, signal);
    const refused = `${answer?.stderr || ''}\n${answer?.result?.error?.message || answer?.result?.error || ''}`;
    if (answer && !signal?.aborted && answer.result?.status !== 'SUCCESS' && /--effort is not supported/i.test(refused)) {
        answer = await askOnce(titleArguments({ model: settings.model }), text, settings, signal);
    }
    const result = answer?.result;
    const id = String(result?.conversation_id || '');
    if (/^[\w-]+$/.test(id)) {
        runText(['conversations', 'clean', '--yes', id], settings, 30000).catch(() => {});
    }
    return result?.status === 'SUCCESS' ? String(result.response || '') : '';
}

function detect(options) {
    const probing = Boolean(options && (options.home || options.platform || options.env || options.accessSync || options.statSync));
    if ((!probing && override) || findAgy(options)) return { ok: true, reason: '' };
    if (!findAntigravityDesktop(options)) return { ok: false, reason: 'notFound' };
    // Synchronous probes with no options (e.g. fleet's runsHere check) return
    // immediately without starting a network download.
    if (!options || options.install === false) return { ok: true, reason: '' };
    // Interactive tick in Settings: the desktop app is installed, so provision
    // Google's companion `agy` CLI (which shares the desktop app's OS keyring
    // sign-in) so models, limits, and chat turns work right away.
    return ensureAgy(options)
        .then(binary => (binary ? { ok: true, reason: '' } : { ok: false, reason: 'error' }))
        .catch((error) => {
            console.error('Could not set up Antigravity CLI for the installed desktop app:', error.message);
            return { ok: false, reason: 'error' };
        });
}

module.exports = {
    start,
    listModels,
    readLimits,
    login,
    logout,
    detect,
    title,
    findAgy,
    findAntigravityDesktop,
    desktopCandidates,
    ensureAgy,
    promptWithImages,
    SERVER_NAME,
    // Pictures go in as files on the turn's prompt: see `promptWithImages`.
    supportsImages: true,
    _test: {
        createTranslator,
        contextWindowFor,
        contextTokensOf,
        unwrapTool,
        usageOf,
        runArguments,
        titleArguments,
        baseModelOf,
        deniedNotice,
        windowsFrom,
        describeModels,
        writeMcpConfig,
        promptWithImages,
        addedDirectories,
        shimDesktopCandidates,
        platformSlug,
        installTargets,
        installAgy,
        isTrustedDownloadUrl,
        useCommand: (command) => { override = command; },
    },
};
