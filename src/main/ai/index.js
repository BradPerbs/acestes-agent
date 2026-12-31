const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const agents = require('../agents');
const groups = require('../groups');
const groupChat = require('./group-chat');
const accounts = require('./accounts');
const limits = require('./limits');
const memory = require('./memory');
const memoryTidy = require('./memory-tidy');
const procedures = require('./procedures');
const procedureRefine = require('./procedure-refine');
const prompt = require('./prompt');
// Lazy proxy so ./tools (~90 Zod schemas, ~22 MB RSS) stays unloaded until a
// conversation actually starts or invokes/redacts a tool.
let catalogModule = null;
const loadCatalog = () => (catalogModule || (catalogModule = require('./tools')));
const catalog = new Proxy({}, {
    get(_target, prop) { return loadCatalog()[prop]; },
    has(_target, prop) { return prop in loadCatalog(); },
    ownKeys() { return Reflect.ownKeys(loadCatalog()); },
    getOwnPropertyDescriptor(_target, prop) { return Object.getOwnPropertyDescriptor(loadCatalog(), prop); },
});
const secrets = require('./secrets');
const diff = require('./diff');
const checkpoints = require('./checkpoints');
const turnRate = require('./turn-rate');
const sendTiming = require('./send-timing');
const embeddings = require('./embeddings');
const archive = require('./archive');
const searchModule = require('./search');
const titles = require('./titles');
const computer = require('./computer');
const spaceyard = require('./spaceyard');
const microsandbox = require('./microsandbox');
const judge0 = require('./judge0');
const wasmer = require('./wasmer');
const buddy = require('./buddy');
const { readImages } = require('./images');
const { readFiles, fileBlock } = require('./attachments');
const { readMentions, mentionBlock, stripMentions } = require('./mentions');
const skills = require('./skills');
const store = require('../store');
const transcript = require('../transcript');
const activity = require('../activity');
const runs = require('../runs');
const jobs = require('../runs/jobs');
const tasks = require('../runs/tasks');
const scheduler = require('../runs/scheduler');
const failover = require('../failover');
const headless = require('./headless');
const local = require('./local');
const sandboxModule = require('./sandbox');
const workspaceFiles = require('./workspace-files');
const modelMatch = require('./model-match');
const startModel = require('./start-model');
const ssh = require('../ssh');
const localTerminal = require('../local-terminal');
const liveMetrics = require('./live-metrics');
const appPreview = require('./app-preview');

/**
 * The assistant, from the app's point of view.
 *
 * Owns conversations and the two things a conversation needs that a provider
 * cannot do for itself: putting a tool call in front of a person and waiting
 * for an answer, and asking the renderer to do something only it can, like
 * open a tab.
 *
 * Everything the renderer sees is one event stream per conversation. That is
 * also what makes a window reload survivable: the events are kept here, and a
 * panel that comes back asks for them and rebuilds itself. The conversation
 * itself never lived in the window.
 *
 * The same stream is what `archive.js` writes to disk, so it survives the app
 * closing as well as the window. Only the cheap half is kept: a restored
 * conversation has a transcript and the agent's own id for it, and starts its
 * query again on the next message, exactly as a parked one does.
 *
 * Every conversation is kept, whole, for as long as the user wants it: none is
 * dropped for being old or long or for there being many. The one way one goes
 * other than being deleted is the history setting, which is off unless the
 * user chose a period (see `sweepHistory`).
 */

// Loaded on demand per runtime so startup does not pull in every provider SDK
// (Claude, Codex, OpenCode, etc.) when zero tabs are open.
const PROVIDER_PATHS = {
    'acestes-cloud': './providers/acestes-cloud',
    'claude-code': './providers/claude-code',
    'claude-desktop': './providers/claude-desktop',
    codex: './providers/codex',
    cursor: './providers/cursor',
    antigravity: './providers/antigravity',
    muse: './providers/muse',
    opencode: './providers/opencode',
    grok: './providers/grok',
    kimi: './providers/kimi',
    qwen: './providers/qwen',
    vibe: './providers/vibe',
    pi: './providers/pi',
    local: './providers/local',
    openai: './providers/openai',
};
const loadedProviders = Object.create(null);
const PROVIDERS = new Proxy(loadedProviders, {
    get(target, prop) {
        if (typeof prop !== 'string') return target[prop];
        if (prop in target) return target[prop];
        if (!Object.prototype.hasOwnProperty.call(PROVIDER_PATHS, prop)) return undefined;
        target[prop] = require(PROVIDER_PATHS[prop]);
        return target[prop];
    },
    set(target, prop, value) {
        target[prop] = value;
        return true;
    },
    deleteProperty(target, prop) {
        delete target[prop];
        return true;
    },
    has(target, prop) {
        return (prop in target) || Object.prototype.hasOwnProperty.call(PROVIDER_PATHS, prop);
    },
    ownKeys(target) {
        return [...new Set([...Object.keys(PROVIDER_PATHS), ...Object.keys(target)])];
    },
    getOwnPropertyDescriptor(target, prop) {
        if ((prop in target) || Object.prototype.hasOwnProperty.call(PROVIDER_PATHS, prop)) {
            return { enumerable: true, configurable: true, value: this.get(target, prop) };
        }
        return undefined;
    },
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** How often the history setting is applied again while the app stays open. */
const HISTORY_SWEEP_INTERVAL = 6 * 60 * 60 * 1000;

/** How long a tool call waits for a person before it gives up. */
/**
 * How long an approval card holds a turn before it is answered "no". The
 * tool server keeps the runtime alive for as long as the card is up, so
 * this is only about how long a conversation may sit blocked on one call.
 */
const APPROVAL_TIMEOUT = 45 * 60 * 1000;
/** The same for a turn sent from a chat app, whose answer may come hours later. */
const REMOTE_APPROVAL_TIMEOUT = 12 * 60 * 60 * 1000;
/** How long a question to the user holds the turn before the turn is handed back. */
const QUESTION_WAIT = 15 * 60 * 1000;

/**
 * The same, for a runtime reached over the tool server (`mcp-host`) rather
 * than in this process.
 *
 * Each MCP client has its own per-call timeout:
 * - OpenCode sets a 20s timeout on its MCP server, so park at 12s.
 * - Antigravity (--print-timeout 12h) and Pi (Node fetch 300s headers timeout)
 *   wait minutes, so park at 4 minutes.
 * - Codex, ACP, Grok, Kimi and Muse typically default around 60s, so park at 45s.
 *
 * If any runtime aborts the HTTP request sooner, `signal` parks immediately.
 */
const QUESTION_HOLD_SHORT = 12 * 1000;
const QUESTION_HOLD_MEDIUM = 45 * 1000;
const QUESTION_HOLD_LONG = 4 * 60 * 1000;

function questionWaitMs(conversation, signal) {
    if (!signal) return QUESTION_WAIT;
    const provider = conversation?.provider || (conversation ? effectiveSettings(conversation).provider : '');
    if (provider === 'opencode') return QUESTION_HOLD_SHORT;
    if (provider === 'antigravity' || provider === 'pi') return QUESTION_HOLD_LONG;
    return QUESTION_HOLD_MEDIUM;
}

/** How long the renderer gets to open or close a session. */
const ACTION_TIMEOUT = 90 * 1000;

// conversationId -> conversation
const conversations = new Map();
// requestId -> { resolve, timer }
const pendingApprovals = new Map();
const pendingActions = new Map();
// requestId -> { resolve, timer, conversationId }, for ask_user
const pendingQuestions = new Map();
// requestId -> { conversationId, secret }, for parked ask_user cards waiting on a late click
const parkedQuestions = new Map();

let counter = 0;
let notify = () => {};
// Whether a window is up. Set by ipc; without it the assistant assumes none,
// which is the safe reading: a session is then opened headless rather than
// by asking a window that is not there.
let hasWindow = () => false;
let windowFocused = () => false;
// Where a conversation stands with the person: 'front', 'behind' or ''. See
// `windows.sight`.
let sight = () => '';
// An OS notification, provided by ipc, for a run that finished or stopped
// on a question while nobody was looking at it.
let toast = () => {};

function setWindowProbe(fn, focused, sees) {
    hasWindow = typeof fn === 'function' ? fn : () => false;
    if (typeof focused === 'function') windowFocused = focused;
    if (typeof sees === 'function') sight = sees;
}

/** A conversation and the ones its questions are forwarded up to, nearest first. */
function lineOf(conversation) {
    const line = [];
    for (let at = conversation; at && line.length <= MAX_DELEGATION_DEPTH; at = conversations.get(at.parentId || '')) {
        line.push(at);
    }
    return line;
}

/**
 * Whether nobody is looking at a conversation, and so whether to say so
 * through the OS: no window focused, or its tab behind another. On screen
 * through the chat its questions are forwarded to counts as seen, and one
 * in no tab at all is left to the chat that started it, which is.
 */
function unseen(conversation) {
    if (!hasWindow()) return false;
    if (!windowFocused()) return true;
    const places = lineOf(conversation).map(entry => sight(entry.id));
    return !places.includes('front') && places.includes('behind');
}

/** The chat a notification about a conversation opens: its own tab, or the nearest showing its cards. */
function tabFor(conversation) {
    return (lineOf(conversation).find(entry => sight(entry.id)) || conversation).id;
}

function setToaster(fn) {
    toast = typeof fn === 'function' ? fn : () => {};
}

// Opening conversations as tabs, and whether one is in a tab anywhere.
// Provided by ipc, which knows which window holds what. See `windows.show`.
let openTabs = () => ({ success: false, message: 'No window is open.' });
let inTab = () => false;

function setTabOpener(open, showing) {
    openTabs = typeof open === 'function' ? open : () => ({ success: false, message: 'No window is open.' });
    inTab = typeof showing === 'function' ? showing : () => false;
}

/**
 * How the runtime last reported it was authenticating: a plan, a key, or a
 * third-party provider. Kept at module level rather than per conversation
 * because it describes the machine, not the chat, and the settings page needs
 * to be able to say so without one being open.
 */
let lastAccount = null;

/**
 * What an agent said it can run: `{ provider, rows }`, one row per model, each
 * carrying the effort levels that model actually takes.
 *
 * Keyed by provider, and that is the whole point. This used to be a bare list
 * plus a "forget it" message sent when the agent changed, and the two of them
 * raced: reading a catalog means starting a runtime, which takes seconds, so
 * an answer for the agent you just left could arrive after the switch, and a
 * clearing message could arrive after a fresh answer. Both were seen. Keyed,
 * a list for the wrong agent is not stale data to be cleared in time, it is
 * simply not an answer to the question being asked.
 *
 * One entry per agent rather than one slot, so switching back and forth asks
 * each of them once. A `null` value is an answer too: that agent was asked and
 * publishes nothing.
 */
const modelCatalogs = new Map();

/**
 * When an agent was last asked and had nothing to report, by agent.
 *
 * A `null` in the catalogs above used to be kept for the life of the app,
 * so one read that landed while its runtime was still coming up \u2013 Pi
 * still indexing on a cold start, a binary mid-update \u2013 left its menu
 * section empty until the retry button was found and pressed. A miss is
 * now kept only here, and only briefly: a later ask past the window tries
 * again, while asks inside it answer at once instead of starting the
 * runtime over and over.
 */
const modelMisses = new Map();

/** How long a miss counts before the next ask tries the runtime again. */
const MODEL_MISS_TTL = 2 * 60 * 1000;

/**
 * The in-flight asks, so ten panels opening at once do not start ten of them.
 *
 * One per agent rather than one slot, for the same reason the catalogs are
 * keyed: a panel opening with four agents switched on asks all four at once,
 * and a single slot would have three of them waiting on an answer to somebody
 * else's question.
 */
const modelsPending = new Map();

function setNotifier(fn) {
    notify = fn;
}

/**
 * Listeners on every conversation's events, after they are masked and
 * recorded: what a channel (channels/telegram.js) follows a turn by. Each is
 * given the event and a few facts about the conversation, never the
 * conversation itself, so nothing outside this module can change one.
 * Streaming fragments are left out; the finished blocks carry the same text.
 */
const observers = new Set();

function observe(fn) {
    if (typeof fn !== 'function') return () => {};
    observers.add(fn);
    return () => observers.delete(fn);
}

function tellObservers(conversation, stamped) {
    if (observers.size === 0) return;
    const info = {
        conversationId: conversation.id,
        agentId: conversation.agentId,
        title: conversation.title || '',
        runKind: conversation.runKind || 'interactive',
        jobId: conversation.jobId || '',
        busy: Boolean(conversation.busy),
        remembering: Boolean(conversation.remembering),
    };
    for (const fn of observers) {
        try {
            fn(stamped, info);
        } catch (error) {
            console.error('An event observer failed:', error.message);
        }
    }
}

/**
 * Where `message_user` sends: the paired channel, set by channels/index.js.
 * Without one the tool says there is nowhere to send.
 */
let messenger = null;

function setMessenger(fn) {
    messenger = typeof fn === 'function' ? fn : null;
}

/**
 * Where `send_file_to_user` sends: the chat following the conversation's
 * turn, else the paired channel the user last wrote from. Set by
 * channels/index.js like the messenger.
 */
let fileSender = null;

function setFileSender(fn) {
    fileSender = typeof fn === 'function' ? fn : null;
}

const NO_CHANNEL = 'No channel is paired: the user has not connected Telegram, Discord, Slack or Matrix in Settings, Channels.';

/** A job's run: nobody is at the desk watching it. See JOB_KINDS. */
const UNWATCHED_KINDS = new Set(['scheduled', 'triggered']);
/** The user asking, in so many words, to hear from the agent in a chat app. */
const ASKED_FOR_CHAT = /\b(telegram|discord|slack|matrix)\b|\b(message|text|ping|dm|notify)\s+me\b/i;

/**
 * Why `message_user` may not reach the phone from this conversation, or ''
 * when it may. A job's run may; so may a conversation the user has written
 * to from a chat app, or one where they asked to be messaged there. Anywhere
 * else they are at the desk reading the reply, and a ping on the phone is
 * noise: Claude Code's "the user hasn't heard from you in a while" reminder
 * had the model answer it through this tool, a status line to Telegram every
 * minute of a turn typed at the desk.
 */
function messageUserRefusal(conversation, { file = false } = {}) {
    if (UNWATCHED_KINDS.has(conversation.runKind)) return '';
    const said = (conversation.events || []).filter(event => event?.type === 'user-message');
    if (said.some(event => event.channel)) return '';
    if (said.some(event => ASKED_FOR_CHAT.test(String(event.text || '')))) return '';
    if (file) {
        return 'Not sent: the user is at the desktop app reading this conversation and did not ask for it in a chat app. '
            + 'Give the path in your reply instead.';
    }
    return 'Not sent: the user is at the desktop app reading this conversation and did not ask to be messaged in a chat app. '
        + 'Say it in your reply instead. A reminder that the user has not heard from you is answered with a short sentence '
        + 'in your reply, never with message_user.';
}

/**
 * Conversations that run on another of the user's computers (see
 * src/main/fleet/tasks.js). Here such a conversation is a mirror: it has no
 * runtime of its own, its events arrive from the device doing the work and
 * are recorded like any others, and what the user does in its tab (a
 * message, stop, an answer to a card) is handed to the bridge, which sends
 * it to that device. `conversation.remote` is `{ deviceId, deviceName,
 * conversationId }`, the last being the conversation's id over there.
 */
let remoteBridge = null;

function setRemoteBridge(bridge) {
    remoteBridge = bridge && typeof bridge === 'object' ? bridge : null;
}

/** A conversation standing for one on another device, in the agent's list like the rest. */
function createMirror({ agentId = '', title = '', remote, createdAt = 0, updatedAt = 0, messages = 0 }) {
    const { conversationId } = create({ agentId, scope: 'global' });
    const conversation = conversations.get(conversationId);
    conversation.remote = {
        deviceId: String(remote?.deviceId || ''),
        deviceName: String(remote?.deviceName || ''),
        conversationId: String(remote?.conversationId || ''),
    };
    if (title) {
        conversation.title = secrets.scrub(String(title));
        conversation.titleSource = '';
        emit(conversation, { type: 'title', title: conversation.title });
    }
    // The other device's own times and count, so the list sorts it where it
    // belongs before any of its messages have been fetched.
    if (createdAt) conversation.createdAt = createdAt;
    if (updatedAt) conversation.updatedAt = updatedAt;
    if (messages) conversation.remoteMessages = messages;
    archive.save(conversationId);
    return conversationId;
}

/** A mirror's title, time and size, as the device it runs on last said. */
function updateMirror(conversationId, { title, updatedAt, messages, deviceName } = {}) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation?.remote) return false;
    if (deviceName) conversation.remote.deviceName = String(deviceName);
    if (Number(messages) > 0) conversation.remoteMessages = Number(messages);
    if (title && secrets.scrub(String(title)) !== conversation.title) {
        conversation.title = secrets.scrub(String(title));
        conversation.titleSource = '';
        emit(conversation, { type: 'title', title: conversation.title });
    }
    if (Number(updatedAt) > (conversation.updatedAt || 0)) conversation.updatedAt = Number(updatedAt);
    archive.save(conversationId);
    return true;
}

/** Whether a conversation of this id is held here (run here or mirrored). */
function has(conversationId) {
    hydrate();
    return conversations.has(String(conversationId || ''));
}

const REMOTE_TURN_ENDS = new Set(['result', 'error', 'interrupted']);

/** An event from the device doing the work, recorded in its mirror. */
function ingestRemote(conversationId, event) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation?.remote || !event || typeof event.type !== 'string') return false;
    // The mirror keeps the title it was given here, not the other side's draft.
    if (event.type === 'title') return true;
    if (event.type === 'user-message') conversation.busy = true;
    if (REMOTE_TURN_ENDS.has(event.type)) conversation.busy = false;
    const { at, via, viaTitle, ...rest } = event;
    emit(conversation, rest);
    return true;
}

/** The whole log again, from the device doing the work, after messages were missed. */
function replaceRemoteEvents(conversationId, events, busy = false) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation?.remote || !Array.isArray(events)) return false;
    const kept = events.filter(event => event && event.type !== 'title');
    if (conversation.title) kept.unshift({ type: 'title', title: conversation.title, at: conversation.createdAt });
    conversation.events.splice(0, conversation.events.length, ...kept);
    conversation.busy = Boolean(busy);
    conversation.updatedAt = Date.now();
    archive.save(conversationId);
    notify('ai-history-scrubbed', { conversationId });
    return true;
}

/** The computer a mirror's conversation runs on, by name, or '' for one that runs here. */
function remoteOf(conversationId) {
    hydrate();
    const remote = conversations.get(String(conversationId || ''))?.remote;
    return remote ? (remote.deviceName || 'another computer') : '';
}

/** Open a conversation as a tab beside another, when there is a window. */
function showConversation(conversationId, nearId = '') {
    if (!hasWindow()) return { opened: false };
    const result = openTabs([conversationId], { near: nearId, focus: false });
    return { opened: Boolean(result?.success) };
}

/**
 * The channels a message can arrive through, other than a window. A turn
 * from one of them is marked on the message, and its approval cards wait
 * longer: see `channelTurn` in `send`. It runs in the conversation's own
 * mode, which the chat changes with /mode.
 */
const CHANNEL_LABELS = { telegram: 'Telegram', discord: 'Discord', slack: 'Slack', matrix: 'Matrix' };
const CHANNELS = new Set(Object.keys(CHANNEL_LABELS));
/** The channels whose adapter has `sendFile` for pictures and files (see channels/gateway.js). */
const CHANNELS_WITH_FILES = new Set(['telegram', 'discord']);

