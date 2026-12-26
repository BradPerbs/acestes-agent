import { useCallback, useEffect, useRef, useState } from 'react';
import SettingCard from './ui/SettingCard';
import SettingRow, { DIVIDED } from './ui/SettingRow';
import Button from '../ui/Button';
import SegmentedControl from '../ui/SegmentedControl';
import AgentMark from '../assistant/AgentMark';
import { AGENT_COLORS, AGENT_FINISHES, agentColor, customColor, isCustomColor } from '../../lib/agent-colors';
import { AGENT_SHAPES, agentLook } from '../../lib/agent-look';
import { useAgents } from '../../hooks/useAgents';
import useAssistantSettings, { FIELD_CLASS } from './useAssistantSettings';
import { useT } from '../../i18n';

/**
 * Who one agent is: its live 3D look (color, shape, finish), its name, its
 * short description, and the standing instructions sent ahead of every
 * conversation it has.
 */

const WHEEL = 'conic-gradient(from 90deg, #EF4444, #F59E0B, #EAB308, #22C55E, #06B6D4, #3B82F6, #8B5CF6, #EC4899, #EF4444)';

function CustomColorCircle({ value, selected, onPick, label }) {
    const input = useRef(null);
    const open = () => {
        const start = onPick(value);
        const node = input.current;
        if (!node) return;
        if (start) node.value = start.toLowerCase();
        try {
            node.showPicker();
        } catch {
            node.click();
        }
    };
    return (
        <span className="relative inline-flex items-center justify-center">
            <button
                type="button"
                role="radio"
                aria-checked={selected}
                title={label}
                aria-label={label}
                onClick={open}
                style={{
                    background: value || WHEEL,
                    ...(selected && value ? { boxShadow: `0 0 0 2px var(--ring-gap, #f4f5f7), 0 0 0 4px ${value}` } : null),
                }}
                className={`w-6 h-6 rounded-full transition-transform hover:scale-110 active:scale-95 outline-none
                    ${selected && !value ? 'ring-2 ring-offset-2 ring-gray-900 dark:ring-white ring-offset-[#f4f5f7] dark:ring-offset-surface-control' : ''}
                    ${!selected ? 'focus-visible:ring-2 focus-visible:ring-gray-900/30 dark:focus-visible:ring-white/40' : ''}`}
            />
            <input
                ref={input}
                type="color"
                tabIndex={-1}
                aria-hidden="true"
                value={(value || '#7C3AED').toLowerCase()}
                onChange={event => onPick(customColor(event.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
            />
        </span>
    );
}

export default function AgentIdentitySection({ agentId = '' }) {
    const t = useT();
    const { agents, active, save } = useAgents();
    const agent = (agentId ? agents.find(entry => entry.id === agentId) : null) || active;
    const { settings, update } = useAssistantSettings(agent?.id || '');

    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [instructions, setInstructions] = useState('');
    const [savedInstructions, setSavedInstructions] = useState('');
    const [custom, setCustom] = useState(() => customColor(agent?.color) || null);

    const look = agentLook(agent);
    const activeAccent = agentColor(look.color).from || '#307AF0';
    const isNeutral = look.color === 'white' || look.color === 'black';
    const wearingCustom = isCustomColor(look.color);

    useEffect(() => {
        setName(agent?.name || '');
        setDescription(agent?.description || '');
        setCustom(customColor(agent?.color) || null);
    }, [agent?.id, agent?.name, agent?.description, agent?.color]);

    useEffect(() => {
        if (!settings) return;
        const text = settings.instructions || '';
        setInstructions(text);
        setSavedInstructions(text);
    }, [agent?.id, settings?.instructions]);

    const saveLook = useCallback((patch) => {
        if (!agent) return;
        save({ id: agent.id, ...patch });
    }, [agent, save]);

    const pickCustom = useCallback((value) => {
        const hex = customColor(value) || agentColor(look.color).from || '#7C3AED';
        setCustom(hex);
        saveLook({ color: hex });
        return hex;
    }, [look.color, saveLook]);

    const saveName = useCallback(async () => {
        const trimmed = name.trim();
        if (!agent || !trimmed || trimmed === agent.name) return;
        await save({ id: agent.id, name: trimmed });
    }, [agent, name, save]);

    const saveDescription = useCallback(async () => {
        const trimmed = description.trim();
        if (!agent || trimmed === (agent.description || '')) return;
        await save({ id: agent.id, description: trimmed });
    }, [agent, description, save]);

    const saveInstructions = useCallback(async () => {
        if (instructions === savedInstructions) return;
        const next = await update({ instructions });
        setSavedInstructions(next?.instructions || '');
    }, [instructions, savedInstructions, update]);

    return (
        <>
            <SettingCard>
                <SettingRow
                    title={t('settings.agent.look')}
                    description={t('settings.agent.lookDesc')}
                >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                        <div className="shrink-0 flex items-center justify-center">
                            <AgentMark size={68} look={look} animated active />
                        </div>

                        <div className="flex-1 min-w-0 space-y-3.5">
                            {/* Color swatches */}
                            <div
                                className="flex flex-wrap items-center gap-2"
                                role="radiogroup"
                                aria-label={t('agents.colorLabel')}
                            >
                                {AGENT_COLORS.map((option) => {
                                    const selected = look.color === option.id;
                                    const isWhite = option.id === 'white';
                                    const isBlack = option.id === 'black';
                                    const swatch = isWhite ? '#F4F4F6' : isBlack ? '#232530' : option.from;
                                    return (
                                        <button
                                            key={option.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={selected}
                                            title={option.label}
                                            onClick={() => saveLook({ color: option.id })}
                                            style={{
                                                backgroundColor: swatch,
                                                ...(selected && !isWhite && !isBlack ? { '--tw-ring-color': option.from } : null),
                                            }}
                                            className={`w-6 h-6 rounded-full transition-transform hover:scale-110 active:scale-95 outline-none
                                                ${isWhite ? 'border border-black/15 dark:border-white/20' : ''}
                                                ${isBlack ? 'border border-black/10 dark:border-white/25' : ''}
                                                ${selected
                                                    ? `ring-2 ring-offset-2 ring-offset-[#f4f5f7] dark:ring-offset-surface-control ${isWhite || isBlack ? 'ring-gray-900 dark:ring-white' : ''}`
                                                    : 'focus-visible:ring-2 focus-visible:ring-gray-900/30 dark:focus-visible:ring-white/40'}`}
                                        />
                                    );
                                })}
                                <CustomColorCircle
                                    value={custom}
                                    selected={wearingCustom}
                                    onPick={pickCustom}
                                    label={t('agents.customColor')}
                                />
                            </div>

                            {/* 3D shapes */}
                            <div
                                className="flex flex-wrap items-center gap-1.5"
                                role="radiogroup"
                                aria-label={t('agents.shapeLabel')}
                            >
                                {AGENT_SHAPES.map((shape) => {
                                    const selected = look.shape === shape;
                                    return (
                                        <button
                                            key={shape}
                                            type="button"
                                            role="radio"
                                            aria-checked={selected}
                                            title={t(`agents.shape.${shape}`)}
                                            aria-label={t(`agents.shape.${shape}`)}
                                            onClick={() => saveLook({ shape })}
                                            style={selected && !isNeutral ? { borderColor: activeAccent } : undefined}
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center border-[1.5px] transition-all outline-none
                                                hover:scale-105 active:scale-95
                                                focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                                                ${selected
                                                    ? (isNeutral
                                                        ? 'border-gray-900 dark:border-white bg-black/[0.03] dark:bg-white/[0.06]'
                                                        : 'bg-black/[0.02] dark:bg-white/[0.04]')
                                                    : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'}`}
                                        >
                                            <AgentMark size={24} look={{ ...look, shape }} />
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Finish */}
                            <div>
                                <SegmentedControl
                                    size="sm"
                                    ariaLabel={t('agents.finishLabel')}
                                    segments={AGENT_FINISHES.map(value => ({ value, label: t(`agents.finish.${value}`) }))}
                                    value={look.finish}
                                    onChange={(value) => saveLook({ finish: value })}
                                />
                            </div>
                        </div>
                    </div>
                </SettingRow>

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.agent.name')}
                    description={t('settings.agent.nameDesc')}
                    control={(
                        <div className="flex items-center gap-2 w-full max-w-xs">
                            <input
                                type="text"
                                value={name}
                                maxLength={60}
                                onChange={(event) => setName(event.target.value)}
                                onBlur={saveName}
                                onKeyDown={(event) => { if (event.key === 'Enter') saveName(); }}
                                className={FIELD_CLASS}
                            />
                        </div>
                    )}
                />

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.agent.description')}
                    description={t('settings.agent.descriptionDesc')}
                    control={(
                        <div className="flex items-center gap-2 w-full max-w-xs">
                            <input
                                type="text"
                                value={description}
                                maxLength={60}
                                placeholder={t('settings.agent.descriptionPlaceholder')}
                                onChange={(event) => setDescription(event.target.value)}
                                onBlur={saveDescription}
                                onKeyDown={(event) => { if (event.key === 'Enter') saveDescription(); }}
                                className={`${FIELD_CLASS} placeholder:text-gray-400 dark:placeholder:text-neutral-500`}
                            />
                        </div>
                    )}
                />
            </SettingCard>

            <SettingCard>
                <SettingRow
                    title={t('settings.agent.instructions')}
                    description={t('settings.agent.instructionsDesc')}
                >
                    <textarea
                        value={instructions}
                        onChange={(event) => setInstructions(event.target.value)}
                        rows={5}
                        maxLength={4000}
                        spellCheck={false}
                        placeholder={t('settings.agent.instructionsPlaceholder')}
                        className={`${FIELD_CLASS} resize-y font-mono text-xs leading-relaxed`}
                    />
                    <div className="mt-2 flex justify-end">
                        <Button
                            size="sm"
                            variant="primary"
                            disabled={instructions === savedInstructions}
                            onClick={saveInstructions}
                        >
                            {t('common.save')}
                        </Button>
                    </div>
                </SettingRow>
            </SettingCard>
        </>
    );
}
