import {
    cloneElement,
    isValidElement,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useEnterOn } from '../../hooks/useEnter';

/**
 * Unified Acestes tooltips.
 *
 * Matches Acestes Cloud's borderless matte floating tooltip: instant on hover
 * and keyboard focus-visible, no rotated arrow tail, subtle hairline ring and
 * elevation shadow, clamped max width with wrapping labels and truncated hints,
 * and automatic upgrade of native HTML `title` attributes via
 * `NativeTitleTooltipBridge`.
 *
 * Two ways in, because not every trigger can take a wrapper element:
 *
 *   <Tooltip label="Snippets" hint="Ctrl+Shift+K"><button ... /></Tooltip>
 *
 *   const { triggerProps, tooltip } = useTooltip({ label: 'Split pane' });
 *   <button {...triggerProps} ... />{tooltip}
 */

const GAP = 6;
const EDGE = 8;

const ENTRANCE = {
    top: { origin: 'bottom center', x: 0, y: 4 },
    bottom: { origin: 'top center', x: 0, y: -4 },
    left: { origin: 'right center', x: 4, y: 0 },
    right: { origin: 'left center', x: -4, y: 0 },
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

function normalizePlacement(value) {
    if (value === 'top' || value === 'bottom' || value === 'left' || value === 'right') {
        return value;
    }
    return 'bottom';
}

function place(placement, trigger, bubble) {
    const viewWidth = window.innerWidth;
    const viewHeight = window.innerHeight;

    let side = placement;
    if (
        side === 'bottom'
        && trigger.bottom + GAP + bubble.height > viewHeight - EDGE
        && trigger.top - GAP - bubble.height > EDGE
    ) {
        side = 'top';
    } else if (
        side === 'top'
        && trigger.top - GAP - bubble.height < EDGE
        && trigger.bottom + GAP + bubble.height < viewHeight - EDGE
    ) {
        side = 'bottom';
    } else if (
        side === 'right'
        && trigger.right + GAP + bubble.width > viewWidth - EDGE
        && trigger.left - GAP - bubble.width > EDGE
    ) {
        side = 'left';
    } else if (
        side === 'left'
        && trigger.left - GAP - bubble.width < EDGE
        && trigger.right + GAP + bubble.width < viewWidth - EDGE
    ) {
        side = 'right';
    }

    const vertical = side === 'top' || side === 'bottom';

    const top = vertical
        ? (side === 'bottom' ? trigger.bottom + GAP : trigger.top - GAP - bubble.height)
        : trigger.top + trigger.height / 2 - bubble.height / 2;
    const left = vertical
        ? trigger.left + trigger.width / 2 - bubble.width / 2
        : (side === 'right' ? trigger.right + GAP : trigger.left - GAP - bubble.width);

    const placedLeft = clamp(left, EDGE, viewWidth - bubble.width - EDGE);
    const placedTop = clamp(top, EDGE, viewHeight - bubble.height - EDGE);

    return { side, top: placedTop, left: placedLeft };
}

function hasVisibleLabel(label) {
    if (label === null || label === undefined || label === false) return false;
    if (typeof label === 'string') return label.trim().length > 0;
    return true;
}

// Keep at most one tooltip bubble visible across both explicit `<Tooltip>` /
// `useTooltip` triggers and `NativeTitleTooltipBridge`.
let activeTooltipOwner = null;
let activeTooltipDismiss = null;

function claimTooltip(owner, dismiss) {
    if (activeTooltipOwner && activeTooltipOwner !== owner) {
        const previousDismiss = activeTooltipDismiss;
        activeTooltipOwner = null;
        activeTooltipDismiss = null;
        previousDismiss?.();
    }
    activeTooltipOwner = owner;
    activeTooltipDismiss = dismiss;
}

function releaseTooltip(owner) {
    if (activeTooltipOwner === owner) {
        activeTooltipOwner = null;
        activeTooltipDismiss = null;
    }
}

export function TooltipBubble({ label, hint, placement, trigger }) {
    const bubbleRef = useRef(null);
    const [position, setPosition] = useState(null);

    // Layout effect, not an effect: measure and position before paint so the
    // bubble never flashes at the top-left corner.
    useLayoutEffect(() => {
        const element = bubbleRef.current;
        if (!element) return;
        setPosition(place(placement, trigger, {
            width: element.offsetWidth,
            height: element.offsetHeight,
        }));
    }, [placement, trigger, label, hint]);

    const side = position?.side || placement;

    useEnterOn(bubbleRef, 'tooltip', { x: ENTRANCE[side].x, y: ENTRANCE[side].y });

    return createPortal(
        <div
            ref={bubbleRef}
            role="tooltip"
            data-acestes-tooltip="true"
            className="fixed z-[10050] pointer-events-none
                inline-flex items-center gap-2 w-max max-w-[min(280px,calc(100vw-16px))]
                px-2.5 py-1.5 rounded-xl
                bg-white dark:bg-surface-control
                ring-1 ring-black/[0.07] dark:ring-white/[0.09]
                shadow-[0_8px_24px_-4px_rgba(0,0,0,0.14),0_2px_6px_-1px_rgba(0,0,0,0.06)]
                dark:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.62),0_2px_8px_-1px_rgba(0,0,0,0.38)]
                text-[11.5px] font-medium leading-snug
                text-gray-800 dark:text-gray-100"
            style={{
                top: position?.top ?? -9999,
                left: position?.left ?? -9999,
                visibility: position ? 'visible' : 'hidden',
                transformOrigin: ENTRANCE[side].origin,
            }}
        >
            <span className="relative min-w-0 [overflow-wrap:anywhere]">{label}</span>
            {hint ? (
                <span className="relative shrink-0 max-w-[140px] truncate text-[10.5px] tabular-nums text-gray-400 dark:text-neutral-400">
                    {hint}
                </span>
            ) : null}
        </div>,
        document.body
    );
}

