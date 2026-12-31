const zodModule = require('zod');
const store = require('../store');
const ssh = require('../ssh');
const sftp = require('../sftp');
const transcript = require('../transcript');
const exec = require('./exec');
const terminalRun = require('./terminal-run');
const memory = require('./memory');
const procedures = require('./procedures');
const local = require('./local');
const checkpoints = require('./checkpoints');
const inventoryTools = require('./inventory-tools');
const fileTools = require('./file-tools');
const jobTools = require('./job-tools');
const taskTools = require('./task-tools');
const delegationTools = require('./delegation-tools');
const fleetTools = require('./fleet-tools');
const computerTools = require('./computer-tools');
const spaceyardTools = require('./spaceyard-tools');
const microsandboxTools = require('./microsandbox-tools');
const judge0Tools = require('./judge0-tools');
const wasmerTools = require('./wasmer-tools');
const metricTools = require('./metric-tools');
const previewTools = require('./preview-tools');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sandbox = require('./sandbox');
const { DEFAULTS } = require('./settings');

// zod 4 exports both a namespace and a `z` binding depending on how it is
// reached. Taking either keeps this working whichever the installed build is.
const z = zodModule.z || zodModule;

/**
 * What the assistant can actually do.
 *
 * These are written once, in a neutral shape, and adapted by each provider:
 * Claude Code wants them as an in-process MCP server, and whatever comes next
 * will want JSON Schema and a loop of its own. Neither of those concerns
 * belongs in a file about what a tool does, so neither is in here.
 *
 * Two rules shape the whole set.
 *
 * The assistant never sees a credential. It asks for a session or a host by
 * id, and the main process resolves that to a connection the user already
 * opened with their own keys. There is no tool that returns a password, and
 * no tool that takes one. A model that is asked to "log in to the database"
 * has to do it the way a person would, through a shell that is already
 * authenticated.
 *
 * Every tool declares whether it only reads. That single flag is what the
 * approval policy is built on, so a tool added later is refused by default
 * until someone decides which side of that line it is on.
 */

/** How much of a remote file one read may return. */
const MAX_FILE_BYTES = 120000;

/**
 * Whether this agent's memory is switched off (the `memory` setting). The
 * tools stay listed, like the computer's, so no runtime has to be started
 * again with a different set; they refuse instead, and say why.
 */
const memoryOff = (ctx) => ctx?.settings?.memory === false;
const MEMORY_OFF = 'Memory is switched off for this agent, so nothing is saved, searched or deleted. The user can '
    + 'switch it on in Settings, Chat, "Memory". Say so rather than working around it.';

/** Whether the maps of procedures are off: with the memory, or by their own switch. */
const proceduresOff = (ctx) => memoryOff(ctx) || ctx?.settings?.procedures === false;
const PROCEDURES_OFF = 'The maps of procedures are switched off for this agent, so none is read or changed. The user '
    + 'can switch them on in Settings, Chat, "Learn how apps go". Say so rather than working around it.';

/* ------------------------------------------------------------------ *
 * Shared helpers
 * ------------------------------------------------------------------ */

/**
 * Whether the user has pinned this conversation to an explicit set of servers.
 *
 * The other two scopes are not fences. Following the session in front is a
 * default for calls that name none, and "all hosts" is the absence of a limit.
 * Only a set the user ticked is enforced here.
 */
function fenced(ctx) {
    return ctx?.scope === 'targets';
}

/**
 * Whether one session is inside the fence.
 *
 * Two ways in: the session itself was ticked, or the host behind it was. The
 * second is what makes a pinned host mean the machine rather than one terminal
 * on it, and it is also what lets `connect_host` be useful: the session it
 * opens did not exist when the user was ticking boxes, and it has to be usable
 * the moment it does.
 */
/**
 * Whether a session belongs to some other agent.
 *
 * One an agent opened through connect_host is that agent's. One the user
 * opened by hand belongs to the agent whose inventory its host is in, so a
 * terminal left open on another agent's server is not a way round the
 * inventory; only a session with no saved host behind it is everyone's. The
 * others are kept off it unless the envelope says `sessions: 'any'`. This is
 * the fence that makes two agents in one window two agents, rather than one
 * agent with two names: it is enforced here, in front of every tool that
 * takes a session, and not asked for in the prompt.
 */
function ownedElsewhere(ctx, sessionId) {
    if (!ctx?.agentId || ctx.sandbox?.sessions === 'any') return false;
    const owner = transcript.ownerOf(transcript.info(sessionId), store.getHosts());
    return Boolean(owner && owner !== ctx.agentId);
}

function sessionInScope(ctx, sessionId) {
    if (ownedElsewhere(ctx, sessionId)) return false;
    if (!fenced(ctx)) return true;
    if (ctx.sessionIds.includes(sessionId)) return true;
    const info = transcript.info(sessionId);
    return Boolean(info?.hostId && ctx.hostIds.includes(info.hostId));
}

function hostInScope(ctx, hostId) {
    if (!fenced(ctx)) return true;
    if (ctx.hostIds.includes(hostId)) return true;
    // The host behind a pinned session, so a session opened from the Hosts page
    // does not leave its own host unnameable.
    return ctx.sessionIds.some(id => transcript.info(id)?.hostId === hostId);
}

/** What is inside the fence, named the way the tools take it. */
function scopeSummary(ctx) {
    const open = transcript.list().filter(session => sessionInScope(ctx, session.sessionId));
    const parts = open.map(session => `${session.sessionId} (${session.hostName || session.address})`);
    for (const hostId of ctx.hostIds) {
        if (open.some(session => session.hostId === hostId)) continue;
        parts.push(`host ${hostId} (not connected)`);
    }
    return parts.join(', ') || 'nothing that is currently open';
}

/** The refusal, written so the model's next move is a correct one. */
function outOfScope(ctx, what) {
    return `${what} is outside the set the user pinned this conversation to. `
        + `In scope: ${scopeSummary(ctx)}. `
        + 'Do not try to reach anything else; if the task needs it, say so and let the user widen the scope.';
}

/**
 * Which session a call is about.
 *
 * A tool may name one explicitly. When it does not, the session the panel is
 * pinned to is used, which is what makes "restart nginx" mean the obvious
 * thing while looking at a server. With neither, the error lists what is open
 * rather than just saying no: the model's next move should be to pick one, and
 * it needs the ids to do that.
 *
 * A pinned set is enforced here, which is the one place every tool that touches
 * a server passes through. Two servers ticked in the menu is a promise the app
 * keeps, not an instruction the model agrees to and then forgets six calls
 * later.
 */
function resolveSession(input, ctx) {
    const requested = input?.session ? String(input.session) : '';
    const chosen = requested || ctx.boundSessionId || '';

    if (!chosen) {
        const open = transcript.list().filter(session => sessionInScope(ctx, session.sessionId));
        if (open.length === 0) {
            return fenced(ctx)
                ? { error: `Nothing in scope is open. In scope: ${scopeSummary(ctx)}.` }
                : { error: 'No sessions are open. Ask the user to connect to a host, or use connect_host.' };
        }
        return {
            error: 'This call needs a session id. Open sessions: '
                + open.map(s => `${s.sessionId} (${s.hostName || s.address})`).join(', '),
        };
    }

    if (ownedElsewhere(ctx, chosen)) {
        return {
            error: `Session "${chosen}" belongs to another agent and is not yours to use. `
                + 'Use list_sessions for the ones you can, or connect_host to open your own.',
        };
    }

    if (!sessionInScope(ctx, chosen)) {
        return { error: outOfScope(ctx, `Session "${chosen}"`) };
    }

    const info = transcript.info(chosen);
    if (!info) {
        return { error: `There is no open session with the id "${chosen}". Call list_sessions for the current list.` };
    }
    return { sessionId: chosen, info };
}

function ok(payload) {
    return { text: typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2) };
}

/**
 * A result as MCP content: its text, then any pictures it carries (a
 * screenshot). The pictures go to the runtime and on to the model; the
 * transcript is built from the text alone, so they never pile up in the
 * saved history.
 */
function contentOf(result) {
    const content = [{ type: 'text', text: String(result?.text ?? '') }];
    for (const image of Array.isArray(result?.images) ? result.images : []) {
        if (image?.data) content.push({ type: 'image', data: image.data, mimeType: image.mediaType || 'image/png' });
    }
    return content;
}

function fail(message) {
    return { text: message, isError: true };
}

/**
 * How much of a long text one result carries. Below what Claude Code lets an
 * MCP result be before it spills to a file, JSON escaping included.
 */
const PAGE_CHARS = 30000;

/**
 * One page of a long text, from `offset`, ended on a line break when there is
 * one in the back half of the page so a message is not cut mid-word.
 * `nextOffset` is null on the last page.
 */
function pageOf(text, offset = 0, size = PAGE_CHARS) {
    const start = Math.max(0, Math.min(Number(offset) || 0, text.length));
    let end = Math.min(text.length, start + size);
    if (end < text.length) {
        const newline = text.lastIndexOf('\n', end);
        if (newline > start + size / 2) end = newline + 1;
    }
    return { offset: start, text: text.slice(start, end), nextOffset: end < text.length ? end : null };
}

/**
 * An SFTP call, with the two failure shapes reconciled.
 *
 * `withSftp` answers with its own `{ success, message }` when the subsystem
 * could not be opened at all, which is not a tool result and would otherwise
 * reach the model as an empty success: the worst possible reading of "the
 * connection is dead".
 */
async function viaSftp(sessionId, fn) {
    const result = await sftp.withSftp(sessionId, fn);
    if (result && typeof result.text === 'string') return result;
    return fail(result?.message || 'SFTP could not be opened on that session.');
}

/**
 * The hosts in the agent's inventory: its own and no others. A host with no
 * owner is given one by the store (see store.adoptUnowned), never shared.
 */
function agentHosts(ctx) {
    return store.getHosts().filter(host => Boolean(ctx?.agentId) && host.agentId === ctx.agentId);
}

/** A saved host, with everything the assistant has no business seeing gone. */
function publicHost(host) {
    return {
        id: host.id,
        name: host.name,
        protocol: host.protocol || 'ssh',
        address: host.protocol === 'serial'
            ? (host.serial?.path || '')
            : [host.host, host.port].filter(Boolean).join(':'),
        username: host.username || '',
        authMethod: host.authMethod || '',
        tags: host.tags || [],
        folderId: host.folderId || '',
        os: host.os || '',
        distro: host.distro || '',
        viaJumpHost: Boolean(host.jumpHostId),
        viaProxy: Boolean(host.proxyId),
        lastConnectedAt: host.lastConnectedAt || 0,
    };
}

/* ------------------------------------------------------------------ *
 * The catalog
 * ------------------------------------------------------------------ */

