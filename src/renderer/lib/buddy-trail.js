/**
 * What the buddy's mark leaves behind as it moves (lib/buddy-look.js's
 * MARK_TRAILS), drawn straight into a layer of its own rather than through
 * React: it changes every frame the mark moves, and only then.
 *
 *   comet     a tail of glowing dots, shrinking away behind it
 *   echo      fading copies of the mark itself, a few frames apart
 *   sparkles  little stars thrown off as it goes, each fading on its own
 *   bubbles   rings that float up from where it passed
 *
 * `move(x, y)` is told where the middle of the mark is each frame it is
 * drawn; `busy()` says whether the trail still has catching up to do once the
 * mark has stopped, so whoever drives it keeps asking for frames until then
 * and not one longer. Sparkles and bubbles animate in CSS on their own and are
 * never busy. Colours are the layer's `--buddy-*` variables.
 */

const COMET_DOTS = 12;
const ECHOES = 4;
const MOST_PARTICLES = 48;

function el(className) {
    const node = document.createElement('span');
    node.className = className;
    return node;
}

export function createTrail(layer, kind, { source = null, scale = 1 } = {}) {
    const nodes = [];
    let history = [];
    let since = 0;
    let last = null;
    let flip = 0;

    const clear = () => {
        for (const node of nodes) node.remove();
        nodes.length = 0;
        layer.querySelectorAll('.buddy-spark, .buddy-bubble-dot').forEach(node => node.remove());
    };

    const historyLength = kind === 'comet' ? COMET_DOTS * 2 + 2 : kind === 'echo' ? ECHOES * 3 + 2 : 0;

    if (kind === 'comet') {
        for (let index = 0; index < COMET_DOTS; index += 1) {
            const dot = el('buddy-trail-dot');
            const left = 1 - index / COMET_DOTS;
            const size = (3 + 7 * left) * scale;
            dot.style.width = `${size}px`;
            dot.style.height = `${size}px`;
            dot.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
            dot.style.opacity = '0';
            dot.dataset.alpha = (0.85 * left).toFixed(3);
            layer.appendChild(dot);
            nodes.push(dot);
        }
    } else if (kind === 'echo' && source) {
        const alphas = [0.42, 0.28, 0.17, 0.09];
        for (let index = 0; index < ECHOES; index += 1) {
            const ghost = el('buddy-trail-echo');
            ghost.appendChild(source.cloneNode(true));
            ghost.style.opacity = '0';
            ghost.dataset.alpha = String(alphas[index]);
            layer.appendChild(ghost);
            nodes.push(ghost);
        }
    }

    const place = (node, point, visible) => {
        node.style.transform = `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0)`;
        node.style.opacity = visible ? node.dataset.alpha : '0';
    };

    const busy = () => {
        if (!historyLength || history.length < 2) return false;
        const head = history[0];
        return history.some(point => Math.abs(point.x - head.x) + Math.abs(point.y - head.y) > 0.5);
    };

    const spawn = (x, y) => {
        const live = layer.querySelectorAll('.buddy-spark, .buddy-bubble-dot').length;
        if (live >= MOST_PARTICLES) return;
        const sparkle = kind === 'sparkles';
        const node = el(sparkle ? 'buddy-spark' : 'buddy-bubble-dot');
        const angle = Math.random() * Math.PI * 2;
        const reach = (sparkle ? 10 + Math.random() * 16 : 4 + Math.random() * 8) * scale;
        const size = (sparkle ? 5 + Math.random() * 6 : 4 + Math.random() * 7) * scale;
        node.style.left = `${x}px`;
        node.style.top = `${y}px`;
        node.style.width = `${size}px`;
        node.style.height = `${size}px`;
        node.style.setProperty('--dx', `${(Math.cos(angle) * reach).toFixed(1)}px`);
        node.style.setProperty('--dy', `${(sparkle ? Math.sin(angle) * reach : -(14 + Math.random() * 18) * scale).toFixed(1)}px`);
        node.style.setProperty('--spin', `${Math.round(Math.random() * 180 - 90)}deg`);
        flip = (flip + 1) % 3;
        node.dataset.tint = String(flip);
        const remove = () => node.remove();
        node.addEventListener('animationend', remove, { once: true });
        setTimeout(remove, 900);
        layer.appendChild(node);
    };

    return {
        kind,
        move(x, y, visible = true) {
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            if (historyLength) {
                history.unshift({ x, y });
                if (history.length > historyLength) history.length = historyLength;
                // Caught up, the tail is all under the mark: hidden, not a blob beneath it.
                const shown = visible && busy();
                const step = kind === 'comet' ? 2 : 3;
                nodes.forEach((node, index) => {
                    const point = history[Math.min(history.length - 1, (index + 1) * step)];
                    place(node, point, shown);
                });
            } else if (kind === 'sparkles' || kind === 'bubbles') {
                if (last && visible) {
                    since += Math.hypot(x - last.x, y - last.y);
                    const every = (kind === 'sparkles' ? 9 : 16) * scale;
                    // At most a few a frame, however far it jumped.
                    let made = 0;
                    while (since >= every && made < 3) {
                        since -= every;
                        made += 1;
                        spawn(x, y);
                    }
                    if (since > every) since = 0;
                }
            }
            last = { x, y };
        },
        /** Jumped (arrived from another display, say): no tail from where it was. */
        reset(x, y) {
            history = Number.isFinite(x) ? [{ x, y }] : [];
            last = Number.isFinite(x) ? { x, y } : null;
            since = 0;
            nodes.forEach(node => { node.style.opacity = '0'; });
        },
        busy() {
            return busy();
        },
        destroy: clear,
    };
}
