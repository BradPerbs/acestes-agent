/**
 * The colours the app's own chrome is made of.
 *
 * Every dark surface in the shell is one step of a single ramp, and the Tailwind
 * palette names those steps through CSS variables rather than baking hexes into
 * the utilities (see `tailwind.config.js` and the `:root` block in `input.css`).
 * Setting the six variables here is therefore enough to retint the whole app:
 * `bg-surface-raised`, `dark:bg-neutral-800`, `dark:border-neutral-700` and the
 * rest all follow, without a single class having to change.
 *
 * Only the dark ramp is themeable. It is the one the app was designed on, and
 * light mode is Tailwind's own greys against black text; a palette that had to
 * work as both would be neither.
 */

/**
 * The steps, in the order the editor lists them. The words are catalog keys, so
 * the editor can name them in whatever language the app is set to.
 */
export const APP_COLOR_FIELDS = [
    { key: 'base', labelKey: 'appColors.base', hintKey: 'appColors.baseHint' },
    { key: 'raised', labelKey: 'appColors.raised', hintKey: 'appColors.raisedHint' },
    { key: 'control', labelKey: 'appColors.control', hintKey: 'appColors.controlHint' },
    { key: 'hover', labelKey: 'appColors.hover', hintKey: 'appColors.hoverHint' },
    { key: 'active', labelKey: 'appColors.active', hintKey: 'appColors.activeHint' },
    { key: 'muted', labelKey: 'appColors.muted', hintKey: 'appColors.mutedHint' },
];

/** The variable each step is published as. Read by the Tailwind palette. */
const CSS_VARIABLES = {
    base: '--app-base',
    raised: '--app-raised',
    control: '--app-control',
    hover: '--app-hover',
    active: '--app-active',
    muted: '--app-muted',
};

/**
 * The app's own colours, and what an untouched custom theme starts as.
 *
 * Matte charcoal neutral ramp matching Acestes Cloud's dark mode. Keep in step
 * with the `:root` block in input.css.
 */
export const DEFAULT_APP_COLORS = {
    base: '#131315',
    raised: '#1c1c1e',
    control: '#27272a',
    hover: '#323236',
    active: '#3f3f44',
    muted: '#8e8e93',
};

const TOKYO_NIGHT_APP_COLORS = {
    base: '#16161e',
    raised: '#1a1b26',
    control: '#24283b',
    hover: '#2f334d',
    active: '#3b4261',
    muted: '#565f89',
};

/**
 * True black with no tint at all, for OLED screens and dark rooms. Steps are
 * closer than the default ramp's because the eye splits greys this dark finely.
 */
const BLACK_APP_COLORS = { base: '#000000', raised: '#0a0a0a', control: '#141414', hover: '#1f1f1f', active: '#2a2a2a', muted: '#6e6e6e' };

/**
 * What the app comes up in before anyone has chosen: the matte charcoal Dark
 * theme matching Acestes Cloud. Only a fallback for an empty store; a theme
 * someone has picked is kept. public/boot.js cannot import this and repeats
 * both (the theme, and #131315 as the window colour), as does the frame's
 * backgroundColor in main; keep them in step.
 */
export const INITIAL_THEME = 'dark';
export const INITIAL_APP_COLORS = DEFAULT_APP_COLORS;

/**
 * Palettes to start from. Each is the same six-step ramp as the default, so
 * picking one is a complete theme rather than a hue the rest has to be matched
 * to by hand.
 */
