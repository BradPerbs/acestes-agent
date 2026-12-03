import { gsap } from 'gsap';
import { cubicBezier, prefersReducedMotion, seconds } from './motion';

/**
 * The small self-contained movements: everything in the app that arrives on
 * screen and plays its way in, plus the two that answer an action rather than
 * an arrival, the press ripple and a section folding open.
 *
 * Entrances run through the Web Animations API (`element.animate`) so opacity
 * and transform interpolate on Chromium's compositor thread at full display
 * refresh rate (120-165Hz) without competing with React commits, Markdown
 * parsing, or layout reads on the main thread. When an animation finishes or is
 * cancelled, `fill: 'none'` hands transform and opacity straight back to the
 * stylesheet with no inline residue left behind.
 */

/** CSS's own `ease-out`, which several of these were written against. */
const EASE_OUT = 'cubic-bezier(0, 0, 0.58, 1)';

/** The app's house curve, on everything that should settle rather than stop. */
const EASE_SOFT = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** A shade firmer, for the things that travel further. */
const EASE_LIFT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Active entrance animation per node, so a second call replaces the first. */
const activeEnters = new WeakMap();

/**
 * Where each kind of thing comes from, and how long it takes.
 */
const ENTRANCE = {
    /** Backdrops, popovers and anything that should simply be there. */
    fade: { ms: 200, ease: EASE_OUT, from: { opacity: 0 } },

    /** Dialogs, menus and the select list: up and out of nothing. */
    dialog: { ms: 180, ease: EASE_SOFT, from: { opacity: 0, scale: 0.97, y: 6 } },

    /** A right-click menu, which comes down from where it was asked for. */
    menu: { ms: 150, ease: EASE_OUT, from: { opacity: 0, scale: 0.95, y: -5 } },

    /**
     * Tooltips open the instant the pointer lands, so this has to be short
     * enough not to become the delay it was meant to replace. The offset it
     * grows from is passed in per side, so the bubble comes out of its trigger
     * rather than drifting in from a fixed direction.
     */
    tooltip: { ms: 120, ease: EASE_SOFT, from: { opacity: 0, scale: 0.96 } },

    /**
     * The hosts page selection bar, which rises because it appears under the
     * cursor rather than where the pointer is looking, and something that
     * simply exists on the next frame reads as a repaint rather than an answer.
     * `xPercent` is its own centring, held across the movement and handed back
     * to the stylesheet at the end.
     */
    selection: { ms: 180, ease: EASE_LIFT, from: { opacity: 0, y: 12, xPercent: -50 } },

    /** The connecting splash and the session screen's other faces. */
    connect: { ms: 350, ease: EASE_SOFT, from: { opacity: 0, y: 6 } },

    /** A user chat bubble rising softly from bottom-right. */
    messageUser: {
        ms: 300,
        ease: EASE_SOFT,
        from: { opacity: 0, y: 14, scale: 0.96, transformOrigin: 'bottom right' },
    },

    /** An assistant chat bubble rising softly from bottom-left. */
    messageAgent: {
        ms: 280,
        ease: EASE_SOFT,
        from: { opacity: 0, y: 12, scale: 0.97, transformOrigin: 'bottom left' },
    },

    /** A minimal tool step, thought, or working indicator gliding into place. */
    messageStep: {
        ms: 220,
        ease: EASE_SOFT,
        from: { opacity: 0, y: 7 },
    },

    /** Expanded tool output or grouped steps unfolding softly when clicked. */
    stepExpand: {
        ms: 200,
        ease: EASE_SOFT,
        from: { opacity: 0, y: -4 },
    },
};

function buildTransform({ x = 0, y = 0, xPercent = 0, scale = 1 }) {
    const parts = [];
    if (xPercent) parts.push(`translateX(${xPercent}%)`);
    if (x || y || !xPercent) parts.push(`translate3d(${x}px, ${y}px, 0)`);
    if (scale !== 1) parts.push(`scale(${scale})`);
    return parts.join(' ');
}

/**
 * Play a thing in. `from` takes anything the caller has to work out for itself,
 * which is the tooltip's offset and nothing else so far.
 */
