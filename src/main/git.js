/**
 * Git for the project panel's Changes tab: which repositories a project has,
 * what is changed in one, the diff of a file, a commit and a push.
 *
 * A project's repositories are the ones its folders are in (the folders
 * granted in its sandbox settings), found with `rev-parse --show-toplevel`,
 * so a folder deep inside a repository counts as that repository. Every
 * call names the project and the repository, and the repository must be one
 * of that project's: the renderer never gets to run git somewhere else.
 *
 * `git` is run directly (no shell), with prompts off so a push that would
 * ask for a password fails with git's message rather than hanging, and with
 * a timeout for the same reason.
 */
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const TIMEOUT_MS = 20000;
const PUSH_TIMEOUT_MS = 120000;
const MAX_BUFFER = 8 * 1024 * 1024;
/** Past this a diff is not drawn: the panel says it is too large. */
const MAX_DIFF_CHARS = 400000;
const MAX_FILES = 2000;

function run(cwd, args, { timeout = TIMEOUT_MS, okCodes = [0] } = {}) {
    return new Promise((resolve, reject) => {
        execFile('git', args, {
            cwd,
            timeout,
            maxBuffer: MAX_BUFFER,
            windowsHide: true,
            env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' },
        }, (error, stdout, stderr) => {
            const code = error ? (typeof error.code === 'number' ? error.code : -1) : 0;
            if (error && !okCodes.includes(code)) {
                const message = String(stderr || '').trim()
                    || (error.code === 'ENOENT' ? 'Git is not installed, or not on the PATH.' : error.message);
                reject(new Error(message));
                return;
            }
            resolve({ stdout: String(stdout || ''), stderr: String(stderr || ''), code });
        });
    });
}

/** The folders a project may use, from its sandbox settings. */
function foldersOf(agent) {
    const folders = Array.isArray(agent?.sandbox?.folders) ? agent.sandbox.folders : [];
    return folders.map(folder => String(folder?.path || '')).filter(Boolean);
}

/**
 * The repositories a project's folders are in, each once:
 * `[{ path, name }]`. A folder that is not in a repository is skipped.
 */
async function repos(agent) {
    const found = new Map();
    for (const folder of foldersOf(agent)) {
        try {
            if (!fs.statSync(folder).isDirectory()) continue;
            const { stdout } = await run(folder, ['rev-parse', '--show-toplevel']);
            const root = path.resolve(stdout.trim());
            if (root && !found.has(root)) found.set(root, { path: root, name: path.basename(root) });
        } catch {
            // Not a repository, or gone: nothing to show for it.
        }
    }
    return [...found.values()];
}

/** The repository asked for, if it is one of the project's; otherwise an error. */
async function ownRepo(agent, repo) {
    const wanted = path.resolve(String(repo || ''));
    const list = await repos(agent);
    if (!list.some(entry => entry.path === wanted)) {
        throw new Error('That repository is not one of this project\'s folders.');
    }
    return wanted;
}

/**
 * `git status --porcelain=v2 --branch -z`, read into the branch and a file
 * list. Each file says whether it has staged and unstaged changes, as the
 * two status letters git gives (X for the index, Y for the work tree).
 */
function parseStatus(output) {
    const branch = { head: '', upstream: '', ahead: 0, behind: 0 };
    const files = [];
    const parts = output.split('\0');
    for (let index = 0; index < parts.length; index += 1) {
        const line = parts[index];
        if (!line) continue;
        if (line.startsWith('# branch.head ')) branch.head = line.slice(14);
        else if (line.startsWith('# branch.upstream ')) branch.upstream = line.slice(18);
        else if (line.startsWith('# branch.ab ')) {
            const match = /\+(\d+) -(\d+)/.exec(line);
            if (match) {
                branch.ahead = Number(match[1]);
                branch.behind = Number(match[2]);
            }
        } else if (line.startsWith('1 ')) {
            // 1 XY sub mH mI mW hH hI path
            const fields = line.split(' ');
            files.push(entry(fields[1], fields.slice(8).join(' ')));
        } else if (line.startsWith('2 ')) {
            // 2 XY sub mH mI mW hH hI Xscore path \0 origPath
            const fields = line.split(' ');
            const file = entry(fields[1], fields.slice(9).join(' '));
            file.origPath = parts[index + 1] || '';
            index += 1;
            files.push(file);
        } else if (line.startsWith('u ')) {
            // u XY sub m1 m2 m3 mW h1 h2 h3 path
            const fields = line.split(' ');
            const file = entry(fields[1], fields.slice(10).join(' '));
            file.conflicted = true;
            files.push(file);
        } else if (line.startsWith('? ')) {
            files.push({ path: line.slice(2), index: '?', worktree: '?', untracked: true, staged: false, unstaged: true });
        }
    }
    return { branch, files: files.slice(0, MAX_FILES), truncated: files.length > MAX_FILES };
}