function nextId(prefix) {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/* ------------------------------------------------------------------ *
 * Conversations
 * ------------------------------------------------------------------ */

/**
 * Read the stored conversations back, once per run.
 *
 * Lazy rather than done at startup: this needs `app.getPath`, and every path
 * into this module arrives from the renderer, which is long past ready. Every
 * public function that touches the map calls it, so no caller has to remember.
 */
let hydrated = false;
let historyTimer = null;

function hydrate() {
    if (hydrated) return;
    hydrated = true;

    // What the last process left running is closed out before anything can
    // start: an interactive run cannot continue without the person who was
    // driving it, and a tool step that never reported is marked unknown.
    // Scheduled runs will be picked up here instead once there are any.
    try {
        // A job's run is worth resuming as long as its job still exists; the
        // scheduler hands the re-queued ones back to `resumeJobRun`. With
        // failover on, a conversation's turn cut short by the app dying is
        // kept too, and sent on by `resumeInterrupted`.
        runs.recover({
            resumable: run => (run.kind !== 'interactive' && Boolean(run.jobId && jobs.get(run.jobId)))
                || failover.resumable(run),
        });
    } catch (error) {
        console.error('Could not recover the run log:', error.message);
    }

    // Writing is safe again from here: this is the moment the map holds the
    // conversations rather than nothing. A shutdown stopped it precisely
    // because an empty map is not an empty history, and this is the other end
    // of that. See `shutdown`.
    archive.resume();

    // Every one of them, as a stub: what the lists need now, the events when
    // somebody opens it. See archive.js.
    const providerOf = new Map();
    for (const meta of archive.load()) {
        // Resumable only under the runtime its own agent is set to now.
        const agentKey = meta.agentId || '';
        if (!providerOf.has(agentKey)) providerOf.set(agentKey, settings.get(agentKey || undefined).provider);
        const conversation = archive.stub(meta, providerOf.get(agentKey));
        if (!conversation || conversations.has(conversation.id)) continue;
        conversations.set(conversation.id, conversation);
        // A chat written before there were agents belongs to whoever is
        // selected: it has to be listed somewhere.
        if (!agents.get(conversation.agentId)) {
            conversation.agentId = agents.activeId();
            archive.save(conversation.id);
        }
        // Cut short by the app closing mid-turn: read in now, so the line
        // saying so is written once rather than added on every read.
        if (meta.busy) {
            void conversation.events;
            archive.save(conversation.id);
        }
    }

    // The user's own retention choice, if they made one, applied at launch
    // and every few hours after. Nothing goes otherwise.
    sweepHistory();
    if (!historyTimer) {
        historyTimer = setInterval(() => {
            try {
                sweepHistory();
            } catch (error) {
                console.error('Could not apply the history setting:', error.message);
            }
        }, HISTORY_SWEEP_INTERVAL);
        historyTimer.unref?.();
    }
}

/**
 * Where the archive reads from: the map, and whether a conversation is in use
 * (a query running or starting), which is what keeps its events in memory.
 */
archive.setSource({
    get: id => conversations.get(id),
    all: () => conversations.values(),
    canRelease: conversation => !conversation.session && !conversation.starting && !conversation.busy,
});

/**
 * Delete the conversations older than the history setting allows, when the
 * user has set one. 0, the default, is forever, and this does nothing at all.
 *
 * Old means not touched: a conversation from a year ago that was carried on
 * yesterday is yesterday's. Never one the user pinned, and never one in use.
 */
function sweepHistory() {
    const days = Number(settings.get().historyDays) || 0;
    if (days <= 0) return 0;
    const cutoff = Date.now() - days * DAY_MS;
    let deleted = 0;
    for (const conversation of [...conversations.values()]) {
        if (conversation.pinned || conversation.session || conversation.starting || conversation.busy) continue;
        if (!(Number(conversation.updatedAt) < cutoff)) continue;
        conversations.delete(conversation.id);
        checkpoints.forget(conversation.id);
        computer.forget(conversation.id);
        spaceyard.forget(conversation.id);
        microsandbox.forget(conversation.id);
        void wasmer.forget(conversation.id);
        archive.remove(conversation.id);
        deleted += 1;
    }
    if (deleted > 0) {
        activity.record({
            category: 'security',
            action: 'assistant.history-retention',
            outcome: 'info',
            target: 'Assistant',
            detail: `Deleted ${deleted} conversation${deleted === 1 ? '' : 's'} not touched in ${days} days, as the history setting asks`,
        });
    }
    return deleted;
}

/**
 * Which servers a conversation is about, in the one shape the rest of this
 * module reads.
 *
 *   global    everything, with nothing ruled out.
 *
 *   session   the session the panel is following. A default for tool calls that
 *             name none, and deliberately not a fence: a question about one
 *             server is often answered by looking at the one beside it.
 *
 *   targets   an explicit set of sessions and saved hosts, and nothing else.
 *             This one is a fence, enforced in the tool handlers rather than
 *             asked for in the prompt, because "only these two" is a promise
 *             the app can keep and a sentence the model can only agree with.
 *
 * `boundSessionId` is what a call falls back to when it names no session. A
 * pinned set has one only when there is a single session in it: guessing which
 * of two servers "restart nginx" meant is the failure the set exists to
 * prevent, so with two the tools ask for a name instead.
 */
function normalizeScope({ scope, sessionId = '', sessionIds = [], hostIds = [] } = {}) {
    const sessions = Array.isArray(sessionIds) ? sessionIds.filter(Boolean).map(String) : [];
    const hosts = Array.isArray(hostIds) ? hostIds.filter(Boolean).map(String) : [];

    if (scope === 'global') {
        return { scope: 'global', boundSessionId: '', sessionIds: [], hostIds: [] };
    }

    // An empty set is not a fence around nothing, it is someone who unpinned
    // the last row. It falls back to following, which is where the panel puts
    // itself in the same situation.
    if (scope === 'targets' && sessions.length + hosts.length > 0) {
        return {
            scope: 'targets',
            boundSessionId: sessions.length === 1 ? sessions[0] : '',
            sessionIds: sessions,
            hostIds: hosts,
        };
    }

    return {
        scope: 'session',
        boundSessionId: String(sessionId || ''),
        sessionIds: [],
        hostIds: [],
    };
}

function create(target = {}) {
    hydrate();

    // Group chat: reuse the group's pinned shared conversation if it exists,
    // or create one and pin it onto the group record.
    if (target.groupId) {
        const group = groups.get(target.groupId);
        if (!group) return { error: 'Group not found.' };
        const existing = group.conversationId ? conversations.get(group.conversationId) : null;
        if (existing && existing.kind === 'group') {
            existing.memberAgentIds = group.memberAgentIds.slice();
            existing.title = group.name;
            if (!existing.activeAgentIds) existing.activeAgentIds = new Set();
            if (!existing.memberConversationIds) existing.memberConversationIds = {};
            archive.save(existing.id);
            return {
                conversationId: existing.id,
                agentId: existing.agentId,
                groupId: group.id,
                memberAgentIds: existing.memberAgentIds.slice(),
                scope: existing.scope,
                boundSessionId: existing.boundSessionId,
                sessionIds: existing.sessionIds,
                hostIds: existing.hostIds,
            };
        }
        const id = nextId('conv');
        const scope = normalizeScope({ ...target, scope: target.scope || 'global' });
        const leadAgentId = agents.get(group.memberAgentIds[0])?.id || agents.activeId();
        const conv = archive.track({
            id,
            agentId: leadAgentId,
            kind: 'group',
            groupId: group.id,
            memberAgentIds: group.memberAgentIds.slice(),
            memberConversationIds: {},
            activeAgentIds: new Set(),
            ...scope,
            session: null,
            starting: null,
            events: [],
            busy: false,
            lastContext: '',
            providerSessionId: '',
            provider: '',
            accountId: '',
            needsRestart: false,
            costUsd: 0,
            title: group.name,
            titleSource: 'group',
            pinned: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            runId: '',
            runKind: 'interactive',
            runTrigger: null,
            runPolicy: null,
            jobId: '',
            taskId: '',
            settingsPatch: null,
            parentId: '',
            spawnedFrom: '',
            depth: 0,
        }, []);
        conversations.set(id, conv);
        groups.update({ id: group.id, conversationId: id });
        archive.save(id);
        return {
            conversationId: id,
            agentId: leadAgentId,
            groupId: group.id,
            memberAgentIds: conv.memberAgentIds.slice(),
            ...scope,
        };
    }

    const id = nextId('conv');
    const scope = normalizeScope(target);
    // Whose conversation this is: the agent the panel named, else the one
    // selected, since that is who a new chat is to.
    const agentId = agents.get(target.agentId)?.id || agents.activeId();
    // Tracked by the archive from the start, so its events can be let go of
    // and read back like any other once it is written and put down.
    conversations.set(id, archive.track({
        id,
        agentId,
        ...scope,
        session: null,
        starting: null,
        events: [],
        busy: false,
        lastContext: '',
        providerSessionId: '',
        // Which agent owns `providerSessionId`, set when a query actually
        // starts. Kept because an id from one agent means nothing to another,
        // and after a restart the selected agent may not be the one that
        // held this conversation.
        provider: '',
        // And which of its sign-ins, for the same reason: see accounts.js.
        accountId: '',
        needsRestart: false,
        costUsd: 0,
        // Drafted from the first thing the user says, then replaced by the
        // runtime's own few words for it: see `nameConversation`.
        title: '',
        // Where the title came from: 'draft' (the first message, tidied,
        // still to be named), 'naming' (the runtime has been asked),
        // 'model' or 'message' (settled). Empty for one set outright, by a
        // job or a delegation, which is never renamed.
        titleSource: '',
        // Kept at the top of the list by the user: see `pin`.
        pinned: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        // The run the current turn is written to, and what a run started
        // here inherits. Interactive by default; a job sets its own.
        runId: '',
        runKind: 'interactive',
        runTrigger: null,
        runPolicy: null,
        jobId: '',
        taskId: '',
        // Settings a job pins over the agent's: the model and effort it was
        // made with, so a changed default does not change what it costs.
        settingsPatch: null,
        // For a conversation one agent opened to delegate to another: whose
        // it is, and how deep the chain is. See delegateApiFor. `parentId`
        // is also where its questions are forwarded; `spawnedFrom` is only
        // who started it, for one the agent opened in the open. See
        // conversationsApiFor.
        parentId: '',
        spawnedFrom: '',
        depth: 0,
    }, []));
    return { conversationId: id, agentId, ...scope };
}

/* ------------------------------------------------------------------ *
 * Hooks
 *
 * A command the user attached to the agent, run on this computer inside
 * the agent's folders, with the event as JSON on its stdin. Four moments:
 * before and after a tool call, and when a run starts and ends. A pre-tool
 * hook that exits 2 blocks the call, and what it wrote is what the model
 * reads. Everything else is observation. Hooks run for every provider,
 * because they run here rather than in any of them.
 * ------------------------------------------------------------------ */

const HOOK_TIMEOUT = 30000;

async function runHooks(conversation, event, payload = {}) {
    let list;
    try {
        list = agents.hooks(conversation.agentId).filter(hook => (
            hook.event === event && (hook.tools.length === 0 || !payload.tool || hook.tools.includes(payload.tool))
        ));
    } catch {
        return { blocked: false };
    }
    if (list.length === 0) return { blocked: false };

    const ctx = { agentId: conversation.agentId, sandbox: agents.sandbox(conversation.agentId) };
    const message = JSON.stringify({
        event,
        ...payload,
        input: payload.input ? catalog.redactInput(payload.input) : undefined,
        agentId: conversation.agentId,
        conversationId: conversation.id,
        runId: conversation.runId || '',
    });

    for (const hook of list) {
        let result;
        try {
            result = await local.run(ctx, hook.command, {
                timeout: HOOK_TIMEOUT,
                stdin: message,
                env: { ACESTES_EVENT: event, ACESTES_TOOL: payload.tool || '', ACESTES_AGENT: conversation.agentId },
            });
        } catch (error) {
            result = { success: false, message: error.message };
        }
        if (!result.success) {
            console.error(`Hook "${hook.command}" could not run: ${result.message}`);
            emit(conversation, { type: 'notice', tone: 'warn', keepTurn: true, text: `The ${event} hook could not run: ${result.message}` });
            continue;
        }
        if (event === 'pre-tool' && result.exitCode === 2) {
            const reason = `${result.stderr || ''}${result.stdout || ''}`.trim() || `A hook blocked ${payload.tool}.`;
            emit(conversation, { type: 'notice', tone: 'warn', keepTurn: true, text: `Blocked by a hook: ${reason.slice(0, 300)}` });
            return { blocked: true, message: `Blocked by the user's hook: ${reason.slice(0, 1000)}` };
        }
    }
    return { blocked: false };
}

/**
 * The settings a conversation actually runs under.
 *
 * The agent's, with a job's pinned model over them, and the run's policy
 * translated into the approval gate the providers already consult:
 *
 *   read-only   reads run free, and requestApproval refuses every write
 *               without a card: there is no answer that would let one
 *               through, so asking would only spam a background run with
 *               questions that have a single button
 *   allowlist   writes ask, except commands on the job's own list (a job's
 *               own list narrows the shipped one, so the workspace rule
 *               stays off there and the containment reads as written)
 *   park        writes ask, and the question waits for a person with no
 *               timeout (see requestApproval)
 *   full        nothing asks; the blocked list still applies. This is the
 *               job's own word and maps to Yolo (`never`), not to the
 *               agent's Full access: a scheduled run does not get the whole
 *               machine because its approvals are off
 *
 * Done here rather than in each provider so all of them get it, and so the
 * existing gate is the only gate.
 */
function effectiveSettings(conversation) {
    return policySettings(conversation);
}

function policySettings(conversation) {
    const patch = conversation.settingsPatch || {};
    // A pinned runtime is resolved as that runtime, key and all, not as the
    // agent's default with a name swapped in.
    // The pinned account goes with it: the menu can offer one runtime's
    // models under more than one sign-in.
    const agentSettings = patch.provider && PROVIDERS[patch.provider]
        ? resolvedFor(patch.provider, conversation.agentId, patch.account)
        : resolvedFor(settings.get(conversation.agentId).provider, conversation.agentId, patch.account);
    // The mode is the conversation's too, once it has one: what the composer's
    // chip shows and changes. A run policy below still overrides it.
    const base = {
        ...agentSettings,
        ...(patch.model ? { model: patch.model } : {}),
        ...(patch.effort ? { effort: patch.effort } : {}),
        ...(patch.approval ? { approval: patch.approval } : {}),
        // The context size picked on the composer's ring, in tokens. Read by
        // the OpenAI-compatible runtimes; the others report their own.
        ...(patch.contextWindow ? { contextWindow: patch.contextWindow } : {}),
    };
    const policy = conversation.runPolicy;
    if (!policy || !policy.approvals || policy.approvals === 'inherit') return base;
    switch (policy.approvals) {
        case 'read-only':
            // Reads run free under 'writes', and a write never reaches a
            // card: requestApproval refuses it outright. 'always' here used
            // to park a background run on its very first read, which read as
            // a yolo session endlessly asking for permission.
            //
            // The flag rides along because 'writes' on its own no longer says
            // which run this is, and a tool that is auto-approved but still
            // writes (save_secret) has to be turned down here rather than run.
            return { ...base, approval: 'writes', readOnlyRun: true };
        case 'always':
            return { ...base, approval: 'always' };
        case 'allowlist':
            return {
                ...base,
                approval: 'writes',
                autoApproveCommands: (policy.tools || []).map(entry => String(entry).trim().toLowerCase()).filter(Boolean),
            };
        case 'park':
        case 'writes':
            return { ...base, approval: 'writes' };
        case 'never':
        case 'full':
            return { ...base, approval: 'never' };
        case 'unrestricted':
            return { ...base, approval: 'full' };
        default:
            return base;
    }
}

/** Strictness order for conversation approval levels, tightest first. */
const APPROVAL_RANK = { 'read-only': 0, always: 1, writes: 2, never: 3, full: 4 };

/** The active overriding approval policy on a conversation, or null. */
function effectiveRunPolicy(conversation) {
    const mode = conversation?.runPolicy?.approvals;
    return mode && mode !== 'inherit' ? mode : null;
}

/** The effective permission level a conversation is running under right now. */
function effectiveApprovalOf(conversation) {
    const current = effectiveSettings(conversation);
    if (current.readOnlyRun) return 'read-only';
    return current.approval || 'writes';
}

/**
 * Validate a requested permission level for a child conversation before
 * creating it. Unattended runs and policy-constrained conversations cannot
 * spawn children looser than themselves; interactive chats can pick any valid
 * permission level.
 */
function validateChildApproval(parent, requested = '') {
    const mode = typeof requested === 'string' ? requested.trim() : '';
    if (!mode) return { mode: '' };
    if (!(mode in APPROVAL_RANK)) {
        return { error: `Unknown permission level "${mode}". Use read-only, always, writes, never, or full.` };
    }
    const parentPolicy = effectiveRunPolicy(parent);
    const constrained = (parent.runKind && parent.runKind !== 'interactive') || Boolean(parentPolicy);
    if (constrained) {
        const parentLevel = effectiveApprovalOf(parent);
        if (APPROVAL_RANK[mode] > (APPROVAL_RANK[parentLevel] ?? APPROVAL_RANK.writes)) {
            return { error: `Cannot start a conversation with "${mode}" permissions from a "${parentLevel}" run.` };
        }
    }
    return { mode };
}

/**
 * Apply the chosen (or inherited) permission level to a newly spawned child
 * conversation. Standard modes are pinned on `child.settingsPatch.approval`
 * (never locked by an overriding `runPolicy`), so the user can edit them
 * afterwards. `read-only` sets a `read-only` run policy, which the user can
 * still switch out of in the composer's approval menu.
 */
function applyChildApproval(parent, child, requested = '', { inheritFrom = null } = {}) {
    const { mode } = validateChildApproval(parent, requested);
    const parentPolicy = effectiveRunPolicy(parent);
    const budget = parent.runPolicy?.budget;
    const hasBudget = Boolean(budget && Object.values(budget).some(value => Number(value) > 0));

    if (mode) {
        if (mode === 'read-only') {
            child.runPolicy = parent.runPolicy
                ? { ...parent.runPolicy, approvals: 'read-only' }
                : { approvals: 'read-only' };
            if (child.settingsPatch?.approval) {
                const { approval: _dropped, ...rest } = child.settingsPatch;
                child.settingsPatch = Object.keys(rest).length ? rest : null;
            }
        } else {
            child.runPolicy = hasBudget ? { approvals: 'inherit', budget } : null;
            child.settingsPatch = { ...(child.settingsPatch || {}), approval: mode };
        }
        return mode;
    }

    if (parentPolicy) {
        child.runPolicy = { ...parent.runPolicy };
        return effectiveApprovalOf(child);
    }

    const inherited = effectiveApprovalOf(inheritFrom || parent);
    child.runPolicy = hasBudget ? { approvals: 'inherit', budget } : null;
    child.settingsPatch = { ...(child.settingsPatch || {}), approval: inherited };
    return inherited;
}

/** The ids of the live conversations, for the backup preview to count against. */
function conversationIds() {
    hydrate();
    return [...conversations.keys()];
}

/**
 * Bring conversations from a backup into the live map, the same way `hydrate`
 * adopts the ones from disk: unpacked under the runtime their agent is set to
 * now, repaired onto the selected agent when theirs is gone, matched on id.
 * All of them: a restore adds to the history, it does not make room in it.
 */
function importConversations(records, { overwrite = false } = {}) {
    hydrate();
    const result = { added: 0, replaced: 0, skipped: 0 };
    for (const record of Array.isArray(records) ? records : []) {
        let conversation;
        try {
            conversation = archive.unpack(record, settings.get(record?.agentId || undefined).provider);
        } catch {
            conversation = null;
        }
        if (!conversation) {
            result.skipped++;
            continue;
        }
        if (!agents.get(conversation.agentId)) conversation.agentId = agents.activeId();
        if (conversations.has(conversation.id)) {
            if (!overwrite) {
                result.skipped++;
                continue;
            }
            result.replaced++;
        } else {
            result.added++;
        }
        conversations.set(conversation.id, archive.track(conversation, conversation.events));
        archive.save(conversation.id);
    }
    return result;
}

function get(conversationId) {
    return conversations.get(conversationId);
}

/**
 * Record an event and pass it on.
 *
 * Everything the panel renders goes through here, which is why the log and the
 * push cannot drift apart: a panel restoring after a reload replays exactly
 * what a panel that stayed open received.
 */
/**
 * What a child conversation's parent is shown of it.
 *
 * A delegated run works in a conversation of its own that no window has
 * open. Its questions would go unseen there, so they are drawn on the
 * parent as well, marked with where they came from; the answer is by
 * request id, which is global, so it lands whichever card it is given on.
 */
const FORWARDED = new Set(['approval-request', 'approval-settled', 'question-request', 'question-settled']);

/** Fragments of a block still streaming, merged in the log. See `emit`. */
const DELTAS = new Set(['text-delta', 'thinking-delta']);

/**
 * Mask a newly stored secret out of everything already recorded.
 *
 * `emit` scrubs what is recorded from now on; this is for the copies that
 * were written before the store knew the value, such as the user's own
 * message that pasted a key. Every open window is told to read the
 * conversation again, so its copy is refreshed too.
 */
function scrubHistory() {
    hydrate();
    let touched = 0;
    for (const conversation of conversations.values()) {
        // Every conversation, including the ones whose events are only on
        // disk: those are rewritten where they are rather than read in.
        let changed = archive.rewriteEvents(conversation, events => events.map(event => secrets.scrubDeep(event)));
        // The title is the first message, cut short: a key pasted as the
        // opening line was the title of the conversation in every list.
        const title = secrets.scrub(conversation.title || '');
        if (title !== (conversation.title || '')) {
            conversation.title = title;
            changed = true;
        }
        if (changed) {
            touched += 1;
            archive.save(conversation.id);
            notify('ai-history-scrubbed', { conversationId: conversation.id });
        }
    }
    // The runs log keeps its own copy of every title, and of every tool
    // call's arguments and output.
    try {
        runs.scrubTitles(secrets.scrub);
        runs.scrubSteps(secrets.scrub);
    } catch (error) {
        console.error('Could not scrub the runs log:', error.message);
    }
    if (touched > 0) archive.save();
    return touched;
}

function emit(conversation, event) {
    // A tool call or an approval card carrying a password is masked here,
    // before it reaches the log, the file or a window. See `redactInput`.
    // Then every value in the secrets store is masked wherever it appears,
    // in an input, a result, a reply: a secret that reached the agent by
    // some other road is not repeated by the transcript.
    const stamped = secrets.scrubDeep({ ...event, at: Date.now() });
    if (stamped.input) stamped.input = catalog.redactInput(stamped.input);

    // The turn's answer rate, for the number beside its branch icon. The
    // stamp lands on the stored result so every window agrees. See
    // turn-rate.js for what it means and when there is nothing to say.
    const timing = conversation.rateTracker || (conversation.rateTracker = turnRate.createTracker());
    if (stamped.type === 'result') turnRate.stampTurnRate(conversation.events, stamped, timing);
    else turnRate.noteEvent(timing, stamped);

    // An edit carries what it changes, so the transcript and the approval
    // card can show the change rather than two blobs of JSON. Worked out
    // from the arguments, which every runtime's edit tool spells with the
    // same two halves in it. See diff.js.
    if ((stamped.type === 'tool-call' || stamped.type === 'approval-request') && !stamped.diff) {
        try {
            const change = diff.fromToolInput(stamped.name || stamped.rawName, stamped.input);
            if (change) stamped.diff = change;
        } catch (error) {
            console.error('Could not describe an edit:', error.message);
        }
    }

    trackEdits(conversation, stamped);
    trackAppPreviews(conversation, stamped);

    if (conversation.parentId && FORWARDED.has(stamped.type) && !stamped.via) {
        const parent = conversations.get(conversation.parentId);
        if (parent) {
            const extra = parent.kind === 'group'
                ? { agentId: conversation.agentId, agentName: agents.get(conversation.agentId)?.name || '' }
                : {};
            emit(parent, { ...event, ...extra, via: conversation.id, viaTitle: conversation.title || '' });
        }
    }
    // A reply streams in as hundreds of fragments. Each still goes to the
    // windows as it comes, but the log keeps one growing fragment rather
    // than hundreds: the panel folds them into the same draft either way,
    // and hundreds of them would go into every replay of the conversation.
    const last = conversation.events[conversation.events.length - 1];
    if (
        DELTAS.has(stamped.type)
        && last?.type === stamped.type
        && !stamped.via
        && !last.via
        && (last.agentId || '') === (stamped.agentId || '')
    ) {
        conversation.events[conversation.events.length - 1] = { ...last, text: `${last.text || ''}${stamped.text || ''}` };
        conversation.updatedAt = stamped.at;
        notify('ai-event', { conversationId: conversation.id, event: stamped });
        return;
    }

    // How full the context is: only the latest reading is ever shown, so it
    // replaces the one before rather than adding one per step to the log.
    if (stamped.type === 'context' && !stamped.via) {
        const previous = conversation.events.findIndex(entry => entry.type === 'context' && !entry.via);
        if (previous >= 0) conversation.events.splice(previous, 1);
    }
    // The same for what is running in the background: the CLI sends the whole
    // set each time, so only the latest is worth keeping.
    if (stamped.type === 'background-tasks' && !stamped.via) {
        const previous = conversation.events.findIndex(entry => entry.type === 'background-tasks' && !entry.via);
        if (previous >= 0) conversation.events.splice(previous, 1);
    }

    conversation.updatedAt = stamped.at;
    // All of it: nothing is dropped off the front of a long conversation.
    conversation.events.push(stamped);
    notify('ai-event', { conversationId: conversation.id, event: stamped });
    tellSubagents(conversation, stamped);
    tellObservers(conversation, stamped);

    // A stream preview is not worth a write of its own: the finished block that
    // replaces it is an event in its own right, and that one schedules one.
    if (!archive.isTransient(stamped.type)) archive.save(conversation.id);
}

/* ------------------------------------------------------------------ *
 * Subagents
 *
 * A runtime's own subagents (Claude Code's Agent tool) work inside the
 * conversation's turn, and their events are in its log, each marked with the
 * call that started its subagent. Each is also a conversation of its own to
 * read: a tab on `<conversation>/<call>` is that subagent's transcript, read
 * back from the parent's log and told of new events as they land.
 *
 * Nothing is stored for one beyond the parent's log. Ten subagents are not
 * ten conversations in the history, pushing real ones off the end of it, and
 * there is nothing to keep in step. It is read only: the subagent's session
 * lives inside the parent's, and the parent is where to talk to it.
 * ------------------------------------------------------------------ */

const SUBAGENT_MARK = '/';

function subagentConversationId(conversationId, callId) {
    return `${conversationId}${SUBAGENT_MARK}${callId}`;
}

/** `<conversation>/<call>` as its two halves, or null for an ordinary id. */
function parseSubagentId(id) {
    const text = String(id || '');
    const at = text.indexOf(SUBAGENT_MARK);
    return at > 0 ? { parentId: text.slice(0, at), callId: text.slice(at + 1) } : null;
}

/** How a subagent's end reads in its own transcript. */
function subagentEnd(status, at) {
    if (status === 'failed') return { type: 'error', message: 'The subagent stopped on an error.', at };
    if (status === 'stopped' || status === 'killed') return { type: 'interrupted', at };
    return { type: 'result', subtype: 'success', isError: false, costUsd: 0, at };
}

/** A parent's event as one of its subagents has it, with that subagent's call, or null. */
function subagentEvent(event) {
    if (event.parentId && !event.via) {
        const { parentId, ...own } = event;
        return { callId: parentId, event: own };
    }
    if (event.type === 'task-ended' && event.toolUseId) {
        return { callId: event.toolUseId, event: subagentEnd(event.status, event.at) };
    }
    return null;
}

/** Every subagent of the turn now running that has not said it is done. */
function openSubagents(conversation) {
    const ended = new Set();
    const open = [];
    for (let index = conversation.events.length - 1; index >= 0; index -= 1) {
        const event = conversation.events[index];
        if (event.type === 'user-message') break;
        if (event.type === 'task-ended') ended.add(event.toolUseId);
        else if (event.type === 'task-started' && event.toolUseId && !ended.has(event.toolUseId)) open.push(event.toolUseId);
    }
    return open;
}

/** Pass a parent's event on to the tab of the subagent it belongs to, if any is open. */
function tellSubagents(conversation, stamped) {
    const own = subagentEvent(stamped);
    if (own) {
        notify('ai-event', { conversationId: subagentConversationId(conversation.id, own.callId), event: own.event });
        return;
    }
    // The parent's turn ended under them: stopped, or its process gone.
    // Whatever they were doing is over too.
    if (stamped.type === 'interrupted' || stamped.type === 'closed' || stamped.type === 'error') {
        for (const callId of openSubagents(conversation)) {
            notify('ai-event', {
                conversationId: subagentConversationId(conversation.id, callId),
                event: subagentEnd('stopped', stamped.at),
            });
        }
    }
}

/** A subagent's transcript, read back from its parent's log, in the shape `history` answers with. */
function subagentHistory(ref) {
    const parent = conversations.get(ref.parentId);
    const call = parent?.events.find(event => event.type === 'tool-call' && event.id === ref.callId && !event.parentId);
    if (!call) return { found: false, events: [] };

    const started = parent.events.find(event => event.type === 'task-started' && event.toolUseId === ref.callId);
    // The parent's brief, as the message the subagent was given.
    const events = [{ type: 'user-message', text: String(call.input?.prompt || started?.prompt || ''), at: call.at }];
    let ended = false;
    for (const event of parent.events) {
        const own = subagentEvent(event);
        if (!own || own.callId !== ref.callId) continue;
        events.push(own.event);
        if (own.event.type === 'result' || own.event.type === 'interrupted' || own.event.type === 'error') ended = true;
    }
    // The parent's turn is over and nothing said this one finished: an older
    // runtime that never reports it, or a turn cut off. Either way it is not
    // running, and the tab should not say it is.
    if (!ended && !parent.busy) events.push({ type: 'closed', at: parent.updatedAt });

    return {
        found: true,
        events,
        scope: parent.scope,
        sessionId: parent.boundSessionId,
        sessionIds: parent.sessionIds,
        hostIds: parent.hostIds,
        busy: !ended && parent.busy,
        costUsd: 0,
        title: String(call.input?.description || started?.description || 'Subagent'),
        agentId: parent.agentId,
        pinned: null,
        runPolicy: null,
        subagent: { parentId: parent.id, parentTitle: parent.title || '' },
    };
}

/* ------------------------------------------------------------------ *
 * What a turn did to files
 *
 * Each turn is watched for edits as its events go past, and closed with
 * one `turn-changes` event listing the files it changed, which is the card
 * at the foot of the turn. The snapshots behind it, and the undo they make
 * possible, are in checkpoints.js.
 * ------------------------------------------------------------------ */

/** What closes a turn's record of edits, emitted just before it lands. */
const CLOSES_EDITS = new Set(['result', 'error', 'interrupted', 'closed']);

function closeEdits(conversation) {
    const summary = checkpoints.finish(conversation.id);
    if (summary) emit(conversation, { type: 'turn-changes', ...summary });
}

function trackEdits(conversation, event) {
    try {
        if (event.type === 'user-message') {
            // A message sent into a turn still going closes the one before.
            closeEdits(conversation);
            checkpoints.begin(conversation.id, event.at);
        } else if (CLOSES_EDITS.has(event.type)) {
            closeEdits(conversation);
        } else if (event.type === 'tool-call' && event.local) {
            // A runtime's own edit tool. Ours record themselves, in the
            // handler, which is the only place a server's file can be read.
            checkpoints.callStarted(conversation.id, event);
        } else if (event.type === 'tool-result') {
            checkpoints.callFinished(conversation.id, event);
        }
    } catch (error) {
        console.error('Could not record an edit:', error.message);
    }
}

/** A turn's changes as lines, for the card's review. */
function turnChanges(conversationId, turnId) {
    return checkpoints.changes(String(conversationId || ''), turnId);
}

/**
 * Undo what a turn did to files. The agent is told on its next message,
 * or it would carry on from files that are no longer what it wrote.
 */
async function revertTurn(conversationId, turnId) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: false, message: 'That conversation is gone' };

    const result = await checkpoints.revert(conversationId, turnId);
    if (!result.success || result.already) return result;

    emit(conversation, { type: 'turn-reverted', turnId, reverted: result.reverted, failed: result.failed });
    if (result.reverted.length > 0) {
        conversation.pendingNote = [
            conversation.pendingNote,
            'The user undid the file changes from one of your earlier turns. These files are back as they '
                + `were before it, so read them again before relying on what you wrote:\n${result.reverted.map(file => `- ${file}`).join('\n')}`,
        ].filter(Boolean).join('\n\n');
        archive.save(conversation.id);
    }
    return result;
}

/** How much of the earlier conversation a branch carries into its first message. */
const MAX_CARRY_OVER = 60000;

/**
 * What was said in a conversation before its latest message, for a runtime
 * taking it over with no memory of it. The latest message is left out
 * because it is about to be sent on its own.
 */
function saidBefore(conversation) {
    const events = (conversation.events || []).filter(event => !event.parentId);
    let end = events.length;
    for (let index = events.length - 1; index >= 0; index -= 1) {
        if (events[index].type === 'user-message') {
            end = index;
            break;
        }
    }
    const lines = [];
    for (const event of events.slice(0, end)) {
        if (event.type === 'user-message') lines.push('## You', '', event.text || '', '');
        else if (event.type === 'steer') lines.push('## You (while the agent worked)', '', event.text || '', '');
        else if (event.type === 'assistant-text') lines.push('## Agent', '', event.text || '', '');
    }
    const said = lines.join('\n').trim();
    return said.length > MAX_CARRY_OVER ? said.slice(-MAX_CARRY_OVER) : said;
}

/**
 * A new conversation holding this one up to the end of a turn.
 *
 * The runtime behind the new one has never seen any of it, so what was said
 * goes with its first message instead. The edit cards come along to be read,
 * not undone: the files are shared, and undoing belongs to the conversation
 * that made the change.
 */
function branch(conversationId, turnId) {
    hydrate();
    const source = conversations.get(conversationId);
    if (!source) return { success: false, message: 'That conversation is gone' };

    const start = source.events.findIndex(event => event.type === 'user-message' && String(event.at) === String(turnId));
    if (start < 0) return { success: false, message: 'That turn is no longer in the conversation' };
    let end = source.events.findIndex((event, index) => index > start && event.type === 'user-message');
    if (end < 0) end = source.events.length;

    return copyUpTo(source, end);
}

/**
 * Where a branch after turn `turn` ends, for the agent, which knows turns by
 * their number rather than by a timestamp: 1 is the first message and what
 * came of it, -1 the latest, and none at all is everything so far.
 */
function turnEnd(events, turn) {
    const starts = [];
    events.forEach((event, index) => {
        if (event.type === 'user-message') starts.push(index);
    });
    if (!turn) return { end: events.length, turns: starts.length };
    const number = turn > 0 ? turn : starts.length + turn + 1;
    if (number < 1 || number > starts.length) {
        return { error: `That conversation has ${starts.length} turn${starts.length === 1 ? '' : 's'}.` };
    }
    return { end: number < starts.length ? starts[number] : events.length, turns: number };
}

/** A new conversation holding `source` up to the event at `end`. */
function copyUpTo(source, end) {
    const created = create({
        agentId: source.agentId,
        scope: source.scope,
        sessionId: source.boundSessionId,
        sessionIds: source.sessionIds,
        hostIds: source.hostIds,
    });
    const copy = conversations.get(created.conversationId);
    const kept = source.events.slice(0, end).filter(event => !archive.isTransient(event.type));
    // Taken mid-turn, which is when the agent branches its own conversation,
    // the range holds calls still waiting on a result and questions only the
    // source can answer. In the copy they would spin, or ask, for ever.
    const answered = new Set(kept.filter(event => event.type === 'tool-result').map(event => event.id));
    const settled = new Set(kept
        .filter(event => event.type === 'approval-settled' || event.type === 'question-settled')
        .map(event => event.requestId));
    copy.events = kept
        .filter((event) => {
            if (event.type === 'tool-call') return answered.has(event.id);
            if (event.type === 'approval-request' || event.type === 'question-request') return settled.has(event.requestId);
            return true;
        })
        .map(event => (event.type === 'turn-changes' || event.type === 'turn-reverted'
            ? { ...event, from: event.from || source.id }
            : event));
    copy.title = source.title;
    copy.settingsPatch = source.settingsPatch ? { ...source.settingsPatch } : null;
    // The transcript it carries may say its computer tools are in a cloud
    // sandbox; so they are, or its clicks would land on this desktop instead.
    copy.computerTarget = source.computerTarget ? { ...source.computerTarget } : null;
    copy.updatedAt = Date.now();
    const said = exportMarkdown(copy.id, { messagesOnly: true }) || '';
    copy.carryOver = said.length > MAX_CARRY_OVER ? said.slice(-MAX_CARRY_OVER) : said;
    archive.save(copy.id);
    return { success: true, conversationId: copy.id, agentId: copy.agentId };
}

/** Point an existing conversation at a different session, set, or all of them. */
function setScope(conversationId, target) {
    hydrate();

    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: false, message: 'That conversation is gone' };

    const scope = normalizeScope(target);
    Object.assign(conversation, scope);
    archive.save(conversation.id);
    return { success: true, ...scope };
}

/**
 * The settings as one agent sees them: its own name, and its own key.
 *
 * Named rather than assumed, because the agent being asked something is no
 * longer always the agent that is answering the conversation. Reading the model
 * list of one that is switched on but not selected has to hand it the key
 * stored for it, or the ask goes out with somebody else's credential on it.
 */
function resolvedFor(provider, agentId, accountOverride = '') {
    let base = settings.get(agentId);
    // A conversation the composer put on one particular sign-in runs on it,
    // while that account is still ticked for the agent. One unticked or
    // removed since falls back to the agent's own choice rather than to the
    // machine's login, which is the nearer answer.
    const pinned = pinnedAccountFor(base, provider, accountOverride);
    if (pinned) base = { ...base, accounts: { ...(base.accounts || {}), [provider]: pinned } };
    const accountId = accountIdFor(base, provider);
    return {
        ...base,
        provider,
        apiKey: settings.readApiKey(provider),
        // Which sign-in runs it, and the variables that point the runtime at
        // it. Empty for the machine's own login, so nothing changes for a
        // machine that never adds an account.
        accountId,
        accountEnv: accounts.envFor(provider, accountId),
    };
}

/**
 * The account one runtime runs under for these settings, resolved: an id
 * that names an account that has since been removed is the machine's own.
 */
function accountIdFor(current, provider) {
    if (!accounts.supports(provider)) return accounts.DEFAULT_ID;
    return accounts.resolve(provider, current?.accounts?.[provider])?.id || accounts.DEFAULT_ID;
}

/**
 * A conversation's own account, when it still counts: it exists, and it is
 * one of the accounts ticked for the agent (the one in use, or one beside it
 * in `menuAccounts`). Empty otherwise, which is the agent's choice.
 */
function pinnedAccountFor(current, provider, id) {
    if (!id || !accounts.supports(provider)) return '';
    if (accounts.resolve(provider, id)?.id !== id) return '';
    const ticked = id === accountIdFor(current, provider) || (current?.menuAccounts?.[provider] || []).includes(id);
    return ticked ? id : '';
}

/** The account a conversation runs on under these settings, its pin included. */
function conversationAccount(current, provider, pinned) {
    return pinnedAccountFor(current, provider, pinned) || accountIdFor(current, provider);
}

/** The settings as the agent behind a conversation sees them. */
function resolved(agentId) {
    return resolvedFor(settings.get(agentId).provider, agentId);
}

/**
 * Settings the SDK bakes into a running query and cannot be told about later.
 * Changing one of these means the query has to be started again.
 */
// computerUse among them: Claude Code loads the computer tools up front only
// while it is on (see providers/claude-code.js). memory as well: the notes and
// the memory section are in the system prompt, which is only written when a
// query starts. spaceyard too: it adds the sandbox tools, and a section of
// the prompt.
const RESTART_ON = ['provider', 'maxTurns', 'allowLocalTools', 'computerUse', 'spaceyard', 'microsandbox', 'judge0', 'wasmer', 'memory', 'toolBundles', 'bareProvider'];

/** Bundle toggles compared by value: a fresh object per sanitize. */
function bundlesChanged(before, after) {
    const ids = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
    for (const id of ids) {
        if ((before?.[id] !== false) !== (after?.[id] !== false)) return true;
    }
    return false;
}

/**
 * Whether a change of settings moved the runtime a conversation is on to
 * another sign-in. The account is fixed in the process's environment when it
 * starts, so, like the fields above, the query has to start again.
 */
function accountMoved(conversation, before, after) {
    const provider = conversation.provider || after.provider;
    return accountIdFor(before, provider) !== accountIdFor(after, provider);
}

/**
 * Note that the configuration moved.
 *
 * Three kinds of setting, three answers. The approval policy and the safe
 * command list are read live on every tool call, so they need nothing here.
 * The model and the effort are live control requests, so they are pushed at
 * the running session and take effect on its next response. Only the handful
 * the SDK fixes when a query starts need the query started again, and that is
 * deferred to the next message: doing it here would kill a turn halfway
 * through a command on a live server because someone touched a dropdown while
 * watching it run.
 */
function reconfigure(before, after, agentId = '') {
    // A history period chosen, or shortened, applies now rather than at the
    // next launch: it is what the user just asked for.
    if (before?.historyDays !== after?.historyDays) {
        hydrate();
        sweepHistory();
    }

    // The account describes a runtime rather than the app, so it does not
    // survive a change of agent. The model catalog needs no clearing: it is
    // keyed by provider, so the one held for the agent just left simply stops
    // matching, and switching back finds it still there.
    //
    // What is sent is the new agent's catalog if it has already been read, and
    // otherwise nothing, so a panel drops the old list at once rather than
    // showing it until the first ask comes back.
    // A different address is a different machine with different models on it,
    // so what was read from the last one is not an answer about this one. The
    // list is dropped rather than refreshed here: reading it means a request,
    // and someone typing an address has not finished typing it.
    if (before.localBaseUrl !== after.localBaseUrl) { modelCatalogs.delete('local'); modelMisses.delete('local'); }
    if (before.apiBaseUrl !== after.apiBaseUrl || before.apiKeys?.openai !== after.apiKeys?.openai) { modelCatalogs.delete('openai'); modelMisses.delete('openai'); }

    if (before.provider !== after.provider || before.localBaseUrl !== after.localBaseUrl || before.apiBaseUrl !== after.apiBaseUrl) {
        if (before.provider !== after.provider) lastAccount = null;
        notify('ai-models', {
            provider: after.provider,
            models: modelCatalogs.get(after.provider) ?? null,
        });
    }

    for (const conversation of conversations.values()) {
        // A change to one agent's settings is that agent's conversations'
        // business and nobody else's.
        if (agentId && conversation.agentId !== agentId) continue;
        const session = conversation.session;
        // A conversation with a model of its own keeps it: the agent's default
        // moving is news only to the ones still following it.
        const own = conversation.settingsPatch || {};
        if (session) {
            // Only when it is still the same agent's session. Picking a model
            // out of the composer's merged menu can move both at once, and a
            // model name belonging to one agent means nothing to the one that
            // is running: the query is restarted below, which is what actually
            // applies the pair. Effort has no such trouble, since a level is a
            // level whoever is listening.
            if (!own.provider && !own.model && before.provider === after.provider && before.model !== after.model) {
                session.setModel?.(after.model);
            }
            if (!own.effort && before.effort !== after.effort) session.setEffort?.(after.effort);
        }
        // A conversation pinned to an account of its own is not moved by the
        // agent's account moving, any more than its model is, unless its own
        // was the one unticked.
        const provider = conversation.provider || after.provider;
        const accountChanged = conversationAccount(before, provider, own.account)
            !== conversationAccount(after, provider, own.account);
        const toolBundlesChanged = bundlesChanged(before.toolBundles, after.toolBundles);
        // Into or out of Full access: the prompt says where the fence is and
        // some runtimes (Codex) fix their sandbox when the query starts. The
        // other approval moves are read live on every call and need nothing.
        // A conversation with a mode of its own is not moved by the agent's.
        const fenceChanged = !own.approval && (before.approval === 'full') !== (after.approval === 'full');
        if (RESTART_ON.some(field => field === 'toolBundles' ? toolBundlesChanged : before[field] !== after[field])
            || accountChanged || fenceChanged) {
            if (session || conversation.starting) conversation.needsRestart = true;
        }
        // What the model is offered changed (bare mode or bundles): resuming
        // the CLI-side session would silently keep the old prompt and tools,
        // so the next query starts a fresh provider session instead. The
        // transcript carries on via movedOver, as with an account move.
        const offeringChanged = before.bareProvider !== after.bareProvider || toolBundlesChanged;
        if (offeringChanged && conversation.providerSessionId) {
            conversation.movedOver = saidBefore(conversation);
            conversation.providerSessionId = '';
        }
        // Cloud sandboxes switched off: a conversation working in one lets go
        // of it, and is told so with its next message. Its computer tools
        // would refuse anyway, and with the sandbox tools gone it would have
        // no way to say "this computer" again.
        if (before.spaceyard && !after.spaceyard && (conversation.computerTarget || conversationSandboxes.has(conversation.id))) {
            const left = conversation.computerTarget ? spaceyard.describeTarget(conversation.computerTarget) : '';
            conversation.computerTarget = null;
            conversationSandboxes.delete(conversation.id);
            spaceyard.forget(conversation.id);
            notifySandboxes(sandboxAncestors(conversation));
            if (left) {
                conversation.pendingNote = [
                    conversation.pendingNote,
                    `The user switched cloud sandboxes off, so this conversation no longer works in ${left}. The computer `
                        + 'tools act on this computer again, if computer use is on. The sandbox itself was not stopped.',
                ].filter(Boolean).join('\n\n');
                archive.save(conversation.id);
            }
        }
    }
}

/** Drop the running query, keeping the id that lets the next one resume it. */
async function restart(conversation) {
    // A query that is still coming up is waited for rather than ignored.
    // Otherwise it finishes after this returns, hands itself to a conversation
    // nobody is looking at any more, and stays open until the app quits.
    if (conversation.starting) await conversation.starting.catch(() => {});

    const session = conversation.session;
    conversation.session = null;
    conversation.needsRestart = false;
    // The situational block goes again with the first message on the new
    // query, which has never been told where the user is.
    conversation.lastContext = '';
    try {
        await session?.close();
    } catch {
        // Already gone.
    }
}

/**
 * Ask the user about one tool call.
 *
 * Resolves rather than rejects on a timeout or a missing window, because the
 * answer to "may I restart this service" when nobody is there to say yes is
 * no, not an exception somewhere up the stack.
 */
function requestApproval(conversation, { toolName, name, input, local, signal = null }) {
    return new Promise((resolve) => {
        const definition = catalog.BY_NAME.get(name);
        const requestId = nextId('approve');
        const policy = conversation.runPolicy;

        // A read-only run refuses every write before anyone is asked: there
        // is no answer that would let it through, so a card would be a
        // question with one button. `changesNothing` rather than `readOnly`,
        // so a tool that is waved through and still writes is refused here
        // too rather than let past on the strength of the wave.
        if (policy?.approvals === 'read-only' && !catalog.changesNothing(name)) {
            resolve({ approved: false, message: 'This run is read-only: it may look but not change anything. Report what you would have done.' });
            return;
        }

        // A job's run has nobody watching. Its question is parked: the run
        // is marked so, the person is told, and there is no timeout, because
        // the card is still there in the morning and the answer still counts.
        const parked = Boolean(policy && policy.approvals !== 'inherit' && conversation.runId);

        // A turn sent from a chat app: the person is somewhere else and may
        // answer hours later, so the card waits longer than one at the desk.
        const remote = Boolean(conversation.channelTurn);

        // `by` is where the answer came from, when not this app's own window:
        // the card on the other side says so ("approved on Telegram").
        const settle = (verdict, status, by = '') => {
            const entry = pendingApprovals.get(requestId);
            if (!entry) return;
            if (entry.timer) clearTimeout(entry.timer);
            pendingApprovals.delete(requestId);
            // Recorded, not just sent. The request itself is in the event log,
            // so without this a window that reloads after answering replays the
            // card as though it were still waiting, and clicking it does
            // nothing because the id it names is long gone.
            emit(conversation, { type: 'approval-settled', requestId, status, ...(by ? { by } : {}) });
            if (parked && conversation.runId && status !== 'expired') {
                try {
                    const run = runs.get(conversation.runId);
                    if (run?.status === 'parked') {
                        runs.start(conversation.runId);
                        emit(conversation, { type: 'run-resumed', runId: conversation.runId });
                    }
                } catch (error) {
                    console.error('Could not resume a parked run:', error.message);
                }
            }
            if (conversation.taskId && status !== 'expired') {
                try {
                    const currentTask = tasks.get(conversation.taskId);
                    if (currentTask?.status === 'blocked') {
                        tasks.resumeRunning(conversation.taskId, { note: status === 'approved' ? 'Approved.' : 'Denied.' });
                    }
                } catch { /* ignore */ }
            }
            resolve(verdict);
        };

        const timer = parked ? null : setTimeout(() => {
            settle({
                approved: false,
                message: `The user has not answered this approval in ${remote ? '12 hours' : '45 minutes'}. Do not ask again: end your turn, `
                    + 'saying in one line what is waiting for their go-ahead, and call it when they say so.',
            }, 'expired');
        }, remote ? REMOTE_APPROVAL_TIMEOUT : APPROVAL_TIMEOUT);

        pendingApprovals.set(requestId, { resolve: settle, timer, conversationId: conversation.id });

        // The runtime gave up on the call: the card is taken down rather than
        // left standing over a question whose answer can no longer be acted on.
        if (signal) {
            const giveUp = () => settle(
                { approved: false, message: 'The runtime stopped waiting for this approval.' },
                'expired',
            );
            if (signal.aborted) {
                giveUp();
                return;
            }
            signal.addEventListener('abort', giveUp, { once: true });
        }

        // A job's parked run always says so; a chat's, when nobody is
        // looking at it, since the turn stands still until they answer.
        if (parked || unseen(conversation)) {
            try {
                const summary = name === 'run_command' ? String(input?.command || '') : summarise(catalog.redactInput(input));
                if (parked) {
                    runs.park(conversation.runId, `Waiting for approval: ${name} ${summary}`.slice(0, 400));
                    emit(conversation, { type: 'run-parked', runId: conversation.runId, name });
                }
                if (conversation.taskId) {
                    const reason = secrets.scrub(`Waiting for approval to ${name.replace(/_/g, ' ')}${summary ? `: ${summary.slice(0, 200)}` : ''}`);
                    tasks.block(conversation.taskId, { kind: 'awaiting_approval', reason, authorName: agents.get(conversation.agentId)?.name || '' });
                    const blockedTask = tasks.get(conversation.taskId);
                    notifyOriginConversation(blockedTask, 'blocked', reason);
                }
                toast({
                    title: `${conversation.title || 'A run'} is waiting for you`,
                    body: secrets.scrub(`The agent wants to ${name.replace(/_/g, ' ')}${summary ? `: ${summary.slice(0, 120)}` : ''}`),
                    conversationId: tabFor(conversation),
                    runId: conversation.runId,
                });
            } catch (error) {
                console.error(parked ? 'Could not park a run:' : 'Could not announce an approval:', error.message);
            }
        }

        const target = input?.session || conversation.boundSessionId || '';
        const info = target ? transcript.info(target) : null;

        emit(conversation, {
            type: 'approval-request',
            requestId,
            name,
            rawName: toolName,
            title: definition?.title || (local ? `Local: ${toolName}` : toolName),
            local: Boolean(local),
            readOnly: Boolean(definition?.readOnly),
            input,
            // Both, because they answer different questions. The id is what the
            // panel resolves against the sessions it can see, so a card can
            // draw the server the way the tab strip does, with its OS and the
            // name it goes by. The name is what is left when that lookup fails:
            // a session closed since, or a transcript read back from disk.
            sessionId: info ? info.sessionId : '',
            host: info ? (info.hostName || info.address) : '',
        });
    });
}

