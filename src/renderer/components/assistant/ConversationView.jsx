import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Cancel01Icon,
    CommandLineIcon,
    ComputerIcon,
    Copy01Icon,
    Folder01Icon,
    Globe02Icon,
    LinkSquare02Icon,
    MoreHorizontalIcon,
    Search01Icon,
    SplitIcon,
    Tick01Icon,
    Unlink01Icon,
} from 'hugeicons-react';
import AgentMark from './AgentMark';
import GroupAvatar from './GroupAvatar';
import ConversationPaneSwitcher from './ConversationPaneSwitcher';
import ConversationFind from './ConversationFind';
import OctopusBar, { AgentPicker } from '../home/OctopusBar';
import useOctopusMode from '../../hooks/useOctopusMode';
import useLocalTerminals from '../../hooks/useLocalTerminals';
import useSandboxScreens from '../../hooks/useSandboxScreens';
import AssistantConversation, { HAIRLINE } from './AssistantConversation';
import MenuButton from '../ui/MenuButton';
import { MODIFIER_KEY } from '../../lib/platform';
import { useT } from '../../i18n';

// Docked side panels load only when opened so a new chat tab never parses
// @xterm/* or SnippetPalette (~500 kB) on first click.
const LocalTerminalPanel = lazy(() => import('./LocalTerminalPanel'));
const SandboxScreenPanel = lazy(() => import('./SandboxScreenPanel'));
const AppPreviewPanel = lazy(() => import('./AppPreviewPanel'));

/**
 * A conversation as the thing on screen.
 *
 * No separate header bar: the transcript fills the entire pane from the top,
 * fading softly underneath the floating agent emblem and name pill centered at
 * the top edge. Pane actions (find, copy, terminal, sandbox, split, detach)
 * tuck into a three-dots menu in the top-right corner.
 */
/** How long the tick stays up after a copy. */
const CONFIRM_MS = 1400;

/* ------------------------------------------------------------------ *
 * The terminal beside the chat
 * ------------------------------------------------------------------ */

/** Wide enough for the terminal to sit beside the chat rather than under it. */
const SIDE_BY_SIDE_WIDTH = 960;

/** Neither side of the split is ever squeezed below this share. */
const MIN_SHARE = 0.2;
const MAX_SHARE = 0.8;

const SHARE_KEY = 'assistant.localTerminal.share.v1';
const SANDBOX_SHARE_KEY = 'assistant.sandboxScreen.share.v1';
const PREVIEW_SHARE_KEY = 'assistant.appPreview.share.v1';

/** The panel's slide: long enough to follow, short enough not to wait on. */
const DOCK_MS = 380;
const DOCK_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const clampShare = (value) => Math.min(MAX_SHARE, Math.max(MIN_SHARE, value));

