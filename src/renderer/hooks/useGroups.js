import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * Multi-bot group chats, kept in sync with main (Desktop) or Convex (Cloud).
 */
export function useGroups() {
    const [groups, setGroups] = useState([]);
    const [loaded, setLoaded] = useState(false);

    const apply = useCallback((snapshot) => {
        if (!snapshot) return;
        const list = Array.isArray(snapshot) ? snapshot : (Array.isArray(snapshot.groups) ? snapshot.groups : []);
        setGroups(list);
        setLoaded(true);
    }, []);

    useEffect(() => {
        if (!window.api?.groups?.list) {
            setLoaded(true);
            return undefined;
        }
        let cancelled = false;
        window.api.groups.list().then((snap) => {
            if (!cancelled) apply(snap);
        }).catch(() => {
            if (!cancelled) setLoaded(true);
        });
        const off = window.api.groups.onChange?.((snap) => {
            if (!cancelled) apply(snap);
        });
        return () => {
            cancelled = true;
            off?.();
        };
    }, [apply]);

    const createGroup = useCallback(async (payload) => {
        if (!window.api?.groups?.create) return { error: 'Group chats are not available.' };
        const res = await window.api.groups.create(payload);
        if (res && !res.error) apply(res);
        return res;
    }, [apply]);

    const updateGroup = useCallback(async (payload) => {
        if (!window.api?.groups?.update) return { error: 'Group chats are not available.' };
        const res = await window.api.groups.update(payload);
        if (res && !res.error) apply(res);
        return res;
    }, [apply]);

    const removeGroup = useCallback(async (id) => {
        if (!window.api?.groups?.remove) return { error: 'Group chats are not available.' };
        const res = await window.api.groups.remove(id);
        if (res && !res.error) apply(res);
        return res;
    }, [apply]);

    return useMemo(() => ({
        groups,
        loaded,
        createGroup,
        updateGroup,
        removeGroup,
    }), [groups, loaded, createGroup, updateGroup, removeGroup]);
}

export default useGroups;
