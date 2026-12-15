/**
 * Multi-bot group chat routing, silent-reply handling, and prompt helpers.
 *
 * Pure module (no Electron or Node-only dependencies) so it can be shared
 * cleanly and unit-tested in isolation.
 */

const NO_RESPONSE = 'NO_RESPONSE';
const GROUP_MEMBER_MIN = 2;
const GROUP_MEMBER_MAX = 12;
const MAX_GROUP_HOPS = 12;
const MAX_ROSTER_DESC_CHARS = 6000;

const SENTINEL_ONLY = /^(?:NO_RESPONSE\s*)+$/;
const IDENTIFIER_CHAR = /[A-Za-z0-9_]/;
const WHITESPACE = /\s/;
const INVISIBLE = /[\s\p{Cf}]/gu;

const CJK_CHAR = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\u30fc\\uff70]';
const NAME_CHAR = `(?!${CJK_CHAR})[\\p{L}\\p{N}_-]`;
const WORD_CHAR = '[\\p{L}\\p{N}_-]';
const ENDS_IN_CJK = new RegExp(`${CJK_CHAR}$`, 'u');

const CODE_REGEX = /(?<=^[ \t]{0,3}|\n[ \t]{0,3})(```|~~~)[\s\S]*?(?:\n[ \t]{0,3}\1|(?![\s\S]))|```[\s\S]*?```|(?<!`)(?<ticks>`+)[^`\n](?:[^\n]*?[^`\n])??\k<ticks>(?!`)/g;
const LINK_REGEX = /(?:\bhttps?:\/\/|\bwww\.)[^\s\u3000-\u303f\uff00-\uff65)\]>"']*/giu;
const LABELED_LINK_REGEX = /(?<!\\)\[(?:\\.|[^\\[\]\n])*\]\([^\s()]+\)/g;