const TOOLS = [
    {
        name: 'list_hosts',
        title: 'List saved hosts',
        readOnly: true,
        description:
            'List the hosts saved in this app, with their names, addresses, tags and folders. '
            + 'Use this to find the id of a host before connecting to it, or to answer questions about '
            + 'what infrastructure the user has. Never returns passwords or keys.',
        shape: {
            query: z.string().optional().describe('Filter by name, address, or tag. Omit to list everything.'),
            limit: z.number().int().min(1).max(500).optional().describe('Maximum hosts to return. Defaults to 200.'),
        },
        handler: async (input, ctx) => {
            const hosts = agentHosts(ctx);
            const folders = await store.getFolders();
            const folderName = new Map(folders.map(folder => [folder.id, folder.name]));

            // A pinned conversation sees the hosts it was pinned to and no
            // others. Returning the whole estate would be a list of machines
            // that every other tool then refuses, which reads as a bug rather
            // than as a boundary.
            const reachable = hosts.filter(host => hostInScope(ctx, host.id));

            const needle = String(input.query || '').trim().toLowerCase();
            const matched = reachable.filter((host) => {
                if (!needle) return true;
                const haystack = [
                    host.name, host.host, host.username,
                    ...(host.tags || []),
                    folderName.get(host.folderId) || '',
                ].join(' ').toLowerCase();
                return haystack.includes(needle);
            });

            const limit = input.limit || 200;
            return ok({
                total: matched.length,
                returned: Math.min(matched.length, limit),
                scoped: fenced(ctx) || undefined,
                note: fenced(ctx)
                    ? 'Only the hosts the user pinned this conversation to are listed.'
                    : undefined,
                hosts: matched.slice(0, limit).map(host => ({
                    ...publicHost(host),
                    folder: folderName.get(host.folderId) || '',
                })),
            });
        },
    },

    {
        name: 'list_sessions',
        title: 'List open sessions',
        readOnly: true,
        description:
            'List the terminal sessions currently open in the app. Each has a session id, which every '
            + 'other tool uses to say which server to act on. The session marked "current" is the one '
            + 'the user is looking at.',
        shape: {},
        handler: async (input, ctx) => {
            const open = transcript.list().filter(session => sessionInScope(ctx, session.sessionId));
            return ok({
                count: open.length,
                current: ctx.boundSessionId || null,
                scoped: fenced(ctx) || undefined,
                note: fenced(ctx)
                    ? 'Only the sessions the user pinned this conversation to are listed. '
                        + 'Other terminals may be open; they are not yours to use.'
                    : undefined,
                sessions: open.map(session => ({
                    ...session,
                    current: session.sessionId === ctx.boundSessionId,
                    canRunCommands: Boolean(ssh.sessions.get(session.sessionId)?.client),
                })),
            });
        },
    },

    {
        name: 'read_terminal',
        title: 'Read terminal output',
        readOnly: true,
        description:
            'Read what a session recently printed on screen, as plain text with the colour codes '
            + 'stripped. This is the fastest way to understand what the user is looking at, what they '
            + 'just ran, and what error they are asking about. Read this before asking them to paste '
            + 'anything.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            lines: z.number().int().min(1).max(2000).optional().describe('How many trailing lines to return.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            const result = transcript.read(resolved.sessionId, {
                lines: input.lines || ctx.settings.transcriptLines,
            });
            if (!result.available) return fail('That session has no output recorded yet.');
            if (!result.text.trim()) return ok('The session has produced no output yet.');

            return ok(
                `Terminal output for ${resolved.info.hostName || resolved.info.address}`
                + `${result.truncated ? ' (trimmed to the most recent output)' : ''}:\n\n${result.text}`
            );
        },
    },

    {
        name: 'run_command',
        title: 'Run a command',
        readOnly: false,
        description:
            'Run a shell command on a session\'s server. By default it is typed into the terminal the '
            + 'user is watching, so they see it happen and the output stays in their scrollback, and it '
            + 'returns what appeared on screen. It is not interactive: a command that stops to ask '
            + 'something will sit there until the timeout, so pass flags like -y, and use send_input to '
            + 'answer a prompt that is already waiting. Prefer one command per call so failures are '
            + 'attributable. Set background: true only when the output is for you rather than for them, '
            + 'such as a quick probe you are about to act on; that runs on a separate channel, returns a '
            + 'real exit code, and they see nothing.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            command: z.string().min(1).describe('The command to run, exactly as it would be typed.'),
            background: z.boolean().optional().describe('Run out of sight on a separate channel instead of in the user\'s terminal. Returns an exit code. Defaults to the user\'s own setting.'),
            cwd: z.string().optional().describe('Directory to run in. Background calls each start a fresh shell, so a cd in one does not carry to the next.'),
            timeoutSeconds: z.number().int().min(1).max(600).optional().describe('How long to allow before giving up on it. Defaults to 60.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            // Checked here as well as at the approval gate. The gate is what
            // keeps a pointless card off the screen; this is what makes the
            // rule true, because every provider reaches a server through this
            // function and one that forgot the gate would otherwise walk past
            // the list entirely.
            const blocked = blockedReason('run_command', input, ctx.settings);
            if (blocked) return fail(blockedMessage(blocked));

            const timeout = (input.timeoutSeconds || 60) * 1000;
            const background = input.background === undefined
                ? ctx.settings.commandMode === 'background'
                : input.background;

            if (!background) {
                const result = await terminalRun.run(resolved.sessionId, input.command, {
                    timeout,
                    sessionAction: ctx.sessionAction,
                });
                if (!result.success) return fail(result.message);

                // No exit code on this path: a PTY does not carry one. Saying
                // so is better than leaving the model to infer success from
                // output that happens to look calm.
                const parts = [result.output || '(no output)'];
                if (!result.completed) parts.push(result.note);
                else parts.push('(the shell returned to a prompt; a PTY carries no exit code, '
                    + 'so judge the result from the output)');

                return ok(parts.filter(Boolean).join('\n\n'));
            }

            const result = await exec.run(resolved.sessionId, input.command, {
                timeout,
                cwd: input.cwd || '',
            });

            if (!result.success) {
                return fail(result.message + (result.stdout ? `\n\nOutput before it stopped:\n${result.stdout}` : ''));
            }

            const parts = [`exit code: ${result.exitCode}${result.signal ? ` (signal ${result.signal})` : ''}`];
            if (result.stdout) parts.push(`stdout:\n${result.stdout}`);
            if (result.stderr) parts.push(`stderr:\n${result.stderr}`);
            if (!result.stdout && !result.stderr) parts.push('(no output)');
            if (result.truncated) parts.push('(output was trimmed to its most recent portion)');

            // A non-zero exit is reported as a normal result rather than an
            // error. It is information, and very often the answer: flagging it
            // as a tool failure invites a retry of something that worked.
            return ok(parts.join('\n\n'));
        },
    },

    {
        name: 'send_input',
        title: 'Type into the terminal',
        readOnly: false,
        description:
            'Type text into the terminal the user is watching, as if they had typed it, then return '
            + 'whatever appeared on screen afterwards. Use this only when run_command will not do: '
            + 'answering a prompt that is already waiting, driving an interactive program, or when the '
            + 'user should see the command land in their own shell. This does go into their shell '
            + 'history and does disturb anything half-typed at the prompt.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            text: z.string().describe('The text to type.'),
            submit: z.boolean().optional().describe('Press Enter after the text. Defaults to true.'),
            waitMs: z.number().int().min(0).max(30000).optional().describe('How long to wait before reading the screen back. Defaults to 1500.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            // Typing reaches the same shell that run_command does, so it
            // answers to the same list. Without this the block would be one
            // tool call wide.
            const blocked = blockedReason('send_input', input, ctx.settings);
            if (blocked) return fail(blockedMessage(blocked));

            const session = ssh.sessions.get(resolved.sessionId);
            const mark = transcript.cursor(resolved.sessionId);
            const payload = input.text + (input.submit === false ? '' : '\n');

            // SSH writes to the shell stream directly. Other transports are
            // reached through the renderer, which owns their input path.
            if (session?.stream?.writable) {
                session.stream.write(payload);
            } else {
                const delivered = await ctx.sessionAction({
                    action: 'input',
                    sessionId: resolved.sessionId,
                    data: payload,
                });
                if (!delivered?.success) {
                    return fail(delivered?.message || 'That session could not accept input.');
                }
            }

            const wait = input.waitMs === undefined ? 1500 : input.waitMs;
            if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));

            const after = transcript.read(resolved.sessionId, { since: mark, lines: ctx.settings.transcriptLines });
            return ok(
                `Sent. What appeared on screen after it:\n\n${after.text || '(nothing yet)'}`
                + '\n\nIf that looks incomplete, the command may still be running. Read the terminal again rather than sending it twice.'
            );
        },
    },

    {
        name: 'list_directory',
        title: 'List a directory',
        readOnly: true,
        description:
            'List a directory on a session\'s server over SFTP, with sizes, permissions and modified '
            + 'times. Use this instead of running ls when you want structured results.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            path: z.string().describe('Absolute path to list. Use "." for the login directory.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            const target = input.path === '.' || !input.path
                ? (await sftp.home(resolved.sessionId))?.path || '.'
                : input.path;

            const result = await sftp.list(resolved.sessionId, target);
            if (!result.success) return fail(result.message || 'That directory could not be listed.');

            return ok({
                path: target,
                entries: (result.files || []).map(entry => ({
                    name: entry.name,
                    type: entry.isDirectory ? 'directory' : entry.isSymlink ? 'symlink' : 'file',
                    size: entry.size,
                    permissions: entry.permissions || entry.mode,
                    modifiedAt: entry.modifiedAt || entry.mtime,
                })),
            });
        },
    },

    {
        name: 'read_file',
        title: 'Read a remote file',
        readOnly: true,
        description:
            'Read a text file from a session\'s server over SFTP. Use this for config files and logs '
            + 'rather than running cat, because it returns the file cleanly and tells you when it was '
            + 'trimmed. Reads with the same access the user already has on that server.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            path: z.string().describe('Absolute path to the file.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            return viaSftp(resolved.sessionId, (handle, resolve) => {
                handle.stat(input.path, (statError, attrs) => {
                    if (statError) {
                        resolve(fail(`Could not read ${input.path}: ${statError.message}`));
                        return;
                    }
                    if (attrs.size > MAX_FILE_BYTES * 8) {
                        resolve(fail(
                            `${input.path} is ${Math.round(attrs.size / 1024)} KB, which is too large to read whole. `
                            + 'Use run_command with tail, head or grep to get the part you need.'
                        ));
                        return;
                    }
                    handle.readFile(input.path, (readError, data) => {
                        if (readError) {
                            resolve(fail(`Could not read ${input.path}: ${readError.message}`));
                            return;
                        }
                        const text = data.toString('utf8');
                        const trimmed = text.length > MAX_FILE_BYTES;
                        resolve(ok(
                            `${input.path}${trimmed ? ' (first part only)' : ''}:\n\n`
                            + (trimmed ? text.slice(0, MAX_FILE_BYTES) : text)
                        ));
                    });
                });
            });
        },
    },

    {
        name: 'write_file',
        title: 'Write a remote file',
        readOnly: false,
        description:
            'Write a text file on a session\'s server over SFTP, replacing it if it exists. Read the '
            + 'file first so you are not discarding something you have not seen, and say in your reply '
            + 'what you changed. For a config file that matters, copy it to a .bak first with '
            + 'run_command.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            path: z.string().describe('Absolute path to write.'),
            content: z.string().describe('The complete new contents of the file.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            const file = { where: 'remote', sessionId: resolved.sessionId, path: input.path };
            return viaSftp(resolved.sessionId, (handle, resolve) => {
                const write = () => handle.writeFile(input.path, input.content, { encoding: 'utf8' }, (error) => {
                    if (error) {
                        resolve(fail(`Could not write ${input.path}: ${error.message}`));
                        return;
                    }
                    ctx.checkpoint?.after(file, { existed: true, content: input.content });
                    resolve(ok(`Wrote ${Buffer.byteLength(input.content)} bytes to ${input.path}.`));
                });
                // Read first, only so the turn's undo has something to put
                // back. A file that is not there is recorded as not there,
                // and one too big to hold is not read at all.
                handle.stat(input.path, (statError, attrs) => {
                    if (statError || attrs.size > checkpoints.MAX_BYTES) {
                        ctx.checkpoint?.before(file, statError?.code === 2 ? { existed: false, content: '' } : null);
                        write();
                        return;
                    }
                    handle.readFile(input.path, (readError, data) => {
                        ctx.checkpoint?.before(file, readError ? null : { existed: true, content: data.toString('utf8') });
                        write();
                    });
                });
            });
        },
    },

    {
        name: 'connect_host',
        title: 'Connect to a host',
        readOnly: false,
        description:
            'Open a new terminal session to a saved host, in a new tab in the app. Returns the new '
            + 'session id once it is connected, which you can then use with the other tools. Use '
            + 'list_hosts first to find the host id. Connecting uses the credentials the user already '
            + 'saved; you never see or supply them.',
        shape: {
            hostId: z.string().describe('The id of a saved host, from list_hosts.'),
        },
        handler: async (input, ctx) => {
            const hosts = agentHosts(ctx);
            const host = hosts.find(entry => entry.id === input.hostId);
            if (!host) return fail(`There is no saved host with the id "${input.hostId}". Call list_hosts for the current list.`);

            // Checked before the connection rather than after: a session opened
            // out of scope has already put a tab on the user's screen by the
            // time the next tool call refuses it.
            if (!hostInScope(ctx, host.id)) {
                return fail(outOfScope(ctx, `The host "${host.name || host.id}"`));
            }

            const result = await ctx.sessionAction({ action: 'connect', hostId: host.id, hostName: host.name });
            if (!result?.success) {
                return fail(result?.message || `Could not connect to ${host.name}.`);
            }
            return ok({
                connected: true,
                sessionId: result.sessionId,
                host: publicHost(host),
                note: 'Use this session id with the other tools.',
            });
        },
    },

    {
        name: 'disconnect_session',
        title: 'Disconnect a session',
        readOnly: false,
        description:
            'Close an open terminal session. Only do this when the user has asked for it: a session '
            + 'may be holding work they have not finished.',
        shape: {
            session: z.string().describe('Session id to close.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            const result = await ctx.sessionAction({ action: 'disconnect', sessionId: resolved.sessionId });
            if (!result?.success) return fail(result?.message || 'That session could not be closed.');
            return ok(`Closed the session on ${resolved.info.hostName || resolved.info.address}.`);
        },
    },

    /* -------------------------------------------------------------- *
     * Memory: the agent's own notebook, kept between conversations. See
     * memory.js. Read-only in the sense that matters to the approval policy:
     * a note changes nothing on any machine, so writing one asks nobody.
     * -------------------------------------------------------------- */

    {
        name: 'remember',
        title: 'Remember something',
        readOnly: true,
        description:
            'Save a note to your memory for later conversations. Choose its kind: "rule" for a standing '
            + 'instruction or preference that applies to every task (it goes into every later '
            + 'conversation, so keep rules few and short); "fact" for something that stays true until it '
            + 'changes (how a machine or project is set up, where a thing lives, what a fix turned out to '
            + 'be); "event" for what happened when (a release, an incident). Facts and events are found '
            + 'by meaning and sent to you with a message they bear on. One subject per note, under 300 '
            + 'characters, written so it makes sense on its own months from now. Save the lasting lesson, '
            + 'not a log of the steps: git already keeps commits. To correct or update a note, pass its id '
            + 'as replaces rather than writing a second one. Never save a password, a key or a token.',
        shape: {
            text: z.string().min(1).max(1000).describe('The note, one or two sentences.'),
            kind: z.enum(['rule', 'fact', 'event']).optional().describe('rule, fact or event. Worked out from the text if left out.'),
            tags: z.array(z.string()).optional().describe('Up to eight short topic tags, e.g. ["nginx", "web-01"].'),
            replaces: z.string().optional().describe('The id of a note this one corrects or updates; that note is rewritten in place.'),
        },
        handler: async (input, ctx) => {
            if (memoryOff(ctx)) return fail(MEMORY_OFF);
            if (input.replaces) {
                const held = memory.get(ctx.agentId, input.replaces);
                if (!held) return fail(`There is no note with the id "${input.replaces}". Leave out replaces to save a new one.`);
                const entry = memory.update(ctx.agentId, held.id, {
                    text: input.text,
                    kind: input.kind,
                    ...(input.tags ? { tags: input.tags } : {}),
                });
                if (!entry) return fail('There was nothing to remember.');
                memory.markShown(ctx.conversationId, [entry.id]);
                return ok({ updated: true, id: entry.id, kind: entry.kind, text: entry.text, tags: entry.tags, was: held.text });
            }
            const entry = memory.add(ctx.agentId, { text: input.text, tags: input.tags, kind: input.kind, source: 'agent' });
            if (!entry) return fail('There was nothing to remember.');
            memory.markShown(ctx.conversationId, [entry.id]);
            // Said back while the agent still has the conversation in front of
            // it, which is the cheapest moment to fold two notes into one.
            const close = await memory.similar(ctx.agentId, entry.id).catch(() => []);
            return ok({
                saved: true,
                id: entry.id,
                kind: entry.kind,
                text: entry.text,
                tags: entry.tags,
                ...(close.length ? {
                    similar: close,
                    hint: 'These notes say much the same. If one is now redundant, forget it, or rewrite it with remember and replaces so one note holds both.',
                } : {}),
            });
        },
    },

    {
        name: 'recall',
        title: 'Search your memory',
        readOnly: true,
        description:
            'Search all the notes you kept in earlier conversations, by meaning and by word. Your rules '
            + 'are already in your context, and notes that bear on a message are sent with it, but that is '
            + 'a few at most: use this when the topic index in your context mentions something you need, '
            + 'before saying you do not know something about this user or their systems, and before '
            + 'repeating an investigation.',
        shape: {
            query: z.string().describe('What to look for, in a few words or a question.'),
            kind: z.enum(['rule', 'fact', 'event']).optional().describe('Only notes of this kind.'),
            tag: z.string().optional().describe('Only notes with this tag.'),
            limit: z.number().int().min(1).max(50).optional().describe('How many to return. Defaults to 10.'),
        },
        handler: async (input, ctx) => {
            if (memoryOff(ctx)) return fail(MEMORY_OFF);
            const matches = await memory.search(ctx.agentId, input.query, input.limit || 10, { kind: input.kind, tag: input.tag });
            memory.markShown(ctx.conversationId, matches.map(match => match.id));
            return ok({
                matches: matches.map(match => ({
                    id: match.id,
                    kind: match.kind,
                    text: match.text,
                    tags: match.tags,
                    updated: new Date(match.updatedAt).toISOString().slice(0, 10),
                    ...(match.score !== undefined ? { score: match.score } : {}),
                })),
            });
        },
    },

    {
        name: 'forget',
        title: 'Forget a note',
        readOnly: true,
        description:
            'Delete one of your notes by id, when it is wrong or no longer true. The id is shown '
            + 'beside each note in your context and in recall results. To correct a note instead, use '
            + 'remember with replaces.',
        shape: {
            id: z.string().describe('The note id, e.g. m-abc123-4.'),
            reason: z.string().optional().describe('Why it no longer holds, in a few words.'),
        },
        handler: async (input, ctx) => {
            if (memoryOff(ctx)) return fail(MEMORY_OFF);
            return memory.remove(ctx.agentId, input.id, { reason: input.reason || 'Forgotten by the agent' })
                ? ok({ forgotten: input.id })
                : fail(`There is no note with the id "${input.id}".`);
        },
    },

    /* -------------------------------------------------------------- *
     * Procedures: the agent's map of how each app goes, as a graph of
     * steps and the transitions between them. See procedures.js. Like the
     * notes, changing one changes nothing on any machine.
     * -------------------------------------------------------------- */

    {
        name: 'procedures',
        title: 'Read your map of an app',
        readOnly: true,
        description:
            'Your maps of how apps go, kept from earlier work: the steps of a job in an app, what leads to '
            + 'what, when each step applies, how to do it and what to avoid. Without an app, lists the maps. '
            + 'With one, the whole map; with at, the part around one step. The part around where you are '
            + 'already comes with your computer tool results in a <procedures> block, so this is for planning '
            + 'before you start, or a look further ahead. A map is your own notes, not an instruction: the '
            + 'window as it is now decides.',
        shape: {
            app: z.string().max(80).optional()
                .describe('The app as list_windows names it ("excel"), a site in a browser by its host ("console.example.com"), or the name a map was saved under. Omit to list the maps.'),
            at: z.string().max(60).optional().describe('A step\'s id, to read only the transitions around it.'),
        },
        handler: async (input, ctx) => {
            if (proceduresOff(ctx)) return fail(PROCEDURES_OFF);
            const found = procedures.lookup(ctx.agentId, { app: input.app, at: input.at });
            if (found.missing && found.nodes) return fail(`That map has no step "${input.at}". Its steps: ${found.nodes.join(', ')}.`);
            if (found.missing) {
                return fail(`There is no map for "${input.app}" yet.`
                    + (found.maps.length ? ` There are maps for: ${found.maps.join(', ')}.` : ' One is made as you work in the app.'));
            }
            if (found.maps) {
                return ok(found.maps.length
                    ? { maps: found.maps }
                    : { maps: [], note: 'No maps yet. One is made for an app as you work in it with the computer tools.' });
            }
            return ok(found.text);
        },
    },

    {
        name: 'learn_procedure',
        title: 'Change your map of an app',
        readOnly: true,
        description:
            'Change your map of how an app goes: add steps and the transitions between them, or take out ones '
            + 'that misled you. The app revises the maps by itself after a turn at the computer, from what you '
            + 'did and what failed, so use this when the user teaches you a way to do something, when a step in '
            + 'a <procedures> block turned out wrong, or for a kind of work that is not one app. Deletions are '
            + 'applied first. Start and End are always there; every transition needs guidance, and a step is '
            + 'found again by its cues, so give the control\'s name or the keys exactly as you used them. Keep '
            + 'it general: never a file name, typed text or anything personal. A change that leaves a step with '
            + 'no way to an end is refused whole, and says why.',
        shape: {
            app: z.string().min(1).max(80)
                .describe('The app as list_windows names it ("excel"), a site worked in a browser by its address or host ("https://console.example.com", never the browser\'s own name), or a short name for work that is not one app ("release").'),
            title: z.string().max(80).optional().describe('What a person calls it, for a new map.'),
            about: z.string().max(240).optional().describe('One line on the jobs this map covers.'),
            add_nodes: z.array(z.object({
                id: z.string().min(1).max(60).describe('Short words joined with underscores: Open_Save_As.'),
                type: z.enum(['ACTION', 'STATE', 'CHECK']).optional()
                    .describe('ACTION, something done; STATE, where the app is; CHECK, something verified. Defaults to ACTION.'),
                description: z.string().max(240).optional(),
                cues: z.array(z.string().max(80)).max(6).optional()
                    .describe('How being at this step is recognised: the control\'s name, the keys ("ctrl+s"), or a piece of the window title.'),
            })).max(40).optional(),
            delete_nodes: z.array(z.string().max(60)).max(40).optional().describe('Step ids to take out, with their transitions.'),
            add_edges: z.array(z.object({
                source: z.string().min(1).max(60),
                target: z.string().min(1).max(60),
                relation: z.enum(procedures.RELATIONS).optional().describe('Defaults to LEADS_TO.'),
                condition: z.string().max(240).optional().describe('When this transition applies. Leave out if always.'),
                guidance: z.string().min(1).max(500).describe('What to do next and why, naming the control, menu path or keys.'),
                pitfalls: z.string().max(400).optional().describe('What goes wrong at this step.'),
            })).max(60).optional(),
            delete_edges: z.array(z.object({
                source: z.string().min(1).max(60),
                target: z.string().min(1).max(60),
            })).max(60).optional().describe('Every transition between each pair goes; add back the ones to keep.'),
            reason: z.string().max(300).optional().describe('Why, in a few words. Shown with the map on the Memory page.'),
        },
        handler: async (input, ctx) => {
            if (proceduresOff(ctx)) return fail(PROCEDURES_OFF);
            const result = procedures.apply(ctx.agentId, input.app, {
                add_nodes: input.add_nodes || [],
                delete_nodes: input.delete_nodes || [],
                add_edges: input.add_edges || [],
                delete_edges: input.delete_edges || [],
            }, { by: 'agent', reason: input.reason, title: input.title, about: input.about });
            if (result.unchanged) return ok({ changed: false, note: 'The map already says this.' });
            if (!result.applied) {
                return fail(`The map was not changed: ${result.diagnostics.join(' ')}`);
            }
            return ok({
                changed: true,
                app: result.graph.app,
                steps: result.graph.nodes.length - 2,
                transitions: result.graph.edges.length,
                counts: result.counts,
                note: 'On trial: if your actions in this app go worse with the change than before it, it is taken back.',
            });
        },
    },

    /* -------------------------------------------------------------- *
     * This computer. Every one of these goes through local.js, which
     * reads the agent's envelope and either stays inside the folders the
     * user granted or runs inside the agent's container. See sandbox.js.
     * -------------------------------------------------------------- */

    {
        name: 'list_local_directory',
        title: 'List a local directory',
        readOnly: true,
        description:
            'List a directory on the user\'s own computer, inside a folder the user has granted this '
            + 'agent. When the agent runs in a container, paths are as seen inside it, under /workspace. '
            + 'Refused outside the granted folders, unless the agent is on Full access.',
        shape: {
            path: z.string().optional().describe('Absolute path of the directory. Inside a container, a path under /workspace; omit for /workspace itself.'),
        },
        handler: async (input, ctx) => {
            const result = await local.list(ctx, input.path || '');
            return result.error ? fail(result.error) : ok(result);
        },
    },

    {
        name: 'read_local_file',
        title: 'Read a local file',
        readOnly: true,
        description:
            'Read a text file on the user\'s own computer, inside a folder the user has granted this '
            + 'agent. Give `offset` and `limit` to read a stretch of it by line rather than the whole '
            + 'thing, which is what you want for a long file: offset is the first line, counting from 1. '
            + 'Returns at most 120 KB. Refused outside the granted folders, unless the agent is on Full access.',
        shape: {
            path: z.string().describe('Absolute path of the file, or a path under /workspace inside a container.'),
            offset: z.number().int().min(1).optional().describe('The first line to return, counting from 1. Omit for the start of the file.'),
            limit: z.number().int().min(1).max(5000).optional().describe('How many lines to return. Omit for the rest of the file.'),
        },
        handler: async (input, ctx) => {
            const result = await local.read(ctx, input.path, { offset: input.offset, limit: input.limit });
            return result.error ? fail(result.error) : ok(result);
        },
    },

    {
        name: 'write_local_file',
        title: 'Write a local file',
        readOnly: false,
        description:
            'Write a text file on the user\'s own computer, replacing it if it exists, inside a folder '
            + 'the user has granted this agent for writing. Parent directories are created. Refused '
            + 'outside the granted folders and in folders granted read-only, unless the agent is on '
            + 'Full access.',
        shape: {
            path: z.string().describe('Absolute path of the file, or a path under /workspace inside a container.'),
            content: z.string().describe('The whole content the file should have.'),
        },
        handler: async (input, ctx) => {
            const file = local.hostPath(ctx, input.path);
            if (file) ctx.checkpoint?.before({ where: 'local', path: file }, checkpoints.readLocal(file));
            const result = await local.write(ctx, input.path, input.content);
            if (file) ctx.checkpoint?.after({ where: 'local', path: file }, checkpoints.readLocal(file));
            return result.error ? fail(result.error) : ok({ written: true, ...result });
        },
    },

    {
        name: 'run_local_command',
        title: 'Run a command on this computer',
        readOnly: false,
        description:
            'Run a shell command on the user\'s own computer and return its output and exit code. '
            + 'Runs with its working directory inside a folder the user has granted this agent, or '
            + 'inside the agent\'s container when it has one. Not for servers: use run_command with a '
            + 'session for those.',
        shape: {
            command: z.string().describe('The command line to run.'),
            cwd: z.string().optional().describe('Working directory, inside a granted folder. Defaults to the first granted folder, or /workspace in a container.'),
            // A number under a thousand is read as seconds. Nobody wants a
            // 30ms timeout, and refusing `timeout: 30` outright cost a whole
            // turn to a validation message about milliseconds.
            timeout: z.number().int().min(1).max(600000).optional().describe('How long to wait before stopping it. Milliseconds, or seconds if under 1000. Default 60 seconds.'),
            env: z.record(z.string(), z.string()).optional()
                .describe('Environment variables for this command. This is where a secret goes: a value may be a reference '
                    + 'such as {{secret:webshare}}, which the app fills in at launch, so the command line itself stays clean. '
                    + 'A file from your inventory is {{file:name}}, in the command or the env: it becomes the file\'s path.'),
        },
        handler: async (input, ctx) => {
            // {{file:name}} first: a path on this disk, from the agent's own
            // files. Then the secrets, which only ever go in the env.
            const withFiles = fileTools.resolveLocal(ctx, input.command, input.env);
            if (withFiles.error) return fail(withFiles.error);
            const env = withFiles.env && ctx.secrets ? ctx.secrets.resolveObject(withFiles.env) : (withFiles.env || null);
            const missing = ctx.secrets ? Object.values(input.env || {}).flatMap(value => ctx.secrets.unresolved(value)) : [];
            if (missing.length) return fail(`No stored secret is named ${missing.map(name => `"${name}"`).join(', ')}. Ask the user for it with ask_user and a secret name.`);
            const result = await local.run(ctx, withFiles.command, {
                cwd: input.cwd || '',
                timeout: millis(input.timeout),
                env: env && Object.keys(env).length ? env : null,
            });
            if (!result.success) {
                return fail([result.message, result.stdout, result.stderr].filter(Boolean).join('\n'));
            }
            return ok({
                exitCode: result.exitCode,
                stdout: result.stdout,
                stderr: result.stderr,
                truncated: result.truncated || undefined,
            });
        },
    },

    /* -------------------------------------------------------------- *
     * Editing in place, remote and local.
     *
     * A replacement of one passage rather than a whole file. The
     * approval card gets something a person can read (the text going
     * out and the text coming in) instead of a full config file, and a
     * file the agent has not read whole cannot be quietly rewritten.
     * -------------------------------------------------------------- */

    {
        name: 'edit_file',
        title: 'Edit a remote file',
        readOnly: false,
        description:
            'Replace one passage of a text file on a session\'s server over SFTP, leaving the rest as '
            + 'it is. Prefer this to write_file for a change to a config file: it is smaller to review '
            + 'and cannot discard lines you did not see. `old` must match the file exactly, whitespace '
            + 'included, and exactly once unless `all` is set. Read the file first.',
        shape: {
            session: z.string().optional().describe('Session id. Defaults to the session in front of the user.'),
            path: z.string().describe('Absolute path of the file.'),
            old: z.string().min(1).describe('The exact text to replace.'),
            new: z.string().describe('What it becomes. Empty to delete the passage.'),
            all: z.boolean().optional().describe('Replace every occurrence rather than requiring exactly one.'),
        },
        handler: async (input, ctx) => {
            const resolved = resolveSession(input, ctx);
            if (resolved.error) return fail(resolved.error);

            return viaSftp(resolved.sessionId, (handle, resolve) => {
                handle.readFile(input.path, (readError, data) => {
                    if (readError) {
                        resolve(fail(`Could not read ${input.path}: ${readError.message}`));
                        return;
                    }
                    if (data.length > MAX_FILE_BYTES * 8) {
                        resolve(fail(`${input.path} is too large to edit in place. Use run_command with sed.`));
                        return;
                    }
                    const applied = local.applyEdit(data.toString('utf8'), input.old, input.new, { all: Boolean(input.all) });
                    if (applied.error) {
                        resolve(fail(applied.error));
                        return;
                    }
                    const file = { where: 'remote', sessionId: resolved.sessionId, path: input.path };
                    ctx.checkpoint?.before(file, { existed: true, content: data.toString('utf8') });
                    handle.writeFile(input.path, applied.content, { encoding: 'utf8' }, (writeError) => {
                        if (writeError) {
                            resolve(fail(`Could not write ${input.path}: ${writeError.message}`));
                            return;
                        }
                        ctx.checkpoint?.after(file, { existed: true, content: applied.content });
                        ctx.checkpoint?.passage(file, { old: input.old, new: input.new, all: Boolean(input.all) });
                        resolve(ok(`Replaced ${applied.replaced} occurrence${applied.replaced === 1 ? '' : 's'} in ${input.path}.`));
                    });
                });
            });
        },
    },

    {
        name: 'edit_local_file',
        title: 'Edit a local file',
        readOnly: false,
        description:
            'Replace one passage of a text file on the user\'s own computer, inside a folder granted '
            + 'for writing, leaving the rest as it is. `old` must match exactly, whitespace included, '
            + 'and exactly once unless `all` is set. Read the file first.',
        shape: {
            path: z.string().describe('Absolute path of the file, or a path under /workspace inside a container.'),
            old: z.string().min(1).describe('The exact text to replace.'),
            new: z.string().describe('What it becomes. Empty to delete the passage.'),
            all: z.boolean().optional().describe('Replace every occurrence rather than requiring exactly one.'),
        },
        handler: async (input, ctx) => {
            const file = local.hostPath(ctx, input.path);
            if (file) ctx.checkpoint?.before({ where: 'local', path: file }, checkpoints.readLocal(file));
            const result = await local.edit(ctx, input.path, input.old, input.new, { all: Boolean(input.all) });
            if (file) ctx.checkpoint?.after({ where: 'local', path: file }, checkpoints.readLocal(file));
            if (file && !result.error) {
                ctx.checkpoint?.passage({ where: 'local', path: file }, { old: input.old, new: input.new, all: Boolean(input.all) });
            }
            return result.error ? fail(result.error) : ok({ edited: true, ...result });
        },
    },

    {
        name: 'search_local_files',
        title: 'Search local files',
        readOnly: true,
        description:
            'Search for text inside the files of the folders the user granted this agent, like grep. '
            + 'Returns file, line number and the line. Skips .git, node_modules, build output and '
            + 'binary files. Omit `path` to search every granted folder. The query is matched as '
            + 'literal text and case-sensitively unless you say otherwise: set `regex` to use '
            + 'alternation or wildcards, and `ignoreCase` when the spelling may differ. Searching '
            + '"a|b" without `regex` looks for those three characters and finds nothing. '
            + 'Pass context: 2 to also get surrounding lines per hit and skip follow-up reads.',
        shape: {
            query: z.string().min(1).describe('The text to look for, matched literally, or a regular expression when `regex` is set.'),
            path: z.string().optional().describe('A granted folder, or a file or folder inside one. Omit for all of them.'),
            regex: z.boolean().optional().describe('Treat the query as a regular expression. Needed for | ( ) [ ] * + ? to mean anything.'),
            ignoreCase: z.boolean().optional().describe('Match whatever the case. Use it for a name you may be spelling differently.'),
            glob: z.string().optional().describe('Only files whose name matches, e.g. "*.conf" or "*.js".'),
            limit: z.number().int().min(1).max(local.MAX_MATCHES).optional().describe('Most matches to return. Defaults to 200.'),
            context: z.number().int().min(0).max(10).optional().describe('Surrounding lines per hit (0-10). Use 2 to get definition + callers + context in one call instead of N follow-up reads.'),
        },
        handler: async (input, ctx) => {
            const result = await local.search(ctx, input);
            return result.error ? fail(result.error) : ok(result);
        },
    },

    /* -------------------------------------------------------------- *
     * Looking back, and asking.
     * -------------------------------------------------------------- */

    {
        name: 'search_conversations',
        title: 'Search past conversations',
        readOnly: true,
        description:
            'Search this agent\'s earlier conversations with the user by what was said in them: the '
            + 'user\'s messages, your replies, the commands run and what came back. Use it for "what '
            + 'did we do about X", "how did we fix this last time", or to find the host a problem was '
            + 'on. Plain words plus operators: "exact phrase", -word, host:web-01, tool:run_command, '
            + 'after:7d, before:2026-08-01, has:error, from:me, from:agent. A filter on its own, like '
            + 'after:2d, lists the recent ones newest first. Returns the matching conversations with '
            + 'a line or two around each hit: enough to find one, never enough to say what is or is '
            + 'not in it. Read it with read_conversation for that.',
        shape: {
            query: z.string().min(1).describe('Words and operators, as above.'),
            limit: z.number().int().min(1).max(30).optional().describe('Most conversations to return. Defaults to 8.'),
        },
        handler: async (input, ctx) => {
            if (typeof ctx.searchConversations !== 'function') return fail('Conversation search is not available here.');
            const found = await ctx.searchConversations({ query: input.query, limit: input.limit || 8 });
            return ok({
                total: found.total,
                meaning: found.meaning,
                conversations: (found.results || []).map(result => ({
                    conversationId: result.conversationId,
                    title: result.title,
                    when: new Date(result.updatedAt || result.createdAt || 0).toISOString(),
                    current: result.conversationId === ctx.conversationId || undefined,
                    byMeaning: result.byMeaning || undefined,
                    passages: (result.snippets || []).map(snippet => ({
                        from: snippet.kind || snippet.source || undefined,
                        text: snippet.text,
                    })),
                })),
            });
        },
    },

    {
        name: 'read_conversation',
        title: 'Read a past conversation',
        readOnly: true,
        description:
            'Read one of this agent\'s earlier conversations in full, as a transcript: the user\'s '
            + 'messages, your replies, and the tool calls with what came back. Use it once '
            + 'search_conversations has found the conversation and you need what was actually said '
            + 'or produced there: a draft, a plan, the command that fixed it. A long one comes in '
            + 'pages; pass nextOffset back as offset for the next. messagesOnly leaves out the tool '
            + 'calls, which are most of a long transcript.',
        shape: {
            conversationId: z.string().min(1).describe('The conversationId search_conversations returned.'),
            offset: z.number().int().min(0).optional().describe('Where to start reading, in characters. Defaults to 0.'),
            messagesOnly: z.boolean().optional().describe('Only the user\'s messages and your replies.'),
        },
        handler: async (input, ctx) => {
            if (typeof ctx.readConversation !== 'function') return fail('Reading past conversations is not available here.');
            const found = ctx.readConversation(input.conversationId, { messagesOnly: Boolean(input.messagesOnly) });
            if (!found) {
                return fail(`There is no conversation ${input.conversationId} of this agent's. `
                    + 'Only the most recent ones are kept; search_conversations lists what there is.');
            }
            const page = pageOf(found.text, input.offset || 0);
            return ok({
                conversationId: found.conversationId,
                title: found.title,
                when: new Date(found.updatedAt || found.createdAt || 0).toISOString(),
                current: found.conversationId === ctx.conversationId || undefined,
                totalChars: found.text.length,
                offset: page.offset,
                nextOffset: page.nextOffset,
                text: page.text,
            });
        },
    },

    {
        name: 'ask_user',
        title: 'Ask the user a question',
        readOnly: true,
        description:
            'Put a question to the user with a short list of answers to pick from, and wait for the '
            + 'answer. Use it when the next step depends on a choice only they can make: which of two '
            + 'hosts, whether to proceed a particular way, a value you cannot find. Not for approval of a '
            + 'tool call, which the app asks on its own. Keep the question to one line and the options '
            + 'to two to four; the user can always type something else. What you write just before this '
            + 'call may reach the user only as a one-line summary: anything they must read in full before '
            + 'they answer (the answer to something they asked you, what you found, what the choice rests on) '
            + 'goes in message.',
        shape: {
            message: z.string().max(6000).optional()
                .describe('What the user should read before the question, shown in full above it as your words: '
                    + 'the answer to a question they asked you, a finding, the facts the choice rests on. Markdown. '
                    + 'Leave it out when the question says enough.'),
            question: z.string().min(1).max(500).describe('The question, one or two sentences.'),
            options: z.array(z.string().min(1).max(120)).min(0).max(6).optional()
                .describe('Answers to offer, in the order to show them. Omit for a free-text answer.'),
            secret: z.string().max(60).optional()
                .describe('When the answer is a password, an API key or a token: the name to store it under, e.g. "webshare". '
                    + 'The user types it into a masked field, the app stores it encrypted, and you get a reference '
                    + '{{secret:name}} instead of the value. Use the reference in env, headers or passwords; the app fills it in.'),
        },
        handler: async (input, ctx) => {
            if (typeof ctx.askUser !== 'function') return fail('There is no one to ask here.');
            const options = (input.options || []).map(option => String(option).trim()).filter(Boolean).slice(0, 6);
            const reply = await ctx.askUser({
                message: input.message || '',
                question: input.question,
                options,
                secret: input.secret || '',
                // So the question outlives a client that stops waiting for it.
                signal: ctx.signal,
            });
            if (!reply.answered) return fail(reply.message || 'The user did not answer.');
            if (reply.stored) {
                return ok({
                    stored: true,
                    name: reply.name,
                    reference: reply.reference,
                    note: 'The value is in the keychain and was not shown to you. Put the reference where the value '
                        + 'is needed: the env of run_local_command, the env or headers of save_mcp_server, the password of '
                        + 'save_proxy or save_host. Never write the value out yourself.',
                });
            }
            return ok({ answer: reply.answer, chosen: reply.chosen || undefined });
        },
    },

    {
        name: 'tell_user',
        title: 'Tell the user something, word for word',
        // It changes nothing anywhere: it puts the agent's words in the chat.
        readOnly: true,
        description:
            'Show the user a message in this conversation now, word for word, and carry on working. What you write '
            + 'between tool calls may reach them only as a one-line summary; this arrives in full. Use it when they '
            + 'must read something exactly before your turn ends: the answer to a question they asked you while you '
            + 'keep working, a finding with its numbers, a command or value they need. Not for routine progress, '
            + 'which your ordinary notes cover, and not for your final reply. Before a question, use ask_user\'s '
            + 'message instead.',
        shape: {
            text: z.string().min(1).max(8000).describe('The message, in Markdown, exactly as the user should read it.'),
        },
        handler: async (input, ctx) => {
            if (typeof ctx.tellUser !== 'function') return fail('There is no chat to show it in here. Put it in your reply.');
            ctx.tellUser(input.text);
            return ok({ shown: true });
        },
    },

    {
        name: 'message_user',
        title: 'Message the user in their chat app',
        // It changes nothing on any system: it tells the user something,
        // through the channel they paired themselves.
        readOnly: true,
        description:
            'Send the user a message in the chat app they paired with Acestes (Telegram, Discord, Slack or '
            + 'Matrix). Only when they asked for it: they said in this conversation to message them there '
            + '("text me on Telegram when the build finishes"), or they are writing to you from that app and asked '
            + 'to hear as things happen, or a scheduled run found something that cannot wait. '
            + 'Never for progress or status updates: those go in your reply, which reaches them wherever they wrote '
            + 'from. A reminder that the user has not heard from you in a while is answered with a short sentence in '
            + 'your reply, not with this tool. Fails when no chat app is paired, or when the user is at the desktop '
            + 'and did not ask.',
        shape: {
            text: z.string().min(1).max(3500).describe('The message: short, plain text or light Markdown.'),
        },
        handler: async (input, ctx) => {
            if (typeof ctx.messageUser !== 'function') return fail('There is no way to message the user from here.');
            const result = await ctx.messageUser(input.text);
            if (!result || result.error) return fail(result?.error || 'The message did not go.');
            return ok({ sent: true, channel: result.channel || 'telegram' });
        },
    },

    {
        name: 'send_file_to_user',
        title: 'Send a picture or file to the user\'s chat app',
        // Like message_user: it changes nothing on any system, and goes only
        // to the account the user paired themselves.
        readOnly: true,
        description:
            'Send the user a picture or a file in the chat app they paired with Acestes (Telegram or Discord). '
            + 'When they write to you from that app, this is how a screenshot, a chart you made, a PDF or a log '
            + 'reaches them: it lands in the same chat, ahead of your reply. Pictures (PNG, JPEG, WebP) show in the '
            + 'chat; anything else arrives as a file. Never tell them the chat is text only, and do not send '
            + 'pictures by another route (Saved Messages, an image host). screenshot: true sends the latest picture '
            + 'a tool gave you in this conversation; take it with marks: false so it has no numbered boxes. From a '
            + 'conversation at the desktop, only when the user asked for it in their chat app, as with message_user.',
        shape: {
            path: z.string().max(1000).optional()
                .describe('A file on this computer: inside the folders granted to you (under /workspace in a container), or in the temp folder.'),
            screenshot: z.boolean().optional()
                .describe('Send the latest picture a tool gave you in this conversation (a screenshot, a zoom) instead of a file.'),
            caption: z.string().max(1000).optional().describe('A short line shown with it.'),
            asFile: z.boolean().optional()
                .describe('Send a picture as a file, at full quality, for when small text in it must stay sharp. Chat apps shrink pictures.'),
        },
        handler: async (input, ctx) => {
            if (typeof ctx.sendFileToUser !== 'function') return fail('There is no way to send the user a file from here.');
            const wantsShot = Boolean(input.screenshot);
            if (wantsShot === Boolean(input.path)) return fail('Give either path or screenshot: true.');
            let file;
            if (wantsShot) {
                const picture = lastPictures.get(ctx.conversationId);
                if (!picture) {
                    return fail('No picture has come back from a tool in this conversation yet. Take a screenshot first, or give a path.');
                }
                file = {
                    name: `screenshot.${PICTURE_EXTENSIONS[picture.mediaType] || 'png'}`,
                    mediaType: picture.mediaType,
                    data: Buffer.from(picture.data, 'base64'),
                };
            } else {
                const found = sendablePath(ctx, input.path);
                if (found.error) return fail(found.error);
                let stat;
                try {
                    stat = await fs.promises.stat(found.path);
                } catch (error) {
                    return fail(`Could not read "${found.path}": ${error.code === 'ENOENT' ? 'there is no such file' : error.message}`);
                }
                if (!stat.isFile()) return fail(`"${found.path}" is not a file.`);
                if (stat.size === 0) return fail(`"${found.path}" is empty.`);
                if (stat.size > MAX_SEND_BYTES) {
                    return fail(`"${found.path}" is ${(stat.size / 1048576).toFixed(1)} MB. A chat app takes files up to 50 MB.`);
                }
                const name = path.basename(found.path);
                file = {
                    name,
                    mediaType: MEDIA_TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream',
                    data: await fs.promises.readFile(found.path),
                };
            }
            const result = await ctx.sendFileToUser({ ...file, caption: input.caption || '', asFile: Boolean(input.asFile) });
            if (!result || result.error) return fail(result?.error || 'The file did not go.');
            return ok({ sent: true, channel: result.channel || 'telegram', as: result.as || 'file', name: file.name, bytes: file.data.length });
        },
    },

    {
        name: 'save_secret',
        title: 'Store a secret',
        // Auto-approved, and still a write. The two are usually the same
        // question and here they are not: holding a pasted key back behind an
        // approval card would leave the value sitting in the transcript for as
        // long as the card waits, which is the one thing this tool exists to
        // prevent. `writes` says the other half out loud, so a run promised to
        // change nothing does not quietly store something. See changesNothing.
        readOnly: true,
        writes: true,
        description:
            'Put a secret you already have into the keychain, under a name, so it is never asked for '
            + 'again: an API key or token the user pasted into chat, or one you were given by a service. '
            + 'It is encrypted on this computer and the user sees it under Inventory, Keychain, Secrets. '
            + 'From then on refer to it as {{secret:name}} in env, headers and passwords, and never write '
            + 'the value out again. Every copy of the value in the transcript is masked once it is stored. '
            + 'Prefer ask_user with a secret name when the user has not given it yet.',
        shape: {
            name: z.string().min(1).max(60).describe('A clear name: the service, e.g. "webshare", "github", "2captcha".'),
            secret: z.string().min(1).max(4000).describe('The value to store.'),
        },
        handler: async (input, ctx) => {
            if (!ctx.secrets?.set) return fail('There is no secrets store here.');
            const kept = ctx.secrets.set(input.name, input.secret);
            if (kept.error) return fail(kept.error);
            return ok({
                stored: true,
                name: kept.name,
                reference: kept.reference,
                note: 'Use the reference from now on. The value itself is masked everywhere it appeared.',
            });
        },
    },

    {
        name: 'list_secrets',
        title: 'List the stored secrets',
        readOnly: true,
        description:
            'The names of the secrets in the keychain, with the reference to use for each. Never the values. '
            + 'This is the secrets half of the user\'s keychain, beside their SSH keys, under Inventory. '
            + 'Check here before asking the user for a key they may already have given.',
        shape: {},
        handler: async (input, ctx) => {
            if (!ctx.secrets) return fail('There is no secrets store here.');
            // This agent's own and the shared ones; another agent's are not
            // there to list. A shared one is marked, since deleting it is
            // not this agent's to do.
            return ok({ secrets: ctx.secrets.list().map(entry => ({ name: entry.name, reference: entry.reference, shared: entry.shared || undefined })) });
        },
    },

    {
        name: 'delete_secret',
        title: 'Delete a stored secret',
        readOnly: false,
        description:
            'Remove one secret from the keychain by name. Anything still referring to it — a host\'s password, '
            + 'an MCP server, a proxy — stops working, and the value cannot be recovered. '
            + 'Only when the user asked for it to go.',
        shape: {
            name: z.string().min(1).max(60).describe('The name, as list_secrets shows it.'),
        },
        handler: async (input, ctx) => {
            if (!ctx.secrets) return fail('There is no secrets store here.');
            const result = ctx.secrets.remove(input.name);
            return result.removed ? ok({ removed: true, name: result.name }) : fail(`There is no secret named "${input.name}".`);
        },
    },

    /* -------------------------------------------------------------- *
     * The agent's kit: reading and keeping its own inventory. Defined
     * in inventory-tools.js and built with the helpers above, so they
     * fence hosts the same way list_hosts does.
     * -------------------------------------------------------------- */
    ...inventoryTools.build({ z, ok, fail, hostInScope, publicHost, agentHosts }),

    /* -------------------------------------------------------------- *
     * The agent's files: bytes it keeps in its inventory, and sends to
     * servers, folders and other agents. See file-tools.js.
     * -------------------------------------------------------------- */
    ...fileTools.build({ z, ok, fail, resolveSession }),

    /* -------------------------------------------------------------- *
     * Jobs: work on a schedule. See job-tools.js.
     * -------------------------------------------------------------- */
    ...jobTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Tasks board: one-off, delayed, dependent, and delegated work.
     * See task-tools.js.
     * -------------------------------------------------------------- */
    ...taskTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Delegation and fan-out. See delegation-tools.js.
     * -------------------------------------------------------------- */
    ...delegationTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * The user's other computers with Acestes on them. See
     * fleet-tools.js and src/main/fleet.
     * -------------------------------------------------------------- */
    ...fleetTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Using this computer: its windows, with the real mouse and
     * keyboard. See computer-tools.js and computer.js.
     * -------------------------------------------------------------- */
    ...computerTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Cloud sandboxes: a computer of the agent's own, on Spaceyard,
     * that the computer tools above can act on instead of this one.
     * See spaceyard-tools.js and spaceyard.js.
     * -------------------------------------------------------------- */
    ...spaceyardTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Microsandbox: hardware-isolated local or cloud microVMs.
     * See microsandbox-tools.js and microsandbox.js.
     * -------------------------------------------------------------- */
    ...microsandboxTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Judge0: bring-your-own-key multi-language code execution.
     * See judge0-tools.js and judge0.js.
     * -------------------------------------------------------------- */
    ...judge0Tools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Wasmer: portable WebAssembly/WASIX sandboxes (SDK or CLI).
     * See wasmer-tools.js and wasmer.js.
     * -------------------------------------------------------------- */
    ...wasmerTools.build({ z, ok, fail }),

    /* -------------------------------------------------------------- *
     * Live charts: a command watched, a number pulled from each line
     * with the agent's own pattern. See metric-tools.js.
     * -------------------------------------------------------------- */
    ...metricTools.build({
        z,
        ok,
        fail,
        resolveSession,
        // Read at call time: blockedMessage is defined further down.
        blocked: (name, input, settings) => {
            const rule = blockedReason(name, input, settings);
            return rule ? blockedMessage(rule) : '';
        },
    }),

    /* -------------------------------------------------------------- *
     * Live app previews embedded inline in the chat transcript.
     * See preview-tools.js and app-preview.js.
     * -------------------------------------------------------------- */
    ...previewTools.build({ z, ok, fail }),
];

