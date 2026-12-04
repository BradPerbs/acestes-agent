/**
 * The colours an agent can wear.
 *
 * Each preset defines a luminous gradient pair (`from` and `to`) used by the
 * 3D abstract face renderer (`agentPalette`) as well as readable accent inks
 * for UI highlights (`agentInk`). White and black render as sculptural
 * porcelain and obsidian forms with crisp contrasting eyes.
 *
 * Besides the presets, an agent can wear any custom `#RRGGBB` colour, from
 * which both its 3D shading palette and theme-safe UI inks are derived.
 */
export const AGENT_COLORS = [
    { id: 'sky', label: 'Sky', from: '#307AF0', to: '#38D2F2', deep: '#173E8F', eye: '#FFFFFF', glow: '#7DD3FC' },
    { id: 'violet', label: 'Violet', from: '#7C3AED', to: '#C084FC', deep: '#431D94', eye: '#FFFFFF', glow: '#D8B4FE' },
    { id: 'emerald', label: 'Emerald', from: '#059669', to: '#34D399', deep: '#064E3B', eye: '#FFFFFF', glow: '#6EE7B7' },
    { id: 'amber', label: 'Amber', from: '#D97706', to: '#FBBF24', deep: '#7C3A06', eye: '#FFFFFF', glow: '#FDE68A' },
    { id: 'rose', label: 'Rose', from: '#E11D48', to: '#FB7185', deep: '#7E102C', eye: '#FFFFFF', glow: '#FDA4AF' },
    { id: 'orange', label: 'Orange', from: '#EA580C', to: '#FB923C', deep: '#822909', eye: '#FFFFFF', glow: '#FDBA74' },
    { id: 'teal', label: 'Teal', from: '#0D9488', to: '#5EEAD4', deep: '#0F4D49', eye: '#FFFFFF', glow: '#99F6E4' },
    { id: 'slate', label: 'Slate', from: '#475569', to: '#94A3B8', deep: '#1E293B', eye: '#FFFFFF', glow: '#CBD5E1' },
    {
        id: 'white',
        label: 'White',
        from: '#DFE4EE',
        to: '#FAFBFD',
        deep: '#9AA6BC',
        eye: '#18181B',
        glow: '#60A5FA',
        ink: { line: '#F4F4F5', lineDark: '#F4F4F5', paper: '#18181B' },
    },
    {
        id: 'black',
        label: 'Black',
        from: '#232530',
        to: '#4C5266',
        deep: '#07080D',
        eye: '#F8FAFC',
        glow: '#E2E8F0',
        ink: { line: '#18181B', lineDark: '#18181B', paper: '#FFFFFF' },
    },
];

/**
 * The 3D material finish of the agent's face:
 * - `satin`: velvety soft-touch ceramic / matte tactile 3D (default)
 * - `gloss`: polished studio porcelain / lacquered acrylic
 * - `glass`: frosted luminous translucent 3D crystal
 */
export const AGENT_FINISHES = ['satin', 'gloss', 'glass'];

const BY_ID = Object.fromEntries(AGENT_COLORS.map(color => [color.id, color]));

/** What UI accent ink has to stand out against: the light page, and the dark one's base. */
const LIGHT_GROUND = '#FFFFFF';
const DARK_GROUND = '#16161E';
/** How much a line has to stand out from the ground to be seen, as a contrast ratio. */
const SEEN = 3;

/** Whether `value` is a colour of the person's own, `#RRGGBB`. */
export const isCustomColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** A colour of one's own as it is stored: in capitals, or null if it is not one. */
export const customColor = (value) => (isCustomColor(value) ? value.toUpperCase() : null);

/** Two colours mixed, `amount` of the way from the first to the second. */
export function mix(from, to, amount) {
    const read = (hex) => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
    const a = read(from);
    const b = read(to);
    return '#' + a.map((channel, index) => (
        Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2, '0')
    )).join('').toUpperCase();
}

/** How bright a colour looks, from 0 for black to 1 for white (WCAG relative luminance). */
export function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((index) => {
        const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How far apart two colours stand, as a contrast ratio from 1 to 21. */
export function contrast(a, b) {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}

/**
 * `hex` moved towards `towards` only as far as it takes to stand out from
 * `ground`, in twentieths, so a colour that is seen already is left as it is.
 */
function readable(hex, ground, towards) {
    for (let step = 0; step <= 20; step += 1) {
        const tried = mix(hex, towards, step / 20);
        if (contrast(tried, ground) >= SEEN) return tried;
    }
    return towards.toUpperCase();
}

/** The colour an id means, or a colour of one's own, falling back to the first one for anything else. */
export function agentColor(id) {
    if (BY_ID[id]) return BY_ID[id];
    const hex = customColor(id);
    if (!hex) return AGENT_COLORS[0];
    return {
        id: hex,
        label: hex,
        from: hex,
        // The lighter one of its family, and one that shows on the black of
        // the buddy's notch, where the light end of a colour is its dot.
        to: readable(mix(hex, '#FFFFFF', 0.4), DARK_GROUND, '#FFFFFF'),
        custom: true,
    };
}

/**
 * The 3D shading palette for `id`: body gradient (`from` -> `to`), saturated
 * shadow tone (`deep`), friendly eye color (`eye`), and visor eye glow (`glow`).
 */
export function agentPalette(id) {
    const color = agentColor(id);
    if (!color.custom) {
        return {
            from: color.from,
            to: color.to,
            deep: color.deep,
            eye: color.eye,
            glow: color.glow,
        };
    }
    const hex = color.from;
    const isLight = luminance(hex) > 0.62;
    return {
        from: hex,
        to: mix(hex, '#FFFFFF', 0.36),
        deep: isLight ? mix(hex, '#7C879C', 0.40) : mix(hex, '#090B14', 0.48),
        eye: isLight ? '#18181B' : '#FFFFFF',
        glow: isLight ? '#38BDF8' : mix(hex, '#FFFFFF', 0.55),
    };
}

/** The first colour no agent in the list is wearing, or the next in turn. */
export function nextAgentColor(agents) {
    const worn = new Set((agents || []).map(agent => agent.color));
    const free = AGENT_COLORS.find(color => !worn.has(color.id));
    return (free || AGENT_COLORS[(agents?.length || 0) % AGENT_COLORS.length]).id;
}

/** Whether a colour has a hue of its own (not neutral white/black). */
export const hasHue = (id) => !agentColor(id).ink;

/**
 * Theme-safe accent ink for UI elements (such as sidebar borders and highlights).
 */
export function agentInk(id) {
    const color = agentColor(id);
    if (color.ink) return color.ink;
    return {
        line: readable(color.from, LIGHT_GROUND, '#000000'),
        lineDark: readable(mix(color.from, '#FFFFFF', 0.3), DARK_GROUND, '#FFFFFF'),
        paper: null,
    };
}
