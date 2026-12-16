import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bookmark02Icon } from 'hugeicons-react';
import {
    TICK_ROW_HEIGHT,
    clampCardTop,
    computeMaxRailTicks,
    computeTickStyle,
    sliceRailWindow,
} from '../../lib/conversation-rail';
import { useT } from '../../i18n';

const BOOKMARKS_KEY = 'assistant.turnBookmarks.v1';
const MAX_STORED_CONVERSATIONS = 100;
const MIN_CONTAINER_WIDTH = 400;
const LEAVE_GRACE_MS = 140;

function readBookmarks(conversationId) {
    if (!conversationId) return new Set();
    try {
        const all = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '{}');
        const list = all?.[conversationId];
        return new Set(Array.isArray(list) ? list.map(String) : []);
    } catch {
        return new Set();
    }
}

function writeBookmarks(conversationId, set) {
    if (!conversationId) return;
    try {
        const all = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '{}');
        const next = (all && typeof all === 'object') ? { ...all } : {};
        const values = [...set];
        if (values.length > 0) next[conversationId] = values;
        else delete next[conversationId];
        const keys = Object.keys(next);
        if (keys.length > MAX_STORED_CONVERSATIONS) {
            for (const stale of keys.slice(0, keys.length - MAX_STORED_CONVERSATIONS)) {
                delete next[stale];
            }
        }
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
    } catch {
        // Storage full or unavailable; bookmarks still work for this session.
    }
}

/**
 * Left-edge conversation minimap: one small horizontal tick per user turn.
 *
 * Moving the pointer along the rail expands the ticks in a smooth wave and
 * opens a floating preview card showing the prompt and assistant reply for
 * that turn, with a bookmark toggle. Clicking a tick or the card jumps
 * directly to that turn in the transcript.
 */
