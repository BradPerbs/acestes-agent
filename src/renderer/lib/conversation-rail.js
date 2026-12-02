/**
 * Data and geometry helpers for the left-edge conversation turn rail.
 *
 * Pure functions kept separate from React so turn extraction, markdown preview
 * cleaning, wave sizing and bookmark storage are easy to test without a DOM.
 */

export const TICK_BASE_WIDTH = 6;
export const TICK_BOOKMARK_WIDTH = 9;
export const TICK_ACTIVE_WIDTH = 14;
export const TICK_PEAK_WIDTH = 28;
export const TICK_WAVE_RADIUS = 4.5;

const MAX_PROMPT_CHARS = 140;
const MAX_REPLY_CHARS = 240;

/**
 * Turn raw markdown / multiline text into a clean single-line prose preview.
 */
export function stripPreview(raw, maxLength = MAX_REPLY_CHARS) {
    if (!raw) return '';
    let text = String(raw);
    // Drop fenced code fences while keeping the snippet's words readable.
    text = text.replace(/```[^\n]*\n?([\s\S]*?)```/g, (_, body) => ` ${body.trim()} `);
    // Images and links -> their visible label.
    text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
    text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    // Inline code backticks.
    text = text.replace(/`([^`]+)`/g, '$1');
    // Headings and blockquote prefixes at line starts.
    text = text.replace(/^\s{0,3}(?:#{1,6}\s+|>\s?)/gm, '');
    // Emphasis / strikethrough markers.
    text = text.replace(/(\*\*|__|\*|_|~~)(.*?)\1/g, '$2');
    // Collapse whitespace.
    text = text.replace(/\s+/g, ' ').trim();
    if (text.length > maxLength) {
        return `${text.slice(0, maxLength - 1).trimEnd()}...`;
    }
    return text;
}

/**
 * Fallback label for a user message that had only attachments or mentions.
 */
function describeUserPrompt(item) {
    const clean = stripPreview(item.text, MAX_PROMPT_CHARS);
    if (clean) return clean;
    const parts = [];
    if (item.mentions?.length) {
        parts.push(item.mentions.map(m => (m.kind === 'skill' ? `/${m.name}` : `@${m.name}`)).join(' '));
    }
    if (item.files?.length) {
        parts.push(item.files.map(f => f.name).filter(Boolean).join(', '));
    }
    if (item.images?.length) {
        parts.push(item.images.length === 1
            ? (item.images[0].name || 'Image')
            : `${item.images.length} images`);
    }
    return stripPreview(parts.join(' '), MAX_PROMPT_CHARS);
}

/**
 * Group transcript items into navigable turns, one per user message, paired
 * with the assistant reply text that followed it.
 */
export function extractTurns(items, { draftText = '', busy = false } = {}) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const turns = [];
    let current = null;

    for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (!item) continue;

        if (item.kind === 'user') {
            current = {
                id: String(item.id),
                itemIndex: index,
                prompt: describeUserPrompt(item),
                replyParts: [],
                toolCount: 0,
            };
            turns.push(current);
            continue;
        }

        if (!current) continue;

        if (item.kind === 'assistant' && item.text) {
            const cleaned = stripPreview(item.text, MAX_REPLY_CHARS);
            if (cleaned) current.replyParts.push(cleaned);
        } else if (item.kind === 'tool') {
            current.toolCount += 1;
        }
    }

    if (current && draftText) {
        const draftClean = stripPreview(draftText, MAX_REPLY_CHARS);
        if (draftClean) current.replyParts.push(draftClean);
    }

    return turns.map((turn, idx) => {
        const joined = stripPreview(turn.replyParts.join(' '), MAX_REPLY_CHARS);
        return {
            id: turn.id,
            itemIndex: turn.itemIndex,
            prompt: turn.prompt,
            reply: joined,
            toolCount: turn.toolCount,
            live: Boolean(busy && idx === turns.length - 1),
        };
    });
}

/**
 * Width (in px) and emphasis (0..1) of a tick at `index` given the continuous
 * pointer position `hoverFloat` (null at rest), the currently scrolled turn
 * `activeIndex`, and whether the turn is bookmarked.
 */
export function computeTickStyle(index, { hoverFloat = null, activeIndex = -1, bookmarked = false } = {}) {
    if (hoverFloat !== null && Number.isFinite(hoverFloat)) {
        const distance = Math.abs(index - hoverFloat);
        const falloff = Math.max(0, 1 - distance / TICK_WAVE_RADIUS);
        const weight = falloff * falloff;
        const base = bookmarked ? TICK_BOOKMARK_WIDTH : TICK_BASE_WIDTH;
        const width = Math.round((base + (TICK_PEAK_WIDTH - base) * weight) * 10) / 10;
        const emphasis = weight;
        return { width, emphasis };
    }

    if (index === activeIndex) {
        return { width: TICK_ACTIVE_WIDTH, emphasis: 0.72 };
    }
    if (bookmarked) {
        return { width: TICK_BOOKMARK_WIDTH, emphasis: 0.45 };
    }
    return { width: TICK_BASE_WIDTH, emphasis: 0 };
}

/**
 * Clamp a floating preview card's top offset so it stays vertically centered
 * on `anchorY` without clipping past the top or bottom of `containerHeight`.
 */
export function clampCardTop(anchorY, cardHeight, containerHeight, margin = 12) {
    const ideal = anchorY - cardHeight / 2;
    const maxTop = Math.max(margin, containerHeight - cardHeight - margin);
    return Math.min(Math.max(ideal, margin), maxTop);
}
