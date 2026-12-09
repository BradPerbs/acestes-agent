import { useCallback, useEffect, useRef, useState } from 'react';
import SettingCard from './ui/SettingCard';
import SettingRow, { DIVIDED } from './ui/SettingRow';
import LoadingCard from './ui/LoadingCard';
import Toggle from './ui/Toggle';
import Button from '../ui/Button';
import useAssistantSettings, { FIELD_CLASS } from './useAssistantSettings';
import { AGENT_SETTINGS_JUMP } from './AgentSettingsNav';
import { useT } from '../../i18n';

/**
 * Per-agent chat and memory settings: the one-click quick prompts on an empty
 * chat for this agent, plus whether this agent keeps a memory notebook,
 * auto-remembers, tidies its memory, and builds procedural app maps.
 */

const toText = (list) => (list || []).join('\n');

export default function AgentChatSection({ agentId = '' }) {
    const t = useT();
    const { settings, update } = useAssistantSettings(agentId);
    const [prompts, setPrompts] = useState('');

    const promptsRef = useRef(null);
    const promptsBoxRef = useRef(null);
    const [litPrompts, setLitPrompts] = useState(false);
    const [jumps, setJumps] = useState(0);

    useEffect(() => {
        const onJump = () => setJumps(count => count + 1);
        window.addEventListener(AGENT_SETTINGS_JUMP, onJump);
        return () => window.removeEventListener(AGENT_SETTINGS_JUMP, onJump);
    }, []);

    const loaded = Boolean(settings);
    useEffect(() => {
        if (!loaded) return undefined;
        let wanted = '';
        try {
            wanted = window.sessionStorage.getItem('settings.focus') || '';
            if (wanted === 'quickPrompts') window.sessionStorage.removeItem('settings.focus');
        } catch {
            // No session storage: nothing to land on.
        }
        if (wanted !== 'quickPrompts') return undefined;

        promptsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        promptsBoxRef.current?.focus({ preventScroll: true });
        setLitPrompts(true);
        const timer = setTimeout(() => setLitPrompts(false), 1800);
        return () => clearTimeout(timer);
    }, [loaded, jumps]);

    const resolvedAgentId = settings?.agentId;
    useEffect(() => {
        if (settings) setPrompts(toText(settings.quickPrompts));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolvedAgentId, loaded]);

    const savePrompts = useCallback(async () => {
        const list = prompts.split('\n').map(line => line.trim()).filter(Boolean);
        const next = await update({ quickPrompts: list });
        setPrompts(toText(next.quickPrompts));
    }, [prompts, update]);

    if (!settings) return <LoadingCard />;

    const memoryOn = settings.memory !== false;

    return (
        <>
            <div
                ref={promptsRef}
                className={`rounded-xl transition-shadow duration-500 ${litPrompts
                    ? 'ring-2 ring-offset-2 ring-gray-900/40 dark:ring-white/50 ring-offset-white dark:ring-offset-neutral-900'
                    : ''}`}
            >
                <SettingCard>
                    <SettingRow
                        title={t('settings.assistant.quickPrompts')}
                        description={t('settings.assistant.quickPromptsDesc')}
                    >
                        <div className="space-y-3">
                            <textarea
                                ref={promptsBoxRef}
                                aria-label={t('settings.assistant.quickPrompts')}
                                rows={5}
                                spellCheck={false}
                                placeholder={t('settings.assistant.quickPromptsPlaceholder')}
                                className={`${FIELD_CLASS} text-xs leading-relaxed resize-y
                                    placeholder:text-gray-500 dark:placeholder:text-neutral-400`}
                                value={prompts}
                                onChange={(event) => setPrompts(event.target.value)}
                            />
                            <div className="flex items-center gap-3">
                                <Button size="sm" variant="secondary" onClick={savePrompts}>
                                    {t('settings.assistant.savePrompts')}
                                </Button>
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                    {t('settings.assistant.quickPromptsNote')}
                                </span>
                            </div>
                        </div>
                    </SettingRow>
                </SettingCard>
            </div>

            <SettingCard>
                <SettingRow
                    title={t('settings.assistant.memory')}
                    description={t(memoryOn ? 'settings.assistant.memoryDesc' : 'settings.assistant.memoryOffDesc')}
                    control={
                        <Toggle
                            ariaLabel={t('settings.assistant.memory')}
                            checked={memoryOn}
                            onChange={(value) => update({ memory: value })}
                        />
                    }
                />

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.assistant.autoRemember')}
                    description={t('settings.assistant.autoRememberDesc')}
                    control={
                        <Toggle
                            ariaLabel={t('settings.assistant.autoRemember')}
                            checked={memoryOn && Boolean(settings.autoRemember)}
                            disabled={!memoryOn}
                            onChange={(value) => update({ autoRemember: value })}
                        />
                    }
                />

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.assistant.memoryTidy')}
                    description={t('settings.assistant.memoryTidyDesc')}
                    control={
                        <Toggle
                            ariaLabel={t('settings.assistant.memoryTidy')}
                            checked={memoryOn && settings.memoryTidy !== false}
                            disabled={!memoryOn}
                            onChange={(value) => update({ memoryTidy: value })}
                        />
                    }
                />

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.assistant.procedures')}
                    description={t('settings.assistant.proceduresDesc')}
                    control={
                        <Toggle
                            ariaLabel={t('settings.assistant.procedures')}
                            checked={memoryOn && settings.procedures !== false}
                            disabled={!memoryOn}
                            onChange={(value) => update({ procedures: value })}
                        />
                    }
                />
            </SettingCard>
        </>
    );
}
