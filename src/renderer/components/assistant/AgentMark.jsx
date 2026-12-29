import { useEffect, useMemo, useRef, useState } from 'react';
import { agentInk, agentPalette } from '../../lib/agent-colors';
import { agentLook } from '../../lib/agent-look';
import { REST, cachedFaceSnapshot, drawFace, faceSnapshot, isFaceReady } from './face/renderer';
import FallbackFace from './face/fallback';

/**
 * An agent's mark: a sculptural 3D colored abstract face drawn live in WebGL2
 * (`face/renderer.js`).
 *
 * - Still marks (tabs, list rows, switcher, picker tiles) render once per
 *   look and size into a cached PNG data URL, or into a CSS mask when `mono`.
 * - Animated marks (Home, empty conversation, AgentEditorView, Inventory) follow
 *   the pointer in 3D with eye-gaze lead, animate organic idle expressions
 *   (blinks, winks, curious tilts, happy smiles, subtle glances), and react
 *   playfully when hovered or clicked.
 */

function usePixelRatio() {
    const [ratio, setRatio] = useState(() => window.devicePixelRatio || 1);
    useEffect(() => {
        let query = null;
        const listen = () => {
            query?.removeEventListener('change', update);
            query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
            query.addEventListener('change', update);
        };
        function update() {
            setRatio(window.devicePixelRatio || 1);
            listen();
        }
        listen();
        return () => query?.removeEventListener('change', update);
    }, []);
    return ratio;
}

const stillMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---- Shared pointer tracker ----------------------------------------------- */

const pointer = { x: 0, y: 0, inside: false, movedAt: 0 };
const pointerListeners = new Set();
let following = 0;
const notifyPointer = () => {
    for (const listener of pointerListeners) listener();
};
const onPointerMove = (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.inside = true;
    pointer.movedAt = performance.now();
    notifyPointer();
};
const onPointerLeave = () => {
    pointer.inside = false;
    notifyPointer();
};

function followPointer(onActivity) {
    if (onActivity) pointerListeners.add(onActivity);
    if (following++ === 0) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('blur', onPointerLeave);
    }
    return () => {
        if (onActivity) pointerListeners.delete(onActivity);
        if (--following > 0) return;
        window.removeEventListener('pointermove', onPointerMove);
        document.documentElement.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('blur', onPointerLeave);
    };
}

/* ---- Theme observer for monochrome live marks ----------------------------- */

const themeListeners = new Set();
let themeObserver = null;

function onThemeChange(listener) {
    themeListeners.add(listener);
    if (!themeObserver) {
        themeObserver = new MutationObserver(() => { for (const fn of themeListeners) fn(); });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    }
    return () => themeListeners.delete(listener);
}

/* ---- Motion & dynamic expression parameters ------------------------------- */

const LOOK = { yaw: 28, pitch: 15, level: 3, reachX: 380, reachY: 300 };
const SWAY = { yaw: 2.0, pitch: 1.0 };
const LAG = 0.20;
const TARGET_FPS = 30;
const POINTER_IDLE_MS = 1400;
const GROW = 1.12;

const CLICK_REACTIONS = ['winkR', 'happy', 'curious', 'twirl', 'winkL'];
const IDLE_MOODS = ['winkR', 'winkL', 'curiousL', 'curiousR', 'happy', 'glance'];

function smoothWindow(t, total, edge = 0.2) {
    const u = Math.max(0, Math.min(1, t / total));
    const fadeIn = Math.min(1, u / edge);
    const fadeOut = Math.min(1, (1 - u) / edge);
    const s = Math.min(fadeIn, fadeOut);
    return s * s * (3 - 2 * s);
}