export const APP_COLOR_PRESETS = [
    { id: 'cloud-matte', label: 'Cloud Matte', colors: DEFAULT_APP_COLORS },
    { id: 'tokyo-night', label: 'Tokyo Night', colors: TOKYO_NIGHT_APP_COLORS },
    {
        id: 'claude',
        label: 'Claude',
        colors: { base: '#141413', raised: '#1e1e1c', control: '#30302e', hover: '#3e3e3a', active: '#4d4c48', muted: '#87867f' },
    },
    // Matches the Antigravity shell: cool charcoal sidebar/chrome (#111114)
    // framing a near-black inset canvas (#070708), with #262629 pills/borders.
    {
        id: 'antigravity',
        label: 'Antigravity',
        colors: { base: '#111114', raised: '#070708', control: '#262629', hover: '#2f2f34', active: '#3a3a41', muted: '#87888e' },
    },
    {
        id: 'midnight',
        label: 'Midnight',
        colors: { base: '#111219', raised: '#1a1b26', control: '#24253a', hover: '#2e3049', active: '#3b3d5c', muted: '#565982' },
    },
    {
        id: 'graphite',
        label: 'Graphite',
        colors: { base: '#0d0d0f', raised: '#16161a', control: '#212127', hover: '#2b2b33', active: '#383840', muted: '#6b6b78' },
    },
    { id: 'black', label: 'Black', colors: BLACK_APP_COLORS },
    {
        id: 'nord',
        label: 'Nord',
        colors: { base: '#232831', raised: '#2e3440', control: '#3b4252', hover: '#434c5e', active: '#4c566a', muted: '#7c89a3' },
    },
    {
        id: 'dracula',
        label: 'Dracula',
        colors: { base: '#1a1b23', raised: '#282a36', control: '#343746', hover: '#414458', active: '#565a72', muted: '#6272a4' },
    },
    {
        id: 'catppuccin',
        label: 'Catppuccin',
        colors: { base: '#181825', raised: '#1e1e2e', control: '#313244', hover: '#45475a', active: '#585b70', muted: '#7f849c' },
    },
    {
        id: 'rose-pine',
        label: 'Rosé Pine',
        colors: { base: '#16141f', raised: '#191724', control: '#26233a', hover: '#322f4a', active: '#403d52', muted: '#6e6a86' },
    },
    {
        id: 'gruvbox',
        label: 'Gruvbox',
        colors: { base: '#1d2021', raised: '#282828', control: '#3c3836', hover: '#504945', active: '#665c54', muted: '#928374' },
    },
    {
        id: 'everforest',
        label: 'Everforest',
        colors: { base: '#232a2e', raised: '#2d353b', control: '#3d484d', hover: '#475258', active: '#56635f', muted: '#859289' },
    },
    {
        id: 'solarized',
        label: 'Solarized',
        colors: { base: '#00212b', raised: '#002b36', control: '#073642', hover: '#0f4a58', active: '#175c6c', muted: '#7d9295' },
    },
    {
        id: 'one-dark',
        label: 'One Dark',
        colors: { base: '#21252b', raised: '#282c34', control: '#31363f', hover: '#3a404b', active: '#474e5d', muted: '#6b7384' },
    },
    {
        id: 'monokai',
        label: 'Monokai',
        colors: { base: '#1e1f1c', raised: '#272822', control: '#34352d', hover: '#3e3d32', active: '#49483e', muted: '#75715e' },
    },
    {
        id: 'github-dark',
        label: 'GitHub Dark',
        colors: { base: '#010409', raised: '#0d1117', control: '#161b22', hover: '#21262d', active: '#30363d', muted: '#7d8590' },
    },
    {
        id: 'ayu-mirage',
        label: 'Ayu Mirage',
        colors: { base: '#1a1f29', raised: '#1f2430', control: '#272d38', hover: '#2f3746', active: '#3a4458', muted: '#707a8c' },
    },
    {
        id: 'kanagawa',
        label: 'Kanagawa',
        colors: { base: '#16161d', raised: '#1f1f28', control: '#2a2a37', hover: '#363646', active: '#4a4a5e', muted: '#727169' },
    },
    {
        id: 'palenight',
        label: 'Palenight',
        colors: { base: '#1f2233', raised: '#292d3e', control: '#32364a', hover: '#3c4157', active: '#444267', muted: '#676e95' },
    },
    {
        id: 'night-owl',
        label: 'Night Owl',
        colors: { base: '#010e1a', raised: '#011627', control: '#0b2942', hover: '#13344f', active: '#1d3b53', muted: '#5f7e97' },
    },
    {
        id: 'horizon',
        label: 'Horizon',
        colors: { base: '#16161c', raised: '#1c1e26', control: '#232530', hover: '#2e303e', active: '#3b3e51', muted: '#6c6f93' },
    },
    {
        id: 'synthwave',
        label: 'Synthwave',
        colors: { base: '#1e1a2b', raised: '#262335', control: '#2f2a43', hover: '#372f52', active: '#463a66', muted: '#848bbd' },
    },
    {
        id: 'cobalt',
        label: 'Cobalt',
        colors: { base: '#122738', raised: '#193549', control: '#1f4662', hover: '#25506e', active: '#2d5b7c', muted: '#7896ad' },
    },
    {
        id: 'ocean',
        label: 'Ocean',
        colors: { base: '#08131f', raised: '#0d1b2a', control: '#1b263b', hover: '#24354f', active: '#2e4363', muted: '#6f83a3' },
    },
    {
        id: 'amethyst',
        label: 'Amethyst',
        colors: { base: '#14111f', raised: '#1c1830', control: '#292244', hover: '#362d5a', active: '#443873', muted: '#8478c0' },
    },
    {
        id: 'ember',
        label: 'Ember',
        colors: { base: '#17110f', raised: '#211917', control: '#332624', hover: '#423230', active: '#543f3c', muted: '#96736c' },
    },
    {
        id: 'slate',
        label: 'Slate',
        colors: { base: '#0b1120', raised: '#0f172a', control: '#1e293b', hover: '#273449', active: '#334155', muted: '#64748b' },
    },
    {
        id: 'moss',
        label: 'Moss',
        colors: { base: '#0f1712', raised: '#151f19', control: '#1f2d24', hover: '#29392f', active: '#34473b', muted: '#6b8a75' },
    },
    {
        id: 'wine',
        label: 'Wine',
        colors: { base: '#1a0f14', raised: '#22141b', control: '#321e28', hover: '#402734', active: '#523243', muted: '#9a6b82' },
    },

    // The vivid ones: still the same six-step ramp, but with a strong cast all
    // the way up and a muted step that carries the colour, so the whole shell
    // reads as that theme rather than as a grey with a hint of it.
    ...[
        { id: 'cyberpunk', label: 'Cyberpunk', colors: { base: '#0d0221', raised: '#140433', control: '#22084b', hover: '#300e63', active: '#43177e', muted: '#c86bfa' } },
        { id: 'matrix', label: 'Matrix', colors: { base: '#000a03', raised: '#02120a', control: '#062012', hover: '#0b2e1a', active: '#123d23', muted: '#3fbf6a' } },
        { id: 'vaporwave', label: 'Vaporwave', colors: { base: '#1a0b2e', raised: '#231040', control: '#321957', hover: '#41236e', active: '#542e88', muted: '#ff7ad9' } },
        { id: 'abyss', label: 'Abyss', colors: { base: '#020d14', raised: '#04161f', control: '#08242f', hover: '#0d3240', active: '#134252', muted: '#4fb0c6' } },
        { id: 'aurora', label: 'Aurora', colors: { base: '#061316', raised: '#0a1d21', control: '#102c30', hover: '#173a3d', active: '#204a4a', muted: '#6fd1b0' } },
        { id: 'nebula', label: 'Nebula', colors: { base: '#0b0a1f', raised: '#12102e', control: '#1d1a45', hover: '#29245c', active: '#362f75', muted: '#9d8cff' } },
        { id: 'synth-sunset', label: 'Synth Sunset', colors: { base: '#1a0d1f', raised: '#24112b', control: '#35183d', hover: '#47204f', active: '#5b2a63', muted: '#ff9a76' } },
        { id: 'inferno', label: 'Inferno', colors: { base: '#140604', raised: '#1f0a06', control: '#31120b', hover: '#421a10', active: '#572416', muted: '#e0784f' } },
        { id: 'blood-moon', label: 'Blood Moon', colors: { base: '#0f0507', raised: '#19080c', control: '#290e14', hover: '#38131c', active: '#4a1a25', muted: '#d0576f' } },
        { id: 'amber-crt', label: 'Amber CRT', colors: { base: '#0f0a00', raised: '#171000', control: '#261a02', hover: '#342405', active: '#443008', muted: '#e0a52e' } },
        { id: 'toxic', label: 'Toxic', colors: { base: '#0a0f03', raised: '#111a05', control: '#1b2909', hover: '#25380d', active: '#314912', muted: '#a6e22e' } },
        { id: 'glacier', label: 'Glacier', colors: { base: '#0a121a', raised: '#0f1a24', control: '#182836', hover: '#213547', active: '#2c445a', muted: '#9cc6e4' } },
        { id: 'sakura', label: 'Sakura', colors: { base: '#1c1016', raised: '#26151d', control: '#36202a', hover: '#452a37', active: '#573646', muted: '#f0a3c4' } },
        { id: 'bubblegum', label: 'Bubblegum', colors: { base: '#1a0d18', raised: '#261223', control: '#381b33', hover: '#4a2444', active: '#5e2f57', muted: '#ff8fd8' } },
        { id: 'mint', label: 'Mint', colors: { base: '#07130f', raised: '#0b1c16', control: '#122a21', hover: '#19382c', active: '#224838', muted: '#7ddcb4' } },
        { id: 'royal', label: 'Royal', colors: { base: '#0a0c1f', raised: '#10132e', control: '#1a1f47', hover: '#242b5e', active: '#303878', muted: '#d8b450' } },
        { id: 'espresso', label: 'Espresso', colors: { base: '#120c09', raised: '#1b130f', control: '#2a1f19', hover: '#382a22', active: '#48372d', muted: '#b8957a' } },
        { id: 'copper', label: 'Copper', colors: { base: '#120d0a', raised: '#1c1410', control: '#2c1f18', hover: '#3b2a20', active: '#4d372a', muted: '#e0925a' } },
        { id: 'deep-space', label: 'Deep Space', colors: { base: '#000000', raised: '#05070d', control: '#0c111c', hover: '#141b2b', active: '#1e283d', muted: '#6f8fd0' } },
        { id: 'hologram', label: 'Hologram', colors: { base: '#06101a', raised: '#0a1826', control: '#112538', hover: '#1a334b', active: '#244360', muted: '#5ef0ff' } },
    ].map(preset => ({ ...preset, group: 'vivid' })),
];

