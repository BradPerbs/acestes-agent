import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import {
    ArrowDown01Icon,
    ArrowRight01Icon,
    BotIcon,
    BrainIcon,
    BubbleChatAddIcon,
    Calendar03Icon,
    Cancel01Icon,
    Delete02Icon,
    File01Icon,
    FlashIcon,
    KanbanIcon,
    Key01Icon,
    Layers01Icon,
    MoreHorizontalIcon,
    PencilEdit02Icon,
    PinIcon,
    PinOffIcon,
    PlugSocketIcon,
    PlusSignIcon,
    Route02Icon,
    ScrollIcon,
    Search01Icon,
    ServerStack03Icon,
    SlidersHorizontalIcon,
    SourceCodeIcon,
    TimelineIcon,
    UserGroupIcon,
} from 'hugeicons-react';
import { setSidebar, slideSidebar } from '../lib/panelMotion';
import { APP_GUTTER, SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../lib/layout';
import { agentInk, hasHue } from '../lib/agent-colors';
import { agentLook } from '../lib/agent-look';
import { formatBotTime } from '../lib/format';
import { cubicBezier, prefersReducedMotion, seconds } from '../lib/motion';
import AgentMark from './assistant/AgentMark';
import GroupAvatar from './assistant/GroupAvatar';
import PanelMenu from './assistant/PanelMenu';
import { Ring, WaitingMark } from './assistant/WorkingIndicator';
import SidebarFooter from './SidebarFooter';
import MarqueeText from './ui/MarqueeText';
import Tooltip from './ui/Tooltip';
import { useT } from '../i18n';

/** No chat waiting to be looked at: one set, so a list with none is not a new prop each render. */
const NONE_FINISHED = new Set();

/**
 * The two-column sidebar down the left of the shell:
 *
 * - A narrow icon rail on the far left holding the active agent selector,
 *   direct links into the agent's inventory (with a More menu for the rest),
 *   and the app-level controls (Settings, Usage, Updates) anchored at the foot.
 * - The resizable conversations column beside it, showing the active agent's
 *   name, quick search, New conversation, and pinned/recent/older chats.
 */

/**
 * The sidebar has no card or solid background of its own. It stands on the
 * window's ground (`.app-ground` in input.css), and everything in it is a
 * translucent fill on that ground: a whisper on hover, a little more for the
 * active item. In dark mode the fills are the ramp's control step, so they
 * keep the theme's hue rather than going grey.
 */
const ACTIVE = 'bg-gray-900/[0.07] dark:bg-surface-control/85 text-gray-900 dark:text-white';
const HOVER = 'hover:bg-gray-900/[0.04] dark:hover:bg-surface-control/50';
const IDLE = `text-gray-600 dark:text-gray-400 ${HOVER} hover:text-gray-900 dark:hover:text-gray-200`;

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25';

/** Nothing loaded yet: the column's list before its first read. */
const NO_LIST = { recent: [], older: [], olderCount: 0, olderOpen: false, hasMore: false, loadingOlder: false };

/**
 * How tall the fade at the foot of the list is, in pixels, while there is more
 * of the list below it. It gives way as the end is scrolled into view, so the
 * last chat is never left half see-through with nothing under it.
 */
const LIST_FADE = 72;

/** The width the sidebar was last dragged to, kept across launches. */
const WIDTH_KEY = 'sidebar.width';

/** How far one arrow key moves the column's edge. */
const WIDTH_STEP = 16;

/** Primary inventory icons shown above the rail divider. */
const PRIMARY_INVENTORY = [
    { page: 'overview', labelKey: 'nav.overview', Icon: Layers01Icon },
    { page: 'hosts', labelKey: 'nav.hosts', Icon: ServerStack03Icon },
    { page: 'jobs', labelKey: 'nav.jobs', Icon: KanbanIcon },
    { page: 'mcp', labelKey: 'nav.mcp', Icon: PlugSocketIcon },
];

/** Inventory pages tucked into the rail's More popover. */
const MORE_INVENTORY = [
    { page: 'keychain', labelKey: 'nav.keychain', Icon: Key01Icon },
    { page: 'snippets', labelKey: 'nav.snippets', Icon: FlashIcon },
    { page: 'proxies', labelKey: 'nav.proxies', Icon: Route02Icon },
    { page: 'runs', labelKey: 'nav.runs', Icon: TimelineIcon },
    { page: 'logs', labelKey: 'nav.logs', Icon: ScrollIcon },
];

const MORE_INVENTORY_SET = new Set(MORE_INVENTORY.map((item) => item.page));

/** Secondary agent-scoped icons shown below the rail divider. */
const SECONDARY_INVENTORY = [
    { page: 'memory', labelKey: 'nav.memory', Icon: BrainIcon },
    { page: 'files', labelKey: 'nav.files', Icon: File01Icon },
    { page: 'agent-settings', labelKey: 'nav.agentSettings', Icon: SlidersHorizontalIcon },
];

const clampWidth = (width) => Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));

function storedWidth() {
    try {
        const stored = Number(window.localStorage.getItem(WIDTH_KEY));
        return stored > 0 ? clampWidth(stored) : SIDEBAR_DEFAULT_WIDTH;
    } catch {
        return SIDEBAR_DEFAULT_WIDTH;
    }
}

/**
 * The sidebar's right edge, which can be dragged to make it wider or narrower.
 *
 * It sits in the gutter between the sidebar and the content panel, so it takes
 * no room from either, and draws the same grip the split panes do: nothing
 * until the pointer finds it, then a short bar. Double-click, or Enter, puts
 * the column back to its default width; the arrow keys move it a step.
 */