function entry(xy, filePath) {
    const index = xy[0] || '.';
    const worktree = xy[1] || '.';
    return {
        path: filePath,
        index,
        worktree,
        staged: index !== '.',
        unstaged: worktree !== '.',
        untracked: false,
    };
}

async function status(agent, repo) {
    const root = await ownRepo(agent, repo);
    const { stdout } = await run(root, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']);
    const parsed = parseStatus(stdout);
    let remote = false;
    try {
        remote = (await run(root, ['remote'])).stdout.trim().length > 0;
    } catch {
        remote = false;
    }
    return { repo: root, ...parsed, hasRemote: remote };
}

/**
 * A unified diff read into the shape DiffView draws:
 * `{ added, removed, hunks: [{ before, after, lines: [{ type, text, before, after }] }] }`.
 */
function parseDiff(text) {
    const result = { added: 0, removed: 0, hunks: [], binary: false };
    if (text.length > MAX_DIFF_CHARS) return { ...result, tooLarge: true };
    let hunk = null;
    let before = 0;
    let after = 0;
    for (const line of text.split('\n')) {
        const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
        if (header) {
            before = Number(header[1]);
            after = Number(header[2]);
            hunk = { before, after, lines: [] };
            result.hunks.push(hunk);
            continue;
        }
        if (/^Binary files .* differ$/.test(line)) result.binary = true;
        if (!hunk) continue;
        if (line.startsWith('+')) {
            hunk.lines.push({ type: 'add', text: line.slice(1), after });
            after += 1;
            result.added += 1;
        } else if (line.startsWith('-')) {
            hunk.lines.push({ type: 'remove', text: line.slice(1), before });
            before += 1;
            result.removed += 1;
        } else if (line.startsWith(' ')) {
            hunk.lines.push({ type: 'same', text: line.slice(1), before, after });
            before += 1;
            after += 1;
        }
        // "\ No newline at end of file" and anything else: not a line of the file.
    }
    return result;
}

/** Whether the repository has a commit yet: a brand-new one has no HEAD. */
async function hasHead(root) {
    try {
        await run(root, ['rev-parse', '--verify', '--quiet', 'HEAD']);
        return true;
    } catch {
        return false;
    }
}

/**
 * One file's change against the last commit, staged and unstaged together,
 * which is what committing it would record. A new file is diffed against
 * nothing.
 */
async function diff(agent, repo, filePath, { untracked = false } = {}) {
    const root = await ownRepo(agent, repo);
    const target = String(filePath || '');
    if (!target) throw new Error('No file named.');
    let output;
    if (untracked || !(await hasHead(root))) {
        const empty = process.platform === 'win32' ? 'NUL' : '/dev/null';
        // Exit 1 is "they differ", the expected answer here.
        output = (await run(root, ['diff', '--no-color', '--no-index', '--', empty, target], { okCodes: [0, 1] })).stdout;
    } else {
        output = (await run(root, ['diff', '--no-color', 'HEAD', '--', target])).stdout;
    }
    return { path: target, ...parseDiff(output) };
}

/**
 * Commit the named files with a message, and nothing else: whatever else is
 * staged stays staged. The files are added first (new ones, removals and
 * both sides of a rename included), then committed `--only` those paths.
 */
async function commit(agent, repo, { message = '', paths = [] } = {}) {
    const root = await ownRepo(agent, repo);
    const text = String(message || '').trim();
    if (!text) throw new Error('A commit needs a message.');
    const files = [...new Set((Array.isArray(paths) ? paths : []).map(String).filter(Boolean))];
    if (files.length === 0) throw new Error('No files picked to commit.');
    await run(root, ['add', '-A', '--', ...files]);
    await run(root, ['commit', '--only', '-m', text, '--', ...files]);
    const { stdout } = await run(root, ['log', '-1', '--format=%h %s']);
    return { summary: stdout.trim() };
}

/**
 * Push the current branch. With no upstream yet, it is pushed to `origin`
 * (or the only remote there is) and set as the upstream.
 */
async function push(agent, repo) {
    const root = await ownRepo(agent, repo);
    const { branch } = parseStatus((await run(root, ['status', '--porcelain=v2', '--branch', '-z'])).stdout);
    if (!branch.head || branch.head === '(detached)') throw new Error('Not on a branch: nothing to push to.');
    if (branch.upstream) {
        const result = await run(root, ['push'], { timeout: PUSH_TIMEOUT_MS });
        return { output: (result.stderr || result.stdout).trim() };
    }
    const remotes = (await run(root, ['remote'])).stdout.split('\n').map(name => name.trim()).filter(Boolean);
    if (remotes.length === 0) throw new Error('This repository has no remote to push to.');
    const remote = remotes.includes('origin') ? 'origin' : remotes[0];
    const result = await run(root, ['push', '--set-upstream', remote, branch.head], { timeout: PUSH_TIMEOUT_MS });
    return { output: (result.stderr || result.stdout).trim() };
}

module.exports = { repos, status, diff, commit, push, parseStatus, parseDiff };