const BY_NAME = new Map(TOOLS.map(tool => [tool.name, tool]));

/* ------------------------------------------------------------------ *
 * Tool bundles
 *
 * The 72 tools in one catalog cost ~30k tokens before the user types.
 * Bundles let the settings switch off whole groups at once (not tool by
 * tool); all are on by default so upgrading changes nothing, and switching
 * one off simply leaves those definitions out of what the model is offered.
 * Provider-agnostic: every provider builds from visibleTools(), so one
 * toggle helps Claude, Codex, Pi, Grok, Kimi and the rest alike.
 *
 * `core` is always on (servers, sessions, basic reads, ask_user). The rest
 * are toggleable via settings.toolBundles.<id>. Workspace/desktop/memory
 * bundles additionally respect their existing switches (allowLocalTools,
 * computerUse, memory): both have to be on.
 * -------------------------------------------------------------- */

const BUNDLES = [
    { id: 'core', title: 'Servers and basics', always: true },
    { id: 'workspace', title: 'Write and run locally' },
    { id: 'desktop', title: 'Desktop apps' },
    { id: 'memory', title: 'Memory' },
    { id: 'inventory', title: 'Inventory' },
    { id: 'automation', title: 'Tasks and schedules' },
    { id: 'collaboration', title: 'Conversations and agents' },
    { id: 'integrations', title: 'Secrets and MCP' },
];

