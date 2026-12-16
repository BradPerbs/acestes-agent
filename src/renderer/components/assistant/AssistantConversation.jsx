import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowTurnBackwardIcon,
    Cancel01Icon,
    ArrowUp01Icon,
    StopCircleIcon,
    ImageAdd01Icon,
    Attachment01Icon,
    ArrowUpRight01Icon,
    Delete02Icon,
    Edit02Icon,
} from 'hugeicons-react';
import Tooltip from '../ui/Tooltip';
import AgentMark from './AgentMark';
import GroupAvatar from './GroupAvatar';
import Markdown from '../../lib/markdown';
import useAssistant from '../../hooks/useAssistant';
import useEnter from '../../hooks/useEnter';
import useTypewriter from '../../hooks/useTypewriter';
import useMentionables from '../../hooks/useMentionables';
import useSkills, { matchSkills } from '../../hooks/useSkills';
import MentionPicker, { MentionIcon, matchMentions } from './MentionPicker';
import SlashPicker from './SlashPicker';
import ApprovalRequest from './ApprovalRequest';
import QuestionRequest from './QuestionRequest';
import WorkingIndicator from './WorkingIndicator';
import Transcript, { AssistantBubble, Notice } from './Transcript';
import ConversationRail from './ConversationRail';
import { Thought } from './ToolGroup';
import ModelMenu from './ModelMenu';
import ChatStats from './ChatStats';
import ModelUsage from './ModelUsage';
import ContextRing from './ContextRing';
import ApprovalMenu, { effectiveApprovalMode } from './ApprovalMenu';
import DictationButton from './DictationButton';
import CipherField from '../home/CipherField';
import { useT } from '../../i18n';
import { groupApprovals } from '../../lib/approvals';
import { waitingOnUser } from '../../lib/transcript-reducer';
import { IMAGE_TYPES, imageFiles, readImage } from '../../lib/images';
import { isAttachableFile, readTextFile } from '../../lib/files';
import { describe, toWire } from '../../lib/assistant-scope';
import { agentColor } from '../../lib/agent-colors';
import { buildWelcomeSubtitle } from '../../lib/welcome-context';
import { extractTurns, stripPreview } from '../../lib/conversation-rail';
import { TRANSCRIPT_HOLD } from '../../lib/transcript-find';
import {
    syncDrainGate,
    canDrain,
    beginDrain,
    finishDrainSend,
    isDraining,
} from '../../lib/message-queue';

/** Cached per-agent memory + recent chats so switching agents paints context immediately. */
const welcomeCache = new Map();

function useWelcomeSubtitle(agentId, agentLook, enabled, t) {
    const [ctx, setCtx] = useState(() => (agentId ? welcomeCache.get(agentId) || null : null));

    useEffect(() => {
        if (!enabled || !agentId) return undefined;
        let cancelled = false;
        const cached = welcomeCache.get(agentId);
        setCtx(cached || null);

        const load = async () => {
            try {
                const [notes, conversations] = await Promise.all([
                    window.api?.memory?.list?.(agentId).catch(() => []) || [],
                    window.api?.ai?.list?.({ agentId }).catch(() => []) || [],
                ]);
                if (cancelled) return;
                const next = {
                    notes: Array.isArray(notes) ? notes : [],
                    conversations: Array.isArray(conversations) ? conversations : [],
                };
                welcomeCache.set(agentId, next);
                setCtx(next);
            } catch {
                // Keep whatever we have.
            }
        };

        load();
        const offMemory = window.api?.memory?.onChange?.((change) => {
            if (!change?.agentId || change.agentId === agentId) load();
        });
        return () => {
            cancelled = true;
            offMemory?.();
        };
    }, [agentId, enabled]);

    return useMemo(() => {
        if (!ctx) return buildWelcomeSubtitle(t, { agent: agentLook });
        return buildWelcomeSubtitle(t, {
            agent: agentLook,
            notes: ctx.notes,
            conversations: ctx.conversations,
        });
    }, [ctx, agentLook, t]);
}

/** `/btw <question>`, Claude Code's side question. */
const BTW_PATTERN = /^\/btw(?:\s+([\s\S]*))?$/i;
/** The picker row for it, kept clear of any skill's id. */
const BTW_ID = '__builtin-btw';

/** The runtimes whose context size is picked on the composer's ring: the OpenAI-compatible API and local servers. */
const WINDOW_PICKERS = new Set(['openai', 'local']);

/** The rule inside a card, which is lighter than the one between two cards. */
export const HAIRLINE = 'border-black/[0.06] dark:border-white/[0.06]';

/** Tabs that have sent the first message Home handed them. See `launch`. */
const launchedTabs = new Set();

/** The mode's name, for the tag on Home's card. Matches ApprovalMenu. */
const MODE_LABELS = {
    always: 'assistant.approvalAlways',
    writes: 'assistant.approvalWrites',
    never: 'assistant.approvalNever',
    full: 'assistant.approvalFull',
    'read-only': 'assistant.approvalReadOnlyRun',
};

/** Which greeting the hour calls for. */
function greetingKey(hour = new Date().getHours()) {
    if (hour >= 5 && hour < 12) return 'home.greeting.morning';
    if (hour >= 12 && hour < 18) return 'home.greeting.afternoon';
    return 'home.greeting.evening';
}

/**
 * A button at pane-header size: the rail's button when the panel is shut.
 *
 * Written out rather than reached for from `ui/Button`, because the pane
 * headers in this app use 32px buttons with a 12px radius and `IconButton`'s
 * small size is 8px.
 */
export function HeaderButton({ title, hint, icon, onClick, placement = 'bottom', buttonProps }) {
    return (
        <Tooltip label={title} hint={hint} placement={placement}>
            <button
                type="button"
                aria-label={title}
                onClick={onClick}
                {...buttonProps}
                className="w-8 h-8 shrink-0 flex items-center justify-center rounded-xl transition-colors
                    outline-none text-gray-500 dark:text-gray-400
                    hover:bg-gray-100 hover:text-gray-900
                    dark:hover:bg-surface-control dark:hover:text-white
                    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
            >
                {icon}
            </button>
        </Tooltip>
    );
}


/**
 * What this conversation is costing on metered API billing.
 *
 * Subscription plans show their own window meters in ModelUsage on the
 * composer's top bar, and their reported `total_cost_usd` is only the API
 * equivalent, not a bill. A dollar figure appears only where we can name the
 * API key paying it: a key this app was given, or a key the runtime says it
 * is using.
 */
function Usage({ account, costUsd, hasStoredKey }) {
    const t = useT();

    if (account?.subscriptionType) return null;

    const metered = hasStoredKey
        || Boolean(account?.apiKeySource && account.apiKeySource !== 'none');

    if (!metered || !costUsd) return null;

    return (
        <Tooltip label={t('assistant.costHint')} placement="top">
            <span className="px-1 text-[10px] tabular-nums text-gray-400 dark:text-gray-600">
                ${costUsd.toFixed(3)}
            </span>
        </Tooltip>
    );
}

/**
 * The turn in progress.
 *
 * A component of its own because the reveal sets state on every frame, and
 * that repaint should cost this block rather than the whole transcript sitting
 * above it. It also means the panel's own render is still driven by arriving
 * text and not by the animation.
 *
 * The scroller cannot see the reveal either: the text it is following only
 * changes when a chunk lands, while the block underneath it goes on growing
 * for a few frames afterwards. So each step says so, and the panel keeps the
 * bottom in view on its own terms.
 */
function StepEnter({ children }) {
    const ref = useEnter('messageStep');
    return <div ref={ref}>{children}</div>;
}

function StreamingText({ text, onReveal, active = true, speaker = null }) {
    const shown = useTypewriter(text, active);
    const bubbleRef = useEnter('messageAgent');

    useLayoutEffect(() => {
        onReveal();
    }, [shown, onReveal]);

    return (
        <AssistantBubble innerRef={bubbleRef} speaker={speaker}>
            <Markdown text={shown} />
        </AssistantBubble>
    );
}

/**
 * What the runtime has running in the background, as Claude Code shows it
 * under its prompt: "1 background shell running". A shell left running, a
 * subagent sent off, a monitor watching something. Opens to list them, by
 * what the agent called each one.
 */