function SidebarEdge({ navRef, width, onWidth }) {
    const t = useT();
    const drag = useRef(null);
    const [dragging, setDragging] = useState(false);

    useEffect(() => () => document.body.classList.remove('pane-resizing-x'), []);

    const handlePointerDown = (event) => {
        const node = navRef.current;
        if (event.button !== 0 || !node) return;

        gsap.killTweensOf(node);
        setSidebar(node, true, width);

        drag.current = { origin: event.clientX, from: width, live: width };
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        document.body.classList.add('pane-resizing-x');
    };

    const handlePointerMove = (event) => {
        const live = drag.current;
        if (!live) return;
        const next = clampWidth(live.from + event.clientX - live.origin);
        if (next === live.live) return;
        live.live = next;
        setSidebar(navRef.current, true, next);
    };

    const endDrag = (event) => {
        const live = drag.current;
        if (!live) return;
        drag.current = null;
        setDragging(false);
        document.body.classList.remove('pane-resizing-x');
        try {
            event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
            // The capture is already gone; nothing left to release.
        }
        onWidth(live.live);
    };

    /** A width chosen in one go rather than dragged to, eased there. */
    const settle = (next) => {
        const target = clampWidth(next);
        if (target === width) return;
        slideSidebar(navRef.current, true, target);
        onWidth(target);
    };

    const handleKeyDown = (event) => {
        const moves = {
            ArrowLeft: width - WIDTH_STEP,
            ArrowRight: width + WIDTH_STEP,
            Home: SIDEBAR_MIN_WIDTH,
            End: SIDEBAR_MAX_WIDTH,
            Enter: SIDEBAR_DEFAULT_WIDTH,
            ' ': SIDEBAR_DEFAULT_WIDTH,
        };
        if (!(event.key in moves)) return;
        event.preventDefault();
        settle(moves[event.key]);
    };

    return (
        <div className="relative shrink-0 w-0 z-20">
            <div
                role="separator"
                aria-orientation="vertical"
                aria-controls="sidebar"
                aria-label={t('sidebar.resize')}
                aria-valuenow={width}
                aria-valuemin={SIDEBAR_MIN_WIDTH}
                aria-valuemax={SIDEBAR_MAX_WIDTH}
                tabIndex={0}
                data-dragging={dragging ? 'true' : 'false'}
                className="pane-divider pane-divider-x absolute inset-y-0"
                style={{ left: -APP_GUTTER, width: APP_GUTTER }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onLostPointerCapture={endDrag}
                onDoubleClick={() => settle(SIDEBAR_DEFAULT_WIDTH)}
                onKeyDown={handleKeyDown}
            >
                <span className="pane-grip" aria-hidden="true" />
            </div>
        </div>
    );
}

/** One icon-only button in the left rail, with a tooltip to its right. */
function RailButton({ label, icon, active, onClick }) {
    return (
        <Tooltip label={label} placement="right">
            <button
                type="button"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={onClick}
                className={`nav-item group/rail w-9 h-9 rounded-xl flex items-center justify-center
                    transition-colors ${FOCUS} ${active ? ACTIVE : IDLE}`}
            >
                <span className={`shrink-0 flex transition-colors
                    ${active
                        ? 'agent-accent'
                        : 'text-gray-500 dark:text-neutral-400 group-hover/rail:text-gray-900 dark:group-hover/rail:text-white'}`}>
                    {icon}
                </span>
            </button>
        </Tooltip>
    );
}

/** The house curve, for the pill settling into place rather than stopping. */
const EASE_SOFT = cubicBezier(0.16, 1, 0.3, 1);
const EASE_OUT = cubicBezier(0, 0, 0.58, 1);

/** The magnifier button's size, which is the pill's size before it grows. */
const PILL_START = 28;

/** No bot threads loaded yet: one object so a memoised sidebar keeps prop identity. */
const NO_BOT_THREADS = {};

/**
 * The top row of the sidebar column: in Coding mode, the active agent's name
 * (which opens the agent switcher), the mode toggle to switch between Coding
 * and Bots modes, and the quick search trigger. In Bots mode, a plain "Bots"
 * heading, a New bot button, the mode toggle back to Coding mode, and search.
 */
function ConversationsHeader({
    mode,
    onToggleMode,
    onNewBot,
    onNewGroup,
    canCreateGroup = false,
    agentName,
    agentSections,
    open,
    onOpen,
    onClose,
    query,
    onQuery,
    onSubmit,
}) {
    const t = useT();
    const isBots = mode === 'bots';
    const rowRef = useRef(null);
    const titleRef = useRef(null);
    const actionsRef = useRef(null);
    const magnifierRef = useRef(null);
    const pillRef = useRef(null);
    const insideRef = useRef(null);
    const inputRef = useRef(null);
    const timeline = useRef(null);
    const shown = useRef(open);

    useLayoutEffect(() => {
        const row = rowRef.current;
        const pill = pillRef.current;
        if (!row || !pill) return;

        const magnifierLeft = () => (magnifierRef.current
            ? magnifierRef.current.getBoundingClientRect().left - row.getBoundingClientRect().left
            : 0);

        if (shown.current === open && !timeline.current) {
            gsap.set(pill, open
                ? { visibility: 'visible', left: 0, width: '100%' }
                : { visibility: 'hidden', left: magnifierLeft(), width: PILL_START });
            gsap.set(insideRef.current, { opacity: open ? 1 : 0 });
            gsap.set([titleRef.current, actionsRef.current, magnifierRef.current], { opacity: open ? 0 : 1, x: 0, scale: 1 });
            return;
        }
        shown.current = open;

        timeline.current?.kill();
        const from = magnifierLeft();
        const full = row.clientWidth;
        const tl = gsap.timeline({ defaults: { overwrite: 'auto' } });
        timeline.current = tl;

        if (open) {
            tl.set(pill, { visibility: 'visible' }, 0);
            tl.set(magnifierRef.current, { opacity: 0 }, 0);
            tl.to(titleRef.current, { opacity: 0, x: -8, duration: seconds(110), ease: EASE_OUT }, 0);
            tl.to(actionsRef.current, { opacity: 0, scale: 0.6, duration: seconds(100), ease: EASE_OUT }, 0);
            tl.fromTo(pill,
                { left: from, width: PILL_START },
                { left: 0, width: full, duration: seconds(240), ease: EASE_SOFT }, 0);
            tl.fromTo(insideRef.current,
                { opacity: 0, x: 6 },
                { opacity: 1, x: 0, duration: seconds(140), ease: EASE_OUT }, 0.07);
            tl.call(() => inputRef.current?.focus({ preventScroll: true }), null, 0.05);
            tl.set(pill, { width: '100%' });
        } else {
            tl.to(insideRef.current, { opacity: 0, x: 6, duration: seconds(80), ease: EASE_OUT }, 0);
            tl.to(pill, { left: from, width: PILL_START, duration: seconds(200), ease: EASE_SOFT }, 0.02);
            tl.to(actionsRef.current, { opacity: 1, scale: 1, duration: seconds(140), ease: EASE_SOFT }, 0.08);
            tl.to(titleRef.current, { opacity: 1, x: 0, duration: seconds(160), ease: EASE_SOFT }, 0.06);
            tl.set(magnifierRef.current, { opacity: 1 });
            tl.set(pill, { visibility: 'hidden' });
        }

        return () => {
            if (timeline.current === tl) {
                tl.progress(1);
                timeline.current = null;
            }
        };
    }, [open]);

    const searchLabel = isBots ? t('sidebar.findBot') : t('conversations.quickSearch');
    const searchPlaceholder = isBots ? t('sidebar.findBotPlaceholder') : t('conversations.quickSearchPlaceholder');
    const modeLabel = isBots ? t('sidebar.switchToCoding') : t('sidebar.switchToBots');
    const modeHint = isBots ? t('sidebar.codingModeHint') : t('sidebar.botsModeHint');

    return (
        <div ref={rowRef} className="relative mx-1 h-9 shrink-0">
            <div className={`absolute inset-0 flex items-center gap-0.5 ${open ? 'pointer-events-none' : ''}`}>
                <div ref={titleRef} className="flex-1 min-w-0">
                    {isBots ? (
                        <span className="block truncate px-1.5 text-[15px] leading-5 font-semibold tracking-[-0.015em]
                            text-gray-900 dark:text-white select-none">
                            {t('sidebar.botsTitle')}
                        </span>
                    ) : (
                        <PanelMenu
                            portal
                            menuClassName="w-64"
                            sections={agentSections}
                            trigger={({ open: menuOpen, toggle }) => (
                                <button
                                    type="button"
                                    tabIndex={open ? -1 : 0}
                                    aria-haspopup="menu"
                                    aria-expanded={menuOpen}
                                    onClick={toggle}
                                    className={`group/heading max-w-full inline-flex items-center gap-1 px-1.5 h-8 rounded-lg
                                        text-left transition-colors ${FOCUS} ${menuOpen ? ACTIVE : HOVER}`}
                                >
                                    <span className="truncate text-[15px] leading-5 font-semibold tracking-[-0.015em]
                                        text-gray-900 dark:text-white">
                                        {agentName}
                                    </span>
                                    <ArrowDown01Icon
                                        size={13}
                                        strokeWidth={2}
                                        className="shrink-0 transition-colors text-gray-400 dark:text-neutral-500
                                            group-hover/heading:text-gray-700 dark:group-hover/heading:text-gray-300"
                                    />
                                </button>
                            )}
                        />
                    )}
                </div>

                <div ref={actionsRef} className="shrink-0 flex items-center gap-0.5">
                    {isBots && onNewGroup && (
                        <Tooltip
                            label={t('sidebar.newGroup')}
                            hint={!canCreateGroup ? t('groups.needMoreBots') : undefined}
                            placement="bottom"
                            enabled={!open}
                        >
                            <button
                                type="button"
                                tabIndex={open ? -1 : 0}
                                aria-label={t('sidebar.newGroup')}
                                onClick={onNewGroup}
                                className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full transition-colors ${FOCUS}
                                    text-gray-500 dark:text-gray-400
                                    hover:bg-gray-900/[0.06] hover:text-gray-900
                                    dark:hover:bg-surface-control/80 dark:hover:text-white`}
                            >
                                <UserGroupIcon size={15} strokeWidth={1.85} />
                            </button>
                        </Tooltip>
                    )}

                    {isBots && (
                        <Tooltip label={t('sidebar.newBot')} placement="bottom" enabled={!open}>
                            <button
                                type="button"
                                tabIndex={open ? -1 : 0}
                                aria-label={t('sidebar.newBot')}
                                onClick={onNewBot}
                                className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full transition-colors ${FOCUS}
                                    text-gray-500 dark:text-gray-400
                                    hover:bg-gray-900/[0.06] hover:text-gray-900
                                    dark:hover:bg-surface-control/80 dark:hover:text-white`}
                            >
                                <PlusSignIcon size={15} strokeWidth={2} />
                            </button>
                        </Tooltip>
                    )}

                    <Tooltip label={modeLabel} hint={modeHint} placement="bottom" enabled={!open}>
                        <button
                            type="button"
                            tabIndex={open ? -1 : 0}
                            aria-label={modeLabel}
                            aria-pressed={isBots}
                            onClick={onToggleMode}
                            className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full transition-colors ${FOCUS}
                                text-gray-500 dark:text-gray-400
                                hover:bg-gray-900/[0.06] hover:text-gray-900
                                dark:hover:bg-surface-control/80 dark:hover:text-white`}
                        >
                            {isBots
                                ? <SourceCodeIcon size={15} strokeWidth={1.85} />
                                : <BotIcon size={15} strokeWidth={1.85} />}
                        </button>
                    </Tooltip>
                </div>

                <Tooltip label={searchLabel} placement="bottom" enabled={!open}>
                    <button
                        ref={magnifierRef}
                        type="button"
                        tabIndex={open ? -1 : 0}
                        aria-label={searchLabel}
                        onClick={onOpen}
                        className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full transition-colors ${FOCUS}
                            text-gray-500 dark:text-gray-400
                            hover:bg-gray-900/[0.06] hover:text-gray-900
                            dark:hover:bg-surface-control/80 dark:hover:text-white`}
                    >
                        <Search01Icon size={15} strokeWidth={2} />
                    </button>
                </Tooltip>
            </div>

            <div
                ref={pillRef}
                className="absolute top-1/2 -translate-y-1/2 h-7 rounded-full overflow-hidden
                    bg-gray-900/[0.06] dark:bg-surface-control/80
                    focus-within:bg-gray-900/[0.05] dark:focus-within:bg-surface-control/60
                    transition-colors"
                style={{ visibility: 'hidden', width: PILL_START }}
            >
                <Search01Icon
                    size={15}
                    strokeWidth={2}
                    className="absolute left-[6.5px] top-1/2 -translate-y-1/2 pointer-events-none
                        text-gray-500 dark:text-gray-400"
                />
                <div ref={insideRef} className="absolute inset-0 pl-7 pr-7">
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(event) => onQuery(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') { event.preventDefault(); onClose(); }
                            if (event.key === 'Enter') { event.preventDefault(); onSubmit(); }
                        }}
                        tabIndex={open ? 0 : -1}
                        placeholder={searchPlaceholder}
                        aria-label={searchLabel}
                        spellCheck={false}
                        autoComplete="off"
                        className="w-full h-full bg-transparent text-[13px] font-medium normal-case tracking-normal
                            outline-none border-0 p-0 m-0 shadow-none appearance-none
                            text-gray-900 dark:text-white caret-gray-900 dark:caret-white
                            placeholder:text-gray-500 dark:placeholder:text-neutral-400 placeholder:font-normal"
                    />
                    <button
                        type="button"
                        tabIndex={open ? 0 : -1}
                        aria-label={t('common.close')}
                        title={t('common.close')}
                        onClick={onClose}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full
                            flex items-center justify-center transition-colors
                            text-gray-400 dark:text-neutral-500
                            hover:bg-gray-900/[0.08] hover:text-gray-900 dark:hover:bg-white/[0.1] dark:hover:text-white"
                    >
                        <Cancel01Icon size={11} strokeWidth={2.5} />
                    </button>
                </div>
            </div>
        </div>
    );
}