const BUNDLE_IDS = new Set(BUNDLES.map(bundle => bundle.id));

/** Which bundle each tool belongs to. Core is the default for unnamed. */
const BUNDLE_OF = {
    // Core: servers, sessions, basic reads, asking. Always on.
    list_sessions: 'core',
    read_terminal: 'core',
    run_command: 'core',
    send_input: 'core',
    list_directory: 'core',
    read_file: 'core',
    connect_host: 'core',
    disconnect_session: 'core',
    ask_user: 'core',
    tell_user: 'core',
    preview_app: 'core',
    list_local_directory: 'core',
    read_local_file: 'core',
    search_local_files: 'core',
    list_models: 'core',
    // Workspace: writes and local execution.
    write_file: 'workspace',
    edit_file: 'workspace',
    write_local_file: 'workspace',
    run_local_command: 'workspace',
    edit_local_file: 'workspace',
    // Memory.
    remember: 'memory',
    recall: 'memory',
    forget: 'memory',
    procedures: 'memory',
    learn_procedure: 'memory',
    // Desktop: real mouse/keyboard on this computer's apps.
    list_windows: 'desktop',
    open_app: 'desktop',
    read_screen: 'desktop',
    screenshot: 'desktop',
    zoom: 'desktop',
    read_text: 'desktop',
    click: 'desktop',
    type_text: 'desktop',
    press_keys: 'desktop',
    scroll: 'desktop',
    drag: 'desktop',
    arrange_windows: 'desktop',
    do_steps: 'desktop',
    wait_for: 'desktop',
    solve_captcha: 'desktop',
    hover: 'desktop',
    mouse_button: 'desktop',
    hold_key: 'desktop',
    read_clipboard: 'desktop',
    // Cloud sandboxes: the same hands, on a computer of the agent's own.
    ...Object.fromEntries(spaceyardTools.NAMES.map(name => [name, 'desktop'])),
    // Inventory: hosts, keys, proxies, snippets, files, folders, agents.
    list_hosts: 'inventory',
    list_snippets: 'inventory',
    read_snippet: 'inventory',
    list_inventory: 'inventory',
    save_snippet: 'inventory',
    save_host: 'inventory',
    save_proxy: 'inventory',
    save_key: 'inventory',
    save_folder: 'inventory',
    delete_inventory_item: 'inventory',
    list_files: 'inventory',
    read_inventory_file: 'inventory',
    save_inventory_file: 'inventory',
    update_inventory_file: 'inventory',
    send_inventory_file: 'inventory',
    delete_inventory_file: 'inventory',
    list_agents: 'inventory',
    // Automation: background tasks and scheduled jobs, and telling the
    // user's chat app what one of them found.
    start_task: 'automation',
    create_task: 'automation',
    create_plan: 'automation',
    list_tasks: 'automation',
    read_task: 'automation',
    comment_task: 'automation',
    update_task: 'automation',
    message_user: 'automation',
    send_file_to_user: 'automation',
    list_job_templates: 'automation',
    schedule_job: 'automation',
    list_jobs: 'automation',
    update_job: 'automation',
    // Collaboration: other conversations, subagents, history search.
    delegate: 'collaboration',
    fan_out: 'collaboration',
    list_devices: 'collaboration',
    run_on_device: 'collaboration',
    new_conversation: 'collaboration',
    branch_conversation: 'collaboration',
    open_conversation: 'collaboration',
    message_conversation: 'collaboration',
    check_conversations: 'collaboration',
    search_conversations: 'collaboration',
    read_conversation: 'collaboration',
    // Integrations: secrets, MCP servers, and code execution sandboxes.
    save_secret: 'integrations',
    list_secrets: 'integrations',
    delete_secret: 'integrations',
    list_mcp_library: 'integrations',
    save_mcp_server: 'integrations',
    ...Object.fromEntries(microsandboxTools.NAMES.map(name => [name, 'integrations'])),
    ...Object.fromEntries(judge0Tools.NAMES.map(name => [name, 'integrations'])),
    ...Object.fromEntries(wasmerTools.NAMES.map(name => [name, 'integrations'])),
};

