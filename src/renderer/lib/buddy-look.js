import { agentColor, mix } from './agent-colors.js';

/**
 * How the buddy's mark beside the cursor looks: the colour it is drawn in,
 * the shape it takes, what it leaves behind as it moves, how big it is and
 * how much it glows. Chosen on the Buddy page (settings/BuddyLookCard.jsx),
 * kept by main as `buddyMark*` (main/ai/settings.js holds the same ids, so
 * keep the lists in step), and drawn by BuddyOverlay.jsx and BuddyMarkFace.jsx.
 *
 * A colour is a little family rather than one value: `from` and `to` are the
 * two ends the shape is filled with (the same for a solid colour), `glow` is
 * the light around it, `deep` is what the bubble it says things in is filled
 * with, and `soft` its pale text. Drawings it makes on the screen are in
 * `glow` too, so the mark and what it draws stay one colour.
 */
export const MARK_COLORS = [
    { id: 'violet', from: '#a78bfa', to: '#a78bfa', glow: '#8b5cf6', deep: '#7c3aed', soft: '#ddd6fe' },
    { id: 'cyan', from: '#67e8f9', to: '#22d3ee', glow: '#06b6d4', deep: '#0e7490', soft: '#cffafe' },
    { id: 'lime', from: '#d9f99d', to: '#a3e635', glow: '#84cc16', deep: '#4d7c0f', soft: '#ecfccb' },
    { id: 'pink', from: '#fbcfe8', to: '#f472b6', glow: '#ec4899', deep: '#be185d', soft: '#fce7f3' },
    { id: 'gold', from: '#fde68a', to: '#fbbf24', glow: '#f59e0b', deep: '#b45309', soft: '#fef3c7' },
    { id: 'crimson', from: '#fca5a5', to: '#ef4444', glow: '#dc2626', deep: '#b91c1c', soft: '#fee2e2' },
    { id: 'ice', from: '#ffffff', to: '#e0f2fe', glow: '#7dd3fc', deep: '#0369a1', soft: '#f0f9ff' },
    // Black, lit from behind in white so it shows on a dark page as well.
    { id: 'ink', from: '#3f3f46', to: '#09090b', glow: '#ffffff', deep: '#18181b', soft: '#e4e4e7' },
    { id: 'sunset', from: '#fdba74', to: '#ec4899', glow: '#f472b6', deep: '#be185d', soft: '#ffe4e6', gradient: true },
    { id: 'aurora', from: '#6ee7b7', to: '#818cf8', glow: '#2dd4bf', deep: '#4338ca', soft: '#d1fae5', gradient: true },
    { id: 'neon', from: '#22d3ee', to: '#e879f9', glow: '#a855f7', deep: '#7e22ce', soft: '#f5d0fe', gradient: true },
    { id: 'fire', from: '#fde047', to: '#ef4444', glow: '#f97316', deep: '#c2410c', soft: '#ffedd5', gradient: true },
    { id: 'ocean', from: '#7dd3fc', to: '#2563eb', glow: '#3b82f6', deep: '#1d4ed8', soft: '#dbeafe', gradient: true },
    // Turns through every hue as it moves (see `hue` in BuddyOverlay's Mark).
    { id: 'rainbow', from: '#fb7185', to: '#f59e0b', glow: '#f43f5e', deep: '#e11d48', soft: '#ffe4e6', gradient: true, rainbow: true },
    // Whatever the agent it talks to wears.
    { id: 'agent', from: '#c084fc', to: '#7c3aed', glow: '#8b5cf6', deep: '#6d28d9', soft: '#ede9fe', gradient: true },
];

/**
 * The shapes. `turn` says how it is turned: 'heading' ones point the way
 * they fly and lean like a cursor at rest (by `offset` more, for one drawn
 * already leaning); 'still' ones stay upright whatever they do.
 */
export const MARK_SHAPES = [
    { id: 'arrow', turn: 'heading' },
    { id: 'pointer', turn: 'heading', offset: 35 },
    { id: 'plane', turn: 'heading' },
    { id: 'rocket', turn: 'heading' },
    { id: 'orb', turn: 'still' },
    { id: 'ghost', turn: 'still' },
    { id: 'cat', turn: 'still' },
    { id: 'ufo', turn: 'still' },
    { id: 'star', turn: 'still' },
    { id: 'heart', turn: 'still' },
    { id: 'crystal', turn: 'still' },
    { id: 'emoji', turn: 'still' },
];

export const MARK_TRAILS = ['none', 'comet', 'echo', 'sparkles', 'bubbles'];
export const MARK_SIZES = [
    { id: 's', scale: 0.8 },
    { id: 'm', scale: 1 },
    { id: 'l', scale: 1.3 },
    { id: 'xl', scale: 1.65 },
];
export const MARK_GLOWS = ['none', 'soft', 'neon'];