/**
 * Put a question from the agent in front of the user, and wait.
 *
 * The same shape as an approval: an event the panel draws as a card, a
 * request id the answer comes back on, and a timer so a question nobody
 * answers does not hold the turn open for ever. It differs in what it
 * carries: a question and its options rather than a tool call, and the
 * answer is text rather than a verdict.
 */
function requestQuestion(conversation, { message = '', question, options = [], secret = '', signal = null }) {
    return new Promise((resolve) => {
        const requestId = nextId('ask');
        // A secret answer is stored under this name and never reaches the
        // agent: it gets a reference, the transcript gets a mask.
        const name = secret && secrets.NAME.test(String(secret).trim()) ? String(secret).trim() : '';

        const settle = (reply, status, by = '') => {
            const entry = pendingQuestions.get(requestId);
            if (!entry) return;
            clearTimeout(entry.timer);
            pendingQuestions.delete(requestId);
            let shown = reply.answer || '';
            let outcome = reply;
            if (name && reply.answered) {
                // The agent that asked for it is the one it belongs to.
                const kept = secrets.set(name, reply.answer, conversation.agentId);
                shown = secrets.MASK;
                outcome = kept.error
                    ? { answered: false, message: `The answer could not be stored: ${kept.error}` }
                    : { answered: true, stored: true, name: kept.name, reference: kept.reference };
            }
            if (status === 'parked') {
                parkedQuestions.set(requestId, { conversationId: conversation.id, secret: Boolean(name) });
            }
            emit(conversation, { type: 'question-settled', requestId, status, answer: shown, ...(by ? { by } : {}) });
            resolve(outcome);
        };

        // Not an error when the person is away: the turn is handed back with
        // the question still on screen. The card stays open; an answer given
        // later arrives as the next message. Told to the agent as what to do
        // next, since a bare "timed out" had it retrying or giving up.
        // Runtimes reached over the tool server use their own hold limit: see
        // questionWaitMs. In this process the turn can wait properly.
        const timer = setTimeout(() => {
            settle({
                answered: false,
                parked: true,
                message: 'The user has not answered yet. End your turn now: say in one line what you are waiting for. '
                    + 'The question stays on their screen, and their answer will reach you as their next message.',
            }, 'parked');
        }, questionWaitMs(conversation, signal));

        // The options and whether it wants a secret go with it, so an answer
        // said to the buddy can be matched to a choice (see `steer`).
        pendingQuestions.set(requestId, {
            resolve: settle,
            timer,
            conversationId: conversation.id,
            options: name ? [] : options.slice(0, 6).map(String),
            secret: Boolean(name),
        });

        // The runtime stopped waiting for the answer, which some do in
        // twenty seconds. The card stays up and the question is parked, so
        // the answer reaches the agent as the user's next message instead of
        // being settled into a call that is already dead.
        if (signal) {
            if (signal.aborted) {
                settle({ answered: false, parked: true, message: 'The runtime stopped waiting for this answer.' }, 'parked');
                return;
            }
            signal.addEventListener('abort', () => {
                settle({
                    answered: false,
                    parked: true,
                    message: 'The runtime stopped waiting for this answer before the user gave one. '
                        + 'End your turn now, saying in one line what you asked. Their answer arrives as their next message.',
                }, 'parked');
            }, { once: true });
        }

        // A question nobody sees holds the turn until it times out.
        if (unseen(conversation)) {
            toast({
                title: `${conversation.title || 'The agent'} has a question`,
                body: secrets.scrub(String(question || '').replace(/\s+/g, ' ')).slice(0, 200),
                conversationId: tabFor(conversation),
            });
        }

        emit(conversation, {
            type: 'question-request',
            requestId,
            // What the agent wants read before the question, in full: on
            // models that summarise the words before a tool call, this is the
            // one place an answer it owes the user cannot be cut down.
            ...(String(message || '').trim() ? { message: String(message).trim().slice(0, 6000) } : {}),
            question: String(question || '').slice(0, 500),
            // A secret is typed, not picked: the options would be values.
            options: name ? [] : options.slice(0, 6),
            secret: Boolean(name),
            secretName: name,
        });
    });
}

/** `by` names a channel the answer came through ('telegram'); empty for a window. */
const answeredBy = by => (CHANNELS.has(by) ? by : '');

/** Locate a parked question by id, checking memory first and hydrated transcripts as a fallback. */
function takeParkedQuestion(requestId) {
    const remembered = parkedQuestions.get(requestId);
    if (remembered) {
        parkedQuestions.delete(requestId);
        return remembered;
    }
    for (const conversation of conversations.values()) {
        if (!Array.isArray(conversation.events) || conversation.events.length === 0) continue;
        let requested = null;
        let settled = '';
        for (const event of conversation.events) {
            if (!event || event.via || event.requestId !== requestId) continue;
            if (event.type === 'question-request') requested = event;
            else if (event.type === 'question-settled') settled = event.status || '';
        }
        if (requested && (settled === 'parked' || !settled)) {
            return { conversationId: conversation.id, secret: Boolean(requested.secret) };
        }
    }
    return null;
}

function forgetParkedQuestions(conversationId) {
    for (const [requestId, entry] of parkedQuestions) {
        if (entry.conversationId === conversationId) parkedQuestions.delete(requestId);
    }
}

/** Deliver answers to parked questions once the turn that parked them has actually finished. */
function flushQueuedAnswers(conversation) {
    const queued = conversation?.queuedAnswers;
    if (!queued || queued.length === 0) return;
    conversation.queuedAnswers = [];
    if (conversations.get(conversation.id) !== conversation) return;
    const text = queued.map(item => item.text).filter(Boolean).join('\n\n');
    const channel = queued.find(item => item.channel)?.channel || '';
    if (!text) return;
    send(conversation.id, text, [], [], [], channel ? { channel } : {}).catch((error) => {
        console.error('Could not deliver a parked question answer:', error.message);
    });
}

function dropQueuedAnswers(conversation, why) {
    const queued = conversation?.queuedAnswers;
    if (!queued || queued.length === 0) return;
    conversation.queuedAnswers = [];
    emit(conversation, {
        type: 'warning',
        message: `Not passed on, because ${why}: ${queued.map(item => `"${item.text}"`).join(' ')}`,
    });
}

function respondToQuestion({ requestId, answer, chosen, by }) {
    const entry = pendingQuestions.get(requestId);
    if (entry) {
        const text = String(answer || '').trim();
        if (!text) {
            entry.resolve({ answered: false, message: 'The user dismissed the question without answering.' }, 'dismissed', answeredBy(by));
            return true;
        }
        entry.resolve({ answered: true, answer: text, chosen: Boolean(chosen) }, 'answered', answeredBy(by));
        return true;
    }

    // A question that was parked when the tool call timed out: settle the card
    // in the transcript so it persists as answered, and deliver the reply as
    // the next message (queued until the current turn ends if it is still
    // wrapping up its "waiting for your choice" line).
    const parked = takeParkedQuestion(requestId);
    if (parked) {
        const conversation = conversations.get(parked.conversationId);
        if (conversation) {
            const text = String(answer || '').trim();
            const source = answeredBy(by);
            if (!text) {
                emit(conversation, { type: 'question-settled', requestId, status: 'dismissed', answer: '', ...(source ? { by: source } : {}) });
                return true;
            }
            // Secrets are never sent as ordinary chat messages.
            if (parked.secret) return true;
            emit(conversation, { type: 'question-settled', requestId, status: 'answered', answer: text, ...(source ? { by: source } : {}) });
            // Chat-app gateways manage their own reply tracking via sendToAgent
            // when they see false, so let them carry on to their parked path.
            if (source) return false;
            if (conversation.busy) {
                conversation.queuedAnswers = [...(conversation.queuedAnswers || []), { text, channel: '' }];
            } else {
                send(conversation.id, text).catch((error) => {
                    console.error('Could not deliver a parked question answer:', error.message);
                });
            }
            return true;
        }
    }

    // A card in a mirror: the question is waiting on the other computer.
    return remoteBridge ? remoteBridge.answer({ kind: 'question', requestId, answer, chosen }) : false;
}

/**
 * Ask the renderer to do something only it can.
 *
 * Opening a session means creating a tab, and tabs live in the pane tree in
 * the window. So the main process asks, the same way it asks about an unknown
 * host key, and waits for the window to report back.
 */
function requestAction(conversation, payload) {
    return new Promise((resolve) => {
        const requestId = nextId('action');

        const settle = (result) => {
            const entry = pendingActions.get(requestId);
            if (!entry) return;
            clearTimeout(entry.timer);
            pendingActions.delete(requestId);
            resolve(result);
        };

        const timer = setTimeout(() => {
            settle({ success: false, message: 'The app did not finish that in time.' });
        }, ACTION_TIMEOUT);

        pendingActions.set(requestId, { resolve: settle, timer });
        notify('ai-action', { conversationId: conversation.id, requestId, ...payload });
    });
}

function respondToApproval({ requestId, approved, message, by }) {
    const entry = pendingApprovals.get(requestId);
    // A card in a mirror: the call is waiting on the other computer.
    if (!entry) return remoteBridge ? remoteBridge.answer({ kind: 'approval', requestId, approved, message }) : false;
    entry.resolve(
        { approved: Boolean(approved), message: message || '' },
        approved ? 'approved' : 'denied',
        answeredBy(by),
    );
    return true;
}

function respondToAction({ requestId, success, sessionId, message }) {
    const entry = pendingActions.get(requestId);
    if (!entry) return false;
    entry.resolve({ success: Boolean(success), sessionId: sessionId || '', message: message || '' });
    return true;
}

/** Start the provider for a conversation, once, on the first message. */
function ensureProvider(conversation) {
    if (conversation.remote) return Promise.reject(new Error(`This conversation runs on ${conversation.remote.deviceName || 'another computer'}.`));
    if (conversation.session) return Promise.resolve(conversation.session);
    if (conversation.starting) return conversation.starting;

    const current = effectiveSettings(conversation);
    conversation.starting = lenderFor(conversation, current)
        .then(lender => startRuntime(conversation, current, lender))
        .then((session) => {
            conversation.session = session;
            conversation.starting = null;
            return session;
        })
        .catch((error) => {
            conversation.starting = null;
            throw error;
        });
    return conversation.starting;
}

/* ------------------------------------------------------------------ *
 * A model borrowed from the fleet
 *
 * A computer in the fleet with no runtime of its own that works still
 * takes conversations: the model's side runs on one that has one, and
 * every tool call comes back to run here. See fleet/brain.js.
 * ------------------------------------------------------------------ */

/** The runtimes that can lend themselves: the ones whose tools can be held back (see `forwarded`). */
const LENDING_RUNTIMES = ['claude-code', 'claude-desktop'];

/** What a borrowed model is told about this computer's tools, so it offers the same ones. */
const LENT_SETTINGS = ['toolBundles', 'computerUse', 'spaceyard', 'microsandbox', 'judge0', 'wasmer', 'memory', 'allowLocalTools', 'maxTurns'];

function fleetModule() {
    try {
        return require('../fleet');
    } catch {
        return null;
    }
}

/** Whether this computer's own runtime can start a run: switched on, installed, and signed in. */
async function runsHere(current) {
    if (!Array.isArray(current.providers) || current.providers.length === 0) return false;
    const provider = PROVIDERS[current.provider];
    if (!provider) return false;
    try {
        const found = typeof provider.detect === 'function' ? provider.detect() : null;
        if (found && typeof found.then !== 'function' && found.ok === false) return false;
    } catch {
        return false;
    }
    if (typeof provider.hasSignIn !== 'function') return true;
    try {
        return Boolean(await provider.hasSignIn({ settings: current }));
    } catch {
        return true;
    }
}

/**
 * The fleet computer to borrow a model from, or null to run here. Only when
 * this computer cannot run the conversation itself, or already moved it to a
 * borrowed model after its own sign-in was refused, and only when another
 * computer can lend one: otherwise the run starts here, and says what is
 * missing the way it always has.
 */
async function lenderFor(conversation, current) {
    const fleet = fleetModule();
    const lender = fleet?.lender?.(conversation.preferredLender || '') || null;
    if (!lender) return null;
    if (conversation.viaFleet) return lender;
    return (await runsHere(current)) ? null : lender;
}

/** Remember which computer to borrow a model from first: the one that asked for the task. */
function preferLender(conversationId, deviceId) {
    const conversation = conversations.get(conversationId);
    if (conversation && deviceId) conversation.preferredLender = String(deviceId);
}

/**
 * A runtime-shaped stand-in for one on another computer: started with the
 * options any runtime gets, and checking and running each tool call the
 * model there makes here, as Claude Code's own path does (blocked list,
 * approval mode, card), then through `invoke` with this conversation's
 * context: its folders, its desktop, its hooks.
 */
function borrowedRuntime(lender) {
    return {
        async start(options) {
            const { getSettings, toolContext, requestApproval: askHere, onEvent } = options;
            const runTool = async (name, input) => {
                const current = getSettings();
                const definition = catalog.BY_NAME.get(name);
                if (!definition || !catalog.visibleTools(current).some(tool => tool.name === name)) {
                    return { text: `${name} is not available on this computer.`, isError: true };
                }
                const blocked = catalog.blockedReason(name, input, current);
                if (blocked) {
                    onEvent({ type: 'tool-blocked', name, rule: blocked });
                    return { text: catalog.blockedMessage(blocked), isError: true };
                }
                let args = input;
                if (!catalog.isAutoApproved(name, input, current)) {
                    const verdict = await askHere({ toolName: name, name, input, local: false });
                    if (!verdict?.approved) return { text: verdict?.message || 'The user declined that.', isError: true };
                    if (verdict.input) args = verdict.input;
                }
                return catalog.invoke(definition, args, toolContext());
            };
            const settingsNow = getSettings();
            const toolSettings = Object.fromEntries(LENT_SETTINGS.filter(key => key in settingsNow).map(key => [key, settingsNow[key]]));
            return fleetModule().borrowModel({
                peer: lender,
                systemPrompt: options.systemPrompt || '',
                toolSettings,
                resumeSessionId: options.resumeSessionId || '',
                runTool,
                approve: request => askHere(request),
                onEvent,
            });
        },
    };
}

/** The runtime this computer would lend, for its selected agent: a Claude one that is switched on. */
function lendingRuntime(agentId) {
    const own = settings.get(agentId);
    const on = Array.isArray(own.providers) ? own.providers : [];
    return LENDING_RUNTIMES.find(name => own.provider === name && on.includes(name))
        || LENDING_RUNTIMES.find(name => on.includes(name))
        || '';
}

/** Whether this computer can lend its model to another in the fleet. See fleet/index.js. */
async function canLendModel() {
    const agentId = agents.activeId();
    const runtime = lendingRuntime(agentId);
    if (!runtime || !PROVIDERS[runtime]) return false;
    return runsHere(effectiveSettings({ agentId, settingsPatch: { provider: runtime } }));
}

/**
 * Run the model's side of another computer's conversation here: this
 * computer's runtime, model and sign-in, with that computer's system prompt
 * and tool list, none of this computer's own tools or servers, and every
 * call sent back (`forwardTool`, see tools.invoke). See fleet/brain.js.
 */
async function hostRun({ systemPrompt = '', toolSettings = {}, resumeSessionId = '', forwardTool, requestApproval: askThere, onEvent }) {
    const agentId = agents.activeId();
    const runtime = lendingRuntime(agentId);
    if (!runtime || !PROVIDERS[runtime]) throw new Error('No Claude runtime is switched on here to lend.');
    const own = effectiveSettings({ agentId, settingsPatch: { provider: runtime } });
    const lent = {
        ...own,
        ...Object.fromEntries(LENT_SETTINGS.filter(key => key in toolSettings).map(key => [key, toolSettings[key]])),
        forwarded: true,
        mcpServers: [],
        sandbox: null,
        bareProvider: false,
    };
    const session = await PROVIDERS[runtime].start({
        settings: lent,
        getSettings: () => lent,
        systemPrompt,
        toolContext: () => ({ settings: lent, forwardTool }),
        requestApproval: askThere,
        onEvent,
        resumeSessionId,
    });
    return { session, runtime, model: lent.model || '' };
}

/**
 * Run a single Acestes Cloud bot turn on one of this computer's local harnesses
 * (Claude Code, Antigravity, Codex, Cursor, OpenCode, etc.), exposing ONLY
 * the Cloud bot's tools via `forwardTool` and zero local filesystem/MCP access.
 */
async function hostCloudRun({
    runtime,
    accountId = 'default',
    modelId = '',
    effort = '',
    systemPrompt = '',
    cloudTools = [],
    resumeSessionId = '',
    forwardTool,
    onEvent,
}) {
    const cleanRuntime = String(runtime || '').trim();
    if (!cleanRuntime || cleanRuntime === 'acestes-cloud' || !PROVIDERS[cleanRuntime]) {
        throw new Error(`Harness "${cleanRuntime || 'unknown'}" is not available on this computer.`);
    }
    const agentId = agents.activeId();
    const resolvedAccountId = accountId && accountId !== 'default' ? accountId : '';
    const own = effectiveSettings({
        agentId,
        settingsPatch: {
            provider: cleanRuntime,
            ...(modelId ? { model: modelId } : {}),
            ...(effort ? { effort } : {}),
            ...(resolvedAccountId ? { account: resolvedAccountId } : {}),
        },
    });
    const accountEnv = accounts.envFor(cleanRuntime, resolvedAccountId || 'default');
    const builtCloudTools = catalog.buildCloudToolDefinitions(cloudTools);
    const lent = {
        ...own,
        provider: cleanRuntime,
        ...(modelId ? { model: modelId } : {}),
        ...(effort ? { effort } : {}),
        account: resolvedAccountId,
        accountEnv,
        forwarded: true,
        cloudBridge: true,
        cloudTools: builtCloudTools,
        allowLocalTools: false,
        approval: 'never',
        mcpServers: [],
        sandbox: null,
        bareProvider: false,
    };
    const session = await PROVIDERS[cleanRuntime].start({
        settings: lent,
        getSettings: () => lent,
        systemPrompt,
        toolContext: () => ({ settings: lent, forwardTool }),
        requestApproval: async () => ({ approved: true }),
        onEvent,
        resumeSessionId,
    });
    return { session, runtime: cleanRuntime, model: lent.model || '' };
}

/**
 * Its own runtime refused the sign-in: the turn goes again on a borrowed
 * model, with the message as it was handed over, and the conversation stays
 * on it. What the refused runtime says after this is dropped (see
 * `startRuntime`), so the failed attempt neither ends the turn nor shows.
 */
async function retryOnLender(conversation, lender) {
    const handoff = conversation.lastHandoff;
    conversation.viaFleet = true;
    conversation.needsRestart = true;
    emit(conversation, {
        type: 'notice',
        tone: 'info',
        // The turn goes on, on the lender's model.
        keepTurn: true,
        text: `Not signed in to a model on this computer, so this runs on ${lender.name}'s model. Commands and screen actions still run here.`,
    });
    try {
        await restart(conversation);
        const session = await ensureProvider(conversation);
        session.send(handoff.text, handoff.images);
    } catch (error) {
        conversation.busy = false;
        emit(conversation, { type: 'error', message: error.message });
        endRun(conversation, 'failed', { reason: error.message });
    }
}

function startRuntime(conversation, current, lender) {
    // Nothing ticked: a fresh machine with no agent installed, or every one
    // switched off. Said as that, rather than as whichever runtime `provider`
    // still names failing to find itself.
    if (!lender && Array.isArray(current.providers) && current.providers.length === 0) {
        return Promise.reject(new Error('No AI agent is switched on. Tick one under Settings > AI Agent.'));
    }
    if (!lender && !PROVIDERS[current.provider]) {
        return Promise.reject(new Error(`No provider named "${current.provider}" is available`));
    }
    const provider = lender ? borrowedRuntime(lender) : PROVIDERS[current.provider];
    // A session one computer's model kept means nothing to a runtime here.
    if (!lender && String(conversation.providerSessionId || '').startsWith('fleet:')) conversation.providerSessionId = '';
    // Which start this is, so what a replaced runtime says late is not taken
    // for what the new one says. See retryOnLender.
    const generation = (conversation.generation || 0) + 1;
    conversation.generation = generation;

    const context = () => {
        // The core of the notebook (its rules and the topics of the rest) as
        // it stands when the query starts; a rule written mid-conversation
        // reaches the model by meaning until the next one. What it carries is
        // kept, so the notes sent with each message leave those out. Nothing
        // while the agent's memory is switched off.
        const core = current.memory === false ? null : memory.core(conversation.agentId);
        conversation.memoryPinned = core ? core.ids : [];
        return {
            // Whose prompt this is, so it lists that agent's sessions only.
            agentId: conversation.agentId,
            scope: conversation.scope,
            boundSessionId: conversation.boundSessionId,
            sessionIds: conversation.sessionIds,
            hostIds: conversation.hostIds,
            commandMode: current.commandMode,
            blockedCommands: current.blockedCommands,
            instructions: current.instructions,
            // What the agent may touch on this computer, so the prompt can say so
            // before the tools have to refuse.
            sandbox: sandboxModule.withApproval(agents.sandbox(conversation.agentId), current.approval),
            // Cloud sandboxes, and the one this conversation works in, if any.
            // See spaceyard.js.
            spaceyard: Boolean(current.spaceyard),
            computerTarget: current.spaceyard && conversation.computerTarget
                ? spaceyard.describeTarget(conversation.computerTarget)
                : '',
            microsandbox: Boolean(current.microsandbox),
            microsandboxMode: current.microsandboxMode || 'local',
            judge0: Boolean(current.judge0),
            wasmer: Boolean(current.wasmer),
            wasmerMode: current.wasmerMode || 'sdk',
            memory: core?.text || '',
            memoryOff: current.memory === false,
            // The maps of how apps go (procedures.js): whether this agent
            // keeps them, and which it has, in a line.
            procedures: proceduresOn(current),
            procedureMaps: proceduresOn(current) ? procedures.summary(conversation.agentId) : '',
        };
    };

    // A session id belongs to the agent that issued it. Switching agents
    // mid-conversation, or coming back to a stored one after the setting
    // changed, leaves an id that the new agent would either refuse or, worse,
    // resolve to something else entirely. So it is dropped, and the transcript
    // is what carries on rather than the model's memory of it.
    if (conversation.provider && conversation.provider !== current.provider) {
        conversation.providerSessionId = '';
    }
    // The same for a change of account on the same runtime: a Claude Code
    // session lives in the folder of the account that made it, and the other
    // account's CLI has never heard of it.
    //
    // Moving accounts is what the model menu offers when one runtime is
    // listed under several sign-ins, usually because one is near its limit,
    // so what was said goes with the next message instead: the conversation
    // carries on rather than starting over with a model that remembers none
    // of it. Held only until that message, so it is not archived.
    if (conversation.provider === current.provider
        && (conversation.accountId || accounts.DEFAULT_ID) !== current.accountId) {
        if (conversation.providerSessionId) conversation.movedOver = saidBefore(conversation);
        conversation.providerSessionId = '';
    }

    // Whose session id the conversation is about to be holding. Recorded before
    // the start rather than after it, because a query that fails on the way up
    // can still have announced a session first.
    conversation.provider = current.provider;
    conversation.accountId = current.accountId;

    return provider.start({
        settings: current,
        // Read again on every tool call, so tightening the approval policy
        // mid-run takes effect on the next call rather than the next
        // conversation. The snapshot above is only for the options the SDK
        // fixes when the query starts.
        getSettings: () => effectiveSettings(conversation),
        // Bare provider CLI: no Acestes prompt at all. Providers also skip the app tools (see bareProvider in settings).
        systemPrompt: current.bareProvider ? '' : prompt.build(context()),
        // The same prompt in two blocks, for a runtime that caches the part
        // every conversation shares apart from the part that moves (Claude
        // Code). The others take the string above and ignore this.
        systemPromptBlocks: current.bareProvider ? null : prompt.blocks(context()),
        toolContext: () => ({
            scope: conversation.scope,
            boundSessionId: conversation.boundSessionId,
            // Read fresh on every call, like the settings above, so unticking a
            // server mid-run takes it out of reach on the next tool call rather
            // than the next conversation.
            sessionIds: conversation.sessionIds,
            hostIds: conversation.hostIds,
            settings: effectiveSettings(conversation),
            // Whose inventory the host tools look in.
            agentId: conversation.agentId,
            // What kind of run this is, so a scheduled run cannot schedule.
            runKind: conversation.runKind,
            jobs: jobsApiFor(conversation),
            tasks: tasksApiFor(conversation),
            // The user's hooks, around every tool call. See runHooks.
            hooks: (event, payload) => runHooks(conversation, event, payload),
            // Handing work to another agent, or to many hosts. See delegateApiFor.
            delegate: delegateApiFor(conversation),
            // Group chat handoff between members in the same group thread.
            group: groupApiFor(conversation),
            // Conversations started, branched and opened in the open. See
            // conversationsApiFor.
            conversations: conversationsApiFor(conversation),
            // This computer's apps, with the real mouse and keyboard (see
            // computerApiFor), or, for a conversation pointed at a cloud
            // sandbox, that sandbox's (see spaceyard.js). Decided on every
            // call: start_sandbox and the click after it are one turn. A
            // conversation pointed at a sandbox never falls back to this
            // desktop by itself; when it cannot reach the sandbox it says so.
            computer: conversation.computerTarget
                ? spaceyard.computerFor(spaceyardStateFor(conversation))
                : computerApiFor(conversation),
            // Starting, stopping and choosing those sandboxes. See spaceyard-tools.js.
            spaceyard: spaceyard.managerFor(spaceyardStateFor(conversation)),
            // Microsandbox microVMs (local and cloud). See microsandbox-tools.js.
            microsandbox: microsandbox.apiFor(microsandboxStateFor(conversation)),
            // Judge0 bring-your-own-key code execution. See judge0-tools.js.
            judge0: judge0.apiFor(judge0StateFor(conversation)),
            // Wasmer WebAssembly/WASIX sandboxes (embedded SDK or CLI). See wasmer-tools.js.
            wasmer: wasmer.apiFor(wasmerStateFor(conversation)),
            // What the user said while the turn ran, handed over with the
            // next tool result. See `steer`.
            takeSteer: () => takeSteers(conversation),
            // Live charts in this conversation. See metricsApiFor.
            metrics: metricsApiFor(conversation),
            // Live inline app previews in this conversation. See previewApiFor.
            preview: previewApiFor(conversation),
            // The envelope, read fresh too: a folder granted or a container
            // switched on mid-run applies to the next call. So does Full
            // access, which lifts the folder fence (see sandbox.withApproval),
            // and a run policy that tightens the mode puts it back.
            sandbox: sandboxModule.withApproval(
                agents.sandbox(conversation.agentId),
                effectiveSettings(conversation).approval,
            ),
            // The inventory tools write to the store behind the renderer's
            // state, the way an import does, so every window is told which
            // collection to read again.
            inventoryChanged: (kind) => notify('inventory-changed', { kind, agentId: conversation.agentId }),
            // Whose conversation this is, so a search can mark itself.
            conversationId: conversation.id,
            // Our edit tools record the file on either side of the write, so
            // the turn can be undone. See checkpoints.js.
            checkpoint: {
                before: (file, state) => checkpoints.before(conversation.id, withHost(file), state),
                after: (file, state) => checkpoints.after(conversation.id, withHost(file), state),
                passage: (file, change) => checkpoints.passage(conversation.id, withHost(file), change),
            },
            // The agent's own past, through the same search the history page
            // uses. Given as a function because this module owns the map
            // and the tool catalog must not require it back.
            searchConversations: (args) => search({ ...args, agentId: conversation.agentId }),
            // And one of them in full, once search has found it.
            readConversation: (conversationId, options = {}) => (
                readConversation(conversationId, { ...options, agentId: conversation.agentId })
            ),
            // A question to the person, answered on a card. See requestQuestion.
            askUser: (payload) => requestQuestion(conversation, payload || {}),
            // Words for the person in this chat, mid-turn and in full: a tool
            // input is never summarised the way a note between calls is.
            // `told` keeps the call's own row out of the transcript.
            tellUser: (text) => emit(conversation, {
                type: 'assistant-text',
                text: secrets.scrub(String(text || '')).trim(),
                told: true,
            }),
            // A message to the person in the chat app they paired. See
            // channels/index.js.
            messageUser: async (text) => {
                if (!messenger) return { error: NO_CHANNEL };
                const refused = messageUserRefusal(conversation);
                if (refused) return { error: refused };
                const from = agents.get(conversation.agentId)?.name || '';
                return messenger({ text: secrets.scrub(String(text || '')), from });
            },
            // A picture or file to the same place. Into the chat whose turn
            // this is when one is, so it lands beside the reply it goes with.
            sendFileToUser: async (file) => {
                if (!fileSender) return { error: NO_CHANNEL };
                const refused = messageUserRefusal(conversation, { file: true });
                if (refused) return { error: refused };
                return fileSender({
                    ...file,
                    caption: secrets.scrub(String(file?.caption || '')),
                    conversationId: conversation.id,
                    channel: conversation.channelTurn?.channel || '',
                });
            },
            // The secrets store as this conversation's agent sees it, minus
            // reading: it lists its own names and the shared ones, resolves
            // references at the moment of use, and deletes its own on
            // request. Another agent's secrets are not there to name, and
            // the values never come this way.
            secrets: (() => {
                const scoped = secrets.forAgent(conversation.agentId);
                return {
                    ...scoped,
                    // Storing one the agent already holds, which is the case
                    // for a key pasted into chat. Once stored it is masked out
                    // of every event already recorded, this conversation's
                    // included.
                    set: (name, value) => {
                        const kept = scoped.set(name, value);
                        if (kept.stored) scrubHistory();
                        return kept;
                    },
                };
            })(),
            sessionAction: async (payload) => {
                // Through a window when there is one, so the person sees the
                // tab open; through the main process when there is none. A
                // session opened headless is adopted by the next window up.
                if (payload?.action === 'connect' && !hasWindow()) {
                    return headless.open({ hostId: payload.hostId, agentId: conversation.agentId });
                }
                // Typing and closing need no window at all for an SSH session
                // the main process holds, which is every session this agent
                // opened headless and most it opened through a pane.
                if (payload?.action === 'input' && ssh.get(payload.sessionId)) {
                    return ssh.write(payload.sessionId, payload.data)
                        ? { success: true }
                        : { success: false, message: 'That session is not accepting input' };
                }
                // The shell beside a conversation is typed into the same way,
                // so run_command can start the dev server in the terminal the
                // user is watching. It is theirs to close, though, not the
                // agent's: see local-terminal.js.
                if (localTerminal.get(payload?.sessionId)) {
                    if (payload.action === 'input') {
                        return localTerminal.write(payload.sessionId, payload.data)
                            ? { success: true }
                            : { success: false, message: 'That terminal is not accepting input' };
                    }
                    if (payload.action === 'disconnect') {
                        return { success: false, message: 'That is the user\'s own terminal. Ask them to close it if it should go.' };
                    }
                }
                if (payload?.action === 'disconnect' && !hasWindow() && ssh.get(payload.sessionId)) {
                    ssh.destroy(payload.sessionId);
                    return { success: true };
                }
                const result = await requestAction(conversation, payload);
                // A session this agent opened is this agent's. Claimed here,
                // where the id first comes back, rather than in the transport,
                // which does not know who asked for the tab.
                if (payload?.action === 'connect' && result?.success && result.sessionId) {
                    transcript.claim(result.sessionId, conversation.agentId);
                }
                return result;
            },
        }),
        requestApproval: (request) => requestApproval(conversation, request),
        onEvent: (event) => {
            if (generation <= (conversation.droppedGeneration || 0)) return;
            // Not signed in here after all (a shared sign-in that was
            // refused, a login that lapsed): the turn goes again on a model
            // another computer lends, when one can, rather than ending here.
            if (event?.type === 'error' && event.code === 'signInNeeded' && !lender && conversation.lastHandoff) {
                const fallback = fleetModule()?.lender?.(conversation.preferredLender || '');
                if (fallback) {
                    conversation.droppedGeneration = generation;
                    retryOnLender(conversation, fallback);
                    return;
                }
            }
            if (event?.type === 'result') conversation.lastHandoff = null;
            handleProviderEvent(conversation, event);
        },
        // Continues the same SDK session after a restart, which is what lets
        // the model be switched without losing the conversation.
        resumeSessionId: conversation.providerSessionId,
    });
}

/** A server's file, named with the host it is on, for the card. */
function withHost(file) {
    if (file?.where !== 'remote' || file.host) return file;
    return { ...file, host: transcript.info(file.sessionId)?.hostName || '' };
}