/** The groups the presets are shown in, in order. Unmarked presets are classics. */
export const APP_COLOR_GROUPS = ['vivid', 'classic'];

export const presetGroup = preset => preset.group || 'classic';

/**
 * A whole palette from a random hue, for the Surprise me tile: dark enough to
 * work as the app's ground, with enough colour in it to be worth the click.
 * `random` is there so a test can pin it.
 */
export function randomPalette(random = Math.random) {
    const hue = Math.floor(random() * 360);
    const saturation = 30 + random() * 35;
    const lightness = 4 + random() * 5;
    const colors = derivePalette(hslToHex(hue, saturation, lightness));
    // The muted step is text: lifted and saturated so it reads, in the same hue.
    colors.muted = hslToHex(hue, Math.min(85, saturation + 25), 62);
    return colors;
}

/**
 * How much lighter each step is than the window behind it, in HSL lightness
 * points. Measured off the default palette, so a ramp derived from one colour
 * has the same spacing the app was drawn with.
 */
const LIGHTNESS_STEPS = [0, 4.5, 10, 15, 21, 34];

const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Anything a colour input or a hand-edited store might hold, as `#rrggbb`. */
export function normalizeHex(value, fallback = '#000000') {
    if (typeof value !== 'string') return fallback;

    const match = HEX_PATTERN.exec(value.trim());
    if (!match) return fallback;

    const digits = match[1];
    const full = digits.length === 3
        ? digits.split('').map(digit => digit + digit).join('')
        : digits;

    return `#${full.toLowerCase()}`;
}