/**
 * Tooltip hook for triggers that cannot be wrapped in a `<span>` (e.g. tablist
 * grids or direct close primitives).
 */
export function useTooltip({ label, hint, placement = 'bottom', enabled = true } = {}) {
    const [trigger, setTrigger] = useState(null);
    const triggerNodeRef = useRef(null);
    const ownerRef = useRef({});
    const normalizedPlacement = normalizePlacement(placement);

    const hide = useCallback(() => {
        releaseTooltip(ownerRef.current);
        triggerNodeRef.current = null;
        setTrigger(null);
    }, []);

    const show = useCallback((event) => {
        const native = event.nativeEvent;
        if (native && 'pointerType' in native && native.pointerType === 'touch') return;
        const element = event.currentTarget;
        if (element && element.isConnected) {
            claimTooltip(ownerRef.current, hide);
            triggerNodeRef.current = element;
            setTrigger(element.getBoundingClientRect());
        }
    }, [hide]);

    const live = enabled && hasVisibleLabel(label);
    useEffect(() => {
        if (!live) {
            releaseTooltip(ownerRef.current);
            triggerNodeRef.current = null;
            setTrigger(null);
        }
    }, [live]);

    useEffect(() => () => releaseTooltip(ownerRef.current), []);

    useEffect(() => {
        if (!trigger) return undefined;

        const dismiss = () => {
            releaseTooltip(ownerRef.current);
            triggerNodeRef.current = null;
            setTrigger(null);
        };
        const handleKey = (event) => {
            if (event.key === 'Escape') dismiss();
        };

        window.addEventListener('blur', dismiss);
        window.addEventListener('resize', dismiss);
        document.addEventListener('scroll', dismiss, true);
        document.addEventListener('keydown', handleKey, true);

        return () => {
            window.removeEventListener('blur', dismiss);
            window.removeEventListener('resize', dismiss);
            document.removeEventListener('scroll', dismiss, true);
            document.removeEventListener('keydown', handleKey, true);
        };
    }, [trigger]);

    const triggerProps = {
        'data-tooltip-trigger': live ? 'true' : undefined,
        onPointerEnter: live ? show : undefined,
        onMouseLeave: hide,
        onFocus: (event) => {
            if (live && event.currentTarget.matches?.(':focus-visible')) show(event);
        },
        onBlur: hide,
        onMouseDown: hide,
    };

    return {
        triggerProps,
        tooltip: live && trigger
            ? (
                <TooltipBubble
                    label={label}
                    hint={hint}
                    placement={normalizedPlacement}
                    trigger={trigger}
                />
            )
            : null,
    };
}

/**
 * Wraps a single element. `label` is the name, `hint` an optional shortcut
 * shown dimmed beside it.
 */
export default function Tooltip({
    label,
    hint,
    placement = 'bottom',
    enabled = true,
    className = '',
    children,
}) {
    const { triggerProps, tooltip } = useTooltip({ label, hint, placement, enabled });

    if (!isValidElement(children)) return children ?? null;

    const childProps = children.props || {};
    const disabled = Boolean(childProps.disabled);
    const patch = {};

    if (disabled) {
        patch.className = `${childProps.className || ''} pointer-events-none`;
    }

    // Strip any leftover native title so the OS tooltip never doubles up.
    if (childProps.title !== undefined) {
        patch.title = undefined;
    }

    if (typeof label === 'string' && !childProps['aria-label'] && !childProps['aria-labelledby']) {
        patch['aria-label'] = hint ? `${label} (${hint})` : label;
    }

    return (
        <span
            {...triggerProps}
            data-tooltip-wrapper="true"
            className={`inline-flex shrink-0 ${disabled ? 'cursor-not-allowed' : ''} ${className}`}
        >
            {Object.keys(patch).length ? cloneElement(children, patch) : children}
            {tooltip}
        </span>
    );
}

