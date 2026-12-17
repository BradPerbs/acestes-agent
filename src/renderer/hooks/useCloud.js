import { useCallback, useEffect, useState } from 'react';

const EMPTY = {
    supported: false,
    signedIn: false,
    sessionExpired: false,
    signingIn: false,
    authUrl: '',
    syncing: false,
    cloudUrl: 'https://cloud.tryacestes.com',
    apiBaseUrl: '',
    autoSyncAgents: true,
    user: null,
    plan: null,
    models: [],
    customApis: [],
    agents: [],
    usage: null,
    syncedAt: 0,
    lastError: '',
    bridge: null,
};

/**
 * Live Acestes Cloud OAuth session, synced models, cloud agents, and plan usage.
 * Safe when rendered in environments without `window.api.cloud` (such as the web app).
 */
export default function useCloud() {
    const api = typeof window !== 'undefined' ? window.api?.cloud : null;
    const [cloud, setCloud] = useState(() => ({ ...EMPTY, supported: Boolean(api) }));

    useEffect(() => {
        if (!api) return undefined;
        let alive = true;

        api.status()
            .then((next) => {
                if (alive && next) setCloud({ ...EMPTY, ...next, supported: true });
            })
            .catch(() => {});

        const off = api.onStatus?.((next) => {
            if (alive && next) setCloud({ ...EMPTY, ...next, supported: true });
        });

        return () => {
            alive = false;
            off?.();
        };
    }, [api]);

    const login = useCallback(async (options = {}) => {
        if (!api) return { started: false };
        return api.login(options);
    }, [api]);

    const cancelLogin = useCallback(async () => {
        if (!api) return { ok: false };
        return api.cancelLogin();
    }, [api]);

    const sync = useCallback(async (options = {}) => {
        if (!api) return { ok: false };
        return api.sync(options);
    }, [api]);

    const logout = useCallback(async () => {
        if (!api) return { ok: false };
        return api.logout();
    }, [api]);

    const setConfig = useCallback(async (patch = {}) => {
        if (!api) return null;
        const next = await api.setConfig(patch);
        if (next) setCloud({ ...EMPTY, ...next, supported: true });
        return next;
    }, [api]);

    const bridgeSync = useCallback(async () => {
        if (!api?.bridgeSync) return { ok: false };
        return api.bridgeSync();
    }, [api]);

    const open = useCallback((subpath = '') => {
        if (!api) return;
        api.open(subpath).catch(() => {});
    }, [api]);

    return {
        cloud,
        login,
        cancelLogin,
        sync,
        logout,
        setConfig,
        bridgeSync,
        open,
    };
}