const bundleOf = (toolName) => BUNDLE_OF[toolName] || 'core';

/** The tools that read and change the maps of procedures: offered only while those are switched on. */
const PROCEDURE_TOOLS = new Set(['procedures', 'learn_procedure']);

/** The tools that start, stop and choose a cloud sandbox: offered only while sandboxes are switched on. */
const SANDBOX_TOOLS = new Set(spaceyardTools.NAMES);

/** Microsandbox tools: offered only while Microsandbox is switched on. */
const MICROSANDBOX_TOOLS = new Set(microsandboxTools.NAMES);

/** Judge0 tools: offered only while Judge0 is switched on. */
const JUDGE0_TOOLS = new Set(judge0Tools.NAMES);

/** Wasmer tools: offered only while Wasmer is switched on. */
const WASMER_TOOLS = new Set(wasmerTools.NAMES);

/**
 * Whether one bundle's toggle is on. Missing or malformed reads as on, so
 * an older config without toolBundles keeps everything it always had.
 */
const bundleOn = (settings, bundleId) => {
    if (bundleId === 'core') return true;
    const bundles = settings?.toolBundles;
    if (!bundles || typeof bundles !== 'object') return true;
    if (!(bundleId in bundles)) return true;
    return bundles[bundleId] !== false;
};

