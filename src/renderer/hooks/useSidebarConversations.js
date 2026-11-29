import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** How far back the sidebar lists without being asked. */
export const RECENT_DAYS = 7;

/** How many older chats one "show more" brings in. */
const OLDER_CHUNK = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Where "recent" ends: the start of the day seven days ago, so a row does not drop out mid-afternoon. */
function recentSince(now = Date.now()) {
    const day = new Date(now - RECENT_DAYS * DAY_MS);
    day.setHours(0, 0, 0, 0);
    return day.getTime();
}

/**
 * The sidebar's conversations for one agent: the pinned ones and the last
 * seven days, kept current, and the older ones only when asked for.
 *
 * The recent part is read when the agent changes and again as conversations
 * move (coalesced: one turn is a couple of dozen events). The older part is
 * not read at all until `openOlder`, and then a chunk at a time with
 * `loadMore`. A chat that moves into the recent part (written in again,
 * pinned) is dropped from the older rows already shown, so it is never
 * listed twice.
 *
 * `reload` is for what can move a chat *out* of the recent part or remove
 * it (unpin, delete, a restore): it rereads both, the older part from its
 * first chunk.
 */
export function useSidebarConversations(agentId) {
    const [recent, setRecent] = useState([]);
    const [olderCount, setOlderCount] = useState(0);
    const [olderOpen, setOlderOpen] = useState(false);
    const [older, setOlder] = useState([]);
    const [cursor, setCursor] = useState(null);
    const [loadingOlder, setLoadingOlder] = useState(false);
    // The cut-off the older rows were read against, so later chunks use the same one.
    const sinceRef = useRef(recentSince());
    // Answers for an agent no longer selected are dropped.
    const agentRef = useRef(agentId);
    agentRef.current = agentId;

    const refresh = useCallback(async () => {
        if (!agentId) return;
        const since = recentSince();
        try {
            const answer = await window.api.ai.listRecent({ agentId, since });
            if (agentRef.current !== agentId || !answer) return;
            setRecent(answer.items || []);
            setOlderCount(Number(answer.older) || 0);
        } catch {
            // The list just shows what it had.
        }
    }, [agentId]);

    const loadOlder = useCallback(async (from) => {
        if (!agentId) return;
        setLoadingOlder(true);
        try {
            const answer = await window.api.ai.listOlder({
                agentId,
                since: sinceRef.current,
                cursor: from,
                limit: OLDER_CHUNK,
            });
            if (agentRef.current !== agentId || !answer) return;
            setOlder(previous => (from ? [...previous, ...(answer.items || [])] : (answer.items || [])));
            setCursor(answer.next || null);
        } catch {
            // Nothing more shows; the button stays to try again.
        } finally {
            setLoadingOlder(false);
        }
    }, [agentId]);

    // Another agent: start over, with the older part closed and unread.
    useEffect(() => {
        setRecent([]);
        setOlderCount(0);
        setOlderOpen(false);
        setOlder([]);
        setCursor(null);
        sinceRef.current = recentSince();
    }, [agentId]);

    useEffect(() => {
        refresh();
        let timer = null;
        const off = window.api.ai.onEvent(() => {
            clearTimeout(timer);
            timer = setTimeout(refresh, 400);
        });
        return () => {
            clearTimeout(timer);
            off?.();
        };
    }, [refresh]);

    const openOlder = useCallback(() => {
        setOlderOpen(true);
        if (older.length === 0 && !loadingOlder) {
            sinceRef.current = recentSince();
            loadOlder(null);
        }
    }, [older.length, loadingOlder, loadOlder]);

    const closeOlder = useCallback(() => setOlderOpen(false), []);

    const loadMore = useCallback(() => {
        if (cursor && !loadingOlder) loadOlder(cursor);
    }, [cursor, loadingOlder, loadOlder]);

    const reload = useCallback(() => {
        refresh();
        setOlder([]);
        setCursor(null);
        if (olderOpen) {
            sinceRef.current = recentSince();
            loadOlder(null);
        }
    }, [refresh, olderOpen, loadOlder]);

    // Never twice: a chat in the recent part is not also an older row.
    const olderShown = useMemo(() => {
        const inRecent = new Set(recent.map(entry => entry.conversationId));
        return older.filter(entry => !inRecent.has(entry.conversationId));
    }, [recent, older]);

    // One object while nothing in it changes, so the memoised sidebar is not
    // redrawn on every render of the app around it.
    const hasMore = Boolean(cursor);
    return useMemo(() => ({
        recent,
        olderCount,
        olderOpen,
        older: olderShown,
        hasMore,
        loadingOlder,
        openOlder,
        closeOlder,
        loadMore,
        refresh,
        reload,
    }), [recent, olderCount, olderOpen, olderShown, hasMore, loadingOlder, openOlder, closeOlder, loadMore, refresh, reload]);
}