/** One bot in Bots mode: avatar, name, timestamp, last message preview, and edit/delete on hover. */
function BotRow({ bot, thread, active, finished, onOpen, onEdit, onDelete, canDelete }) {
    const t = useT();
    const preview = thread?.preview || bot.description || t('sidebar.botNoMessages');
    const mutedPreview = !thread?.preview && !bot.description;
    const timestamp = thread?.updatedAt ? formatBotTime(thread.updatedAt) : '';

    return (
        <div className="relative group/bot">
            <button
                type="button"
                onClick={onOpen}
                className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-[12px] text-left
                    transition-colors ${FOCUS} ${active ? ACTIVE : IDLE}`}
            >
                <span className="shrink-0 flex items-center justify-center">
                    <AgentMark size={34} look={bot} />
                </span>

                <span className="flex-1 min-w-0 flex flex-col">
                    <span className={`flex items-center justify-between gap-2 min-w-0
                        ${canDelete ? 'group-hover/bot:pr-11 group-focus-within/bot:pr-11' : 'group-hover/bot:pr-6 group-focus-within/bot:pr-6'}`}>
                        <span className={`truncate text-[13px] font-semibold leading-[18px]
                            ${active ? 'text-gray-900 dark:text-white' : 'text-gray-800 dark:text-gray-100'}`}>
                            {bot.name}
                        </span>
                        {timestamp && (
                            <span className="shrink-0 text-[11px] leading-4 tabular-nums
                                text-gray-400 dark:text-neutral-500
                                group-hover/bot:hidden group-focus-within/bot:hidden">
                                {timestamp}
                            </span>
                        )}
                    </span>

                    <span className="flex items-center justify-between gap-1.5 min-w-0 mt-0.5">
                        <span className={`truncate text-[12px] leading-4
                            ${mutedPreview
                                ? 'text-gray-400 dark:text-neutral-500'
                                : 'text-gray-500 dark:text-neutral-400'}`}>
                            {preview}
                        </span>

                        {thread?.waiting ? (
                            <span
                                aria-label={t('titleBar.waiting')}
                                title={t('titleBar.waiting')}
                                className="shrink-0 w-3 h-3 flex items-center justify-center"
                            >
                                <WaitingMark />
                            </span>
                        ) : thread?.busy ? (
                            <span
                                aria-hidden="true"
                                className="shrink-0 w-3 h-3 flex items-center justify-center"
                            >
                                <Ring />
                            </span>
                        ) : finished ? (
                            <span
                                aria-label={t('titleBar.finished')}
                                title={t('titleBar.finished')}
                                className="shrink-0 w-3 h-3 flex items-center justify-center"
                            >
                                <span className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
                            </span>
                        ) : null}
                    </span>
                </span>
            </button>

            <div className="absolute right-1.5 top-2 hidden group-hover/bot:flex group-focus-within/bot:flex items-center gap-0.5">
                <button
                    type="button"
                    aria-label={t('agents.editNamed', { name: bot.name })}
                    title={t('agents.editNamed', { name: bot.name })}
                    onClick={onEdit}
                    className="w-5 h-5 rounded-md flex items-center justify-center transition-colors
                        text-gray-400 dark:text-neutral-500
                        hover:text-gray-900 dark:hover:text-white
                        focus-visible:text-gray-900 dark:focus-visible:text-white"
                >
                    <PencilEdit02Icon size={12} strokeWidth={1.6} />
                </button>
                {canDelete && (
                    <button
                        type="button"
                        aria-label={t('common.deleteNamed', { name: bot.name })}
                        title={t('common.deleteNamed', { name: bot.name })}
                        onClick={onDelete}
                        className="w-5 h-5 rounded-md flex items-center justify-center transition-colors
                            text-gray-400 dark:text-neutral-500
                            hover:text-red-500 dark:hover:text-red-400
                            focus-visible:text-red-500 dark:focus-visible:text-red-400"
                    >
                        <Delete02Icon size={12} strokeWidth={1.6} />
                    </button>
                )}
            </div>
        </div>
    );
}

/** One multi-bot group chat in Bots mode: stacked avatar, name, preview, and edit/delete on hover. */
function GroupRow({ group, members, thread, active, finished, onOpen, onEdit, onDelete }) {
    const t = useT();
    const fallbackMembers = members.map(m => m.name).join(', ');
    const preview = thread?.preview || fallbackMembers || t('sidebar.botNoMessages');
    const mutedPreview = !thread?.preview;
    const timestamp = (thread?.updatedAt || group.updatedAt) ? formatBotTime(thread?.updatedAt || group.updatedAt) : '';

    return (
        <div className="relative group/bot">
            <button
                type="button"
                onClick={onOpen}
                className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-[12px] text-left
                    transition-colors ${FOCUS} ${active ? ACTIVE : IDLE}`}
            >
                <span className="shrink-0 flex items-center justify-center">
                    <GroupAvatar members={members} size={34} />
                </span>

                <span className="flex-1 min-w-0 flex flex-col">
                    <span className="flex items-center justify-between gap-2 min-w-0 group-hover/bot:pr-11 group-focus-within/bot:pr-11">
                        <span className={`truncate text-[13px] font-semibold leading-[18px]
                            ${active ? 'text-gray-900 dark:text-white' : 'text-gray-800 dark:text-gray-100'}`}>
                            {group.name}
                        </span>
                        {timestamp && (
                            <span className="shrink-0 text-[11px] leading-4 tabular-nums
                                text-gray-400 dark:text-neutral-500
                                group-hover/bot:hidden group-focus-within/bot:hidden">
                                {timestamp}
                            </span>
                        )}
                    </span>

                    <span className="flex items-center justify-between gap-1.5 min-w-0 mt-0.5">
                        <span className={`truncate text-[12px] leading-4
                            ${mutedPreview
                                ? 'text-gray-400 dark:text-neutral-500'
                                : 'text-gray-500 dark:text-neutral-400'}`}>
                            {preview}
                        </span>

                        {thread?.waiting ? (
                            <span
                                aria-label={t('titleBar.waiting')}
                                title={t('titleBar.waiting')}
                                className="shrink-0 w-3 h-3 flex items-center justify-center"
                            >
                                <WaitingMark />
                            </span>
                        ) : thread?.busy ? (
                            <span aria-hidden="true" className="shrink-0 w-3 h-3 flex items-center justify-center">
                                <Ring />
                            </span>
                        ) : finished ? (
                            <span
                                aria-label={t('titleBar.finished')}
                                title={t('titleBar.finished')}
                                className="shrink-0 w-3 h-3 flex items-center justify-center"
                            >
                                <span className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
                            </span>
                        ) : null}
                    </span>
                </span>
            </button>

            <div className="absolute right-1.5 top-2 hidden group-hover/bot:flex group-focus-within/bot:flex items-center gap-0.5">
                <button
                    type="button"
                    aria-label={t('groups.editNamed', { name: group.name })}
                    title={t('groups.editNamed', { name: group.name })}
                    onClick={onEdit}
                    className="w-5 h-5 rounded-md flex items-center justify-center transition-colors
                        text-gray-400 dark:text-neutral-500
                        hover:text-gray-900 dark:hover:text-white
                        focus-visible:text-gray-900 dark:focus-visible:text-white"
                >
                    <PencilEdit02Icon size={12} strokeWidth={1.6} />
                </button>
                <button
                    type="button"
                    aria-label={t('common.deleteNamed', { name: group.name })}
                    title={t('common.deleteNamed', { name: group.name })}
                    onClick={onDelete}
                    className="w-5 h-5 rounded-md flex items-center justify-center transition-colors
                        text-gray-400 dark:text-neutral-500
                        hover:text-red-500 dark:hover:text-red-400
                        focus-visible:text-red-500 dark:focus-visible:text-red-400"
                >
                    <Delete02Icon size={12} strokeWidth={1.6} />
                </button>
            </div>
        </div>
    );
}