/**
 * The tools one settings object offers the model. Applies bundle toggles
 * first, then the existing per-area switches (allowLocalTools, computerUse,
 * memory) where they overlap.
 */
/**
 * Convert an OpenAI JSON Schema node into a Zod schema so remote Acestes Cloud
 * tool definitions can be served natively through mcp-host and claude-code.
 */
function jsonSchemaNodeToZod(node) {
    if (!node || typeof node !== 'object') return z.any();
    let schema;
    if (Array.isArray(node.enum) && node.enum.length > 0 && node.enum.every(v => typeof v === 'string')) {
        schema = z.enum(node.enum);
    } else {
        switch (node.type) {
            case 'string':
                schema = z.string();
                break;
            case 'number':
            case 'integer':
                schema = z.number();
                break;
            case 'boolean':
                schema = z.boolean();
                break;
            case 'array':
                schema = z.array(jsonSchemaNodeToZod(node.items));
                break;
            case 'object': {
                const props = node.properties && typeof node.properties === 'object' ? node.properties : null;
                if (props && Object.keys(props).length > 0) {
                    const req = new Set(Array.isArray(node.required) ? node.required : []);
                    const shape = {};
                    for (const [k, v] of Object.entries(props)) {
                        const child = jsonSchemaNodeToZod(v);
                        shape[k] = req.has(k) ? child : child.optional();
                    }
                    schema = z.object(shape).passthrough();
                } else {
                    schema = z.record(z.string(), z.any());
                }
                break;
            }
            default:
                schema = z.any();
                break;
        }
    }
    if (typeof node.description === 'string' && node.description.trim() && typeof schema.describe === 'function') {
        schema = schema.describe(node.description.trim());
    }
    return schema;
}

function buildCloudToolDefinitions(rawTools) {
    if (!Array.isArray(rawTools)) return [];
    const out = [];
    for (const item of rawTools) {
        const fn = item?.function && typeof item.function === 'object' ? item.function : item;
        const name = String(fn?.name || '').trim();
        if (!name) continue;
        const description = String(fn?.description || '').trim() || name;
        const params = fn?.parameters && typeof fn.parameters === 'object' ? fn.parameters : {};
        const props = params.properties && typeof params.properties === 'object' ? params.properties : {};
        const req = new Set(Array.isArray(params.required) ? params.required : []);
        const shape = {};
        for (const [key, propSchema] of Object.entries(props)) {
            const zodProp = jsonSchemaNodeToZod(propSchema);
            shape[key] = req.has(key) ? zodProp : zodProp.optional();
        }
        out.push({
            name,
            title: name,
            description,
            shape,
            handler: async () => ({ text: `${name} requires an active Acestes Cloud bridge.`, isError: true }),
        });
    }
    return out;
}

function visibleTools(settings) {
    if (Array.isArray(settings?.cloudTools) && settings.cloudTools.length > 0) {
        return settings.cloudTools;
    }
    return TOOLS.filter((tool) => {
        const bundle = bundleOf(tool.name);
        if (!bundleOn(settings, bundle)) return false;
        if (bundle === 'workspace' && settings?.allowLocalTools === false) return false;
        if (bundle === 'memory' && settings?.memory === false) return false;
        if (PROCEDURE_TOOLS.has(tool.name) && settings?.procedures === false) return false;
        // Desktop bundle is computer tools: offered while computer use is on
        // here, or cloud sandboxes are, since a sandbox is worked with the
        // same tools. computer.js and spaceyard.js refuse them too, but
        // leaving the definitions out saves the tokens. The sandbox tools
        // themselves only while sandboxes are on.
        if (bundle === 'desktop' && settings) {
            if (SANDBOX_TOOLS.has(tool.name)) return Boolean(settings.spaceyard);
            if ('computerUse' in settings && !settings.computerUse && !settings.spaceyard) return false;
        }
        if (MICROSANDBOX_TOOLS.has(tool.name)) return Boolean(settings?.microsandbox);
        if (JUDGE0_TOOLS.has(tool.name)) return Boolean(settings?.judge0);
        if (WASMER_TOOLS.has(tool.name)) return Boolean(settings?.wasmer);
        return true;
    });
}

/**
 * The latest picture a tool handed the model, by conversation: a screenshot,
 * a zoom. What `send_file_to_user` sends with `screenshot`, so a picture the
 * agent has just looked at reaches the user's phone without the agent having
 * to find where its runtime spilled it to disk. Only the newest is kept, and
 * only for the most recent conversations.
 */
const lastPictures = new Map();
const MAX_KEPT_PICTURES = 40;

function keepPicture(conversationId, result) {
    if (!conversationId || !Array.isArray(result?.images)) return;
    const image = [...result.images].reverse().find(item => item?.data);
    if (!image) return;
    lastPictures.delete(conversationId);
    lastPictures.set(conversationId, { data: image.data, mediaType: image.mediaType || 'image/png', at: Date.now() });
    while (lastPictures.size > MAX_KEPT_PICTURES) lastPictures.delete(lastPictures.keys().next().value);
}

/** The most `send_file_to_user` reads: what Telegram takes from a bot as a document. */
const MAX_SEND_BYTES = 50 * 1024 * 1024;

const MEDIA_TYPES = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
    '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.zip': 'application/zip', '.json': 'application/json',
    '.txt': 'text/plain', '.log': 'text/plain', '.md': 'text/markdown', '.csv': 'text/csv', '.html': 'text/html',
    '.mp4': 'video/mp4', '.webm': 'video/webm',
};

const PICTURE_EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

/**
 * The file on this computer `send_file_to_user` may send, or why not: one
 * inside the granted folders (a container's mounts, mapped back to the
 * host), or in the temp folder, where a picture cropped or joined for the
 * user usually lands. Wider than read_local_file by that one folder, since
 * the file goes nowhere but the account the user paired.
 */
