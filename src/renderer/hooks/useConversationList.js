import { useCallback, useEffect, useState } from 'react';

/**
 * The conversations one agent has, newest first, kept current.
 *
 * Read when the agent changes, and again as the conversations move: every
 * message is an event, and a title or a timestamp moves with it. Coalesced,
 * since one turn is a couple of dozen events.
 *
 * All of them, however old, so only while `enabled`: the Conversations page
 * is the one place that wants the whole history. The sidebar reads its own,
 * shorter list (see useSidebarConversations).
 */
export function useConversationList(agentId, { enabled = true } = {}) {
    const [conversations, setConversations] = useState([]);

    const refresh = useCallback(async () => {
        if (!agentId || !enabled) return;
        try {
            setConversations(await window.api.ai.list({ agentId }) || []);
        } catch {
            // The list just shows what it had.
        }
    }, [agentId, enabled]);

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
    }, [refresh, enabled]);

    return { conversations, refresh };
}