function BackgroundTasks({ tasks }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    if (!tasks.length) return null;
    const count = kind => tasks.filter(task => task.kind === kind).length;
    const parts = [
        ['shell', count('shell')],
        ['agent', count('agent')],
        ['monitor', count('monitor')],
        ['task', count('task')],
    ].filter(([, n]) => n > 0).map(([kind, n]) => t(`assistant.background.${kind}`, { count: n }));
    return (
        <div className="px-3 pb-2">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(value => !value)}
                className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-medium
                    bg-gray-100 dark:bg-white/[0.06]
                    text-gray-600 dark:text-gray-300
                    hover:bg-gray-200/70 dark:hover:bg-white/10"
            >
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t('assistant.background.running', { what: parts.join(', ') })}
            </button>
            {open && (
                <ul className="mt-1.5 space-y-0.5 pl-1" aria-label={t('assistant.background.title')}>
                    {tasks.map(task => (
                        <li key={task.id} className="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400">
                            <span className="shrink-0 font-medium text-gray-500 dark:text-gray-500">
                                {t(`assistant.background.kind.${task.kind}`)}
                            </span>
                            <span className="min-w-0 truncate">{task.description || task.id}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/**
 * `/btw` side questions and their answers, above the composer like Claude
 * Code shows them: read, then put away. None of it is in the transcript or
 * the model's history; it lives in the panel until dismissed.
 */
function SideAnswers({ entries, onDismiss }) {
    const t = useT();
    if (!entries.length) return null;
    return (
        <div className="px-3 pb-2 space-y-1.5" role="list" aria-label={t('assistant.btwTitle')}>
            {entries.map(entry => (
                <div
                    key={entry.id}
                    role="listitem"
                    className="relative rounded-xl pl-3 pr-8 py-2 max-h-64 overflow-y-auto
                        border border-amber-200/70 dark:border-amber-300/15
                        bg-amber-50/70 dark:bg-amber-300/[0.05]"
                >
                    <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300/80">
                        /btw <span className="font-normal text-gray-600 dark:text-gray-400">{entry.question}</span>
                    </div>
                    <div className="mt-1 text-[13px] text-gray-800 dark:text-gray-200">
                        {entry.pending && (
                            <span className="text-gray-500 dark:text-gray-400 animate-pulse">{t('assistant.btwThinking')}</span>
                        )}
                        {entry.error && (
                            <span className="text-red-600 dark:text-red-400">{entry.error}</span>
                        )}
                        {entry.answer && <Markdown text={entry.answer} />}
                    </div>
                    <button
                        type="button"
                        aria-label={t('assistant.btwDismiss')}
                        onClick={() => onDismiss(entry.id)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 flex items-center justify-center rounded-full
                            text-gray-500 dark:text-gray-400
                            hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white"
                    >
                        <Cancel01Icon size={13} strokeWidth={2} />
                    </button>
                </div>
            ))}
        </div>
    );
}

/**
 * Messages waiting for the running turn to end, in send order.
 *
 * Held in the panel rather than sent to main: a queued message is not in
 * the transcript yet, it goes there when it is actually sent. `Steer`
 * stops the running turn and sends that row next instead of in order.
 */
function MessageQueue({ queue, onSteer, onEdit, onRemove }) {
    const t = useT();
    if (!queue.length) return null;
    return (
        <div className="px-3 pb-2 space-y-1.5" role="list" aria-label={t('assistant.queue')}>
            {queue.map(entry => (
                <div
                    key={entry.id}
                    role="listitem"
                    className="flex items-center gap-1.5 rounded-xl pl-2.5 pr-1.5 py-1.5
                        bg-gray-100 dark:bg-white/[0.06]"
                >
                    <span aria-hidden="true" className="shrink-0 grid grid-cols-2 gap-[2px] opacity-40">
                        {[0, 1, 2, 3, 4, 5].map(dot => (
                            <span key={dot} className="w-[3px] h-[3px] rounded-full bg-current text-gray-500" />
                        ))}
                    </span>
                    <span className="min-w-0 flex-1 flex items-center gap-1.5 truncate text-[12px] text-gray-700 dark:text-gray-300">
                        {entry.replyTo?.text && (
                            <ArrowTurnBackwardIcon size={12} strokeWidth={2} className="shrink-0 text-violet-500 dark:text-violet-400" />
                        )}
                        <span className="truncate">
                            {entry.text || t('assistant.queuedAttachments', { count: entry.images.length + (entry.files || []).length + entry.mentions.length })}
                        </span>
                    </span>
                    <button
                        type="button"
                        aria-label={t('assistant.queuedRemove')}
                        onClick={() => onRemove(entry.id)}
                        className="w-6 h-6 shrink-0 flex items-center justify-center rounded-full
                            text-gray-500 dark:text-gray-400
                            hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white"
                    >
                        <Delete02Icon size={13} strokeWidth={2} />
                    </button>
                    <button
                        type="button"
                        aria-label={t('assistant.queuedEdit')}
                        onClick={() => onEdit(entry.id)}
                        className="w-6 h-6 shrink-0 flex items-center justify-center rounded-full
                            text-gray-500 dark:text-gray-400
                            hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white"
                    >
                        <Edit02Icon size={13} strokeWidth={2} />
                    </button>
                    <button
                        type="button"
                        onClick={() => onSteer(entry.id)}
                        className="shrink-0 h-6 px-2.5 rounded-full text-[11px] font-medium
                            text-gray-600 dark:text-gray-300
                            hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white"
                    >
                        {t('assistant.steer')}
                    </button>
                </div>
            ))}
        </div>
    );
}

/**
 * How long streamed text can sit still, in ms, before the working line comes
 * back under it. The model often writes a sentence and then spends a long
 * while composing the call that follows, a big edit most of all, and in that
 * gap the draft is on screen, not growing, and nothing says the turn is alive.
 */
const QUIET_AFTER = 1200;

/** Whether `text` is there and has not changed for `QUIET_AFTER`. */
function useQuiet(text) {
    const [quiet, setQuiet] = useState(false);
    useEffect(() => {
        setQuiet(false);
        if (!text) return undefined;
        const timer = setTimeout(() => setQuiet(true), QUIET_AFTER);
        return () => clearTimeout(timer);
    }, [text]);
    return quiet;
}

/**
 * The conversation itself: everything inside the card.
 *
 * Split from the column around it because the column is what animates, and it
 * has to stay in the layout while shut. This is mounted only while the panel is
 * open or on its way out, so closing it still drops the transcript, the draft
 * and the subscription behind it exactly as unmounting always did.
 */
/** Minimal messenger-style typing bubble shown in Bots mode while the agent works. */
function BotTypingIndicator({ speaker = null }) {
    const t = useT();
    return (
        <div role="status" data-find-skip="" aria-label={t('assistant.working')}>
            <AssistantBubble speaker={speaker}>
                <span className="inline-flex items-center gap-1 h-4 px-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-neutral-400 animate-pulse" />
                    <span
                        className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-neutral-400 animate-pulse"
                        style={{ animationDelay: '180ms' }}
                    />
                    <span
                        className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-neutral-400 animate-pulse"
                        style={{ animationDelay: '360ms' }}
                    />
                </span>
            </AssistantBubble>
        </div>
    );
}

export default function AssistantConversation({
    /** The tab this is drawn in, for what it reports back about itself. */
    tabId,
    /** The conversation the tab was left holding, if any. */
    conversationId,
    /** Whether this tab is the one in front. The others stay mounted. */
    active = true,
    /** Whether this pane is visible on screen (active tab or split pane). */
    visible = active,
    /** Whether Ctrl+F find bar is currently open on this conversation. */
    findOpen = false,
    /** Bots mode: show only conversation messages without tool steps or thoughts. */
    botMode = false,
    /**
     * Which servers this tab is about: the session in front, every host, or
     * an explicit set. Owned by the tab, since the strip draws the control
     * that changes it; see `lib/assistant-scope` for the shape.
     */
    scope,
    sessions,
    hosts = [],
    activeSessionId,
    /** Whose conversation this is: it starts under that agent, whose inventory it can tag. */
    agentId = '',
    agentLook = null,
    /** Group chat record (`{ id, name, memberAgentIds }`) when viewing a group thread. */
    group = null,
    /** All agents, so group mentions and speaker badges can resolve member looks/names. */
    agents = [],
    onConversationChange,
    onStatus,
    onOpenSettings,
    /** Bring a conversation to the front by id, in a tab of its own: a branch. */
    onOpenConversation,
    /**
     * Drawn as Home: the greeting, the composer and the starters, centred,
     * with no transcript. Nothing is sent from here: the message and the
     * conversation it starts go to `onLaunch`, which opens a tab for them.
     */
    home = false,
    onLaunch,
    /** On Home: drawn at the right of the card's top edge (octopus mode's controls). */
    homeAside = null,
    /** On Home: the box's placeholder in place of the usual one, when set. */
    homePlaceholder = '',
    /**
     * On Home: `{ text, images, files }` the box starts with, carried over
     * from the composer this one replaced. Read once, at mount.
     */
    initialDraft = null,
    /** On Home: kept up to date with the same shape, for the next composer. */
    draftRef = null,
    /**
     * A first message typed on Home, `{ conversationId, text, images, files,
     * mentions }`: sent once, as soon as this tab has adopted the conversation.
     */
    launch = null,
}) {
    const t = useT();
    const [settings, setSettings] = useState(null);
    /**
     * The settings of the agent this tab belongs to, which is not always the
     * one selected. Read for its accounts: the model menu offers the ones
     * ticked for this agent, the only ones its conversations can run on.
     */
    const [agentSettings, setAgentSettings] = useState(null);
    /**
     * The model lists, keyed by the agent each came from.
     *
     * Kept with the agent it came from rather than on its own, so that a list
     * arriving for an agent that has since been switched off cannot be shown as
     * though it belonged to another. Reading a catalog means starting a
     * runtime, so those answers can arrive seconds late, in any order, and with
     * several agents switched on there are several of them in flight at once.
     *
     * An agent that is absent has not been asked. One with `null` was asked and
     * publishes nothing, which is a different answer and reads differently in
     * the menu.
     */
    const [catalogs, setCatalogs] = useState({});

    /** Whether a read is in flight, so the menu can say so rather than look empty. */
    const [readingModels, setReadingModels] = useState(false);
    const [text, setText] = useState(() => initialDraft?.text || '');

    /**
     * Pictures waiting in the composer, `{ id, name, mediaType, data, dataUrl }`.
     * Pasted, dropped or picked, and shown as thumbnails until they are sent.
     */
    const [images, setImages] = useState(() => initialDraft?.images || []);
    /** Which agents can be sent one, from main. The button shows only for those. */
    const [imageProviders, setImageProviders] = useState([]);
    /** Whose runtime each agent answers on, from main: the gate is per tab. */
    const [agentProviders, setAgentProviders] = useState({});
    /** Why the last file did not make it in, shown under the thumbnails. */
    const [imageNotice, setImageNotice] = useState('');
    /**
     * Plain files waiting in the composer, `{ id, name, mediaType, text }`.
     * Unlike pictures these travel as words, so every agent takes them.
     */
    const [files, setFiles] = useState(() => initialDraft?.files || []);
    /** Why the last file did not make it in, shown under the file chips. */
    const [fileNotice, setFileNotice] = useState('');
    /** A file drag hovering the composer, which then draws as a drop zone. */
    const [dragging, setDragging] = useState(false);
    // What the microphone has to say for itself: nothing heard, no access.
    const [voiceNotice, setVoiceNotice] = useState('');

    /**
     * What this message points at, tagged with `@` or invoked with `/`:
     * hosts, snippets, notes, proxies, keys, MCP servers, skills, and files
     * in the agent's granted folders. Held as `{ kind, id, name }` and sent
     * as the first two, so the main process reads the record as it stands
     * rather than from a copy the panel took when it was tagged.
     */
    const [mentions, setMentions] = useState([]);
    /** Quoted message the next send is replying to: `{ id, role, text }`, or null. */
    const [replyTo, setReplyTo] = useState(null);
    /**
     * The hosts in this conversation's agent's inventory, and the ones that
     * belong to no agent. Filtered here, by the conversation's own agent,
     * rather than trusted from the caller: a chat with another agent than the
     * one selected must see that agent's hosts, not the selected one's.
     */
    const ownHosts = useMemo(
        () => hosts.filter(host => !agentId || host.agentId === agentId),
        [hosts, agentId],
    );
    const agentById = useMemo(() => new Map((agents || []).map(a => [a.id, a])), [agents]);
    const groupMembers = useMemo(
        () => (group?.memberAgentIds || []).map(id => agentById.get(id)).filter(Boolean),
        [group?.memberAgentIds, agentById],
    );
    const isGroup = Boolean(group?.id);
    const mentionables = useMentionables({ agentId, hosts: ownHosts, groupMembers });

    /** `{ query, start }` while the picker is open, and the row highlighted. */
    const [mention, setMention] = useState(null);
    const [activeRow, setActiveRow] = useState(0);

    /**
     * The `/` picker: slash skills, open only while the message itself starts
     * with `/` and the caret is still on the first line. `{ query }` is the
     * command token being typed; anything after its first space is arguments
     * and stays in the field when a skill is picked.
     */
    const { skills } = useSkills();
    const [slash, setSlash] = useState(null);
    const [slashRow, setSlashRow] = useState(0);
    const skillMatches = useMemo(
        () => (slash ? matchSkills(skills, slash.query) : []),
        [slash, skills],
    );

    /**
     * Follow-ups typed while a turn is running, per conversation: each is
     * `{ id, text, images, files, mentions }` with images already in wire form
     * (`{ name, mediaType, data }`), files as `{ name, mediaType, text }`
     * and mentions as `{ kind, id, name }`.
     * Shown above the composer, sent in order once the turn ends.
     */
    const [queues, setQueues] = useState({});
    /** A steered row (`{ cid, entry }`): jumps the queue the moment the turn stops. */
    const steerRef = useRef(null);
    /** Drain gate holding the queue until the sent turn actually enters busy. */
    const drainRef = useRef(null);
    const drainTokenRef = useRef(0);
    const [drainTick, setDrainTick] = useState(0);

    const matches = useMemo(
        () => (mention ? matchMentions(mentionables, mention.query) : []),
        [mention, mentionables],
    );

    const dropMention = useCallback((kind, id) => {
        setMentions(current => current.filter(entry => !(entry.kind === kind && entry.id === id)));
    }, []);

    const scrollRef = useRef(null);
    const inputRef = useRef(null);

    /**
     * What was said, added to the message rather than over it: dictation is
     * often the second half of something typed. Live, the words so far arrive
     * again and again, each time replacing the last, after the message as it
     * stood when the talking began; the box is read-only meanwhile, so the
     * two cannot cross. At the end the box grows to fit and takes the focus,
     * so it can be read over and sent with Enter. Nothing said, or thrown
     * away, leaves the message as it was.
     */
    const textNow = useRef(text);
    textNow.current = text;
    const spokenAfter = useRef(null);
    const [dictating, setDictating] = useState(false);
    const addDictation = useCallback((spoken, { final = true } = {}) => {
        setVoiceNotice('');
        if (spokenAfter.current === null) spokenAfter.current = textNow.current;
        const before = spokenAfter.current;
        const words = String(spoken || '').trim();
        setText(before.trim() && words ? `${before.replace(/\s+$/, '')} ${words}` : (words || before));
        setDictating(!final);
        if (final) spokenAfter.current = null;
        requestAnimationFrame(() => {
            const field = inputRef.current;
            if (!field) return;
            field.style.height = 'auto';
            field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
            field.scrollTop = field.scrollHeight;
            if (!final) return;
            field.focus();
            field.setSelectionRange(field.value.length, field.value.length);
        });
    }, []);
    const fileRef = useRef(null);
    const docRef = useRef(null);
    const cardRef = useRef(null);
    // Drags enter and leave every child on the way in, so the overlay follows
    // a depth rather than a single event: the last leave ends the hover.
    const dragDepth = useRef(0);
    const stickToBottom = useRef(true);

    // `follow` is resolved against the pane in front here, so what goes over
    // IPC is always a concrete answer. A pinned set stays put while the user
    // moves around the app, which is the whole point of pinning it.
    const target = useMemo(() => toWire(scope, activeSessionId), [scope, activeSessionId]);

    // Which sign-ins the menu offers, and which one a conversation that has
    // not picked runs on, are this tab's agent's, not the selected agent's.
    // Picking an account only the selected agent had ticked used to pin a
    // conversation that main then ran on its own agent's account regardless.
    // The default runtime, model, effort and mode too: an unpinned
    // conversation runs on its own agent's, which is what the chips show.
    // The quick prompts too (see below).
    const ownSettings = agentSettings && (!agentId || agentSettings.agentId === agentId) ? agentSettings : null;
    const accountSettings = useMemo(() => {
        if (!settings) return settings;
        return ownSettings
            ? {
                ...settings,
                provider: ownSettings.provider,
                model: ownSettings.model,
                effort: ownSettings.effort,
                approval: ownSettings.approval,
                accounts: ownSettings.accounts,
                menuAccounts: ownSettings.menuAccounts,
            }
            : settings;
    }, [settings, ownSettings]);

    // What a new conversation starts on: this agent's starred model, effort
    // and mode, else the last ones picked or sent with in any tab of any
    // agent (see main's start-model.js). Main works out `pick` for this
    // tab's agent and puts a conversation it makes on it; here it is what an
    // empty tab shows, and `starred` is this agent's star in the menu.
    const modelAgent = agentId || settings?.agentId || '';
    const [startModel, setStartModel] = useState(null);
    useEffect(() => {
        if (!window.api.ai.startModel) return undefined;
        let live = true;
        const read = () => window.api.ai.startModel(modelAgent)
            .then((answer) => { if (live) setStartModel(answer || null); })
            .catch(() => {});
        read();
        const stopModel = window.api.ai.onStartModel?.(read);
        // Switching a runtime off on the settings page can rule a pick out.
        const stopSettings = window.api.ai.onSettings(read);
        return () => {
            live = false;
            stopModel?.();
            stopSettings?.();
        };
    }, [modelAgent]);
    const startPin = startModel?.pick || null;

    const assistant = useAssistant({
        ...target,
        agentId,
        groupId: group?.id || '',
        visible,
        conversationId,
        onConversationChange,
        startPin,
    });

    /**
     * What the tab strip says about this tab: what it is about, and whether it
     * is working. The runtime's name for the chat once it has one, as in the
     * history list; until then the first thing the user said, and a message
     * that was only a picture or a spec is named by that.
     */
    const first = assistant.items.find(item => item.kind === 'user');
    const title = String(
        assistant.title
        || first?.text
        || first?.mentions?.[0]?.name
        || (first?.images?.length ? t('assistant.image') : '')
        || (first?.files?.length ? first.files[0].name : ''),
    ).replace(/\s+/g, ' ').trim().slice(0, 60);

    // And whether it is stopped on the user: a question or an approval still
    // standing. The strip marks that apart from working, since a turn held on
    // a question is busy too and would otherwise look like one at work.
    const waiting = useMemo(() => waitingOnUser(assistant.items), [assistant.items]);

    useEffect(() => {
        onStatus?.(tabId, { title, busy: assistant.busy, waiting });
    }, [onStatus, tabId, title, assistant.busy, waiting]);

    // The model, the effort and the approval mode are all shown in the
    // composer, so the panel holds the settings rather than one field of them.
    // The settings page is still where they are explained.
    useEffect(() => {
        let live = true;
        window.api.ai.status(agentId)
            .then((status) => {
                if (!live) return;
                setSettings(status?.settings || null);
                setAgentSettings(status?.agentSettings || null);
                setCatalogs(status?.catalogs || {});
                setImageProviders(status?.imageProviders || []);
                setAgentProviders(status?.agentProviders || {});
            })
            .catch(() => {});
        return () => { live = false; };
    }, [agentId]);

    /**
     * Which agents are switched on, as one array that keeps its identity.
     *
     * Rebuilt from a string rather than read straight off the settings,
     * because main sends a fresh object every time anything at all changes and
     * a new array each render would put the read below into a loop.
     */
    const activeKey = settings ? (settings.providers || [settings.provider]).join(' ') : '';
    const providers = useMemo(() => (activeKey ? activeKey.split(' ') : []), [activeKey]);

    // Asked for rather than waited for: reading one means bringing that agent's
    // runtime up, and a chip that fills itself in only after the first message
    // is a chip nobody can use to choose the first message. Every switched-on
    // agent is asked, since the menu offers all of them together; main holds
    // each answer, so this costs one start per agent per run of the app.
    const readModels = useCallback((wanted, { refresh = false } = {}) => {
        const asking = (wanted || []).filter(Boolean);
        if (asking.length === 0) return;

        setReadingModels(true);
        Promise.all(asking.map(provider => window.api.ai.models({ provider, refresh })
            .then(rows => [provider, rows || null])
            .catch(() => [provider, null])))
            .then((answers) => {
                setCatalogs(held => ({ ...held, ...Object.fromEntries(answers) }));
            })
            .finally(() => setReadingModels(false));
    }, []);

    useEffect(() => {
        readModels(providers);
    }, [providers, readModels]);

    // A retry aimed at the agents that came back with nothing, so opening
    // the menu heals a cold-start miss on its own instead of respawning
    // every runtime that already answered. Main answers a recent miss at
    // once rather than starting its runtime again, which keeps this cheap.
    // Called with no list, from the menu's refresh button, it asks every
    // switched-on agent again.
    const refreshModels = useCallback((only) => {
        const missing = Array.isArray(only) && only.length > 0 ? only : providers;
        readModels(missing, { refresh: true });
    }, [providers, readModels]);

    // Main announces a catalog whenever one is read or the agent changes. It
    // carries the agent it belongs to, so it is filed under that agent rather
    // than replacing what is held, and nothing here has to reason about what
    // arrived when.
    useEffect(() => window.api.ai.onModels(({ provider, models }) => {
        if (!provider) return;
        setCatalogs(held => ({ ...held, [provider]: models || null }));
    }), []);

    // Quick prompts are written on the settings page, which is open beside this
    // panel rather than instead of it, so the panel is told when they change.
    // The provider map rides separately from the settings object, so it is
    // re-read with it: switching an agent's runtime on the settings page
    // moves its tabs' attach gate at once rather than on the next reload.
    useEffect(() => {
        let live = true;
        const stop = window.api.ai.onSettings((next) => {
            setSettings(next);
            // Re-read for this tab's agent too: ticking an account for the menu
            // or editing quick prompts may have been a change to it.
            window.api.ai.status(agentId)
                .then((status) => {
                    if (!live) return;
                    setAgentSettings(status?.agentSettings || null);
                    setImageProviders(status?.imageProviders || []);
                    setAgentProviders(status?.agentProviders || {});
                })
                .catch(() => {});
        });
        return () => {
            live = false;
            stop?.();
        };
    }, [agentId]);

    // The model belongs to the conversation. A new one starts on the model
    // the chip was last left on, or the agent's default before it ever was;
    // from then on it is pinned to what was picked, and coming back to it
    // finds that model still there. A task or a job that starts one on a
    // named model pins it the same way. The chip shows what is answering
    // here, and never moves the agent's settings.
    const pinned = assistant.pinned;
    const shownSettings = useMemo(
        () => (accountSettings && pinned ? { ...accountSettings, ...pinned } : accountSettings),
        [accountSettings, pinned],
    );
    const pinModel = assistant.pinModel;
    // A pick is also what the next conversation, in any tab, starts on.
    const changeModel = useCallback((patch) => {
        const next = { ...shownSettings, ...patch };
        window.api.ai.rememberModel?.({
            provider: next.provider,
            model: next.model,
            effort: next.effort,
            account: next.account || '',
        });
        return pinModel(patch);
    }, [shownSettings, pinModel]);
    // The context size picked on the ring: this conversation's, not
    // remembered for the next, since it is a property of the model in it.
    const pickWindow = useCallback(contextWindow => pinModel({ contextWindow }), [pinModel]);
    // The star is this agent's: its new chats start on the model, at the
    // effort the menu rounded for it, in the mode this chat is in now.
    const starMode = shownSettings?.approval || '';
    const starModel = useCallback((pin) => window.api.ai.starModel?.(
        modelAgent,
        pin ? { ...pin, approval: starMode } : null,
    ), [modelAgent, starMode]);

    // The mode is this conversation's too, like the model: picking one here
    // leaves every other tab as it is, and is the mode the next conversation
    // starts in. It used to be the agent's one switch, which moved every tab
    // of the agent at once and was read off whichever agent was selected.
    const changeMode = useCallback(({ approval }) => {
        if (!approval) return undefined;
        window.api.ai.rememberModel?.({ approval });
        return pinModel({ approval });
    }, [pinModel]);

    // The effort dial wears this chat's project colour. White and black have
    // no hue to wear, so they get slate; everything else wears its `from`.
    const sliderAccent = useMemo(
        () => agentColor(agentLook?.color)?.from || '#64748B',
        [agentLook],
    );

    // `preventScroll` because the card is mounted at its full width inside a
    // column that is still only a rail wide, and clipped to it. Focusing the
    // composer without it makes the browser scroll the clip box sideways to
    // bring the field into view, and the panel arrives already shoved off its
    // own left edge.
    //
    // On arrival, and again each time this tab comes to the front: a tab
    // brought forward is one about to be typed into.
    useEffect(() => {
        if (active) inputRef.current?.focus({ preventScroll: true });
    }, [active]);

    // A draft carried in from the composer this one replaced (octopus mode,
    // changing agent): the box grown to fit it, the caret after it.
    useLayoutEffect(() => {
        const field = inputRef.current;
        if (!field || !initialDraft?.text) return;
        field.style.height = 'auto';
        field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
        field.setSelectionRange(field.value.length, field.value.length);
        field.scrollTop = field.scrollHeight;
        // Once, at mount: see `initialDraft`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // What is in the box, for Home to carry into the next composer.
    useEffect(() => {
        if (draftRef) draftRef.current = { text, images, files };
    }, [draftRef, text, images, files]);

    /**
     * Follow the bottom, unless the user has scrolled up to read something.
     * Yanking the view back down while they are reading output from three tool
     * calls ago is what makes a streaming panel unusable.
     *
     * Read from which way the view moved, not only from where it ended up.
     * A wheel scroll is animated in small steps, and while a reply streams
     * the bottom is re-pinned every frame; judged on distance alone, each
     * step is still "near the bottom", gets snapped back, and the user can
     * never get away from it. So any move up lets go at once, and only
     * coming back down to the bottom takes hold again.
     */
    const lastTop = useRef(0);
    const onScroll = useCallback(() => {
        const node = scrollRef.current;
        if (!node) return;
        const top = node.scrollTop;
        const gap = node.scrollHeight - top - node.clientHeight;
        // Content shrinking under a pinned view also lowers scrollTop, but
        // leaves it on the bottom: that is not the user leaving.
        if (top < lastTop.current - 1 && gap > 1) stickToBottom.current = false;
        else if (gap < 60) stickToBottom.current = true;
        lastTop.current = top;
    }, []);

    // The wheel and the keys say where the user is going before the view
    // has moved at all, so a frame of streaming in between cannot undo it.
    const onWheel = useCallback((event) => {
        if (event.deltaY < 0) stickToBottom.current = false;
    }, []);
    const onScrollKey = useCallback((event) => {
        if (['PageUp', 'ArrowUp', 'Home'].includes(event.key)) stickToBottom.current = false;
    }, []);

    const empty = assistant.items.length === 0 && !assistant.starting && !assistant.suspended && !assistant.failure;
    // Unified start screen shared by Home and any empty new conversation tab.
    // A tab launched from Home with a first message skips it so nothing flashes
    // before that message is sent.
    const startView = home || (empty && !launch && !assistant.subagent);

    // Find going to a match says the same, before it moves the view; see
    // ConversationFind. Coming back down to the bottom takes hold again, as
    // it does after a wheel.
    useEffect(() => {
        const node = scrollRef.current;
        if (!node) return undefined;
        const hold = () => { stickToBottom.current = false; };
        node.addEventListener(TRANSCRIPT_HOLD, hold);
        return () => node.removeEventListener(TRANSCRIPT_HOLD, hold);
    }, [startView]);

    const keepAtBottom = useCallback(() => {
        const node = scrollRef.current;
        if (!node || !stickToBottom.current) return;
        const targetTop = Math.max(0, node.scrollHeight - node.clientHeight);
        if (targetTop - node.scrollTop > 0.5) {
            node.scrollTop = targetTop;
            lastTop.current = node.scrollTop;
        }
    }, []);

    // A conversation opened in this tab starts on its last message, whatever
    // the one before it was scrolled to. Declared ahead of the effect below
    // that follows the bottom, so that one already sees the reset.
    useLayoutEffect(() => {
        stickToBottom.current = true;
        lastTop.current = 0;
    }, [assistant.conversationId]);

    // Rows change size without React drawing anything: an off-screen row
    // (`content-visibility`) is first laid out at a guessed height and takes
    // its real one a frame later, and code, images and the tab being shown
    // again do the same. A conversation opened from history would otherwise
    // land short of its end. Watching the column's own size catches all of it.
    const transcriptColumnRef = useRef(null);
    useEffect(() => {
        const scroller = scrollRef.current;
        const column = transcriptColumnRef.current;
        if (!scroller || !column || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => keepAtBottom());
        observer.observe(column);
        observer.observe(scroller);
        return () => observer.disconnect();
    }, [startView, keepAtBottom]);

    // Left-edge turn rail: extract turns only when items or busy change, then
    // lightly patch the last turn's preview from the streaming draft if needed.
    const transcriptWrapRef = useRef(null);
    const streamedTextRef = useRef('');
    if (assistant.draft.text) {
        streamedTextRef.current = assistant.draft.text.trim();
    }
    const [revealTurnId, setRevealTurnId] = useState('');
    const pendingJumpRef = useRef('');
    const [revealMsgId, setRevealMsgId] = useState('');
    const [highlightMsgId, setHighlightMsgId] = useState('');
    const pendingMsgJumpRef = useRef('');
    const highlightTimerRef = useRef(0);
    useEffect(() => () => clearTimeout(highlightTimerRef.current), []);
    const baseTurns = useMemo(
        () => extractTurns(assistant.items, { busy: assistant.busy }),
        [assistant.items, assistant.busy],
    );
    const draftPreview = assistant.busy && assistant.draft.text
        ? stripPreview(assistant.draft.text.slice(0, 420))
        : '';
    const turns = useMemo(() => {
        if (!draftPreview || baseTurns.length === 0) return baseTurns;
        const last = baseTurns[baseTurns.length - 1];
        if (last.reply) return baseTurns;
        const next = baseTurns.slice();
        next[next.length - 1] = { ...last, reply: draftPreview };
        return next;
    }, [baseTurns, draftPreview]);

    const scrollTurnIntoView = useCallback((turnId) => {
        const scroller = scrollRef.current;
        if (!scroller || !turnId) return false;
        const escaped = typeof CSS !== 'undefined' && CSS.escape
            ? CSS.escape(String(turnId))
            : String(turnId).replace(/"/g, '\\"');
        const target = scroller.querySelector(`[data-turn-id="${escaped}"]`);
        if (!target) return false;
        stickToBottom.current = false;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        // Off-screen rows coming out of content-visibility may shift once laid
        // out; gently re-align if the jump landed far off target.
        setTimeout(() => {
            if (!target.isConnected) return;
            const view = scroller.getBoundingClientRect();
            const box = target.getBoundingClientRect();
            if (Math.abs(box.top - (view.top + 92)) > 48) {
                target.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
        }, reduced ? 40 : 380);
        return true;
    }, []);

    const jumpToTurn = useCallback((turn) => {
        if (!turn?.id) return;
        stickToBottom.current = false;
        if (scrollTurnIntoView(turn.id)) {
            pendingJumpRef.current = '';
            return;
        }
        pendingJumpRef.current = turn.id;
        setRevealTurnId(turn.id);
    }, [scrollTurnIntoView]);

    const scrollMsgIntoView = useCallback((msgId) => {
        const scroller = scrollRef.current;
        if (!scroller || !msgId) return false;
        const escaped = typeof CSS !== 'undefined' && CSS.escape
            ? CSS.escape(String(msgId))
            : String(msgId).replace(/"/g, '\\"');
        const target = scroller.querySelector(`[data-msg-id="${escaped}"]`);
        if (!target) return false;
        stickToBottom.current = false;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
        setHighlightMsgId(String(msgId));
        clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = setTimeout(() => setHighlightMsgId(''), 1600);
        return true;
    }, []);

    const jumpToMessage = useCallback((quoted) => {
        if (!quoted) return;
        let resolvedId = quoted.id ? String(quoted.id) : '';
        const items = assistant.items || [];
        const hasExact = resolvedId && items.some(item => String(item.id) === resolvedId);
        if (!hasExact && quoted.text) {
            const prefix = String(quoted.text).trim().slice(0, 80);
            const wantedKind = quoted.role === 'user' ? 'user' : 'assistant';
            for (let idx = items.length - 1; idx >= 0; idx -= 1) {
                const candidate = items[idx];
                if (candidate.kind === wantedKind && String(candidate.text || '').trim().startsWith(prefix)) {
                    resolvedId = String(candidate.id);
                    break;
                }
            }
        }
        if (!resolvedId) return;
        stickToBottom.current = false;
        if (scrollMsgIntoView(resolvedId)) {
            pendingMsgJumpRef.current = '';
            return;
        }
        pendingMsgJumpRef.current = resolvedId;
        setRevealMsgId(resolvedId);
    }, [assistant.items, scrollMsgIntoView]);

    useLayoutEffect(() => {
        if (!pendingJumpRef.current) return;
        if (scrollTurnIntoView(pendingJumpRef.current)) {
            pendingJumpRef.current = '';
        }
    }, [revealTurnId, assistant.items, scrollTurnIntoView]);

    useLayoutEffect(() => {
        if (!pendingMsgJumpRef.current) return;
        if (scrollMsgIntoView(pendingMsgJumpRef.current)) {
            pendingMsgJumpRef.current = '';
        }
    }, [revealMsgId, assistant.items, scrollMsgIntoView]);

    useEffect(() => {
        setRevealTurnId('');
        pendingJumpRef.current = '';
        setRevealMsgId('');
        pendingMsgJumpRef.current = '';
        setHighlightMsgId('');
        setReplyTo(null);
    }, [assistant.conversationId]);

    const draftQuiet = useQuiet(assistant.draft.text);

    // `busy` too: the row under a turn arrives when it ends, not with an item.
    // And the draft falling quiet, which is when the working line reappears.
    useLayoutEffect(() => {
        keepAtBottom();
    }, [assistant.items, assistant.draft.text, assistant.busy, draftQuiet, keepAtBottom]);

    /**
     * Whether the agent answering can be sent a picture. Per tab, not per
     * window: the pin on an open conversation wins, then a remembered pick
     * for a new one, then the tab's own agent. The selected agent's runtime
     * is only the fallback, for before any of those is known.
     */
    const tabProvider = pinned?.provider
        || (!assistant.conversationId && startPin?.provider)
        || (agentId && agentProviders[agentId])
        || settings?.provider;
    const canAttach = Boolean(tabProvider && imageProviders.includes(tabProvider));

    /**
     * `/btw`, Claude Code's side question, offered where the conversation
     * runs on Claude Code: listed first in the `/` picker when it matches.
     */
    const canBtw = tabProvider === 'claude-code' && !home;
    const slashMatches = useMemo(() => {
        if (!slash) return [];
        const query = slash.query.toLowerCase();
        if (!canBtw || !'btw'.startsWith(query)) return skillMatches;
        return [{
            id: BTW_ID,
            name: 'btw',
            hint: t('assistant.btwHint'),
            description: t('assistant.btwDescription'),
            builtin: true,
        }, ...skillMatches];
    }, [slash, skillMatches, canBtw, t]);

    /** Side answers per conversation: `{ id, question, answer, error, pending }`. */
    const [asides, setAsides] = useState({});
    const asideList = (assistant.conversationId && asides[assistant.conversationId]) || [];
    const dismissAside = useCallback((id) => {
        const cid = assistant.conversationId;
        if (!cid) return;
        setAsides(current => ({ ...current, [cid]: (current[cid] || []).filter(entry => entry.id !== id) }));
    }, [assistant.conversationId]);
    const askAside = useCallback((question) => {
        const cid = assistant.conversationId;
        if (!cid) return;
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const patch = (fields) => setAsides(current => ({
            ...current,
            [cid]: (current[cid] || []).map(entry => (entry.id === id ? { ...entry, ...fields } : entry)),
        }));
        setAsides(current => ({
            ...current,
            // The last few only: a side answer is read and put away.
            [cid]: [...(current[cid] || []), { id, question, pending: true }].slice(-3),
        }));
        if (!question) {
            patch({ pending: false, error: t('assistant.btwEmpty') });
            return;
        }
        window.api.ai.btw(cid, question).then(
            (result) => patch(result?.success
                ? { pending: false, answer: result.answer }
                : { pending: false, error: result?.message || t('assistant.btwFailed') }),
            (error) => patch({ pending: false, error: error?.message || t('assistant.btwFailed') }),
        );
    }, [assistant.conversationId, t]);

    const clearComposer = useCallback(() => {
        setText('');
        setImages([]);
        setImageNotice('');
        setFiles([]);
        setFileNotice('');
        setMentions([]);
        setMention(null);
        setSlash(null);
        setReplyTo(null);
        stickToBottom.current = true;
        if (inputRef.current) inputRef.current.style.height = 'auto';
        // Gone with the send, before the render that says so: Home reads
        // this the moment the message is handed over.
        if (draftRef) draftRef.current = null;
    }, [draftRef]);

    const startReply = useCallback((target) => {
        const cleanText = String(target?.text || '').trim();
        if (!cleanText) return;
        setReplyTo({
            id: String(target?.id || ''),
            role: target?.role === 'user' ? 'user' : 'assistant',
            text: cleanText.slice(0, 2000),
        });
        requestAnimationFrame(() => {
            inputRef.current?.focus({ preventScroll: true });
        });
    }, []);

    const launchingRef = useRef(false);
    const submit = useCallback(() => {
        const body = text.trim();
        if ((!body && images.length === 0 && files.length === 0 && mentions.length === 0) || dictating) return;
        const payload = {
            text: body,
            images: images.map(({ name, mediaType, data }) => ({ name, mediaType, data })),
            files: files.map(({ name, mediaType, text: content }) => ({ name, mediaType, text: content })),
            mentions: mentions.map(({ kind, id, name }) => ({ kind, id, name })),
            replyTo: replyTo ? { id: replyTo.id, role: replyTo.role, text: replyTo.text } : null,
        };
        // On Home the message goes to a tab of its own. The conversation is
        // made here (usually already, by the typing, so its runtime is warm
        // and the model and mode picked here are on it) and handed over with
        // the message; the tab sends it. Once only: Home starts afresh after.
        if (home) {
            if (launchingRef.current) return;
            launchingRef.current = true;
            clearComposer();
            assistant.prepare()
                .catch(() => '')
                .then((id) => onLaunch?.({
                    conversationId: id || '',
                    agentId,
                    text: payload.text,
                    images: payload.images,
                    files: payload.files,
                    mentions: payload.mentions.map(({ kind, id: mentionId }) => ({ kind, id: mentionId })),
                }));
            return;
        }
        // `/btw`: a side question answered beside the conversation and kept
        // out of it, busy or not. The attachments stay for the next message.
        const asked = canBtw ? BTW_PATTERN.exec(body) : null;
        if (asked && assistant.conversationId) {
            setText('');
            setSlash(null);
            if (inputRef.current) inputRef.current.style.height = 'auto';
            askAside((asked[1] || '').trim());
            return;
        }
        // Into a running turn (or a queued turn just handed off) the message
        // waits its turn rather than joining it: it sits above the composer
        // until the turn ends.
        if (assistant.busy || isDraining(drainRef.current, assistant.conversationId)) {
            const id = assistant.conversationId;
            if (!id) return;
            clearComposer();
            setQueues(current => ({
                ...current,
                [id]: [...(current[id] || []), { ...payload, id: `${Date.now()}-${(current[id] || []).length}` }],
            }));
            return;
        }
        // Not halfway through a sentence: stop the microphone first.
        clearComposer();
        assistant.send(
            payload.text,
            payload.images,
            payload.mentions.map(({ kind, id }) => ({ kind, id })),
            payload.files,
            payload.replyTo,
        );
    }, [text, images, files, mentions, replyTo, assistant, dictating, clearComposer, home, onLaunch, agentId, canBtw, askAside]);

    // The first message from Home, sent once this tab is on the conversation
    // Home made for it. Once per tab for the life of the window, so a tab
    // remounted into a split pane does not say it twice. If that conversation
    // could not be read back, the message starts a new one instead.
    const { send: sendNow } = assistant;
    useEffect(() => {
        if (home || !launch || !tabId || launchedTabs.has(tabId) || assistant.starting) return;
        if (assistant.conversationId && launch.conversationId
            && assistant.conversationId !== launch.conversationId) return;
        launchedTabs.add(tabId);
        sendNow(launch.text || '', launch.images || [], launch.mentions || [], launch.files || []);
    }, [home, launch, tabId, assistant.starting, assistant.conversationId, sendNow]);

    const queue = (assistant.conversationId && queues[assistant.conversationId]) || [];
    const liveAssistantRef = useRef({ busy: false, turnEndCount: 0 });
    liveAssistantRef.current = {
        busy: assistant.busy,
        turnEndCount: assistant.turnEndCount,
    };

    // The queue drains itself: a steered row first, then in order, one per
    // turn. `drainRef` stays closed after `send()` resolves until the runtime
    // actually enters `busy = true` (or completes the turn in a single batch),
    // so re-renders before `user-message` flushes cannot dump the rest of the
    // queue at once. A send that fails before entering the transcript goes
    // back to the head and pauses draining until the next turn or Steer.
    useEffect(() => {
        const cid = assistant.conversationId;
        drainRef.current = syncDrainGate(drainRef.current, {
            conversationId: cid,
            busy: assistant.busy,
            turnEndCount: assistant.turnEndCount,
        });
        if (!canDrain(drainRef.current, {
            conversationId: cid,
            busy: assistant.busy,
            starting: assistant.starting,
        })) return;
        const steered = steerRef.current?.cid === cid ? steerRef.current.entry : null;
        const next = steered || queue[0];
        if (!next) return;
        if (steered) steerRef.current = null;
        else {
            setQueues(current => ({ ...current, [cid]: (current[cid] || []).slice(1) }));
        }
        const token = drainTokenRef.current + 1;
        drainTokenRef.current = token;
        drainRef.current = beginDrain({
            conversationId: cid,
            token,
            turnEndCount: assistant.turnEndCount,
        });
        const settle = (ok) => {
            const outcome = finishDrainSend(drainRef.current, {
                token,
                ok,
                busy: liveAssistantRef.current.busy,
                turnEndCount: liveAssistantRef.current.turnEndCount,
            });
            drainRef.current = outcome.gate;
            if (outcome.restore) {
                setQueues(current => ({ ...current, [cid]: [next, ...(current[cid] || [])] }));
            }
            if (outcome.wake) setDrainTick(tick => tick + 1);
        };
        sendNow(
            next.text,
            next.images,
            (next.mentions || []).map(({ kind, id }) => ({ kind, id })),
            next.files || [],
            next.replyTo || null,
        ).then(
            result => settle(Boolean(result?.success)),
            () => settle(false),
        );
    }, [assistant.conversationId, assistant.busy, assistant.starting, assistant.turnEndCount, sendNow, queue, drainTick]);

    const removeQueued = useCallback((id) => {
        const cid = assistant.conversationId;
        if (!cid) return;
        setQueues(current => ({ ...current, [cid]: (current[cid] || []).filter(entry => entry.id !== id) }));
    }, [assistant.conversationId]);

    const editQueued = useCallback((id) => {
        const cid = assistant.conversationId;
        const entry = ((cid && queues[cid]) || []).find(row => row.id === id);
        if (!entry) return;
        removeQueued(id);
        setText(entry.text || '');
        setImages((entry.images || []).map((image, index) => ({
            ...image,
            id: `q-${Date.now()}-${index}`,
            dataUrl: `data:${image.mediaType};base64,${image.data}`,
        })));
        setFiles((entry.files || []).map((file, index) => ({
            ...file,
            id: `q-${Date.now()}-f-${index}`,
        })));
        setMentions(entry.mentions || []);
        setReplyTo(entry.replyTo || null);
        requestAnimationFrame(() => inputRef.current?.focus());
    }, [assistant.conversationId, queues, removeQueued]);

    // Steer: the row jumps the queue and the running turn stops for it.
    // The drain above sends it the moment the stop lands; already quiet
    // and it just goes.
    const steerQueued = useCallback((id) => {
        const cid = assistant.conversationId;
        const entry = ((cid && queues[cid]) || []).find(row => row.id === id);
        if (!entry) return;
        removeQueued(id);
        steerRef.current = { cid, entry };
        if (drainRef.current?.cid === cid && drainRef.current.status === 'paused') {
            drainRef.current = null;
        }
        if (assistant.busy) assistant.interrupt();
    }, [assistant, queues, removeQueued]);

    /**
     * What is being tagged, if anything: an `@` at the caret, at the start of
     * a word, with what has been typed since. Read on every change rather than
     * held as a mode, so clicking elsewhere in the line, or backspacing over
     * the `@`, closes the picker without anything having to notice.
     */
    const readMention = useCallback((value, caret) => {
        const found = /(?:^|\s)@([^\s@]{0,60})$/.exec(value.slice(0, caret));
        if (!found) return null;
        return { query: found[1], start: caret - found[1].length - 1 };
    }, []);

    /**
     * The command token being typed, if any: a `/` as the very first
     * character of the message with the caret still on that line. Read on
     * every change rather than held as a mode, so backspacing over the `/`
     * or moving off the line closes the picker without anything noticing.
     */
    const readSlash = useCallback((value, caret) => {
        if (!value.startsWith('/')) return null;
        const before = value.slice(0, caret);
        if (before.includes('\n')) return null;
        const found = /^\/([A-Za-z0-9_-]{0,60})/.exec(before);
        if (!found) return null;
        // `/btw ` is a command with its question after it, not a skill.
        if (/^\/btw\s/i.test(before)) return null;
        return { query: found[1] };
    }, []);

    const { warm } = assistant;
    const onText = useCallback((event) => {
        const { value, selectionStart } = event.target;
        setText(value);
        // The runtime starts while this is being written, so the send does
        // not wait for it. Throttled in the hook.
        if (value.trim()) warm();
        const slashed = readSlash(value, selectionStart);
        setSlash(slashed);
        setSlashRow(0);
        if (slashed) {
            setMention(null);
            return;
        }
        const next = readMention(value, selectionStart);
        setMention(next);
        setActiveRow(0);
    }, [readMention, readSlash, warm]);

    /**
     * Take the highlighted row: the `@query` in the text becomes the thing's
     * name, and the thing itself is held as a chip. The caret lands after the
     * name so the sentence can carry on being written.
     */
    const pickMention = useCallback((item) => {
        if (!mention) return;
        const caret = mention.start + 1 + mention.query.length;
        const inserted = `@${item.name} `;
        const next = text.slice(0, mention.start) + inserted + text.slice(caret);

        setText(next);
        setMentions(current => (
            current.some(entry => entry.kind === item.kind && entry.id === item.id)
                ? current
                : [...current, { kind: item.kind, id: item.id, name: item.name }]
        ));
        setMention(null);

        const at = mention.start + inserted.length;
        requestAnimationFrame(() => {
            const node = inputRef.current;
            if (!node) return;
            node.focus({ preventScroll: true });
            node.setSelectionRange(at, at);
        });
    }, [mention, text]);

    /**
     * Take the highlighted skill: the `/command` token leaves the text and
     * the skill itself is held as a chip, with any arguments already typed
     * kept in the field. The caret lands at the start so the request can be
     * finished in front of what was already written.
     */
    const pickSlash = useCallback((skill) => {
        if (!slash) return;
        const token = /^\/[A-Za-z0-9_-]*/.exec(text)?.[0] || `/${slash.query}`;
        const rest = text.slice(token.length);
        const next = rest.startsWith(' ') ? rest.slice(1) : rest;

        if (skill.builtin) {
            const typed = `/${skill.name} ${next}`;
            setText(typed);
            setSlash(null);
            requestAnimationFrame(() => {
                const node = inputRef.current;
                if (!node) return;
                node.focus({ preventScroll: true });
                node.setSelectionRange(typed.length, typed.length);
            });
            return;
        }

        setText(next);
        setMentions(current => (
            current.some(entry => entry.kind === 'skill' && entry.id === skill.id)
                ? current
                : [...current, { kind: 'skill', id: skill.id, name: skill.name || skill.id }]
        ));
        setSlash(null);

        requestAnimationFrame(() => {
            const node = inputRef.current;
            if (!node) return;
            node.focus({ preventScroll: true });
            node.setSelectionRange(0, 0);
            node.style.height = 'auto';
            node.style.height = `${Math.min(node.scrollHeight, 160)}px`;
        });
    }, [slash, text]);

    /** The `/` button: the same thing typing one does, for a pointer. */
    const openSlash = useCallback(() => {
        const node = inputRef.current;
        if (!node) return;
        const next = text.startsWith('/') ? text : `/${text}`;
        setText(next);
        const caret = node.selectionStart ?? next.length;
        setSlash(readSlash(next, Math.max(caret, 1)));
        setSlashRow(0);
        setMention(null);
        requestAnimationFrame(() => {
            node.focus({ preventScroll: true });
            const at = next.startsWith('/') ? Math.max(caret, 1) : caret + 1;
            try {
                node.setSelectionRange(at, at);
            } catch {
                // The field is laid out; the caret follows on the next frame.
            }
        });
    }, [text, readSlash]);

    /** The `@` button: the same thing typing one does, for a pointer. */
    const openMentions = useCallback(() => {
        const node = inputRef.current;
        if (!node) return;
        const caret = node.selectionStart ?? text.length;
        const spaced = caret > 0 && !/\s$/.test(text.slice(0, caret)) ? ' ' : '';
        const next = `${text.slice(0, caret)}${spaced}@${text.slice(caret)}`;
        const at = caret + spaced.length + 1;

        setText(next);
        setMention({ query: '', start: at - 1 });
        setActiveRow(0);
        requestAnimationFrame(() => {
            node.focus({ preventScroll: true });
            node.setSelectionRange(at, at);
        });
    }, [text]);

    /**
     * Take in image files, however they arrived. One at a time, so a handful
     * of screenshots land in the order they were given; a file that cannot be
     * used says so under the thumbnails rather than vanishing.
     */
    const addImageFiles = useCallback(async (picked) => {
        if (!canAttach) {
            setImageNotice(t('assistant.imageUnsupported'));
            return;
        }
        for (const file of picked) {
            try {
                const image = await readImage(file);
                setImages(current => [...current, { id: `${Date.now()}-${current.length}`, ...image }]);
            } catch {
                setImageNotice(t('assistant.imageDropped', { name: file.name || 'image' }));
            }
        }
        inputRef.current?.focus({ preventScroll: true });
    }, [canAttach, t]);

    /**
     * Take in documents: text, Office files, PDFs. These travel as words,
     * so every agent takes them, whichever runtime is answering.
     */
    const addAttachedFiles = useCallback(async (picked) => {
        for (const file of picked) {
            try {
                const attached = await readTextFile(file);
                setFiles(current => [...current, { id: `${Date.now()}-f-${current.length}`, ...attached }]);
            } catch {
                setFileNotice(t('assistant.fileDropped', { name: file.name || 'file' }));
            }
        }
        inputRef.current?.focus({ preventScroll: true });
    }, [t]);

    /**
     * Whatever was dropped or picked, each file down its own road: pictures
     * as pictures, text as text, anything else named under the composer.
     */
    const addDropped = useCallback(async (picked) => {
        const list = Array.from(picked || []);
        if (list.length === 0) return;
        const pictures = list.filter(file => IMAGE_TYPES.includes(file.type));
        const rest = list.filter(file => !IMAGE_TYPES.includes(file.type));
        if (pictures.length > 0) await addImageFiles(pictures);
        const words = rest.filter(isAttachableFile);
        if (words.length > 0) await addAttachedFiles(words);
        const refused = rest.filter(file => !isAttachableFile(file));
        if (refused.length > 0 && words.length === 0 && pictures.length === 0) {
            setFileNotice(t('assistant.fileDropped', { name: refused[0].name || 'file' }));
        }
    }, [addImageFiles, addAttachedFiles, t]);

    const removeImage = useCallback((id) => {
        setImages(current => current.filter(image => image.id !== id));
    }, []);

    const removeFile = useCallback((id) => {
        setFiles(current => current.filter(file => file.id !== id));
    }, []);

    // Ctrl+V with a picture on the clipboard, which is how a screenshot
    // arrives nine times out of ten. A text paste is left to the textarea.
    const onPaste = (event) => {
        const pasted = imageFiles(event.clipboardData);
        if (!pasted.length || !canAttach) return;
        event.preventDefault();
        addImageFiles(pasted);
    };

    const onDrop = (event) => {
        dragDepth.current = 0;
        setDragging(false);
        const dropped = Array.from(event.dataTransfer?.files || []);
        if (!dropped.length) return;
        event.preventDefault();
        addDropped(dropped);
    };

    const onDragOver = (event) => {
        if (event.dataTransfer?.types?.includes('Files')) event.preventDefault();
    };

    const onDragEnter = (event) => {
        if (!event.dataTransfer?.types?.includes('Files')) return;
        dragDepth.current += 1;
        setDragging(true);
    };

    const onDragLeave = () => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
    };

    const onKeyDown = (event) => {
        // Nothing is sent halfway through a sentence.
        if (dictating && event.key === 'Enter') {
            event.preventDefault();
            return;
        }
        // The pickers are driven from here so the caret never leaves the
        // field. The `/` picker wins while it is open; `@` waits beneath it.
        if (slash && slashMatches.length > 0) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setSlashRow(current => (current + step + slashMatches.length) % slashMatches.length);
                return;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
                event.preventDefault();
                pickSlash(slashMatches[slashRow] || slashMatches[0]);
                return;
            }
        }
        if (slash && event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setSlash(null);
            return;
        }
        // The picker is driven from here so the caret never leaves the field.
        if (mention && matches.length > 0) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setActiveRow(current => (current + step + matches.length) % matches.length);
                return;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
                event.preventDefault();
                pickMention(matches[activeRow] || matches[0]);
                return;
            }
        }
        if (mention && event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setMention(null);
            return;
        }
        if (replyTo && event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setReplyTo(null);
            return;
        }

        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
        }
    };

    /** What the tab is actually pointed at, for the placeholder. */
    const described = useMemo(
        () => describe(scope, { sessions, hosts: ownHosts, activeSessionId }),
        [scope, sessions, ownHosts, activeSessionId],
    );

    // This tab's agent's own prompts, never the selected agent's: while
    // `ownSettings` is still loading for `agentId`, show nothing rather than
    // falling back to another agent's quick prompts.
    const ownReady = !agentId || Boolean(ownSettings);
    const quickPrompts = (agentId ? ownSettings : settings)?.quickPrompts || [];

    /**
     * The questions waiting on an answer, folded so that one command sent to
     * several servers is one card. See `lib/approvals`. These are drawn in the
     * dock above the composer rather than in the transcript, so the transcript
     * skips them where they would otherwise fall.
     */
    const asking = useMemo(() => groupApprovals(assistant.items), [assistant.items]);
    // The agent's own questions, open. Kept apart from the approvals: they
    // are not folded, and they carry no server.
    const questions = useMemo(
        () => assistant.items.filter(item => item.kind === 'question' && item.status === 'pending'),
        [assistant.items],
    );

    const { branchTurn } = assistant;
    const branchFrom = useCallback(async (turnId) => {
        const answer = await branchTurn(turnId);
        if (answer?.conversationId) onOpenConversation?.(answer.conversationId, answer.agentId);
    }, [branchTurn, onOpenConversation]);

    /** A starter or a quick prompt, in the box with the caret at its end. */
    const applyPrompt = useCallback((prompt) => {
        setText(prompt);
        if (prompt.trim()) warm();
        requestAnimationFrame(() => {
            const field = inputRef.current;
            if (!field) return;
            field.style.height = 'auto';
            field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
            field.focus();
            field.setSelectionRange(field.value.length, field.value.length);
        });
    }, [warm]);

    const welcomeSubtitle = useWelcomeSubtitle(agentId, agentLook, startView && active, t);

    // Start screen greeting: the agent's mark, large, the hour's greeting and
    // a contextual note reflecting whether the agent is brand new or carries
    // memory and recent history, centred in the space above the composer.
    const hero = startView ? (
        <div className="flex flex-col items-center text-center select-none">
            {isGroup ? (
                <>
                    <span data-home-agent-mark="" className="mb-5 inline-flex">
                        <GroupAvatar members={groupMembers} size={68} />
                    </span>
                    <h1 className="text-[30px] leading-[1.15] font-medium tracking-[-0.03em]
                        text-gray-900 dark:text-white">
                        {group.name}
                    </h1>
                    <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-gray-500 dark:text-neutral-400">
                        {t('groups.emptyHint', {
                            members: groupMembers.map(m => m.name).join(', '),
                        })}
                    </p>
                </>
            ) : (
                <>
                    <span data-home-agent-mark="" className="mb-6 inline-flex">
                        <AgentMark size={72} animated active={active} look={agentLook} />
                    </span>
                    <h1 className="text-[34px] leading-[1.15] font-medium tracking-[-0.03em]
                        text-gray-900 dark:text-white">
                        {t(greetingKey())}
                    </h1>
                    <p className="mt-3 max-w-md text-[13px] leading-relaxed text-gray-500 dark:text-neutral-400">
                        {welcomeSubtitle}
                    </p>
                </>
            )}
        </div>
    ) : null;

    // Under the greeting: only this agent's own quick prompts, once its
    // settings have arrived. No canned starter buttons when none are set.
    const chipClass = `h-8 max-w-[18rem] px-2.5 rounded-lg flex items-center gap-1.5 select-none
        text-[12px] font-medium transition-colors
        border border-gray-200 dark:border-white/[0.08]
        text-gray-600 dark:text-neutral-300
        hover:bg-gray-50 dark:hover:bg-white/[0.04]
        hover:text-gray-900 dark:hover:text-white`;
    const chips = startView && ownReady && settings && quickPrompts.length > 0 ? (
        <div className="mt-7 flex flex-wrap justify-center gap-1.5">
            {quickPrompts.map(prompt => (
                <button key={prompt} type="button" title={prompt} className={chipClass} onClick={() => applyPrompt(prompt)}>
                    <span className="truncate">{prompt}</span>
                </button>
            ))}
        </div>
    ) : null;

    // The top edge of the composer's outer card: the mode as a tag, amber
    // when nothing stops, as on the chip. On the right: live speed and cache
    // stats once a chat is underway, the selected model's plan usage, and
    // octopus controls on the start screen.
    const mode = effectiveApprovalMode(shownSettings?.approval, assistant.runPolicy);
    const loudMode = mode === 'never' || mode === 'full';
    const strip = (
        <div className="flex items-center gap-2 px-2.5 pt-0.5 pb-1 leading-5 select-none">
            <span className={`shrink-0 px-1.5 rounded-md text-[11px] font-medium
                ${loudMode
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'bg-violet-500/10 text-violet-700 dark:text-violet-300'}`}
            >
                {t(MODE_LABELS[mode] || MODE_LABELS.writes)}
            </span>
            <div className="ml-auto flex items-center gap-2 min-w-0">
                {!startView && (
                    <ChatStats
                        turnRates={assistant.turnRates}
                        context={assistant.context}
                        provider={shownSettings?.provider}
                    />
                )}
                {shownSettings && (
                    <ModelUsage
                        settings={shownSettings}
                        active={active}
                    />
                )}
                {homeAside}
            </div>
        </div>
    );

    return (
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Behind the start screen: the band of cipher text around the
                composer card, across the pane's full width. */}
            {startView && (
                <CipherField
                    cardRef={cardRef}
                    active={active}
                    className="absolute inset-0 w-full h-full pointer-events-none
                        text-gray-400 dark:text-neutral-500"
                />
            )}

            {/* No header of its own: the tab strip above is the one row of
                chrome, and which servers this tab is about is a chip on the
                composer, beside the other things that shape the next
                message. History and closing live in the strip's menu.

                Home and an empty new conversation tab share the same start
                screen: the centred agent mark, greeting and starters above
                the composer pinned to the bottom. */}
            {startView ? (
                <div className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                    <div className="min-h-full w-full max-w-3xl mx-auto px-6 py-8
                        flex flex-col items-center justify-center">
                        {hero}
                        {chips}
                    </div>
                </div>
            ) : (<>

            {/* Transcript. One spacing step, owned here, not by the items.

                A flex column's gap rather than `space-y-3`. That utility is a
                sibling selector, `> :not([hidden]) ~ :not([hidden])`, which
                the browser cannot narrow: every row, draft or "working" line
                put into the column restyled everything already in it, which
                in a long conversation was six thousand elements a time. A gap
                is no selector at all.

                `assistant-prose` opts the whole column back into text
                selection, which the shell turns off everywhere else, and
                repaints the highlight in the app's own colours. See the note
                on it in input.css. The controls inside opt back out
                individually: dragging across a transcript should pick up the
                reply, not the label on the button next to it. */}
            <div ref={transcriptWrapRef} className="relative flex-1 min-h-0 flex flex-col">
                <div
                    ref={scrollRef}
                    data-transcript=""
                    onScroll={onScroll}
                    onWheel={onWheel}
                    onKeyDown={onScrollKey}
                    className="assistant-prose chat-top-fade flex-1 min-h-0 overflow-y-auto"
                >
                    <div ref={transcriptColumnRef} className="w-full max-w-3xl mx-auto px-3 pt-24 pb-3 flex flex-col gap-3">
                        {assistant.failure && (
                            <Notice
                                item={{ tone: 'error', text: assistant.failure }}
                                onDismiss={assistant.clearFailure}
                            />
                        )}

                        <Transcript
                            key={assistant.conversationId || 'new'}
                            items={assistant.items}
                            busy={assistant.busy}
                            conversationId={assistant.conversationId}
                            scrollRef={scrollRef}
                            visible={visible}
                            expandAll={findOpen}
                            agentName={agentLook?.name || ''}
                            isGroup={isGroup}
                            agents={agents}
                            onReply={!assistant.subagent ? startReply : null}
                            onJumpToMessage={jumpToMessage}
                            onDismissNotice={assistant.dismissNotice}
                            onRespond={assistant.respond}
                            onAnswer={assistant.answer}
                            onRevert={assistant.revertTurn}
                            onBranch={onOpenConversation && !assistant.subagent ? branchFrom : null}
                            onOpenConversation={onOpenConversation}
                            onLayout={keepAtBottom}
                            groupTools={settings ? settings.groupToolCalls !== false : true}
                            botMode={botMode}
                            hasMoreHistory={assistant.hasMoreHistory}
                            loadingOlder={assistant.loadingOlder}
                            onLoadOlder={assistant.loadOlder}
                            revealTurnId={revealTurnId}
                            revealMsgId={revealMsgId}
                            highlightMsgId={highlightMsgId}
                            streamedTextRef={streamedTextRef}
                        />

                        {isGroup ? (
                            <>
                                {Object.entries(assistant.draftsByAgent || {}).map(([draftAgentId, entry]) => {
                                    const look = agentById.get(draftAgentId) || null;
                                    const speaker = { name: look?.name || entry.agentName || 'Bot', look };
                                    return (
                                        <div key={draftAgentId} className="space-y-2">
                                            {!botMode && entry.thinking?.trim() && (
                                                <StepEnter>
                                                    <Thought item={{ text: '', thinking: entry.thinking }} live />
                                                </StepEnter>
                                            )}
                                            {entry.text ? (
                                                <StreamingText text={entry.text} onReveal={keepAtBottom} active={active} speaker={speaker} />
                                            ) : (
                                                <StepEnter>
                                                    <BotTypingIndicator speaker={speaker} />
                                                </StepEnter>
                                            )}
                                        </div>
                                    );
                                })}
                                {assistant.busy
                                    && Object.keys(assistant.draftsByAgent || {}).length === 0
                                    && asking.length === 0 && questions.length === 0 && (
                                    <StepEnter>
                                        <BotTypingIndicator />
                                    </StepEnter>
                                )}
                            </>
                        ) : (
                            <>
                                {!botMode && assistant.busy && assistant.draft.thinking.trim() && (
                                    <StepEnter>
                                        <Thought item={{ text: '', thinking: assistant.draft.thinking }} live />
                                    </StepEnter>
                                )}
                                {assistant.draft.text && (
                                    <StreamingText text={assistant.draft.text} onReveal={keepAtBottom} active={active} />
                                )}
                                {assistant.busy && (!assistant.draft.text || draftQuiet)
                                    && asking.length === 0 && questions.length === 0 && (
                                    <StepEnter>
                                        {botMode ? (
                                            <BotTypingIndicator />
                                        ) : (
                                            <WorkingIndicator items={assistant.items} draft={assistant.draft} />
                                        )}
                                    </StepEnter>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {!home && turns.length > 0 && (
                    <ConversationRail
                        turns={turns}
                        conversationId={assistant.conversationId}
                        scrollRef={scrollRef}
                        containerRef={transcriptWrapRef}
                        onJump={jumpToTurn}
                        hasMoreHistory={assistant.hasMoreHistory}
                        onLoadOlder={assistant.loadOlder}
                        active={active}
                    />
                )}
            </div>

            {/* The questions, pinned.
                Out of the transcript and held against the composer, because a
                card in the flow moves: the model goes on writing underneath it,
                a tool row lands, the scroller follows the bottom, and Allow
                arrives where Decline was half a second ago. These two buttons
                are 6px apart and one of them runs something on a server, so the
                card does not get to move while it is being read.

                Above the composer rather than below it: the composer is the one
                thing on the panel whose position people learn, and a card that
                pushes it down the moment a question arrives moves the target
                they are already typing at.

                Its own scroller, with a hairline above it that says the
                transcript ends there. Several questions can stand at once, and
                the panel is not allowed to lose its reply and its composer to a
                stack of them. */}
            {(asking.length > 0 || questions.length > 0) && (
                <div className={`shrink-0 max-h-[55%] overflow-y-auto border-t ${HAIRLINE}`}>
                    <div className="w-full max-w-3xl mx-auto px-3 pt-3 pb-1 space-y-2">
                        {asking.map(group => (
                            <ApprovalRequest
                                key={group.key}
                                group={group}
                                sessions={sessions}
                                onRespond={assistant.respond}
                            />
                        ))}
                        {questions.map(item => (
                            <QuestionRequest key={item.id} item={item} onAnswer={assistant.answer} />
                        ))}
                    </div>
                </div>
            )}
            </>)}

            {/* Composer.
                The input takes the whole width and its controls sit on a
                row underneath, rather than crowding into the line being
                typed on. That is what lets the model chip carry a real
                label instead of an icon, and it keeps a long question from
                squeezing the buttons.

                No rule above it, and no surface of its own: the outline is
                what says "type here", and a divider as well would cut the
                card in two for no gain. Transparent rather than a colour
                matching the card, because the card is translucent and
                painting the same wash twice makes a pale rectangle of the
                one part of the panel that should sit flat.

                Focus lifts the border's colour and nothing else, as every
                other input in the app does. A ring would add two pixels
                outside the box and nudge the whole composer as you click
                into it.

                A subagent's transcript has none: it is the parent's
                conversation that talks to it. The bar says so in the
                composer's place and goes back to the parent. */}
            {assistant.subagent ? (
                <div className="shrink-0 w-full max-w-3xl mx-auto p-3">
                    <div className="min-h-[3rem] rounded-2xl px-4 py-2 flex items-center gap-3
                        bg-gray-50 dark:bg-white/[0.035]">
                        <span className="min-w-0 flex-1 text-[12px] leading-relaxed text-gray-500 dark:text-gray-400">
                            {t('assistant.subagentReadOnly')}
                        </span>
                        {onOpenConversation && (
                            <button
                                type="button"
                                onClick={() => onOpenConversation(assistant.subagent.parentId)}
                                title={assistant.subagent.parentTitle || undefined}
                                className="shrink-0 max-w-[50%] h-7 px-2.5 flex items-center gap-1 rounded-lg select-none
                                    text-[11px] font-medium transition-colors
                                    text-gray-600 dark:text-gray-300
                                    hover:bg-gray-100 dark:hover:bg-white/[0.06]
                                    hover:text-gray-900 dark:hover:text-gray-100"
                            >
                                <span className="truncate">
                                    {assistant.subagent.parentTitle
                                        ? t('assistant.subagentParent', { title: assistant.subagent.parentTitle })
                                        : t('assistant.subagentParentUntitled')}
                                </span>
                                <ArrowUpRight01Icon size={12} strokeWidth={2} className="shrink-0" />
                            </button>
                        )}
                    </div>
                </div>
            ) : (
            <div className="relative z-10 shrink-0 w-full max-w-3xl mx-auto px-3 pb-3 pt-1.5">
                {!home && !botMode && <BackgroundTasks tasks={assistant.background || []} />}
                <SideAnswers entries={asideList} onDismiss={dismissAside} />
                <MessageQueue
                    queue={queue}
                    onSteer={steerQueued}
                    onEdit={editQueued}
                    onRemove={removeQueued}
                />
                <div
                    ref={cardRef}
                    className="w-full p-1 rounded-[20px] border
                        border-gray-200 dark:border-white/[0.07]
                        bg-gray-50 dark:bg-white/[0.025]"
                >
                {/* The box always sits in the same outer card whose top edge
                    shows the mode it will run in, plus octopus controls while
                    the tab is empty. Follows the mode chip. */}
                {strip}
                <div
                    className="relative rounded-2xl transition-colors
                        border border-gray-300 dark:border-surface-control
                        focus-within:border-gray-400 dark:focus-within:border-neutral-600
                        bg-white dark:bg-white/[0.035]"
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                    onDragEnter={onDragEnter}
                    onDragLeave={onDragLeave}
                >
                    {/* The drop zone: while a file hovers, the composer
                        empties behind an opaque cover with the attach mark
                        in the middle. Transparent to the pointer, so the
                        drop and the leave still land on this box. */}
                    {dragging && (
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 z-10 pointer-events-none
                                flex items-center justify-center rounded-2xl
                                border-2 border-dashed border-gray-400 dark:border-white/40
                                bg-white dark:bg-surface-raised"
                        >
                            <span className="w-11 h-11 flex items-center justify-center rounded-full
                                bg-gray-100 dark:bg-surface-control
                                text-gray-600 dark:text-gray-200">
                                <Attachment01Icon size={20} strokeWidth={2} className="animate-bounce" />
                            </span>
                        </div>
                    )}
                    {/* What `/` opened, over the composer rather than in it. */}
                    {slash && (
                        <SlashPicker
                            items={slashMatches}
                            query={slash.query}
                            active={slashRow}
                            onPick={pickSlash}
                            onHover={setSlashRow}
                        />
                    )}
                    {/* What `@` opened, over the composer rather than in it. */}
                    {mention && !slash && (
                        <MentionPicker
                            items={matches}
                            query={mention.query}
                            active={activeRow}
                            onPick={pickMention}
                            onHover={setActiveRow}
                        />
                    )}

                    {/* Quoted message being replied to. Dismissible with the X
                        button or Escape. */}
                    {replyTo && (
                        <div className="px-2.5 pt-2">
                            <div className="flex items-start gap-2 pl-2.5 pr-1.5 py-1.5 rounded-xl border-l-2 border-violet-500/80
                                bg-gray-100/80 dark:bg-white/[0.05]">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-300 leading-tight">
                                        <ArrowTurnBackwardIcon size={12} strokeWidth={2} className="shrink-0" />
                                        <span className="truncate">
                                            {t('assistant.replyingTo', {
                                                name: replyTo.role === 'user'
                                                    ? t('assistant.replyYou')
                                                    : (replyTo.agentName || agentLook?.name || t('assistant.replyAgent')),
                                            })}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 text-[12px] text-gray-500 dark:text-neutral-400 truncate">
                                        {replyTo.text.replace(/\s+/g, ' ')}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    aria-label={t('assistant.cancelReply')}
                                    onClick={() => setReplyTo(null)}
                                    className="w-5 h-5 shrink-0 flex items-center justify-center rounded-full
                                        text-gray-400 dark:text-neutral-500
                                        hover:bg-black/[0.06] dark:hover:bg-white/10
                                        hover:text-gray-900 dark:hover:text-white transition-colors"
                                >
                                    <Cancel01Icon size={11} strokeWidth={2.25} />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* What the message tags, as chips. Each can be taken back
                        until it is sent; the words in the field are the user's
                        own and are left alone. */}
                    {mentions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 px-3 pt-2.5">
                            {mentions.map(entry => (
                                <span
                                    key={`${entry.kind}:${entry.id}`}
                                    className="inline-flex items-center gap-1 pl-2 pr-1 h-6 rounded-md
                                        text-xs font-medium select-none
                                        bg-gray-100 dark:bg-surface-control
                                        text-gray-700 dark:text-gray-200"
                                >
                                    <MentionIcon item={entry} size={12} />
                                    <span className="max-w-[12rem] truncate">{entry.kind === 'skill' ? `/${entry.name}` : entry.name}</span>
                                    <button
                                        type="button"
                                        aria-label={t('mentions.remove', { name: entry.name })}
                                        onClick={() => dropMention(entry.kind, entry.id)}
                                        className="w-4 h-4 flex items-center justify-center rounded
                                            text-gray-500 dark:text-gray-400
                                            hover:text-gray-900 dark:hover:text-white
                                            hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors"
                                    >
                                        <Cancel01Icon size={10} strokeWidth={2.5} />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}

                    {/* What is going with the message, above the words about
                        it. Each thumbnail can be taken back until it is sent. */}
                    {images.length > 0 && (
                        <div className="flex flex-wrap gap-2 px-3 pt-2.5">
                            {images.map(image => (
                                <div key={image.id} className="relative group">
                                    <img
                                        src={image.dataUrl}
                                        alt={image.name}
                                        className="h-14 w-14 rounded-lg object-cover
                                            border border-gray-200 dark:border-surface-control"
                                    />
                                    <button
                                        type="button"
                                        aria-label={t('assistant.removeImage')}
                                        onClick={() => removeImage(image.id)}
                                        className="absolute -top-1.5 -right-1.5 w-5 h-5 flex items-center justify-center
                                            rounded-full shadow transition-opacity
                                            bg-gray-900 dark:bg-white text-white dark:text-black
                                            opacity-0 group-hover:opacity-100 focus:opacity-100"
                                    >
                                        <Cancel01Icon size={10} strokeWidth={2.5} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                    {imageNotice && (
                        <div className="px-3 pt-2 text-xs text-amber-600 dark:text-amber-400">
                            {imageNotice}
                        </div>
                    )}
                    {/* What is going with the message as words: code, logs,
                        docs. Each chip can be taken back until it is sent. */}
                    {files.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 px-3 pt-2.5">
                            {files.map(file => (
                                <span
                                    key={file.id}
                                    className="inline-flex items-center gap-1 pl-2 pr-1 h-6 rounded-md
                                        text-xs font-medium select-none
                                        bg-gray-100 dark:bg-surface-control
                                        text-gray-700 dark:text-gray-200"
                                >
                                    <span className="max-w-[12rem] truncate">{file.name}</span>
                                    <button
                                        type="button"
                                        aria-label={t('assistant.removeFile', { name: file.name })}
                                        onClick={() => removeFile(file.id)}
                                        className="w-4 h-4 flex items-center justify-center rounded
                                            text-gray-500 dark:text-gray-400
                                            hover:text-gray-900 dark:hover:text-white
                                            hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors"
                                    >
                                        <Cancel01Icon size={10} strokeWidth={2.5} />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                    {fileNotice && (
                        <div className="px-3 pt-2 text-xs text-amber-600 dark:text-amber-400">
                            {fileNotice}
                        </div>
                    )}
                    {voiceNotice && (
                        <div className="px-3 pt-2 text-xs text-amber-600 dark:text-amber-400">
                            {voiceNotice}
                        </div>
                    )}
                    <textarea
                        ref={inputRef}
                        rows={1}
                        value={text}
                        readOnly={dictating}
                        onChange={onText}
                        onKeyDown={onKeyDown}
                        onClick={(event) => {
                            const slashed = readSlash(event.target.value, event.target.selectionStart);
                            setSlash(slashed);
                            setMention(slashed ? null : readMention(event.target.value, event.target.selectionStart));
                        }}
                        onBlur={() => {
                            setMention(null);
                            setSlash(null);
                        }}
                        onPaste={onPaste}
                        placeholder={startView
                            ? (homePlaceholder || t('home.placeholder'))
                            : (assistant.busy ? t('assistant.queuePlaceholder') : t('assistant.askAbout', { about: described.sentence }))}
                        className="block w-full min-h-[2.75rem] max-h-40 px-3.5 pt-2.5 pb-1 bg-transparent
                            resize-none outline-none
                            text-[13px] leading-relaxed text-gray-900 dark:text-white
                            placeholder:text-gray-400 dark:placeholder:text-gray-600"
                        onInput={(event) => {
                            event.target.style.height = 'auto';
                            event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`;
                        }}
                    />

                    <div className="flex items-center gap-1 pl-2 pr-2 pb-1.5">
                        {/* The standing state of the panel: what it will do
                            before asking, and where it is changed. */}
                        {shownSettings && (
                            <ApprovalMenu settings={shownSettings} onChange={changeMode} runPolicy={assistant.runPolicy} />
                        )}

                        {/* Anything in the inventory can be named in a message.
                            The same thing typing `@` does, for a pointer. */}
                        <Tooltip label={t('skills.tag')} hint="/" placement="top">
                            <button
                                type="button"
                                aria-label={t('skills.tag')}
                                onClick={openSlash}
                                className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full
                                    text-sm font-semibold transition-colors
                                    ${slash || mentions.some(entry => entry.kind === 'skill')
                                        ? 'bg-gray-100 dark:bg-surface-control text-gray-700 dark:text-gray-200'
                                        : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-surface-control '
                                            + 'hover:text-gray-700 dark:hover:text-gray-200'}`}
                            >
                                /
                            </button>
                        </Tooltip>
                        <Tooltip label={t('mentions.tag')} hint="@" placement="top">
                            <button
                                type="button"
                                aria-label={t('mentions.tag')}
                                onClick={openMentions}
                                className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full
                                    text-sm font-semibold transition-colors
                                    ${mention || mentions.length > 0
                                        ? 'bg-gray-100 dark:bg-surface-control text-gray-700 dark:text-gray-200'
                                        : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-surface-control '
                                            + 'hover:text-gray-700 dark:hover:text-gray-200'}`}
                            >
                                @
                            </button>
                        </Tooltip>

                        {/* A file off the disk: code, logs, docs. Every agent
                            reads these, since they travel as words. */}
                        <input
                            ref={docRef}
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(event) => {
                                addDropped(Array.from(event.target.files || []));
                                event.target.value = '';
                            }}
                        />
                        <Tooltip label={t('assistant.attachFile')} placement="top">
                            <button
                                type="button"
                                aria-label={t('assistant.attachFile')}
                                onClick={() => docRef.current?.click()}
                                className={`w-7 h-7 shrink-0 flex items-center justify-center
                                    rounded-full transition-colors
                                    ${files.length > 0
                                        ? 'bg-gray-100 dark:bg-surface-control text-gray-700 dark:text-gray-200'
                                        : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-surface-control '
                                            + 'hover:text-gray-700 dark:hover:text-gray-200'}`}
                            >
                                <Attachment01Icon size={15} strokeWidth={2} />
                            </button>
                        </Tooltip>

                        {/* The picker, for the agents that can read a picture.
                            Paste and drop work without it; this is for the
                            file that is not already on the clipboard. */}
                        {canAttach && (
                            <>
                                <input
                                    ref={fileRef}
                                    type="file"
                                    accept={IMAGE_TYPES.join(',')}
                                    multiple
                                    className="hidden"
                                    onChange={(event) => {
                                        addImageFiles(Array.from(event.target.files || []));
                                        event.target.value = '';
                                    }}
                                />
                                <Tooltip label={t('assistant.attachImage')} placement="top">
                                    <button
                                        type="button"
                                        aria-label={t('assistant.attachImage')}
                                        onClick={() => fileRef.current?.click()}
                                        className="w-7 h-7 shrink-0 flex items-center justify-center
                                            rounded-full transition-colors
                                            text-gray-500 dark:text-gray-400
                                            hover:bg-gray-100 dark:hover:bg-surface-control
                                            hover:text-gray-700 dark:hover:text-gray-200"
                                    >
                                        <ImageAdd01Icon size={15} strokeWidth={2} />
                                    </button>
                                </Tooltip>
                            </>
                        )}

                        <div className="ml-auto flex items-center gap-1">
                            {/* How full the context is, beside the model it
                                describes. Not on the start screen, which has
                                no conversation to measure. */}
                            {!startView && (
                                <ContextRing
                                    context={assistant.context}
                                    provider={shownSettings?.provider}
                                    // The OpenAI-compatible runtimes take their
                                    // window from here; the agent CLIs report
                                    // their own and keep a plain ring.
                                    {...(WINDOW_PICKERS.has(shownSettings?.provider) ? {
                                        windowPick: Number(shownSettings?.contextWindow) || 0,
                                        onPickWindow: pickWindow,
                                    } : {})}
                                />
                            )}

                            <Usage
                                account={assistant.account}
                                costUsd={assistant.costUsd}
                                hasStoredKey={Boolean(settings?.hasApiKey)}
                            />

                            {shownSettings && (
                                <ModelMenu
                                    settings={shownSettings}
                                    catalogs={catalogs}
                                    providers={providers}
                                    loading={readingModels}
                                    onRefresh={refreshModels}
                                    onChange={changeModel}
                                    starred={startModel?.starred || null}
                                    onStar={starModel}
                                    accent={sliderAccent}
                                />
                            )}

                            {/* Speaking instead of typing, when switched on
                                in Settings. The words land in the box above,
                                to read over and send: as they are spoken,
                                with Parakeet. */}
                            {settings?.voiceInput && (
                                <DictationButton
                                    live={settings.voiceEngine === 'parakeet' || settings.voiceEngine === 'nemotron'}
                                    onText={addDictation}
                                    onNotice={setVoiceNotice}
                                />
                            )}

                            {/* Nothing to press until there is something to
                                send, so the button is absent rather than
                                disabled: a permanently greyed control is
                                just clutter with a hover state. */}
                            {(text.trim() || images.length > 0 || files.length > 0 || mentions.length > 0) && assistant.busy ? (
                                <Tooltip label={t('assistant.queue')} hint="Enter" placement="top">
                                    <button
                                        type="button"
                                        aria-label={t('assistant.queue')}
                                        onClick={submit}
                                        className="w-7 h-7 shrink-0 flex items-center justify-center
                                            rounded-full transition-all active:scale-95
                                            bg-gray-900 dark:bg-white
                                            text-white dark:text-black hover:opacity-90"
                                    >
                                        <ArrowUp01Icon size={15} strokeWidth={2.5} />
                                    </button>
                                </Tooltip>
                            ) : null}
                            {assistant.busy ? (
                                <Tooltip label={t('assistant.stop')} placement="top">
                                    <button
                                        type="button"
                                        aria-label={t('assistant.stop')}
                                        onClick={assistant.interrupt}
                                        className="w-7 h-7 shrink-0 flex items-center justify-center
                                            rounded-full transition-colors
                                            bg-gray-100 dark:bg-surface-control
                                            text-gray-600 dark:text-gray-300
                                            hover:bg-gray-200 dark:hover:bg-surface-hover"
                                    >
                                        <StopCircleIcon size={15} strokeWidth={2} />
                                    </button>
                                </Tooltip>
                            ) : (text.trim() || images.length > 0 || files.length > 0 || mentions.length > 0) ? (
                                <Tooltip label={t('assistant.send')} hint="Enter" placement="top">
                                    <button
                                        type="button"
                                        aria-label={t('assistant.send')}
                                        onClick={submit}
                                        className="w-7 h-7 shrink-0 flex items-center justify-center
                                            rounded-full transition-all active:scale-95
                                            bg-gray-900 dark:bg-white
                                            text-white dark:text-black hover:opacity-90"
                                    >
                                        <ArrowUp01Icon size={15} strokeWidth={2.5} />
                                    </button>
                                </Tooltip>
                            ) : null}
                        </div>
                    </div>
                </div>
                </div>
            </div>
            )}
        </div>
    );
}
