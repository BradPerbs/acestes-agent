import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown01Icon, ArrowLeft01Icon, InformationCircleIcon } from 'hugeicons-react';
import Button from './ui/Button';
import Field, { FIELD_CLASS } from './ui/Field';
import SegmentedControl from './ui/SegmentedControl';
import AgentMark from './assistant/AgentMark';
import { AGENT_COLORS, AGENT_FINISHES, agentColor, customColor, isCustomColor } from '../lib/agent-colors';
import { AGENT_SHAPES, agentLook } from '../lib/agent-look';
import { useT } from '../i18n';

/**
 * Minimal main-card screen for creating or editing an agent.
 *
 * Centered on the open canvas: live 3D face, a row of colored circles, a row
 * of icon-only shapes, a quiet finish toggle, Name input, and primary button.
 * Workspace execution mode and folder grants stay folded behind a subtle
 * toggle until needed.
 */

const MODES = ['host', 'container'];
const FOLDER_MODES = ['read', 'write'];

const MODE_NOTES = {
    host: {
        can: ['agents.mode.host.can1', 'agents.mode.host.can2', 'agents.mode.host.can3'],
        cannot: ['agents.mode.host.cannot1', 'agents.mode.host.cannot2'],
    },
    container: {
        can: ['agents.mode.container.can1', 'agents.mode.container.can2', 'agents.mode.container.can3'],
        cannot: ['agents.mode.container.cannot1', 'agents.mode.container.cannot2', 'agents.mode.container.cannot3'],
    },
};

const PANEL_WIDTH = 560;
const PANEL_EDGE = 12;
const PANEL_GAP = 8;

