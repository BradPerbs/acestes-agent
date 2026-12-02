/**
 * Screen navigation history for the main window's Back / Forward controls.
 *
 * Pure state transitions kept separate from React so every edge case (deduping
 * repeated clicks, truncating the forward branch, skipping closed tabs,
 * updating an empty conversation tab once its first message gives it an id)
 * can be verified directly in tests.
 */

export const MAX_NAV_HISTORY = 100;

/**
 * Canonical identity of a screen: a Home page (and optional Hosts folder),
 * or an open tab (conversation, terminal or launcher).
 */
export function navEntryKey(entry) {
    if (!entry) return '';
    if (entry.tabId === 'home') {
        const nav = entry.nav || 'home';
        const folder = nav === 'hosts' && entry.folderId ? `:${entry.folderId}` : '';
        return `home:${nav}${folder}`;
    }
    if (entry.conversationId) return `conv:${entry.conversationId}`;
    return `tab:${entry.tabId}`;
}

/** Normalize an entry into a small plain object. */
export function normalizeNavEntry(entry) {
    if (!entry || entry.tabId === 'home') {
        const nav = entry?.nav || 'home';
        return {
            tabId: 'home',
            nav,
            folderId: nav === 'hosts' ? String(entry?.folderId || '') : '',
            conversationId: '',
        };
    }
    return {
        tabId: String(entry.tabId),
        nav: 'home',
        folderId: '',
        conversationId: String(entry.conversationId || ''),
    };
}

/** Build an initial history holding the starting screen. */
export function createNavHistory(initial) {
    return {
        entries: [normalizeNavEntry(initial)],
        index: 0,
    };
}

/**
 * Record a visit to `entry`.
 *
 * Visiting the screen already on top is a no-op, except when a conversation
 * tab gains its `conversationId` after the first message: that updates the
 * current entry in place so Back can still find it later.
 */
export function pushNavHistory(state, rawEntry, max = MAX_NAV_HISTORY) {
    const entry = normalizeNavEntry(rawEntry);
    const current = state.entries[state.index];
    if (current) {
        if (navEntryKey(current) === navEntryKey(entry)) {
            if (current.tabId === entry.tabId && current.conversationId === entry.conversationId) {
                return state;
            }
            const entries = state.entries.slice();
            entries[state.index] = entry;
            return { entries, index: state.index };
        }
        // An empty conversation tab that just received its first message keeps
        // the same tabId while gaining a conversationId: upgrade in place.
        if (current.tabId !== 'home' && current.tabId === entry.tabId
            && !current.conversationId && entry.conversationId) {
            const entries = state.entries.slice();
            entries[state.index] = entry;
            return { entries, index: state.index };
        }
    }

    const head = state.entries.slice(0, state.index + 1);
    head.push(entry);
    const trimmed = head.length > max ? head.slice(head.length - max) : head;
    return {
        entries: trimmed,
        index: trimmed.length - 1,
    };
}

/** Replace the current entry in place (e.g. startup session restore). */
export function replaceNavHistory(state, rawEntry) {
    const entry = normalizeNavEntry(rawEntry);
    const entries = state.entries.slice();
    entries[state.index] = entry;
    return { entries, index: state.index };
}

/**
 * Remove entries that fail `keep`, keeping `index` valid and collapsing
 * adjacent duplicates that removing entries in between may have exposed.
 */
export function pruneNavHistory(state, keep) {
    if (!state.entries.length) return state;
    const next = [];
    let nextIndex = -1;

    for (let i = 0; i < state.entries.length; i += 1) {
        const entry = state.entries[i];
        const kept = keep(entry);
        if (kept) {
            const prev = next[next.length - 1];
            if (!prev || navEntryKey(prev) !== navEntryKey(entry)) {
                next.push(entry);
            }
        }
        if (i === state.index) {
            nextIndex = Math.max(0, next.length - 1);
        }
    }

    if (next.length === 0) return state;
    if (nextIndex < 0) nextIndex = next.length - 1;
    return { entries: next, index: Math.min(nextIndex, next.length - 1) };
}

/**
 * Locate the nearest reachable entry in `direction` (-1 for back, +1 for
 * forward) whose screen differs from the current one.
 */
export function findNavStep(state, direction, canVisit = () => true) {
    const step = direction < 0 ? -1 : 1;
    const current = state.entries[state.index];
    const currentKey = navEntryKey(current);

    for (let i = state.index + step; i >= 0 && i < state.entries.length; i += step) {
        const candidate = state.entries[i];
        if (!canVisit(candidate)) continue;
        if (navEntryKey(candidate) === currentKey) continue;
        return { index: i, entry: candidate };
    }
    return null;
}

/** Whether stepping back (-1) or forward (+1) has a reachable screen. */
export function canStepNav(state, direction, canVisit = () => true) {
    return Boolean(findNavStep(state, direction, canVisit));
}

/** Move to the next reachable entry in `direction`, returning the new state and entry. */
export function stepNavHistory(state, direction, canVisit = () => true) {
    const target = findNavStep(state, direction, canVisit);
    if (!target) return { state, entry: null };
    return {
        state: { entries: state.entries, index: target.index },
        entry: target.entry,
    };
}
