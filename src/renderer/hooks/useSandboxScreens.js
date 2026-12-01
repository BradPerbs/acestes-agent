import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Cloud sandbox screens attached to one conversation (and any subagents or
 * delegated runs it spawned).
 *
 * Subscribes to main's `ai-sandboxes` updates for `conversationId`:
 * - Slides the right-side drawer open automatically when a sandbox starts or
 *   when an additional sandbox joins the conversation.
 * - Keeps the drawer closed if the user hid it, until they open it again or a
 *   new sandbox starts.
 * - Closes automatically once every sandbox has stopped or been destroyed.
 * - Tracks which tab is selected without fighting manual tab picks.
 */
export default function useSandboxScreens(conversationId, { onAutoOpen } = {}) {
    const [items, setItems] = useState([]);
    const [activeUuid, setActiveUuid] = useState('');
    const [open, setOpen] = useState(false);
    const [layout, setLayout] = useState('tabs');

    // UUIDs already seen in this conversation, so only a newly started or
    // newly attached sandbox auto-opens a drawer the user explicitly hid.
    const seenRef = useRef(new Set());
    // Set when the user explicitly picks a tab; cleared when a brand-new
    // sandbox arrives or the picked tab leaves.
    const manualPickRef = useRef(false);
    const onAutoOpenRef = useRef(onAutoOpen);
    onAutoOpenRef.current = onAutoOpen;

    const applyPayload = useCallback((payload, { initial = false } = {}) => {
        const list = Array.isArray(payload?.sandboxes) ? payload.sandboxes : [];
        const suggested = String(payload?.activeUuid || '');

        if (list.length === 0) {
            seenRef.current.clear();
            manualPickRef.current = false;
            setItems([]);
            setActiveUuid('');
            setOpen(false);
            setLayout('tabs');
            return;
        }

        const fresh = list.filter(item => !seenRef.current.has(item.uuid));
        for (const item of list) seenRef.current.add(item.uuid);
        // Prune UUIDs that stopped so restarting the same sandbox later counts as fresh.
        const currentIds = new Set(list.map(item => item.uuid));
        for (const id of [...seenRef.current]) {
            if (!currentIds.has(id)) seenRef.current.delete(id);
        }

        setItems(list);
        if (list.length < 2) setLayout('tabs');

        setActiveUuid((previous) => {
            if (fresh.length > 0) {
                manualPickRef.current = false;
                return (suggested && currentIds.has(suggested))
                    ? suggested
                    : fresh[fresh.length - 1].uuid;
            }
            if (previous && currentIds.has(previous) && manualPickRef.current) return previous;
            if (suggested && currentIds.has(suggested)) return suggested;
            if (previous && currentIds.has(previous)) return previous;
            return list[0]?.uuid || '';
        });

        if (fresh.length > 0) {
            setOpen(true);
            if (!initial) onAutoOpenRef.current?.();
        }
    }, []);

    useEffect(() => {
        seenRef.current = new Set();
        manualPickRef.current = false;
        setItems([]);
        setActiveUuid('');
        setOpen(false);
        setLayout('tabs');

        if (!conversationId || !window.api.spaceyard?.sandboxes) return undefined;

        let alive = true;
        window.api.spaceyard.sandboxes(conversationId)
            .then((payload) => { if (alive) applyPayload(payload, { initial: true }); })
            .catch(() => {});

        const unsubscribe = window.api.spaceyard.onSandboxes?.((payload) => {
            if (!alive || payload?.conversationId !== conversationId) return;
            applyPayload(payload);
        });

        return () => {
            alive = false;
            unsubscribe?.();
        };
    }, [conversationId, applyPayload]);

    const show = useCallback(() => {
        setOpen(true);
    }, []);

    const hide = useCallback(() => {
        setOpen(false);
    }, []);

    const toggle = useCallback(() => {
        setOpen(value => !value);
    }, []);

    const select = useCallback((uuid) => {
        manualPickRef.current = true;
        setActiveUuid(uuid);
    }, []);

    const toggleLayout = useCallback(() => {
        setLayout(mode => (mode === 'grid' ? 'tabs' : 'grid'));
    }, []);

    const focusFromGrid = useCallback((uuid) => {
        manualPickRef.current = true;
        setActiveUuid(uuid);
        setLayout('tabs');
    }, []);

    return {
        items,
        activeUuid,
        open: open && items.length > 0,
        layout: items.length > 1 ? layout : 'tabs',
        show,
        hide,
        toggle,
        select,
        setLayout,
        toggleLayout,
        focusFromGrid,
    };
}