function ModeInfo() {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState(null);
    const markRef = useRef(null);
    const panelRef = useRef(null);

    const measure = () => {
        const rect = markRef.current?.getBoundingClientRect();
        if (!rect) return;
        const width = Math.min(PANEL_WIDTH, window.innerWidth - PANEL_EDGE * 2);
        const left = Math.min(Math.max(rect.left, PANEL_EDGE), window.innerWidth - PANEL_EDGE - width);
        const panelHeight = panelRef.current?.offsetHeight || 0;
        const below = rect.bottom + PANEL_GAP;
        const fitsBelow = panelHeight === 0 || below + panelHeight <= window.innerHeight - PANEL_EDGE;
        setPosition(fitsBelow
            ? { left, top: below, width, maxHeight: window.innerHeight - PANEL_EDGE - below }
            : { left, bottom: window.innerHeight - rect.top + PANEL_GAP, width, maxHeight: rect.top - PANEL_GAP - PANEL_EDGE });
    };

    useLayoutEffect(() => {
        if (!open) return undefined;
        measure();
        const frame = requestAnimationFrame(measure);
        window.addEventListener('resize', measure);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('resize', measure);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onPointer = (event) => {
            if (markRef.current?.contains(event.target)) return;
            if (panelRef.current?.contains(event.target)) return;
            setOpen(false);
        };
        const onKey = (event) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey, true);
        };
    }, [open]);

    const panel = open && createPortal(
        <div
            ref={panelRef}
            role="dialog"
            aria-label={t('agents.mode.info')}
            style={{
                position: 'fixed',
                left: position?.left ?? PANEL_EDGE,
                top: position?.top,
                bottom: position?.bottom,
                width: position?.width ?? PANEL_WIDTH,
                maxHeight: position?.maxHeight,
                visibility: position ? 'visible' : 'hidden',
            }}
            className="z-[300] overflow-y-auto p-4 rounded-2xl text-[12px] leading-snug
                bg-white dark:bg-surface-control
                shadow-[0_14px_38px_-8px_rgba(0,0,0,0.16)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.75)] text-gray-700 dark:text-gray-300"
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {MODES.map(mode => (
                    <section key={mode} className="min-w-0">
                        <h4 className="text-[13px] font-semibold text-gray-900 dark:text-white">
                            {t(`agents.mode.${mode}`)}
                        </h4>
                        <p className="mt-0.5 mb-2.5 text-[11px] text-gray-500 dark:text-neutral-400">
                            {t(`agents.mode.${mode}.desc`)}
                        </p>

                        <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            {t('agents.mode.can')}
                        </div>
                        <ul className="mt-1 mb-2.5 space-y-1">
                            {MODE_NOTES[mode].can.map(key => (
                                <li key={key} className="flex gap-1.5">
                                    <span className="text-emerald-600 dark:text-emerald-400 shrink-0">✓</span>
                                    <span>{t(key)}</span>
                                </li>
                            ))}
                        </ul>

                        <div className="text-xs font-medium text-red-600 dark:text-red-400">
                            {t('agents.mode.cannot')}
                        </div>
                        <ul className="mt-1 space-y-1">
                            {MODE_NOTES[mode].cannot.map(key => (
                                <li key={key} className="flex gap-1.5">
                                    <span className="text-red-500 dark:text-red-400 shrink-0">✕</span>
                                    <span>{t(key)}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
            <p className="mt-4 pt-3 border-t border-black/[0.06] dark:border-white/[0.07] text-[11px] text-gray-500 dark:text-neutral-400">
                {t('agents.mode.footnote')}
            </p>
        </div>,
        document.body,
    );

    return (
        <>
            <button
                ref={markRef}
                type="button"
                aria-label={t('agents.mode.info')}
                aria-expanded={open}
                onClick={() => setOpen(value => !value)}
                className="inline-flex items-center justify-center w-5 h-5 rounded-full
                    text-gray-400 dark:text-neutral-500
                    hover:text-gray-700 dark:hover:text-gray-200
                    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25 outline-none"
            >
                <InformationCircleIcon size={15} strokeWidth={1.75} />
            </button>
            {panel}
        </>
    );
}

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
                    ...(selected && value ? { boxShadow: `0 0 0 2px var(--ring-gap, transparent), 0 0 0 4px ${value}` } : null),
                }}
                className={`w-6 h-6 rounded-full transition-transform hover:scale-110 active:scale-95 outline-none
                    ${selected && !value ? 'ring-2 ring-offset-2 ring-gray-900 dark:ring-white ring-offset-white dark:ring-offset-surface-base' : ''}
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

export default function AgentEditorView({ agent = null, suggestedLook = null, isActive = true, onClose, onSave }) {
    const t = useT();
    const [name, setName] = useState(agent?.name || '');
    const [look, setLook] = useState(() => agentLook(agent || suggestedLook));
    const setPart = (part) => (value) => setLook(current => ({ ...current, [part]: value }));

    const [custom, setCustom] = useState(() => customColor(agent?.color) || null);
    const pickCustom = (value) => {
        const hex = customColor(value) || agentColor(look.color).from || '#7C3AED';
        setCustom(hex);
        setPart('color')(hex);
        return hex;
    };
    const wearingCustom = isCustomColor(look.color);

    const [mode, setMode] = useState('host');
    const [folders, setFolders] = useState(() => (agent?.sandbox?.folders || []).map(folder => ({ ...folder })));
    const [showWorkspace, setShowWorkspace] = useState(() => Boolean(agent?.sandbox?.folders?.length));
    const [saving, setSaving] = useState(false);
    const [greeting, setGreeting] = useState(false);
    const markBoxRef = useRef(null);
    const finishTimerRef = useRef(null);
    const committedRef = useRef(false);

    const activeAccent = agentColor(look.color).from || '#307AF0';
    const isNeutral = look.color === 'white' || look.color === 'black';

    useEffect(() => {
        if (!isActive || greeting) return undefined;
        const onKey = (event) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isActive, greeting, onClose]);

    useEffect(() => () => {
        if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    }, []);

    const addFolder = async () => {
        const picked = await window.api.agents.chooseFolder();
        if (!picked?.path) return;
        setFolders(current => (current.some(folder => folder.path === picked.path)
            ? current
            : [...current, { path: picked.path, mode: 'write' }]));
    };

    const setFolderMode = (index, next) => setFolders(current => current.map((folder, at) => (
        at === index ? { ...folder, mode: next } : folder
    )));

    const removeFolder = (index) => setFolders(current => current.filter((folder, at) => at !== index));

    const completeCreation = async (trimmed, withHandoff = true) => {
        if (committedRef.current) return;
        committedRef.current = true;
        if (finishTimerRef.current) {
            clearTimeout(finishTimerRef.current);
            finishTimerRef.current = null;
        }
        let handoff = null;
        if (withHandoff && markBoxRef.current) {
            const r = markBoxRef.current.getBoundingClientRect();
            handoff = {
                rect: { left: r.left, top: r.top, width: r.width, height: r.height },
                look,
                name: trimmed,
            };
        }
        try {
            await onSave(trimmed, look, { execution: mode, folders }, { handoff });
        } finally {
            setSaving(false);
        }
    };

    const submit = async () => {
        const trimmed = name.trim();
        if (!trimmed || saving || greeting) return;
        setSaving(true);

        if (agent) {
            try {
                await onSave(trimmed, look, { folders });
            } finally {
                setSaving(false);
            }
            return;
        }

        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (reduced) {
            await completeCreation(trimmed, false);
            return;
        }

        // Phase 1: dissolve the controls, greet with a wink + speech bubble, then hand off into Home
        setGreeting(true);
        finishTimerRef.current = setTimeout(() => {
            completeCreation(trimmed, true);
        }, 1400);
    };

    return (
        <div
            className="absolute inset-0 overflow-y-auto flex flex-col"
            id="agent-editor-view"
            onClick={greeting ? () => completeCreation(name.trim(), true) : undefined}
        >
            {/* Quiet top-left Back button */}
            <div className={`shrink-0 flex items-center px-5 pt-4 transition-opacity duration-300 ${greeting ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                        text-xs font-medium text-gray-500 dark:text-neutral-400
                        hover:text-gray-900 dark:hover:text-white
                        hover:bg-black/[0.04] dark:hover:bg-white/[0.06]
                        transition-colors outline-none
                        focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
                >
                    <ArrowLeft01Icon size={15} strokeWidth={1.85} />
                    <span>{t('common.back')}</span>
                </button>
            </div>

            <form
                onSubmit={(event) => { event.preventDefault(); submit(); }}
                className="flex-1 flex flex-col items-center justify-center px-6 py-8"
            >
                <div className="w-full max-w-[460px] flex flex-col items-center relative">
                    {/* Large live 3D face floating directly on the open canvas */}
                    <div
                        ref={markBoxRef}
                        className="inline-flex transition-transform duration-500 ease-out"
                        style={greeting ? { transform: 'translateY(56px) scale(1.12)' } : undefined}
                    >
                        <AgentMark size={92} look={look} animated greet={greeting} active={isActive} />
                    </div>

                    {/* Minimal greeting bubble appearing right under the face without shifting layout */}
                    {greeting && (
                        <div
                            className="agent-intro-bubble absolute top-[172px] left-1/2 -translate-x-1/2 whitespace-nowrap
                                px-4 py-2.5 rounded-2xl
                                bg-gray-100 dark:bg-white/[0.08] text-gray-900 dark:text-white
                                text-[14px] font-medium tracking-[-0.01em]
                                border border-black/[0.05] dark:border-white/[0.08]
                                shadow-sm select-none"
                        >
                            {t('agents.introBubble', { name: name.trim() })}
                        </div>
                    )}

                    {/* Controls dissolve softly away during the greeting moment */}
                    <div
                        className={`w-full flex flex-col items-center transition-all duration-300 ease-out ${
                            greeting ? 'opacity-0 translate-y-2 pointer-events-none select-none' : 'opacity-100'
                        }`}
                    >

                    {/* Selectable color circles */}
                    <div
                        className="mt-7 flex flex-wrap items-center justify-center gap-2.5"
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
                                    onClick={() => setPart('color')(option.id)}
                                    style={{
                                        backgroundColor: swatch,
                                        ...(selected && !isWhite && !isBlack ? { '--tw-ring-color': option.from } : null),
                                    }}
                                    className={`w-6 h-6 rounded-full transition-transform hover:scale-110 active:scale-95 outline-none
                                        ${isWhite ? 'border border-black/15 dark:border-white/20' : ''}
                                        ${isBlack ? 'border border-black/10 dark:border-white/25' : ''}
                                        ${selected
                                            ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-surface-base ${isWhite || isBlack ? 'ring-gray-900 dark:ring-white' : ''}`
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

                    {/* Icon-only 3D shape row */}
                    <div
                        className="mt-4 flex flex-wrap items-center justify-center gap-1.5"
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
                                    onClick={() => setPart('shape')(shape)}
                                    style={selected && !isNeutral ? { borderColor: activeAccent } : undefined}
                                    className={`w-10 h-10 rounded-xl flex items-center justify-center border-[1.5px] transition-all outline-none
                                        hover:scale-105 active:scale-95
                                        focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                                        ${selected
                                            ? (isNeutral
                                                ? 'border-gray-900 dark:border-white bg-black/[0.03] dark:bg-white/[0.06]'
                                                : 'bg-black/[0.02] dark:bg-white/[0.04]')
                                            : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'}`}
                                >
                                    <AgentMark size={26} look={{ ...look, shape }} />
                                </button>
                            );
                        })}
                    </div>

                    {/* Quiet finish selector */}
                    <div className="mt-4">
                        <SegmentedControl
                            size="sm"
                            ariaLabel={t('agents.finishLabel')}
                            segments={AGENT_FINISHES.map(value => ({ value, label: t(`agents.finish.${value}`) }))}
                            value={look.finish}
                            onChange={setPart('finish')}
                        />
                    </div>

                    {/* Name only */}
                    <div className="mt-7 w-full max-w-[340px]">
                        <Field label={t('agents.nameLabel')}>
                            <input
                                autoFocus
                                type="text"
                                value={name}
                                maxLength={60}
                                onChange={(event) => setName(event.target.value)}
                                placeholder={t('agents.namePlaceholder')}
                                className={FIELD_CLASS}
                            />
                        </Field>
                    </div>

                    {/* Primary action */}
                    <div className="mt-5 flex items-center gap-2">
                        <Button variant="primary" onClick={submit} disabled={!name.trim() || saving}>
                            {agent ? t('common.save') : t('agents.create')}
                        </Button>
                    </div>

                    {/* Quiet optional workspace / folders disclosure */}
                    <div className="mt-6 w-full max-w-[380px] flex flex-col items-center">
                        <button
                            type="button"
                            onClick={() => setShowWorkspace(v => !v)}
                            className="inline-flex items-center gap-1 text-xs text-gray-400 dark:text-neutral-500
                                hover:text-gray-700 dark:hover:text-neutral-300 transition-colors outline-none"
                        >
                            <span>{t('agents.foldersLabel')}</span>
                            {folders.length > 0 && !showWorkspace && (
                                <span className="tabular-nums">({folders.length})</span>
                            )}
                            <ArrowDown01Icon
                                size={13}
                                strokeWidth={2}
                                className={`transition-transform duration-150 ${showWorkspace ? 'rotate-180' : ''}`}
                            />
                        </button>

                        {showWorkspace && (
                            <div className="mt-4 w-full pt-4 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-col gap-4">
                                {!agent && (
                                    <div className="flex flex-col gap-2">
                                        <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-neutral-400">
                                            {t('agents.modeLabel')}
                                            <ModeInfo />
                                        </span>
                                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('agents.modeLabel')}>
                                            {MODES.map(option => (
                                                <button
                                                    key={option}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={mode === option}
                                                    onClick={() => setMode(option)}
                                                    className={`text-left px-3 py-2 rounded-xl transition-colors outline-none
                                                        ${mode === option
                                                            ? 'bg-gray-900/[0.07] dark:bg-white/[0.09] text-gray-900 dark:text-white'
                                                            : 'bg-black/[0.025] dark:bg-white/[0.025] hover:bg-black/[0.045] dark:hover:bg-white/[0.05]'}`}
                                                >
                                                    <div className="text-xs font-medium text-gray-900 dark:text-white">
                                                        {t(`agents.mode.${option}`)}
                                                    </div>
                                                    <div className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-neutral-400">
                                                        {t(`agents.mode.${option}.desc`)}
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="flex flex-col gap-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-medium text-gray-500 dark:text-neutral-400">
                                            {t('agents.foldersLabel')}
                                        </span>
                                        <Button size="sm" variant="secondary" onClick={addFolder}>
                                            {t('agents.addFolder')}
                                        </Button>
                                    </div>
                                    {folders.length > 0 && (
                                        <ul className="space-y-1.5">
                                            {folders.map((folder, index) => (
                                                <li
                                                    key={folder.path}
                                                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5
                                                        bg-black/[0.03] dark:bg-white/[0.04]"
                                                >
                                                    <span
                                                        className="flex-1 min-w-0 truncate font-mono text-xs text-gray-800 dark:text-gray-200"
                                                        title={folder.path}
                                                    >
                                                        {folder.path}
                                                    </span>
                                                    <SegmentedControl
                                                        size="sm"
                                                        ariaLabel={t('agents.foldersLabel')}
                                                        segments={FOLDER_MODES.map(value => ({
                                                            value,
                                                            label: t(`agents.folder.${value}`),
                                                        }))}
                                                        value={folder.mode}
                                                        onChange={(value) => setFolderMode(index, value)}
                                                    />
                                                    <Button size="sm" variant="ghost" onClick={() => removeFolder(index)}>
                                                        {t('common.remove')}
                                                    </Button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    </div>
                </div>
            </form>
        </div>
    );
}