/** A few to pick from for the emoji shape; any can be typed. */
export const MARK_EMOJIS = ['\u{1F47E}', '\u{1F98A}', '\u{1F431}', '\u{1F916}', '\u{1F525}', '\u{2B50}', '\u{1F680}', '\u{1F47B}', '\u{1F984}', '\u{1F438}', '\u{1F48E}', '\u{1F355}'];
export const DEFAULT_EMOJI = MARK_EMOJIS[0];

export const DEFAULT_LOOK = { color: 'violet', shape: 'arrow', emoji: DEFAULT_EMOJI, trail: 'none', size: 'm', glow: 'soft' };

const COLOR_BY_ID = Object.fromEntries(MARK_COLORS.map(color => [color.id, color]));
const SHAPE_BY_ID = Object.fromEntries(MARK_SHAPES.map(shape => [shape.id, shape]));
const SIZE_BY_ID = Object.fromEntries(MARK_SIZES.map(size => [size.id, size]));

export const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** A colour of one's own, as the same family as the presets. */
export function colorFromHex(hex) {
    const value = hex.toUpperCase();
    return {
        id: 'custom',
        from: mix(value, '#FFFFFF', 0.35),
        to: value,
        glow: value,
        deep: mix(value, '#000000', 0.35),
        soft: mix(value, '#FFFFFF', 0.8),
        gradient: true,
    };
}

/** The agent's own colour as a family: its light end into its own. */
function colorFromAgent(agentColorId) {
    const color = agentColor(agentColorId || '');
    if (color.id === 'black') return { ...COLOR_BY_ID.ink, id: 'agent' };
    if (color.id === 'white' || !color.from) return { ...COLOR_BY_ID.ice, id: 'agent' };
    return {
        id: 'agent',
        from: color.to,
        to: color.from,
        glow: color.from,
        deep: mix(color.from, '#000000', 0.25),
        soft: mix(color.to, '#FFFFFF', 0.7),
        gradient: true,
    };
}

/** The colour a stored value means, for the agent given when it is 'agent'. */
export function colorOf(value, agentColorId) {
    if (value === 'agent') return colorFromAgent(agentColorId);
    if (isHex(value)) return colorFromHex(value);
    return COLOR_BY_ID[value] || COLOR_BY_ID.violet;
}

/** A look as stored, with anything unknown put back to the default. */
export function cleanLook(raw) {
    const look = raw && typeof raw === 'object' ? raw : {};
    return {
        color: COLOR_BY_ID[look.color] || isHex(look.color) ? look.color : DEFAULT_LOOK.color,
        shape: SHAPE_BY_ID[look.shape] ? look.shape : DEFAULT_LOOK.shape,
        emoji: typeof look.emoji === 'string' && look.emoji.trim() ? look.emoji.trim() : DEFAULT_EMOJI,
        trail: MARK_TRAILS.includes(look.trail) ? look.trail : DEFAULT_LOOK.trail,
        size: SIZE_BY_ID[look.size] ? look.size : DEFAULT_LOOK.size,
        glow: MARK_GLOWS.includes(look.glow) ? look.glow : DEFAULT_LOOK.glow,
    };
}

/** The settings' `buddyMark*` keys as a look. */
export function lookFromSettings(settings) {
    const source = settings || {};
    return cleanLook({
        color: source.buddyMarkColor,
        shape: source.buddyMarkShape,
        emoji: source.buddyMarkEmoji,
        trail: source.buddyMarkTrail,
        size: source.buddyMarkSize,
        glow: source.buddyMarkGlow,
    });
}

export const shapeOf = id => SHAPE_BY_ID[id] || SHAPE_BY_ID.arrow;
export const scaleOf = id => (SIZE_BY_ID[id] || SIZE_BY_ID.m).scale;

function alpha(hex, amount) {
    const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
    return `rgb(${r} ${g} ${b} / ${amount})`;
}

/**
 * What the overlay, or a preview of it, sets on the element the mark and its
 * trail are drawn in: the colours as CSS variables, the size, and data
 * attributes for the glow and for a rainbow.
 */
export function lookAttributes(look, agentColorId) {
    const clean = cleanLook(look);
    const color = colorOf(clean.color, agentColorId);
    return {
        style: {
            '--buddy-from': color.from,
            '--buddy-to': color.to,
            '--buddy-glow': color.glow,
            '--buddy-glow-a': alpha(color.glow, 0.8),
            '--buddy-glow-faint': alpha(color.glow, 0.14),
            '--buddy-deep': color.deep,
            '--buddy-soft': color.soft,
            '--mark-size': String(scaleOf(clean.size)),
        },
        'data-glow': clean.glow,
        'data-rainbow': color.rainbow ? 'true' : undefined,
    };
}