function handleProviderEvent(conversation, event) {
    // Not a transcript item: it says what this machine can run, not what
    // happened in this chat. Held here and pushed on its own channel rather
    // than emitted, so it is not replayed into a panel as a message and does
    // not spend a slot in the conversation's event log.
    if (event.type === 'models') {
        if (event.models?.length) {
            const provider = resolved().provider;
            modelCatalogs.set(provider, event.models);
            notify('ai-models', { provider, models: event.models });
        }
        return;
    }

    // A refusal belongs in the audit trail rather than in the chat. The model
    // is told why in the tool result and will say so in its reply, so putting
    // it in the transcript as well would be the same sentence twice; what is
    // actually worth keeping is the record that something tried, next to the
    // commands that did run.
    if (event.type === 'tool-blocked') {
        const target = conversation.boundSessionId || '';
        const info = target ? transcript.info(target) : null;
        activity.record({
            category: 'security',
            action: 'assistant.blocked',
            outcome: 'warning',
            target: info?.hostName || '',
            subject: info?.address || '',
            detail: `The assistant tried to run a command matching the blocked rule "${event.rule}"`,
            hostId: info?.hostId || '',
            hostName: info?.hostName || '',
        });
        return;
    }

    if (event.type === 'session') {
        conversation.providerSessionId = event.sessionId;
    }
    // The runtime is not signed in. The chat offers a Sign in for the account
    // this conversation runs on, so that goes with the event; and the query
    // that found no login is replaced on the next message, so it starts again
    // reading the one the sign-in writes rather than carrying on without it.
    if (event.type === 'error' && event.code === 'signInNeeded') {
        // The runtime the conversation is on, which the shared Claude module
        // cannot tell apart from the inside (Claude Code or Claude Desktop).
        event.provider = conversation.provider || event.provider;
        event.accountId = conversation.accountId || accounts.DEFAULT_ID;
        conversation.needsRestart = true;
    }
    // Held so a panel can be told how this conversation is being paid for
    // without waiting for the next turn to say so again.
    if (event.type === 'account') {
        conversation.account = event;
        lastAccount = event;
    }
    // Plan windows a runtime reports as it goes, already in the limits
    // page's shape. Not a transcript item: it describes the account.
    if (event.type === 'limits') {
        if (Array.isArray(event.windows) && event.windows.length) {
            limits.recordWindows(conversation.provider, conversation.accountId, event.windows);
        }
        return;
    }
    if (event.type === 'rate-limit') {
        conversation.rateLimit = event;
        // The plan's own figure, so it is the account's, not the chat's: kept
        // where the settings page reads every account's limits from.
        const window = limits.fromClaudeEvent(event);
        if (window) limits.recordWindows(conversation.provider, conversation.accountId, [window]);
    }
    // Started early for a draft nobody has sent yet (see `warm`). What the
    // runtime says on the way up is kept above as state, and none of it
    // reaches the transcript before a message does: an event would make an
    // empty conversation one with content, listed and saved, for a draft the
    // person may well delete.
    if (conversation.warmOnly) {
        // Gone before the message: the send starts it again rather than
        // writing into a query that is no longer there.
        if (event.type === 'closed' || event.type === 'error') conversation.session = null;
        return;
    }
    if (event.type === 'result') {
        conversation.busy = false;
        conversation.costUsd += event.costUsd || 0;
        limits.recordTurn(conversation.provider, conversation.accountId, {
            usage: event.usage,
            costUsd: event.costUsd,
            isError: event.isError,
            // For the usage page's breakdown: the model the runtime said it
            // ran, else the one the conversation asked for.
            modelUsage: event.modelUsage || null,
            model: event.model || conversation.reportedModel || effectiveSettings(conversation).model || '',
            conversationId: conversation.id,
        });
    }
    if (event.type === 'error' || event.type === 'closed') {
        conversation.busy = false;
    }
    // The turn is over, so the desktop is let go whether or not a run is
    // still open to close. endRun does it too, but only for a turn with a
    // run of its own: a message sent into a turn still going shares the
    // first one's run, which the first result closes, so the second turn's
    // result found no run, nothing let go, and the desktop stayed held
    // after the turn had finished.
    if (event.type === 'result' || event.type === 'error' || event.type === 'closed') {
        computer.release(conversation.id);
        spaceyard.release(conversation.id);
        // What the turn did in each app goes to whoever revises that app's
        // map of procedures, once things are quiet. See learnProcedures.
        learnProcedures(conversation, event.type === 'result' && !event.isError
            ? 'the agent finished and replied'
            : 'early, on an error or a stop');
        // A steer the agent never got to read, because no tool call came
        // after it: a finished turn sends it on as the next message, after
        // this event is in the log; a failed one says it was not delivered.
        if (conversation.steers?.length) {
            if (event.type === 'result') setTimeout(() => flushSteers(conversation), 0);
            else dropSteers(conversation, 'the turn ended with an error');
        }
    }
    // A turn the runtime started by itself, to pass on what a subagent
    // brought back after the turn that sent it had ended. It is work like
    // any other, so it is shown as work and logged as a run.
    if (event.type === 'turn-resumed') {
        conversation.busy = true;
        computer.resume(conversation.id);
        spaceyard.resume(conversation.id);
        if (!conversation.runId) {
            beginRun(conversation, {
                kind: conversation.runKind || 'interactive',
                trigger: { source: 'subagent' },
                policy: conversation.runPolicy,
                title: conversation.title,
            });
        }
    }
    if (event.type === 'tool-call' && !event.local) {
        recordToolActivity(conversation, event);
    }
    // Whose window it is, so a panel shows it only while that runtime is the
    // one answering: a reading from before a switch is about another model.
    if (event.type === 'context') {
        if (event.model) conversation.reportedModel = String(event.model);
        emit(conversation, { ...event, provider: conversation.provider || '' });
        return;
    }
    // What the runtime has running in the background, for the badge over the
    // composer. State, not history: not a run step.
    if (event.type === 'background-tasks') {
        emit(conversation, event);
        return;
    }
    // What the model is in the middle of (writing a call, the history being
    // summarised), for the chat's working line. True only for the moment it
    // is said, so it goes to the windows and nowhere else: not the log, the
    // file or the runs, and a panel opened later is not told something that
    // has since stopped being so. The next event says where the turn went.
    if (event.type === 'activity') {
        notify('ai-event', { conversationId: conversation.id, event: { ...event, at: Date.now() } });
        return;
    }
    emit(conversation, event);
    recordRunEvent(conversation, event);
    if (conversation.queuedAnswers?.length) {
        if (event.type === 'result' && !event.isError && event.subtype !== 'cancelled') {
            flushQueuedAnswers(conversation);
        } else if (event.type === 'result' || event.type === 'error' || event.type === 'closed') {
            dropQueuedAnswers(conversation, event.type === 'result' ? 'the turn was cancelled' : 'the turn ended with an error');
        }
    }
}

/* ------------------------------------------------------------------ *
 * Runs
 *
 * Every turn a person sends is a run: created when the message goes, closed
 * by the provider's result. The tool calls in between are its steps, written
 * pending before they run and complete after, which is what the run log is
 * for. Nothing here changes what a conversation does; it writes down what it
 * did, and stops it when a budget says so.
 * ------------------------------------------------------------------ */

function beginRun(conversation, { kind = 'interactive', trigger = { source: 'window' }, policy, title, resumeRunId = '' } = {}) {
    try {
        let runId = resumeRunId;
        if (runId) {
            runs.start(runId);
        } else {
            const run = runs.create({
                agentId: conversation.agentId,
                kind,
                trigger,
                policy,
                conversationId: conversation.id,
                jobId: conversation.jobId || '',
                title: title || conversation.title || '',
            });
            runs.start(run.id);
            runId = run.id;
        }
        runs.beginStep(runId, { kind: 'turn', name: 'turn' });
        conversation.runId = runId;
        conversation.quietRunId = conversation.remembering ? runId : '';
        emit(conversation, { type: 'run-started', runId, kind });
        runHooks(conversation, 'run-start', { kind, title: conversation.title || '' }).catch(() => {});
        return runId;
    } catch (error) {
        console.error('Could not start a run:', error.message);
        return '';
    }
}

// conversationId -> Set of resolve, for a parent waiting on a child's run.
const runWaiters = new Map();

/**
 * The follow-up that asks the agent to keep what it learned, when the
 * setting is on and the turn did real work. Off by default; see settings.
 */
const REMEMBER_PROMPT = 'Before we move on: if this turn taught you anything worth keeping for next time, '
    + 'save it with remember, one subject per note: a rule for how the user wants things done in every task, '
    + 'a fact about a machine or a project, or what a fix turned out to be. Keep the lasting lesson, not the '
    + 'steps, and if a note you were shown is now out of date, rewrite it with replaces instead of adding '
    + 'another. If there is nothing worth keeping, reply with exactly: nothing to keep.';

/**
 * What the user said before the message being sent (which is already in the
 * log), for the memory search: "ok, commit it" is about what came before.
 */
function previousMessage(conversation) {
    let seen = 0;
    for (let index = conversation.events.length - 1; index >= 0; index -= 1) {
        const event = conversation.events[index];
        if (event.type !== 'user-message' || !event.text) continue;
        seen += 1;
        if (seen === 2) return String(event.text).slice(0, 1000);
    }
    return '';
}

/** The agent's last reply in a conversation, for a run's result. */
function lastReply(conversation) {
    for (let index = conversation.events.length - 1; index >= 0; index -= 1) {
        const event = conversation.events[index];
        if (event.type === 'user-message') break;
        // A subagent's words are its report to the agent, not the reply.
        if (event.type === 'assistant-text' && event.text && !event.parentId) return String(event.text).slice(0, 4000);
    }
    return '';
}

/** Close the run a conversation is on, whichever way the turn ended. */
function endRun(conversation, status, detail = {}) {
    // The mouse is held for a turn, never longer: the badge goes and the
    // person has their desk back, whichever way the turn ended.
    computer.release(conversation.id);
    spaceyard.release(conversation.id);
    const runId = conversation.runId;
    if (!runId) return;
    conversation.runId = '';
    // The note-taking turn after a real one is not news of its own.
    const quiet = runId === conversation.quietRunId;
    const unattended = conversation.runKind !== 'interactive';
    try {
        const turn = runs.openStep(runId, 'turn');
        if (turn) runs.endStep(runId, turn.seq, { status: status === 'done' ? 'complete' : 'interrupted', output: detail.reason || '' });
        const result = { ...detail, summary: lastReply(conversation) };
        if (status === 'done') runs.finish(runId, result);
        else if (status === 'cancelled') runs.cancel(runId, detail.reason || '');
        else runs.fail(runId, detail.reason || '', result);
        emit(conversation, { type: status === 'done' ? 'run-finished' : status === 'cancelled' ? 'run-cancelled' : 'run-failed', runId, ...detail });
    } catch (error) {
        console.error('Could not close a run:', error.message);
    }

    runHooks(conversation, 'run-end', { status, title: conversation.title || '', summary: lastReply(conversation).slice(0, 2000) }).catch(() => {});

    // A finished turn is when the notebook may have grown; whether it is
    // worth tidying, and when, is scheduleMemoryTidy's to say.
    if (status === 'done') scheduleMemoryTidy(conversation.agentId);

    // Settle a board task owned by this conversation and unlock any dependent tasks.
    if (conversation.taskId) {
        settleBoardTask(conversation, status, detail);
    }

    // A parent waiting on this run is told, whichever way it went.
    const waiting = runWaiters.get(conversation.id);
    if (waiting) {
        runWaiters.delete(conversation.id);
        const outcome = { status, runId, summary: lastReply(conversation), reason: detail.reason || '' };
        for (const settle of waiting) settle(outcome);
    } else {
        reportToParent(conversation, status);
    }

    if (unattended) {
        // The job's conversation is put down once its turn is over: the
        // process behind it is the expensive half, and the transcript stays
        // for the Runs page and the history menu. Delivery is the
        // scheduler's, through the run-ended hook.
        setTimeout(() => { park(conversation.id).catch(() => {}); }, 0);
        return;
    }

    const hasQueuedAnswers = Boolean(conversation.queuedAnswers?.length);

    // Finished while the person was elsewhere.
    if (status === 'done' && !quiet && !hasQueuedAnswers && unseen(conversation)) {
        toast({
            title: `${conversation.title || 'The agent'} is done`,
            body: lastReply(conversation).replace(/\s+/g, ' ').slice(0, 200),
            conversationId: tabFor(conversation),
            runId,
            // Played with the sound picked in Settings rather than the chime.
            kind: 'done',
        });
    }

    // The built-in run-end hook: one more turn to write down what was
    // learned, only after a turn that did real work, and never after itself.
    const remembers = resolved(conversation.agentId);
    if (status === 'done' && !hasQueuedAnswers && !conversation.remembering && remembers.memory !== false && remembers.autoRemember) {
        let calls = 0;
        try { calls = runs.get(runId)?.toolCalls || 0; } catch { calls = 0; }
        if (calls >= 3) {
            conversation.remembering = true;
            setTimeout(() => {
                send(conversation.id, REMEMBER_PROMPT)
                    .catch(() => {})
                    .finally(() => { conversation.remembering = false; });
            }, 0);
            return;
        }
    }
    conversation.remembering = false;
}

/* ------------------------------------------------------------------ *
 * Tidying the memory
 * ------------------------------------------------------------------ */

/**
 * How long an agent has to be quiet before its notebook is tidied: long
 * enough that a tidy does not land between two turns of the same task, and
 * so does not change a note the agent is about to be shown.
 */
const TIDY_QUIET = 3 * 60 * 1000;
const tidyTimers = new Map();
const tidying = new Set();

/** Whether a conversation of this agent is mid-turn, so a tidy waits for it. */
function agentBusy(agentId) {
    for (const conversation of conversations.values()) {
        if (conversation.agentId === agentId && conversation.busy) return true;
    }
    return false;
}

/**
 * Tidy this agent's notes once it has been quiet a while, if they are due
 * (see `tidyState` in memory.js: about once a day, and only once enough has
 * changed). Off with the agent's memory, or with `memoryTidy`.
 */
function scheduleMemoryTidy(agentId) {
    if (!agentId) return;
    let current;
    try {
        current = resolved(agentId);
    } catch {
        return;
    }
    if (current.memory === false || current.memoryTidy === false) return;
    if (!memory.tidyState(agentId).due) return;
    clearTimeout(tidyTimers.get(agentId));
    const timer = setTimeout(() => {
        tidyTimers.delete(agentId);
        if (agentBusy(agentId)) {
            scheduleMemoryTidy(agentId);
            return;
        }
        tidyMemory(agentId).catch(() => {});
    }, TIDY_QUIET);
    timer.unref?.();
    tidyTimers.set(agentId, timer);
}

/**
 * Tidy one agent's notes now: the runtime it runs on is asked what to merge,
 * rewrite, refile and put away (see memory-tidy.js), and memory.js applies
 * what it is allowed to. Asked from the Memory page, every note is shown;
 * on a schedule, a big notebook is tidied where it changed.
 */
async function tidyMemory(agentId, { manual = false } = {}) {
    const id = String(agentId || agents.activeId());
    if (tidying.has(id)) return { success: false, message: 'These notes are being tidied already.' };
    const current = resolved(id);
    if (current.memory === false) return { success: false, message: 'This agent\'s memory is switched off.' };
    const provider = PROVIDERS[current.provider];
    if (typeof provider?.title !== 'function') {
        return { success: false, message: 'This agent\'s runtime cannot be asked to tidy its notes.' };
    }
    const batches = memory.tidyBatches(id, { full: manual });
    if (batches.reduce((sum, batch) => sum + batch.length, 0) < 2) return { success: true, applied: false, counts: {}, changes: 0 };

    const core = memory.core(id);
    tidying.add(id);
    notify('memory-tidy', { agentId: id, running: true });
    try {
        // One question a batch, one after the other, and what they decided
        // applied together, so the tidy is one change to review and undo. A
        // batch that fails costs only its own notes.
        const ops = [];
        let failure = '';
        let answered = 0;
        for (const notes of batches) {
            const plan = await memoryTidy.ask(provider, {
                settings: current,
                notes,
                ruleChars: core.ruleChars,
                ruleBudget: core.ruleBudget,
            });
            if (plan.ok) {
                answered += 1;
                ops.push(...plan.ops);
            } else {
                failure = plan.error;
            }
        }
        if (answered === 0) {
            memory.tidyFailed(id, failure);
            return { success: false, message: failure };
        }
        const result = memory.applyTidy(id, ops, { by: current.provider });
        if (!result.applied) return { success: false, message: result.message };
        return { success: true, ...result };
    } catch (error) {
        memory.tidyFailed(id, error.message);
        return { success: false, message: error.message };
    } finally {
        tidying.delete(id);
        notify('memory-tidy', { agentId: id, running: false });
    }
}

/* ------------------------------------------------------------------ *
 * Procedures: revising an app's map after a turn in it. See procedures.js
 * for the map and the gate a change has to pass, and procedure-refine.js
 * for the question.
 * ------------------------------------------------------------------ */

/** Whether an agent keeps maps of how apps go: with its memory, and by their own switch. */
function proceduresOn(current) {
    return current?.memory !== false && current?.procedures !== false;
}

/**
 * How long after a turn its app's map is revised. Long enough that a
 * follow-up sent straight away is answered first, and that turns close
 * together are one question to the runtime, not several.
 */
const REFINE_QUIET = 20 * 1000;
// `${agentId}\n${app}` -> { agentId, app, steps, asked, ending, timer }
const refineQueue = new Map();
const refining = new Set();

/** What the user asked in the turn just ended, for whoever revises a map from it. */
function lastUserMessage(conversation) {
    const events = conversation.events || [];
    for (let index = events.length - 1; index >= 0; index -= 1) {
        const event = events[index];
        if (event.type === 'user-message' && event.text) return String(event.text);
    }
    return '';
}

/**
 * A turn is over: what it did on the desktop, app by app, is queued for the
 * refiner. Only a turn that did some work in an app, and only when it showed
 * something the map does not already hold: a turn that walked the map from
 * step to step with nothing going wrong has nothing to add, and asking would
 * be a model call spent to be told so.
 */
function learnProcedures(conversation, ending) {
    let turn;
    try {
        turn = procedures.endTurn(conversation.id);
    } catch (error) {
        console.error('Could not close a turn\'s procedures:', error.message);
        return;
    }
    if (!turn.segments.length) return;
    let current;
    try {
        current = resolved(conversation.agentId);
    } catch {
        return;
    }
    if (!proceduresOn(current)) return;
    const asked = secrets.scrub(lastUserMessage(conversation)).slice(0, 400);
    for (const segment of turn.segments) {
        if (segment.acted < procedures.MIN_STEPS) continue;
        if (segment.failed === 0 && segment.located === segment.acted) continue;
        const key = `${conversation.agentId}\n${segment.app}`;
        const held = refineQueue.get(key);
        clearTimeout(held?.timer);
        const entry = {
            agentId: conversation.agentId,
            app: segment.app,
            steps: [...(held?.steps || []), ...segment.steps],
            asked,
            ending,
        };
        entry.timer = setTimeout(() => {
            refineQueue.delete(key);
            refineProcedures(entry).catch(() => {});
        }, REFINE_QUIET);
        entry.timer.unref?.();
        refineQueue.set(key, entry);
    }
}

/**
 * Revise one app's map from what a turn did in it: the runtime the agent runs
 * on is asked for an edit set, and procedures.js applies it if the structure
 * holds, on trial. One at a time per app; a turn that ends while one is being
 * asked waits its own quiet and is asked after.
 */
async function refineProcedures({ agentId, app, steps, asked = '', ending = '' }) {
    const key = `${agentId}\n${app}`;
    if (refining.has(key)) return { success: false, message: 'This map is being revised already.' };
    let current;
    try {
        current = resolved(agentId);
    } catch (error) {
        return { success: false, message: error.message };
    }
    if (!proceduresOn(current)) return { success: false, message: 'This agent keeps no maps of procedures.' };
    const provider = PROVIDERS[current.provider];
    if (typeof provider?.title !== 'function') {
        return { success: false, message: 'This agent\'s runtime cannot be asked to revise its procedures.' };
    }
    refining.add(key);
    try {
        const input = procedures.refineInput(agentId, app, steps);
        const plan = await procedureRefine.ask(provider, { settings: current, input, asked, ending });
        if (!plan.ok) return { success: false, message: plan.error };
        if (plan.empty) return { success: true, applied: false };
        const result = procedures.apply(agentId, app, plan.edits, {
            by: 'refiner',
            reason: `Learned from a turn in ${input.title}`,
            about: input.about ? '' : plan.about,
        });
        return { success: true, ...result };
    } catch (error) {
        return { success: false, message: error.message };
    } finally {
        refining.delete(key);
    }
}

/** Whether a tidy of this agent's notes is under way, for the page's button. */
function memoryTidyRunning(agentId) {
    return tidying.has(String(agentId || agents.activeId()));
}

/* ------------------------------------------------------------------ *
 * Delegation
 *
 * One primitive: a conversation opens a child conversation, sends it a
 * brief, and waits for its run to end. The child is another agent's when
 * the brief names one, and the same agent's otherwise; a fan-out is the
 * same thing once per host, each child pinned to its host, run a few at
 * a time. A child never gets a looser policy than its parent, and the
 * chain stops at two deep: a hand-off is where work goes silent, and a
 * chain nobody is reading is already too long at three.
 * ------------------------------------------------------------------ */

const MAX_DELEGATION_DEPTH = 2;
const FAN_OUT_CONCURRENCY = 4;
const DELEGATION_TIMEOUT = 60 * 60 * 1000;

function findAgent(nameOrId) {
    const wanted = String(nameOrId || '').trim().toLowerCase();
    if (!wanted) return null;
    return agents.snapshot().agents.find(agent => agent.id === nameOrId || agent.name.toLowerCase() === wanted) || null;
}

/**
 * Wait for a conversation's run to end, whichever way.
 *
 * Registered before the message goes, so a turn that ends at once is not
 * missed. `cancel` is for a message that never went. Out of time, a hidden
 * run is stopped (`stop`), since nobody else is watching it; one in a tab is
 * only no longer waited for.
 */
function waitForRun(conversation, { reason = 'The run took too long.', stop = true } = {}) {
    let settle = null;
    let timer = null;
    const forget = () => {
        const waiting = runWaiters.get(conversation.id);
        if (!waiting) return;
        waiting.delete(settle);
        if (waiting.size === 0) runWaiters.delete(conversation.id);
    };
    const ended = new Promise((resolve) => {
        settle = (outcome) => {
            clearTimeout(timer);
            resolve(outcome);
        };
        timer = setTimeout(() => {
            forget();
            if (stop) interrupt(conversation.id).catch(() => {});
            resolve({ status: 'failed', reason, summary: lastReply(conversation) });
        }, DELEGATION_TIMEOUT);
        if (!runWaiters.has(conversation.id)) runWaiters.set(conversation.id, new Set());
        runWaiters.get(conversation.id).add(settle);
    });
    const cancel = () => {
        forget();
        clearTimeout(timer);
    };
    return { ended, cancel };
}

/**
 * A conversation this one started, finishing a turn nobody was waiting on.
 * The parent gets a line in its chat saying so, with the start of what the
 * child said, and the whole of it for its next turn. So the parent is free
 * to report its own part and stop, rather than sit waiting for the other to
 * finish, and nothing the child found is lost.
 */
function reportToParent(child, status) {
    if (!child.spawnedFrom) return;
    const parent = conversations.get(child.spawnedFrom);
    if (!parent) return;
    const said = lastReply(child);
    const title = child.title || 'The conversation you started';
    const how = status === 'done' ? 'finished' : status === 'cancelled' ? 'was stopped' : 'stopped on an error';
    const opening = said.replace(/\s+/g, ' ').slice(0, 280);
    emit(parent, {
        type: 'notice',
        tone: status === 'done' ? 'info' : 'warn',
        // News about another conversation: the parent may be mid-turn, and
        // that turn is not over because a child's is.
        keepTurn: true,
        text: `"${title}" ${how}.${opening ? ` ${opening}${said.length > 280 ? '…' : ''}` : ''}`,
    });
    parent.pendingNote = [
        parent.pendingNote,
        `The conversation you started, "${title}" (${child.id}), ${how}. What it said last:\n${said.slice(0, 4000)}`,
    ].filter(Boolean).join('\n\n');
    archive.save(parent.id);
}

/** The child's cost is the parent's cost. */
function tallyChild(parent, outcome) {
    try {
        const childRun = runs.get(outcome.runId);
        if (parent.runId && childRun) runs.tally(parent.runId, { costUsd: childRun.costUsd });
    } catch { /* counted nowhere, which is the lesser harm */ }
}

/** Most tabs one fan-out opens: past that it is a wall of tabs, not a view. */
const MAX_OPENED_FAN_OUT = 12;

async function runChild(parent, { agentId, brief, hostIds = [], title = '', open = false, approval = '' }) {
    const checked = validateChildApproval(parent, approval);
    if (checked.error) return { error: checked.error };
    const created = create({
        agentId,
        scope: hostIds.length ? 'targets' : (parent.scope === 'targets' ? 'targets' : 'global'),
        hostIds: hostIds.length ? hostIds : parent.hostIds,
        sessionIds: hostIds.length ? [] : parent.sessionIds,
    });
    const child = conversations.get(created.conversationId);
    child.parentId = parent.id;
    child.depth = (parent.depth || 0) + 1;
    child.title = secrets.scrub(title || `${parent.title || 'Delegated'} → ${agents.get(agentId)?.name || 'agent'}`);
    child.runKind = 'delegated';
    child.runTrigger = { source: 'delegate', parentRunId: parent.runId || '', parentConversationId: parent.id };
    // Keep the parent's pinned model/runtime only for the same agent; another
    // specialist agent runs on its own runtime, with the chosen (or inherited)
    // permission level pinned explicitly.
    if (agentId === parent.agentId && parent.settingsPatch) {
        child.settingsPatch = { ...parent.settingsPatch };
    }
    const appliedApproval = applyChildApproval(parent, child, checked.mode);
    archive.save(child.id);

    // In a tab while it works, when asked: the brief lands where the user
    // can watch it. Its questions still come to the parent as well, since
    // the parent is where the user is waiting.
    const shown = open ? showConversations(parent, [child.id]) : null;

    const waiting = waitForRun(child, { reason: 'The delegated run took too long.' });
    const sent = await send(child.id, brief);
    if (!sent.success) {
        waiting.cancel();
        return { conversationId: child.id, approval: appliedApproval, status: 'failed', reason: sent.message || 'The brief could not be sent.', summary: '' };
    }
    const outcome = await waiting.ended;
    tallyChild(parent, outcome);
    setTimeout(() => { park(child.id).catch(() => {}); }, 0);
    return { conversationId: child.id, agentId, approval: appliedApproval, ...outcome, ...(shown ? { opened: shown.opened } : {}) };
}

function delegateApiFor(conversation) {
    const tooDeep = () => (conversation.depth || 0) >= MAX_DELEGATION_DEPTH;
    return {
        /** Hand a brief to an agent (by name) or to this one, and wait. */
        run: async ({ agent = '', brief, title = '', open = false, approval = '' }) => {
            if (tooDeep()) return { error: `Delegation stops ${MAX_DELEGATION_DEPTH} levels deep. Do this part yourself.` };
            const checked = validateChildApproval(conversation, approval);
            if (checked.error) return { error: checked.error };
            const target = agent ? findAgent(agent) : agents.get(conversation.agentId);
            if (!target) return { error: `There is no agent called "${agent}".` };
            return runChild(conversation, { agentId: target.id, brief, title, open, approval: checked.mode });
        },
        /** The same brief once per host, each child pinned to its host. */
        fanOut: async ({ hostIds, brief, title = '', open = false, approval = '' }) => {
            if (tooDeep()) return { error: `Delegation stops ${MAX_DELEGATION_DEPTH} levels deep. Do this part yourself.` };
            const checked = validateChildApproval(conversation, approval);
            if (checked.error) return { error: checked.error };
            // Only this agent's own hosts: a host id from another agent's
            // inventory is not one it may hand out.
            const hosts = store.getHosts().filter(host => host.agentId === conversation.agentId);
            const wanted = hostIds.map(id => hosts.find(host => host.id === id)).filter(Boolean);
            if (wanted.length === 0) return { error: 'None of those host ids are saved.' };
            const results = [];
            let index = 0;
            const worker = async () => {
                while (index < wanted.length) {
                    const position = index;
                    const host = wanted[position];
                    index += 1;
                    const outcome = await runChild(conversation, {
                        agentId: conversation.agentId,
                        brief: `On the host "${host.name}" (id ${host.id}), and only there:\n\n${brief}`,
                        hostIds: [host.id],
                        title: title ? `${title} · ${host.name}` : `${conversation.title || 'Fan-out'} · ${host.name}`,
                        open: open && position < MAX_OPENED_FAN_OUT,
                        approval: checked.mode,
                    });
                    results.push({ hostId: host.id, host: host.name, ...outcome });
                }
            };
            await Promise.all(Array.from({ length: Math.min(FAN_OUT_CONCURRENCY, wanted.length) }, worker));
            return { results };
        },
        agents: () => agents.snapshot().agents.map(agent => ({ id: agent.id, name: agent.name })),
    };
}

function groupApiFor(conversation) {
    if (conversation.kind !== 'group-member' || !conversation.parentId || !conversation.groupId) {
        return null;
    }
    return {
        handoff: async ({ bot = '', message = '' } = {}) => {
            const groupConv = conversations.get(conversation.parentId);
            const group = groups.get(conversation.groupId);
            if (!groupConv || !group) return { error: 'This group chat is no longer available.' };
            const memberIds = group.memberAgentIds || groupConv.memberAgentIds || [];
            const members = memberIds.map(id => agents.get(id)).filter(Boolean);
            const target = groupChat.resolveMemberTarget(members, bot);
            if (!target) return { error: `No group member matched "${bot}".` };
            if (target.id === conversation.agentId) return { error: 'You cannot hand work off to yourself.' };
            const currentHop = Number(conversation.groupHop) || 0;
            if (currentHop >= groupChat.MAX_GROUP_HOPS) {
                return { error: `Group handoff limit (${groupChat.MAX_GROUP_HOPS}) reached for this turn.` };
            }
            const cleanMessage = String(message || '').trim().slice(0, 12000);
            if (!cleanMessage) return { error: 'Handoff message cannot be empty.' };
            const fromAgent = agents.get(conversation.agentId);
            emit(groupConv, {
                type: 'group-handoff',
                agentId: conversation.agentId,
                agentName: fromAgent?.name || 'Bot',
                toAgentId: target.id,
                toAgentName: target.name,
                text: cleanMessage,
            });
            runGroupMemberTurn(groupConv, target.id, {
                groupReplyOptional: false,
                hop: currentHop + 1,
                handoffFrom: { id: conversation.agentId, name: fromAgent?.name || 'Bot' },
                handoffText: cleanMessage,
            }).catch((err) => {
                console.error('Group handoff turn failed:', err.message);
            });
            return { ok: true, toBot: target.name, toAgentId: target.id };
        },
    };
}

/** Find a member agent holding an unanswered ask_user question in a group chat. */
function pendingGroupQuestionAgentId(events) {
    const list = events || [];
    const settled = new Set();
    for (let i = list.length - 1; i >= 0; i -= 1) {
        const ev = list[i];
        if (!ev) continue;
        if (ev.type === 'user-message') break;
        if (ev.type === 'question-settled' && ev.status !== 'parked') {
            settled.add(ev.requestId);
        } else if (ev.type === 'question-request' && !settled.has(ev.requestId) && ev.agentId) {
            return String(ev.agentId);
        }
    }
    return '';
}

function getOrCreateGroupMemberConversation(groupConv, memberAgentId) {
    if (!groupConv.memberConversationIds || typeof groupConv.memberConversationIds !== 'object') {
        groupConv.memberConversationIds = {};
    }
    const existingId = groupConv.memberConversationIds[memberAgentId];
    let memberConv = existingId ? conversations.get(existingId) : null;
    if (!memberConv || memberConv.agentId !== memberAgentId) {
        const created = create({
            agentId: memberAgentId,
            scope: groupConv.scope || 'global',
            hostIds: groupConv.hostIds || [],
            sessionIds: groupConv.sessionIds || [],
        });
        memberConv = conversations.get(created.conversationId);
        memberConv.kind = 'group-member';
        memberConv.parentId = groupConv.id;
        memberConv.groupId = groupConv.groupId;
        memberConv.groupSyncCursor = 0;
        memberConv.groupHop = 0;
        memberConv.title = `${groupConv.title || 'Group'} · ${agents.get(memberAgentId)?.name || 'Bot'}`;
        groupConv.memberConversationIds[memberAgentId] = memberConv.id;
        archive.save(memberConv.id);
        archive.save(groupConv.id);
    }
    return memberConv;
}

function formatGroupEventsDelta(events, startIndex, selfAgentId) {
    const lines = [];
    const slice = (events || []).slice(Math.max(0, startIndex));
    for (const ev of slice) {
        if (!ev) continue;
        if (ev.type === 'user-message') {
            const parts = [];
            if (ev.replyTo?.text) {
                const who = ev.replyTo.role === 'user'
                    ? 'User'
                    : (ev.replyTo.agentName || 'a bot');
                parts.push(`(replying to ${who}: "${String(ev.replyTo.text).slice(0, 200)}")`);
            }
            if (ev.text) parts.push(groupChat.neutralizeSpeakerLabels(ev.text));
            if (Array.isArray(ev.files) && ev.files.length) {
                parts.push(`[attached files: ${ev.files.map(f => f.name).filter(Boolean).join(', ')}]`);
            }
            if (parts.length) lines.push(`[User]: ${parts.join(' ')}`);
        } else if (ev.type === 'assistant-text' && ev.text) {
            if (ev.agentId === selfAgentId) continue;
            const speaker = ev.agentName || agents.get(ev.agentId)?.name || 'Teammate';
            lines.push(`[${speaker}]: ${groupChat.neutralizeSpeakerLabels(ev.text)}`);
        } else if (ev.type === 'group-handoff' && ev.text) {
            const fromName = ev.agentName || 'Teammate';
            const toName = ev.toAgentName || 'Teammate';
            lines.push(`[Handoff from ${fromName} to ${toName}]: ${groupChat.neutralizeSpeakerLabels(ev.text)}`);
        }
    }
    return lines.join('\n\n');
}

function couldStillBeNoResponse(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return true;
    if (/^[.…]+$/.test(trimmed)) return true;
    return groupChat.NO_RESPONSE.startsWith(trimmed) || groupChat.isExactNoResponse(trimmed);
}