function ConversationRail({
    turns,
    conversationId,
    scrollRef,
    containerRef,
    onJump,
    hasMoreHistory = false,
    onLoadOlder = null,
    active = true,
}) {
    const t = useT();
    const listRef = useRef(null);
    const cardRef = useRef(null);
    const leaveTimer = useRef(0);

    const [activeIndex, setActiveIndex] = useState(() => Math.max(0, turns.length - 1));
    const [hoveredIndex, setHoveredIndex] = useState(-1);
    const [hoverFloat, setHoverFloat] = useState(null);
    const [pinnedStart, setPinnedStart] = useState(null);
    const [anchorY, setAnchorY] = useState(0);
    const [cardHeight, setCardHeight] = useState(112);
    const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });
    const [bookmarks, setBookmarks] = useState(() => readBookmarks(conversationId));

    // Reload bookmarks and reset window lock when switching conversations.
    useEffect(() => {
        setBookmarks(readBookmarks(conversationId));
        setPinnedStart(null);
        setHoveredIndex(-1);
        setHoverFloat(null);
    }, [conversationId]);

    const maxTicks = computeMaxRailTicks(boxSize.height);
    const safeActiveIndex = turns.length > 0 ? Math.max(0, Math.min(turns.length - 1, activeIndex)) : 0;
    const liveWindow = sliceRailWindow(turns.length, safeActiveIndex, maxTicks);
    const windowStart = pinnedStart !== null
        ? Math.max(0, Math.min(Math.max(0, turns.length - maxTicks), pinnedStart))
        : liveWindow.start;
    const windowEnd = Math.min(turns.length, windowStart + maxTicks);
    const hasBefore = windowStart > 0;
    const hasAfter = windowEnd < turns.length;
    const visibleTurns = useMemo(
        () => turns.slice(windowStart, windowEnd),
        [turns, windowStart, windowEnd],
    );
    const localActiveIndex = safeActiveIndex >= windowStart && safeActiveIndex < windowEnd
        ? safeActiveIndex - windowStart
        : -1;

    // Clear hover cleanly if the visible slice shrinks past the hovered index.
    useEffect(() => {
        if (hoveredIndex >= visibleTurns.length) {
            setHoveredIndex(-1);
            setHoverFloat(null);
            setPinnedStart(null);
        }
    }, [hoveredIndex, visibleTurns.length]);

    useEffect(() => () => clearTimeout(leaveTimer.current), []);

    // Measure the chat column so the card clamps cleanly inside it and hides
    // the rail in very narrow panes.
    useEffect(() => {
        const node = containerRef?.current;
        if (!node) return undefined;
        const update = () => {
            setBoxSize({ width: node.clientWidth, height: node.clientHeight });
        };
        update();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, [containerRef]);

    const turnIndexById = useMemo(() => {
        const map = new Map();
        turns.forEach((turn, idx) => map.set(turn.id, idx));
        return map;
    }, [turns]);

    // Scrollspy: track which turn is currently in view in the transcript.
    useEffect(() => {
        const scroller = scrollRef?.current;
        if (!scroller || !active || turns.length === 0) return undefined;

        let frame = 0;
        const measure = () => {
            frame = 0;
            const view = scroller.getBoundingClientRect();
            const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 28;
            if (nearBottom) {
                setActiveIndex(turns.length - 1);
                return;
            }
            const nodes = scroller.querySelectorAll('[data-turn-id]');
            if (nodes.length === 0) {
                setActiveIndex(turns.length - 1);
                return;
            }
            const threshold = view.top + Math.min(160, view.height * 0.28);
            let currentId = nodes[0].getAttribute('data-turn-id');
            for (const node of nodes) {
                const top = node.getBoundingClientRect().top;
                if (top <= threshold) currentId = node.getAttribute('data-turn-id');
                else break;
            }
            const idx = turnIndexById.get(currentId);
            if (idx !== undefined) setActiveIndex(idx);
        };

        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(measure);
        };

        measure();
        scroller.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            scroller.removeEventListener('scroll', onScroll);
            if (frame) cancelAnimationFrame(frame);
        };
    }, [scrollRef, active, turns.length, turnIndexById]);

    // Measure the preview card height after it renders/updates so clamping is exact.
    useLayoutEffect(() => {
        if (hoveredIndex < 0 || !cardRef.current) return;
        const measured = cardRef.current.offsetHeight;
        if (measured > 0 && Math.abs(measured - cardHeight) > 1) {
            setCardHeight(measured);
        }
    }, [hoveredIndex, turns, cardHeight]);

    const cancelLeave = useCallback(() => {
        clearTimeout(leaveTimer.current);
    }, []);

    const scheduleLeave = useCallback(() => {
        clearTimeout(leaveTimer.current);
        leaveTimer.current = setTimeout(() => {
            setHoveredIndex(-1);
            setHoverFloat(null);
            setPinnedStart(null);
        }, LEAVE_GRACE_MS);
    }, []);

    const updateFromPointer = useCallback((clientY) => {
        const list = listRef.current;
        const container = containerRef?.current;
        if (!list || !container || visibleTurns.length === 0) return;

        const rect = list.getBoundingClientRect();
        if (rect.height <= 0) return;

        const step = rect.height / visibleTurns.length;
        const raw = (clientY - rect.top) / step - 0.5;
        const clampedFloat = Math.max(0, Math.min(visibleTurns.length - 1, raw));
        const snapped = Math.round(clampedFloat);

        const containerRect = container.getBoundingClientRect();
        const tickCenterY = rect.top + (snapped + 0.5) * step - containerRect.top;

        setHoverFloat(clampedFloat);
        setHoveredIndex(snapped);
        setAnchorY(tickCenterY);
    }, [containerRef, visibleTurns.length]);

    const onRailPointerMove = useCallback((event) => {
        cancelLeave();
        updateFromPointer(event.clientY);
    }, [cancelLeave, updateFromPointer]);

    const onRailPointerEnter = useCallback((event) => {
        cancelLeave();
        setPinnedStart(current => (current === null ? windowStart : current));
        updateFromPointer(event.clientY);
    }, [cancelLeave, updateFromPointer, windowStart]);

    const onFocusTick = useCallback((index, element) => {
        cancelLeave();
        setPinnedStart(current => (current === null ? windowStart : current));
        const container = containerRef?.current;
        if (container && element) {
            const cRect = container.getBoundingClientRect();
            const eRect = element.getBoundingClientRect();
            setAnchorY(eRect.top + eRect.height / 2 - cRect.top);
        }
        setHoveredIndex(index);
        setHoverFloat(index);
    }, [cancelLeave, containerRef, windowStart]);

    const toggleBookmark = useCallback((turnId, event) => {
        event.stopPropagation();
        event.preventDefault();
        setBookmarks((current) => {
            const next = new Set(current);
            if (next.has(turnId)) next.delete(turnId);
            else next.add(turnId);
            writeBookmarks(conversationId, next);
            return next;
        });
    }, [conversationId]);

    const jumpTo = useCallback((turn, globalIndex) => {
        if (!turn) return;
        setActiveIndex(globalIndex);
        setPinnedStart(null);
        onJump?.(turn);
    }, [onJump]);

    const stepEarlier = useCallback(() => {
        if (hasBefore) {
            const targetIndex = Math.max(0, windowStart - 1);
            jumpTo(turns[targetIndex], targetIndex);
            return;
        }
        if (hasMoreHistory) {
            const scroller = scrollRef?.current;
            if (scroller) scroller.scrollTop = 0;
            onLoadOlder?.();
        }
    }, [hasBefore, hasMoreHistory, windowStart, turns, jumpTo, scrollRef, onLoadOlder]);

    const stepLater = useCallback(() => {
        if (!hasAfter) return;
        const targetIndex = Math.min(turns.length - 1, windowEnd);
        jumpTo(turns[targetIndex], targetIndex);
    }, [hasAfter, turns, windowEnd, jumpTo]);

    if (visibleTurns.length === 0) return null;
    if (boxSize.width > 0 && boxSize.width < MIN_CONTAINER_WIDTH) return null;

    const hoveredTurn = hoveredIndex >= 0 && hoveredIndex < visibleTurns.length ? visibleTurns[hoveredIndex] : null;
    const hoveredGlobalIndex = windowStart + hoveredIndex;
    const hoveredBookmarked = hoveredTurn ? bookmarks.has(hoveredTurn.id) : false;
    const cardTop = clampCardTop(anchorY, cardHeight, boxSize.height || 400, 12);

    const previewBody = hoveredTurn
        ? (hoveredTurn.reply
            || (hoveredTurn.live
                ? t('common.working')
                : hoveredTurn.toolCount > 0
                    ? t('assistant.railTools', { count: hoveredTurn.toolCount })
                    : ''))
        : '';

    return (
        <div
            className="pointer-events-none absolute inset-y-0 left-0 z-30 flex items-center select-none"
            aria-label={t('assistant.turnRail')}
            role="navigation"
        >
            {/* Compact sliding window of horizontal ticks */}
            <div
                className="pointer-events-auto pl-2.5 pr-3 py-3 flex flex-col items-start"
                onPointerEnter={onRailPointerEnter}
                onPointerMove={onRailPointerMove}
                onPointerLeave={scheduleLeave}
            >
                {(hasBefore || hasMoreHistory) && (
                    <button
                        type="button"
                        aria-label={t('assistant.loadEarlier')}
                        title={t('assistant.loadEarlier')}
                        onClick={stepEarlier}
                        className="no-ripple mb-1 flex items-center justify-start w-8 h-3 outline-none cursor-pointer group"
                    >
                        <span className="block w-[3px] h-[3px] rounded-full bg-gray-400/70 dark:bg-neutral-500/80 group-hover:bg-gray-700 dark:group-hover:bg-neutral-200 transition-colors" />
                    </button>
                )}
                <div ref={listRef} className="flex flex-col items-start">
                    {visibleTurns.map((turn, index) => {
                        const globalIndex = windowStart + index;
                        const isHovered = index === hoveredIndex;
                        const isBookmarked = bookmarks.has(turn.id);
                        const { width, emphasis } = computeTickStyle(index, {
                            hoverFloat,
                            activeIndex: localActiveIndex,
                            bookmarked: isBookmarked,
                        });
                        const opacity = isHovered
                            ? 1
                            : Math.min(0.92, 0.26 + emphasis * 0.56);

                        return (
                            <button
                                key={turn.id}
                                type="button"
                                aria-label={turn.prompt || t('assistant.railTurn', { index: globalIndex + 1 })}
                                aria-current={index === localActiveIndex ? 'true' : undefined}
                                onClick={() => jumpTo(turn, globalIndex)}
                                onFocus={(event) => onFocusTick(index, event.currentTarget)}
                                onBlur={scheduleLeave}
                                style={{ height: TICK_ROW_HEIGHT }}
                                className="no-ripple flex items-center justify-start w-8 outline-none cursor-pointer group"
                            >
                                <span
                                    className={`conversation-rail-tick block rounded-full ${
                                        isHovered
                                            ? 'h-[2.5px] bg-gray-900 dark:bg-white'
                                            : isBookmarked
                                                ? 'h-[2px] bg-amber-500 dark:bg-amber-400'
                                                : 'h-[2px] bg-gray-600 dark:bg-neutral-300'
                                    }`}
                                    style={{ width, opacity }}
                                />
                            </button>
                        );
                    })}
                </div>
                {hasAfter && (
                    <button
                        type="button"
                        aria-label={t('assistant.railTurn', { index: windowEnd + 1 })}
                        onClick={stepLater}
                        className="no-ripple mt-1 flex items-center justify-start w-8 h-3 outline-none cursor-pointer group"
                    >
                        <span className="block w-[3px] h-[3px] rounded-full bg-gray-400/70 dark:bg-neutral-500/80 group-hover:bg-gray-700 dark:group-hover:bg-neutral-200 transition-colors" />
                    </button>
                )}
            </div>

            {/* Floating preview card anchored beside the hovered tick */}
            {hoveredTurn && (
                <div
                    className="pointer-events-auto absolute left-10 pl-3 conversation-rail-card-wrap"
                    style={{ top: cardTop }}
                    onPointerEnter={() => {
                        cancelLeave();
                        setHoverFloat(hoveredIndex);
                    }}
                    onPointerLeave={scheduleLeave}
                >
                    <div
                        ref={cardRef}
                        role="button"
                        tabIndex={0}
                        onClick={() => jumpTo(hoveredTurn, hoveredGlobalIndex)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                jumpTo(hoveredTurn, hoveredGlobalIndex);
                            }
                        }}
                        className="conversation-rail-card w-80 max-w-[min(22rem,calc(100vw-6rem))]
                            px-3.5 py-2.5 rounded-2xl cursor-pointer text-left
                            bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md
                            border border-gray-200/90 dark:border-white/[0.1]
                            shadow-xl shadow-black/10 dark:shadow-black/40
                            hover:border-gray-300 dark:hover:border-white/[0.16]
                            transition-colors"
                    >
                        <div className="flex items-start gap-2">
                            <p className="min-w-0 flex-1 text-[13px] font-semibold leading-snug
                                text-gray-900 dark:text-white truncate">
                                {hoveredTurn.prompt || t('assistant.railTurn', { index: hoveredGlobalIndex + 1 })}
                            </p>
                            <button
                                type="button"
                                aria-label={hoveredBookmarked ? t('assistant.railUnbookmark') : t('assistant.railBookmark')}
                                aria-pressed={hoveredBookmarked}
                                title={hoveredBookmarked ? t('assistant.railUnbookmark') : t('assistant.railBookmark')}
                                onClick={(event) => toggleBookmark(hoveredTurn.id, event)}
                                className={`shrink-0 -mr-1 -mt-0.5 w-6 h-6 flex items-center justify-center rounded-lg transition-colors ${
                                    hoveredBookmarked
                                        ? 'text-amber-500 dark:text-amber-400 hover:bg-amber-500/10'
                                        : 'text-gray-400 dark:text-neutral-500 hover:text-gray-700 dark:hover:text-neutral-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                                }`}
                            >
                                <Bookmark02Icon
                                    size={14}
                                    strokeWidth={1.85}
                                    fill={hoveredBookmarked ? 'currentColor' : 'none'}
                                />
                            </button>
                        </div>
                        {previewBody && (
                            <p className="mt-1 text-[12.5px] leading-[1.45]
                                text-gray-500 dark:text-neutral-400 line-clamp-3 break-words">
                                {previewBody}
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default memo(ConversationRail);