function LiveMark({ size, shape, finish, palette, mono, ratio, tint, active = true, greet = false, wrapperProps }) {
    const wrapper = useRef(null);
    const canvas = useRef(null);
    const reactionRef = useRef(null);
    const hoveredRef = useRef(false);
    const clickIndexRef = useRef(0);
    const wakeRef = useRef(null);
    const [fallback, setFallback] = useState(false);
    const canvasSize = size * GROW;
    const pixels = Math.max(12, Math.round(canvasSize * ratio));

    // Trigger bespoke joyful greeting animation when a new agent is born
    useEffect(() => {
        if (!greet || !active) return;
        reactionRef.current = {
            kind: 'greet',
            start: performance.now(),
            duration: 1500,
            bounce: 1,
        };
        wakeRef.current?.();
    }, [greet, active]);

    const triggerClickReaction = () => {
        if (!active) return;
        const kind = CLICK_REACTIONS[clickIndexRef.current % CLICK_REACTIONS.length];
        clickIndexRef.current += 1;
        reactionRef.current = {
            kind,
            start: performance.now(),
            duration: kind === 'twirl' ? 920 : kind === 'curious' ? 1350 : 1050,
            bounce: 1,
        };
        wakeRef.current?.();
    };

    useEffect(() => {
        const node = canvas.current;
        if (!node) return undefined;
        let colour = getComputedStyle(wrapper.current).color;
        let yaw = REST.yaw;
        let pitch = REST.pitch;
        let roll = 0;
        let gazeX = 0.012;
        let gazeY = 0;
        let happy = 0;
        let curiosity = 0;
        let smile = 0;
        let squish = 0;
        let last = performance.now();
        let frame = 0;
        let wakeTimer = 0;
        let onScreen = true;
        let alive = true;

        // Autonomous blink & organic idle mood timers
        let nextBlink = last + 3200 + Math.random() * 3400;
        let blinkStart = -1;
        const BLINK_MS = 180;

        let nextMood = last + 8000 + Math.random() * 7000;
        let idleMood = null;
        let glanceDir = { yaw: 0, pitch: 0, gx: 0, gy: 0 };

        const canRun = () => alive && active && onScreen && !document.hidden;

        const clearWake = () => {
            if (wakeTimer) {
                clearTimeout(wakeTimer);
                wakeTimer = 0;
            }
        };

        const stop = () => {
            clearWake();
            if (frame) {
                cancelAnimationFrame(frame);
                frame = 0;
            }
        };

        const ACTIVE_WINDOW_MS = 15_000;
        const scheduleSleepWake = (now) => {
            clearWake();
            if (!canRun()) return;
            // Only wake for autonomous blinks/moods while the user was recently
            // interacting; at true idle, stay asleep so WebGL2 releases cleanly.
            if (!hoveredRef.current && (!pointer.movedAt || now - pointer.movedAt >= ACTIVE_WINDOW_MS)) return;
            const soonest = Math.min(nextBlink, nextMood);
            const delay = Math.max(80, Math.round(soonest - now));
            wakeTimer = setTimeout(() => {
                wakeTimer = 0;
                start();
            }, delay);
        };

        const start = () => {
            if (!canRun() || frame) return;
            clearWake();
            last = performance.now();
            frame = requestAnimationFrame(tick);
        };

        const paint = (blinkL, blinkR, spinYaw = 0) => {
            const ok = drawFace(node, {
                shape,
                finish,
                yaw: yaw + spinYaw,
                pitch,
                roll,
                gazeX,
                gazeY,
                blinkL,
                blinkR,
                happy,
                curiosity,
                smile,
                squish,
                ...palette,
                mono,
                line: colour,
                size,
            });
            if (!ok && alive) setFallback(true);
            return ok;
        };

        const tick = (now) => {
            frame = 0;
            if (!canRun() || !wrapper.current) return;

            // Check click reaction lifecycle
            let react = reactionRef.current;
            if (react && now - react.start >= react.duration) {
                reactionRef.current = null;
                react = null;
            }

            // Trigger autonomous idle mood when not reacting to a click
            if (!react && !idleMood && now >= nextMood) {
                const kind = IDLE_MOODS[Math.floor(Math.random() * IDLE_MOODS.length)];
                idleMood = {
                    kind,
                    start: now,
                    duration: kind.startsWith('wink') ? 760 : kind === 'happy' ? 1250 : 1750,
                };
                if (kind === 'glance') {
                    const side = Math.random() < 0.5 ? -1 : 1;
                    glanceDir = {
                        yaw: side * (16 + Math.random() * 10),
                        pitch: (Math.random() - 0.4) * 10,
                        gx: side * 0.045,
                        gy: (Math.random() - 0.5) * 0.025,
                    };
                }
            }
            if (idleMood && (react || now - idleMood.start >= idleMood.duration)) {
                idleMood = null;
                nextMood = now + 9000 + Math.random() * 7000;
            }

            // Natural blinking
            let blinkBase = 0;
            if (!react && (!idleMood || idleMood.kind === 'glance')) {
                if (blinkStart < 0 && now >= nextBlink) blinkStart = now;
                if (blinkStart >= 0) {
                    const elapsed = now - blinkStart;
                    if (elapsed >= BLINK_MS) {
                        blinkStart = -1;
                        const quick = Math.random() < 0.18;
                        nextBlink = now + (quick ? 240 : 3600 + Math.random() * 4000);
                    } else {
                        blinkBase = Math.sin((elapsed / BLINK_MS) * Math.PI);
                    }
                }
            }

            if (now - last < 1000 / TARGET_FPS - 2) {
                frame = requestAnimationFrame(tick);
                return;
            }
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;

            const trackingPointer = pointer.inside && (now - pointer.movedAt) < POINTER_IDLE_MS;

            let targetYaw = REST.yaw;
            let targetPitch = REST.pitch;
            let targetRoll = 0;
            let targetGazeX = 0.012;
            let targetGazeY = 0;
            let targetHappy = hoveredRef.current ? 0.25 : 0;
            let targetCuriosity = 0;
            let targetSmile = hoveredRef.current ? 0.35 : 0;
            let targetSquish = 0;
            let blinkL = blinkBase;
            let blinkR = blinkBase;
            let spinYaw = 0;

            if (trackingPointer || hoveredRef.current) {
                const box = wrapper.current.getBoundingClientRect();
                const nx = Math.tanh((pointer.x - (box.left + box.width / 2)) / LOOK.reachX);
                const ny = Math.tanh((pointer.y - (box.top + box.height / 2)) / LOOK.reachY);
                targetYaw = LOOK.yaw * nx;
                targetPitch = LOOK.level + LOOK.pitch * ny;
                targetGazeX = nx * 0.05;
                targetGazeY = -ny * 0.032;
            }

            // Apply organic idle expression
            if (idleMood) {
                const elapsed = now - idleMood.start;
                const w = smoothWindow(elapsed, idleMood.duration, 0.24);
                if (idleMood.kind === 'winkR') {
                    blinkR = Math.max(blinkR, w);
                    targetRoll += 6.5 * w;
                    targetSmile = Math.max(targetSmile, 0.65 * w);
                } else if (idleMood.kind === 'winkL') {
                    blinkL = Math.max(blinkL, w);
                    targetRoll -= 6.5 * w;
                    targetSmile = Math.max(targetSmile, 0.65 * w);
                } else if (idleMood.kind === 'curiousL') {
                    targetCuriosity = 0.85 * w;
                    targetRoll += 7.5 * w;
                } else if (idleMood.kind === 'curiousR') {
                    targetCuriosity = -0.85 * w;
                    targetRoll -= 7.5 * w;
                } else if (idleMood.kind === 'happy') {
                    targetHappy = Math.max(targetHappy, 0.92 * w);
                    targetSmile = Math.max(targetSmile, 0.72 * w);
                    targetPitch -= 3 * w;
                } else if (idleMood.kind === 'glance' && !trackingPointer) {
                    targetYaw = REST.yaw + glanceDir.yaw * w;
                    targetPitch = REST.pitch + glanceDir.pitch * w;
                    targetGazeX = glanceDir.gx * w;
                    targetGazeY = glanceDir.gy * w;
                }
            }

            // Apply interactive click reaction (with damped spring bounce)
            if (react) {
                const elapsed = now - react.start;
                const u = Math.min(1, elapsed / react.duration);
                const w = smoothWindow(elapsed, react.duration, 0.16);
                // Crisp tactile spring squish on impact
                const sT = elapsed / 1000;
                targetSquish = Math.exp(-sT * 9.5) * Math.sin(sT * 26.0) * 0.11;

                if (react.kind === 'greet') {
                    // Two-beat welcome: playful wink & tilt, then warm joyful happy arcs
                    const winkPhase = smoothWindow(elapsed, 720, 0.25);
                    const happyPhase = elapsed > 460 ? smoothWindow(elapsed - 460, react.duration - 460, 0.28) : 0;
                    blinkR = Math.max(blinkR, winkPhase);
                    targetHappy = Math.max(targetHappy, happyPhase * 0.96);
                    targetSmile = Math.max(targetSmile, Math.max(winkPhase, happyPhase) * 0.92);
                    targetRoll = 7.5 * winkPhase - 2.5 * happyPhase;
                    targetPitch -= 4 * happyPhase;
                } else if (react.kind === 'winkR') {
                    blinkR = Math.max(blinkR, w);
                    targetRoll = 9 * w;
                    targetSmile = Math.max(targetSmile, 0.88 * w);
                } else if (react.kind === 'winkL') {
                    blinkL = Math.max(blinkL, w);
                    targetRoll = -9 * w;
                    targetSmile = Math.max(targetSmile, 0.88 * w);
                } else if (react.kind === 'happy') {
                    targetHappy = Math.max(targetHappy, 1.0 * w);
                    targetSmile = Math.max(targetSmile, 0.92 * w);
                    targetPitch -= 5 * w;
                } else if (react.kind === 'curious') {
                    targetCuriosity = 0.95 * w;
                    targetRoll = -10 * w;
                    targetYaw += 10 * w;
                } else if (react.kind === 'twirl') {
                    const ease = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
                    spinYaw = ease * 360;
                    targetHappy = Math.max(targetHappy, 0.85 * w);
                    targetSmile = Math.max(targetSmile, 0.8 * w);
                }
            }

            const activeMotion = trackingPointer || hoveredRef.current || Boolean(react) || Boolean(idleMood) || blinkStart >= 0;
            if (activeMotion) {
                const t = now / 1000;
                targetYaw += SWAY.yaw * Math.sin(t * 0.85);
                targetPitch += SWAY.pitch * Math.sin(t * 0.65 + 1.2);
            }

            const k = 1 - Math.exp(-dt / LAG);
            const kFast = 1 - Math.exp(-dt / 0.08);
            yaw += (targetYaw - yaw) * k;
            pitch += (targetPitch - pitch) * k;
            roll += (targetRoll - roll) * k;
            gazeX += (targetGazeX - gazeX) * Math.min(1, k * 1.35);
            gazeY += (targetGazeY - gazeY) * Math.min(1, k * 1.35);
            happy += (targetHappy - happy) * kFast;
            curiosity += (targetCuriosity - curiosity) * kFast;
            smile += (targetSmile - smile) * kFast;
            squish += (targetSquish - squish) * Math.min(1, kFast * 1.5);

            const settling = Math.abs(targetYaw - yaw) > 0.25
                || Math.abs(targetPitch - pitch) > 0.25
                || Math.abs(targetRoll - roll) > 0.25
                || Math.abs(targetGazeX - gazeX) > 0.002
                || Math.abs(targetGazeY - gazeY) > 0.002
                || Math.abs(targetHappy - happy) > 0.01
                || Math.abs(targetCuriosity - curiosity) > 0.01
                || Math.abs(targetSmile - smile) > 0.01
                || Math.abs(squish) > 0.003;

            if (!activeMotion && !settling) {
                // Snap cleanly to resting pose, paint once, and sleep until the next blink, mood or pointer move.
                yaw = REST.yaw;
                pitch = REST.pitch;
                roll = 0;
                gazeX = 0.012;
                gazeY = 0;
                happy = 0;
                curiosity = 0;
                smile = 0;
                squish = 0;
                paint(0, 0, 0);
                scheduleSleepWake(now);
                return;
            }

            paint(blinkL, blinkR, spinYaw);
            frame = requestAnimationFrame(tick);
        };

        wakeRef.current = start;
        // On cold boot, paint from the persisted resting PNG so Home never spins
        // up a WebGL2 context until the user moves the pointer, hovers, or clicks.
        const cachedRest = !greet && !mono
            ? cachedFaceSnapshot({ shape, finish, ...palette, mono: false, size, pixels })
            : null;
        if (cachedRest) {
            const img = new Image();
            img.onload = () => {
                if (!alive || frame) return;
                const ctx = node.getContext('2d');
                if (!ctx) return;
                ctx.clearRect(0, 0, node.width, node.height);
                ctx.drawImage(img, 0, 0, node.width, node.height);
            };
            img.onerror = () => {
                if (!alive || frame) return;
                paint(0, 0, 0);
            };
            img.src = cachedRest;
        } else {
            const drew = paint(0, 0, 0);
            if (drew && !mono) {
                // Warm the resting snapshot once so future launches skip WebGL2,
                // and fall back to the SVG mark if WebGL2 produced a blank frame.
                const snap = faceSnapshot({ shape, finish, ...palette, mono: false, size, pixels });
                if (!snap && alive) setFallback(true);
            }
        }

        const onDocumentVisibility = () => {
            if (canRun()) start();
            else stop();
        };

        const visibility = new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            if (canRun()) start();
            else stop();
        });
        visibility.observe(node);
        const stopFollowing = active ? followPointer(start) : null;
        const stopTheme = mono ? onThemeChange(() => {
            if (!wrapper.current) return;
            colour = getComputedStyle(wrapper.current).color;
            if (!active) paint(0, 0, 0);
        }) : null;
        document.addEventListener('visibilitychange', onDocumentVisibility);
        if (canRun()) scheduleSleepWake(performance.now());

        return () => {
            alive = false;
            if (wakeRef.current === start) wakeRef.current = null;
            stop();
            visibility.disconnect();
            stopFollowing?.();
            stopTheme?.();
            document.removeEventListener('visibilitychange', onDocumentVisibility);
        };
    }, [shape, finish, palette.from, palette.to, palette.deep, palette.eye, mono, size, canvasSize, pixels, tint, active]);

    const interactiveProps = active
        ? {
            onClick: triggerClickReaction,
            onPointerEnter: () => {
                hoveredRef.current = true;
                wakeRef.current?.();
            },
            onPointerLeave: () => {
                hoveredRef.current = false;
                wakeRef.current?.();
            },
            style: { ...wrapperProps.style, cursor: 'pointer' },
        }
        : {};

    if (fallback) {
        return (
            <span ref={wrapper} {...wrapperProps}>
                <FallbackFace shape={shape} finish={finish} {...palette} mono={mono} />
            </span>
        );
    }

    return (
        <span ref={wrapper} {...wrapperProps} {...interactiveProps}>
            <canvas
                ref={canvas}
                width={pixels}
                height={pixels}
                className="agent-mark-canvas"
                style={{
                    width: canvasSize,
                    height: canvasSize,
                    left: (size - canvasSize) / 2,
                    top: (size - canvasSize) / 2,
                }}
            />
        </span>
    );
}