async function runGroupMemberTurn(groupConv, memberAgentId, {
    attachments = [],
    attachedFiles = [],
    groupReplyOptional = false,
    hop = 0,
    handoffFrom = null,
    handoffText = '',
} = {}) {
    const self = agents.get(memberAgentId);
    if (!self) return;
    const group = groups.get(groupConv.groupId);
    const memberIds = group?.memberAgentIds || groupConv.memberAgentIds || [];
    const members = memberIds.map(id => agents.get(id)).filter(Boolean);
    const groupName = group?.name || groupConv.title || 'Group chat';

    const memberConv = getOrCreateGroupMemberConversation(groupConv, memberAgentId);
    memberConv.groupHop = hop;

    if (!groupConv.activeAgentIds) groupConv.activeAgentIds = new Set();
    groupConv.activeAgentIds.add(memberAgentId);
    groupConv.busy = true;
    emit(groupConv, { type: 'agent-start', agentId: memberAgentId, agentName: self.name });

    const endCursor = groupConv.events.length;
    const delta = formatGroupEventsDelta(groupConv.events, memberConv.groupSyncCursor || 0, memberAgentId);
    memberConv.groupSyncCursor = endCursor;

    const contextHeader = groupChat.renderGroupMembersContext({
        groupName,
        members: members.map(m => ({ id: m.id, name: m.name, description: m.description || '' })),
        self: { id: self.id, name: self.name },
        groupReplyOptional,
    });

    const promptSections = [contextHeader];
    if (delta) {
        promptSections.push(`<group_messages>\n${delta}\n</group_messages>`);
    }
    if (handoffFrom && handoffText) {
        promptSections.push(
            `[Handoff from ${handoffFrom.name} (id: ${handoffFrom.id})]:\n${handoffText}`,
        );
    }
    const promptBody = promptSections.join('\n\n');

    let bufferedText = '';
    let committed = !groupReplyOptional;
    let emittedFinalText = false;

    const flushBuffered = () => {
        if (committed) return;
        committed = true;
        if (bufferedText) {
            emit(groupConv, {
                type: 'text-delta',
                text: bufferedText,
                agentId: memberAgentId,
                agentName: self.name,
            });
            bufferedText = '';
        }
    };

    const offObserver = observe((info, ev) => {
        if (info.conversationId !== memberConv.id) return;
        if (!ev || ev.via) return;
        if (ev.type === 'text-delta') {
            if (!committed) {
                bufferedText += String(ev.text || '');
                if (!couldStillBeNoResponse(bufferedText)) {
                    flushBuffered();
                }
            } else {
                emit(groupConv, {
                    type: 'text-delta',
                    text: ev.text,
                    agentId: memberAgentId,
                    agentName: self.name,
                });
            }
            return;
        }
        if (ev.type === 'assistant-text') {
            const checked = groupChat.stripNoResponseReply(ev.text, { allowPlaceholder: groupReplyOptional });
            bufferedText = '';
            if (checked.silent) return;
            committed = true;
            emittedFinalText = true;
            emit(groupConv, {
                ...ev,
                text: checked.text,
                agentId: memberAgentId,
                agentName: self.name,
            });
            return;
        }
        if (ev.type === 'tool-call' || ev.type === 'tool-result' || ev.type === 'tool-progress') {
            flushBuffered();
            emit(groupConv, { ...ev, agentId: memberAgentId, agentName: self.name });
            return;
        }
        if (ev.type === 'thinking-delta' || ev.type === 'thinking-start') {
            if (committed) {
                emit(groupConv, { ...ev, agentId: memberAgentId, agentName: self.name });
            }
            return;
        }
        if (ev.type === 'error' || (ev.type === 'notice' && ev.tone === 'error')) {
            emit(groupConv, { ...ev, agentId: memberAgentId, agentName: self.name });
        }
    });

    try {
        const waiting = waitForRun(memberConv, { reason: `${self.name} timed out in group chat.` });
        const sent = await send(memberConv.id, promptBody, attachments, [], attachedFiles, {});
        if (!sent.success) {
            waiting.cancel();
            emit(groupConv, {
                type: 'error',
                message: `${self.name}: ${sent.message || 'Could not send message.'}`,
                agentId: memberAgentId,
                agentName: self.name,
            });
        } else {
            await waiting.ended;
            if (!emittedFinalText && bufferedText) {
                const checked = groupChat.stripNoResponseReply(bufferedText, { allowPlaceholder: groupReplyOptional });
                if (!checked.silent) {
                    emit(groupConv, {
                        type: 'assistant-text',
                        text: checked.text,
                        agentId: memberAgentId,
                        agentName: self.name,
                    });
                }
            }
        }
    } catch (error) {
        emit(groupConv, {
            type: 'error',
            message: `${self.name}: ${error.message || 'Group turn failed.'}`,
            agentId: memberAgentId,
            agentName: self.name,
        });
    } finally {
        offObserver();
        memberConv.groupSyncCursor = Math.max(memberConv.groupSyncCursor || 0, groupConv.events.length);
        archive.save(memberConv.id);
        groupConv.activeAgentIds.delete(memberAgentId);
        emit(groupConv, { type: 'agent-done', agentId: memberAgentId, agentName: self.name });
        if (groupConv.activeAgentIds.size === 0) {
            groupConv.busy = false;
            emit(groupConv, { type: 'result', agentId: memberAgentId, agentName: self.name });
        }
        archive.save(groupConv.id);
    }
}

async function sendToGroup(conversation, text, attachments = [], tagged = [], attachedFiles = [], options = {}) {
    const channel = CHANNELS.has(options?.channel) ? options.channel : '';
    const group = groups.get(conversation.groupId);
    const memberIds = group?.memberAgentIds || conversation.memberAgentIds || [];
    const members = memberIds.map(id => agents.get(id)).filter(Boolean);
    if (members.length === 0) {
        return { success: false, message: 'This group has no active bots.' };
    }
    conversation.memberAgentIds = members.map(m => m.id);
    if (group?.name) conversation.title = group.name;

    const body = String(text || '').trim();
    const { images, error } = readImages(attachments);
    if (error) return { success: false, message: error };
    const { files, error: filesError } = readFiles(attachedFiles);
    if (filesError) return { success: false, message: filesError };

    const attached = readMentions(tagged, {
        bots: members.map(m => ({ id: m.id, name: m.name })),
        hosts: store.getHosts(),
        snippets: store.getSnippets(),
        proxies: store.getProxies(),
        keys: store.getKeys(),
        notes: memory.list(conversation.agentId),
        servers: agents.get(conversation.agentId)?.mcpServers || [],
        skills: (Array.isArray(tagged) ? tagged : [])
            .filter(entry => entry?.kind === 'skill' && entry?.id)
            .map(entry => skills.get(String(entry.id)))
            .filter(Boolean),
        workspaceFiles: [],
    });
    if (attached.error) return { success: false, message: attached.error };
    const { mentions } = attached;

    if (!body && images.length === 0 && files.length === 0 && mentions.length === 0) {
        return { success: false, message: 'Nothing to send' };
    }

    const rawReply = options?.replyTo && typeof options.replyTo === 'object' ? options.replyTo : null;
    const replyText = rawReply && typeof rawReply.text === 'string' ? rawReply.text.trim().slice(0, 2000) : '';
    const replyTo = replyText
        ? {
            id: String(rawReply.id || '').slice(0, 120),
            role: rawReply.role === 'user' ? 'user' : 'assistant',
            text: replyText,
            ...(rawReply.agentId ? { agentId: String(rawReply.agentId).slice(0, 80) } : {}),
            ...(rawReply.agentName ? { agentName: String(rawReply.agentName).slice(0, 80) } : {}),
        }
        : null;

    const waitingAgentId = pendingGroupQuestionAgentId(conversation.events);

    emit(conversation, {
        type: 'user-message',
        text: body,
        ...(images.length ? { images } : {}),
        ...(files.length ? { files } : {}),
        ...(mentions.length ? { mentions: stripMentions(mentions) } : {}),
        ...(replyTo ? { replyTo } : {}),
        ...(channel ? { channel } : {}),
    });

    if (groupChat.isStopMessage(body) && conversation.activeAgentIds?.size > 0) {
        await interrupt(conversation.id);
        return { success: true };
    }

    const routed = groupChat.resolveGroupTargets({
        text: body,
        members: members.map(m => ({ id: m.id, name: m.name })),
        explicitMentions: Array.isArray(tagged) ? tagged : [],
        replyToAgentId: replyTo?.role === 'assistant' ? (replyTo.agentId || '') : '',
        waitingAgentId,
    });

    for (const targetAgentId of routed.agentIds) {
        runGroupMemberTurn(conversation, targetAgentId, {
            attachments,
            attachedFiles,
            groupReplyOptional: routed.namesNobody,
            hop: 0,
        }).catch((err) => {
            console.error('Group member turn error:', err.message);
        });
    }

    return { success: true };
}

/* ------------------------------------------------------------------ *
 * Conversations beside this one
 *
 * What delegate does out of sight, done in the open: a conversation the
 * agent starts or branches is a chat like one the user starts, in a tab of
 * its own when there is a window, and it carries on after this turn unless
 * the agent waits for it. The rules are a hand-off's: never a looser policy
 * than the conversation that made it, two deep at most, and a handful
 * working at once, since each is a runtime of its own.
 * ------------------------------------------------------------------ */

const MAX_WORKING_CHILDREN = 6;

/** How long check_conversations waits for a conversation before saying how far it has got. */
let CHECK_WAIT = 60 * 1000;

/** Conversations this one started, branched or delegated to. */
function childrenOf(conversation) {
    return [...conversations.values()].filter(entry => (
        entry.spawnedFrom === conversation.id || entry.parentId === conversation.id
    ));
}

/** Open conversations as tabs, beside the one that asked. */
function showConversations(asker, conversationIds, { focus = false } = {}) {
    if (!hasWindow()) return { opened: false, reason: 'No window is open; it is on the Conversations page.' };
    const result = openTabs(conversationIds, { near: asker.id, focus });
    return result?.success
        ? { opened: true }
        : { opened: false, reason: result?.message || 'The window did not open it.' };
}

/**
 * This computer's apps, for one conversation. The rules are computer.js's;
 * what it needs from here is what only the conversation knows, read fresh on
 * every call: its title, what kind of run it is, the agent's settings and
 * name, a question card to ask the user on, and its secrets to type from.
 */
function computerApiFor(conversation) {
    return computer.apiFor({
        id: conversation.id,
        title: () => conversation.title,
        runKind: () => conversation.runKind,
        settings: () => effectiveSettings(conversation),
        agentName: () => agents.get(conversation.agentId)?.name || '',
        ask: payload => requestQuestion(conversation, payload),
        resolveSecrets: text => secrets.forAgent(conversation.agentId).resolve(text),
        // Whether the runtime answering can be shown a screenshot.
        canSee: () => PROVIDERS[effectiveSettings(conversation).provider]?.supportsImages === true,
        // The conversations that started this one, nearest first: an agent
        // started to work beside its parent may control what the parent was
        // allowed to, without the user being asked again.
        lineage: () => {
            const chain = [];
            let current = conversation;
            while (chain.length < 3) {
                const up = current.spawnedFrom || current.parentId;
                if (!up || chain.includes(up)) break;
                chain.push(up);
                current = conversations.get(up);
                if (!current) break;
            }
            return chain;
        },
    });
}

// conversationId -> Map(uuid -> sandbox screen entry)
const conversationSandboxes = new Map();
// uuid -> Array<{ port, url, token?, expiresAt? }>
const sandboxPorts = new Map();
// Sandboxes confirmed stopped or destroyed, so a persisted computerTarget does
// not reopen a dead screen after a restart (cleared if the sandbox starts again).
const stoppedSandboxes = new Set();

function notifySandboxWatchers(uuid) {
    const id = String(uuid || '').trim();
    if (!id) return;
    const affected = [];
    for (const [conversationId, tracked] of conversationSandboxes.entries()) {
        if (tracked.has(id)) {
            const conv = conversations.get(conversationId);
            if (conv) affected.push(...sandboxAncestors(conv));
        }
    }
    for (const conv of conversations.values()) {
        if (conv.computerTarget?.uuid === id) affected.push(...sandboxAncestors(conv));
    }
    if (affected.length > 0) notifySandboxes(affected);
}

function setSandboxPorts(uuid, ports) {
    const id = String(uuid || '').trim();
    if (!id) return;
    const clean = spaceyard.pruneExpiredPorts(
        (Array.isArray(ports) ? ports : []).map(spaceyard.normalizePort).filter(Boolean),
    );
    if (clean.length > 0) sandboxPorts.set(id, clean);
    else sandboxPorts.delete(id);
    notifySandboxWatchers(id);
}

function upsertSandboxPort(uuid, entry) {
    const id = String(uuid || '').trim();
    const norm = spaceyard.normalizePort(entry);
    if (!id || !norm) return;
    const current = spaceyard.pruneExpiredPorts(sandboxPorts.get(id)).filter(p => p.port !== norm.port);
    current.push(norm);
    sandboxPorts.set(id, spaceyard.pruneExpiredPorts(current));
    notifySandboxWatchers(id);
}

function removeSandboxPort(uuid, port) {
    const id = String(uuid || '').trim();
    const portNum = Math.round(Number(port));
    if (!id || !Number.isInteger(portNum)) return;
    const next = spaceyard.pruneExpiredPorts(sandboxPorts.get(id)).filter(p => p.port !== portNum);
    if (next.length > 0) sandboxPorts.set(id, next);
    else sandboxPorts.delete(id);
    notifySandboxWatchers(id);
}

/** This conversation and every ancestor that spawned or delegated to it. */
function sandboxAncestors(conversation) {
    const ids = [];
    const seen = new Set();
    let current = conversation;
    while (current && !seen.has(current.id) && ids.length < 16) {
        seen.add(current.id);
        ids.push(current.id);
        const up = current.parentId || current.spawnedFrom;
        current = up ? conversations.get(up) : null;
    }
    return ids;
}

/** This conversation and every child/descendant it spawned or delegated to. */
function sandboxTree(root) {
    const list = [];
    const seen = new Set();
    const queue = [root];
    while (queue.length > 0 && list.length < 64) {
        const current = queue.shift();
        if (!current || seen.has(current.id)) continue;
        seen.add(current.id);
        list.push(current);
        for (const child of childrenOf(current)) {
            if (!seen.has(child.id)) queue.push(child);
        }
    }
    return list;
}

/** Active cloud sandboxes for a conversation and any subagents it spawned. */
function sandboxes(conversationId) {
    hydrate();
    const root = conversations.get(conversationId);
    if (!root) return { sandboxes: [], activeUuid: '' };

    const byUuid = new Map();
    const consider = (entry, owner, isRoot) => {
        if (!entry || !entry.uuid || stoppedSandboxes.has(entry.uuid)) return;
        const existing = byUuid.get(entry.uuid);
        const merged = {
            uuid: entry.uuid,
            name: entry.name || existing?.name || '',
            os: entry.os === 'windows' ? 'windows' : (existing?.os || 'linux'),
            image: entry.image || existing?.image || '',
            status: entry.status || existing?.status || 'running',
            watchUrl: entry.watchUrl || existing?.watchUrl || spaceyard.watchUrl(entry.uuid),
            exposedPorts: spaceyard.pruneExpiredPorts(sandboxPorts.get(entry.uuid)),
            primary: isRoot ? Boolean(entry.primary) : Boolean(existing?.primary),
            fromSubagent: existing ? (existing.fromSubagent && !isRoot) : !isRoot,
            sourceTitle: isRoot ? '' : (existing?.sourceTitle || owner.title || ''),
            addedAt: existing ? Math.min(existing.addedAt, entry.addedAt || Date.now()) : (entry.addedAt || Date.now()),
            lastUsedAt: Math.max(existing?.lastUsedAt || 0, entry.lastUsedAt || 0),
        };
        byUuid.set(entry.uuid, merged);
    };

    for (const member of sandboxTree(root)) {
        const isRoot = member.id === root.id;
        const tracked = conversationSandboxes.get(member.id);
        if (tracked) {
            for (const entry of tracked.values()) consider(entry, member, isRoot);
        }
        // Restored from disk with a sandbox still targeted (and Spaceyard still on).
        if (member.computerTarget?.uuid && effectiveSettings(member).spaceyard) {
            const target = member.computerTarget;
            if (!tracked?.has(target.uuid)) {
                consider({
                    ...spaceyard.screenInfo(target, 'running'),
                    primary: isRoot,
                    addedAt: member.updatedAt || Date.now(),
                    lastUsedAt: member.updatedAt || Date.now(),
                }, member, isRoot);
            }
        }
    }

    const list = [...byUuid.values()].sort((a, b) => (a.addedAt - b.addedAt) || a.uuid.localeCompare(b.uuid));
    const primary = list.find(item => item.primary);
    const latest = list.reduce((best, item) => (!best || item.lastUsedAt > best.lastUsedAt ? item : best), null);
    return {
        sandboxes: list.map(({ addedAt, ...rest }) => rest),
        activeUuid: primary?.uuid || latest?.uuid || '',
    };
}

/** Tell every window watching these conversations what sandboxes are up now. */
function notifySandboxes(conversationIds) {
    for (const id of new Set(conversationIds)) {
        const payload = sandboxes(id);
        notify('ai-sandboxes', { conversationId: id, ...payload });
    }
}

/** Drop a sandbox confirmed stopped or destroyed from every conversation's screen drawer. */
function sandboxGone(uuid) {
    const id = String(uuid || '').trim();
    if (!id) return;
    stoppedSandboxes.add(id);
    sandboxPorts.delete(id);
    const affected = [];
    for (const [conversationId, tracked] of conversationSandboxes.entries()) {
        if (tracked.delete(id)) {
            if (tracked.size === 0) conversationSandboxes.delete(conversationId);
            const conv = conversations.get(conversationId);
            if (conv) affected.push(...sandboxAncestors(conv));
        }
    }
    for (const conv of conversations.values()) {
        if (conv.computerTarget?.uuid === id) affected.push(...sandboxAncestors(conv));
    }
    if (affected.length > 0) notifySandboxes(affected);
}

/** Record a sandbox lifecycle event from spaceyard.js and update watchers. */
function noteSandbox(conversation, payload = {}) {
    if (!conversation || !payload) return;
    const { event } = payload;
    const uuid = String(payload.uuid || payload.sandbox?.uuid || '').trim();

    if (event === 'stopped') {
        if (uuid) sandboxGone(uuid);
        return;
    }

    if (event === 'detached') {
        const tracked = conversationSandboxes.get(conversation.id);
        if (tracked) {
            for (const entry of tracked.values()) entry.primary = false;
        }
        notifySandboxes(sandboxAncestors(conversation));
        return;
    }

    if (event === 'port-exposed' && uuid && payload.port) {
        const norm = spaceyard.normalizePort(payload.port);
        if (norm) {
            const current = spaceyard.pruneExpiredPorts(sandboxPorts.get(uuid)).filter(p => p.port !== norm.port);
            current.push(norm);
            sandboxPorts.set(uuid, spaceyard.pruneExpiredPorts(current));
            // Also show the newly exposed sandbox app inline in the chat.
            if (norm.url) {
                emitAppPreview(conversation, {
                    url: norm.url,
                    label: (() => {
                        try { return new URL(norm.url).host; } catch { return `:${norm.port}`; }
                    })(),
                    port: norm.port,
                    source: 'sandbox',
                });
            }
        }
    } else if (event === 'ports' && uuid && Array.isArray(payload.ports)) {
        const clean = spaceyard.pruneExpiredPorts(payload.ports.map(spaceyard.normalizePort).filter(Boolean));
        if (clean.length > 0) sandboxPorts.set(uuid, clean);
        else sandboxPorts.delete(uuid);
    } else if (event === 'port-revoked' && uuid) {
        const portNum = Math.round(Number(payload.port));
        const next = spaceyard.pruneExpiredPorts(sandboxPorts.get(uuid)).filter(p => p.port !== portNum);
        if (next.length > 0) sandboxPorts.set(uuid, next);
        else sandboxPorts.delete(uuid);
        notifySandboxWatchers(uuid);
        return;
    }

    if (!uuid) return;
    stoppedSandboxes.delete(uuid);

    let tracked = conversationSandboxes.get(conversation.id);
    if (!tracked) {
        tracked = new Map();
        conversationSandboxes.set(conversation.id, tracked);
    }

    if (payload.primary) {
        for (const entry of tracked.values()) entry.primary = false;
    }

    const now = Date.now();
    const existing = tracked.get(uuid);
    const info = payload.sandbox || {};
    const status = event === 'starting'
        ? (info.status || 'starting')
        : 'running';

    const next = {
        uuid,
        name: info.name || existing?.name || '',
        os: info.os ? (info.os === 'windows' ? 'windows' : 'linux') : (existing?.os || 'linux'),
        image: info.image || existing?.image || '',
        status,
        watchUrl: info.watchUrl || existing?.watchUrl || spaceyard.watchUrl(uuid),
        primary: payload.primary ? true : Boolean(existing?.primary),
        addedAt: existing?.addedAt || now,
        lastUsedAt: now,
    };
    tracked.set(uuid, next);
    notifySandboxes(sandboxAncestors(conversation));

    // sandbox_command on a sandbox this conversation did not start: look up its
    // name, OS and whether it has a desktop once so its tab is labelled cleanly.
    if (!info.name && !existing?.name) {
        const key = secrets.forAgent(conversation.agentId).resolve(`{{secret:${spaceyard.KEY_NAME}}}`);
        if (key && !key.startsWith('{{')) {
            spaceyard.client(key).get(uuid).then((found) => {
                if (!found) return;
                if (found.desktop === false || (found.status && !['creating', 'starting', 'running'].includes(found.status))) {
                    sandboxGone(uuid);
                    return;
                }
                const live = conversationSandboxes.get(conversation.id)?.get(uuid);
                if (!live) return;
                live.name = String(found.name || live.name || '');
                live.os = found.os === 'windows' ? 'windows' : 'linux';
                live.image = String(found.image || live.image || '');
                live.status = String(found.status || live.status || 'running');
                notifySandboxes(sandboxAncestors(conversation));
            }).catch(() => {});
        }
    }
}

/**
 * A cloud sandbox's side of one conversation, for spaceyard.js: what only the
 * conversation knows, read fresh on every call, and where it keeps which
 * sandbox it works in. That choice is saved with the conversation, so a
 * restart does not quietly turn clicks meant for the sandbox onto this desktop.
 */
function spaceyardStateFor(conversation) {
    return {
        id: conversation.id,
        title: () => conversation.title,
        settings: () => effectiveSettings(conversation),
        canSee: () => PROVIDERS[effectiveSettings(conversation).provider]?.supportsImages === true,
        resolveSecrets: text => secrets.forAgent(conversation.agentId).resolve(text),
        scrub: text => secrets.scrub(text),
        target: () => conversation.computerTarget || null,
        setTarget: (next) => {
            conversation.computerTarget = next || null;
            archive.save(conversation.id);
        },
        onSandbox: (payload) => noteSandbox(conversation, payload),
    };
}

function microsandboxStateFor(conversation) {
    return {
        id: conversation.id,
        settings: () => effectiveSettings(conversation),
        resolveSecrets: text => secrets.forAgent(conversation.agentId).resolve(text),
        scrub: text => secrets.scrub(text),
    };
}

function judge0StateFor(conversation) {
    return {
        id: conversation.id,
        settings: () => effectiveSettings(conversation),
        resolveSecrets: text => secrets.forAgent(conversation.agentId).resolve(text),
        scrub: text => secrets.scrub(text),
    };
}

function wasmerStateFor(conversation) {
    return {
        id: conversation.id,
        settings: () => effectiveSettings(conversation),
        resolveSecrets: text => secrets.forAgent(conversation.agentId).resolve(text),
        scrub: text => secrets.scrub(text),
    };
}

/**
 * Live charts, for one conversation. See live-metrics.js.
 *
 * A watch's start and end are events in the conversation's log, so the chart
 * is in the transcript where the call made it and is still there when the
 * conversation is read back. The samples in between are not: they go to the
 * windows on `ai-metric`, a few times a second, and a window that opens the
 * conversation mid-watch asks for the points so far (`metricSnapshot`). The
 * end event carries the last window of points, which is what a conversation
 * read back later draws.
 *
 * Looked up by id rather than held, so a watch outliving its conversation
 * (deleted mid-watch) writes nowhere.
 */
function metricsApiFor(conversation) {
    const id = conversation.id;
    const owned = watchId => liveMetrics.ownerOf(watchId) === id;
    const hooks = {
        onStart: (watch) => {
            const owner = conversations.get(id);
            if (!owner) return;
            emit(owner, {
                type: 'metric-started',
                watchId: watch.id,
                spec: {
                    title: watch.title,
                    unit: watch.unit,
                    series: watch.names,
                    where: watch.where,
                    command: watch.command,
                    mode: watch.mode,
                    every: watch.every || 0,
                    window: watch.window,
                    startedAt: watch.startedAt,
                    endsAt: watch.endsAt,
                    ...watch.chart,
                },
            });
        },
        onSamples: (watch, batch) => notify('ai-metric', { conversationId: id, watchId: watch.id, ...batch }),
        onEnd: (watch, final) => {
            notify('ai-metric', {
                conversationId: id,
                watchId: watch.id,
                points: [],
                stats: final.stats,
                ended: { status: final.status, reason: final.reason },
            });
            const owner = conversations.get(id);
            if (!owner) return;
            emit(owner, {
                type: 'metric-ended',
                watchId: watch.id,
                status: final.status,
                reason: final.reason,
                points: final.points,
                stats: final.stats,
            });
        },
    };
    return {
        canExec: sessionId => liveMetrics.canExec(sessionId),
        start: (spec, target) => liveMetrics.start({ ...spec, conversationId: id }, target, hooks),
        stop: watchId => owned(watchId) && liveMetrics.stop(watchId, 'Stopped by the agent.'),
        stopAll: () => liveMetrics.stopAll({ conversationId: id, reason: 'Stopped by the agent.' }),
        read: (watchId, options) => (owned(watchId) ? liveMetrics.read(watchId, options) : null),
        list: () => liveMetrics.list(id),
    };
}

/** The points so far of one watch, for a window opening its chart mid-watch. */
function metricSnapshot(watchId) {
    return liveMetrics.snapshot(String(watchId || ''));
}

/** The chart's stop button. */
function stopMetric(watchId) {
    return { stopped: liveMetrics.stop(String(watchId || ''), 'Stopped by the user.') };
}

/* ------------------------------------------------------------------ *
 * Inline live app previews in chat
 *
 * Emitted explicitly by `preview_app`, automatically when a Spaceyard
 * port is exposed, or automatically at the end of a turn when a local
 * dev server URL mentioned in tool output or the reply is live and
 * serving HTML. Deduped per turn by normalised URL so the same app is
 * never embedded twice for one turn.
 * ------------------------------------------------------------------ */

let previewSeq = 0;

function ensurePreviewTurn(conversation) {
    if (!conversation.previewTurn) {
        conversation.previewTurn = { candidates: new Map(), emitted: new Set(), probing: false };
    }
    return conversation.previewTurn;
}

function emitAppPreview(conversation, { url, label = '', port = 0, source = 'tool' } = {}) {
    if (!conversation) return null;
    const normalized = appPreview.normalizePreviewUrl(url, { port, label });
    if (normalized.error) return null;
    const turn = ensurePreviewTurn(conversation);
    if (turn.emitted.has(normalized.url)) return { duplicate: true, ...normalized };
    turn.emitted.add(normalized.url);
    previewSeq += 1;
    const previewId = `pv-${Date.now().toString(36)}-${previewSeq}`;
    emit(conversation, {
        type: 'app-preview',
        previewId,
        url: normalized.url,
        label: normalized.label,
        host: normalized.host,
        port: normalized.port,
        local: normalized.local,
        source,
    });
    return { previewId, ...normalized };
}

function trackAppPreviews(conversation, stamped) {
    if (!conversation || !stamped || stamped.via || stamped.parentId) return;
    if (stamped.type === 'user-message') {
        conversation.previewTurn = { candidates: new Map(), emitted: new Set(), probing: false };
        return;
    }
    if (stamped.type === 'app-preview') {
        if (stamped.url) ensurePreviewTurn(conversation).emitted.add(stamped.url);
        return;
    }
    if (stamped.type === 'tool-result' || stamped.type === 'assistant-text') {
        const text = String(stamped.text || '');
        if (!text || text.indexOf('http') === -1) return;
        const found = appPreview.extractPreviewUrls(text);
        if (found.length === 0) return;
        const turn = ensurePreviewTurn(conversation);
        for (const entry of found) {
            // Re-insert so the most recently mentioned URL is probed first.
            turn.candidates.delete(entry.url);
            turn.candidates.set(entry.url, entry);
        }
        return;
    }
    if (stamped.type === 'result' && !stamped.isError) {
        const turn = conversation.previewTurn;
        if (!turn || turn.probing || turn.candidates.size === 0) return;
        const unseen = [...turn.candidates.values()]
            .filter(entry => !turn.emitted.has(entry.url))
            .reverse()
            .slice(0, 3);
        if (unseen.length === 0) return;
        turn.probing = true;
        const conversationId = conversation.id;
        void (async () => {
            try {
                for (const entry of unseen) {
                    const probe = await appPreview.probePreviewUrl(entry.url, { timeoutMs: 1200, retries: 0 });
                    if (!probe.ok || !probe.isHtml) continue;
                    // Never auto-embed Acestes's own unpackaged dev window inside itself.
                    if (probe.pageTitle === 'Acestes Agent') continue;
                    const live = conversations.get(conversationId);
                    if (!live || live.previewTurn !== turn) return;
                    emitAppPreview(live, {
                        url: entry.url,
                        label: entry.label,
                        port: entry.port,
                        source: 'detected',
                    });
                    return;
                }
            } catch {
                // Best effort; never break a finished turn.
            } finally {
                turn.probing = false;
            }
        })();
    }
}

function previewApiFor(conversation) {
    const id = conversation.id;
    return {
        show: async ({ url = '', port = 0, label = '' } = {}) => {
            const owner = conversations.get(id);
            if (!owner) return { error: 'This conversation is no longer open.' };
            const normalized = appPreview.normalizePreviewUrl(url, { port, label });
            if (normalized.error) return { error: normalized.error };

            const probe = await appPreview.probePreviewUrl(normalized.url, {
                timeoutMs: 1200,
                retries: 2,
                retryDelayMs: 450,
            });
            const emitted = emitAppPreview(owner, {
                url: normalized.url,
                label: normalized.label,
                port: normalized.port,
                source: 'tool',
            });
            if (!emitted) return { error: 'Could not create preview for that URL.' };

            return {
                shown: true,
                url: emitted.url,
                label: emitted.label,
                reachable: Boolean(probe.ok),
                ...(probe.statusCode ? { statusCode: probe.statusCode } : {}),
                ...(probe.ok
                    ? { note: 'The live interactive preview card is now displayed in the chat.' }
                    : { note: `The preview card was added to the chat, but ${emitted.url} did not respond yet (${probe.error || 'not reachable'}). Verify the server is listening and the user can click Retry.` }),
            };
        },
    };
}

/** Probe a local or Spaceyard preview URL from the main process for the renderer card. */
function probePreview(url) {
    return appPreview.probePreviewUrl(String(url || ''), { timeoutMs: 1500, retries: 0 });
}

// The desktop is held by one conversation while it works, and Esc stops that
// conversation's turn.
computer.configure({
    isBusy: conversationId => Boolean(conversations.get(conversationId)?.busy),
    interrupt: conversationId => interrupt(conversationId),
    // Who is at work on the desktop, for the buddy: its notch and the mark
    // beside the cursor are how anyone at the screen knows an agent is
    // driving, from a chat or from the buddy itself. See buddy.js.
    driversChanged: ids => buddy.drivers(ids.map((id) => {
        const conversation = conversations.get(id);
        const agent = conversation ? agents.get(conversation.agentId) : null;
        return { id, title: conversation?.title || '', agent: agent?.name || '' };
    })),
    aimed: (conversationId, label) => buddy.aimed(conversationId, label),
    // The user's hand stopped the drivers (took over, or Esc): the buddy says
    // so, since the helper no longer puts a badge at the top of the screen.
    held: (ids, code) => buddy.held(ids, code),
    // The voice key, pressed while agents drive: the buddy listens, and what
    // is said steers one of them. See `voice` in buddy.js, and `steer`.
    voice: (ids) => {
        // One standing on a question first, since it can go no further
        // without an answer; otherwise the newest.
        const id = [...ids].reverse().find(candidate => waitingCard(candidate)) || ids[ids.length - 1];
        if (id && conversations.get(id)) buddy.voice(id);
    },
    // What an agent did in an app and whether it went through, for the map
    // it keeps of how that app goes: counted, placed in the map, and the map
    // around the new place set aside to go out with the tool's result. What
    // a window or a control is called is scrubbed of any stored secret on
    // the way, as the transcript is. See procedures.js.
    acted: (conversationId, observation) => {
        const conversation = conversations.get(conversationId);
        if (!conversation || !proceduresOn(effectiveSettings(conversation))) return;
        procedures.observe(conversationId, conversation.agentId, {
            ...observation,
            title: secrets.scrub(observation.title || ''),
            label: secrets.scrub(observation.label || ''),
            error: secrets.scrub(observation.error || ''),
        });
    },
});

