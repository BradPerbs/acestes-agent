import { REST, drawFace, whenFaceReady } from '../components/assistant/face/renderer';
import { agentPalette } from './agent-colors';

/**
 * Sends off the boot splash, the 3D face index.html shows while the bundle
 * loads (see `.boot-splash` in input.css).
 *
 * The splash begins as a pre-rendered image so it paints before scripts run.
 * Once the app is ready, it swaps seamlessly to the live WebGL2 3D face in the
 * same pose, which gives a friendly turn and blink as it glides forward and
 * fades into the workspace.
 */

const SHAPE = 'squircle';
const FINISH = 'satin';
const COLOR = 'sky';
/** The face's size in CSS pixels. Keep in step with `.boot-splash-mark`. */
const SIZE = 128;
/** How far it comes forward, which the canvas is drawn big enough to stay sharp at. */
const FORWARD = 1.45;
/** Where it turns to on the way out: a friendly gentle turn across to the other side. */
const TO = { yaw: -22, pitch: 4 };
/** How long the live face may keep it waiting before it goes without one. */
const LIVE_WAIT = 400;

const TURN_MS = 560;
const OUT_MS = 860;

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
/** After the next frame has been painted. */
const painted = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));

let sent = false;

/**
 * Called once the app (or the lock screen, or the error screen) has rendered.
 * Safe to call more than once, and where there is no splash.
 */
export function dismissBootSplash() {
    const splash = document.getElementById('boot-splash');
    if (sent || !splash) return;
    sent = true;
    const root = document.documentElement;
    if (!root.classList.contains('booting')) {
        splash.remove();
        return;
    }

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const live = still ? Promise.resolve(false) : Promise.race([whenFaceReady(), wait(LIVE_WAIT).then(() => false)]);
    const risen = Promise.all((splash.querySelector('.boot-splash-mark')?.getAnimations() || []).map(a => a.finished));
    Promise.all([live, risen, painted()])
        .then(([ok]) => leave(splash, { still, live: ok }))
        .catch(() => leave(splash, { still: true, live: false }))
        .finally(() => root.classList.remove('booting', 'boot-light'));
}

function leave(splash, { still, live }) {
    const gone = (animation) => animation.finished.then(() => splash.remove(), () => splash.remove());

    if (still) return gone(splash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }));

    const mark = splash.querySelector('.boot-splash-mark');
    if (live) turn(splash);

    splash.querySelector('.boot-splash-track')?.animate([{ opacity: 0 }], { duration: 180, fill: 'forwards' });
    mark.animate([
        { transform: 'none', easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
        { transform: 'scale(1.03)', offset: 0.5, easing: 'cubic-bezier(0.55, 0, 0.85, 0.35)' },
        { transform: `scale(${FORWARD})` },
    ], { duration: OUT_MS, fill: 'forwards' });
    return gone(splash.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: OUT_MS * 0.5,
        delay: OUT_MS * 0.5,
        easing: 'cubic-bezier(0.4, 0, 0.6, 1)',
        fill: 'forwards',
    }));
}

/** Swap the static face for the live WebGL2 face, and turn it with a quick friendly blink. */
function turn(splash) {
    const float = splash.querySelector('.boot-splash-float');
    const drawing = splash.querySelector('.boot-splash-face');
    const canvas = document.createElement('canvas');
    canvas.className = 'boot-splash-canvas';
    canvas.width = canvas.height = Math.round(SIZE * (window.devicePixelRatio || 1) * FORWARD);
    Object.assign(canvas.style, {
        width: `${SIZE}px`,
        height: `${SIZE}px`,
        left: '0px',
        top: '0px',
    });
    const palette = agentPalette(COLOR);
    const draw = (yaw, pitch, wink = 0, smile = 0) => drawFace(canvas, {
        shape: SHAPE,
        finish: FINISH,
        size: SIZE,
        yaw,
        pitch,
        roll: wink * 5,
        blinkR: wink,
        smile,
        ...palette,
    });

    if (!draw(REST.yaw, REST.pitch, 0, 0)) return;
    float.appendChild(canvas);
    if (drawing) drawing.style.visibility = 'hidden';

    const start = performance.now();
    const step = (now) => {
        if (!canvas.isConnected) return;
        const u = Math.min(1, (now - start) / TURN_MS);
        const t = easeInOut(u);
        // Quick friendly welcome wink right around the middle of the turn
        const wink = u > 0.22 && u < 0.68 ? Math.sin(((u - 0.22) / 0.46) * Math.PI) : 0;
        draw(REST.yaw + (TO.yaw - REST.yaw) * t, REST.pitch + (TO.pitch - REST.pitch) * t, wink, wink * 0.7);
        if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