/** A right-side panel's share of the view, per orientation, as last dragged. */
function readShares(key = SHARE_KEY, defaults = { row: 0.45, column: 0.4 }) {
    try {
        const stored = JSON.parse(localStorage.getItem(key) || '{}');
        return {
            row: Number.isFinite(stored.row) ? clampShare(stored.row) : defaults.row,
            column: Number.isFinite(stored.column) ? clampShare(stored.column) : defaults.column,
        };
    } catch {
        return { ...defaults };
    }
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Where the panel's content sits inside its sliding slot.
 *
 * At rest it fills the slot. During a slide it is held at the size it will
 * have when open, pinned to the far edge, and the slot's own width reveals
 * it: a drawer rather than a squash, and a terminal that is laid out once.
 */
function dockContentBox(animating, direction, body, share) {
    if (!animating || !body) return { inset: 0 };
    const rect = body.getBoundingClientRect();
    return direction === 'row'
        ? { top: 0, bottom: 0, right: 0, width: Math.round(rect.width * share) }
        : { left: 0, right: 0, bottom: 0, height: Math.round(rect.height * share) };
}

/**
 * The panel sliding in and out.
 *
 *   mounted    whether the panel is in the tree at all; it stays through the
 *              closing slide and goes when that ends
 *   expanded   the target the slide is heading for: the chat and the panel
 *              trade flex-grow, which the browser eases
 *   animating  a slide is under way. The panel's content is held at its
 *              final size for the length of it, so the terminal is measured
 *              once and the shell sees one size, not every frame of the slide
 *
 * A toggle mid-slide simply turns it around. With reduced motion there is no
 * slide at all.
 */
function useDockMotion(open) {
    const [mounted, setMounted] = useState(open);
    const [expanded, setExpanded] = useState(open);
    const [animating, setAnimating] = useState(false);
    const openRef = useRef(open);
    openRef.current = open;
    const timer = useRef(0);

    const settle = useCallback(() => {
        clearTimeout(timer.current);
        setAnimating(false);
        if (!openRef.current) setMounted(false);
    }, []);

    useEffect(() => {
        if (reducedMotion()) {
            setMounted(open);
            setExpanded(open);
            setAnimating(false);
            return undefined;
        }
        if (open === expanded && !animating) {
            if (open && !mounted) setMounted(true);
            return undefined;
        }
        let frame = 0;
        setAnimating(true);
        if (open) {
            setMounted(true);
            // Two frames: one to lay the collapsed panel out, one to let the
            // browser see the change it is to ease towards.
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(() => setExpanded(true));
            });
        } else {
            setExpanded(false);
        }
        // transitionend is not promised: a tab hidden mid-slide may not get it.
        clearTimeout(timer.current);
        timer.current = setTimeout(settle, DOCK_MS + 120);
        return () => cancelAnimationFrame(frame);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => () => clearTimeout(timer.current), []);

    const onTransitionEnd = useCallback((event) => {
        if (event.target !== event.currentTarget || event.propertyName !== 'flex-grow') return;
        settle();
    }, [settle]);

    return { mounted, expanded, animating, onTransitionEnd };
}

/**
 * The handle between the chat and the terminal: the split view's own
 * divider, so it looks and drags the way the others do.
 */