/** One chat in the list: flush-left title, right-side status indicator, pin and delete on hover. */
function ConversationRow({ conversation, active, finished, onOpen, onDelete, onPin, deleteLabel }) {
    const t = useT();
    const title = conversation.title || t('assistant.newConversation');
    const pinLabel = conversation.pinned ? t('conversations.unpin') : t('conversations.pin');
    const [hovered, setHovered] = useState(false);
    const rowRef = useRef(null);

    useEffect(() => {
        if (rowRef.current?.matches(':hover')) setHovered(true);
    }, []);

    return (
        <div
            ref={rowRef}
            className="relative group/row"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setHovered(true)}
            onBlur={() => setHovered(false)}
        >
            <button
                type="button"
                onClick={onOpen}
                title={prefersReducedMotion() ? title : undefined}
                className={`w-full flex items-center gap-2 pl-2.5 h-8 rounded-[10px] text-left text-[13px]
                    transition-colors ${FOCUS}
                    ${conversation.pinned ? 'pr-8' : 'pr-2.5'} group-hover/row:pr-14 group-focus-within/row:pr-14
                    ${active ? ACTIVE : IDLE}`}
            >
                <MarqueeText text={title} playing={hovered} />

                {conversation.device && (
                    <span
                        title={t('assistant.runsOn', { device: conversation.device })}
                        className="shrink-0 max-w-[5.5rem] truncate text-[11px] text-gray-400 dark:text-gray-500
                            group-hover/row:hidden group-focus-within/row:hidden"
                    >
                        {conversation.device}
                    </span>
                )}

                {conversation.waiting ? (
                    <span
                        aria-label={t('titleBar.waiting')}
                        title={t('titleBar.waiting')}
                        className="shrink-0 w-3 h-3 flex items-center justify-center
                            group-hover/row:hidden group-focus-within/row:hidden"
                    >
                        <WaitingMark />
                    </span>
                ) : conversation.busy ? (
                    <span
                        aria-hidden="true"
                        className="shrink-0 w-3 h-3 flex items-center justify-center
                            group-hover/row:hidden group-focus-within/row:hidden"
                    >
                        <Ring />
                    </span>
                ) : finished ? (
                    <span
                        aria-label={t('titleBar.finished')}
                        title={t('titleBar.finished')}
                        className="shrink-0 w-3 h-3 flex items-center justify-center
                            group-hover/row:hidden group-focus-within/row:hidden"
                    >
                        <span className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
                    </span>
                ) : null}
            </button>

            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                <button
                    type="button"
                    aria-label={pinLabel}
                    aria-pressed={Boolean(conversation.pinned)}
                    title={pinLabel}
                    onClick={onPin}
                    className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors
                        focus-visible:opacity-100
                        text-gray-400 dark:text-neutral-500
                        hover:text-gray-900 dark:hover:text-white
                        focus-visible:text-gray-900 dark:focus-visible:text-white
                        ${conversation.pinned ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-100'}`}
                >
                    {conversation.pinned ? (
                        <>
                            <PinIcon size={13} strokeWidth={1.75} className="group-hover/row:hidden" />
                            <PinOffIcon size={13} strokeWidth={1.5} className="hidden group-hover/row:block" />
                        </>
                    ) : (
                        <PinIcon size={13} strokeWidth={1.5} />
                    )}
                </button>
                <button
                    type="button"
                    aria-label={deleteLabel}
                    onClick={onDelete}
                    className="w-6 h-6 rounded-md hidden group-hover/row:flex group-focus-within/row:flex
                        items-center justify-center transition-colors
                        text-gray-400 dark:text-neutral-500
                        hover:text-red-500 dark:hover:text-red-400
                        focus-visible:text-red-500 dark:focus-visible:text-red-400"
                >
                    <Delete02Icon size={13} strokeWidth={1.5} />
                </button>
            </div>
        </div>
    );
}

