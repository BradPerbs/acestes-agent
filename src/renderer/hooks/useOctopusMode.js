import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';

/** Where Home's octopus mode and its last agent are kept between runs. */
const OCTOPUS_STORE = 'home.octopus';

function readOctopus() {
    try {
        const stored = JSON.parse(localStorage.getItem(OCTOPUS_STORE) || '{}');
        return { on: Boolean(stored?.on), targetId: String(stored?.targetId || '') };
    } catch {
        return { on: false, targetId: '' };
    }
}

/** How long "Sent to ..." stays on the card after a prompt goes. */
const SENT_FOR = 2500;

/**
 * Octopus mode state, shortcuts (Ctrl+Shift+O, Alt+Left, Alt+Right), draft
 * hand-off across agent switches, and background tab launching.
 *
 * Shared by HomeStart (persisted in localStorage) and empty new conversation
 * tabs in ConversationView (local to the tab, starting off so normal chats
 * work immediately until switched on).
 */
export default function useOctopusMode({
    active = true,
    persist = false,
    agentId = '',
    agentLook = null,
    agents = [],
    onLaunch,
    onTargetChange,
    baseKey = '',
}) {
    const t = useT();
    const [round, setRound] = useState(0);
    const [octopus, setOctopus] = useState(() => (persist ? readOctopus() : { on: false, targetId: '' }));

    useEffect(() => {
        if (!persist) return;
        try {
            localStorage.setItem(OCTOPUS_STORE, JSON.stringify(octopus));
        } catch {
            // Not kept; it still works for this run.
        }
    }, [persist, octopus]);

    const on = Boolean(onLaunch) && octopus.on && agents.length > 0;
    // The last agent picked, while it still exists; the tab/selected one otherwise.
    const target = on
        ? (agents.find(agent => agent.id === octopus.targetId)
            || agents.find(agent => agent.id === agentId)
            || agents[0])
        : null;
    const composerAgentId = target?.id || agentId;
    const composerLook = target || agentLook;

    const keyFor = useCallback((nextOn, nextAgentId, nextRound) => (
        baseKey
            ? (nextOn ? `octopus:${nextAgentId}:${nextRound}` : baseKey)
            : `${nextAgentId}:${nextRound}`
    ), [baseKey]);

    const composerKey = keyFor(on, composerAgentId, round);

    /**
     * The words, pictures and files in the composer, as it last rendered,
     * and the draft carried into the next one: kept with the key it is for,
     * so it lands only in the composer mounted under that key.
     */
    const draftRef = useRef(null);
    const carryRef = useRef(null);
    const carryTo = useCallback((key) => {
        const draft = draftRef.current;
        const kept = draft && (draft.text?.trim() || draft.images?.length || draft.files?.length);
        carryRef.current = kept ? { key, draft } : null;
    }, []);
    const initialDraft = carryRef.current?.key === composerKey ? carryRef.current.draft : null;

    const retarget = useCallback((id) => {
        if (!id || id === composerAgentId) return;
        carryTo(keyFor(true, id, round));
        setOctopus(current => ({ ...current, targetId: id }));
        onTargetChange?.(id);
    }, [composerAgentId, round, carryTo, keyFor, onTargetChange]);

    const step = useCallback((delta) => {
        if (agents.length < 2) return;
        const at = Math.max(0, agents.findIndex(agent => agent.id === composerAgentId));
        retarget(agents[(at + delta + agents.length) % agents.length].id);
    }, [agents, composerAgentId, retarget]);

    const toggle = useCallback(() => {
        if (!onLaunch || agents.length === 0) return;
        const next = octopus.on
            ? { ...octopus, on: false }
            // Turned on, Home resumes where it was left; a tab starts on its own agent.
            : { on: true, targetId: persist && agents.some(agent => agent.id === octopus.targetId) ? octopus.targetId : agentId };
        const nextAgent = (next.on && next.targetId) || agentId;
        carryTo(keyFor(next.on, nextAgent, round));
        setOctopus(next);
    }, [onLaunch, persist, octopus, agents, agentId, round, carryTo, keyFor]);

    // "Sent to ..." for a moment after each prompt.
    const [sentTo, setSentTo] = useState(null);
    useEffect(() => {
        if (!sentTo) return undefined;
        const timer = setTimeout(() => setSentTo(null), SENT_FOR);
        return () => clearTimeout(timer);
    }, [sentTo]);

    // The composer as it is now, for a launch that resolves after it changed.
    const nowRef = useRef({ composerAgentId, round, on });
    nowRef.current = { composerAgentId, round, on };

    const launch = useCallback((message) => {
        const now = nowRef.current;
        if (now.on) {
            onLaunch?.({ ...message, background: true });
            const name = agents.find(agent => agent.id === message.agentId)?.name || target?.name || '';
            setSentTo({ name, at: Date.now() });
        } else {
            onLaunch?.(message);
        }
        // Anything typed while the conversation was being made goes on into
        // the next composer rather than away with this one.
        carryTo(keyFor(now.on, now.composerAgentId, now.round + 1));
        setRound(now.round + 1);
    }, [onLaunch, agents, target, carryTo, keyFor]);

    /**
     * The chords, while this start screen is in front: Ctrl+Shift+O turns the
     * mode on and off, Alt+Left and Alt+Right step through the agents.
     * Taken in the capture phase so the composer, which has the focus, does
     * not see them. See OCTOPUS_KEYS for how the tooltips spell them.
     */
    const keysRef = useRef({ on, toggle, step });
    keysRef.current = { on, toggle, step };
    useEffect(() => {
        if (!active || !onLaunch || agents.length === 0) return undefined;
        const handler = (event) => {
            if (event.metaKey) return;
            const claim = () => {
                event.preventDefault();
                event.stopPropagation();
            };
            if (event.ctrlKey && event.shiftKey && !event.altKey && event.code === 'KeyO') {
                claim();
                keysRef.current.toggle();
                return;
            }
            if (!keysRef.current.on || !event.altKey || event.ctrlKey || event.shiftKey) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                claim();
                keysRef.current.step(event.key === 'ArrowLeft' ? -1 : 1);
            }
        };
        document.addEventListener('keydown', handler, true);
        return () => document.removeEventListener('keydown', handler, true);
    }, [active, onLaunch, agents.length]);

    return {
        on,
        target,
        sentTo,
        agentId: composerAgentId,
        agentLook: composerLook,
        composerKey,
        initialDraft,
        draftRef,
        placeholder: on && target ? t('home.octopus.placeholder', { name: target.name }) : '',
        toggle,
        retarget,
        step,
        launch,
    };
}