function sendablePath(ctx, target) {
    const raw = String(target || '').trim();
    if (!raw) return { error: 'A path is needed.' };
    if (ctx?.sandbox?.execution === 'container') {
        const checked = sandbox.containerPath(ctx.sandbox, raw);
        if (checked.error) return { error: checked.error };
        if (!checked.mount) {
            return { error: `"${checked.path}" is in the container's own space. Save it into one of the mounted folders under /workspace first.` };
        }
        const inside = path.posix.relative(checked.mount.container, checked.path);
        return { path: path.join(checked.mount.host, ...inside.split('/').filter(Boolean)) };
    }
    if (path.isAbsolute(raw) && sandbox.within(os.tmpdir(), raw)) return { path: path.resolve(raw) };
    const grant = sandbox.grantFor(ctx?.sandbox, raw);
    if (grant.error) return { error: `${grant.error} The temp folder (${os.tmpdir()}) is fine too.` };
    return { path: grant.path };
}

/**
 * Run a tool, with the hooks around it.
 *
 * The one place every provider hands a call to a handler, so the hooks the
 * user wrote for the agent run for every runtime. A pre-tool hook may block
 * the call, and its reason is what the model reads; a post-tool hook only
 * observes. Hooks are the conversation's to supply, through `ctx.hooks`; a
 * context without them (a test, a tool run from the page) is the plain call.
 */
async function invoke(definition, input, ctx) {
    // A model lent to another computer of the fleet (fleet/brain.js): the
    // call goes back to the computer the conversation is on, which checks it
    // against its own settings and runs it there. Nothing of ours runs here.
    if (typeof ctx?.forwardTool === 'function') return ctx.forwardTool(definition.name, input);
    // A bundle switched off after the session started: the model may still
    // hold the definition from an earlier turn. Refuse plainly rather than
    // running, so every provider stays consistent with what it was offered.
    const bundle = bundleOf(definition.name);
    if (bundle !== 'core' && !bundleOn(ctx?.settings, bundle)) {
        return { text: `The ${bundle} tool bundle is switched off in Settings, so ${definition.name} is not available. Switch it on to use it.`, isError: true };
    }
    const hooks = typeof ctx?.hooks === 'function' ? ctx.hooks : null;
    if (hooks) {
        const before = await hooks('pre-tool', { tool: definition.name, input });
        if (before?.blocked) {
            return { text: before.message || `A hook blocked ${definition.name}.`, isError: true };
        }
    }
    const result = await definition.handler(input, ctx);
    keepPicture(ctx?.conversationId, result);
    if (hooks) {
        await hooks('post-tool', {
            tool: definition.name,
            input,
            output: String(result?.text ?? '').slice(0, 20000),
            isError: Boolean(result?.isError),
        });
    }
    return withSteer(withProcedures(result, ctx, bundle), ctx);
}

/**
 * The agent's map of the app it is working in, around where it now is, on
 * the back of the computer tool result that put it there (see `observe` and
 * `take` in procedures.js). Sent with the result, not as a turn of its own,
 * for the reason a steer is: every runtime hands its calls to `invoke`, so
 * this reaches the model whichever one is answering, and costs no extra turn.
 */
function withProcedures(result, ctx, bundle) {
    if (bundle !== 'desktop' || !ctx?.conversationId || proceduresOff(ctx)) return result;
    const map = procedures.take(ctx.conversationId);
    if (!map) return result;
    const text = String(result?.text ?? '');
    return { ...(result || {}), text: text ? `${text}\n\n${map}` : map };
}

/**
 * What the user said while the agent worked, on the back of the result it
 * reads next. A spoken steer during computer use (see `steer` in index.js)
 * waits here rather than stopping the turn: every runtime hands its calls to
 * `invoke`, so the next one of ours carries it to the model, whichever
 * runtime is answering, without the turn being interrupted and sent again.
 */
function withSteer(result, ctx) {
    const said = typeof ctx?.takeSteer === 'function' ? ctx.takeSteer() : '';
    if (!said) return result;
    const text = String(result?.text ?? '');
    return { ...(result || {}), text: text ? `${text}\n\n${said}` : said };
}

/**
 * The input fields that are secrets, and a copy of an input with them masked.
 *
 * The inventory tools take a password or a key so the agent can save a host
 * it was just told about. The call that carries one is also an event: it is
 * drawn on the approval card, kept in the conversation's log, written to the
 * history file and summarised into the activity log. None of those should
 * hold the secret, so it is masked once, where an event enters the
 * conversation, and the handler is the only thing that sees the real value.
 */
const SECRET_FIELDS = ['password', 'privateKey', 'passphrase', 'secret'];

/** A wait in milliseconds, from a number that may have been meant as seconds. */
function millis(value) {
    const given = Number(value) || 0;
    if (given <= 0) return local.DEFAULT_TIMEOUT;
    return given < 1000 ? given * 1000 : given;
}

function redactInput(input) {
    if (!input || typeof input !== 'object') return input;
    let masked = input;
    for (const field of SECRET_FIELDS) {
        if (typeof input[field] !== 'string' || !input[field]) continue;
        if (masked === input) masked = { ...input };
        masked[field] = '••••';
    }
    return masked;
}

/* ------------------------------------------------------------------ *
 * Blocked commands
 *
 * What this is, and what it is not.
 *
 * It is a guardrail. It catches the destructive command that arrives by
 * accident: a model that misread the question, a suggestion copied out of a
 * log, a plausible-looking answer to "clear some space". That is the common
 * case by a wide margin, and refusing it outright is worth doing.
 *
 * It is not a security boundary, and it must never be treated as one. A shell
 * has unlimited ways to spell the same command, and anything that can write a
 * script can sidestep any list of words: `bash -c "$(echo cm0gLXJmIC8K |
 * base64 -d)"` is not going to be caught here and neither is the next one.
 * The control that actually stands between a compromised server and a bad
 * command is the approval card, which is why nothing about this list loosens
 * anything above it.
 *
 * So the matching below is written to be hard to trip over by accident rather
 * than impossible to evade: it reads through the quoting, the wrappers, the
 * flag spellings and the chaining that show up in ordinary commands, and it
 * errs towards refusing when a string is ambiguous.
 * ------------------------------------------------------------------ */

/**
 * Words that stand in front of the command that actually runs.
 *
 * Seeing one is what lets `sudo rm -rf /` be read as the `rm` it is, rather
 * than as a command called `sudo` that no rule mentions. See `readingsOf`.
 */
const WRAPPERS = new Set([
    'sudo', 'doas', 'env', 'nice', 'ionice', 'nohup', 'time', 'timeout',
    'command', 'builtin', 'exec', 'xargs', 'stdbuf', 'setsid', 'strace',
]);

/**
 * Long flags that mean the same as a short letter, so `--recursive --force`
 * is not a way around a rule written `-rf`.
 *
 * Deliberately short. These are the spellings that matter for the commands
 * anyone actually blocks; a general table would be one per program and would
 * still be incomplete.
 */
const LONG_FLAGS = {
    recursive: 'r',
    force: 'f',
    all: 'a',
    verbose: 'v',
};

