import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * Each group's shared ongoing conversation, keyed by groupId, for Bots mode
 * in the sidebar. Mirrors `useBotThreads`.
 */
export function useGroupThreads({ enabled = false, groups = [] } = {}) {
    const [threads, setThreads] = useState({});
    const [loaded, setLoaded] = useState(false);

    const groupKey = useMemo(
        () => groups.map(group => `${group.id}:${group.conversationId || ''}`).join('|'),
        [groups],
    );

    const refresh = useCallback(async () => {
        if (!enabled || !window.api?.ai?.listGroupThreads) return;
        try {
            const answer = await window.api.ai.listGroupThreads();
            if (answer && typeof answer === 'object') {
                setThreads(answer);
                setLoaded(true);
            }
        } catch {
            // Keep what was already shown.
        }
    }, [enabled]);

    useEffect(() => {
        if (!enabled) return undefined;
        refresh();
        let timer = null;
        const off = window.api?.ai?.onEvent?.(() => {
            clearTimeout(timer);
            timer = setTimeout(refresh, 400);
        });
        return () => {
            clearTimeout(timer);
            off?.();
        };
    }, [enabled, refresh, groupKey]);

    return useMemo(() => ({ threads, loaded, refresh }), [threads, loaded, refresh]);
}

export default useGroupThreads;
