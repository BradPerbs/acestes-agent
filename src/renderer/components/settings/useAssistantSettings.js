import { useCallback, useEffect, useState } from 'react';

/**
 * Assistant settings as read by App Settings (no agentId) or Agent Settings
 * (with an explicit agentId), kept current while the composer or another
 * window changes them.
 *
 * `providers` is which runtimes this build has, and `tools` the tool list the
 * agent is offered; both come from the same status read as the settings.
 */
export default function useAssistantSettings(agentId = '') {
    const [settings, setSettings] = useState(null);
    const [providers, setProviders] = useState([]);
    const [tools, setTools] = useState([]);
    const [toolBundles, setToolBundles] = useState([]);

    useEffect(() => {
        let cancelled = false;
        const read = () => window.api.ai.status(agentId || '').then((status) => {
            if (cancelled || !status) return;
            setSettings(agentId ? (status.agentSettings || status.settings) : status.settings);
            setProviders(status.providers || []);
            setTools(status.tools || []);
            setToolBundles(status.toolBundles || []);
        }).catch(() => {});

        read();

        const off = window.api.ai.onSettings((next) => {
            if (!agentId || next?.agentId === agentId) {
                setSettings(next);
                return;
            }
            // Shared settings or Acestes global propagation may have updated
            // this agent even when another agent is active.
            read();
        });
        return () => {
            cancelled = true;
            off?.();
        };
    }, [agentId]);

    const update = useCallback(async (patch) => {
        const next = await window.api.ai.setSettings(patch, agentId || '');
        setSettings(next);
        return next;
    }, [agentId]);

    return { settings, providers, tools, toolBundles, update };
}

/** The field look the agent's pages use: text areas and address boxes. */
export const FIELD_CLASS = `w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-neutral-800
    border border-gray-300 dark:border-neutral-700
    text-gray-900 dark:text-gray-100 outline-none
    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25`;