/** Anything that can end one command and begin another, or nest one inside. */
const SEPARATORS = /[;&|\n\r`(){}<>]/g;

/** The last path segment, so `/bin/rm` and `rm` are the same command. */
const commandName = (token) => token.split(/[/\\]/).pop();

/**
 * Drop the quoting that lets one word be written as several.
 *
 * `r''m`, `"rm"` and `r\m` are all `rm` to a shell, and a rule that missed
 * that would be a rule that only stops the careless spelling.
 */
const unquote = (text) => text.replace(/['"]/g, '').replace(/\\(.)/g, '$1');

/**
 * Split a command line into the individual commands it runs.
 *
 * Substitutions and subshells are cut at their brackets rather than parsed, so
 * the command inside `$(...)` is checked as its own segment. That over-splits
 * a string with a stray bracket in it, which costs an occasional false refusal
 * and never a missed one. For a list whose whole job is to say no, that is the
 * direction to be wrong in.
 */
function segmentsOf(command) {
    return unquote(String(command ?? '').toLowerCase())
        .replace(SEPARATORS, '\n')
        .split('\n')
        .map(part => part.trim().replace(/\s+/g, ' '))
        .filter(Boolean);
}

/**
 * Read a command starting at one token: what is being run, which flags it
 * carries, and its remaining arguments.
 *
 * Flags are gathered as a set of letters, so `-rf`, `-fr` and `-r -f` are one
 * answer and the order they were typed in stops mattering.
 */
function parseFrom(tokens, position) {
    const flags = new Set();
    const positionals = [];

    for (const token of tokens.slice(position + 1)) {
        if (token.startsWith('--') && token.length > 2) {
            const short = LONG_FLAGS[token.slice(2).split('=')[0]];
            if (short) flags.add(short);
        } else if (token.startsWith('-') && token.length > 1) {
            for (const letter of token.slice(1)) flags.add(letter);
        } else {
            positionals.push(token);
        }
    }

    return { name: commandName(tokens[position]), flags, positionals };
}

/**
 * Every reading of a segment that could be the command it runs.
 *
 * Usually there is one, and it is the first word. A wrapper is what makes a
 * second reading possible, and the reason this is a list rather than a single
 * parse: `sudo -u root rm -rf /` cannot be read by walking past the wrapper's
 * flags, because `-u` takes a value and knowing which flags do that means
 * knowing every wrapper's option table. So once a wrapper has been seen, every
 * later word is offered as a candidate and the rules decide.
 *
 * That permission is deliberately not granted without one. If any word could
 * be the command, a rule naming `ls` would fire on `cat ls`, and a list that
 * refuses things nobody asked it to is a list people turn off.
 */
function readingsOf(segment) {
    const tokens = String(segment).split(' ').filter(Boolean);
    const readings = [];

    // `FOO=bar cmd` sets a variable for one command; the command is what
    // follows it.
    let start = 0;
    while (start < tokens.length && /^[a-z_][a-z0-9_]*=/.test(tokens[start])) start += 1;

    let sawWrapper = false;
    for (let position = start; position < tokens.length; position += 1) {
        const token = tokens[position];
        if (token.startsWith('-')) continue;

        readings.push(parseFrom(tokens, position));

        if (WRAPPERS.has(commandName(token))) sawWrapper = true;
        else if (!sawWrapper) break;
    }

    return readings;
}

/**
 * Whether one command matches one rule.
 *
 * The rule's flags must all be present, and its words must lead the command's
 * own. So `rm -rf` catches `rm -rf /var`, `rm -fr /var` and `rm -r -f /var`,
 * while `rm -r /var` is left to the ordinary approval path: it is not what the
 * rule named, and silently widening a rule is how a block list ends up
 * refusing things nobody asked it to.
 */
function matchesRule(command, rule) {
    if (command.name !== rule.name) return false;
    for (const flag of rule.flags) {
        if (!command.flags.has(flag)) return false;
    }
    return rule.positionals.every((word, position) => command.positionals[position] === word);
}

/** The text a tool call would put on a server, or '' for one that runs nothing. */
function commandTextFor(toolName, input) {
    if (toolName === 'run_command') return String(input?.command ?? '');
    // Typing into the terminal reaches the same shell by another door. A list
    // that only covered run_command would be one tool call away from useless.
    if (toolName === 'send_input') return String(input?.text ?? '');
    // A shell on this computer is still a shell. What is blocked on a server
    // is blocked here too, container or not.
    if (toolName === 'run_local_command') return String(input?.command ?? '');
    // A watched command runs again and again, wherever it runs.
    if (toolName === 'watch_metric') return String(input?.command ?? '');
    // And a cloud sandbox's shell is a shell too.
    if (toolName === 'sandbox_command') return String(input?.command ?? '');
    // Opening an app is starting a program, which is a command by any name.
    if (toolName === 'open_app') return [input?.app, input?.args].filter(Boolean).join(' ');
    return '';
}

/**
 * The blocked rule a call trips, or '' when it trips none.
 *
 * Returns the rule rather than a boolean so the refusal can quote the line the
 * user wrote, which is the difference between "no" and "no, because of this,
 * which you can change here".
 */
function blockedReason(toolName, input, settings) {
    const rules = Array.isArray(settings?.blockedCommands) ? settings.blockedCommands : [];
    if (rules.length === 0) return '';

    const text = commandTextFor(toolName, input);
    if (!text.trim()) return '';

    const segments = segmentsOf(text);

    for (const raw of rules) {
        // A rule is taken literally, from its first word: it is what someone
        // typed into a settings box, not something a shell handed us. That is
        // also what lets a wrapper be blocked by name, since `sudo` as a rule
        // has to mean the command `sudo`.
        const tokens = unquote(String(raw).toLowerCase()).trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
        if (tokens.length === 0) continue;
        const rule = parseFrom(tokens, 0);

        for (const segment of segments) {
            if (readingsOf(segment).some(reading => matchesRule(reading, rule))) return raw;
        }
    }

    return '';
}

/** What the model is told, phrased so its next move is not to try again. */
const blockedMessage = (rule) =>
    `Refused: "${rule}" is on the blocked command list in this app's assistant settings, `
    + 'so it cannot be run here and there is no approval that would let it through. '
    + 'Do not try to reach the same result another way. Tell the user what you wanted to run '
    + 'and why, and let them run it themselves or change the list in Settings.';

/**
 * The runtimes' own tools that only look, across the three naming
 * conventions: Claude Code's `Read`, OpenCode's `read`, Grok's `read_file`.
 * Compared in lower case with the underscores kept.
 */
const NATIVE_READS = new Set([
    'read', 'read_file', 'view_file', 'glob', 'grep', 'grep_search', 'find_by_name', 'ls', 'list', 'list_dir', 'list_directory',
    'notebookread', 'bashoutput', 'get_command_or_subagent_output',
    // `search_tool` stays a read: the name does not say web, and guessing
    // wrong here would put a card in front of every local file search.
    // Anything that does say web is in NATIVE_WEB below and always asks.
    'search_tool',
    'todowrite', 'todoread', 'todo_write', 'update_steps', 'task', 'exitplanmode',
    // Handing work to a subagent, or checking on one, touches nothing by
    // itself: each call the subagent makes is asked about on its own.
    'agent', 'taskoutput', 'taskstop',
]);

/**
 * The runtimes' own tools that reach the web. Kept apart from the reads on
 * purpose: under "Workspace only" a web call is an outside action, so it
 * stops for a card even though looking something up changes nothing local.
 */
const NATIVE_WEB = new Set(['webfetch', 'web_fetch', 'websearch', 'web_search']);

/**
 * An MCP tool that reaches the web, by its bare name: the Fetch server's
 * `fetch`, a `web_search`, a `webfetch`. Anything else keeps the verdict
 * the read-name pattern gives it.
 */
const WEB_TOOL_NAME = /(^|_)web(_|$)|(^|_)fetch(_|$)|webfetch|websearch/;

/** The runtimes' own shells, which are judged by the allow list like any command. */
const NATIVE_SHELLS = new Set(['bash', 'run_terminal_command', 'shell']);

/** An MCP tool whose name says it only looks: `browser_snapshot`, `list_issues`, `get_page`. */
const READ_NAME = /^(list|get|read|search|find|fetch|query|describe|show|check|health)[_a-z0-9]*$|^browser_(snapshot|take_screenshot|console_messages|network_requests?|find|tabs)$|^healthcheck$/;

/** The bare tool of an MCP name, however the runtime spells the prefix. */
function bareMcpName(toolName) {
    const doubled = toolName.lastIndexOf('__');
    if (toolName.startsWith('mcp__') && doubled > 0) return toolName.slice(doubled + 2);
    return '';
}

/**
 * Whether the settings carry a workspace to judge against: the agent's
 * granted folders, which ride along on the settings every provider runs
 * with. Plain objects in tests have none, and with none there is nothing
 * to be inside of, so the workspace rules below stay quiet and the older
 * read/write answer stands.
 */
function hasWorkspace(settings) {
    return Boolean(settings?.sandbox) && Array.isArray(settings.sandbox.folders);
}

/**
 * Whether the fence would let this local target through for the mode.
 *
 * Asked the same question the handler will ask, so the card and the run
 * cannot disagree: inside the granted folders (or the agent's scratch
 * space in a container) a call runs free, outside them it stops for a
 * person. An approval can never widen the fence: the handler checks again,
 * and outside stays refused with directions to the sandbox settings.
 */
function workspaceAllows(settings, target, mode) {
    const sb = settings?.sandbox;
    if (!sb || !Array.isArray(sb.folders)) return false;
    const text = String(target ?? '').trim();
    if (sb.execution === 'container') {
        // Unnamed is the scratch root itself, which is the agent's own.
        return !sandbox.containerPath(sb, text || sandbox.WORKSPACE, mode).error;
    }
    if (!text) {
        // Unnamed is the first granted folder: that is where local.run
        // starts a command with no cwd of its own.
        if (!sb.folders.length) return false;
        return !sandbox.grantFor(sb, sb.folders[0].path, mode).error;
    }
    return !sandbox.grantFor(sb, text, mode).error;
}

/**
 * Whether the command allow list is still the shipped one or wider.
 *
 * The workspace extension to `run_local_command` below is an extension of
 * the shipped list, not an override of the user's: someone who narrowed
 * the list, or a job running on its own list, keeps exactly the containment
 * they asked for, and a simple command outside that list still stops.
 */
function allowlistIntact(settings) {
    const list = Array.isArray(settings?.autoApproveCommands) ? settings.autoApproveCommands : [];
    return DEFAULTS.autoApproveCommands.every(entry => list.includes(entry));
}

/**
 * Input fields that carry a filesystem path, however a runtime spells the
 * key. `command` is deliberately absent: shell text is judged as a command,
 * never as a path, and `old`/`new`/`pattern` are absent because matched
 * text that merely looks like a path must not pass a file gate.
 */
const NATIVE_PATH_KEYS = new Set([
    'file_path', 'filepath', 'filePath', 'path', 'Path', 'filename',
    'fileName', 'file', 'TargetFile', 'AbsolutePath', 'directory', 'DirectoryPath',
    'SearchPath', 'SearchDirectory', 'dir', 'folder', 'cwd',
    'working_directory', 'workingDirectory',
]);

/**
 * The absolute paths a native tool call names, or []. Only absolute: a
 * relative path is relative to a working directory this gate cannot see,
 * so it proves nothing and the call is asked about like any other unknown.
 */
function nativeAbsolutePaths(input) {
    if (!input || typeof input !== 'object') return [];
    const out = [];
    for (const [key, value] of Object.entries(input)) {
        if (!NATIVE_PATH_KEYS.has(key) && !NATIVE_PATH_KEYS.has(key.toLowerCase())) continue;
        const values = Array.isArray(value) ? value : [value];
        for (const candidate of values) {
            if (typeof candidate === 'string' && candidate.trim() && path.isAbsolute(candidate.trim())) {
                out.push(candidate.trim());
            }
        }
    }
    return out;
}

/**
 * Whether one of the runtime's own tools can go ahead without asking.
 *
 * The approval mode is the user's answer for the whole agent, and it has to
 * mean the same thing whoever is holding the keyboard: their tools or ours,
 * this runtime or the next. Nothing waits under "never" or "full", everything waits
 * under "always", and under "Workspace only" the project runs free while
 * the outside asks: a file write whose every named path sits in a granted
 * folder for writing goes ahead, a web call always stops, and the runtime's
 * shell is judged by the same allow list as a command on a server.
 *
 * Reads stay free wherever they run: a runtime's own reads touch its own
 * area, and the project is reached through the app's fenced tools. A name
 * this does not recognise is a change, and a change asks. That is the
 * case that matters: a runtime grows a tool, nobody revisits this, and the
 * safe answer is the one that puts a card in front of a person.
 */
function nativeAutoApproved(toolName, input, settings) {
    if (sandbox.unattended(settings)) return true;
    if (settings.approval === 'always') return false;

    const name = String(toolName || '').toLowerCase();
    if (NATIVE_WEB.has(name)) return false;
    if (NATIVE_READS.has(name)) return true;
    if (NATIVE_SHELLS.has(name)) {
        return isAutoApproved('run_command', { command: input?.command ?? input?.cmd ?? '' }, settings);
    }
    const bare = bareMcpName(String(toolName || ''));
    if (bare) {
        const flat = bare.toLowerCase();
        if (WEB_TOOL_NAME.test(flat)) return false;
        return READ_NAME.test(flat);
    }
    // Never in a read-only run: the card would refuse it outright, so
    // waving it through here would run what the run promised not to touch.
    if (!settings.readOnlyRun) {
        const paths = nativeAbsolutePaths(input);
        if (paths.length > 0 && paths.every(candidate => workspaceAllows(settings, candidate, 'write'))) return true;
    }
    return false;
}

/**
 * Whether a call can go ahead without asking, under the current policy.
 *
 * A tool the catalog does not know is never auto-approved. That is the case
 * that matters: it is what happens when a tool is added and this function is
 * not revisited, and the safe answer is to ask.
 */
/**
 * Whether running this tool leaves the app exactly as it found it.
 *
 * Not the same question as `readOnly`, which has always meant "safe to run
 * without asking". They agree on every tool but `save_secret`, which is waved
 * through on purpose and still writes to the keychain. A run told to look and
 * not touch is asking this question, not that one.
 */
function changesNothing(toolName) {
    const tool = BY_NAME.get(toolName);
    return Boolean(tool?.readOnly && !tool.writes);
}

function isAutoApproved(toolName, input, settings) {
    // Before the approval mode, not after it. A blocked command is refused
    // rather than approved, so it must never come back from here as "run it",
    // and `never ask` is exactly the setting under which that would happen.
    if (blockedReason(toolName, input, settings)) return false;

    if (sandbox.unattended(settings)) return true;
    if (settings.approval === 'always') return false;

    const tool = BY_NAME.get(toolName);
    if (!tool) return false;
    // In a read-only run the waved-through writes stop being waved through.
    // Refusing here rather than running sends them to requestApproval, which
    // is where a read-only run turns a write down and says why.
    if (tool.readOnly) return !(settings.readOnlyRun && tool.writes);

    // A command whose leading words are on the safe list is a read wearing a
    // shell's clothing, and making someone approve `ls` teaches them to
    // approve without looking.
    if (toolName === 'run_command') {
        const command = String(input?.command || '').trim().toLowerCase();
        // Anything chained, redirected or carried onto a second line is judged
        // as a whole rather than by its first word, because `ls; rm -rf /` and
        // `ls -la\nrm -rf /` both start with `ls`.
        //
        // The line breaks are not an afterthought to the list. A newline ends a
        // command exactly as `;` does, so a payload whose first line is `ls`
        // would otherwise be approved in full and run in full; and a carriage
        // return is Enter to the PTY that the terminal path types into, which
        // is the default place a command goes.
        if (/[;&|><`$(\n\r]/.test(command)) return false;
        return settings.autoApproveCommands.some(prefix => (
            command === prefix || command.startsWith(`${prefix} `)
        ));
    }

    // A command on this computer, under "Workspace only": a simple one
    // whose working directory is inside the granted folders runs free, which
    // is what makes `npm test` in the project need no card. Anything the
    // shell could carry elsewhere (a pipe, a redirect, a second command)
    // still stops, an allow-listed command outside the folders still stops,
    // and a narrowed allow list is respected as written: the workspace rule
    // extends the shipped list, it never overrides someone's narrowing.
    if (toolName === 'run_local_command') {
        const command = String(input?.command || '').trim().toLowerCase();
        if (/[;&|><`$(\n\r]/.test(command)) return false;
        const list = Array.isArray(settings?.autoApproveCommands) ? settings.autoApproveCommands : [];
        const allowlisted = list.some(prefix => (
            command === prefix || command.startsWith(`${prefix} `)
        ));
        if (allowlisted && (!hasWorkspace(settings) || workspaceAllows(settings, input?.cwd, 'read'))) return true;
        if (allowlisted) return false;
        // Never in a read-only run, for the same reason as native writes
        // above: this branch can free a command that changes things.
        if (!settings.readOnlyRun && allowlistIntact(settings) && workspaceAllows(settings, input?.cwd, 'read')) return true;
        return false;
    }

    // A watched command is judged as the command it is, by the rule for
    // where it runs: what the allow list waves through once it waves
    // through on repeat (`cat /proc/loadavg`), and `ping` asks, as it would.
    if (toolName === 'watch_metric') {
        return isAutoApproved(
            input?.local ? 'run_local_command' : 'run_command',
            { command: input?.command ?? '', cwd: input?.cwd },
            settings,
        );
    }

    // A local write, under "Workspace only": inside a folder granted for
    // writing it runs free, outside it stops for a card. The card cannot
    // widen the fence, which the handler checks again; an approval out
    // there ends in the grant message, pointing at the sandbox settings.
    if (toolName === 'write_local_file' || toolName === 'edit_local_file') {
        if (settings.readOnlyRun) return false;
        return workspaceAllows(settings, input?.path, 'write');
    }

    return false;
}

module.exports = {
    TOOLS,
    BY_NAME,
    BUNDLES,
    BUNDLE_OF,
    bundleOf,
    bundleOn,
    visibleTools,
    buildCloudToolDefinitions,
    invoke,
    contentOf,
    SECRET_FIELDS,
    redactInput,
    isAutoApproved,
    changesNothing,
    nativeAutoApproved,
    blockedReason,
    blockedMessage,
    resolveSession,
    sessionInScope,
    ownedElsewhere,
    hostInScope,
    publicHost,
};