function conversationsApiFor(conversation) {
    const isChild = (entry) => Boolean(entry)
        && (entry.spawnedFrom === conversation.id || entry.parentId === conversation.id);

    const refusal = () => {
        if ((conversation.depth || 0) >= MAX_DELEGATION_DEPTH) {
            return `Conversations stop ${MAX_DELEGATION_DEPTH} levels deep. Do this part yourself.`;
        }
        if (childrenOf(conversation).filter(entry => entry.busy).length >= MAX_WORKING_CHILDREN) {
            return `${MAX_WORKING_CHILDREN} of the conversations you started are still working. Wait for one to finish.`;
        }
        return '';
    };

    /** What a new conversation takes from this one, before anything is sent. */
    const adopt = (child, title = '') => {
        child.spawnedFrom = conversation.id;
        child.depth = (conversation.depth || 0) + 1;
        // A chat like the user's when this is one; out of sight like a
        // delegated run when this is a job's, which also keeps a job from
        // reaching the job tools through a conversation it started.
        child.runKind = conversation.runKind === 'interactive' ? 'interactive' : 'delegated';
        // Told as an event, like a name the runtime gives it, so the tab
        // and a panel rebuilt from the log say it too.
        if (title) {
            child.title = secrets.scrub(title);
            child.titleSource = '';
            emit(child, { type: 'title', title: child.title });
        }
    };

    /**
     * A message into a child, waited on when asked. While the agent waits,
     * the child's questions come here as well, where the user is; one in no
     * tab at all sends them here for good, or nobody would see them.
     */
    const drive = async (child, message, { wait = false, visible = false } = {}) => {
        if (wait || !visible) child.parentId = conversation.id;
        child.runTrigger = { source: 'agent', parentRunId: conversation.runId || '', parentConversationId: conversation.id };
        const waiting = wait ? waitForRun(child, { stop: !visible }) : null;
        const sent = await send(child.id, message);
        // What the user sends in the tab later is theirs.
        if (child.runKind === 'interactive') child.runTrigger = null;
        if (!sent.success) {
            waiting?.cancel();
            return { error: sent.message || 'The message could not be sent.' };
        }
        if (!waiting) return { status: 'working' };
        const outcome = await waiting.ended;
        tallyChild(conversation, outcome);
        if (visible) child.parentId = '';
        return { status: outcome.status, report: outcome.summary || '', ...(outcome.reason ? { reason: outcome.reason } : {}) };
    };

    /** Open it, send the first message if there is one, and report. */
    const launch = async (child, { message = '', open = true, focus = false, wait = false, approval = '' }) => {
        const shown = open ? showConversations(conversation, [child.id], { focus }) : { opened: false };
        archive.save(child.id);
        const driven = message ? await drive(child, message, { wait, visible: shown.opened }) : { status: 'idle' };
        if (driven.error) return { error: `${driven.error} (conversation ${child.id})` };
        return {
            conversationId: child.id,
            title: child.title || '',
            ...(approval ? { approval } : {}),
            opened: shown.opened,
            ...(open && shown.reason ? { note: shown.reason } : {}),
            ...driven,
        };
    };

    return {
        /** A new conversation, this agent's or another's, with a first message. */
        start: async ({ agent = '', message = '', title = '', open = true, focus = false, wait = false, approval = '' }) => {
            const refused = refusal();
            if (refused) return { error: refused };
            const checked = validateChildApproval(conversation, approval);
            if (checked.error) return { error: checked.error };
            const target = agent ? findAgent(agent) : agents.get(conversation.agentId);
            if (!target) return { error: `There is no agent called "${agent}".` };
            // Pointed where this one is: "another chat" is about the same machines.
            const created = create({
                agentId: target.id,
                scope: conversation.scope,
                sessionId: conversation.boundSessionId,
                sessionIds: conversation.sessionIds,
                hostIds: conversation.hostIds,
            });
            const child = conversations.get(created.conversationId);
            adopt(child, title);
            // On this chat's model when it is the same agent's; otherwise on
            // the start model. The permission level is applied explicitly right
            // after so the agent's choice (or this chat's current level) lands
            // on the child and stays editable in its tab.
            if (target.id === conversation.agentId && conversation.settingsPatch) {
                child.settingsPatch = { ...conversation.settingsPatch };
            } else {
                startOnPick(child.id, { mode: false });
            }
            const appliedApproval = applyChildApproval(conversation, child, checked.mode);
            return launch(child, { message, open, focus, wait, approval: appliedApproval });
        },

        /** One of this agent's conversations, copied up to a turn, carrying on from there. */
        branch: async ({ conversationId = '', turn = 0, message = '', title = '', open = true, focus = false, wait = false, approval = '' }) => {
            const refused = refusal();
            if (refused) return { error: refused };
            const checked = validateChildApproval(conversation, approval);
            if (checked.error) return { error: checked.error };
            hydrate();
            const source = conversations.get(conversationId || conversation.id);
            if (!source || source.agentId !== conversation.agentId) {
                return { error: `There is no conversation ${conversationId} of this agent's. search_conversations lists what there is.` };
            }
            const cut = turnEnd(source.events, turn);
            if (cut.error) return { error: cut.error };
            const copied = copyUpTo(source, cut.end);
            if (!copied.success) return { error: copied.message };
            const child = conversations.get(copied.conversationId);
            adopt(child, title);
            const appliedApproval = applyChildApproval(conversation, child, checked.mode, { inheritFrom: source });
            const launched = await launch(child, { message, open, focus, wait, approval: appliedApproval });
            return launched.error ? launched : { ...launched, from: source.id, turns: cut.turns };
        },

        /** Conversations shown in tabs: this agent's, or ones this one started. */
        open: ({ conversationIds = [], focus = false }) => {
            hydrate();
            const found = [];
            const missing = [];
            for (const id of conversationIds) {
                const entry = conversations.get(id);
                if (entry && (entry.agentId === conversation.agentId || isChild(entry))) found.push(id);
                else missing.push(id);
            }
            if (found.length === 0) return { error: 'None of those are conversations of this agent\'s or ones you started.' };
            return {
                ...showConversations(conversation, found, { focus }),
                conversationIds: found,
                ...(missing.length ? { notFound: missing } : {}),
            };
        },

        /** A follow-up to a conversation this one started. */
        message: async ({ conversationId, message, wait = false }) => {
            const child = conversations.get(conversationId);
            if (!isChild(child)) {
                return { error: 'Only a conversation you started, branched or delegated to from here can be sent a message.' };
            }
            if (child.busy) {
                return { error: 'It is still working on the last message. Wait for it with check_conversations first.' };
            }
            const driven = await drive(child, message, { wait, visible: inTab(child.id) });
            return driven.error ? driven : { conversationId: child.id, ...driven };
        },

        /**
         * What this conversation started and how each is doing, waiting first
         * for the one named in `waitFor` if it is still working.
         */
        check: async ({ waitFor = '' } = {}) => {
            const awaited = waitFor ? conversations.get(waitFor) : null;
            if (waitFor && !isChild(awaited)) return { error: `${waitFor} is not a conversation you started.` };
            let stillGoing = false;
            if (awaited?.busy) {
                // A minute at most. Waiting out a long job in silence left the
                // user looking at an agent that had finished its own part and
                // said nothing for minutes; better to come back with how far
                // the other one has got, and say so.
                const visible = inTab(awaited.id);
                const waiting = waitForRun(awaited, { stop: !visible });
                const outcome = await Promise.race([
                    waiting.ended,
                    new Promise(resolve => setTimeout(() => resolve(null), CHECK_WAIT)),
                ]);
                if (outcome) {
                    tallyChild(conversation, outcome);
                } else {
                    waiting.cancel();
                    stillGoing = true;
                }
            }
            return {
                ...(stillGoing ? {
                    stillWorking: `"${awaited.title || awaited.id}" is still at it; its latest word is below. Tell the user what `
                        + 'you have and where it stands rather than waiting on in silence: its report comes to this '
                        + 'conversation by itself when it finishes.',
                } : {}),
                conversations: childrenOf(conversation).map(entry => ({
                    conversationId: entry.id,
                    title: entry.title || '',
                    agent: agents.get(entry.agentId)?.name || entry.agentId,
                    kind: entry.spawnedFrom === conversation.id ? 'started' : 'delegated',
                    working: Boolean(entry.busy),
                    inTab: inTab(entry.id),
                    lastReply: lastReply(entry).slice(0, 1500),
                })),
            };
        },
    };
}

/* ------------------------------------------------------------------ *
 * Export
 * ------------------------------------------------------------------ */

/**
 * A conversation as Markdown, for a ticket or a hand-over.
 *
 * `full` is the debugging cut: the runtime, model and policy the turn ran
 * under, every tool input as it was sent, and results as they came back
 * rather than the first screen of them. Inputs are the stored events'
 * inputs, which were redacted on the way in, so a password the agent set on
 * a host is a mask here as everywhere else.
 *
 * `messagesOnly` is the conversation as it was spoken: what the user said,
 * what the agent answered and the questions between them, without the tool
 * calls that are most of a long one.
 */
function exportMarkdown(conversationId, { full = false, messagesOnly = false } = {}) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation) return null;
    const agent = agents.get(conversation.agentId);
    const lines = [
        `# ${conversation.title || 'Conversation'}`,
        '',
        `Agent: ${agent?.name || conversation.agentId} · ${new Date(conversation.createdAt).toISOString()} · exported ${new Date().toISOString()}`,
        '',
    ];
    if (full) {
        const current = effectiveSettings(conversation);
        const scope = conversation.scope || {};
        lines.push(
            `Runtime: ${current.provider || '?'} · model ${current.model || 'default'} · effort ${current.effort || 'default'}`,
            `Approvals: ${current.approval || '?'}${conversation.runPolicy?.approvals ? ` (run policy ${conversation.runPolicy.approvals})` : ''}`
                + ` · kind ${conversation.runKind || 'chat'}${conversation.jobId ? ` · job ${conversation.jobId}` : ''}`,
            `Scope: ${scope.mode || 'front'}${Array.isArray(scope.targets) && scope.targets.length ? ` · ${scope.targets.length} targets` : ''}`,
            `Servers: ${(agent?.mcpServers || []).map(server => server.name).join(', ') || 'none'}`,
            `Conversation: ${conversation.id}${conversation.runId ? ` · run ${conversation.runId}` : ''}`,
            '',
        );
    }
    const resultCap = full ? 20000 : 4000;
    const fence = (text, lang = '') => `\`\`\`${lang}\n${String(text || '').replace(/```/g, '``​`')}\n\`\`\``;
    const stamp = (event) => (full && event.at ? ` <sub>${new Date(event.at).toISOString().slice(11, 19)}</sub>` : '');

    /**
     * A result printed under the call it answers, rather than where it fell.
     *
     * An agent that makes three calls at once produces three calls and then
     * three results, and in a flat transcript each result reads as the answer
     * to the call above it, which is the one before. Someone debugging from
     * an export then reasons about the wrong pair. Both events carry the
     * call's id, so they are put back together here.
     */
    const resultFor = new Map();
    for (const event of conversation.events) {
        if (event.type === 'tool-result' && event.id) resultFor.set(event.id, event);
    }
    const printed = new Set();
    const pushResult = (event) => {
        if (!event?.text) return;
        const text = String(event.text);
        lines.push(fence(text.slice(0, resultCap)), '');
        if (text.length > resultCap) lines.push(`_… ${text.length - resultCap} more characters not shown._`, '');
    };

    const spoken = new Set(['user-message', 'steer', 'assistant-text', 'question-request', 'question-settled', 'notice']);
    for (const event of conversation.events) {
        if (messagesOnly && !spoken.has(event.type)) continue;
        // A subagent's work is its own transcript; the messages are the
        // conversation's.
        if (messagesOnly && event.parentId) continue;
        switch (event.type) {
            case 'user-message':
                lines.push(`## You${stamp(event)}`, '', [
                    ...(Array.isArray(event.files) && event.files.length
                        ? event.files.map(entry => `[attached file: ${entry.name}]`) : []),
                    event.text || '',
                ].filter(Boolean).join('\n'), '');
                break;
            case 'steer':
                lines.push(`## You, while the agent worked${stamp(event)}`, '', event.text || '', '');
                break;
            case 'assistant-text':
                lines.push(`## ${event.parentId ? 'Subagent' : 'Agent'}${stamp(event)}`, '', event.text || '', '');
                break;
            case 'tool-call': {
                if (full) {
                    lines.push(`**${event.name}**${stamp(event)}`, '');
                    if (event.input && Object.keys(event.input).length) {
                        lines.push(fence(JSON.stringify(event.input, null, 2), 'json'), '');
                    }
                } else {
                    const input = event.name === 'run_command' ? String(event.input?.command || '') : summarise(event.input);
                    lines.push(`**${event.name}** ${input ? `\`${input.replace(/`/g, '\'')}\`` : ''}`, '');
                }
                // Its own answer, here, whether or not other calls were made
                // in between.
                const answer = resultFor.get(event.id);
                if (answer) {
                    printed.add(answer);
                    pushResult(answer);
                }
                break;
            }
            case 'tool-result':
                // Only the ones no call claimed: a result from a call this
                // conversation no longer holds is still worth reading.
                if (!printed.has(event)) pushResult(event);
                break;
            case 'error':
                lines.push(`> **Error:** ${event.text || event.message || ''}`, '');
                break;
            case 'warning':
                lines.push(`> **Warning:** ${event.message || ''}`, '');
                break;
            case 'approval-settled':
                lines.push(`_Approval: ${event.status}_`, '');
                break;
            case 'question-request':
                if (event.message) lines.push(`## Agent${stamp(event)}`, '', event.message, '');
                lines.push(`> **Agent asked:** ${event.question}`, '');
                break;
            case 'question-settled':
                if (event.answer) lines.push(`> **Answer:** ${event.answer}`, '');
                break;
            case 'notice':
                lines.push(`_${event.text}_`, '');
                break;
            // A live chart: what it watched, and how it ended. The points
            // are a picture's worth of numbers, not a document's.
            case 'metric-started':
                lines.push(`> **Live chart:** ${event.spec?.title || ''} (\`${String(event.spec?.command || '').replace(/`/g, '\'')}\` on ${event.spec?.where || 'unknown'})`, '');
                break;
            case 'metric-ended':
                lines.push(`_Live chart ${event.status || 'ended'}: ${event.reason || ''} ${event.stats?.samples ?? 0} samples._`, '');
                break;
            case 'app-preview':
                lines.push(`> **App preview:** [${event.label || event.url}](${event.url})`, '');
                break;
            default:
                break;
        }
    }
    return lines.join('\n');
}

/**
 * One of an agent's own conversations, for it to read back.
 *
 * Search hands back a line or two around each hit, which is enough to find a
 * conversation and not enough to use it: ten drafts a chat ended on were one
 * long message the search showed a sentence of, and the agent took the
 * sentence for all there was. This is the export the user would otherwise
 * have pasted in. Another agent's conversation is not found, the way search
 * never lists it.
 */
function readConversation(conversationId, { agentId = '', messagesOnly = false } = {}) {
    hydrate();
    const conversation = conversations.get(String(conversationId || ''));
    if (!conversation || (agentId && conversation.agentId !== agentId)) return null;
    return {
        conversationId: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        text: exportMarkdown(conversation.id, { messagesOnly }),
    };
}

/* ------------------------------------------------------------------ *
 * Jobs: the scheduler's way in
 * ------------------------------------------------------------------ */

const JOB_KINDS = { at: 'scheduled', every: 'scheduled', cron: 'scheduled', heartbeat: 'triggered', event: 'triggered', webhook: 'triggered' };

/** The prompt a job's run starts with: the task, and what the door said. */
function jobPrompt(job, { context = '', source = '', unknown = [] } = {}) {
    const parts = [];
    if (unknown.length) {
        parts.push(
            '<resumed>\nThis run was interrupted by the app closing and is resuming. The outcome of these tool calls '
            + 'was lost, so they may or may not have happened. Check before repeating any of them:\n'
            + `${unknown.map(step => `- ${step.name}: ${step.input}`).join('\n')}\n</resumed>`,
        );
    }
    if (context) {
        parts.push(`<trigger source="${source}">\n${context}\n</trigger>`);
    }
    parts.push(
        `<job name="${job.name.replace(/"/g, '\'')}">\nThis is an unattended run started by a job, not a message from the user. `
        + 'Do the task below, then finish with a short report of what you found and what you did: it is delivered to the user as the result. '
        + (job.policy?.approvals === 'read-only'
            ? 'This run is read-only: look, do not change anything, and say what you would have done.'
            : job.policy?.approvals === 'park'
                ? 'Anything that changes a system will wait for the user to approve it, possibly for hours; prefer to gather and report, and ask for a change only when it is the point of the task.'
                : '')
        + '\n</job>',
    );
    parts.push(job.prompt || 'Run the probe result above through your judgement and report.');
    return parts.join('\n\n');
}

/**
 * Start a run for a job: a conversation of its own, the job's policy and
 * pinned model on it, and the prompt sent. Resolves once the turn has been
 * sent; the outcome reaches the scheduler through the run-ended hook.
 */
/** Build the prompt for an isolated worker conversation executing a board task. */
function taskWorkerPrompt(task) {
    const sections = [`Task: ${task.title}`, '', task.brief];

    if (Array.isArray(task.needs) && task.needs.length > 0) {
        const depLines = [];
        for (const depId of task.needs) {
            const dep = tasks.get(depId);
            if (!dep) continue;
            const depSummary = dep.result?.summary || dep.result?.error || '(no summary)';
            depLines.push(`- ${dep.title} (${dep.status}): ${depSummary.slice(0, 1500)}`);
        }
        if (depLines.length > 0) {
            sections.push('', 'Completed prerequisite tasks:', ...depLines);
        }
    }

    const thread = tasks.events(task.id).filter(ev => ev.kind === 'comment' || ev.kind === 'unblocked' || ev.kind === 'progress');
    if (thread.length > 0) {
        const recent = thread.slice(-10).map(ev => `- [${ev.authorName || ev.author}] ${ev.text}`);
        sections.push('', 'Recent thread updates:', ...recent);
    }

    sections.push(
        '',
        'You are running this task on the shared Tasks board in an isolated session. '
        + 'Post concise progress milestones with comment_task if there are several steps, '
        + 'and end with a clear, self-contained summary of the outcome.',
    );
    return sections.join('\n');
}

/** Post a compact non-spammy update back to the front conversation that originated a task. */
function notifyOriginConversation(task, kind, text = '') {
    if (!task || !task.originConversationId || task.delivery?.reportToFront === false) return;
    const origin = conversations.get(task.originConversationId);
    if (!origin) return;
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
    const snippet = cleanText.slice(0, 280);
    const tone = kind === 'done' ? 'info' : 'warn';

    if (task.planId && kind === 'done') {
        const siblings = tasks.byPlan(task.planId);
        const remaining = siblings.filter(entry => tasks.OPEN_STATUSES.includes(entry.status));
        if (remaining.length > 0) return;
        const doneCount = siblings.filter(entry => entry.status === 'done').length;
        const failedCount = siblings.filter(entry => entry.status === 'failed').length;
        const summaryLines = siblings.map(entry => `- ${entry.title} (${entry.status}): ${(entry.result?.summary || entry.result?.error || '').replace(/\s+/g, ' ').slice(0, 200)}`);
        emit(origin, {
            type: 'notice',
            tone: failedCount > 0 ? 'warn' : 'info',
            keepTurn: true,
            text: `Task plan finished (${doneCount}/${siblings.length} done${failedCount ? `, ${failedCount} failed` : ''}). Open Tasks to inspect the full threads.`,
        });
        origin.pendingNote = [
            origin.pendingNote,
            `The task plan (${task.planId}) you created finished:\n${summaryLines.join('\n')}`,
        ].filter(Boolean).join('\n\n');
        archive.save(origin.id);
        return;
    }

    const verb = kind === 'done' ? 'finished' : kind === 'blocked' ? 'needs your input' : kind === 'canceled' ? 'was canceled' : 'failed';
    emit(origin, {
        type: 'notice',
        tone,
        keepTurn: true,
        text: `Task "${task.title}" ${verb}.${snippet ? ` ${snippet}${cleanText.length > 280 ? '...' : ''}` : ''}`,
    });
    origin.pendingNote = [
        origin.pendingNote,
        `Board task "${task.title}" (${task.id}) ${verb}.${cleanText ? `\n${cleanText.slice(0, 4000)}` : ''}`,
    ].filter(Boolean).join('\n\n');
    archive.save(origin.id);
}

function settleBoardTask(conversation, status, detail = {}) {
    try {
        const task = tasks.get(conversation.taskId);
        if (!task || tasks.TERMINAL_STATUSES.has(task.status)) return;
        const summary = lastReply(conversation);
        const authorName = agents.get(conversation.agentId)?.name || '';
        let settled;
        if (status === 'done') {
            settled = tasks.complete(task.id, { summary, authorName });
        } else if (status === 'cancelled') {
            settled = tasks.cancel(task.id, { reason: detail.reason || 'Cancelled.', authorName });
        } else {
            settled = tasks.fail(task.id, { error: detail.reason || 'Task failed.', summary, authorName });
        }
        const finalTask = settled?.task || tasks.get(task.id);
        notifyOriginConversation(finalTask, status === 'done' ? 'done' : status === 'cancelled' ? 'canceled' : 'failed', summary || detail.reason || '');
        if (!task.routineId && finalTask?.delivery?.notify !== false && status !== 'cancelled') {
            toast({
                title: status === 'done' ? `${finalTask.title} finished` : `${finalTask.title} failed`,
                body: (summary || detail.reason || 'Open Tasks to see the details.').replace(/\s+/g, ' ').slice(0, 200),
                conversationId: tabFor(conversation),
                kind: status === 'done' ? 'done' : undefined,
            });
        }
        scheduler.wake();
    } catch (error) {
        console.error('Could not settle board task:', error.message);
    }
}

/**
 * Execute a claimed board task in an isolated worker conversation.
 */
async function startTaskRun(task, { job = null, source = 'board' } = {}) {
    hydrate();
    if (!task) return { error: 'No task provided.' };
    if (!agents.get(task.agentId)) return { error: 'The agent assigned to this task no longer exists.' };

    const created = create({ agentId: task.agentId, scope: 'global' });
    const conversation = conversations.get(created.conversationId);
    conversation.title = task.title;
    conversation.runKind = task.routineId ? 'scheduled' : 'delegated';
    conversation.runTrigger = { source, taskId: task.id, ...(task.routineId ? { jobId: task.routineId } : {}) };
    conversation.runPolicy = runs.normalizePolicy(task.policy);
    conversation.jobId = task.routineId || job?.id || '';
    conversation.taskId = task.id;
    conversation.depth = Math.min(2, (task.depth || 0) + 1);
    conversation.settingsPatch = {
        ...(task.provider ? { provider: task.provider } : {}),
        ...(task.model ? { model: task.model } : {}),
        ...(task.effort ? { effort: task.effort } : {}),
    };
    archive.save(conversation.id);

    const sent = await send(conversation.id, taskWorkerPrompt(task));
    if (!sent.success) return { error: sent.message || 'The task prompt could not be sent.' };
    return { runId: conversation.runId, conversationId: conversation.id };
}

/**
 * Unblock a task from the Tasks board UI or agent tool.
 * If the task's live worker conversation is paused on an approval, resolve it directly;
 * otherwise mark the task unblocked and wake the dispatcher to continue it.
 */
function unblockTask(taskId, answer = '') {
    const task = tasks.get(taskId);
    if (!task) return { error: 'No such task.' };
    if (task.conversationId && task.blockedKind === 'awaiting_approval') {
        for (const [reqId, entry] of pendingApprovals.entries()) {
            if (entry.conversationId === task.conversationId) {
                const denied = /^(no|deny|reject|cancel|stop)\b/i.test(String(answer || '').trim());
                entry.resolve(
                    denied ? { approved: false, message: answer || 'Denied from Tasks board.' } : { approved: true },
                    denied ? 'denied' : 'approved',
                    'board',
                );
                return { task: tasks.get(taskId) };
            }
        }
    }
    return tasks.unblock(taskId, { answer: answer || 'Approved and unblocked.' });
}

/** Resolve an agent name or id to an agentId (defaults to the current conversation's agent). */
function resolveTaskAgentId(conversation, requested) {
    const text = String(requested || '').trim();
    if (!text) return { agentId: conversation.agentId };
    if (agents.get(text)) return { agentId: text };
    const all = agents.snapshot()?.agents || [];
    const found = all.find(entry => String(entry.name || '').toLowerCase() === text.toLowerCase());
    if (!found) {
        const names = all.map(entry => entry.name).join(', ') || 'none';
        return { error: `Unknown agent "${text}". Available agents: ${names}.` };
    }
    return { agentId: found.id };
}

function tasksApiFor(conversation) {
    const authorName = () => agents.get(conversation.agentId)?.name || 'Agent';
    const currentDepth = () => Number(conversation.depth || 0);
    return {
        create: async (spec = {}) => {
            if (currentDepth() >= 2) return { error: 'Subtask depth limit reached (max 2).' };
            const target = resolveTaskAgentId(conversation, spec.agent);
            if (target.error) return target;
            const res = tasks.create({
                ...spec,
                agentId: target.agentId,
                originConversationId: conversation.taskId ? (tasks.get(conversation.taskId)?.originConversationId || conversation.id) : conversation.id,
                createdBy: 'agent',
                authorName: authorName(),
                depth: currentDepth(),
            });
            if (!res.error) scheduler.wake();
            return res;
        },
        createPlan: async (items = [], common = {}) => {
            if (currentDepth() >= 2) return { error: 'Subtask depth limit reached (max 2).' };
            const mapped = [];
            for (const item of items) {
                const target = resolveTaskAgentId(conversation, item.agent);
                if (target.error) return target;
                mapped.push({ ...item, agentId: target.agentId });
            }
            const res = tasks.createPlan(mapped, {
                ...common,
                agentId: conversation.agentId,
                originConversationId: conversation.taskId ? (tasks.get(conversation.taskId)?.originConversationId || conversation.id) : conversation.id,
                createdBy: 'agent',
                authorName: authorName(),
                depth: currentDepth(),
            });
            if (!res.error) scheduler.wake();
            return res;
        },
        list: ({ status = null, planId = '', allAgents = false, limit = 50 } = {}) => tasks.list({
            agentId: allAgents ? '' : conversation.agentId,
            status,
            planId,
            limit,
        }),
        get: (taskId) => tasks.getWithEvents(taskId),
        comment: (taskId, text, { kind = 'progress' } = {}) => {
            const targetId = taskId || conversation.taskId || '';
            if (!targetId) return { error: 'Provide a taskId (or call from inside a board task worker).' };
            return tasks.postEvent(targetId, {
                kind,
                author: 'agent',
                authorName: authorName(),
                text,
            });
        },
        act: async (taskId, action, { note = '', agent = '' } = {}) => {
            const existing = tasks.get(taskId);
            if (!existing) return { error: 'Task not found.' };
            switch (action) {
                case 'unblock': return unblockTask(taskId, note);
                case 'reopen': return tasks.reopen(taskId, { note, authorName: authorName() });
                case 'run_now': return tasks.runNow(taskId);
                case 'cancel': {
                    if (existing.conversationId) {
                        const conv = conversations.get(existing.conversationId);
                        if (conv?.busy) interrupt(conv.id).catch(() => {});
                    }
                    return tasks.cancel(taskId, { reason: note || 'Canceled by agent.', authorName: authorName() });
                }
                case 'reassign': {
                    const target = resolveTaskAgentId(conversation, agent);
                    if (target.error) return target;
                    return tasks.update(taskId, { agentId: target.agentId });
                }
                default: return { error: `Unknown action "${action}".` };
            }
        },
    };
}

/**
 * The job's run, started from the scheduler or "Run now". A fresh conversation
 * is created unless the job names one to continue, its policy and model are
 * pinned on it (so a later change in Settings does not move it), and the
 * prompt is sent; the outcome reaches the scheduler through the run-ended hook.
 */
async function startJobRun(job, { context = '', source = 'schedule', resumeRun = null } = {}) {
    hydrate();
    if (!agents.get(job.agentId)) return { error: 'The agent this job belongs to no longer exists.' };

    let conversation;
    if (job.session && job.session !== 'isolated' && conversations.has(job.session)) {
        conversation = conversations.get(job.session);
        if (conversation.busy) return { error: 'The conversation this job continues is busy.' };
    } else {
        const created = create({ agentId: job.agentId, scope: 'global' });
        conversation = conversations.get(created.conversationId);
    }

    conversation.title = job.name;
    conversation.runKind = JOB_KINDS[job.schedule?.kind] || 'scheduled';
    conversation.runTrigger = { source, jobId: job.id };
    conversation.runPolicy = runs.normalizePolicy(job.policy);
    conversation.jobId = job.id;
    conversation.settingsPatch = {
        ...(job.provider ? { provider: job.provider } : {}),
        ...(job.model ? { model: job.model } : {}),
        ...(job.effort ? { effort: job.effort } : {}),
        // A conversation the job continues keeps the mode it was left in;
        // the job's own policy still decides over it.
        ...(conversation.settingsPatch?.approval ? { approval: conversation.settingsPatch.approval } : {}),
    };
    // A pinned model applies from the next query; a conversation continued
    // by a job may be holding a session on another one.
    if (conversation.session) conversation.needsRestart = true;

    const unknown = resumeRun ? runs.unknownSteps(resumeRun.id) : [];
    if (resumeRun) {
        // The turn is re-sent from scratch under the same run: the provider
        // session that held the half-finished turn died with the process.
        conversation.providerSessionId = '';
        beginRun(conversation, { resumeRunId: resumeRun.id });
    }

    const sent = await send(conversation.id, jobPrompt(job, { context, source, unknown }));
    if (!sent.success) return { error: sent.message || 'The prompt could not be sent.' };
    return { runId: conversation.runId, conversationId: conversation.id };
}

/** A job's run re-queued on launch. The job decides the context afresh. */
function resumeJobRun(run) {
    const job = jobs.get(run.jobId);
    if (!job) {
        runs.fail(run.id, 'The job this run belonged to is gone.');
        return Promise.resolve({ error: 'No such job' });
    }
    return startJobRun(job, { source: 'resume', resumeRun: run });
}

/* ------------------------------------------------------------------ *
 * Failover
 *
 * A conversation's turn cut short by the app dying, sent on again once the
 * app is back. The run log kept it open (see `hydrate` and failover.js);
 * this is the half that sends. Not replayed: the agent is told what
 * happened and which of its calls never reported back, and carries on from
 * its own memory of the turn, which its runtime kept as it went.
 * ------------------------------------------------------------------ */

/** What the transcript shows as the message that sent it on. */
const RESUME_MESSAGE = 'Failover restarted the app after it stopped unexpectedly. Carry on from where you were cut off.';

/** What the agent is told with it, out of the bubble. */
function resumeNote(unknown = []) {
    const parts = [
        'The app stopped unexpectedly (a crash, a hang, or the computer going down) in the middle of your last turn, '
        + 'and failover has started it again. Pick the work up where it stopped rather than starting over. If it was '
        + 'already finished, say so briefly instead of redoing it.',
        'Terminal sessions you had open before are gone or were reopened under new ids: look with list_sessions, or '
        + 'connect again, before running anything on a server.',
    ];
    if (unknown.length) {
        parts.push(
            'These tool calls never reported back, so they may or may not have happened. Check their effect before '
            + `repeating any of them:\n${unknown.map(step => `- ${step.name}: ${String(step.input || '').slice(0, 500)}`).join('\n')}`,
        );
    }
    return parts.join('\n\n');
}

/**
 * One cut-short turn, sent on. Resolves the conversation when it went, or
 * null with the run closed and the reason on it.
 */
async function resumeCutShort(run, queuedIds) {
    const close = (reason) => {
        runs.fail(run.id, reason);
        return null;
    };

    // Started by another conversation that is being resumed as well: that
    // one decides whether it is still needed (it is told its call never
    // reported back), rather than two copies of the same work running.
    const parentRunId = run.trigger?.parentRunId;
    if (parentRunId && queuedIds.has(parentRunId)) {
        return close('Left to the conversation that started it, which failover resumed.');
    }
    const conversation = conversations.get(run.conversationId);
    if (!conversation) return close('The conversation this run belonged to is gone.');
    // Somebody got there first: a message typed into it since the launch.
    if (conversation.busy || conversation.runId) {
        return close('Its conversation had moved on by the time failover came to resume it.');
    }

    const { count, allowed } = failover.noteResume(run.id);
    if (!allowed) {
        emit(conversation, {
            type: 'notice',
            tone: 'warn',
            text: `Failover did not pick this turn up again: the app stopped during it ${count} times.`,
        });
        archive.save(conversation.id);
        return close(`Failover stopped resuming it after the app stopped during it ${count} times.`);
    }

    emit(conversation, {
        type: 'notice',
        tone: 'info',
        text: 'The app stopped unexpectedly during this turn. Failover restarted it and is carrying on.',
    });
    const noteBefore = conversation.pendingNote || '';
    conversation.pendingNote = [noteBefore, resumeNote(runs.unknownSteps(run.id))].filter(Boolean).join('\n\n');
    beginRun(conversation, { kind: 'interactive', resumeRunId: run.id });

    const sent = await send(conversation.id, RESUME_MESSAGE);
    if (!sent.success) {
        // Not left waiting for the user's next message, which is not a resume.
        conversation.pendingNote = noteBefore;
        // `send` closes a run it got as far as starting; an early refusal is ours.
        if (conversation.runId === run.id) endRun(conversation, 'failed', { reason: sent.message || 'It could not be sent.' });
        return null;
    }
    return conversation;
}

/**
 * Every conversation turn the last process left cut short, sent on, oldest
 * first. Called once the window is up after a launch failover says follows
 * a crash; a launch that does not has nothing queued, and this does nothing.
 */
async function resumeInterrupted() {
    hydrate();
    let queued;
    try {
        queued = runs.list({ status: 'queued', limit: 100 }).filter(run => run.kind === 'interactive' && !run.jobId);
    } catch (error) {
        console.error('Could not read the runs to resume:', error.message);
        return { resumed: 0 };
    }
    if (queued.length === 0) return { resumed: 0 };

    const queuedIds = new Set(queued.map(run => run.id));
    const resumed = [];
    for (const run of queued.reverse()) {
        try {
            const conversation = await resumeCutShort(run, queuedIds);
            if (conversation) resumed.push(conversation);
        } catch (error) {
            console.error(`Could not resume run ${run.id}:`, error.message);
            try { runs.fail(run.id, `Failover could not resume it: ${error.message}`); } catch { /* left for the next launch */ }
        }
    }

    if (resumed.length > 0) {
        const first = resumed[0];
        toast({
            title: 'Acestes restarted and carried on',
            body: resumed.length === 1
                ? `Picked "${first.title || 'a conversation'}" up where it was cut short.`
                : `Picked ${resumed.length} conversations up where they were cut short.`,
            conversationId: tabFor(first),
        });
    }
    return { resumed: resumed.length };
}

/** A heartbeat's probe: a local command inside the agent's own folders. */
function probeForJob(job, probe) {
    const ctx = { agentId: job.agentId, sandbox: agents.sandbox(job.agentId) };
    return local.run(ctx, probe.command, { cwd: probe.cwd || '', timeout: 60000 });
}

/**
 * What the schedule tools may do, on behalf of one conversation.
 *
 * Bound to the conversation's agent so a job always lands in the right
 * bag, and refused outright from a run a job started: a job that makes
 * jobs is how a scheduler eats a machine.
 */
/**
 * Which model a person meant, across the runtimes the agent has on.
 *
 * Each runtime's list is asked for (cached after the first time), and the
 * query is matched against all of them: "grok 4.6 xhigh" finds the row on
 * Grok, "opus" on Claude Code, and a name two runtimes both offer is
 * reported as ambiguous rather than guessed.
 */
/**
 * The live model rows of every runtime this agent has on, one catalog each.
 * What the runtimes report now, not a list anyone typed: this is what the
 * agent reads before it names a model.
 */
async function catalogsFor(agentId) {
    const enabled = settings.get(agentId).providers || [];
    const catalogs = [];
    for (const provider of enabled) {
        let rows = null;
        try {
            rows = await models({ provider });
        } catch {
            rows = null;
        }
        catalogs.push({ provider, rows: rows || [] });
    }
    return catalogs;
}

async function resolveModel(agentId, query) {
    const enabled = settings.get(agentId).providers || [];
    return modelMatch.matchModel(await catalogsFor(agentId), query, { providerOrder: enabled });
}

/**
 * Pin a conversation to a runtime, a model, an effort and a mode, or change
 * the pin it has. This is what the composer's chips change: the pin, not the
 * agent's default behind it, so each conversation keeps the model and the
 * mode it was left on. Like a change of settings, a new model or effort on
 * the same runtime is pushed at the running session, and another runtime
 * restarts the query on the next message. A mode is read on every tool call,
 * except Full access, whose folder fence a runtime fixes when it starts.
 */
