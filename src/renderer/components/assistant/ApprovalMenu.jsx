import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown01Icon, FlashIcon, FolderUnlockedIcon, SecurityCheckIcon, Shield01Icon, Tick02Icon } from 'hugeicons-react';
import Tooltip from '../ui/Tooltip';
import { useEnterOn } from '../../hooks/useEnter';
import { useT } from '../../i18n';

/**
 * What the assistant will do before asking, as a pill in the composer. It is
 * the conversation's, like the model: a pick moves this tab only, and is the
 * mode the next conversation starts in (see main's start-model.js).
 *
 * Matches the borderless rounded-2xl submenu style and theme surface tokens of
 * the composer plus menu.
 */

const APPROVALS = [
    {
        value: 'always',
        labelKey: 'assistant.approvalAlways',
        hintKey: 'assistant.approvalAlwaysHint',
        Icon: SecurityCheckIcon,
    },
    {
        value: 'writes',
        labelKey: 'assistant.approvalWrites',
        hintKey: 'assistant.approvalWritesHint',
        Icon: Shield01Icon,
    },
    {
        value: 'never',
        labelKey: 'assistant.approvalNever',
        hintKey: 'assistant.approvalNeverHint',
        Icon: FlashIcon,
    },
    // One step past Yolo: the folder fence and the runtimes' own sandboxes
    // come off too. Only the blocked list still refuses.
    {
        value: 'full',
        labelKey: 'assistant.approvalFull',
        hintKey: 'assistant.approvalFullHint',
        Icon: FolderUnlockedIcon,
    },
];

/**
 * Resolve the effective approval mode for display, taking any active run
 * policy override into account.
 */
export function effectiveApprovalMode(approval, runPolicy) {
    if (runPolicy && runPolicy !== 'inherit') {
        if (runPolicy === 'unrestricted') return 'full';
        if (runPolicy === 'full' || runPolicy === 'never') return 'never';
        if (runPolicy === 'always') return 'always';
        if (runPolicy === 'read-only') return 'read-only';
        return 'writes';
    }
    return approval || 'writes';
}

export default function ApprovalMenu({ settings, onChange, runPolicy }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const wrapRef = useRef(null);
    const menuRef = useRef(null);

    useEnterOn(menuRef, open && 'dialog');

    useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (event) => {
            if (wrapRef.current?.contains(event.target)) return;
            setOpen(false);
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('mousedown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDown, true);
        };
    }, [open]);

    const effectiveMode = effectiveApprovalMode(settings?.approval, runPolicy);
    const options = useMemo(() => {
        const base = APPROVALS.map(option => ({
            value: option.value,
            label: t(option.labelKey),
            hint: t(option.hintKey),
            Icon: option.Icon,
        }));
        if (effectiveMode === 'read-only') {
            return [
                {
                    value: 'read-only',
                    label: t('assistant.approvalReadOnlyRun'),
                    hint: t('assistant.approvalReadOnlyRunHint'),
                    Icon: Shield01Icon,
                },
                ...base,
            ];
        }
        return base;
    }, [effectiveMode, t]);

    const current = options.find(option => option.value === effectiveMode) || options[1] || options[0];
    const CurrentIcon = current.Icon;
    const loud = current.value === 'never' || current.value === 'full';

    return (
        <div ref={wrapRef} className="relative shrink-0">
            <Tooltip label={t('assistant.approvalsLabel', { mode: current.label })} placement="top" enabled={!open}>
                <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-label={t('assistant.approvalsLabel', { mode: current.label })}
                    onClick={() => setOpen(v => !v)}
                    className={`h-9 pl-2.5 pr-2 shrink-0 flex items-center gap-1 rounded-full transition-colors
                        outline-none focus-visible:ring-2
                        focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                        ${loud
                            ? open
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 dark:hover:bg-amber-500/25'
                            : open
                                ? 'bg-black/[0.1] dark:bg-surface-active text-gray-900 dark:text-white'
                                : 'bg-black/[0.05] dark:bg-surface-hover/75 text-gray-600 dark:text-gray-300 '
                                    + 'hover:bg-black/[0.09] dark:hover:bg-surface-hover hover:text-gray-900 dark:hover:text-white'}`}
                >
                    <CurrentIcon size={15} strokeWidth={1.85} />
                    <ArrowDown01Icon
                        size={12}
                        strokeWidth={2}
                        className={`shrink-0 opacity-65 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                    />
                </button>
            </Tooltip>

            {open && (
                <div
                    ref={menuRef}
                    role="menu"
                    aria-label={t('assistant.approvalsLabel', { mode: current.label })}
                    className="absolute bottom-full left-0 mb-2 z-40 w-64 max-w-[calc(100vw-2rem)] p-1.5 rounded-2xl
                        bg-white dark:bg-surface-control
                        shadow-[0_14px_38px_-8px_rgba(0,0,0,0.16)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.75)]"
                >
                    <div className="space-y-0.5">
                        {options.map((option) => {
                            const selected = option.value === current.value;
                            const OptionIcon = option.Icon;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={selected}
                                    onClick={() => {
                                        setOpen(false);
                                        if (option.value !== 'read-only' && option.value !== current.value) {
                                            onChange({ approval: option.value });
                                        }
                                    }}
                                    className={`w-full flex items-start gap-2.5 px-3 py-2 rounded-xl text-left transition-colors outline-none
                                        ${selected
                                            ? 'bg-gray-100/90 dark:bg-surface-hover/80 text-gray-900 dark:text-white'
                                            : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-surface-hover hover:text-gray-900 dark:hover:text-white'}`}
                                >
                                    <OptionIcon size={16} strokeWidth={1.8} className="shrink-0 mt-0.5 opacity-75" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[13px] font-medium leading-tight">
                                            {option.label}
                                        </span>
                                        <span className="block mt-0.5 text-[11.5px] leading-snug text-gray-500 dark:text-gray-400">
                                            {option.hint}
                                        </span>
                                    </span>
                                    {selected && (
                                        <Tick02Icon
                                            size={14}
                                            strokeWidth={2.4}
                                            className="shrink-0 mt-0.5 text-gray-900 dark:text-white"
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
