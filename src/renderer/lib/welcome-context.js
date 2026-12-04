/**
 * Picks a contextual, human subtitle for the start screen (Home / empty chat)
 * based on whether the agent is brand new or already carries memory and past
 * conversations.
 */

const GENERIC_TAGS = new Set([
    'rule', 'rules', 'preference', 'preferences', 'general', 'misc',
    'note', 'notes', 'meta', 'published', 'bug', 'bugs', 'fix', 'fixes',
    'git', 'testing', 'test', 'tests', 'evaluation', 'release', 'releases',
    'windows', 'macos', 'linux', 'architecture', 'design', 'performance',
    'settings', 'accounts', 'tabs', 'transcript', 'approvals',
]);

const RECENT_CHAT_WINDOW_MS = 48 * 60 * 60 * 1000;
const RECENT_NOTE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

function formatTag(tag) {
    return String(tag || '').trim().replace(/[-_]+/g, ' ');
}

/**
 * Extract up to `max` meaningful topic labels from an agent's memory notes,
 * weighted by both recency and frequency.
 */
export function topMemoryTopics(notes, max = 3, now = Date.now()) {
    if (!Array.isArray(notes) || notes.length === 0) return [];
    const scores = new Map();
    for (const note of notes) {
        const tags = Array.isArray(note?.tags) ? note.tags : [];
        const age = Math.max(0, now - (note?.updatedAt || note?.createdAt || 0));
        const recencyBoost = age < RECENT_NOTE_WINDOW_MS ? 2.2 : 1;
        for (const raw of tags) {
            const key = String(raw || '').trim().toLowerCase();
            if (!key || key.length < 2 || GENERIC_TAGS.has(key)) continue;
            scores.set(key, (scores.get(key) || 0) + recencyBoost);
        }
    }
    return [...scores.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, max)
        .map(([tag]) => formatTag(tag));
}

/**
 * Clean a conversation title for inline mention, or return '' if it is a
 * placeholder or too noisy to quote naturally.
 */
export function cleanRecentTitle(conversations, { maxAgeMs = Infinity, now = Date.now() } = {}) {
    if (!Array.isArray(conversations) || conversations.length === 0) return '';
    for (const chat of conversations) {
        const title = String(chat?.title || '').trim();
        if (!title || /^new (chat|conversation)$/i.test(title)) continue;
        if (/https?:\/\/|^[/$~\\]/.test(title)) continue;
        const ts = chat?.updatedAt || chat?.createdAt || 0;
        if (maxAgeMs < Infinity && (!ts || now - ts > maxAgeMs)) continue;
        let clean = title.replace(/\s+/g, ' ').replace(/[.?!,:;]+$/, '').trim();
        if (clean.length > 40) {
            clean = clean.slice(0, 38).replace(/\s+\S*$/, '').trim();
        }
        if (clean.length >= 4) return clean;
    }
    return '';
}

function firstFolderName(agent) {
    const first = agent?.sandbox?.folders?.[0]?.path;
    if (!first) return '';
    const parts = String(first).replace(/[\\/]+$/, '').split(/[\\/]/);
    return parts[parts.length - 1] || '';
}

/**
 * Build the contextual subtitle string using `t` for localization.
 */
export function buildWelcomeSubtitle(t, { agent = null, notes = [], conversations = [], now = Date.now() } = {}) {
    const hasMemory = Array.isArray(notes) && notes.length > 0;
    const hasChats = Array.isArray(conversations) && conversations.length > 0;
    const name = String(agent?.name || '').trim();

    // 1. Brand-new agent: no memory notes and no past conversations
    if (!hasMemory && !hasChats) {
        const folder = firstFolderName(agent);
        if (folder) return t('assistant.welcome.newWithFolder', { folder });
        if (name && name.toLowerCase() !== 'acestes') {
            return t('assistant.welcome.newNamed', { name });
        }
        return t('assistant.welcome.new');
    }

    // 2. Agent with memory (knows the user's setup & topics)
    if (hasMemory) {
        const topics = topMemoryTopics(notes, 3, now);
        const recentTitle = cleanRecentTitle(conversations, { maxAgeMs: RECENT_CHAT_WINDOW_MS, now });

        if (recentTitle && topics.length >= 2) {
            return t('assistant.welcome.memoryRecentTopics', {
                recent: recentTitle,
                topic1: topics[0],
                topic2: topics[1],
            });
        }
        if (recentTitle) {
            return t('assistant.welcome.memoryRecent', { recent: recentTitle });
        }
        if (topics.length >= 3) {
            return t('assistant.welcome.memoryTopics3', {
                topic1: topics[0],
                topic2: topics[1],
                topic3: topics[2],
            });
        }
        if (topics.length === 2) {
            return t('assistant.welcome.memoryTopics2', {
                topic1: topics[0],
                topic2: topics[1],
            });
        }
        if (topics.length === 1) {
            return t('assistant.welcome.memoryTopics1', { topic1: topics[0] });
        }
        return t('assistant.welcome.memoryGeneral');
    }

    // 3. Past conversations exist, no memory saved yet
    const lastTitle = cleanRecentTitle(conversations, { now });
    if (lastTitle) {
        return t('assistant.welcome.chatsRecent', { recent: lastTitle });
    }
    return t('assistant.welcome.chatsGeneral');
}