function TerminalDivider({ direction, containerRef, share, onShare, onDraggingChange }) {
    const horizontal = direction === 'row';
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef(null);

    const onPointerDown = (event) => {
        if (event.button !== 0) return;
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        dragRef.current = { rect };
        setDragging(true);
        onDraggingChange?.(true);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        document.body.classList.add(horizontal ? 'pane-resizing-x' : 'pane-resizing-y');
    };
    const onPointerMove = (event) => {
        const drag = dragRef.current;
        if (!drag) return;
        // The terminal is the second of the two, so its share is what lies
        // after the pointer.
        const next = horizontal
            ? (drag.rect.right - event.clientX) / drag.rect.width
            : (drag.rect.bottom - event.clientY) / drag.rect.height;
        onShare(clampShare(next));
    };
    const endDrag = (event) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        setDragging(false);
        onDraggingChange?.(false);
        document.body.classList.remove('pane-resizing-x', 'pane-resizing-y');
        try {
            event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
            // Already released.
        }
    };
    const onKeyDown = (event) => {
        const back = horizontal ? 'ArrowLeft' : 'ArrowUp';
        const forward = horizontal ? 'ArrowRight' : 'ArrowDown';
        if (event.key !== back && event.key !== forward) return;
        event.preventDefault();
        onShare(clampShare(share + (event.key === back ? 0.03 : -0.03)));
    };

    return (
        <div
            role="separator"
            aria-orientation={horizontal ? 'vertical' : 'horizontal'}
            tabIndex={0}
            data-dragging={dragging ? 'true' : 'false'}
            // On the panel's leading edge rather than a flex item of its own,
            // so it slides in with the panel and takes no room from either side.
            className={`pane-divider absolute z-20 ${horizontal
                ? 'pane-divider-x left-0 top-0 bottom-0 w-2'
                : 'pane-divider-y top-0 left-0 right-0 h-2'}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={onKeyDown}
        >
            <span className="pane-grip" aria-hidden="true" />
        </div>
    );
}

function ConversationView({
    tab,
    /** Whether this tab is the one in front. The others stay mounted. */
    active,
    /** Bots mode: show only messages in the transcript, hiding tool steps. */
    botMode = false,
    /** What the conversation last reported: `{ title, busy }`. */
    status,
    sessions,
    hosts = [],
    activeSessionId,
    /** Whose conversation this is, for the one it starts, and its colour. */
    agentId = '',
    agentLook = null,
    /** Group chat record when this tab is a multi-bot group chat. */
    group = null,
    onEditGroup = null,
    /**
     * Every agent, and how to move this chat to another one. Offered only
     * while the chat is empty: the conversation is made under the tab's
     * agent on the first message, and after that it is that agent's.
     */
    agents = null,
    onChangeAgent,
    /** The scope selector's props, minus the scope itself. See useConversationTabs. */
    scopeProps,
    onConversationChange,
    onStatus,
    onOpenSettings,
    onOpenSnippets,
    onDetach,
    onClose,
    onNewTab,
    /** Bring a conversation to the front by id: where a branch opens. */
    onOpenConversation,
    /** Launch a new conversation tab from octopus mode while this tab is empty. */
    onLaunchConversation,
    /** Split-view controls. Absent outside a split; see ConversationSplitView. */
    inSplit = false,
    splitFocused = false,
    canSplit = true,
    paneCount = 1,
    onSplit,
    onClosePane,
    onExitSplit,
    /** The chats a split pane can be pointed at; enables the title switcher. */
    switchTabs = null,
    /** Terminal tabs the same switcher offers, so a pane can turn into one. */
    switchSessions = [],
    onSwitchTab,
    onNewIntoPane,
}) {
    const t = useT();
    const title = tab.customTitle || status?.title || t('assistant.newConversation');
    // Nothing sent and nothing on its way (a launch is a first message being
    // sent for it), so the chat can still belong to anyone or run octopus mode.
    const isGroup = Boolean(group?.id);
    const groupMembers = useMemo(() => {
        if (!isGroup) return [];
        const byId = new Map((agents || []).map(a => [a.id, a]));
        return (group.memberAgentIds || []).map(id => byId.get(id)).filter(Boolean);
    }, [isGroup, group, agents]);
    const isEmptyTab = !tab.conversationId && !tab.launch && !status?.busy && !isGroup;
    const octopus = useOctopusMode({
        active: active && isEmptyTab,
        persist: false,
        agentId,
        agentLook,
        agents: agents || [],
        onLaunch: isEmptyTab ? onLaunchConversation : null,
        onTargetChange: isEmptyTab ? onChangeAgent : undefined,
        baseKey: tab.id,
    });
    const octopusActive = isEmptyTab && octopus.on;
    const canChangeAgent = Boolean(onChangeAgent) && (agents?.length || 0) > 1
        && isEmptyTab && !octopusActive;
    const octopusAside = isEmptyTab && Boolean(onLaunchConversation) && (agents?.length || 0) > 0 ? (
        <OctopusBar
            on={octopus.on}
            agents={agents}
            target={octopus.target}
            sentTo={octopus.sentTo}
            onToggle={octopus.toggle}
            onPick={octopus.retarget}
            onStep={octopus.step}
        />
    ) : null;

    // A mirror of a conversation running on another of the user's computers:
    // the header says which, in place of the scope, which is that one's.
    const [device, setDevice] = useState('');
    useEffect(() => {
        let alive = true;
        if (!tab.conversationId || !window.api.ai.remoteOf) {
            setDevice('');
            return undefined;
        }
        window.api.ai.remoteOf(tab.conversationId)
            .then((name) => { if (alive) setDevice(name || ''); })
            .catch(() => {});
        return () => { alive = false; };
    }, [tab.conversationId]);

    // Right-side sliding dock: local terminals OR live Spaceyard sandbox
    // screens. Both share the same smooth slide motion and resizable divider;
    // when the agent starts a sandbox, the sandbox screen slides in from the
    // right automatically.
    const terminals = useLocalTerminals(agentId, tab.id);
    const terminalsHideRef = useRef(terminals.hide);
    terminalsHideRef.current = terminals.hide;
    const sandboxes = useSandboxScreens(tab.conversationId, {
        onAutoOpen: () => terminalsHideRef.current?.(),
    });
    const [sandboxMode, setSandboxMode] = useState('desktop');
    const activeSandboxPorts = useMemo(() => {
        const activeBox = sandboxes.items.find(item => item.uuid === sandboxes.activeUuid) || sandboxes.items[0];
        return Array.isArray(activeBox?.exposedPorts) ? activeBox.exposedPorts : [];
    }, [sandboxes.items, sandboxes.activeUuid]);
    const seenPortsRef = useRef(new Set());
    useEffect(() => {
        const current = new Set(activeSandboxPorts.map(p => `${p.port}:${p.url}`));
        let fresh = false;
        for (const key of current) {
            if (!seenPortsRef.current.has(key)) fresh = true;
        }
        seenPortsRef.current = current;
        if (fresh && activeSandboxPorts.length > 0) {
            setSandboxMode('preview');
            if (terminals.open) terminals.hide();
            sandboxes.show();
        }
    }, [activeSandboxPorts, sandboxes, terminals]);
    const [previews, setPreviews] = useState([]);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [activePreviewId, setActivePreviewId] = useState('');

    useEffect(() => {
        setPreviews([]);
        setPreviewOpen(false);
        setActivePreviewId('');
    }, [tab.conversationId]);

    const handlePreviewsChange = useCallback((nextList) => {
        setPreviews((prev) => {
            if (prev.length === nextList.length && prev.every((entry, i) => entry.url === nextList[i].url && entry.label === nextList[i].label)) {
                return prev;
            }
            return nextList;
        });
    }, []);

    const openAppPreview = useCallback((entry) => {
        if (!entry?.url) return;
        if (terminals.open) terminals.hide();
        if (sandboxes.open) sandboxes.hide();
        setPreviews((prev) => {
            const exists = prev.some(item => item.url === entry.url);
            if (exists) {
                return prev.map(item => (item.url === entry.url ? { ...item, ...entry } : item));
            }
            return [...prev, entry];
        });
        setActivePreviewId(entry.id || entry.url);
        setPreviewOpen(true);
    }, [sandboxes, terminals]);

    const toggleAppPreview = useCallback(() => {
        if (previewOpen) {
            setPreviewOpen(false);
            return;
        }
        if (terminals.open) terminals.hide();
        if (sandboxes.open) sandboxes.hide();
        if (!activePreviewId && previews.length > 0) {
            const latest = previews[previews.length - 1];
            setActivePreviewId(latest.id || latest.url);
        }
        setPreviewOpen(true);
    }, [previewOpen, activePreviewId, previews, sandboxes, terminals]);

    const activeDock = previewOpen ? 'preview' : (sandboxes.open ? 'sandbox' : (terminals.open ? 'terminal' : null));
    const [lastDock, setLastDock] = useState(activeDock || 'terminal');
    useEffect(() => {
        if (activeDock) setLastDock(activeDock);
    }, [activeDock]);
    const shownDock = activeDock || lastDock;
    const dock = useDockMotion(Boolean(activeDock));
    const [dockResizing, setDockResizing] = useState(false);

    const [terminalShares, setTerminalShares] = useState(() => readShares(SHARE_KEY, { row: 0.45, column: 0.4 }));
    const [sandboxShares, setSandboxShares] = useState(() => readShares(SANDBOX_SHARE_KEY, { row: 0.5, column: 0.48 }));
    const [previewShares, setPreviewShares] = useState(() => readShares(PREVIEW_SHARE_KEY, { row: 0.5, column: 0.48 }));
    const [sideBySide, setSideBySide] = useState(true);
    const bodyRef = useRef(null);

    // Find in the conversation. The bar hangs in the chat's column rather
    // than the whole view, so it is never drawn over the panel beside it.
    const chatRef = useRef(null);
    const findRef = useRef(null);
    const [findOpen, setFindOpen] = useState(false);

    useEffect(() => {
        const element = bodyRef.current;
        if (!element) return undefined;
        const observer = new ResizeObserver(([entry]) => {
            setSideBySide(entry.contentRect.width >= SIDE_BY_SIDE_WIDTH);
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const direction = sideBySide ? 'row' : 'column';
    const isSandboxDock = shownDock === 'sandbox';
    const isPreviewDock = shownDock === 'preview';
    const share = (isPreviewDock ? previewShares : (isSandboxDock ? sandboxShares : terminalShares))[direction];
    const setShare = useCallback((next) => {
        const key = isPreviewDock ? PREVIEW_SHARE_KEY : (isSandboxDock ? SANDBOX_SHARE_KEY : SHARE_KEY);
        const update = isPreviewDock ? setPreviewShares : (isSandboxDock ? setSandboxShares : setTerminalShares);
        update((previous) => {
            const updated = { ...previous, [direction]: next };
            try {
                localStorage.setItem(key, JSON.stringify(updated));
            } catch {
                // Storage full or blocked; the size still holds this run.
            }
            return updated;
        });
    }, [direction, isPreviewDock, isSandboxDock]);

    const toggleTerminals = useCallback(() => {
        if (previewOpen) setPreviewOpen(false);
        if (sandboxes.open) sandboxes.hide();
        terminals.toggle();
    }, [previewOpen, sandboxes, terminals]);

    const toggleSandboxes = useCallback(() => {
        if (sandboxes.open) {
            sandboxes.hide();
        } else {
            if (previewOpen) setPreviewOpen(false);
            if (terminals.open) terminals.hide();
            sandboxes.show();
        }
    }, [previewOpen, sandboxes, terminals]);

    const openSandboxMode = useCallback((nextMode, toggleIfSame = false) => {
        if (toggleIfSame && sandboxes.open && sandboxMode === nextMode) {
            sandboxes.hide();
            return;
        }
        if (previewOpen) setPreviewOpen(false);
        if (terminals.open) terminals.hide();
        setSandboxMode(nextMode);
        sandboxes.show();
    }, [previewOpen, sandboxes, sandboxMode, terminals]);

    const [copied, setCopied] = useState(false);
    const copyTimer = useRef(0);
    useEffect(() => () => clearTimeout(copyTimer.current), []);

    const copyConversation = useCallback(async () => {
        if (!tab.conversationId) return;
        const text = await window.api.ai.markdown?.(tab.conversationId, { full: true });
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            try {
                await window.api.clipboard?.writeText?.(text);
            } catch {
                return;
            }
        }
        setCopied(true);
        clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopied(false), CONFIRM_MS);
    }, [tab.conversationId]);

    // Ctrl+T opens a conversation and Ctrl+W closes this one, but only while
    // the focus is inside it: a terminal keeps both chords for its own shell.
    const onKeyDown = useCallback((event) => {
        if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'w') {
            event.preventDefault();
            event.stopPropagation();
            onClose?.();
        } else if (event.key === 't') {
            event.preventDefault();
            event.stopPropagation();
            onNewTab?.();
        }
    }, [onClose, onNewTab]);

    const shownAgentLook = octopusActive ? octopus.agentLook : agentLook;
    const agentName = shownAgentLook?.name || t('agents.agent');
    // A pane in a split stays on screen even when unfocused; background tabs
    // sit behind `visibility: hidden` and should not hold backdrop-filter GPU
    // surfaces or spin WebGL 3D face loops.
    const visible = active || inSplit;

    const menuItems = useMemo(() => {
        const items = [];
        if (tab.conversationId) {
            items.push({
                label: t('assistant.find'),
                hint: `${MODIFIER_KEY}+F`,
                icon: <Search01Icon size={15} strokeWidth={1.75} />,
                onSelect: () => findRef.current?.open(),
            });
            items.push({
                label: copied ? t('assistant.copied') : t('assistant.copyConversation'),
                icon: copied
                    ? <Tick01Icon size={15} strokeWidth={2.25} className="text-emerald-600 dark:text-emerald-400" />
                    : <Copy01Icon size={15} strokeWidth={1.75} />,
                onSelect: copyConversation,
            });
            items.push({ separator: true });
        }

        if (sandboxes.items.length > 0) {
            items.push({
                label: activeSandboxPorts.length > 0
                    ? `Live preview (${activeSandboxPorts.map(p => `:${p.port}`).join(', ')})`
                    : 'Live preview & ports',
                icon: <Globe02Icon size={15} strokeWidth={1.75} />,
                onSelect: () => openSandboxMode('preview', false),
            });
            items.push({
                label: 'Sandbox files',
                icon: <Folder01Icon size={15} strokeWidth={1.75} />,
                onSelect: () => openSandboxMode('files', false),
            });
            items.push({
                label: sandboxes.open
                    ? t('assistant.sandboxHide')
                    : t('assistant.sandboxShow', { count: sandboxes.items.length }),
                icon: <ComputerIcon size={15} strokeWidth={1.75} />,
                onSelect: toggleSandboxes,
            });
        }

        if (previews.length > 0) {
            items.push({
                label: previewOpen ? t('assistant.previewHidePanel') : t('assistant.previewShowPanel'),
                icon: <Globe02Icon size={15} strokeWidth={1.75} />,
                onSelect: toggleAppPreview,
            });
        }

        items.push({
            label: activeDock === 'terminal' ? t('assistant.localTerminalHide') : t('assistant.localTerminalShow'),
            icon: <CommandLineIcon size={15} strokeWidth={1.75} />,
            onSelect: toggleTerminals,
        });

        items.push({ separator: true });

        if (canSplit && onSplit) {
            items.push({
                label: t('assistant.splitView'),
                icon: <SplitIcon size={15} strokeWidth={1.75} />,
                onSelect: () => onSplit(),
            });
        }
        if (inSplit && onClosePane && paneCount > 1) {
            items.push({
                label: t('assistant.closeSplitPane'),
                icon: <Cancel01Icon size={15} strokeWidth={1.75} />,
                onSelect: onClosePane,
            });
        }
        if (inSplit && onExitSplit) {
            items.push({
                label: t('assistant.exitSplit'),
                icon: <Unlink01Icon size={15} strokeWidth={1.75} />,
                onSelect: onExitSplit,
            });
        }

        items.push({
            label: t('assistant.detachOnly'),
            icon: <LinkSquare02Icon size={15} strokeWidth={1.75} />,
            onSelect: onDetach,
        });

        return items;
    }, [
        tab.conversationId,
        copied,
        copyConversation,
        sandboxes.items.length,
        sandboxes.open,
        activeSandboxPorts,
        openSandboxMode,
        toggleSandboxes,
        previews.length,
        previewOpen,
        toggleAppPreview,
        activeDock,
        toggleTerminals,
        canSplit,
        onSplit,
        inSplit,
        onClosePane,
        paneCount,
        onExitSplit,
        onDetach,
        t,
    ]);

    return (
        <div className="absolute inset-0 flex flex-col" onKeyDown={onKeyDown}>
            <div ref={bodyRef} className={`flex-1 min-h-0 flex ${direction === 'row' ? 'flex-row' : 'flex-col'}`}>
                <div
                    ref={chatRef}
                    className="relative min-w-0 min-h-0 flex flex-col"
                    style={{
                        flex: `${dock.expanded ? 1 - share : 1} 1 0`,
                        transition: dock.animating ? `flex-grow ${DOCK_MS}ms ${DOCK_EASE}` : 'none',
                    }}
                >
                    {/* Progressive blur and deep top fade underneath the floating agent badge. */}
                    {visible && !isEmptyTab && (
                        <div className="chat-top-veil" aria-hidden="true">
                            <div className="chat-top-veil-blur chat-top-veil-blur-1" />
                            <div className="chat-top-veil-blur chat-top-veil-blur-2" />
                            <div className="chat-top-veil-scrim" />
                        </div>
                    )}

                    {/* Split-view drag target across the empty top band of the pane. */}
                    {inSplit && (
                        <div
                            data-pane-header="true"
                            className="conv-pane-header absolute top-0 left-0 right-0 h-12 z-[15]"
                        />
                    )}

                    {/* Split-view pane switcher in the top-left corner. */}
                    {inSplit && switchTabs && (
                        <div className="absolute top-2.5 left-3 z-20 max-w-[38%]">
                            <ConversationPaneSwitcher
                                tab={tab}
                                title={title}
                                agentLook={shownAgentLook}
                                busy={status?.busy}
                                tabs={switchTabs}
                                sessionTabs={switchSessions}
                                onSwitch={onSwitchTab}
                                onNew={onNewIntoPane}
                            />
                        </div>
                    )}

                    {/* Floating top-center agent/group emblem and name pill over the faded transcript top. */}
                    {isGroup ? (
                        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center select-none">
                            <button
                                type="button"
                                onClick={() => onEditGroup?.(group.id)}
                                title={t('groups.editTitle')}
                                className={`pointer-events-auto flex flex-col items-center group/grphead ${onEditGroup ? 'cursor-pointer' : 'cursor-default'}`}
                            >
                                <GroupAvatar
                                    members={groupMembers}
                                    size={40}
                                    className={`drop-shadow-[0_4px_12px_rgba(0,0,0,0.16)] dark:drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)] ${status?.busy && visible ? 'animate-pulse' : ''}`}
                                />
                                <span
                                    className={`-mt-1 px-2.5 py-0.5 rounded-full text-[12px] font-medium leading-4 tracking-[-0.01em]
                                        bg-gray-200/80 dark:bg-white/[0.08] text-gray-900 dark:text-white
                                        group-hover/grphead:bg-gray-300/80 dark:group-hover/grphead:bg-white/[0.14] transition-colors
                                        ${visible ? 'backdrop-blur-md' : ''} max-w-[16rem] truncate`}
                                >
                                    {group.name} · {groupMembers.length}
                                </span>
                            </button>
                        </div>
                    ) : !isEmptyTab ? (
                        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center select-none">
                            <AgentMark
                                size={40}
                                animated
                                active={visible}
                                look={shownAgentLook}
                                className={`pointer-events-auto drop-shadow-[0_4px_12px_rgba(0,0,0,0.16)] dark:drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)] ${status?.busy && visible ? 'animate-pulse' : ''}`}
                            />
                            <span
                                className={`-mt-1 px-2.5 py-0.5 rounded-full text-[12px] font-medium leading-4 tracking-[-0.01em]
                                    bg-gray-200/80 dark:bg-white/[0.08] text-gray-900 dark:text-white
                                    ${visible ? 'backdrop-blur-md' : ''} max-w-[14rem] truncate`}
                            >
                                {agentName}
                            </span>
                            {device && (
                                <span
                                    className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium
                                        bg-gray-200/60 dark:bg-white/[0.06] text-gray-500 dark:text-neutral-400
                                        ${visible ? 'backdrop-blur-sm' : ''} max-w-[12rem] truncate`}
                                    title={t('assistant.runsOnHint', { device })}
                                >
                                    <ComputerIcon size={10} strokeWidth={1.75} className="shrink-0" />
                                    <span className="truncate">{t('assistant.runsOn', { device })}</span>
                                </span>
                            )}
                        </div>
                    ) : canChangeAgent ? (
                        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20">
                            <AgentPicker
                                agents={agents}
                                target={agents.find(agent => agent.id === agentId) || agentLook}
                                onPick={(id) => { if (id !== agentId) onChangeAgent(id); }}
                            />
                        </div>
                    ) : null}

                    {/* Top-right live preview pill + three-dots menu. */}
                    <div className="absolute top-2.5 right-3 z-20 flex items-center gap-1.5">
                        {activeSandboxPorts.length > 0 ? (
                            <button
                                type="button"
                                onClick={() => openSandboxMode('preview', true)}
                                title={`Open live preview (${activeSandboxPorts.map(p => `:${p.port}`).join(', ')})`}
                                className={`h-7 px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors outline-none ${
                                    sandboxes.open && sandboxMode === 'preview'
                                        ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                        : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                }`}
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="tabular-nums">
                                    {activeSandboxPorts.length === 1 ? `:${activeSandboxPorts[0].port}` : `Preview (${activeSandboxPorts.length})`}
                                </span>
                            </button>
                        ) : previews.length > 0 ? (
                            <button
                                type="button"
                                onClick={toggleAppPreview}
                                title={previewOpen ? t('assistant.previewHidePanel') : t('assistant.previewShowPanel')}
                                className={`h-7 px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors outline-none ${
                                    previewOpen
                                        ? 'border-black/15 dark:border-white/20 bg-black/[0.08] dark:bg-white/[0.14] text-gray-900 dark:text-white'
                                        : 'border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.06] text-gray-700 dark:text-neutral-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.12]'
                                }`}
                            >
                                <Globe02Icon size={12} strokeWidth={1.85} className="shrink-0" />
                                <span className="max-w-[9rem] truncate">
                                    {previews[previews.length - 1]?.label || t('assistant.previewTitle')}
                                </span>
                            </button>
                        ) : null}
                        <MenuButton
                            icon={<MoreHorizontalIcon size={17} strokeWidth={2} />}
                            title={t('jobs.more')}
                            badge={sandboxes.items.length > 0 && !sandboxes.open ? sandboxes.items.length : 0}
                            items={menuItems}
                            align="right"
                        />
                    </div>

                    <ConversationFind ref={findRef} rootRef={chatRef} active={active} top={48} onOpenChange={setFindOpen} />
                    <AssistantConversation
                        key={octopus.composerKey}
                        home={octopusActive}
                        botMode={botMode}
                        tabId={tab.id}
                        conversationId={octopusActive ? '' : tab.conversationId}
                        active={active}
                        visible={visible}
                        findOpen={findOpen}
                        scope={tab.scope}
                        sessions={sessions}
                        hosts={hosts}
                        activeSessionId={activeSessionId}
                        agentId={octopusActive ? octopus.agentId : agentId}
                        agentLook={octopusActive ? octopus.agentLook : agentLook}
                        group={group}
                        agents={agents || []}
                        onConversationChange={octopusActive ? undefined : onConversationChange}
                        onStatus={octopusActive ? undefined : onStatus}
                        onOpenSettings={onOpenSettings}
                        onOpenSnippets={onOpenSnippets}
                        onOpenConversation={onOpenConversation}
                        onOpenPreview={openAppPreview}
                        onPreviewsChange={handlePreviewsChange}
                        onLaunch={octopusActive ? octopus.launch : undefined}
                        homeAside={octopusAside}
                        homePlaceholder={octopusActive ? octopus.placeholder : ''}
                        initialDraft={octopus.initialDraft}
                        draftRef={octopus.draftRef}
                        launch={octopusActive ? null : (tab.launch || null)}
                    />
                </div>

                {dock.mounted && (
                    <div
                        className="relative min-w-0 min-h-0 overflow-hidden"
                        style={{
                            flex: `${dock.expanded ? share : 0} 1 0`,
                            transition: dock.animating ? `flex-grow ${DOCK_MS}ms ${DOCK_EASE}` : 'none',
                        }}
                        onTransitionEnd={dock.onTransitionEnd}
                    >
                        <div
                            className={`local-term-dock absolute ${
                                isSandboxDock || isPreviewDock
                                    ? (direction === 'row' ? 'p-2.5 pl-1.5' : 'p-2.5 pt-1.5')
                                    : (direction === 'row' ? `border-l ${HAIRLINE}` : `border-t ${HAIRLINE}`)
                            }`}
                            data-expanded={dock.expanded ? 'true' : 'false'}
                            data-direction={direction}
                            style={dockContentBox(dock.animating, direction, bodyRef.current, share)}
                        >
                            <Suspense fallback={null}>
                                {isPreviewDock ? (
                                    <AppPreviewPanel
                                        previews={previews}
                                        activeId={activePreviewId}
                                        resizing={dockResizing}
                                        onSelect={setActivePreviewId}
                                        onClose={() => setPreviewOpen(false)}
                                    />
                                ) : isSandboxDock ? (
                                    <SandboxScreenPanel
                                        sandboxes={sandboxes}
                                        agentId={agentId}
                                        visible={active && dock.mounted}
                                        settled={dock.expanded && !dock.animating}
                                        direction={direction}
                                        resizing={dockResizing}
                                        mode={sandboxMode}
                                        onModeChange={setSandboxMode}
                                    />
                                ) : (
                                    <LocalTerminalPanel
                                        terminals={terminals}
                                        agentId={agentId}
                                        visible={active && dock.expanded}
                                        settled={dock.expanded && !dock.animating}
                                        direction={direction}
                                    />
                                )}
                            </Suspense>
                        </div>
                        {dock.expanded && !dock.animating && (
                            <TerminalDivider
                                direction={direction}
                                containerRef={bodyRef}
                                share={share}
                                onShare={setShare}
                                onDraggingChange={setDockResizing}
                            />
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default memo(ConversationView);
