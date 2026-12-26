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
export const FIELD_CLASS = `w-full px-3.5 py-2 rounded-2xl text-sm border-0
    bg-black/[0.045] focus:bg-black/[0.075] dark:bg-surface-hover/65 dark:focus:bg-surface-hover
    text-gray-900 dark:text-white outline-none transition-colors
    placeholder:text-gray-400 dark:placeholder:text-neutral-500 disabled:opacity-50`;