export function playEnter(node, kind, from) {
    const step = ENTRANCE[kind];
    if (!node || !step) return null;

    const previous = activeEnters.get(node);
    if (previous) previous.finish();

    if (prefersReducedMotion()) return null;

    const start = { ...step.from, ...from };
    const hasTransform = Boolean(
        start.x || start.y || start.xPercent || (start.scale !== undefined && start.scale !== 1),
    );

    // Fallback for environments without Web Animations API (e.g. headless DOM tests).
    if (typeof node.animate !== 'function') {
        const gsapEase = step.ease === EASE_OUT
            ? cubicBezier(0, 0, 0.58, 1)
            : step.ease === EASE_LIFT
                ? cubicBezier(0.22, 1, 0.36, 1)
                : cubicBezier(0.16, 1, 0.3, 1);
        return gsap.fromTo(
            node,
            start,
            {
                opacity: 1,
                scale: 1,
                x: 0,
                y: 0,
                xPercent: start.xPercent ?? 0,
                duration: seconds(step.ms),
                ease: gsapEase,
                clearProps: 'opacity,transform,transformOrigin',
                overwrite: 'auto',
            },
        );
    }

    const hasScale = start.scale !== undefined && start.scale !== 1;
    const fromFrame = { opacity: start.opacity ?? 1 };
    const toFrame = { opacity: 1 };
    if (hasTransform) {
        fromFrame.transform = buildTransform(start);
        const endParts = [];
        if (start.xPercent) endParts.push(`translateX(${start.xPercent}%)`);
        if (start.x || start.y || !start.xPercent) endParts.push('translate3d(0, 0, 0)');
        if (hasScale) endParts.push('scale(1)');
        toFrame.transform = endParts.join(' ');
    }

    const hadOrigin = start.transformOrigin !== undefined;
    const prevOrigin = hadOrigin ? node.style.transformOrigin : '';
    const prevWillChange = node.style.willChange;
    const pausedContentVisibility = node.style.contentVisibility === 'auto';

    if (hadOrigin) node.style.transformOrigin = start.transformOrigin;
    // Promote cleanly for the short entrance, then release the layer on finish
    // so settled bubbles never hold onto GPU memory.
    node.style.willChange = hasTransform ? 'transform, opacity' : 'opacity';
    // `content-visibility: auto` turns on paint/relevance checks while the row
    // is still offset below the scrollport on frame 1; restore it once landed.
    if (pausedContentVisibility) node.style.contentVisibility = 'visible';

    const animation = node.animate([fromFrame, toFrame], {
        duration: step.ms,
        easing: step.ease,
    });

    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (activeEnters.get(node) === handle) activeEnters.delete(node);
        node.style.willChange = prevWillChange;
        if (hadOrigin) node.style.transformOrigin = prevOrigin;
        if (pausedContentVisibility && node.style.contentVisibility === 'visible') {
            node.style.contentVisibility = 'auto';
        }
    };

    const handle = {
        finish() {
            cleanup();
            try {
                animation.cancel();
            } catch {
                // Already finished or torn down.
            }
        },
    };

    activeEnters.set(node, handle);
    animation.onfinish = cleanup;
    animation.oncancel = cleanup;
    return handle;
}

/**
 * Land an entrance at once.
 *
 * StrictMode mounts, unmounts and remounts, so the cleanup has to leave the
 * element where the entrance would have left it. With WAAPI (`fill: 'none'`),
 * cancelling drops the effect immediately so the element returns to its resting
 * stylesheet state (full opacity, no inline transform).
 */
export function finishEnter(handle) {
    if (!handle) return;
    if (typeof handle.finish === 'function') {
        handle.finish();
        return;
    }
    handle.progress?.(1);
    handle.kill?.();
}

/**
 * The circle that spreads from where a control was pressed.
 *
 * Linear on purpose: it is a ripple across a surface, not something arriving,
 * and easing it makes it read as a shape rather than as a spread. It takes
 * itself out of the DOM at the end, which is what the `animationend` listener
 * this replaced was for.
 */
export function playRipple(node) {
    if (!node) return null;

    return gsap.fromTo(
        node,
        { scale: 0, opacity: 1 },
        {
            scale: 4,
            opacity: 0,
            duration: seconds(600),
            ease: 'none',
            onComplete: () => node.remove(),
        },
    );
}

/**
 * The thumb under a segmented control, moving to the segment now chosen.
 *
 * Moved by whole multiples of its own width, so it stays exact at any segment
 * count, and through `xPercent` rather than a percentage in a transform string,
 * so GSAP is interpolating a number rather than reparsing a string each frame.
 */
export function slideThumb(node, index, animate) {
    if (!node) return null;

    const to = { xPercent: Math.max(index, 0) * 100, opacity: index < 0 ? 0 : 1 };
    if (!animate) return gsap.set(node, to);

    return gsap.to(node, {
        ...to,
        duration: seconds(200),
        ease: cubicBezier(0.16, 1, 0.3, 1),
        overwrite: 'auto',
    });
}

/**
 * A section folding open or shut.
 *
 * `height: 'auto'` is GSAP's, and it is the whole reason this is worth doing
 * here: it measures the natural height, animates the pixels, and puts `auto`
 * back at the end, so the section is free to grow afterwards. Held at a
 * measured pixel height instead, a block that later gained a line would keep
 * the old one and clip it.
 */
export function foldSection(node, open, onComplete) {
    if (!node) return null;

    const move = {
        duration: seconds(250),
        ease: cubicBezier(0.4, 0, 0.2, 1),
        overwrite: 'auto',
        onComplete,
    };

    return open
        ? gsap.fromTo(node, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, ...move })
        : gsap.to(node, { height: 0, opacity: 0, ...move });
}
