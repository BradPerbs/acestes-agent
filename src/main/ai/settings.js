const { app, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const agents = require('../agents');
const buddyTone = require('./buddy-tone');
const openrouterTts = require('./openrouter-tts');
const personaplex = require('./personaplex');
const liveOmni = require('./live-omni');

/**
 * How the assistant is configured.
 *
 * Kept in its own file next to the session log's, rather than in the main
 * store, for the same reason that one is: none of it is a host, a key or a
 * snippet, and the store's shape is the thing that syncs between machines.
 * A model choice belongs to the machine the model runs on.
 *
 * The secrets here are API keys, and nothing writes them any more. The
 * assistant runs the agents already installed and already signed in on this
 * machine, which is the whole proposition of driving the user's own agent, and
 * an agent that is not on the machine is refused when it is switched on. A key
 * box beside that offered the opposite: an agent accepted on the promise of a
 * credential, and a failure saved up for the middle of a question. What remains
 * is read so that a key an older version stored is still handed to the agent it
 * belongs to, and nobody's working setup breaks on an update.
 */

/**
 * 3: the buddy on by default. A file an older version wrote has `buddy: false`
 * whether or not anyone chose it (the whole config is written), so it is
 * switched on once on the way in; written again as 3, a choice made since is
 * kept.
 */
const CONFIG_VERSION = 3;
const BUDDY_ON_FROM = 3;

const PROVIDERS = new Set([
    'acestes-cloud', 'claude-code', 'claude-desktop', 'codex', 'cursor', 'antigravity', 'muse', 'opencode', 'grok', 'kimi',
    'qwen', 'vibe', 'pi', 'local', 'openai',
]);

/**
 * The one runtime that takes a key from a box: an OpenAI-compatible API
 * such as OpenRouter. The agents run signed in on the machine and need
 * none; this one has nothing on the machine to sign in to.
 */
const KEYED_PROVIDERS = new Set(['openai', 'local']);

/**
 * The Claude Code sign-in a fleet shares: a long-lived token made with
 * `claude setup-token` on one computer, stored and synced beside the keys,
 * and used by any computer in the fleet that has no Claude Code login of its
 * own (see the provider's `authEnv`). Never a key for a runtime: it rides as
 * CLAUDE_CODE_OAUTH_TOKEN, not ANTHROPIC_API_KEY.
 */
const CLAUDE_FLEET_TOKEN = 'claude-code-token';

/** Every name the encrypted key store holds. */
const STORED_KEYS = new Set([...KEYED_PROVIDERS, CLAUDE_FLEET_TOKEN]);

/** Where the OpenAI-compatible API is, when the user has not said. */
const DEFAULT_API_URL = 'https://openrouter.ai/api/v1';

/**
 * Every level any agent here offers, low to high. The union, not one agent's
 * scale: Codex's newest models carry an `ultra` above `max`, Claude Code stops
 * at `max`, and which of them a menu shows is decided per model by what that
 * model says it supports. This is only the list of what can be stored.
 */
const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']);

/**
 * When to stop and ask.
 *
 *   always   every tool call waits for a person, including reads
 *   writes   "Workspace only": inside the granted folders everything runs
 *            on its own; outside them, and on the web, a call stops for a card
 *   never    nothing asks, but the app's local tools stay inside the
 *            granted folders and the runtimes keep their own sandboxes
 *   full     "Full access": nothing asks and nothing is fenced. The local
 *            tools reach any path on this computer, the runtimes run
 *            unsandboxed, and only the blocked list still refuses
 *
 * `writes` is the default because it is the only one that is useful and safe
 * at the same time. `always` turns reading a log file into a dialog and
 * trains people to click through; `never` and `full` hand a shell on every
 * saved host to a model with no one watching, and `full` this whole machine
 * as well.
 *
 * The stored value stays `writes` whatever the menu calls it, so nobody's
 * saved choice needs migrating when the label changes.
 */
const APPROVALS = new Set(['always', 'writes', 'never', 'full']);

/**
 * Where a command runs.
 *
 *   terminal    typed into the session the user is watching
 *   background  a separate exec channel, invisible
 *
 * `terminal` is the default because watching the assistant work is most of
 * what makes it possible to trust it, and a command that ran somewhere you
 * cannot see is one you have to take on faith. The background channel is
 * tidier (a real exit code, nothing typed at your prompt, no shell history)
 * and it is there for anyone who would rather have that.
 */
const COMMAND_MODES = new Set(['terminal', 'background']);

/** How fast the agent's cursor and typing go on this computer. See computer.js. */
const COMPUTER_PACES = new Set(['slow', 'normal', 'fast', 'turbo']);

/** How the buddy listens: live full-duplex with mute toggle, or legacy push-to-talk. */
const BUDDY_MODES = new Set(['duplex', 'ptt']);
/** How the local GPU voice server lifecycle is managed: smart auto (start on unmute, stop when idle), always warm, or manual. */
const BUDDY_PP_LIFECYCLES = new Set(['auto', 'always', 'manual']);
/** Live voice engine: Skydive (live vision + voice + tools) or local audio-only Moshi/PersonaPlex. */
const BUDDY_LIVE_ENGINES = new Set(['skydive', 'personaplex']);

/** Who turns speech into text, and how big a model. See speech.js. */
const VOICE_ENGINES = new Set(['parakeet', 'nemotron', 'whisper', 'faster-whisper']);
const VOICE_MODELS = new Set(['tiny', 'base', 'small', 'medium', 'large-v3', 'turbo']);

/** What a finished task sounds like. Mirrors SOUND_IDS in the renderer's lib/sounds.js. */
const DONE_SOUNDS = new Set([
    'chime', 'ding', 'pop', 'marimba',
    'coin', 'powerup', 'levelup', 'fanfare', 'tada', 'alert',
    'sadtrombone', 'rimshot', 'kaching', 'microwave', 'boing', 'slidewhistle',
    'quack', 'crickets', 'airhorn', 'recordscratch', 'drumroll', 'buzzer',
    'vineboom', 'bruh', 'oof', 'metalpipe', 'bong', 'bonk', 'fart', 'fartreverb',
    'dialup', 'dundundun', 'braaam',
    'flatline', 'funeral', 'toccata', 'youdied', 'kaboom',
    'off',
]);

/**
 * How the buddy's mark beside the cursor may look. Mirrors the ids in the
 * renderer's lib/buddy-look.js; a colour may also be any '#rrggbb'.
 */
const BUDDY_MARK_COLORS = new Set([
    'violet', 'cyan', 'lime', 'pink', 'gold', 'crimson', 'ice', 'ink',
    'sunset', 'aurora', 'neon', 'fire', 'ocean', 'rainbow', 'agent',
]);
const BUDDY_MARK_SHAPES = new Set([
    'arrow', 'pointer', 'plane', 'rocket', 'orb', 'ghost', 'star', 'heart', 'crystal', 'cat', 'ufo', 'emoji',
]);
const BUDDY_MARK_TRAILS = new Set(['none', 'comet', 'echo', 'sparkles', 'bubbles']);
const BUDDY_MARK_SIZES = new Set(['s', 'm', 'l', 'xl']);
const BUDDY_MARK_GLOWS = new Set(['none', 'soft', 'neon']);

/**
 * Where a local model server is listening.
 *
 * LM Studio's default, because it is the one most people arrive with and the
 * only one of these that ships a server switched on by a button. Anything that
 * speaks the same OpenAI-shaped API works by typing its address here: Ollama
 * is `http://localhost:11434/v1`, llama.cpp `http://localhost:8080/v1`, vLLM
 * `http://localhost:8000/v1`.
 */
const DEFAULT_LOCAL_URL = 'http://localhost:1234/v1';

const DEFAULTS = {
    enabled: true,
    /**
     * Every agent that is switched on, and the one that is answering.
     *
     * Two settings rather than one because they answer two questions. The list
     * is what the user set up: the agents they have a login or a key for, and
     * whose models the composer's menu is allowed to offer. `provider` is which
     * of those the next message goes to, and it moves every time a model is
     * picked out of that menu, because a model belongs to exactly one of them.
     *
     * `provider` is a member of `providers` whenever the list has anything in
     * it, enforced in `sanitize`. The list can be empty: nothing is ticked on a
     * machine with no agent installed, rather than an agent that is not there,
     * and a person can untick the last one. `provider` then keeps its value
     * and a conversation refuses to start (see `ensureProvider` in index.js).
     *
     * Empty here, and filled on the first run with Claude Code only if it is
     * actually installed: see `firstRunProviders`.
     */
    providers: [],
    provider: 'claude-code',
    // Only read when the provider is `local`. Kept here rather than in a
    // provider file because it is a setting the user types, and the settings
    // page is what has to hand it back to them next time.
    localBaseUrl: DEFAULT_LOCAL_URL,
    // Only read when the provider is `openai`: the base of an OpenAI-shaped
    // API reached with a key, OpenRouter by default.
    apiBaseUrl: DEFAULT_API_URL,
    // Empty means whatever the installed agent is already set to use.
    // Inheriting is the right default for a feature whose selling point is
    // that it is the user's own agent: a model pinned here would
    // silently override the choice they made there.
    model: '',
    effort: 'high',
    approval: 'writes',
    /**
     * What this agent's new chats start on, pinned with the star in the
     * composer's model menu: `{ provider, model, effort?, approval?,
     * account? }`, or null. It beats the model, effort and mode last used
     * anywhere in the app (see start-model.js); without it a new chat starts
     * on those. Shown, and cleared, on the agent's settings page.
     */
    starred: null,
    commandMode: 'terminal',
    // A ceiling on tool calls per turn, so a loop that is not converging stops
    // on its own rather than when someone notices. 0 is no ceiling at all, for
    // the long unattended runs where stopping halfway is the worse outcome;
    // each runtime turns it into its own spelling of "unlimited".
    maxTurns: 100,
    // How much terminal output a single read hands back.
    transcriptLines: 240,
    // Whether consecutive tool calls fold into one grouped row instead of
    // one row per call. On: a burst of reads and commands reads as a single
    // summary ("8 reads · 3 commands") that opens into the calls. Off keeps
    // every call as its own row, the way it always was.
    groupToolCalls: true,
    // Whether the assistant may touch this machine (its filesystem, its shell)
    // as well as the servers. On: the agent has the same tools it has in its
    // own terminal, and every call still stops at the approval card. Off is
    // there for anyone who wants the panel to reach servers and nothing else.
    // Looking things up on the web is not behind this switch: see the providers.
    allowLocalTools: true,
    // Commands that never need approval no matter the mode above, matched on
    // the first word. Seeded with the ones whose whole purpose is to look.
    autoApproveCommands: ['ls', 'cat', 'head', 'tail', 'grep', 'ps', 'df', 'du', 'uptime', 'whoami', 'systemctl status', 'journalctl'],
    /**
     * Commands the assistant is never allowed to run, whatever else is set.
     *
     * The opposite end of the list above, and not a mirror of it. Being absent
     * from `autoApproveCommands` only means "ask first", so a second list that
     * also meant "ask first" would say nothing. These are refused outright: no
     * approval card, no way to say yes, and `never ask` does not reach them
     * either. That is the only reading that earns the setting its place.
     *
     * Seeded with the one command that is nearly always a mistake when it comes
     * from something other than a person who meant it.
     */
    blockedCommands: ['rm -rf'],
    // One-click questions on the empty panel. Empty on purpose: a canned list
    // of things nobody here asked for is filler, and the useful ones are the
    // ones a particular person asks their particular fleet over and over.
    quickPrompts: [],
    // Whether the agent has a memory at all: its notes in the prompt, the
    // ones that bear on each message sent with it, and the remember, recall
    // and forget tools. Off makes every conversation start from nothing but
    // the prompt and what the user says. The notebook itself is kept, and
    // the Memory page still shows and edits it, so switching back on loses
    // nothing. See memory.js.
    memory: true,
    // After a turn that did real work, ask the agent to write down what is
    // worth keeping. Off by default: it is an extra turn, and a visible one.
    // Never runs while `memory` is off.
    autoRemember: false,
    // Now and then, once the agent has been quiet a while, its runtime reads
    // the notebook and merges duplicates, brings stale notes up to date and
    // files each under its kind. On by default: it is what keeps the notes
    // small and the rules in the prompt. Every change is logged on the Memory
    // page and the last tidy can be undone. Never runs while `memory` is off.
    // See memory-tidy.js.
    memoryTidy: true,
    // Whether the agent keeps a map of how each app goes, as a graph of steps
    // and the transitions between them: built from what it did at the
    // computer and what went wrong, by its own runtime after a turn, and shown
    // back to it a few transitions at a time as it works in that app again.
    // On by default: it is what stops the eleventh job in an app going like
    // the first. Every map is on the Memory page, where a step or a whole
    // map can be taken out. Never kept while `memory` is off. See
    // procedures.js.
    procedures: true,
    // Whether the agent may use this computer's apps with the real mouse and
    // keyboard. Off until someone switches it on: it is the one tool that acts
    // where the person is working. See computer.js.
    computerUse: false,
    // Whether the agent may start Spaceyard cloud sandboxes and work in them
    // with the same computer tools: a desktop of its own, billed by the
    // minute on the user's key (the secret `spaceyard`). Off until switched
    // on. How long one may sit unused before it stops, and how long a stopped
    // one is kept before it is destroyed (minutes; -1 never, 0 at once). See
    // spaceyard.js.
    spaceyard: false,
    spaceyardIdle: 15,
    spaceyardDestroy: 1440,
    // Tool bundles: groups of tools switched on or off together, not one by
    // one. All on by default, so upgrading changes nothing; switching a bundle
    // off leaves those definitions out of what the model is offered, saving
    // ~2-6k tokens per bundle per turn. See BUNDLES in tools.js.
    toolBundles: {
        workspace: true,
        desktop: true,
        memory: true,
        inventory: true,
        automation: true,
        collaboration: true,
        integrations: true,
    },
    // Bare provider CLI: the runtime runs as it does in a terminal, with no
    // Acestes system prompt, no per-message session briefing, and none of
    // the app's tools attached. What you type plus the CLI's own tools is
    // the whole context, so a "Hi" costs
    // the CLI's baseline instead of ~12k. Servers, inventory and memory are
    // unreachable while on (their tools are what reaches them), and the
    // CLI's own permission model answers for its native tools. Only CLI
    // runtimes honour it; direct-API modes are unchanged. Off by default.
    bareProvider: false,
    // How fast the cursor travels and the typing goes. Turbo is instant glide + batched typing.
    computerPace: 'turbo',
    // Speaking a message instead of typing it: the composer's microphone,
    // transcribed on this machine. On from the start with Parakeet, which
    // writes as the user talks and needs nothing installed; the two Whispers
    // are the others, for languages Parakeet does not know. The model and
    // language are theirs: the language is the app's own when empty
    // (Faster-Whisper detects it, as Parakeet does). See speech.js.
    voiceInput: true,
    voiceEngine: 'parakeet',
    voiceModel: 'base',
    voiceLanguage: '',
    /**
     * The buddy always on: a notch at the top of the screen and a mark beside
     * the cursor even with no agent at work (they show whenever one is,
     * whatever this says), and Acestes kept in the background. Hold Ctrl+Alt
     * anywhere and say what you want; the agent is handed the screen and where
     * you point, and does it with the computer tools. The machine's, like the
     * voice settings it listens with, and on from the start. `buddyAgent` is
     * who it talks to, '' for the agent selected in the app; `buddySpeak`
     * reads its recap aloud; `buddyNotch` shows the notch, for the agents at
     * work too. See buddy.js.
     */
    buddy: true,
    // Full-duplex live voice (mute button + Ctrl+Alt toggle) vs legacy push-to-talk hold.
    buddyMode: 'duplex',
    buddyAgent: '',
    buddySpeak: true,
    buddyNotch: true,
    // Full-duplex speech-to-speech server configuration (Kyutai Moshi / NVIDIA PersonaPlex).
    buddyPersonaPlexEnabled: true,
    buddyPersonaPlexModel: personaplex.DEFAULT_MODEL,
    buddyPersonaPlexUrl: personaplex.DEFAULT_URL,
    buddyPersonaPlexVoice: personaplex.DEFAULT_VOICE,
    buddyPersonaPlexPrompt: '',
    buddyPersonaPlexCpuOffload: false,
    buddyPersonaPlexLifecycle: 'auto',
    buddyPersonaPlexIdleMinutes: 10,
    // Skydive live multimodal (vision + voice + two-tier tools) configuration.
    buddyLiveEngine: 'personaplex',
    buddySkydiveProvider: liveOmni.DEFAULT_PROVIDER,
    buddySkydiveModel: '',
    buddySkydiveVoice: 'Aoede',
    buddySkydiveUrl: liveOmni.DEFAULT_LOCAL_OMNI_URL,
    buddySkydiveVision: true,
    buddySkydiveFps: 4,
    buddySkydiveReflexes: true,
    buddySkydiveRecordTraces: false,
    // Where the notch was dragged to, kept across restarts: the display (by
    // its id) and a place on it as fractions of its size, docked to the top
    // edge or a side, or floating. Null for the top middle of the main display. See
    // `cleanNotchPlace`, and `moveNotch` in buddy.js.
    buddyNotchPlace: null,
    // How the mark beside the cursor looks: a colour (one of BUDDY_MARK_COLORS,
    // 'agent' for the agent's own, 'rainbow', or a '#rrggbb' of one's own), a
    // shape, the emoji the 'emoji' shape wears, a trail left as it moves, a
    // size and a glow. Kept with renderer/lib/buddy-look.js, which draws them.
    buddyMarkColor: 'violet',
    buddyMarkShape: 'arrow',
    buddyMarkEmoji: '\u{1F47E}',
    buddyMarkTrail: 'none',
    buddyMarkSize: 'm',
    buddyMarkGlow: 'soft',
    // Whose voice says the recap: this computer's ('system'), ElevenLabs,
    // with its model and voice, or one of OpenRouter's speech models, with
    // its own model and voice. The keys are in the keychain, as the secrets
    // `elevenlabs` and `openrouter`, never here. See elevenlabs.js and
    // openrouter-tts.js. Set on the Voice page.
    buddyVoice: 'system',
    buddyVoiceModel: 'eleven_v4',
    buddyVoiceId: '',
    // '' for the default model (openrouter-tts.js) and for the model's first voice.
    buddyOpenRouterModel: '',
    buddyOpenRouterVoice: '',
    // How what it says aloud sounds: a tone by name, and the person's own
    // words for it ("emphatic, cracks a joke now and then"). See buddy-tone.js.
    buddyTone: 'neutral',
    buddyToneNote: '',
    /**
     * How many days a conversation nobody has touched is kept before it is
     * deleted. 0, the default, is forever: the history keeps everything
     * unless the user chose otherwise here. The machine's, not one agent's,
     * since the history on this computer is one. Pinned conversations are
     * kept whatever this says. See `sweepHistory` in index.js.
     */
    historyDays: 0,
    /**
     * The sound played with the notification that a task finished out of
     * sight, and how loud (0-100). The machine's, like the speakers it comes
     * out of. Questions and approvals keep the app's chime whatever is
     * picked here, so "needs you" never sounds like "done". See
     * lib/sounds.js in the renderer.
     */
    doneSound: 'chime',
    doneSoundVolume: 70,
    /**
     * Which sign-in each runtime uses for this agent, by runtime: an id from
     * accounts.js, or nothing for the login the machine already has. Only
     * the runtimes that can hold more than one appear, and an id whose account
     * has since been removed reads as the machine's own when it is resolved.
     */
    accounts: {},
    /**
     * The other sign-ins ticked beside the one in use, by runtime:
     * `{ 'claude-code': ['acct-…'] }`. The ticked accounts are the ones the
     * agent uses: with two or more, the composer's menu lists each model once
     * per account, and picking one runs that conversation on that account.
     * The one in `accounts` is always ticked and is not repeated here; it is
     * what a conversation that has not picked runs on.
     */
    menuAccounts: {},
    /**
     * The models each runtime hides from the composer's menu, by runtime:
     * `{ 'codex': ['gpt-5.1-codex-mini'] }`. Display only: hiding a model
     * declutters the menu, it never blocks anything already running on it,
     * and the menu keeps offering the model the conversation is on whatever
     * is ticked on the settings page.
     */
    hiddenModels: {},
};

/** Ten years: the longest period the history setting takes, short of forever. */
const HISTORY_MAX_DAYS = 3650;

const stateFile = () => path.join(app.getPath('userData'), 'assistant.json');

/**
 * Newer full-duplex Buddy settings mirrored to a sidecar file so an older
 * installed build writing `assistant.json` cannot strip them out.
 */
const BUDDY_LIVE_KEYS = [
    'buddyMode',
    'buddyLiveEngine',
    'buddyPersonaPlexEnabled',
    'buddyPersonaPlexModel',
    'buddyPersonaPlexUrl',
    'buddyPersonaPlexVoice',
    'buddyPersonaPlexPrompt',
    'buddyPersonaPlexCpuOffload',
    'buddyPersonaPlexLifecycle',
    'buddyPersonaPlexIdleMinutes',
    'buddySkydiveProvider',
    'buddySkydiveModel',
    'buddySkydiveVoice',
    'buddySkydiveUrl',
    'buddySkydiveVision',
    'buddySkydiveFps',
    'buddySkydiveReflexes',
    'buddySkydiveRecordTraces',
];
const buddyLiveFile = () => path.join(app.getPath('userData'), 'buddy-live.json');

function readBuddyLiveSidecar() {
    try {
        if (!fs.existsSync(buddyLiveFile())) return null;
        const parsed = JSON.parse(fs.readFileSync(buddyLiveFile(), 'utf8'));
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

function writeBuddyLiveSidecar(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    try {
        const snapshot = { version: CONFIG_VERSION };
        for (const key of BUDDY_LIVE_KEYS) {
            if (key in cfg) snapshot[key] = cfg[key];
        }
        fs.writeFileSync(buddyLiveFile(), JSON.stringify(snapshot), 'utf8');
    } catch {
        // Best-effort sidecar mirror.
    }
}

let config = null;

/**
 * The stored keys, one per provider, each encrypted by the OS keychain.
 *
 * Filled from disk and never added to. Kept keyed by provider rather than
 * flattened, because that is how they were written and because a key handed to
 * the wrong agent is not a fallback, it is a login failure with a confusing
 * message.
 */
let secrets = {};

function clampNumber(value, fallback, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(Math.max(Math.floor(number), min), max);
}

/**
 * An address for a local model server, or the default if it is not one.
 *
 * Only http and https, and nothing with credentials or a query on it: this is
 * pasted from a server's own console and then used to build request URLs, so
 * the shapes that would surprise someone are refused here rather than being
 * discovered halfway through a conversation. The trailing slash goes so
 * `${base}/models` never has two of them.
 */
function cleanUrl(value, fallback) {
    const text = String(value ?? '').trim();
    if (!text) return fallback;
    try {
        const url = new URL(text);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return fallback;
        if (url.username || url.password) return fallback;
        return `${url.origin}${url.pathname.replace(/\/+$/, '')}`.slice(0, 300);
    } catch {
        return fallback;
    }
}

/**
 * Which agents are switched on, as a list with no gaps in it.
 *
 * A config written before more than one could be on at a time has no list at
 * all, only the agent it was set to. That one is the answer: it was the only
 * one running, so it is the only one switched on, and the machine goes on
 * behaving exactly as it did.
 *
 * An empty list is kept as it is: that is the user having unticked every
 * agent, or a machine with none installed. A list that had names in it and
 * lost them all to the filter (agents a newer build knows of) falls back to
 * the agent that was selected, as it always did.
 */
function readProviders(raw, provider) {
    if (Array.isArray(raw.providers)) {
        const kept = [...new Set(raw.providers.filter(name => PROVIDERS.has(name)))];
        if (kept.length > 0 || raw.providers.length === 0) return kept;
        return [provider];
    }
    return PROVIDERS.has(raw.provider) ? [provider] : [...DEFAULTS.providers];
}

/**
 * What is ticked the first time the app runs, before anyone has chosen.
 *
 * Claude Code if it is on this machine, and nothing otherwise. It used to be
 * Claude Code unconditionally, which on a machine without it was a ticked card
 * for an agent that was not there, and, being the only one, could not be
 * unticked either. Only Claude Code is looked for because it was the default
 * before; the others are a tick away and are checked when ticked.
 *
 * Required here rather than at the top: the provider requires this file.
 */
function firstRunProviders() {
    try {
        return require('./providers/claude-code').findClaude() ? ['claude-code'] : [];
    } catch (error) {
        console.error('Could not look for Claude Code on the first run:', error.message);
        return [];
    }
}

/**
 * A starred start for new chats, or null when it names no model on a runtime
 * this build has. An effort or mode it does not know is dropped, not the star.
 */
function cleanStar(raw) {
    if (!raw || typeof raw !== 'object' || !PROVIDERS.has(raw.provider)) return null;
    const model = typeof raw.model === 'string' ? raw.model.trim().slice(0, 160) : '';
    if (!model) return null;
    const out = { provider: raw.provider, model };
    if (EFFORTS.has(raw.effort)) out.effort = raw.effort;
    if (APPROVALS.has(raw.approval)) out.approval = raw.approval;
    if (typeof raw.account === 'string' && raw.account.trim()) out.account = raw.account.trim().slice(0, 80);
    return out;
}

/**
 * Where the buddy's notch was dragged to: `{ display, x, y, dock }`, the
 * display's id as a string ('' for the main one), x and y the middle of the
 * notch at rest as fractions of that display's width and height, and `dock`
 * the edge it is docked to: 'top' (y is 0 then), 'left' or 'right' (x is 0
 * or 1), or false for floating. `true`, from before it docked to the sides,
 * is the top. Anything else is null: the top middle of the main display.
 */
function cleanNotchPlace(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const dock = raw.dock === true ? 'top' : ['top', 'left', 'right'].includes(raw.dock) ? raw.dock : false;
    const fraction = value => Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
    return {
        display: typeof raw.display === 'string' || typeof raw.display === 'number' ? String(raw.display).slice(0, 40) : '',
        x: dock === 'left' ? 0 : dock === 'right' ? 1 : fraction(x),
        y: dock === 'top' ? 0 : fraction(y),
        dock,
    };
}

/**
 * The emoji the mark wears as the 'emoji' shape: the first few characters of
 * whatever was typed, without spaces or markup, or the default if that leaves
 * nothing. Long enough for an emoji built of several code points (a family,
 * a flag, a skin tone), not for a sentence.
 */
function cleanMarkEmoji(raw) {
    const text = String(raw || '').replace(/[\s<>&"'`]/g, '');
    const kept = Array.from(text).slice(0, 8).join('');
    return kept || DEFAULTS.buddyMarkEmoji;
}

function sanitize(raw) {
    const next = {
        ...DEFAULTS,
        providers: [...DEFAULTS.providers],
        autoApproveCommands: [...DEFAULTS.autoApproveCommands],
        blockedCommands: [...DEFAULTS.blockedCommands],
        quickPrompts: [...DEFAULTS.quickPrompts],
        toolBundles: { ...DEFAULTS.toolBundles },
        accounts: {},
        menuAccounts: {},
        hiddenModels: {},
        instructions: '',
    };
    if (raw && typeof raw === 'object') {
        if ('enabled' in raw) next.enabled = Boolean(raw.enabled);
        // What the user wrote for the agent about itself, sent ahead of every
        // conversation. Long enough for a page of house rules.
        if (typeof raw.instructions === 'string') next.instructions = raw.instructions.trim().slice(0, 4000);
        if (PROVIDERS.has(raw.provider)) next.provider = raw.provider;
        next.providers = readProviders(raw, next.provider);
        // The agent answering has to be one of the agents that are on.
        // Whichever way the two disagree the list wins, because the list is
        // what the user was changing: switching off the agent you were on
        // hands the conversation to the first one still standing rather than
        // leaving a model menu that cannot offer what is selected. With none
        // standing, `provider` stays as it was: nothing runs until one is on.
        if (next.providers.length > 0 && !next.providers.includes(next.provider)) next.provider = next.providers[0];
        if ('localBaseUrl' in raw) next.localBaseUrl = cleanUrl(raw.localBaseUrl, DEFAULTS.localBaseUrl);
        if ('apiBaseUrl' in raw) next.apiBaseUrl = cleanUrl(raw.apiBaseUrl, DEFAULTS.apiBaseUrl);
        // Long enough for the publisher-and-repository ids a local server
        // reports, which run past the 80 characters an alias needs.
        if (typeof raw.model === 'string') next.model = raw.model.trim().slice(0, 160);
        if (EFFORTS.has(raw.effort)) next.effort = raw.effort;
        if (APPROVALS.has(raw.approval)) next.approval = raw.approval;
        if ('starred' in raw) next.starred = cleanStar(raw.starred);
        if (COMMAND_MODES.has(raw.commandMode)) next.commandMode = raw.commandMode;
        // Exactly 0, not anything that reads as 0: a missing value is the
        // default and a null or "0" is clamped as before, so nothing becomes
        // "unlimited" by accident.
        next.maxTurns = raw.maxTurns === 0 ? 0 : clampNumber(raw.maxTurns, DEFAULTS.maxTurns, 1, 200);
        next.transcriptLines = clampNumber(raw.transcriptLines, DEFAULTS.transcriptLines, 20, 2000);
        if ('allowLocalTools' in raw) next.allowLocalTools = Boolean(raw.allowLocalTools);
        if ('groupToolCalls' in raw) next.groupToolCalls = Boolean(raw.groupToolCalls);
        if ('memory' in raw) next.memory = Boolean(raw.memory);
        if ('autoRemember' in raw) next.autoRemember = Boolean(raw.autoRemember);
        if ('memoryTidy' in raw) next.memoryTidy = Boolean(raw.memoryTidy);
        if ('procedures' in raw) next.procedures = Boolean(raw.procedures);
        if ('computerUse' in raw) next.computerUse = Boolean(raw.computerUse);
        if ('spaceyard' in raw) next.spaceyard = Boolean(raw.spaceyard);
        if ('spaceyardIdle' in raw) next.spaceyardIdle = clampNumber(raw.spaceyardIdle, DEFAULTS.spaceyardIdle, 5, 43200);
        if ('spaceyardDestroy' in raw) {
            // -1 keeps it, 0 destroys it as soon as it stops; anything else up to 30 days.
            next.spaceyardDestroy = raw.spaceyardDestroy === -1 || raw.spaceyardDestroy === 0
                ? raw.spaceyardDestroy
                : clampNumber(raw.spaceyardDestroy, DEFAULTS.spaceyardDestroy, 1, 43200);
        }
        if ('bareProvider' in raw) next.bareProvider = Boolean(raw.bareProvider);
        if (raw.toolBundles && typeof raw.toolBundles === 'object' && !Array.isArray(raw.toolBundles)) {
            // Known bundles only; unknown keys are dropped. Missing reads as
            // on, so an older config keeps everything it always had.
            const known = ['workspace', 'desktop', 'memory', 'inventory', 'automation', 'collaboration', 'integrations'];
            next.toolBundles = {};
            for (const id of known) {
                next.toolBundles[id] = id in raw.toolBundles ? raw.toolBundles[id] !== false : true;
            }
        } else {
            next.toolBundles = { ...DEFAULTS.toolBundles };
        }
        if (COMPUTER_PACES.has(raw.computerPace)) next.computerPace = raw.computerPace;
        if ('voiceInput' in raw) next.voiceInput = Boolean(raw.voiceInput);
        if (VOICE_ENGINES.has(raw.voiceEngine)) next.voiceEngine = raw.voiceEngine;
        if (VOICE_MODELS.has(raw.voiceModel)) next.voiceModel = raw.voiceModel;
        if (typeof raw.voiceLanguage === 'string' && /^[a-z]{0,3}$/.test(raw.voiceLanguage)) next.voiceLanguage = raw.voiceLanguage;
        if ('buddy' in raw) next.buddy = Boolean(raw.buddy);
        if (BUDDY_MODES.has(raw.buddyMode)) next.buddyMode = raw.buddyMode;
        if (typeof raw.buddyAgent === 'string') next.buddyAgent = raw.buddyAgent.trim().slice(0, 200);
        if ('buddySpeak' in raw) next.buddySpeak = Boolean(raw.buddySpeak);
        if ('buddyNotch' in raw) next.buddyNotch = Boolean(raw.buddyNotch);
        if ('buddyPersonaPlexEnabled' in raw) next.buddyPersonaPlexEnabled = Boolean(raw.buddyPersonaPlexEnabled);
        if ('buddyPersonaPlexModel' in raw) next.buddyPersonaPlexModel = personaplex.cleanModel(raw.buddyPersonaPlexModel);
        if ('buddyPersonaPlexUrl' in raw) next.buddyPersonaPlexUrl = personaplex.cleanUrl(raw.buddyPersonaPlexUrl, personaplex.DEFAULT_URL);
        if ('buddyPersonaPlexVoice' in raw) next.buddyPersonaPlexVoice = personaplex.cleanVoice(raw.buddyPersonaPlexVoice);
        if (typeof raw.buddyPersonaPlexPrompt === 'string') next.buddyPersonaPlexPrompt = raw.buddyPersonaPlexPrompt.replace(/\s+/g, ' ').trim().slice(0, 1200);
        if ('buddyPersonaPlexCpuOffload' in raw) next.buddyPersonaPlexCpuOffload = Boolean(raw.buddyPersonaPlexCpuOffload);
        if (BUDDY_PP_LIFECYCLES.has(raw.buddyPersonaPlexLifecycle)) next.buddyPersonaPlexLifecycle = raw.buddyPersonaPlexLifecycle;
        if ('buddyPersonaPlexIdleMinutes' in raw) {
            next.buddyPersonaPlexIdleMinutes = clampNumber(raw.buddyPersonaPlexIdleMinutes, DEFAULTS.buddyPersonaPlexIdleMinutes, 1, 120);
        }
        if (BUDDY_LIVE_ENGINES.has(raw.buddyLiveEngine)) next.buddyLiveEngine = raw.buddyLiveEngine;
        if ('buddySkydiveProvider' in raw) next.buddySkydiveProvider = liveOmni.cleanProvider(raw.buddySkydiveProvider);
        if (typeof raw.buddySkydiveModel === 'string') next.buddySkydiveModel = raw.buddySkydiveModel.trim().slice(0, 140);
        if (typeof raw.buddySkydiveVoice === 'string') next.buddySkydiveVoice = raw.buddySkydiveVoice.trim().slice(0, 40) || DEFAULTS.buddySkydiveVoice;
        if ('buddySkydiveUrl' in raw) next.buddySkydiveUrl = liveOmni.cleanLocalUrl(raw.buddySkydiveUrl, liveOmni.DEFAULT_LOCAL_OMNI_URL);
        if ('buddySkydiveVision' in raw) next.buddySkydiveVision = Boolean(raw.buddySkydiveVision);
        if ('buddySkydiveFps' in raw) next.buddySkydiveFps = clampNumber(raw.buddySkydiveFps, DEFAULTS.buddySkydiveFps, 1, 5);
        if ('buddySkydiveReflexes' in raw) next.buddySkydiveReflexes = Boolean(raw.buddySkydiveReflexes);
        if ('buddySkydiveRecordTraces' in raw) next.buddySkydiveRecordTraces = Boolean(raw.buddySkydiveRecordTraces);
        if ('buddyNotchPlace' in raw) next.buddyNotchPlace = cleanNotchPlace(raw.buddyNotchPlace);
        if (BUDDY_MARK_COLORS.has(raw.buddyMarkColor) || /^#[0-9a-f]{6}$/i.test(String(raw.buddyMarkColor || ''))) {
            next.buddyMarkColor = String(raw.buddyMarkColor).toLowerCase();
        }
        if (BUDDY_MARK_SHAPES.has(raw.buddyMarkShape)) next.buddyMarkShape = raw.buddyMarkShape;
        if (typeof raw.buddyMarkEmoji === 'string') next.buddyMarkEmoji = cleanMarkEmoji(raw.buddyMarkEmoji);
        if (BUDDY_MARK_TRAILS.has(raw.buddyMarkTrail)) next.buddyMarkTrail = raw.buddyMarkTrail;
        if (BUDDY_MARK_SIZES.has(raw.buddyMarkSize)) next.buddyMarkSize = raw.buddyMarkSize;
        if (BUDDY_MARK_GLOWS.has(raw.buddyMarkGlow)) next.buddyMarkGlow = raw.buddyMarkGlow;
        if (['system', 'elevenlabs', 'openrouter'].includes(raw.buddyVoice)) next.buddyVoice = raw.buddyVoice;
        if (typeof raw.buddyOpenRouterModel === 'string' && (!raw.buddyOpenRouterModel || openrouterTts.MODEL_ID.test(raw.buddyOpenRouterModel))) {
            next.buddyOpenRouterModel = raw.buddyOpenRouterModel;
        }
        if (typeof raw.buddyOpenRouterVoice === 'string' && (!raw.buddyOpenRouterVoice || openrouterTts.VOICE.test(raw.buddyOpenRouterVoice))) {
            next.buddyOpenRouterVoice = raw.buddyOpenRouterVoice;
        }
        if (['eleven_v4', 'eleven_flash_v2_5'].includes(raw.buddyVoiceModel)) next.buddyVoiceModel = raw.buddyVoiceModel;
        if (typeof raw.buddyVoiceId === 'string' && /^[A-Za-z0-9]{0,40}$/.test(raw.buddyVoiceId)) next.buddyVoiceId = raw.buddyVoiceId;
        if (buddyTone.NAMES.includes(raw.buddyTone)) next.buddyTone = raw.buddyTone;
        if (typeof raw.buddyToneNote === 'string') next.buddyToneNote = buddyTone.cleanNote(raw.buddyToneNote);
        // Forever unless a number of days is actually given: anything that is
        // not one keeps everything, never the other way round.
        next.historyDays = clampNumber(raw.historyDays, DEFAULTS.historyDays, 0, HISTORY_MAX_DAYS);
        if (DONE_SOUNDS.has(raw.doneSound)) next.doneSound = raw.doneSound;
        next.doneSoundVolume = clampNumber(raw.doneSoundVolume, DEFAULTS.doneSoundVolume, 0, 100);
        if (Array.isArray(raw.autoApproveCommands)) {
            next.autoApproveCommands = raw.autoApproveCommands
                .map(entry => String(entry || '').trim().toLowerCase())
                .filter(Boolean)
                .slice(0, 100);
        }
        // Only replaced when the patch actually carries a list. An older config
        // written before this setting existed leaves the default in place, so
        // upgrading the app does not quietly unblock anything.
        if (Array.isArray(raw.blockedCommands)) {
            next.blockedCommands = raw.blockedCommands
                .map(entry => String(entry || '').replace(/\s+/g, ' ').trim().toLowerCase())
                .filter(Boolean)
                .slice(0, 100);
        }
        if (raw.accounts && typeof raw.accounts === 'object' && !Array.isArray(raw.accounts)) {
            next.accounts = Object.fromEntries(Object.entries(raw.accounts)
                .filter(([provider, id]) => PROVIDERS.has(provider) && typeof id === 'string' && id.trim())
                .map(([provider, id]) => [provider, id.trim().slice(0, 80)]));
        }
        if (raw.menuAccounts && typeof raw.menuAccounts === 'object' && !Array.isArray(raw.menuAccounts)) {
            next.menuAccounts = Object.fromEntries(Object.entries(raw.menuAccounts)
                .filter(([provider, ids]) => PROVIDERS.has(provider) && Array.isArray(ids))
                .map(([provider, ids]) => [provider, [...new Set(ids
                    .filter(id => typeof id === 'string' && id.trim())
                    .map(id => id.trim().slice(0, 80)))].slice(0, 20)])
                .filter(([, ids]) => ids.length > 0));
        }
        if (raw.hiddenModels && typeof raw.hiddenModels === 'object' && !Array.isArray(raw.hiddenModels)) {
            next.hiddenModels = Object.fromEntries(Object.entries(raw.hiddenModels)
                .filter(([provider]) => PROVIDERS.has(provider))
                .map(([provider, ids]) => [provider, [...new Set(
                    (Array.isArray(ids) ? ids : [])
                        .filter(id => typeof id === 'string' && id.trim())
                        .map(id => id.trim().slice(0, 160)))].slice(0, 200)])
                .filter(([, ids]) => ids.length > 0));
        }
        if (Array.isArray(raw.quickPrompts)) {
            // Kept as written, case and all: these are sentences a person typed
            // for themselves, not identifiers to be matched against anything.
            next.quickPrompts = raw.quickPrompts
                .map(entry => String(entry || '').replace(/\s+/g, ' ').trim().slice(0, 300))
                .filter(Boolean)
                .slice(0, 12);
        }
    }
    return next;
}

/**
 * The keys as they are on disk, whichever version wrote them.
 *
 * A file from before there was one key per provider has a single `apiKey`, and
 * the provider it belonged to is the one that was selected when it was typed.
 * So it is filed under that provider rather than dropped or copied to all of
 * them: the machine goes on working exactly as it did, and nothing else
 * inherits a credential meant for somebody else's API.
 */
function readSecrets(parsed, provider) {
    const stored = parsed?.keys;
    if (stored && typeof stored === 'object') {
        const kept = {};
        for (const [name, value] of Object.entries(stored)) {
            if ((PROVIDERS.has(name) || name === CLAUDE_FLEET_TOKEN) && typeof value === 'string' && value) kept[name] = value;
        }
        return kept;
    }
    return typeof parsed?.apiKey === 'string' && parsed.apiKey
        ? { [provider]: parsed.apiKey }
        : {};
}

function load() {
    if (config) return config;
    try {
        const sidecar = readBuddyLiveSidecar();
        if (fs.existsSync(stateFile())) {
            const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
            const rawConfig = parsed?.config && typeof parsed.config === 'object' ? { ...parsed.config } : {};
            if (sidecar) {
                for (const key of BUDDY_LIVE_KEYS) {
                    if (!(key in rawConfig) && key in sidecar) rawConfig[key] = sidecar[key];
                }
            }
            config = sanitize(rawConfig);
            secrets = readSecrets(parsed, config.provider);
            // From before the buddy was on by default: on, as for a new install.
            if ((Number(parsed?.version) || 0) < BUDDY_ON_FROM) config.buddy = true;
        } else {
            // Not written until something is changed, so until then each
            // start looks again and a Claude Code installed in the meantime
            // is ticked on the next run.
            config = sanitize(sidecar || null);
            config.providers = firstRunProviders();
        }
    } catch (error) {
        console.error('Could not read the assistant settings:', error.message);
        config = sanitize(null);
    }
    return config;
}

function persist() {
    try {
        fs.writeFileSync(
            stateFile(),
            JSON.stringify({ version: CONFIG_VERSION, config, keys: secrets }),
            'utf8'
        );
        writeBuddyLiveSidecar(config);
    } catch (error) {
        console.error('Could not save the assistant settings:', error.message);
    }
}

/**
 * The settings that belong to an agent rather than to the machine.
 *
 * The base is what the machine has: which runtimes are switched on, where a
 * local server is, what keys an older version left. What an agent *is*, which
 * runtime answers for it, what it may do unattended, what it has been told
 * about itself, is the agent's own, kept as a patch per agent in the registry
 * and validated here on the way in and on the way out.
 */
const PER_AGENT = [
    'provider', 'model', 'effort', 'approval', 'starred', 'commandMode', 'maxTurns',
    'transcriptLines', 'allowLocalTools', 'autoApproveCommands',
    'blockedCommands', 'quickPrompts', 'instructions', 'memory', 'autoRemember', 'memoryTidy', 'procedures',
    'accounts', 'menuAccounts', 'computerUse', 'computerPace',
    'spaceyard', 'spaceyardIdle', 'spaceyardDestroy',
    'toolBundles', 'bareProvider',
];

const pick = (source, keys) => Object.fromEntries(
    keys.filter(key => source && key in source).map(key => [key, source[key]]),
);

/**
 * Quick prompts belong to one agent and never inherit from the shared base.
 * Older builds (before quickPrompts joined GLOBAL_EXCEPT) could leave them on
 * the shared base config, where any agent without its own override would pick
 * them up. Move any leftover base prompts once onto the default Acestes agent
 * (if it has none of its own yet) and clear them from the shared base.
 */
function stripBaseQuickPrompts(base) {
    if (!Array.isArray(base.quickPrompts) || base.quickPrompts.length === 0) return base;
    const list = agents.snapshot().agents || [];
    const host = list.find(agent => isGlobalSource(agent.id)) || list[0];
    if (host) {
        const own = agents.overrides(host.id);
        if (!('quickPrompts' in own)) {
            agents.setOverrides(host.id, { ...own, quickPrompts: [...base.quickPrompts] });
        }
    }
    base.quickPrompts = [];
    persist();
    return base;
}

/** The settings as one agent sees them: the base with its own patch over it. */
function effective(agentId) {
    const id = agents.get(agentId)?.id || agents.activeId();
    const base = stripBaseQuickPrompts(load());
    return { id, settings: sanitize({ ...base, quickPrompts: [], ...pick(agents.overrides(id), PER_AGENT) }) };
}

/**
 * The settings as the renderer reads them, for one agent: the selected one
 * unless another is named. The key itself never comes back across the bridge,
 * only whether there is one, which is the same rule the host store follows for
 * passwords.
 */
function get(agentId) {
    const { id, settings: current } = effective(agentId);
    const sandbox = agents.sandbox(id);
    return {
        ...current,
        agentId: id,
        // The agent's MCP servers ride along so a provider reads one object.
        mcpServers: agents.get(id)?.mcpServers || [],
        // The envelope, for the same reason. A containerised agent has the
        // runtime's own local tools forced off here, once, so every provider
        // and the tool gate read the same answer: on this machine, that agent
        // works through the app's local tools, which run in its container.
        sandbox,
        allowLocalTools: sandbox.execution === 'container' ? false : current.allowLocalTools,
        // Whether the agent now answering is running on a key left here by an
        // older version, which is what the usage chip in the composer needs to
        // know: a metered key and a plan are charged differently and it says
        // which. Whether, never which key.
        hasApiKey: Boolean(secrets[current.provider]),
        // Which runtimes hold a key, for the settings page to say so without
        // the key itself ever crossing the bridge.
        apiKeys: Object.fromEntries([...KEYED_PROVIDERS].map(name => [name, Boolean(secrets[name])])),
        // Whether the fleet's shared Claude Code sign-in is here. Whether, never which.
        claudeFleetToken: Boolean(secrets[CLAUDE_FLEET_TOKEN]),
        // What the app shipped with, so a settings page can offer the way back
        // without keeping a second copy of these lists that drifts from this
        // one. Read-only: `set` works from `load()`, not from here, so nothing
        // on this view can be written back into the config by echoing it.
        defaults: {
            autoApproveCommands: [...DEFAULTS.autoApproveCommands],
            blockedCommands: [...DEFAULTS.blockedCommands],
        },
    };
}

/**
 * Apply a patch: the machine's part to the base, the agent's part to the
 * agent named, or the one selected.
 */
/**
 * Store, or clear, the key for one of the keyed runtimes.
 *
 * Encrypted by the OS keychain before it touches the disk, like a host's
 * password in the vault. Where the OS offers no encryption the key is
 * refused rather than written in the clear; the message says why.
 */
function setApiKey(provider, value) {
    if (!STORED_KEYS.has(provider)) return { error: `${provider} does not take a key.` };
    load();
    const key = String(value ?? '').trim();
    if (!key) {
        delete secrets[provider];
        persist();
        return { stored: false };
    }
    if (!safeStorage.isEncryptionAvailable()) {
        return { error: 'This computer offers no way to encrypt the key, so it was not stored.' };
    }
    try {
        secrets[provider] = safeStorage.encryptString(key).toString('base64');
    } catch (error) {
        return { error: `The key could not be encrypted: ${error.message}` };
    }
    persist();
    return { stored: true };
}

function set(patch, agentId) {
    const oldBase = stripBaseQuickPrompts(load());
    const { id, settings: before } = effective(agentId);
    const source = patch && typeof patch === 'object' ? patch : {};
    const own = pick(source, PER_AGENT);
    // One runtime's account at a time is what the page sends, so it lands
    // over the others rather than replacing the map.
    if (own.accounts && typeof own.accounts === 'object') own.accounts = { ...(before.accounts || {}), ...own.accounts };
    // The same for the menu's accounts: one runtime's list at a time.
    if (own.menuAccounts && typeof own.menuAccounts === 'object') own.menuAccounts = { ...(before.menuAccounts || {}), ...own.menuAccounts };
    const shared = { ...source };
    for (const key of PER_AGENT) delete shared[key];
    // A key travels beside the settings, never inside them: it is taken out
    // here and stored on its own, so the config file never carries it.
    delete shared.apiKey;
    delete shared.apiKeyFor;

    config = sanitize({ ...load(), ...shared, quickPrompts: [] });
    persist();

    // Validated against the base it sits on, so an override can never name a
    // runtime that is switched off.
    const merged = sanitize({ ...config, quickPrompts: [], ...pick(agents.overrides(id), PER_AGENT), ...own });

    // A model name belongs to the agent that offers it. Claude Code's
    // `opus[1m]` means nothing to Codex, and handing it over would either be
    // refused or, worse, quietly run something else. Switching runtimes drops
    // back to "whatever it is already set to", which is the one answer that
    // is right for both.
    //
    // Unless the change names both at once, which is what the composer's menu
    // does now that it lists every switched-on runtime's models together: one
    // click there is a change of model and of the runtime that owns it, and
    // clearing the model it just asked for would undo half of the request.
    if (merged.provider !== before.provider && !('model' in own)) merged.model = '';

    agents.setOverrides(id, pick(merged, PER_AGENT));

    // The Acestes agent carries no project of its own, so a setting changed
    // there is meant for every agent: it is written to the shared base and
    // fanned out to agents that never deliberately diverged. An agent whose
    // value differs from both the old base and the old Acestes value chose
    // its own and keeps it. Sign-ins (accounts, menuAccounts) are identity
    // and always stay per-agent, as do the star and the quick prompts.
    drainPropagation();
    if (isGlobalSource(id)) {
        const globalPatch = {};
        for (const key of Object.keys(own)) {
            if (GLOBAL_EXCEPT.has(key)) continue;
            globalPatch[key] = merged[key];
        }
        if (Object.keys(globalPatch).length) {
            config = sanitize({ ...config, ...globalPatch });
            persist();
            for (const agent of agents.snapshot().agents || []) {
                if (agent.id === id) continue;
                const other = agents.overrides(agent.id);
                const beforeOther = sanitize({ ...oldBase, ...pick(other, PER_AGENT) });
                let touched = false;
                for (const key of Object.keys(globalPatch)) {
                    if (!(key in other)) continue; // inherits the (new) base already
                    const aligned = alignValue(other[key], oldBase[key], before[key], globalPatch[key]);
                    if (aligned.changed) {
                        other[key] = aligned.value;
                        touched = true;
                    }
                }
                if (touched) {
                    agents.setOverrides(agent.id, other);
                    propagation.push({
                        agentId: agent.id,
                        before: beforeOther,
                        after: sanitize({ ...config, ...pick(other, PER_AGENT) }),
                    });
                }
            }
        }
    }
    return get(id);
}

/**
 * The Acestes agent is the global source: the default agent with no project
 * of its own. Matched by prefix (Acestes, acestes-agent, ...) so the project
 * folder agent counts too; renaming away from the prefix ends the behaviour.
 */
function isGlobalSource(id) {
    const name = (agents.get(id)?.name || '').trim().toLowerCase();
    return name === 'acestes' || name.startsWith('acestes-') || name.startsWith('acestes ');
}

/**
 * Identity never propagates: a sign-in belongs to the agent that chose it.
 * Nor does the star: it is what this agent's chats start on, by choice.
 * Nor do the quick prompts: they are the questions asked of this agent's
 * work, and on every other agent they would be someone else's.
 */
const GLOBAL_EXCEPT = new Set(['accounts', 'menuAccounts', 'starred', 'quickPrompts']);

/** Order-insensitive equality for JSON-safe setting values. */
function stable(value) {
    if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
    if (value && typeof value === 'object') {
        return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value) ?? 'undefined';
}
const stableEqual = (a, b) => stable(a) === stable(b);

/** Plain `{}` maps only: arrays are replaced wholesale, never merged. */
const isPlainMap = (value) => Boolean(value)
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;

/**
 * Merge one changed value over another agent's, key by key for maps (so one
 * untouched bundle follows while a deliberately switched-off bundle stays).
 * Missing keys inherit the new base and need no write. Returns whether the
 * agent's value changed.
 */
function alignValue(current, baseValue, acestesValue, nextValue) {
    if (isPlainMap(nextValue)) {
        const cur = isPlainMap(current) ? current : {};
        const out = { ...cur };
        let changed = false;
        for (const sub of Object.keys(nextValue)) {
            if (sub in cur) {
                const diverged = !stableEqual(cur[sub], baseValue?.[sub])
                    && !stableEqual(cur[sub], acestesValue?.[sub]);
                if (diverged) continue;
                if (!stableEqual(cur[sub], nextValue[sub])) {
                    out[sub] = nextValue[sub];
                    changed = true;
                }
            }
        }
        return { value: out, changed };
    }
    if (current === undefined) return { value: current, changed: false };
    const diverged = !stableEqual(current, baseValue) && !stableEqual(current, acestesValue);
    if (diverged) return { value: current, changed: false };
    if (stableEqual(current, nextValue)) return { value: current, changed: false };
    return { value: nextValue, changed: true };
}

/**
 * Other agents touched by the last global propagation, with their settings
 * before and after, for live conversations to restart on. Drained by the
 * caller (ipc), so one change restarts each affected agent once.
 */
let propagation = [];
function drainPropagation() { propagation = []; }
function takePropagation() {
    const taken = propagation;
    propagation = [];
    return taken;
}

/**
 * The decrypted key, for the provider only. Never leaves the main process.
 *
 * Read, never written. Nothing in the app stores a key any more: the assistant
 * runs the agents that are already installed and already signed in on this
 * machine, and an agent that is not there is refused when it is switched on
 * rather than accepted against a credential typed into a box. What is left here
 * is what an older version wrote, which is still handed to the agent it belongs
 * to so that nobody's working setup stops working on an update.
 */
function readApiKey(provider = effective().settings.provider) {
    const secret = secrets[provider];
    if (!secret) return '';
    try {
        return safeStorage.decryptString(Buffer.from(secret, 'base64'));
    } catch (error) {
        console.error('Could not read the stored assistant key:', error.message);
        return '';
    }
}

/**
 * The assistant setup as a backup carries it: the shared base plus every
 * provider key in the clear inside the payload (which is itself encrypted).
 *
 * Per-agent patches are not here; they ride with the agents section, on the
 * records they belong to.
 */
function exportAll() {
    load();
    const keys = {};
    for (const provider of STORED_KEYS) {
        const value = readApiKey(provider);
        if (value) keys[provider] = value;
    }
    return { config: JSON.parse(JSON.stringify(config)), keys };
}

/**
 * Bring assistant setup from a backup. The base config is one record: a
 * default restore keeps the local one, an overwrite replaces it. Keys merge
 * by provider; an overwrite also clears local keys the backup does not have,
 * so the machine matches the file.
 */
function importAll(payload, { overwrite = false } = {}) {
    load();
    const result = { added: 0, replaced: 0, skipped: 0 };
    if (!payload || typeof payload !== 'object') return result;

    if (payload.config && typeof payload.config === 'object') {
        if (overwrite) {
            config = sanitize({ ...payload.config, quickPrompts: [] });
            result.replaced++;
        } else {
            result.skipped++;
        }
    }

    // A payload with no keys says nothing about them: fleet sync sends the
    // config on its own, and an overwrite there must not clear the keys that
    // arrived as records of their own (the fleet's Claude sign-in among them).
    const carriesKeys = Boolean(payload.keys && typeof payload.keys === 'object');
    const incoming = carriesKeys ? payload.keys : {};
    for (const [provider, value] of Object.entries(incoming)) {
        if (!STORED_KEYS.has(provider) || !value) continue;
        const had = Boolean(secrets[provider]);
        const stored = setApiKey(provider, String(value));
        if (!stored?.stored) {
            result.skipped++;
            continue;
        }
        if (had) result.replaced++;
        else result.added++;
    }

    if (overwrite && carriesKeys) {
        for (const provider of STORED_KEYS) {
            if (secrets[provider] && !(provider in incoming)) {
                setApiKey(provider, '');
                result.replaced++;
            }
        }
    }

    persist();
    return result;
}

/**
 * The fleet's shared Claude Code token, decrypted, or '' when there is none.
 *
 * Builds before 1.5.6 could store it with the next word of `setup-token`'s
 * output glued on ("…Store"), which Anthropic refuses. That word is taken off
 * here, so a token already shared works on every computer without signing in
 * again; a real token ending in those five letters is a one-in-a-billion chance.
 */
const readClaudeFleetToken = () => readApiKey(CLAUDE_FLEET_TOKEN).replace(/^(sk-ant-oat\d{2}-[A-Za-z0-9_-]{20,})Store$/, '$1');

/** Store the fleet's shared Claude Code token, or clear it with ''. Syncs like a key. */
const setClaudeFleetToken = value => setApiKey(CLAUDE_FLEET_TOKEN, value);

module.exports = {
    get,
    readClaudeFleetToken,
    setClaudeFleetToken,
    CLAUDE_FLEET_TOKEN,
    set,
    takePropagation,
    setApiKey,
    readApiKey,
    exportAll,
    importAll,
    DEFAULTS,
    APPROVALS,
    COMMAND_MODES,
    DONE_SOUNDS,
    EFFORTS,
    PROVIDERS,
    KEYED_PROVIDERS,
    DEFAULT_LOCAL_URL,
    DEFAULT_API_URL,
    _test: { sanitize, readSecrets, cleanUrl },
};
