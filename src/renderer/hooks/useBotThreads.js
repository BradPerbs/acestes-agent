import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * Each bot's single ongoing conversation, keyed by agentId, for Bots mode in
 * the sidebar. Read when Bots mode is active and refreshed as turns arrive or
 * agents change.
 */
export function useBotThreads({ enabled = false, agents = [] } = {}) {
    const [threads, setThreads] = useState({});
    const [loaded, setLoaded] = useState(false);

    const agentKey = useMemo(
        () => agents.map(agent => `${agent.id}:${agent.botConversationId || ''}`).join('|'),
        [agents],
    );

    const refresh = useCallback(async () => {
        if (!enabled || !window.api?.ai?.listBotThreads) return;
        try {
            const answer = await window.api.ai.listBotThreads();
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
        const off = window.api.ai.onEvent(() => {
            clearTimeout(timer);
            timer = setTimeout(refresh, 400);
        });
        return () => {
            clearTimeout(timer);
            off?.();
        };
    }, [enabled, refresh, agentKey]);

    return useMemo(() => ({ threads, loaded, refresh }), [threads, loaded, refresh]);
}