function hexToRgb(hex) {
    const value = normalizeHex(hex);
    return [
        parseInt(value.slice(1, 3), 16),
        parseInt(value.slice(3, 5), 16),
        parseInt(value.slice(5, 7), 16),
    ];
}

function rgbToHsl([red, green, blue]) {
    const r = red / 255;
    const g = green / 255;
    const b = blue / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lightness = (max + min) / 2;
    const delta = max - min;

    if (delta === 0) return [0, 0, lightness * 100];

    const saturation = delta / (1 - Math.abs(2 * lightness - 1));

    let hue;
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;

    hue *= 60;
    if (hue < 0) hue += 360;

    return [hue, saturation * 100, lightness * 100];
}

function hslToHex(hue, saturation, lightness) {
    const s = Math.max(0, Math.min(100, saturation)) / 100;
    const l = Math.max(0, Math.min(100, lightness)) / 100;

    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
    const match = l - chroma / 2;

    const sector = Math.floor(((hue % 360) + 360) % 360 / 60);
    const [r, g, b] = [
        [chroma, second, 0],
        [second, chroma, 0],
        [0, chroma, second],
        [0, second, chroma],
        [second, 0, chroma],
        [chroma, 0, second],
    ][sector];

    return `#${[r, g, b]
        .map(channel => Math.round((channel + match) * 255).toString(16).padStart(2, '0'))
        .join('')}`;
}

