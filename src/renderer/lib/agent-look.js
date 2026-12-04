import { AGENT_COLORS, AGENT_FINISHES, customColor } from './agent-colors';

/**
 * The 10 sculptural 3D shapes an agent can take, drawn live by
 * `components/assistant/face/renderer.js`. Expressions are dynamic and
 * interactive rather than statically selected.
 */
export const AGENT_SHAPES = [
    'squircle',
    'orb',
    'triangle',
    'pebble',
    'arch',
    'hex',
    'diamond',
    'clover',
    'spark',
    'halo',
];

/**
 * Mapping from legacy helmet/finish records saved by earlier versions so
 * existing agents upgrade cleanly into distinct 3D abstract shapes.
 */
const LEGACY_SHAPES = {
    corinthian: 'squircle',
    trojan: 'orb',
    attic: 'pebble',
    galea: 'arch',
    viking: 'hex',
    greathelm: 'diamond',
    barbute: 'clover',
    morion: 'spark',
    kabuto: 'halo',
};

const LEGACY_FINISHES = {
    outline: 'satin',
    solid: 'gloss',
};

export const DEFAULT_LOOK = {
    color: AGENT_COLORS[0].id,
    shape: AGENT_SHAPES[0],
    finish: AGENT_FINISHES[0],
};

/**
 * Normalize an agent look from an agent record, a partial look object, a bare
 * colour id, or a legacy helmet record. Unknown fields fall back to defaults
 * part by part.
 */
export function agentLook(value) {
    const source = typeof value === 'string' ? { color: value } : (value || {});
    const shape = AGENT_SHAPES.includes(source.shape)
        ? source.shape
        : (LEGACY_SHAPES[source.helmet] || DEFAULT_LOOK.shape);
    const finish = AGENT_FINISHES.includes(source.finish)
        ? source.finish
        : (LEGACY_FINISHES[source.finish] || DEFAULT_LOOK.finish);

    return {
        color: AGENT_COLORS.some(color => color.id === source.color)
            ? source.color
            : (customColor(source.color) || DEFAULT_LOOK.color),
        shape,
        finish,
    };
}

/**
 * Pick a distinct look for a newly created agent: prefers an unused colour
 * and shape first so a team of agents stands apart immediately.
 */
export function nextAgentLook(agents) {
    const worn = new Set((agents || []).map((agent) => {
        const look = agentLook(agent);
        return `${look.color}/${look.shape}`;
    }));
    const usedColors = new Set((agents || []).map(agent => agentLook(agent).color));
    const usedShapes = new Set((agents || []).map(agent => agentLook(agent).shape));

    const freshColor = AGENT_COLORS.find(color => !usedColors.has(color.id));
    const freshShape = AGENT_SHAPES.find(shape => !usedShapes.has(shape));
    if (freshColor && freshShape) {
        return {
            color: freshColor.id,
            shape: freshShape,
            finish: DEFAULT_LOOK.finish,
        };
    }

    for (const shape of AGENT_SHAPES) {
        const free = AGENT_COLORS.find(color => !worn.has(`${color.id}/${shape}`));
        if (free) return { color: free.id, shape, finish: DEFAULT_LOOK.finish };
    }
    const turn = (agents?.length || 0) % (AGENT_COLORS.length * AGENT_SHAPES.length);
    return {
        color: AGENT_COLORS[turn % AGENT_COLORS.length].id,
        shape: AGENT_SHAPES[Math.floor(turn / AGENT_COLORS.length)],
        finish: DEFAULT_LOOK.finish,
    };
}