function StillMark({ size, shape, finish, palette, mono, pixels, wrapperProps }) {
    const key = `${shape}|${finish}|${palette.from}|${palette.to}|${palette.deep || ''}|${palette.eye || ''}|${mono ? 1 : 0}|${size}|${pixels}`;
    const cached = cachedFaceSnapshot({
        shape,
        finish,
        ...palette,
        mono,
        size,
        pixels,
    });
    const [generated, setGenerated] = useState(() => (cached ? { key, url: cached } : null));
    const [imgBroken, setImgBroken] = useState(false);

    useEffect(() => {
        setImgBroken(false);
        const hit = cachedFaceSnapshot({
            shape,
            finish,
            ...palette,
            mono,
            size,
            pixels,
        });
        if (hit) {
            setGenerated({ key, url: hit });
            return undefined;
        }
        // Defer first-ever WebGL2 snapshot generation past React's paint so
        // opening a tab never stalls on shader compilation.
        let cancelled = false;
        const generate = () => {
            if (cancelled) return;
            const rendered = faceSnapshot({
                shape,
                finish,
                ...palette,
                mono,
                size,
                pixels,
            });
            if (!cancelled && rendered) setGenerated({ key, url: rendered });
        };
        const timer = typeof requestIdleCallback === 'function'
            ? requestIdleCallback(generate, { timeout: 200 })
            : setTimeout(generate, 16);
        return () => {
            cancelled = true;
            if (typeof cancelIdleCallback === 'function') cancelIdleCallback(timer);
            else clearTimeout(timer);
        };
    }, [key, shape, finish, palette.from, palette.to, palette.deep, palette.eye, mono, size, pixels]);

    const resolvedUrl = !imgBroken ? (cached || (generated?.key === key ? generated.url : null)) : null;

    if (mono) {
        const mask = resolvedUrl ? { WebkitMaskImage: `url(${resolvedUrl})`, maskImage: `url(${resolvedUrl})` } : undefined;
        return (
            <span {...wrapperProps}>
                {resolvedUrl ? (
                    <span className="agent-mark-layer agent-mark-lines" style={mask} />
                ) : (
                    <FallbackFace shape={shape} finish={finish} {...palette} mono />
                )}
            </span>
        );
    }

    return (
        <span {...wrapperProps}>
            {resolvedUrl ? (
                <img
                    src={resolvedUrl}
                    alt=""
                    draggable={false}
                    className="agent-mark-img"
                    onError={() => setImgBroken(true)}
                />
            ) : (
                <FallbackFace shape={shape} finish={finish} {...palette} mono={mono} />
            )}
        </span>
    );
}