function Sidebar({
    mode = 'coding',
    onToggleMode,
    agents = [],
    activeAgent = null,
    activeBotId = '',
    botThreads = NO_BOT_THREADS,
    onOpenBot,
    groups = [],
    activeGroupId = '',
    groupThreads = NO_BOT_THREADS,
    onOpenGroup,
    onNewGroup,
    onEditGroup,
    onDeleteGroup,
    onSelectAgent,
    onNewAgent,
    onRenameAgent,
    onDeleteAgent,
    activeNav,
    onNavChange,
    /** Out of a page that took the main area (Usage), to wherever it was opened from. */
    onNavBack,
    collapsed,
    /** The agent's chats as useSidebarConversations keeps them: recent, and older on demand. */
    conversationList = NO_LIST,
    activeConversationId = '',
    finishedConversationIds = NONE_FINISHED,
    onOpenConversation,
    onNewConversation,
    onDeleteConversation,
    onPinConversation,
    onNewConversationWith,
}) {
    const t = useT();
    const isBots = mode === 'bots';

    const navRef = useRef(null);
    const shown = useRef(!collapsed);

    const [width, setWidth] = useState(storedWidth);
    const widthRef = useRef(width);
    widthRef.current = width;

    const commitWidth = useCallback((next) => {
        setWidth(next);
        try { window.localStorage.setItem(WIDTH_KEY, String(next)); } catch { /* no storage */ }
    }, []);

    useLayoutEffect(() => {
        const node = navRef.current;
        if (!node) return;

        const open = !collapsed;
        if (shown.current === open) {
            setSidebar(node, open, widthRef.current);
            return;
        }
        shown.current = open;
        slideSidebar(node, open, widthRef.current);
    }, [collapsed]);

    const listRef = useRef(null);
    const updateFade = useCallback(() => {
        const list = listRef.current;
        if (!list) return;
        const below = list.scrollHeight - list.clientHeight - list.scrollTop;
        list.style.setProperty('--list-fade', `${Math.max(0, Math.min(LIST_FADE, Math.round(below)))}px`);
    }, []);

    useLayoutEffect(updateFade);

    useEffect(() => {
        const list = listRef.current;
        if (!list || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(updateFade);
        observer.observe(list);
        return () => observer.disconnect();
    }, [updateFade]);

    const agentSections = useMemo(() => [
        {
            heading: t('agents.heading'),
            value: activeAgent?.id || '',
            onChange: (id) => onSelectAgent?.(id),
            options: agents.map(agent => ({
                value: agent.id,
                label: agent.name,
                hint: agent.description || undefined,
                icon: <AgentMark size={14} look={agent} />,
                actions: [
                    {
                        key: 'chat',
                        label: t('agents.chatWith', { name: agent.name }),
                        icon: <BubbleChatAddIcon size={14} strokeWidth={1.6} />,
                        onClick: () => onNewConversationWith?.(agent.id),
                    },
                    {
                        key: 'edit',
                        label: t('agents.editNamed', { name: agent.name }),
                        icon: <PencilEdit02Icon size={13} strokeWidth={1.6} />,
                        onClick: () => onRenameAgent?.(agent.id),
                    },
                ],
                onRemove: agents.length > 1 ? () => onDeleteAgent?.(agent.id) : undefined,
            })),
        },
        {
            value: '',
            onChange: () => onNewAgent?.(),
            options: [
                { value: 'new', label: t('agents.new'), icon: <PlusSignIcon size={14} strokeWidth={2} /> },
            ],
        },
    ], [agents, activeAgent, onSelectAgent, onNewAgent, onRenameAgent, onDeleteAgent, onNewConversationWith, t]);

    const moreInventorySections = useMemo(() => [
        {
            heading: t('nav.inventory'),
            value: MORE_INVENTORY_SET.has(activeNav) ? activeNav : '',
            onChange: (page) => onNavChange(page),
            options: MORE_INVENTORY.map(({ page, labelKey, Icon }) => ({
                value: page,
                label: t(labelKey),
                icon: <Icon size={15} strokeWidth={1.7} />,
            })),
        },
    ], [activeNav, onNavChange, t]);

    const moreInventoryActive = MORE_INVENTORY_SET.has(activeNav);

    const [searchOpen, setSearchOpen] = useState(false);
    const [query, setQuery] = useState('');

    useEffect(() => {
        if (!searchOpen) setQuery('');
    }, [searchOpen]);

    useEffect(() => {
        setSearchOpen(false);
        setQuery('');
    }, [mode]);

    const needle = query.trim().toLowerCase();
    const matches = useCallback(
        conversation => !needle || (conversation.title || '').toLowerCase().includes(needle),
        [needle],
    );
    const pinnedRows = conversationList.recent.filter(entry => entry.pinned && matches(entry));
    const recentRows = conversationList.recent.filter(entry => !entry.pinned && matches(entry));
    const olderRows = conversationList.olderOpen ? conversationList.older.filter(matches) : [];
    const showOlder = conversationList.olderCount > 0;
    const nothing = pinnedRows.length + recentRows.length + olderRows.length === 0 && !showOlder;

    const agentById = useMemo(() => new Map(agents.map(a => [a.id, a])), [agents]);

    const inboxRows = useMemo(() => {
        const rows = [];
        agents.forEach((bot, index) => {
            const thread = botThreads[bot.id] || null;
            rows.push({
                kind: 'bot',
                key: `bot:${bot.id}`,
                bot,
                thread,
                sortTime: thread?.updatedAt || 0,
                order: index,
            });
        });
        (groups || []).forEach((group, index) => {
            const thread = groupThreads[group.id] || null;
            const members = (group.memberAgentIds || []).map(id => agentById.get(id)).filter(Boolean);
            rows.push({
                kind: 'group',
                key: `group:${group.id}`,
                group,
                members,
                thread,
                sortTime: thread?.updatedAt || group.updatedAt || 0,
                order: agents.length + index,
            });
        });
        rows.sort((a, b) => (b.sortTime - a.sortTime) || (a.order - b.order));
        if (!needle) return rows;
        return rows.filter((entry) => {
            if (entry.kind === 'bot') {
                return (entry.bot.name || '').toLowerCase().includes(needle)
                    || (entry.bot.description || '').toLowerCase().includes(needle)
                    || (entry.thread?.preview || '').toLowerCase().includes(needle);
            }
            return (entry.group.name || '').toLowerCase().includes(needle)
                || entry.members.some(m => (m.name || '').toLowerCase().includes(needle))
                || (entry.thread?.preview || '').toLowerCase().includes(needle);
        });
    }, [agents, botThreads, groups, groupThreads, agentById, needle]);

    const row = conversation => (
        <ConversationRow
            key={conversation.conversationId}
            conversation={conversation}
            active={conversation.conversationId === activeConversationId}
            finished={finishedConversationIds.has(conversation.conversationId)}
            onOpen={() => onOpenConversation?.(conversation.conversationId)}
            onDelete={() => onDeleteConversation?.(conversation.conversationId, conversation.title)}
            onPin={() => onPinConversation?.(conversation.conversationId, !conversation.pinned)}
            deleteLabel={t('common.deleteNamed', {
                name: conversation.title || t('assistant.newConversation'),
            })}
        />
    );

    const handleSearchSubmit = () => {
        if (!needle) return;
        if (isBots) {
            const first = inboxRows[0];
            if (first) {
                if (first.kind === 'group') onOpenGroup?.(first.group.id);
                else onOpenBot?.(first.bot.id);
                setSearchOpen(false);
            }
            return;
        }
        try { window.sessionStorage.setItem('conversations.query', query.trim()); } catch { /* no storage */ }
        setSearchOpen(false);
        onNavChange('conversations');
    };

    const ink = agentInk(agentLook(activeAgent).color);
    const accent = hasHue(agentLook(activeAgent).color)
        ? { '--agent-accent': ink.line, '--agent-accent-dark': ink.lineDark }
        : undefined;

    const agentName = activeAgent?.name || t('agents.agent');

    return (
        <>
            <nav
                id="sidebar"
                ref={navRef}
                className="flex flex-row shrink-0 overflow-hidden"
            >
                <div className="flex flex-row flex-1 min-w-0 min-h-0" style={accent}>
                    {/* Left icon rail: agent selector at the top in Coding mode,
                        inventory pages down the middle, and app-level controls at the foot. */}
                    <div className="w-[46px] shrink-0 flex flex-col items-center pr-1.5
                        border-r border-gray-900/[0.08] dark:border-white/[0.08]">
                        {!isBots && (
                            <PanelMenu
                                portal
                                side="right"
                                menuClassName="w-64"
                                sections={agentSections}
                                trigger={({ open, toggle }) => (
                                    <Tooltip
                                        label={agentName}
                                        hint={activeAgent?.description || undefined}
                                        placement="right"
                                        enabled={!open}
                                    >
                                        <button
                                            type="button"
                                            aria-label={agentName}
                                            aria-haspopup="menu"
                                            aria-expanded={open}
                                            onClick={toggle}
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors
                                                ${FOCUS} ${open
                                                    ? 'bg-gray-900/[0.11] dark:bg-surface-hover'
                                                    : 'bg-gray-900/[0.06] dark:bg-surface-control/80 hover:bg-gray-900/[0.1] dark:hover:bg-surface-hover'}`}
                                        >
                                            <AgentMark size={22} look={activeAgent} />
                                        </button>
                                    </Tooltip>
                                )}
                            />
                        )}

                        <div className={`${isBots ? '' : 'mt-2'} flex flex-col items-center gap-1`}>
                            {PRIMARY_INVENTORY.map(({ page, labelKey, Icon }) => (
                                <RailButton
                                    key={page}
                                    label={t(labelKey)}
                                    icon={<Icon size={18} strokeWidth={1.65} />}
                                    active={activeNav === page}
                                    onClick={() => onNavChange(page)}
                                />
                            ))}

                            <PanelMenu
                                portal
                                side="right"
                                menuClassName="w-48"
                                sections={moreInventorySections}
                                trigger={({ open, toggle }) => (
                                    <Tooltip label={t('jobs.mode.more')} placement="right" enabled={!open}>
                                        <button
                                            type="button"
                                            aria-label={t('jobs.mode.more')}
                                            aria-haspopup="menu"
                                            aria-expanded={open}
                                            onClick={toggle}
                                            className={`nav-item group/rail w-9 h-9 rounded-xl flex items-center justify-center
                                                transition-colors ${FOCUS} ${open || moreInventoryActive ? ACTIVE : IDLE}`}
                                        >
                                            <span className={`shrink-0 flex transition-colors
                                                ${moreInventoryActive
                                                    ? 'agent-accent'
                                                    : 'text-gray-500 dark:text-neutral-400 group-hover/rail:text-gray-900 dark:group-hover/rail:text-white'}`}>
                                                <MoreHorizontalIcon size={18} strokeWidth={1.8} />
                                            </span>
                                        </button>
                                    </Tooltip>
                                )}
                            />
                        </div>

                        <div
                            role="separator"
                            aria-hidden="true"
                            className="w-5 my-2 border-t border-gray-900/[0.08] dark:border-white/[0.08]"
                        />

                        <div className="flex flex-col items-center gap-1">
                            {SECONDARY_INVENTORY.map(({ page, labelKey, Icon }) => (
                                <RailButton
                                    key={page}
                                    label={t(labelKey)}
                                    icon={<Icon size={18} strokeWidth={1.65} />}
                                    active={activeNav === page}
                                    onClick={() => onNavChange(page)}
                                />
                            ))}
                        </div>

                        <div className="flex-1 min-h-2" />

                        <SidebarFooter
                            vertical
                            activeNav={activeNav}
                            onNavChange={onNavChange}
                            onNavBack={onNavBack}
                            activeAgent={activeAgent}
                        />
                    </div>

                    {/* Right column: the active agent's conversations in Coding mode,
                        or the messenger-style list of bots in Bots mode. */}
                    <div className="flex-1 min-w-0 flex flex-col pl-2">
                        <ConversationsHeader
                            mode={mode}
                            onToggleMode={onToggleMode}
                            onNewBot={onNewAgent}
                            onNewGroup={onNewGroup}
                            canCreateGroup={agents.length >= 2}
                            agentName={agentName}
                            agentSections={agentSections}
                            open={searchOpen}
                            onOpen={() => setSearchOpen(true)}
                            onClose={() => setSearchOpen(false)}
                            query={query}
                            onQuery={setQuery}
                            onSubmit={handleSearchSubmit}
                        />

                        {!isBots && (
                            <button
                                type="button"
                                onClick={onNewConversation}
                                className={`mt-1 mb-1 w-full shrink-0 flex items-center gap-2.5 h-8 px-2.5 rounded-[10px]
                                    text-left text-[13px] font-medium transition-colors ${FOCUS} ${IDLE}`}
                            >
                                <PencilEdit02Icon
                                    size={15}
                                    strokeWidth={1.75}
                                    className="shrink-0 text-gray-500 dark:text-neutral-400"
                                />
                                <span className="truncate">{t('conversations.new')}</span>
                            </button>
                        )}

                        <div
                            ref={listRef}
                            onScroll={updateFade}
                            className={`sidebar-list-fade flex-1 min-h-0 overflow-y-auto flex flex-col gap-0.5 pb-4 ${isBots ? 'mt-1' : ''}`}
                        >
                            {isBots ? (
                                inboxRows.length === 0 ? (
                                    <p className="px-2.5 py-2 text-xs text-gray-500 dark:text-neutral-500">
                                        {needle ? t('sidebar.botsNoMatches') : t('sidebar.botsEmpty')}
                                    </p>
                                ) : (
                                    inboxRows.map((entry) => (
                                        entry.kind === 'group' ? (
                                            <GroupRow
                                                key={entry.key}
                                                group={entry.group}
                                                members={entry.members}
                                                thread={entry.thread}
                                                active={entry.group.id === activeGroupId}
                                                finished={Boolean(entry.thread?.conversationId && finishedConversationIds.has(entry.thread.conversationId))}
                                                onOpen={() => onOpenGroup?.(entry.group.id)}
                                                onEdit={() => onEditGroup?.(entry.group.id)}
                                                onDelete={() => onDeleteGroup?.(entry.group.id)}
                                            />
                                        ) : (
                                            <BotRow
                                                key={entry.key}
                                                bot={entry.bot}
                                                thread={entry.thread}
                                                active={!activeGroupId && entry.bot.id === activeBotId}
                                                finished={Boolean(entry.thread?.conversationId && finishedConversationIds.has(entry.thread.conversationId))}
                                                onOpen={() => onOpenBot?.(entry.bot.id)}
                                                onEdit={() => onRenameAgent?.(entry.bot.id)}
                                                onDelete={() => onDeleteAgent?.(entry.bot.id)}
                                                canDelete={agents.length > 1}
                                            />
                                        )
                                    ))
                                )
                            ) : nothing ? (
                                <p className="px-2.5 py-2 text-xs text-gray-500 dark:text-neutral-500">
                                    {t('conversations.empty')}
                                </p>
                            ) : (
                                <>
                                    {pinnedRows.length > 0 && (
                                        <>
                                            <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium
                                                text-gray-500 dark:text-neutral-500 select-none">
                                                {t('conversations.pinned')}
                                            </div>
                                            {pinnedRows.map(row)}
                                        </>
                                    )}

                                    {(recentRows.length > 0 || showOlder) && (
                                        <button
                                            type="button"
                                            onClick={() => onNavChange('conversations')}
                                            className={`group/title mt-1.5 mb-0.5 w-full flex items-center gap-1 px-2.5 py-1
                                                rounded-md text-left text-[12px] font-medium transition-colors ${FOCUS}
                                                ${activeNav === 'conversations'
                                                    ? 'text-gray-900 dark:text-white'
                                                    : 'text-gray-500 dark:text-neutral-500 hover:text-gray-900 dark:hover:text-gray-200'}`}
                                        >
                                            <span className="truncate">{t('conversations.others')}</span>
                                            <ArrowRight01Icon
                                                size={12}
                                                strokeWidth={2}
                                                className="shrink-0 transition-all duration-150 opacity-0 -translate-x-1
                                                    group-hover/title:opacity-100 group-hover/title:translate-x-0
                                                    group-focus-visible/title:opacity-100 group-focus-visible/title:translate-x-0"
                                            />
                                        </button>
                                    )}

                                    {recentRows.map(row)}

                                    {showOlder && (
                                        <button
                                            type="button"
                                            aria-expanded={conversationList.olderOpen}
                                            onClick={conversationList.olderOpen
                                                ? conversationList.closeOlder
                                                : conversationList.openOlder}
                                            className={`mt-1 w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                                                text-left text-[11px] font-medium select-none transition-colors ${FOCUS}
                                                text-gray-500 dark:text-neutral-500 ${HOVER}
                                                hover:text-gray-900 dark:hover:text-gray-200`}
                                        >
                                            <ArrowDown01Icon
                                                size={12}
                                                strokeWidth={2}
                                                className={`shrink-0 transition-transform
                                                    ${conversationList.olderOpen ? '' : '-rotate-90'}`}
                                            />
                                            <span className="flex-1 truncate">{t('conversations.older')}</span>
                                            <span className="tabular-nums opacity-70">{conversationList.olderCount}</span>
                                        </button>
                                    )}

                                    {conversationList.olderOpen && olderRows.map(row)}

                                    {conversationList.olderOpen && (conversationList.hasMore || conversationList.loadingOlder) && (
                                        <button
                                            type="button"
                                            onClick={conversationList.loadMore}
                                            disabled={conversationList.loadingOlder}
                                            className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] select-none
                                                transition-colors ${FOCUS}
                                                text-gray-500 dark:text-neutral-500 ${HOVER}
                                                hover:text-gray-900 dark:hover:text-gray-200
                                                disabled:opacity-60 disabled:cursor-default`}
                                        >
                                            {conversationList.loadingOlder ? t('conversations.loading') : t('conversations.showMore')}
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </nav>
            {!collapsed && <SidebarEdge navRef={navRef} width={width} onWidth={commitWidth} />}
        </>
    );
}

export default memo(Sidebar);