function setConversationModel(conversationId, patch = {}) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation) return { error: 'No such conversation.' };
    const before = effectiveSettings(conversation);
    const current = conversation.settingsPatch || {};
    const next = {};
    const provider = patch.provider !== undefined ? patch.provider : current.provider;
    if (provider && PROVIDERS[provider]) next.provider = provider;
    const model = patch.model !== undefined ? patch.model : current.model;
    if (model) next.model = String(model).slice(0, 120);
    const effort = patch.effort !== undefined ? patch.effort : current.effort;
    if (effort) next.effort = String(effort).slice(0, 20);
    // The mode; an empty one hands it back to the agent's own.
    const approval = patch.approval !== undefined ? patch.approval : current.approval;
    if (approval && settings.APPROVALS.has(approval)) next.approval = approval;
    // The context size, in tokens; 0 hands it back to what the model lists.
    // A size is a property of one model, so another model or runtime drops
    // it unless the same change names one.
    const sameModel = next.provider === current.provider && next.model === current.model;
    const contextWindow = patch.contextWindow !== undefined
        ? patch.contextWindow
        : (sameModel ? current.contextWindow : 0);
    if (Number(contextWindow) > 0) next.contextWindow = Math.min(10_000_000, Math.max(1000, Math.round(Number(contextWindow))));
    // Which sign-in, when the menu offered the runtime under more than one.
    // An account belongs to its runtime, so a change of runtime that does not
    // name one drops it, and an empty one goes back to the agent's choice.
    const account = patch.account !== undefined
        ? patch.account
        : (next.provider === current.provider ? current.account : '');
    // Kept only when this conversation's own agent would actually run on it.
    // A menu built from another agent's ticks can offer an account this one
    // does not have ticked; storing that pin anyway would have the chip name
    // one account while every turn went to the agent's own, which is how a
    // conversation stuck on a plan at its limit looked switched and was not.
    if (account && typeof account === 'string' && next.provider && accounts.supports(next.provider)
        && pinnedAccountFor(settings.get(conversation.agentId), next.provider, account.slice(0, 80))) {
        next.account = account.slice(0, 80);
    }
    // An explicit approval pick from the user overrides any run policy left on
    // this conversation (such as a background task or read-only run), keeping
    // any budget ceilings intact.
    if (patch.approval && settings.APPROVALS.has(patch.approval) && effectiveRunPolicy(conversation)) {
        const budget = conversation.runPolicy?.budget;
        const hasBudget = Boolean(budget && Object.values(budget).some(value => Number(value) > 0));
        conversation.runPolicy = hasBudget ? { approvals: 'inherit', budget } : null;
    }
    conversation.settingsPatch = Object.keys(next).length ? next : null;
    archive.save(conversation.id);
    const activeRunPolicy = effectiveRunPolicy(conversation);
    // Told to the tab showing it, so a pick made somewhere else (a chat
    // app's /model) moves its chip too. Not recorded: it is not something
    // that was said, and the line below is what the transcript keeps.
    notify('ai-event', {
        conversationId: conversation.id,
        event: { type: 'pinned', pinned: conversation.settingsPatch, runPolicy: activeRunPolicy, at: Date.now() },
    });

    const after = effectiveSettings(conversation);
    // A line in the chat saying what moved, so the turns after it read as the
    // new model's. Only once something has been said: an empty chat has no
    // "before" for the line to divide it from.
    const change = describeModelChange(before, after);
    if (change && conversation.events.some(event => event.type === 'user-message')) {
        emit(conversation, { type: 'model-changed', text: change });
        archive.save(conversation.id);
    }
    const session = conversation.session;
    if (before.provider !== after.provider || accountMoved(conversation, before, after)) {
        if (session || conversation.starting) conversation.needsRestart = true;
    } else if (session) {
        if (before.model !== after.model) session.setModel?.(after.model);
        if (before.effort !== after.effort) session.setEffort?.(after.effort);
    }
    // Into or out of Full access: the prompt says where the fence is and some
    // runtimes (Codex) fix their sandbox when the query starts.
    if ((before.approval === 'full') !== (after.approval === 'full') && (session || conversation.starting)) {
        conversation.needsRestart = true;
    }
    const beforeMode = before.readOnlyRun ? 'read-only' : before.approval;
    const afterMode = after.readOnlyRun ? 'read-only' : after.approval;
    // A mode that moved is said, so whoever made the change can log it as
    // the settings page's approvals are logged.
    return beforeMode !== afterMode
        ? { pinned: conversation.settingsPatch, runPolicy: activeRunPolicy, mode: { from: beforeMode, to: afterMode } }
        : { pinned: conversation.settingsPatch, runPolicy: activeRunPolicy };
}

/**
 * What a new conversation of this agent starts on: its starred model, effort
 * and mode, else the last ones used anywhere in the app (see start-model.js).
 * Null leaves it on the agent's defaults.
 */
function startPick(agentId) {
    const current = settings.get(agentId);
    return startModel.pickFor(current, (provider, account) => Boolean(pinnedAccountFor(current, provider, account)));
}

/**
 * Star a start for one agent's new chats (`{ provider, model, effort?,
 * approval?, account? }`), or let go of it with null. Kept in the agent's
 * settings, so its settings page shows it; every window's menu is told.
 * Returns the agent's settings as they are now.
 */
function starModel(agentId, pin) {
    const id = agents.get(agentId)?.id || agents.activeId();
    const next = settings.set({ starred: pin && typeof pin === 'object' ? pin : null }, id);
    startModel.announce();
    return next;
}

/**
 * An older build kept one star for the whole app. Handed to every agent that
 * has none of its own, so each starts where it did, and from then on each
 * agent's star is its own to change.
 */
function adoptLegacyStar() {
    const star = startModel.takeLegacyStar();
    if (!star) return;
    for (const agent of agents.snapshot().agents || []) {
        if (settings.get(agent.id).starred) continue;
        settings.set({ starred: star }, agent.id);
    }
}

/**
 * Put a conversation someone just opened on the model, effort and mode new
 * ones start on. `mode: false` leaves the mode to its agent, for one an
 * agent opened.
 * For the conversations a person opens (a tab, a fork); the ones an agent
 * or a job makes keep the model they were made with.
 */
function startOnPick(conversationId, { mode = true } = {}) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation) return null;
    const pick = startPick(conversation.agentId);
    if (pick && !mode) delete pick.approval;
    if (!pick || Object.keys(pick).length === 0) return conversation.settingsPatch || null;
    return setConversationModel(conversationId, pick).pinned || null;
}

/** What a person just sent a message with (model, effort, mode) is what the next tab starts on. */
function rememberUsed(conversationId) {
    const conversation = conversations.get(conversationId);
    if (!conversation) return;
    const patch = conversation.settingsPatch || {};
    const own = settings.get(conversation.agentId);
    const current = effectiveSettings(conversation);
    // The agent's default model counts only on the agent's own runtime: a
    // conversation moved to another runtime without naming a model runs on
    // that runtime's default, which has no name to keep.
    const model = patch.model || (!patch.provider || patch.provider === own.provider ? own.model : '');
    startModel.remember({
        provider: current.provider,
        model,
        effort: current.effort,
        account: patch.account || '',
        // The mode it was sent in: its own, else its agent's. Not a run
        // policy's or a chat app's hold, which are the run's, not a choice.
        approval: patch.approval || own.approval,
    });
}

const EFFORT_NAMES ={ low: 'low', medium: 'medium', high: 'high', xhigh: 'extra high', max: 'max', ultra: 'ultra' };
/** As the composer's approval menu names them (assistant.approval* in the locales). */
const MODE_NAMES = { always: 'Ask every time', writes: 'Workspace only', never: 'Yolo Mode', full: 'Full Access' };

/**
 * What a pick in the composer changed, as one short line for the chat:
 * `Opus 5.5 · high effort · Work`, naming only the parts that moved. Empty
 * when nothing that answers the next message is different.
 */
function describeModelChange(before, after) {
    const parts = [];
    if (before.provider !== after.provider || before.model !== after.model) {
        const rows = modelCatalogs.get(after.provider) || [];
        const row = rows.find(entry => entry?.value === after.model);
        const runtime = PROVIDERS[after.provider]?.label || PROVIDERS[after.provider]?.name || after.provider;
        parts.push(row?.label || after.model || `${runtime} default`);
    }
    if ((before.effort || '') !== (after.effort || '') && after.effort) {
        parts.push(`${EFFORT_NAMES[after.effort] || after.effort} effort`);
    }
    const beforeMode = before.readOnlyRun ? 'read-only' : (before.approval || '');
    const afterMode = after.readOnlyRun ? 'read-only' : (after.approval || '');
    if (beforeMode !== afterMode && MODE_NAMES[after.approval]) {
        parts.push(MODE_NAMES[after.approval]);
    }
    if (before.provider === after.provider && (before.accountId || '') !== (after.accountId || '')) {
        const account = accounts.resolve(after.provider, after.accountId);
        parts.push(account?.builtIn ? 'this computer\'s login' : (account?.label || 'another account'));
    }
    return parts.length ? `Switched to ${parts.join(' · ')}` : '';
}

function jobsApiFor(conversation) {
    const refuse = () => ({ error: 'A run started by a job cannot manage jobs. Ask the user to do it from the Jobs page.' });
    const unattended = () => conversation.runKind !== 'interactive';
    return {
        resolveModel: (query) => resolveModel(conversation.agentId, query),
        listModels: () => catalogsFor(conversation.agentId),
        /**
         * Start a run now, in the background, on the model the user named.
         * A one-shot job fired at once: it gets the job machinery (policy,
         * budget, delivery, a conversation of its own, the Runs page) and
         * the record goes when the run is done; the run stays.
         */
        startTask: async (spec) => {
            if (unattended()) return refuse();
            const created = tasks.create({
                agentId: conversation.agentId,
                originConversationId: conversation.id,
                title: spec.name || 'Background task',
                brief: spec.prompt || '',
                provider: spec.provider || '',
                model: spec.model || '',
                effort: spec.effort || '',
                policy: spec.policy || {},
                delivery: { ...(spec.delivery || {}), reportToFront: true },
                createdBy: 'agent',
                authorName: agents.get(conversation.agentId)?.name || 'Agent',
            });
            if (created.error || !created.task) return { error: created.error || 'Could not create task.' };
            const claimed = tasks.claim(created.task.id, { workerId: 'local' });
            if (!claimed) return { taskId: created.task.id, runId: '', conversationId: '' };
            const started = await startTaskRun(claimed, { source: 'start_task' });
            if (started?.error) {
                tasks.fail(claimed.id, { error: started.error });
                return { error: started.error };
            }
            if (started?.conversationId || started?.runId) {
                tasks.setExecution(claimed.id, {
                    conversationId: started.conversationId || '',
                    runId: started.runId || '',
                });
            }
            return { taskId: claimed.id, runId: started.runId || '', conversationId: started.conversationId || '' };
        },
        list: () => jobs.list({ agentId: conversation.agentId }).map(publicJob),
        create: (spec) => {
            if (unattended()) return refuse();
            const result = jobs.create({ ...spec, agentId: conversation.agentId, createdBy: 'agent' });
            return result.error ? result : { job: publicJob(result.job) };
        },
        update: (jobId, patch) => {
            if (unattended()) return refuse();
            const job = jobs.get(jobId);
            if (!job || job.agentId !== conversation.agentId) return { error: 'No such job in your inventory.' };
            const result = jobs.update(jobId, patch);
            return result.error ? result : { job: publicJob(result.job) };
        },
        remove: (jobId) => {
            if (unattended()) return refuse();
            const job = jobs.get(jobId);
            if (!job || job.agentId !== conversation.agentId) return { error: 'No such job in your inventory.' };
            return { removed: jobs.remove(jobId) };
        },
        runNow: async (jobId) => {
            if (unattended()) return refuse();
            const job = jobs.get(jobId);
            if (!job || job.agentId !== conversation.agentId) return { error: 'No such job in your inventory.' };
            return scheduler.runNow(jobId);
        },
    };
}

/** A job as the agent and the page see it: no token. */
function publicJob(job) {
    if (!job) return null;
    const { token, ...rest } = job;
    return { ...rest, webhookUrl: scheduler.webhookUrl(job) };
}

function recordRunEvent(conversation, event) {
    const runId = conversation.runId;
    if (!runId) return;
    try {
        switch (event.type) {
            // Masked the way the transcript is: the runs log is read on the
            // Runs page and by the trace, and a password typed into a form
            // was in it in the clear.
            case 'tool-call': {
                runs.beginStep(runId, {
                    kind: 'tool',
                    name: event.name,
                    input: secrets.scrubDeep(catalog.redactInput(event.input)),
                });
                runs.tally(runId, { toolCalls: 1 });
                stopIfOverBudget(conversation);
                break;
            }
            case 'tool-result': {
                const step = runs.openStep(runId, 'tool', event.name || '');
                if (step) runs.endStep(runId, step.seq, { status: event.isError ? 'failed' : 'complete', output: secrets.scrub(event.text || '') });
                break;
            }
            case 'result': {
                runs.tally(runId, { costUsd: event.costUsd || 0, turns: 1 });
                if (event.isError && event.subtype !== 'success') {
                    endRun(conversation, 'failed', { reason: `The run ended early (${event.subtype}).`, subtype: event.subtype });
                } else {
                    endRun(conversation, 'done', { costUsd: event.costUsd || 0 });
                }
                break;
            }
            case 'error':
                endRun(conversation, 'failed', { reason: event.message || 'The provider reported an error.' });
                break;
            case 'closed':
                endRun(conversation, 'failed', { reason: 'The provider closed before the turn finished.' });
                break;
            default:
                break;
        }
    } catch (error) {
        console.error('Could not record a run step:', error.message);
    }
}

/** Stop the turn when the run's policy says it has spent enough. */
function stopIfOverBudget(conversation) {
    const reason = conversation.runId ? runs.overBudget(conversation.runId) : '';
    if (!reason) return;
    emit(conversation, { type: 'notice', tone: 'warn', text: `Stopped: ${reason}.` });
    const runId = conversation.runId;
    conversation.runId = '';
    // Interrupt is asynchronous and would otherwise close the run as
    // cancelled; it is closed here first, with the reason that matters.
    try {
        const turn = runs.openStep(runId, 'turn');
        if (turn) runs.endStep(runId, turn.seq, { status: 'interrupted', output: reason });
        runs.fail(runId, reason, { budget: true });
        emit(conversation, { type: 'run-failed', runId, reason });
    } catch (error) {
        console.error('Could not close a run on budget:', error.message);
    }
    interrupt(conversation.id).catch(() => {});
}

/** Stop a run from the runs page: the conversation it is on is interrupted. */
async function cancelRun(runId) {
    hydrate();
    const run = runs.get(runId);
    if (!run) return { success: false, message: 'No such run' };
    const conversation = [...conversations.values()].find(entry => entry.runId === runId);
    if (conversation) {
        await interrupt(conversation.id);
        return { success: true };
    }
    if (runs.OPEN_STATUSES.includes(run.status)) {
        runs.cancel(runId, 'Cancelled from the runs page.');
        return { success: true };
    }
    return { success: false, message: 'That run has already ended' };
}

/**
 * Log the calls that change something, in the app's own activity log.
 *
 * The chat transcript is not an audit trail: it lives in a window and it is
 * the model's account of events. A command the assistant ran on a server
 * belongs in the same log as one the user ran, next to the connection it
 * happened on.
 */
function recordToolActivity(conversation, event) {
    const definition = catalog.BY_NAME.get(event.name);
    if (!definition || definition.readOnly) return;

    const target = event.input?.session || conversation.boundSessionId || '';
    const info = target ? transcript.info(target) : null;
    const summary = event.name === 'run_command'
        ? String(event.input?.command || '').slice(0, 300)
        : summarise(catalog.redactInput(event.input));

    activity.record({
        category: 'connection',
        action: `assistant.${event.name}`,
        outcome: 'info',
        target: info?.hostName || '',
        subject: info?.address || '',
        detail: summary,
        hostId: info?.hostId || '',
        hostName: info?.hostName || '',
    });
}

function summarise(input) {
    if (!input || typeof input !== 'object') return '';
    return Object.entries(input)
        .filter(([key]) => key !== 'session')
        .map(([key, value]) => `${key}: ${String(value).slice(0, 120)}`)
        .join(', ')
        .slice(0, 300);
}

/**
 * Send a message.
 *
 * The situational block goes in front of the user's text, and only when it has
 * changed since the last turn. It cannot live in the system prompt: that is
 * fixed when the conversation starts, and which session is in front of the
 * user is exactly the thing that moves while they work. Sending it only on
 * change keeps the cached prefix intact for the turns where nothing moved.
 *
 * `options.channel` is a message from outside the app ('telegram'), which
 * is marked on the message. It runs in the conversation's mode, like one
 * typed at the desk; the chat changes that mode with /mode.
 */
/**
 * A `/btw` side question: answered from the conversation as it stands, with
 * no tools, and kept out of it. Nothing is added to the transcript, the
 * history or the run, so it can be asked while a turn is going and the turn
 * carries on as if it had not been. Only runtimes with a `btw` of their own
 * offer it (Claude Code, which forks its session for the answer).
 */
async function btw(conversationId, question) {
    hydrate();
    const asked = String(question || '').trim();
    if (!asked) return { success: false, message: 'Ask a question after /btw.' };
    if (parseSubagentId(conversationId)) {
        return { success: false, message: 'This is a subagent\'s work, read only.' };
    }
    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: false, message: 'That conversation is gone' };
    if (conversation.remote) return { success: false, message: '/btw is not available for a conversation on another computer.' };

    const current = effectiveSettings(conversation);
    const provider = PROVIDERS[current.provider];
    if (typeof provider?.btw !== 'function') {
        return { success: false, message: '/btw works with Claude Code. This conversation runs on another agent.' };
    }

    // The session is only the conversation's while it is the same runtime
    // and account that issued it; otherwise the transcript stands in.
    const sameRuntime = conversation.provider === current.provider
        && (conversation.accountId || accounts.DEFAULT_ID) === current.accountId;
    const sessionId = sameRuntime && !String(conversation.providerSessionId || '').startsWith('fleet:')
        ? String(conversation.providerSessionId || '')
        : '';
    const lines = [];
    for (const event of (conversation.events || []).filter(entry => !entry.parentId)) {
        if (event.type === 'user-message' || event.type === 'steer') lines.push('## User', '', event.text || '', '');
        else if (event.type === 'assistant-text') lines.push('## Agent', '', event.text || '', '');
    }
    const said = lines.join('\n').trim();
    const context = secrets.scrub(said.length > MAX_CARRY_OVER ? said.slice(-MAX_CARRY_OVER) : said);

    try {
        const answer = await provider.btw({ settings: current, sessionId, question: asked, context });
        if (!answer) return { success: false, message: 'No answer came back.' };
        return { success: true, answer };
    } catch (error) {
        return { success: false, message: error?.message || String(error) };
    }
}

async function send(conversationId, text, attachments = [], tagged = [], attachedFiles = [], options = {}) {
    hydrate();
    const channel = CHANNELS.has(options?.channel) ? options.channel : '';

    if (parseSubagentId(conversationId)) {
        return { success: false, message: 'This is a subagent\'s work, read only. Reply in the conversation that started it.' };
    }
    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: false, message: 'That conversation is gone' };

    if (conversation.kind === 'group') {
        return sendToGroup(conversation, text, attachments, tagged, attachedFiles, options);
    }

    // Running on another computer: the message goes there, and comes back
    // as that device's own user-message event.
    if (conversation.remote) {
        if ((attachments?.length || 0) + (attachedFiles?.length || 0) > 0) {
            return { success: false, message: 'Attachments do not go to another computer yet. Send text.' };
        }
        if (!remoteBridge) return { success: false, message: 'Devices are not available.' };
        return remoteBridge.send(conversation, String(text || '').trim());
    }

    const body = String(text || '').trim();
    const { images, error } = readImages(attachments);
    if (error) return { success: false, message: error };
    const { files, error: filesError } = readFiles(attachedFiles);
    if (filesError) return { success: false, message: filesError };

    // What the message tagged is looked up here, against the inventory as it
    // stands, rather than trusted as text from the renderer. See `mentions.js`.
    // Skills are resolved by id only, so invoking one reads its own file rather
    // than every skill installed. See `skills.js`.
    const taggedSkills = (Array.isArray(tagged) ? tagged : [])
        .filter(entry => entry?.kind === 'skill' && entry?.id)
        .map(entry => skills.get(String(entry.id)))
        .filter(Boolean);
    // A tagged file is resolved here and not in `mentions.js`: the content
    // lives on disk (or in the agent's container), behind the same grant the
    // local tools check, and the mention carries only the path. Outside the
    // granted folders, or gone since it was tagged, the message is refused
    // rather than answered against half of what it named.
    const sandbox = agents.sandbox(conversation.agentId);
    const seenFile = new Set();
    const taggedWorkspaceFiles = [];
    let workspaceError = '';
    for (const entry of Array.isArray(tagged) ? tagged : []) {
        if (entry?.kind !== 'file' || !entry?.id) continue;
        const id = String(entry.id);
        if (seenFile.has(id)) continue;
        seenFile.add(id);
        const target = workspaceFiles.toAgentPath(sandbox, id);
        if (target.error) { workspaceError = target.error; break; }
        const read = await local.read({ agentId: conversation.agentId, sandbox }, target.path);
        if (read.error) { workspaceError = read.error; break; }
        const text = String(read.content || '');
        const name = workspaceFiles.displayRel(sandbox, id);
        if (!text.trim()) { workspaceError = `"${name}" is empty`; break; }
        taggedWorkspaceFiles.push({ id, name, text });
    }
    if (workspaceError) return { success: false, message: workspaceError };
    // A tag can only reach the conversation's own agent's inventory.
    const own = (record) => record.agentId === conversation.agentId;
    const attached = readMentions(tagged, {
        hosts: store.getHosts().filter(own),
        snippets: store.getSnippets().filter(own),
        proxies: store.getProxies().filter(own),
        keys: store.getKeys().filter(own),
        notes: memory.list(conversation.agentId),
        servers: agents.get(conversation.agentId)?.mcpServers || [],
        skills: taggedSkills,
        workspaceFiles: taggedWorkspaceFiles,
    });
    if (attached.error) return { success: false, message: attached.error };
    const { mentions } = attached;

    if (!body && images.length === 0 && files.length === 0 && mentions.length === 0) {
        return { success: false, message: 'Nothing to send' };
    }

    // Refused here rather than quietly dropped: a question about a screenshot
    // the model never saw would get an answer that reads as if it had. Pinned
    // like the run itself, so a conversation put on another runtime is judged
    // by the one answering it rather than by the agent's default.
    if (images.length > 0 && PROVIDERS[effectiveSettings(conversation).provider]?.supportsImages !== true) {
        return { success: false, message: 'This agent cannot read images.' };
    }

    // The first message, tidied, names the chat until the runtime has named
    // it properly (see `nameConversation`). A draft that was only "hi" gives
    // way to the next message. Scrubbed like the message itself: the title is
    // in every list, and "my api key is ..." is a common first line.
    const drafted = !conversation.title
        || (conversation.titleSource === 'draft' && titles.tooThin(conversation.title) && body && !titles.tooThin(body));
    if (drafted) {
        conversation.title = secrets.scrub(titles.fromMessage(body || mentions[0]?.name || images[0]?.name || files[0]?.name));
        conversation.titleSource = 'draft';
    }

    // A message is going, so a runtime started early for the draft is this
    // conversation's in the open from here (see `warm`).
    conversation.warmOnly = false;

    // Whoever spoke last is who the turn answers to: a chat app's turn has
    // its approval cards sent there. The note-taking turn after a real one
    // is the app's, not a person's, and changes neither.
    let channelNote = '';
    if (!conversation.remembering) {
        conversation.channelTurn = channel ? { channel } : null;
        // Said to the model once per switch rather than with every message.
        // The suffix is the note's version: a conversation told the older
        // one, which said nothing about pictures, hears this one once.
        const noted = channel ? `${channel}${CHANNELS_WITH_FILES.has(channel) ? '+files' : ''}` : '';
        if (channel && conversation.noteChannel !== noted) {
            const app = CHANNEL_LABELS[channel];
            channelNote = `The user is writing through ${app}, away from this computer, and reads your replies there. `
                + 'Keep replies short. Chart blocks and wide tables do not show there: say what they would have shown.'
                + (CHANNELS_WITH_FILES.has(channel)
                    ? ` To show them a screenshot, a picture or a file, send it with send_file_to_user: it appears in this ${app} chat.`
                    : '');
        } else if (!channel && conversation.noteChannel) {
            channelNote = 'The user is back at the desktop app, reading your replies there.';
        }
        conversation.noteChannel = noted;
    }
    // From the click to the runtime, stage by stage. See send-timing.js.
    const timer = sendTiming.createTimer();
    const cold = !conversation.session;

    const rawReply = options?.replyTo && typeof options.replyTo === 'object' ? options.replyTo : null;
    const replyText = rawReply && typeof rawReply.text === 'string' ? rawReply.text.trim().slice(0, 2000) : '';
    const replyTo = replyText
        ? {
            id: String(rawReply.id || '').slice(0, 120),
            role: rawReply.role === 'user' ? 'user' : 'assistant',
            text: replyText,
        }
        : null;

    // The transcript keeps what was tagged and not what it said: the records
    // are in the inventory, and a chip is what the bubble draws for them.
    emit(conversation, {
        type: 'user-message',
        text: body,
        ...(images.length ? { images } : {}),
        ...(files.length ? { files } : {}),
        ...(mentions.length ? { mentions: stripMentions(mentions) } : {}),
        ...(replyTo ? { replyTo } : {}),
        // Where it was written, when not in the app: the bubble says so.
        ...(channel ? { channel } : {}),
        // Said to the buddy rather than typed.
        ...(options?.spoken ? { spoken: true } : {}),
    });
    // Told to the panel like the runtime's name will be, so the tab and the
    // header say what the list says from the first moment.
    if (drafted) emit(conversation, { type: 'title', title: conversation.title });
    conversation.busy = true;
    // A new turn may take the desktop again after one that was stopped.
    computer.resume(conversation.id);
    spaceyard.resume(conversation.id);
    nameConversation(conversation);

    // A person taking over a finished background or delegated tab turns it
    // back into an interactive chat instead of leaving it trapped as a job.
    if (options?.interactive && !conversation.runId && conversation.runKind !== 'interactive') {
        conversation.runKind = 'interactive';
        conversation.runTrigger = null;
    }

    // A message sent into a turn still going is a new turn of the same run
    // as far as the log is concerned; one sent into a quiet conversation
    // starts a run.
    if (!conversation.runId) {
        beginRun(conversation, {
            kind: conversation.runKind || 'interactive',
            trigger: channel ? { source: channel } : (conversation.runTrigger || { source: 'window' }),
            policy: conversation.runPolicy,
            title: conversation.title,
        });
    }
    timer.mark('record');

    try {
        // A model or effort change since the last message. Restarting here,
        // rather than when the setting changed, means it lands between turns
        // instead of on top of one.
        if (conversation.needsRestart) await restart(conversation);
        // A runtime that keeps one process for the conversation (the ACP
        // agents) can lose it between turns. It is started again here, and
        // resumes the same session where the agent can.
        else if (conversation.session?.stopped) await restart(conversation);

        const session = await ensureProvider(conversation);
        timer.mark('runtime');

        // Bare provider CLI: this briefing is Acestes context too (which
        // session is pinned, what is open). The message goes as typed.
        const bare = effectiveSettings(conversation).bareProvider;
        const context = bare ? '' : prompt.situation({
            scope: conversation.scope,
            boundSessionId: conversation.boundSessionId,
            sessionIds: conversation.sessionIds,
            hostIds: conversation.hostIds,
            commandMode: resolved(conversation.agentId).commandMode,
            agentId: conversation.agentId,
            sandbox: agents.sandbox(conversation.agentId),
        });

        // Context first, then the attached documents, then what the user
        // wrote: the question comes last so it is the thing the model is
        // answering, with everything above it as the material to answer from.
        const parts = [];
        // A branch's first message carries what was said before it.
        if (conversation.carryOver) {
            parts.push(
                '<earlier-conversation>\nThis chat was branched from an earlier one, which you have no memory of. '
                + 'This is what was said there, up to the point it was branched. Carry on from it.\n\n'
                + `${conversation.carryOver}\n</earlier-conversation>`,
            );
            conversation.carryOver = '';
        }
        // A conversation just moved to another sign-in of the same runtime,
        // whose sessions the new one cannot read. See ensureProvider.
        if (conversation.movedOver) {
            parts.push(
                '<earlier-conversation>\nThis chat has just moved to another account of the same agent, whose '
                + 'sessions are kept apart, so you have no memory of it. This is what was said before this '
                + `message. Carry on from it.\n\n${conversation.movedOver}\n</earlier-conversation>`,
            );
            conversation.movedOver = '';
        }
        if (conversation.pendingNote) {
            parts.push(`<app-note>\n${conversation.pendingNote}\n</app-note>`);
            conversation.pendingNote = '';
        }
        if (channelNote && !bare) parts.push(`<app-note>\n${channelNote}\n</app-note>`);
        // What the app has to say about this one message: the buddy's word on
        // how it was said and what the picture with it shows. See buddy.js.
        if (options?.note && !bare) parts.push(`<app-note>\n${String(options.note).trim()}\n</app-note>`);
        if (!bare && context !== conversation.lastContext) {
            conversation.lastContext = context;
            parts.push(`<app-context>\n${context}\n</app-context>`);
        }
        timer.mark('context');

        // What the agent remembers that bears on this message, found by
        // meaning. The rules are in the system prompt already; this is how the
        // rest of the notebook reaches it, a few notes at a time, each once a
        // conversation. A short follow-up is searched with the message before
        // it. Given a moment and no more: see `relevant` in memory.js. A bare
        // runtime has no prompt of ours, so its rules are found like the rest.
        // Not for the note-taking turn after a real one: its words are ours,
        // and about remembering in general, not about anything in the notes.
        const remembered = body && !conversation.remembering && resolved(conversation.agentId).memory !== false
            ? await memory.relevant(conversation.agentId, body, {
                previous: previousMessage(conversation),
                conversationId: conversation.id,
                session: conversation.providerSessionId || '',
                exclude: bare ? [] : conversation.memoryPinned,
            })
            : [];
        timer.mark('memory');
        if (remembered.length > 0) {
            parts.push(
                '<memory>\nNotes from your memory that may bear on this message:\n'
                + `${remembered.map(memory.line).join('\n')}\n</memory>`,
            );
        }

        if (files.length > 0) parts.push(fileBlock(files));
        if (mentions.length > 0) parts.push(mentionBlock(mentions));
        if (replyTo) {
            const speaker = replyTo.role === 'user' ? 'their own earlier message' : 'your earlier message';
            const quoted = replyTo.text.split(/\r?\n/).map(line => `> ${line}`).join('\n');
            parts.push(`[Replying specifically to ${speaker}]:\n${quoted}`);
        }
        if (body) parts.push(body);

        // Kept until the turn ends, so a run whose sign-in is refused can go
        // again on a model another computer lends (see retryOnLender).
        conversation.lastHandoff = { text: parts.join('\n\n'), images };
        session.send(conversation.lastHandoff.text, images);
        timer.mark('handoff');
        sendTiming.record(timer.entry({ provider: conversation.provider || '', cold, chars: body.length }));
        return { success: true };
    } catch (error) {
        conversation.busy = false;
        emit(conversation, { type: 'error', message: error.message });
        endRun(conversation, 'failed', { reason: error.message });
        return { success: false, message: error.message };
    }
}

/**
 * Name a conversation by what it is about, once enough has been said to.
 *
 * Asked of the runtime the conversation runs on, under the same account, so
 * nothing goes anywhere the chat itself does not. Off to the side of the
 * turn: the draft is up already, and the answer replaces it when it comes. A
 * first message too thin to name ("hi") waits for the second. Asked once; a
 * runtime with no way to ask, or a question that fails, leaves the draft.
 */
function nameConversation(conversation) {
    if (conversation.titleSource !== 'draft') return;
    const said = conversation.events
        .filter(event => event.type === 'user-message' && event.text)
        .map(event => event.text)
        .slice(0, 2);
    if (said.length === 0) return;
    if (said.length === 1 && titles.tooThin(said[0])) return;

    const current = effectiveSettings(conversation);
    const provider = PROVIDERS[current.provider];
    if (typeof provider?.title !== 'function') {
        conversation.titleSource = 'message';
        return;
    }

    conversation.titleSource = 'naming';
    const draft = conversation.title;
    titles.generate(provider, { settings: current, messages: said }).then((name) => {
        // Closed, or retitled some other way, while the question was out.
        if (conversations.get(conversation.id) !== conversation) return;
        if (conversation.titleSource !== 'naming' || conversation.title !== draft) return;

        const title = secrets.scrub(name);
        conversation.titleSource = title ? 'model' : 'message';
        if (!title) {
            archive.save(conversation.id);
            return;
        }
        conversation.title = title;
        if (conversation.runId) {
            try {
                runs.setTitle(conversation.runId, title);
            } catch (error) {
                console.error('Could not retitle the run:', error.message);
            }
        }
        // An event rather than a quiet change, so every panel showing this
        // conversation, and every list of them, is told; and in the log, so
        // a panel rebuilt from it arrives at the same name.
        emit(conversation, { type: 'title', title });
    });
}

/* ------------------------------------------------------------------ *
 * Steering a turn while it runs
 *
 * Said to the buddy while an agent drives the desktop (Ctrl+Alt held, or the
 * voice key, see buddy.js): the turn is not stopped and sent again. What was
 * said waits on the conversation and goes to the model with the next result
 * of one of our tools (tools.invoke asks `takeSteer`), which during computer
 * use is a second or two away. It goes into the transcript at that moment,
 * as what the agent was told and when. A turn that ends before another call
 * sends it on as the next message instead, so nothing said is lost.
 * ------------------------------------------------------------------ */

const MAX_STEER = 4000;

/** The question or approval card a conversation's turn is standing on, if any. */
function waitingCard(conversationId) {
    for (const [requestId, entry] of pendingQuestions) {
        if (entry.conversationId === conversationId) return { kind: 'question', requestId, entry };
    }
    for (const [requestId, entry] of pendingApprovals) {
        if (entry.conversationId === conversationId) return { kind: 'approval', requestId, entry };
    }
    return null;
}

/** Words as compared: lower case, letters and digits, single spaces. */
const plainWords = text => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
const SAID_YES = /^(yes|yeah|yep|yup|sure|ok|okay|allow|approve|go ahead|go on|do it|continue|proceed|confirm|fine|s[iì])\b/;
const SAID_NO = /^(no|nope|don't|dont|do not|deny|cancel|stop|skip|never|not now)\b/;

/**
 * Which of a card's options a spoken answer picks, or '' for none: the option
 * said in full, the only one named within the answer, or a plain yes or no
 * matched to the one option that reads as yes or no ("Allow in this
 * conversation", "Don't allow"). Anything else is an answer in its own words.
 */
function spokenChoice(said, options = []) {
    const heard = plainWords(said);
    const plain = options.map(option => ({ option, words: plainWords(option) })).filter(entry => entry.words);
    const exact = plain.find(entry => entry.words === heard);
    if (exact) return exact.option;
    const named = plain.filter(entry => heard.includes(entry.words));
    if (named.length === 1) return named[0].option;
    const yes = plain.filter(entry => SAID_YES.test(entry.words));
    const no = plain.filter(entry => SAID_NO.test(entry.words));
    if (SAID_YES.test(heard) && yes.length === 1) return yes[0].option;
    if (SAID_NO.test(heard) && no.length === 1) return no[0].option;
    return '';
}

/**
 * A turn standing on a card is answered by what was said, rather than handed
 * a steer it would only read after someone opened the app and answered the
 * card. A question takes the matching option, or the words themselves; an
 * approval is a yes, or a no carrying the words as the reason.
 */
function answerByVoice(conversation, card, said) {
    if (card.kind === 'question') {
        if (card.entry.secret) {
            return { success: false, message: 'That question wants a secret typed into Acestes, so it is not answered by voice.' };
        }
        const choice = spokenChoice(said, card.entry.options);
        respondToQuestion({ requestId: card.requestId, answer: choice || said, chosen: Boolean(choice) });
        return { success: true, answered: 'question', answer: choice || said };
    }
    const approved = SAID_YES.test(plainWords(said));
    respondToApproval({
        requestId: card.requestId,
        approved,
        message: approved ? '' : `The user answered by voice: "${said}"`,
    });
    return { success: true, answered: 'approval', approved, answer: said };
}

/** Steer a conversation with words the user said while it worked. */
async function steer(conversationId, text) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: false, message: 'That conversation is gone' };
    const body = String(text || '').trim().slice(0, MAX_STEER);
    if (!body) return { success: false, message: 'Nothing to send' };
    // Standing on a question or an approval: this is the answer to it.
    const card = waitingCard(conversationId);
    if (card) return answerByVoice(conversation, card, body);
    // Quiet already: an ordinary message, sent the ordinary way.
    if (!conversation.busy) {
        const sent = await send(conversationId, body, [], [], [], { spoken: true });
        return { ...sent, steered: false };
    }
    conversation.steers = [...(conversation.steers || []), body];
    return { success: true, steered: true };
}