export default function AgentMark({ size = 18, animated = false, active = true, mono = false, greet = false, look = null, className = '' }) {
    const { color, shape, finish } = agentLook(look);
    const palette = useMemo(() => agentPalette(color), [color]);
    const ink = agentInk(color);
    const canDraw = isFaceReady();
    const ratio = usePixelRatio();
    const pixels = Math.max(12, Math.round(size * ratio));
    const live = animated && !stillMotion();

    const wrapperProps = {
        'aria-hidden': 'true',
        className: `agent-mark ${mono ? '' : 'agent-mark-ink'} ${className}`,
        style: {
            width: size,
            height: size,
            ...(mono ? null : { '--agent-ink': ink.line, '--agent-ink-dark': ink.lineDark }),
        },
    };

    if (!canDraw) {
        return (
            <span {...wrapperProps}>
                <FallbackFace shape={shape} finish={finish} {...palette} mono={mono} />
            </span>
        );
    }

    if (live) {
        return (
            <LiveMark
                size={size}
                shape={shape}
                finish={finish}
                palette={palette}
                mono={mono}
                ratio={ratio}
                tint={mono ? 'mono' : `${palette.from}/${palette.to}`}
                active={active}
                greet={greet}
                wrapperProps={wrapperProps}
            />
        );
    }

    return (
        <StillMark
            size={size}
            shape={shape}
            finish={finish}
            palette={palette}
            mono={mono}
            pixels={pixels}
            wrapperProps={wrapperProps}
        />
    );
}