const SKIP_NATIVE_TITLE_TAGS = new Set(['IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SVG', 'STYLE', 'SCRIPT']);

function findTitleTarget(node) {
    let el = node instanceof HTMLElement ? node : node instanceof Element ? node.parentElement : null;
    while (el) {
        if (
            el.hasAttribute('data-no-custom-tooltip')
            || el.hasAttribute('data-tooltip-wrapper')
            || el.hasAttribute('data-tooltip-trigger')
        ) {
            return null;
        }
        if (!SKIP_NATIVE_TITLE_TAGS.has(el.tagName)) {
            const stored = el.getAttribute('data-acestes-title');
            const nativeTitle = el.getAttribute('title');
            const text = (stored || nativeTitle || '').trim();
            if (text) return el;
        }
        el = el.parentElement;
    }
    return null;
}

let activeBridgeCount = 0;

/**
 * Global bridge mounted at the window root.
 * Upgrades any remaining native HTML `title` attributes across the desktop app
 * to the exact same borderless matte TooltipBubble so no OS-native tooltips
 * leak through.
 */
export function NativeTitleTooltipBridge() {
    const [active, setActive] = useState(null);
    const currentElRef = useRef(null);
    const ownerRef = useRef({});

    useEffect(() => {
        if (activeBridgeCount > 0) return undefined;
        activeBridgeCount += 1;

        const restore = (el) => {
            if (!el) return;
            const saved = el.getAttribute('data-acestes-title');
            if (saved !== null) {
                if (el.getAttribute('title') === null) {
                    el.setAttribute('title', saved);
                }
                el.removeAttribute('data-acestes-title');
            }
        };

        const dismiss = () => {
            releaseTooltip(ownerRef.current);
            restore(currentElRef.current);
            currentElRef.current = null;
            setActive(null);
        };

        const activate = (el) => {
            if (currentElRef.current && currentElRef.current !== el) {
                restore(currentElRef.current);
            }
            const existingNative = el.getAttribute('title');
            const text = (existingNative ?? el.getAttribute('data-acestes-title') ?? '').trim();
            if (!text) {
                dismiss();
                return;
            }
            if (existingNative !== null) {
                el.setAttribute('data-acestes-title', existingNative);
                el.removeAttribute('title');
            }
            currentElRef.current = el;
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) {
                dismiss();
                return;
            }
            claimTooltip(ownerRef.current, dismiss);
            const explicitPlacement = el.getAttribute('data-tooltip-placement');
            const preferred =
                explicitPlacement === 'top'
                || explicitPlacement === 'bottom'
                || explicitPlacement === 'left'
                || explicitPlacement === 'right'
                    ? explicitPlacement
                    : rect.top > window.innerHeight * 0.72
                        ? 'top'
                        : 'bottom';
            setActive({ label: text, placement: preferred, rect });
        };

        const onPointerOver = (event) => {
            if (event.pointerType === 'touch') return;
            const target = findTitleTarget(event.target);
            if (!target) {
                if (currentElRef.current) dismiss();
                return;
            }
            if (target === currentElRef.current && target.isConnected) return;
            activate(target);
        };

        const onPointerOut = (event) => {
            const current = currentElRef.current;
            if (!current) return;
            const next = event.relatedTarget;
            if (next instanceof Node && current.contains(next)) return;
            const nextTarget = findTitleTarget(next);
            if (nextTarget === current) return;
            dismiss();
        };

        const onFocusIn = (event) => {
            const target = findTitleTarget(event.target);
            if (target && target.matches?.(':focus-visible')) {
                activate(target);
            }
        };

        const onFocusOut = () => {
            if (currentElRef.current) dismiss();
        };

        const onKeyDown = (event) => {
            if (event.key === 'Escape' && currentElRef.current) dismiss();
        };

        document.addEventListener('pointerover', onPointerOver, true);
        document.addEventListener('pointerout', onPointerOut, true);
        document.addEventListener('pointerdown', dismiss, true);
        document.addEventListener('focusin', onFocusIn, true);
        document.addEventListener('focusout', onFocusOut, true);
        document.addEventListener('scroll', dismiss, true);
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('resize', dismiss);
        window.addEventListener('blur', dismiss);

        return () => {
            dismiss();
            activeBridgeCount = Math.max(0, activeBridgeCount - 1);
            document.removeEventListener('pointerover', onPointerOver, true);
            document.removeEventListener('pointerout', onPointerOut, true);
            document.removeEventListener('pointerdown', dismiss, true);
            document.removeEventListener('focusin', onFocusIn, true);
            document.removeEventListener('focusout', onFocusOut, true);
            document.removeEventListener('scroll', dismiss, true);
            document.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('resize', dismiss);
            window.removeEventListener('blur', dismiss);
        };
    }, []);

    if (!active) return null;

    return (
        <TooltipBubble
            label={active.label}
            placement={active.placement}
            trigger={active.rect}
        />
    );
}