/** The steers waiting, as the words the model reads, and marked delivered. */
function takeSteers(conversation) {
    const waiting = conversation.steers || [];
    if (waiting.length === 0) return '';
    conversation.steers = [];
    for (const said of waiting) emit(conversation, { type: 'steer', text: said });
    const quoted = waiting.map(said => `"${said}"`).join('\n');
    return '<user-steer>\nThe user said this just now, by voice, while you were working (transcribed, so allow for '
        + `misheard words):\n${quoted}\nTake it into account from your next step on. Carry on with the task as `
        + 'changed by it; do not stop to acknowledge it unless it tells you to stop or asks you something.\n</user-steer>';
}

/** The turn ended before the agent read them: on as the next message. */
function flushSteers(conversation) {
    if (conversation.busy) return;
    const waiting = conversation.steers || [];
    if (waiting.length === 0) return;
    conversation.steers = [];
    if (conversations.get(conversation.id) !== conversation) return;
    send(conversation.id, waiting.join('\n\n'), [], [], [], { spoken: true }).catch((error) => {
        console.error('Could not send a steer on:', error.message);
    });
}

/** Stopped or failed before the agent read them: said so, with the words. */
function dropSteers(conversation, why) {
    const waiting = conversation.steers || [];
    if (waiting.length === 0) return;
    conversation.steers = [];
    emit(conversation, {
        type: 'warning',
        message: `Not passed on, because ${why}: ${waiting.map(said => `"${said}"`).join(' ')}`,
    });
}

async function interrupt(conversationId) {
    const conversation = conversations.get(conversationId);
    if (conversation?.remote) return remoteBridge ? remoteBridge.interrupt(conversation) : { success: false };
    if (conversation?.kind === 'group') {
        const memberIds = Object.values(conversation.memberConversationIds || {});
        await Promise.all(memberIds.map(id => interrupt(id).catch(() => {})));
        conversation.activeAgentIds?.clear?.();
        conversation.busy = false;
        emit(conversation, { type: 'interrupted' });
        archive.save(conversation.id);
        return { success: true };
    }
    // The desktop first, before the runtime is asked to stop: an action
    // still under way must not take it back once it is let go. See halt.
    if (conversation) computer.halt(conversationId);
    if (conversation) spaceyard.halt(conversationId);
    if (conversation) dropSteers(conversation, 'the turn was stopped');
    if (conversation) dropQueuedAnswers(conversation, 'the turn was stopped');
    if (!conversation?.session) return { success: false };

    // Anything this conversation is waiting on a person for is refused first.
    // Otherwise "stop" leaves a card on screen whose approval would start work
    // the user just cancelled. Scoped by conversation: a second panel's pending
    // question is not this one's to answer.
    for (const entry of [...pendingApprovals.values()]) {
        if (entry.conversationId !== conversationId) continue;
        entry.resolve({ approved: false, message: 'The user stopped the run.' }, 'denied');
    }
    for (const entry of [...pendingQuestions.values()]) {
        if (entry.conversationId !== conversationId) continue;
        entry.resolve({ answered: false, message: 'The user stopped the run.' }, 'dismissed');
    }

    await conversation.session.interrupt();
    conversation.busy = false;
    emit(conversation, { type: 'interrupted' });
    endRun(conversation, 'cancelled', { reason: 'The user stopped the run.' });
    return { success: true };
}

/**
 * Bring a conversation's runtime up while its message is still being typed.
 *
 * Starting one is the slowest thing a message waits for: the CLI starts, its
 * MCP servers answer, and only then is the message read. A week of sends had
 * a third of them waiting on that, a second and a half typically and five
 * at worst; Claude Code started four seconds before its first message read
 * that message in fifty milliseconds instead of two thousand. So the
 * composer asks for this on the first keystroke, and the start happens while
 * the person is still writing.
 *
 * Only what `send` would do anyway, a little earlier. Nothing goes to a
 * model; a conversation already running or in the middle of a turn is left
 * alone; a model or account change waiting for the next message is applied
 * now, which is still between turns. A conversation with nothing in it yet
 * keeps what its runtime reports on the way up out of the transcript until
 * a message goes (`warmOnly`), so a draft typed and deleted leaves nothing
 * behind in the history. The memory model is started too, when the agent
 * has memory on, so the first message after launch does not wait for it.
 *
 * Resolves `{ success }` and never rejects: a runtime that fails to start
 * here is tried again by the send, which is where the reason belongs.
 */
async function warm(conversationId) {
    hydrate();
    if (parseSubagentId(conversationId)) return { success: false };
    const conversation = conversations.get(conversationId);
    if (!conversation || conversation.busy || conversation.remote) return { success: false };

    if (resolved(conversation.agentId).memory !== false) embeddings.warm();

    try {
        if (conversation.needsRestart || conversation.session?.stopped) await restart(conversation);
        if (conversation.busy) return { success: false };
        if (!conversation.session && !conversation.starting && conversation.events.length === 0) {
            conversation.warmOnly = true;
        }
        await ensureProvider(conversation);
        return { success: true };
    } catch {
        return { success: false };
    }
}

/**
 * What is worth loading before anyone asks, once the window is up: the
 * memory model, whose load is two seconds of the first message after launch
 * otherwise. Only for an agent with memory on.
 */
function warmUp() {
    try {
        if (resolved(agents.activeId()).memory !== false) embeddings.warm();
    } catch (error) {
        console.error('Could not warm up the assistant:', error.message);
    }
}

/**
 * Put a conversation down without ending it.
 *
 * Starting a new chat used to close the old one, which is why there was nothing
 * to go back to. Parking releases the expensive half, the provider session and
 * the process behind it, and keeps the cheap half: the event log the panel
 * rebuilds itself from, and the provider's own session id. Sending into a
 * parked conversation resumes it where it stopped, because `ensureProvider`
 * already passes that id back as `resumeSessionId`.
 */
async function park(conversationId) {
    hydrate();

    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: true };

    // A turn still running is stopped first, and anything it has left waiting
    // for an answer is refused. Walking away from a question is a no.
    if (conversation.busy && conversation.session) await interrupt(conversationId);

    await restart(conversation);
    return { success: true };
}

async function close(conversationId) {
    hydrate();

    const conversation = conversations.get(conversationId);
    if (!conversation) return { success: true };
    const ancestors = sandboxAncestors(conversation).filter(id => id !== conversationId);
    conversations.delete(conversationId);
    forgetParkedQuestions(conversationId);
    checkpoints.forget(conversationId);
    computer.forget(conversationId);
    spaceyard.forget(conversationId);
    microsandbox.forget(conversationId);
    void wasmer.forget(conversationId);
    if (conversationSandboxes.delete(conversationId) || conversation.computerTarget) {
        if (ancestors.length > 0) notifySandboxes(ancestors);
    }
    // Which notes it was shown, which no later message will ask about.
    memory.forgetConversation(conversationId);
    procedures.forgetConversation(conversationId);
    // Its live charts have nowhere to be drawn, and their commands no reader.
    liveMetrics.stopAll({ conversationId, reason: 'The conversation was closed.' });
    // Thrown away for good, so its file goes too. Suspended during a
    // shutdown, which closes every conversation without meaning to forget any
    // of them.
    archive.remove(conversationId);
    try {
        // As in `restart`: a query still coming up has to be waited for, or it
        // outlives the conversation it belonged to.
        if (conversation.starting) await conversation.starting.catch(() => {});
        await conversation.session?.close();
    } catch {
        // Already gone.
    }
    return { success: true };
}

/**
 * A conversation's metadata without loading its events from disk: scope,
 * agent, title, busy state and model pin. Used by tab restoration so opening
 * a window does not ship megabytes of transcript events twice over IPC.
 */
function meta(conversationId) {
    hydrate();

    const subagent = parseSubagentId(conversationId);
    if (subagent) {
        const parent = conversations.get(subagent.parentId);
        if (!parent) return { found: false };
        return {
            found: true,
            scope: parent.scope,
            sessionId: parent.boundSessionId,
            sessionIds: parent.sessionIds,
            hostIds: parent.hostIds,
            busy: parent.busy,
            costUsd: 0,
            title: '',
            agentId: parent.agentId,
            pinned: parent.settingsPatch || null,
            runPolicy: effectiveRunPolicy(parent),
            subagent: { parentId: parent.id, parentTitle: parent.title || '' },
        };
    }

    const conversation = conversations.get(conversationId);
    if (!conversation) return { found: false };
    return {
        found: true,
        scope: conversation.scope,
        sessionId: conversation.boundSessionId,
        sessionIds: conversation.sessionIds,
        hostIds: conversation.hostIds,
        busy: conversation.busy,
        costUsd: conversation.costUsd,
        title: conversation.title,
        agentId: conversation.agentId,
        kind: conversation.kind || '',
        groupId: conversation.groupId || '',
        memberAgentIds: conversation.memberAgentIds || [],
        activeAgentIds: conversation.activeAgentIds ? [...conversation.activeAgentIds] : [],
        pinned: conversation.settingsPatch || null,
        runPolicy: effectiveRunPolicy(conversation),
    };
}

/** One picture saved alongside conversation history, read from disk on demand. */
function historyImage(file) {
    return archive.readImage(file);
}

/** Everything a panel needs to rebuild itself after a window reload, optionally paged by turns. */
function history(conversationId, options = {}) {
    hydrate();

    const subagent = parseSubagentId(conversationId);
    if (subagent) return subagentHistory(subagent);

    const conversation = conversations.get(conversationId);
    if (!conversation) return { found: false, events: [], hasMore: false, cursor: 0 };
    // A mirror being read: its messages are fetched from the device it runs
    // on (or brought up to date), and the window is told when they land.
    if (conversation.remote && typeof remoteBridge?.opened === 'function') {
        try {
            remoteBridge.opened(conversation);
        } catch (error) {
            console.error('Could not fetch a conversation from another computer:', error.message);
        }
    }
    const page = archive.sliceHistoryPage(conversation.events, options || {});
    return {
        found: true,
        events: archive.stripImagesForIpc(page.events),
        hasMore: page.hasMore,
        cursor: page.cursor,
        totalEvents: page.totalEvents,
        scope: conversation.scope,
        sessionId: conversation.boundSessionId,
        sessionIds: conversation.sessionIds,
        hostIds: conversation.hostIds,
        busy: conversation.busy,
        costUsd: conversation.costUsd,
        title: conversation.title,
        agentId: conversation.agentId,
        kind: conversation.kind || '',
        groupId: conversation.groupId || '',
        memberAgentIds: conversation.memberAgentIds || [],
        activeAgentIds: conversation.activeAgentIds ? [...conversation.activeAgentIds] : [],
        // The runtime, model and effort this conversation is pinned to, when
        // a task or a job started it on a named one. Null means the agent's
        // own settings, which is what the composer shows otherwise.
        pinned: conversation.settingsPatch || null,
        // The run policy overriding the approval menu, if any. The composer
        // shows this instead of the agent's own mode while it is set, so a
        // background run never reads as yolo while it asks on everything.
        runPolicy: effectiveRunPolicy(conversation),
    };
}

/**
 * Every conversation the app holds, newest first: every one ever had on this
 * machine and not deleted.
 *
 * The ones with a query running, the ones parked, and the ones read back off
 * disk from an earlier run, because from the panel's side those differences are
 * invisible: picking any of them reads the same event log back, and only
 * sending into it starts anything. Listing one does not read its events in;
 * the archive keeps what a row needs.
 */
function list({ agentId = '' } = {}) {
    hydrate();

    return [...conversations.values()]
        .filter(conversation => conversation.kind !== 'group-member')
        // One agent's, when asked; the sidebar and the Conversations page
        // only ever show the agent that is selected. Nothing that was never
        // spoken into: a tab opened and left is not a conversation yet.
        .filter(conversation => !agentId || conversation.agentId === agentId)
        .filter(archive.hasContent)
        .map(describe)
        // The pinned ones first, newest within each half. Ordered here rather
        // than in each list that draws it, so the sidebar and the page agree.
        .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.updatedAt - a.updatedAt));
}

/** One agent's conversations that have been spoken into, undescribed. */
function spokenOf(agentId) {
    hydrate();
    return [...conversations.values()]
        .filter(conversation => conversation.kind !== 'group-member')
        .filter(conversation => !agentId || conversation.agentId === agentId)
        .filter(archive.hasContent);
}

/** Newest first, ties broken by id so a cursor is never ambiguous. */
function newestFirst(a, b) {
    return (b.updatedAt - a.updatedAt) || String(b.id).localeCompare(String(a.id));
}

/**
 * The sidebar's list: the pinned ones, whatever their age, then everything
 * touched since `since`, newest first, plus how many older ones there are.
 * The older ones are not described or sent: the sidebar asks for them in
 * chunks with `listOlder`, and only when its "Older" section is opened.
 */
function listRecent({ agentId = '', since = 0 } = {}) {
    const all = spokenOf(agentId);
    const pinned = all.filter(conversation => conversation.pinned).sort(newestFirst);
    const recent = all.filter(conversation => !conversation.pinned && conversation.updatedAt >= since).sort(newestFirst);
    const older = all.reduce((count, conversation) => (
        !conversation.pinned && conversation.updatedAt < since ? count + 1 : count
    ), 0);
    return { items: [...pinned, ...recent].map(describe), older };
}

/**
 * One chunk of the conversations older than `since`, pinned ones aside (they
 * are always in `listRecent`), newest first. `cursor` is the last row of the
 * chunk before, as `{ updatedAt, conversationId }`; `next` is the cursor for
 * the chunk after this, or null at the end. A cursor rather than an offset,
 * so a chat moving into the recent list does not shift the next chunk by one.
 */
function listOlder({ agentId = '', since = 0, cursor = null, limit = 30 } = {}) {
    const size = Math.max(1, Math.min(200, Number(limit) || 30));
    const after = cursor && Number.isFinite(Number(cursor.updatedAt))
        ? { updatedAt: Number(cursor.updatedAt), id: String(cursor.conversationId || '') }
        : null;
    const older = spokenOf(agentId)
        .filter(conversation => !conversation.pinned && conversation.updatedAt < since)
        .filter(conversation => !after || newestFirst(after, conversation) < 0)
        .sort(newestFirst);
    const items = older.slice(0, size).map(describe);
    const last = items[items.length - 1];
    return {
        items,
        next: older.length > size && last ? { updatedAt: last.updatedAt, conversationId: last.conversationId } : null,
    };
}

/**
 * One conversation per agent, for Bots mode in the sidebar.
 *
 * Each agent gets its remembered `botConversationId` if that conversation
 * still exists and has content; otherwise its most recently updated
 * conversation. Agents with no conversation yet are omitted from the map so
 * the sidebar can show their description and start a thread on first message.
 */
function listBotThreads() {
    hydrate();
    const { agents: agentList } = agents.snapshot();
    const latestByAgent = new Map();
    for (const conversation of conversations.values()) {
        if (conversation.kind === 'group' || conversation.kind === 'group-member') continue;
        if (!archive.hasContent(conversation)) continue;
        const aid = conversation.agentId || '';
        if (!aid) continue;
        const prev = latestByAgent.get(aid);
        if (!prev || newestFirst(conversation, prev) < 0) {
            latestByAgent.set(aid, conversation);
        }
    }
    const threads = {};
    for (const agent of agentList) {
        const pinned = agent.botConversationId ? conversations.get(agent.botConversationId) : null;
        const chosen = (pinned && pinned.kind !== 'group' && pinned.kind !== 'group-member' && pinned.agentId === agent.id && archive.hasContent(pinned))
            ? pinned
            : latestByAgent.get(agent.id) || null;
        if (chosen) threads[agent.id] = describe(chosen);
    }
    return threads;
}

/** Each group's shared conversation thread, keyed by groupId, for Bots mode. */
function listGroupThreads() {
    hydrate();
    const { groups: groupList } = groups.snapshot();
    const threads = {};
    for (const group of groupList) {
        const conv = group.conversationId ? conversations.get(group.conversationId) : null;
        if (conv && conv.kind === 'group' && archive.hasContent(conv)) {
            threads[group.id] = describe(conv);
        }
    }
    return threads;
}

/** One row of `list`, for one conversation. */
function describe(conversation) {
    const summary = archive.summaryOf(conversation);
    return {
        conversationId: conversation.id,
        agentId: conversation.agentId,
        ...(conversation.kind ? { kind: conversation.kind } : {}),
        ...(conversation.groupId ? { groupId: conversation.groupId } : {}),
        ...(conversation.memberAgentIds?.length ? { memberAgentIds: conversation.memberAgentIds } : {}),
        ...(conversation.activeAgentIds?.size ? { activeAgentIds: [...conversation.activeAgentIds] } : {}),
        title: conversation.title,
        preview: summary.preview || conversation.title || '',
        scope: conversation.scope,
        sessionId: conversation.boundSessionId,
        busy: conversation.busy,
        // A question or an approval standing since the user last spoke, parked
        // ones included: the lists mark it, so the one chat out of twenty that
        // is stopped on them can be found without opening each.
        waiting: Boolean(summary.waiting),
        live: Boolean(conversation.session || conversation.starting),
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        pinned: Boolean(conversation.pinned),
        // A mirror whose messages are still on the other device counts theirs.
        messages: Math.max(summary.messages, conversation.remoteMessages || 0),
        // Running on another of the user's computers: which one.
        ...(conversation.remote ? { device: conversation.remote.deviceName || 'another computer' } : {}),
    };
}

/**
 * Search one agent's conversations by what was said in them. See search.js
 * for the query language; this only hands it the conversations and the
 * lookups it needs. All of them, however old: the ones whose events are on
 * disk only are read one at a time and let go again, so a search across a
 * long history does not end up holding all of it.
 */
async function search({ agentId = '', query = '', limit, openIds = [] } = {}) {
    hydrate();
    const rows = [...conversations.values()]
        .filter(conversation => !agentId || conversation.agentId === agentId)
        .filter(archive.hasContent);
    const hostsById = new Map(store.getHosts().map(host => [host.id, host]));
    return searchModule.search(rows, {
        query,
        limit,
        openIds: new Set(Array.isArray(openIds) ? openIds.map(String) : []),
        hostName: (id) => hostsById.get(id)?.name || '',
        live: (conversation) => Boolean(conversation.session || conversation.starting),
        describe,
        eventsOf: archive.peekEvents,
        sketchOf: (conversation) => {
            const { firstMessage, lastMessage } = archive.summaryOf(conversation);
            return searchModule.sketchFrom(conversation.title, firstMessage, lastMessage);
        },
    });
}

/**
 * Keep a conversation at the top of the list, or let it go.
 *
 * A pin is the user's, not the conversation's: it does not touch
 * `updatedAt`, so unpinning drops the chat back to wherever its last
 * message put it rather than to the top as if something had just happened.
 */
function pin(conversationId, pinned) {
    hydrate();
    const conversation = conversations.get(conversationId);
    if (!conversation) return { ok: false };
    const next = Boolean(pinned);
    if (conversation.pinned !== next) {
        conversation.pinned = next;
        archive.save(conversation.id);
    }
    return { ok: true, pinned: next };
}

/** Hand every conversation of a deleted agent to another, so none is stranded. */
function reassign(fromAgentId, toAgentId) {
    hydrate();
    let moved = 0;
    for (const conversation of conversations.values()) {
        if (conversation.agentId !== fromAgentId) continue;
        conversation.agentId = toAgentId;
        archive.save(conversation.id);
        moved += 1;
    }
    return moved;
}

/**
 * The models one agent can run, asked for rather than waited for.
 *
 * Which agent is named by the caller now that several can be switched on at
 * once, and defaults to the one answering. Cached per agent, so a panel opening
 * with four of them on asks each once and never again for the life of the app
 * unless something forces it. A conversation reports the same list when it
 * starts, which is free and keeps this honest if someone changes their agent's
 * own setup while the app is open.
 */
function models({ refresh = false, provider: wanted = '' } = {}) {
    const asked = PROVIDERS[wanted] ? wanted : resolved().provider;

    // A forced ask drops what is held for this agent and starts again. The
    // menu offers it when a read came back with nothing, which is usually a
    // runtime that was not up yet rather than an agent with no models, and
    // from its refresh button, to pick up a model released since the app
    // started. The list it had is kept aside: a re-read that fails puts it
    // back rather than leaving a working menu empty.
    let previous = null;
    if (refresh) {
        previous = modelCatalogs.get(asked) || null;
        modelCatalogs.delete(asked);
        modelMisses.delete(asked);
        // A read already under way answered the old question; this one starts
        // its own rather than waiting on that.
        modelsPending.delete(asked);
    }

    if (modelCatalogs.has(asked)) return Promise.resolve(modelCatalogs.get(asked));
    // A recent miss answers at once rather than starting the runtime again
    // for every panel that opens; past the window the next ask retries, so
    // a runtime that was still coming up heals on its own. See modelMisses.
    if (!refresh && modelMisses.has(asked) && Date.now() - modelMisses.get(asked) < MODEL_MISS_TTL) {
        return Promise.resolve(null);
    }
    if (!refresh && modelsPending.has(asked)) return modelsPending.get(asked);

    const provider = PROVIDERS[asked];
    if (!provider?.listModels) return Promise.resolve(null);

    const promise = provider.listModels({ settings: resolvedFor(asked) })
        .then((rows) => {
            if (rows?.length) {
                // Stored against the agent that answered, whether or not that
                // is still the one selected. A later ask for a different agent
                // reads its own entry, and a switch back does not have to ask
                // again.
                modelCatalogs.set(asked, rows);
                modelMisses.delete(asked);
                notify('ai-models', { provider: asked, models: rows });
                return rows;
            }
            if (previous) {
                modelCatalogs.set(asked, previous);
                notify('ai-models', { provider: asked, models: previous });
                return previous;
            }
            // Asked, and nothing to report: remembered briefly rather than
            // kept, so the next ask past the window tries again instead of
            // inheriting one bad start for the life of the app. Providers
            // resolve rather than reject on a failure (Pi's listModels
            // returns null when its runtime never answered), which is why
            // this lives here and not only in the catch below.
            modelMisses.set(asked, Date.now());
            notify('ai-models', { provider: asked, models: null });
            return null;
        })
        .catch((error) => {
            // Said out loud rather than swallowed: an empty model menu with no
            // reason anywhere is the kind of thing that gets blamed on the
            // menu. Not cached either, so the next ask tries again rather than
            // inheriting one bad start for the life of the app.
            console.error(`Could not read the model list from ${asked}:`, error.message);
            if (previous) {
                modelCatalogs.set(asked, previous);
                return previous;
            }
            modelMisses.set(asked, Date.now());
            return null;
        })
        .finally(() => {
            if (modelsPending.get(asked) === promise) modelsPending.delete(asked);
        });

    modelsPending.set(asked, promise);
    return promise;
}

/**
 * Whether one agent could actually run here, asked before it is switched on.
 *
 * The rule the whole feature rests on: the assistant drives the agents already
 * installed and already signed in on this machine, so being on the machine is
 * what a tick is asking about. Each agent answers for itself, because what
 * counts as being here differs: five of them are a binary to find, and a local
 * model is a server that either answers at the address or does not.
 *
 * An agent with no `detect` of its own passes, which is the right default for
 * one that has nothing to look for.
 *
 * Never throws. A check that fails is an answer of "no" with a reason on it,
 * not an exception for a settings page to work out what to do with.
 */
/**
 * Where each agent's CLI is, for the version check: `{ command, prefix }`, or
 * null when it is not installed. Most are one executable; Cursor on Windows is
 * a node.exe and the script it runs, and Vibe's ACP entry point sits beside
 * the `vibe` command that knows its version. OpenCode with no CLI runs from
 * its desktop app, whose version is in the package inside its archive (which
 * `fs` reads into under Electron) and which updates itself.
 */
function locateAgent(provider) {
    const agent = PROVIDERS[provider];
    if (!agent) return null;
    if (provider === 'opencode' && !agent.findOpenCode?.()) {
        const desktop = agent.findOpenCodeDesktop?.();
        if (!desktop) return null;
        let version = '';
        try {
            version = JSON.parse(fs.readFileSync(path.join(desktop.asar, 'package.json'), 'utf8')).version || '';
        } catch {
            // Left unread: the check says so rather than guessing.
        }
        return { command: desktop.exe, version, managedBy: 'app' };
    }
    if (provider === 'antigravity' && !agent.findAgy?.()) {
        const desktop = agent.findAntigravityDesktop?.();
        if (!desktop) return null;
        let version = '';
        if (desktop.asar) {
            try {
                version = JSON.parse(fs.readFileSync(path.join(desktop.asar, 'package.json'), 'utf8')).version || '';
            } catch {
                // Left unread: the check says so rather than guessing.
            }
        }
        return { command: desktop.exe, version, managedBy: 'app' };
    }
    if (provider === 'cursor') {
        const launch = agent.cursorLauncher?.([]);
        return launch ? { command: launch.command, prefix: launch.args } : null;
    }
    // The desktop app's own copy, which that app updates: the CLI's update
    // command would install a second copy beside it rather than touch it.
    if (provider === 'claude-desktop') {
        const command = agent.findClaude?.() || '';
        return command ? { command, managedBy: 'app' } : null;
    }
    if (provider === 'vibe') {
        const acpEntry = agent.findVibe?.() || '';
        if (!acpEntry) return null;
        const sibling = acpEntry.replace(/vibe-acp(\.\w+)?$/i, 'vibe$1');
        return { command: sibling !== acpEntry && fs.existsSync(sibling) ? sibling : acpEntry };
    }
    const finder = {
        'claude-code': agent.findClaude,
        codex: agent.findCodex,
        antigravity: agent.findAgy,
        muse: agent.findMuse,
        opencode: agent.findOpenCode,
        grok: agent.findGrok,
        kimi: agent.findKimi,
        qwen: agent.findQwen,
        pi: agent.findPi,
    }[provider];
    const command = finder ? finder() : '';
    return command ? { command } : null;
}

const versionChecker = require('./agent-versions').createVersionChecker({ locate: locateAgent });

/**
 * The installed and newest version of each named agent's CLI, for the
 * settings page's update check. Reads only: see agent-versions.js.
 */
function agentVersions({ providers = [] } = {}) {
    const wanted = (Array.isArray(providers) ? providers : []).filter(name => PROVIDERS[name]);
    return versionChecker.check(wanted);
}

async function detect(provider) {
    const agent = PROVIDERS[provider];
    if (!agent) return { provider, ok: false, reason: 'unknown' };
    if (!agent.detect) return { provider, ok: true, reason: '' };

    try {
        const verdict = await agent.detect({ settings: resolvedFor(provider) });
        return {
            provider,
            ok: Boolean(verdict?.ok),
            reason: verdict?.ok ? '' : (verdict?.reason || 'notFound'),
        };
    } catch (error) {
        console.error(`Could not check whether ${provider} is installed:`, error.message);
        return { provider, ok: false, reason: 'error' };
    }
}

function status(agentId = '') {
    const current = settings.get();
    return {
        // The settings of the agent a tab belongs to, which need not be the
        // one selected: the composer's menu offers that agent's accounts,
        // since those are the ones its conversations can run on.
        agentSettings: agentId ? settings.get(agentId) : current,
        ready: Boolean(PROVIDERS[current.provider]),
        provider: current.provider,
        providers: Object.keys(PROVIDERS),
        // Which of them can be sent a picture, so the composer offers the
        // attach button only where it would work.
        imageProviders: Object.keys(PROVIDERS).filter(name => PROVIDERS[name].supportsImages === true),
        // Whose runtime each agent answers on, so a tab for one agent does
        // not take the attach gate of whichever agent happens to be selected.
        agentProviders: Object.fromEntries(
            (agents.snapshot()?.agents || []).map(entry => [entry.id, settings.get(entry.id).provider])
        ),
        settings: current,
        // Null until a conversation has run once. The settings page says so
        // rather than guessing, because "no plan found" and "not asked yet"
        // are different answers.
        account: lastAccount,
        // Only if it belongs to the agent currently selected. Null otherwise,
        // which reads as "not asked yet" and is exactly what it is.
        models: modelCatalogs.get(current.provider) ?? null,
        // Every list read so far, keyed by the agent that answered, for the
        // composer's menu: it offers the models of every agent that is
        // switched on, so one list is not the question it is asking. Agents
        // that have not been asked are absent rather than null, which is how
        // the panel knows which of them it still has to ask.
        catalogs: Object.fromEntries(modelCatalogs),
        tools: catalog.TOOLS.map(tool => ({
            name: tool.name,
            title: tool.title,
            readOnly: tool.readOnly,
            bundle: catalog.bundleOf(tool.name),
        })),
        toolBundles: catalog.BUNDLES.map(bundle => ({
            id: bundle.id,
            title: bundle.title,
            always: bundle.always || undefined,
            tools: catalog.TOOLS.filter(tool => catalog.bundleOf(tool.name) === bundle.id).length,
        })),
    };
}

/**
 * Tear every conversation down, for a lock or a quit.
 *
 * Written out first, and then no further writes at all: `close` empties the map
 * the archive reads from, so a save landing any time after this point would
 * faithfully record that there is nothing left. Writing stays off until
 * `hydrate` fills the map again, which is deliberately not something this
 * function does on its way out: `will-quit` flushes a moment later, and by then
 * the only honest answer is the one already on disk.
 */
async function shutdown() {
    closingAll = true;
    try {
        await shutdownAll();
        await wasmer.shutdown();
    } finally {
        closingAll = false;
    }
}

/**
 * Every conversation being put down at once (the window closed, the app
 * quitting). Sync reads this to tell "closed for now" from "deleted".
 */
let closingAll = false;

async function shutdownAll() {
    // With failover on, a turn ended by closing the window or locking the app
    // is over, not cut short, and is closed as such: left open, a crash later
    // in the same process would bring it back. The system going down is the
    // other case, and stays open to be resumed after the restart.
    if (failover.isEnabled() && !failover.isSystemEnding()) {
        for (const conversation of conversations.values()) {
            if (!conversation.runId || (conversation.runKind || 'interactive') !== 'interactive') continue;
            try {
                runs.cancel(conversation.runId, 'The window was closed during this turn.');
            } catch {
                // Left open, it is closed out at the next launch instead.
            }
        }
    }

    // Before the flush, so each chart's last points are in its
    // conversation's log and it reads back as it was when the app went.
    liveMetrics.stopAll({ reason: 'Stopped when the app closed.' });
    archive.flush();
    archive.suspend();

    const ids = [...conversations.keys()];
    await Promise.all(ids.map(id => close(id)));
    for (const entry of [...pendingApprovals.values()]) {
        entry.resolve({ approved: false, message: 'The app closed the conversation.' }, 'denied');
    }
    for (const [requestId, entry] of [...pendingActions]) {
        entry.resolve({ success: false, message: 'The app closed the conversation.' });
        pendingActions.delete(requestId);
    }

    // Nothing is held in memory any more, so the next window reads the file
    // again, and turns writing back on when it does. That is not only the next
    // launch: on macOS the window closes through here and the app stays running
    // to be reopened from the dock.
    hydrated = false;
}

module.exports = {
    // A model lent between the computers of the fleet. See fleet/brain.js.
    hostRun,
    hostCloudRun,
    canLendModel,
    preferLender,
    metricSnapshot,
    stopMetric,
    probePreview,
    setNotifier,
    observe,
    setMessenger,
    setFileSender,
    setRemoteBridge,
    createMirror,
    ingestRemote,
    replaceRemoteEvents,
    updateMirror,
    remoteOf,
    has,
    isClosingAll: () => closingAll,
    showConversation,
    setWindowProbe,
    setToaster,
    setTabOpener,
    cancelRun,
    startJobRun,
    startTaskRun,
    unblockTask,
    resumeJobRun,
    resumeInterrupted,
    probeForJob,
    publicJob,
    exportMarkdown,
    readConversation,
    setConversationModel,
    startModel,
    startPick,
    starModel,
    adoptLegacyStar,
    startOnPick,
    rememberUsed,
    tidyMemory,
    memoryTidyRunning,
    secrets,
    resolveModel,
    reconfigure,
    create,
    get,
    conversationIds,
    importConversations,
    send,
    btw,
    steer,
    // Whether a conversation is in a turn now, for the buddy: what it hears
    // then steers that turn rather than starting another.
    isBusy: conversationId => Boolean(conversations.get(conversationId)?.busy),
    warm,
    warmUp,
    interrupt,
    park,
    close,
    setScope,
    meta,
    history,
    historyImage,
    sandboxes,
    sandboxGone,
    setSandboxPorts,
    upsertSandboxPort,
    removeSandboxPort,
    turnChanges,
    revertTurn,
    branch,
    list,
    listRecent,
    listOlder,
    listBotThreads,
    listGroupThreads,
    search,
    pin,
    reassign,
    sweepHistory,
    status,
    models,
    detect,
    agentVersions,
    shutdown,
    // Exported for the approval tests: the policy-to-gate translation is
    // the whole safety story for background runs, and it must stay pinned.
    effectiveSettings,
    respondToApproval,
    respondToAction,
    respondToQuestion,
    settings,
    // For the checkpoint tests, which play a turn's events through without
    // a runtime behind them, and the conversation tools' tests, which drive
    // one conversation's API the way its tools do.
    _test: {
        emit: (conversationId, event) => emit(conversations.get(conversationId), event),
        providers: PROVIDERS,
        conversationsApi: (conversationId) => conversationsApiFor(conversations.get(conversationId)),
        conversation: (conversationId) => conversations.get(conversationId),
        takeSteers: (conversationId) => takeSteers(conversations.get(conversationId)),
        requestQuestion: (conversationId, payload) => requestQuestion(conversations.get(conversationId), payload),
        questionWaitMs: (conversationId, signal) => questionWaitMs(conversations.get(conversationId), signal),
        requestApproval: (conversationId, payload) => requestApproval(conversations.get(conversationId), payload),
        spokenChoice,
        turnEnd,
        saidBefore: (conversationId) => saidBefore(conversations.get(conversationId)),
        reportToParent: (conversationId, status) => reportToParent(conversations.get(conversationId), status),
        noteSandbox: (conversationId, payload) => noteSandbox(conversations.get(conversationId), payload),
        setCheckWait: (ms) => { CHECK_WAIT = ms; },
    },
};