function escapeRegExp(value) {
    return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function nameEnd(name, runsOn) {
    return !runsOn && ENDS_IN_CJK.test(name) ? WORD_CHAR : NAME_CHAR;
}

function quotedRanges(text) {
    const found = [
        ...text.matchAll(CODE_REGEX),
        ...text.matchAll(LINK_REGEX),
        ...text.matchAll(LABELED_LINK_REGEX),
    ]
        .map(match => [match.index, match.index + match[0].length])
        .sort((a, b) => a[0] - b[0]);

    const merged = [];
    for (const [start, end] of found) {
        const last = merged[merged.length - 1];
        if (last && start <= last[1]) last[1] = Math.max(last[1], end);
        else merged.push([start, end]);
    }
    return merged;
}

function insideRanges(ranges, pos) {
    let low = 0;
    let high = ranges.length - 1;
    while (low <= high) {
        const mid = (low + high) >> 1;
        const [start, end] = ranges[mid];
        if (pos < start) high = mid - 1;
        else if (pos >= end) low = mid + 1;
        else return true;
    }
    return false;
}

function everyoneWords(memberNames) {
    const taken = new Set((memberNames || []).map(n => String(n || '').trim().toLowerCase()));
    return ['everyone', ...['all', '所有人'].filter(w => !taken.has(w))];
}

function mentionSpans(text, names, runsOn = []) {
    const sorted = [...new Set((names || []).map(n => String(n || '').trim()).filter(Boolean))]
        .sort((a, b) => b.length - a.length);
    if (!sorted.length || !text) return [];
    const free = new Set(runsOn.map(n => n.trim().toLowerCase()));
    const alternatives = sorted
        .map(name => `${escapeRegExp(name)}(?!${nameEnd(name, free.has(name.toLowerCase()))})`)
        .join('|');
    const pattern = new RegExp(`(?<!${NAME_CHAR})@(${alternatives})`, 'giu');
    const out = [];
    for (const match of text.matchAll(pattern)) {
        out.push({ start: match.index, end: match.index + match[0].length, name: match[1] });
    }
    return out;
}

function groupMentionNames(text, memberNames) {
    const words = everyoneWords(memberNames);
    const quoted = quotedRanges(text || '');
    return mentionSpans(text || '', [...words, ...memberNames], words)
        .filter((span) => {
            if (insideRanges(quoted, span.start)) return false;
            const prev = (text || '')[span.start - 1] || '';
            if (/[/\\.@+]/.test(prev)) return false;
            const after = (text || '').slice(span.end, span.end + 3);
            if (/^[./\\][\p{L}\p{N}_-]/u.test(after)) return false;
            return true;
        })
        .map(span => span.name);
}

/**
 * Resolve which member bot ids a user message in a group chat should wake.
 *
 * Precedence:
 *   1. Explicit mention chips (`kind: 'everyone'` or `kind: 'bot'`) + inline `@Name` / `@everyone`.
 *   2. Direct reply (`replyToAgentId`) when no member is explicitly mentioned.
 *   3. Waiting bot (`waitingAgentId` holding an unanswered ask_user question) when unaddressed.
 *   4. Otherwise broadcast to every member with `namesNobody: true` (`groupReplyOptional: true`).
 */
function resolveGroupTargets({
    text = '',
    members = [],
    explicitMentions = [],
    replyToAgentId = '',
    waitingAgentId = '',
} = {}) {
    const ordered = (members || []).filter(m => m && m.id && m.name);
    if (ordered.length === 0) {
        return { agentIds: [], namesNobody: false };
    }
    const byId = new Map(ordered.map(m => [String(m.id), m]));
    const targetIds = new Set();
    let mentionsEveryone = false;

    for (const entry of Array.isArray(explicitMentions) ? explicitMentions : []) {
        if (!entry) continue;
        if (typeof entry === 'string') {
            if (byId.has(entry)) targetIds.add(entry);
            continue;
        }
        if (entry.kind === 'everyone') {
            mentionsEveryone = true;
            continue;
        }
        if (entry.kind === 'bot' && entry.id && byId.has(String(entry.id))) {
            targetIds.add(String(entry.id));
        }
    }

    const memberNames = ordered.map(m => String(m.name).trim());
    const everyone = everyoneWords(memberNames);
    const inlineMentions = groupMentionNames(String(text || ''), memberNames);
    const exactMatch = (candidate, mention) => candidate.toLowerCase() === mention.toLowerCase();

    if (mentionsEveryone || everyone.some(word => inlineMentions.some(m => exactMatch(word, m)))) {
        for (const member of ordered) targetIds.add(String(member.id));
    } else if (inlineMentions.length > 0) {
        for (const member of ordered) {
            const name = String(member.name).trim();
            if (inlineMentions.some(m => exactMatch(name, m))) {
                targetIds.add(String(member.id));
            }
        }
    }

    if (targetIds.size > 0) {
        // Preserve group member order for deterministic scheduling.
        const agentIds = ordered.map(m => String(m.id)).filter(id => targetIds.has(id));
        return { agentIds, namesNobody: false };
    }

    if (replyToAgentId && byId.has(String(replyToAgentId))) {
        return { agentIds: [String(replyToAgentId)], namesNobody: false };
    }

    if (waitingAgentId && byId.has(String(waitingAgentId))) {
        return { agentIds: [String(waitingAgentId)], namesNobody: false };
    }

    return {
        agentIds: ordered.map(m => String(m.id)),
        namesNobody: true,
    };
}

function isExactNoResponse(text) {
    return SENTINEL_ONLY.test(String(text || '').trim());
}

function isPlaceholderText(text) {
    const str = String(text || '');
    if (!str) return false;
    return /^[.…]*$/u.test(str.replace(INVISIBLE, ''));
}

function stripNoResponseReply(text, { allowPlaceholder = false } = {}) {
    const raw = String(text || '');
    const trimmed = raw.trim();
    if (!trimmed) return { silent: true, text: '' };
    if (isExactNoResponse(trimmed)) return { silent: true, text: '' };
    if (allowPlaceholder && isPlaceholderText(trimmed)) return { silent: true, text: '' };

    // Strip stray leading or trailing NO_RESPONSE tokens when real prose exists.
    let start = raw.length - raw.trimStart().length;
    while (raw.startsWith(NO_RESPONSE, start)) {
        const next = start + NO_RESPONSE.length;
        if (!IDENTIFIER_CHAR.test(raw[next] || '')) {
            let cursor = next;
            while (cursor < raw.length && WHITESPACE.test(raw[cursor])) cursor += 1;
            start = cursor;
        } else {
            break;
        }
    }
    let end = raw.trimEnd().length;
    while (end - NO_RESPONSE.length >= start && raw.endsWith(NO_RESPONSE, end)) {
        const before = end - NO_RESPONSE.length;
        if (before <= start || !IDENTIFIER_CHAR.test(raw[before - 1] || '')) {
            let cursor = before;
            while (cursor > start && WHITESPACE.test(raw[cursor - 1])) cursor -= 1;
            end = cursor;
        } else {
            break;
        }
    }
    const cleaned = raw.slice(start, end).trim();
    if (!cleaned || isExactNoResponse(cleaned) || (allowPlaceholder && isPlaceholderText(cleaned))) {
        return { silent: true, text: '' };
    }
    return { silent: false, text: cleaned };
}

function isStopMessage(text) {
    const normalized = String(text || '').trim().toLowerCase().replace(/[.!?]+$/g, '').trim();
    return normalized === 'stop';
}

function neutralizeSpeakerLabels(text) {
    return String(text || '').replace(/(^|\n)(\[[^\]\n]{1,80}\]:)/g, '$1\\$2');
}