/**
 * A whole ramp from one colour: the window keeps the hue and saturation it was
 * given, and every surface above it is the same colour lifted. One picker is
 * how most people want to say "make the app green", and each step stays
 * editable afterwards.
 */
export function derivePalette(baseHex) {
    const [hue, saturation, lightness] = rgbToHsl(hexToRgb(baseHex));

    return APP_COLOR_FIELDS.reduce((colors, field, index) => {
        colors[field.key] = hslToHex(hue, saturation, lightness + LIGHTNESS_STEPS[index]);
        return colors;
    }, {});
}

/** Fill the gaps and drop anything unreadable, so a half-written store still
 *  produces an app you can see. */
export function sanitizeAppColors(colors) {
    const source = colors || {};
    return APP_COLOR_FIELDS.reduce((result, field) => {
        result[field.key] = normalizeHex(source[field.key], DEFAULT_APP_COLORS[field.key]);
        return result;
    }, {});
}

/**
 * The palette in a store, as the raw string kept under `appColors`: the
 * starting one when nothing has been saved. Throws on a string that is not JSON.
 */
export function readAppColors(saved) {
    return saved ? sanitizeAppColors(JSON.parse(saved)) : { ...INITIAL_APP_COLORS };
}

/** The preset these colours are, if they are still exactly one of them. */
export function matchPreset(colors) {
    const candidate = sanitizeAppColors(colors);
    return APP_COLOR_PRESETS.find(preset =>
        APP_COLOR_FIELDS.every(field => preset.colors[field.key] === candidate[field.key])
    )?.id || null;
}

/**
 * Publish a palette to the document.
 *
 * Written as bare `r g b` channels, which is the form Tailwind's opacity
 * modifiers need: `bg-surface-control/60` becomes `rgb(var(--app-control) / 0.6)`
 * and a `#rrggbb` in there would not parse.
 */
export function applyAppColors(colors) {
    const palette = sanitizeAppColors(colors);
    const root = document.documentElement;

    for (const field of APP_COLOR_FIELDS) {
        root.style.setProperty(CSS_VARIABLES[field.key], hexToRgb(palette[field.key]).join(' '));
    }
}

/** Hand the app back its own colours, the ones `:root` states in input.css. */
export function clearAppColors() {
    const root = document.documentElement;
    for (const field of APP_COLOR_FIELDS) {
        root.style.removeProperty(CSS_VARIABLES[field.key]);
    }
}

/** What one of these colours currently resolves to, custom palette or not. */
export function currentAppColor(key) {
    const variable = CSS_VARIABLES[key];
    if (!variable) return DEFAULT_APP_COLORS.base;

    const channels = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
    return channels ? `rgb(${channels})` : DEFAULT_APP_COLORS[key];
}