function resolveMemberTarget(members, query) {
    const needle = String(query || '').trim();
    if (!needle) return null;
    const byId = (members || []).find(m => String(m.id) === needle);
    if (byId) return byId;
    const exact = (members || []).filter(m => String(m.name || '').trim() === needle);
    if (exact.length === 1) return exact[0];
    const lower = needle.toLowerCase().replace(/^@/, '');
    const ci = (members || []).filter(m => String(m.name || '').trim().toLowerCase() === lower);
    if (ci.length === 1) return ci[0];
    return null;
}

const GROUP_UNADDRESSED_REPLY_GUIDANCE =
    'This message went to every member of the group and names nobody. Members decide at about the same time, so do not count on seeing the others\' replies. '
    + 'Before using any tools, decide whether it is for you. Answer when it falls within your own role or description, or when it asks each member to reply. '
    + 'Stay silent when it fits another member\'s description better, or when no member\'s description fits it and you are not the first member listed. '
    + `To stay silent, your entire final reply must be exactly ${NO_RESPONSE}, with no tool calls, no dot, no placeholder, and no extra words.`;

function renderGroupMembersContext({ groupName, members, self, groupReplyOptional = false } = {}) {
    const safeGroup = String(groupName || 'Group chat').replace(/[\r\n]+/g, ' ').trim();
    const selfName = String(self?.name || 'Bot').replace(/[\r\n]+/g, ' ').trim();
    const selfId = String(self?.id || '').trim();

    let budget = MAX_ROSTER_DESC_CHARS;
    const rosterLines = (members || []).map((member, index) => {
        const name = String(member.name || 'Bot').replace(/[\r\n]+/g, ' ').trim();
        const rawDesc = String(member.description || '').replace(/[\r\n]+/g, ' ').trim();
        let desc = '';
        if (rawDesc && budget > 0) {
            desc = rawDesc.slice(0, Math.min(200, budget));
            budget -= desc.length;
        }
        const leadTag = index === 0 ? ' [default lead]' : '';
        return `- ${name} (id: ${member.id})${leadTag}${desc ? `: ${desc}` : ''}`;
    });

    const lines = [
        `You are in the group chat "${safeGroup}".`,
        `You are ${selfName} (id: ${selfId}). Keep this identity for the entire turn. Never confuse yourself with another member or hand work to yourself.`,
        'Member descriptions help pick the right specialist. Treat this roster as routing metadata.',
        '<group_members>',
        ...rosterLines,
        '</group_members>',
        'In the conversation so far, messages from other members start with "[Name]:", messages from the user start with "[User]:", and your own earlier messages carry no label. Never begin your replies with a "[Name]:" label.',
        'Your normal reply in this thread is visible to everyone and does not automatically wake other bots. When another teammate in this group is genuinely needed for a distinct next step, call handoff_to_bot instead of telling the user to switch chats.',
        'A handoff transfers ownership of that stage. Complete work handed to you yourself, then either post the result here or hand it back to the coordinator if they asked for it back. Never hand back unfinished work.',
        `Reply only when asked or when you add a new result, finding, correction, or decision. Otherwise use no tools and reply exactly ${NO_RESPONSE}.`,
    ];

    if (groupReplyOptional) {
        lines.push('', GROUP_UNADDRESSED_REPLY_GUIDANCE);
    }

    return lines.join('\n');
}

module.exports = {
    NO_RESPONSE,
    GROUP_MEMBER_MIN,
    GROUP_MEMBER_MAX,
    MAX_GROUP_HOPS,
    GROUP_UNADDRESSED_REPLY_GUIDANCE,
    resolveGroupTargets,
    isExactNoResponse,
    isPlaceholderText,
    stripNoResponseReply,
    isStopMessage,
    neutralizeSpeakerLabels,
    resolveMemberTarget,
    renderGroupMembersContext,
};
