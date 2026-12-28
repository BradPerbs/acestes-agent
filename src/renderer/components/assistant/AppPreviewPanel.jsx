import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
    Cancel01Icon,
    ComputerIcon,
    Copy01Icon,
    Globe02Icon,
    LinkSquare02Icon,
    Refresh01Icon,
    Tick01Icon,
} from 'hugeicons-react';
import Tooltip from '../ui/Tooltip';
import { HAIRLINE } from './AssistantConversation';
import { isSelfWindowOrigin, normalizePreviewTarget } from '../../lib/app-preview';
import { useT } from '../../i18n';

/**
 * Full-size docked live app preview drawer beside the chat.
 *
 * Opened when the user clicks "Open preview" on an inline preview card in the
 * transcript. Shares the same smooth right-side slide motion and resizable
 * divider as the local terminal and cloud sandbox drawers.
 */

const SANDBOX_ATTR = 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads';

function MobileIcon({ size = 14 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="1.75" width="8" height="12.5" rx="1.75" />
            <line x1="7" y1="11.75" x2="9" y2="11.75" />
        </svg>
    );
}

function AppPreviewPanel({
    previews = [],
    activeId = '',
    resizing = false,
    onSelect,
    onClose,
}) {
    const t = useT();
    const [reloadSeq, setReloadSeq] = useState(0);
    const [viewport, setViewport] = useState('desktop'); // 'desktop' | 'mobile'
    const [copied, setCopied] = useState(false);
    const [probe, setProbe] = useState({ state: 'checking', error: '' });

    const active = useMemo(() => {
        if (!Array.isArray(previews) || previews.length === 0) return null;
        return previews.find(entry => entry.id === activeId || entry.url === activeId) || previews[previews.length - 1];
    }, [previews, activeId]);

    const target = useMemo(
        () => (active ? normalizePreviewTarget(active.url, { port: active.port, label: active.label }) : { error: 'No preview selected.' }),
        [active],
    );

    const selfOrigin = useMemo(
        () => (!target.error && isSelfWindowOrigin(target.url)),
        [target.error, target.url],
    );

    useEffect(() => {
        if (target.error || selfOrigin) return undefined;
        const probeApi = window.api?.ai?.probePreview;
        if (typeof probeApi !== 'function') {
            setProbe({ state: 'live', error: '' });
            return undefined;
        }
        let cancelled = false;
        setProbe({ state: 'checking', error: '' });
        probeApi(target.url)
            .then((res) => {
                if (cancelled) return;
                setProbe(res?.ok ? { state: 'live', error: '' } : { state: 'offline', error: res?.error || '' });
            })
            .catch((err) => {
                if (!cancelled) setProbe({ state: 'offline', error: err?.message || '' });
            });
        return () => { cancelled = true; };
    }, [target.error, target.url, selfOrigin, reloadSeq]);

    const handleCopy = useCallback(async () => {
        if (target.error) return;
        try {
            await navigator.clipboard.writeText(target.url);
        } catch {
            try {
                await window.api?.clipboard?.writeText?.(target.url);
            } catch {
                toast.error('Could not copy URL.');
                return;
            }
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        toast.success('Preview URL copied.');
    }, [target]);

    const handleOpenExternal = useCallback(() => {
        if (!target.error) window.api?.links?.open?.(target.url);
    }, [target]);

    return (
        <div className="h-full w-full flex flex-col rounded-2xl overflow-hidden
            border border-black/[0.08] dark:border-white/[0.09]
            bg-[#f4f5f7] dark:bg-surface-control/75">
            {/* Multi-preview tab strip when a conversation ran more than one app */}
            {previews.length > 1 && (
                <div className={`shrink-0 px-2.5 py-1.5 flex items-center gap-1 overflow-x-auto border-b ${HAIRLINE} bg-white/80 dark:bg-surface-raised/60`}>
                    {previews.map((entry) => {
                        const selected = active && (entry.id === active.id || entry.url === active.url);
                        return (
                            <button
                                key={entry.id || entry.url}
                                type="button"
                                onClick={() => onSelect?.(entry.id || entry.url)}
                                className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium shrink-0 transition-colors outline-none ${
                                    selected
                                        ? 'bg-gray-900/10 dark:bg-white/12 text-gray-900 dark:text-white'
                                        : 'text-gray-500 dark:text-neutral-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-gray-900 dark:hover:text-white'
                                }`}
                            >
                                <Globe02Icon size={12} strokeWidth={1.75} className="shrink-0" />
                                <span className="max-w-[11rem] truncate">{entry.label || entry.host || entry.url}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Toolbar */}
            <div className={`shrink-0 px-2.5 py-1.5 flex items-center gap-1.5 border-b ${HAIRLINE} bg-white dark:bg-surface-raised/50`}>
                <Tooltip label={t('assistant.previewReload')} placement="bottom">
                    <button
                        type="button"
                        onClick={() => setReloadSeq(n => n + 1)}
                        aria-label={t('assistant.previewReload')}
                        className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center
                            text-gray-500 dark:text-neutral-400
                            hover:bg-gray-100 dark:hover:bg-surface-control
                            hover:text-gray-900 dark:hover:text-white transition-colors outline-none"
                    >
                        <Refresh01Icon size={14} strokeWidth={1.75} className={probe.state === 'checking' ? 'animate-spin' : ''} />
                    </button>
                </Tooltip>

                <div className="min-w-0 flex-1 h-7 px-2.5 rounded-lg bg-gray-100 dark:bg-surface-control/80 flex items-center gap-1.5 text-[11.5px] text-gray-700 dark:text-neutral-200">
                    <Globe02Icon
                        size={12}
                        strokeWidth={1.75}
                        className={`shrink-0 ${probe.state === 'live' ? 'text-emerald-500' : 'text-gray-400 dark:text-neutral-500'}`}
                    />
                    <span className="truncate" title={target.error ? '' : target.url}>
                        {target.error ? t('assistant.previewTitle') : target.label}
                    </span>
                </div>

                {/* Desktop / Mobile viewport switcher */}
                <div className="shrink-0 inline-flex items-center rounded-lg p-0.5 bg-gray-100 dark:bg-surface-control/80">
                    <Tooltip label={t('assistant.previewDesktop')} placement="bottom">
                        <button
                            type="button"
                            onClick={() => setViewport('desktop')}
                            aria-label={t('assistant.previewDesktop')}
                            aria-pressed={viewport === 'desktop'}
                            className={`h-6 w-6 rounded-md inline-flex items-center justify-center transition-colors outline-none ${
                                viewport === 'desktop'
                                    ? 'bg-white dark:bg-white/15 text-gray-900 dark:text-white shadow-sm'
                                    : 'text-gray-500 dark:text-neutral-400 hover:text-gray-900 dark:hover:text-white'
                            }`}
                        >
                            <ComputerIcon size={13} strokeWidth={1.75} />
                        </button>
                    </Tooltip>
                    <Tooltip label={t('assistant.previewMobile')} placement="bottom">
                        <button
                            type="button"
                            onClick={() => setViewport('mobile')}
                            aria-label={t('assistant.previewMobile')}
                            aria-pressed={viewport === 'mobile'}
                            className={`h-6 w-6 rounded-md inline-flex items-center justify-center transition-colors outline-none ${
                                viewport === 'mobile'
                                    ? 'bg-white dark:bg-white/15 text-gray-900 dark:text-white shadow-sm'
                                    : 'text-gray-500 dark:text-neutral-400 hover:text-gray-900 dark:hover:text-white'
                            }`}
                        >
                            <MobileIcon size={13} />
                        </button>
                    </Tooltip>
                </div>

                <Tooltip label={t('assistant.previewCopyUrl')} placement="bottom">
                    <button
                        type="button"
                        onClick={() => void handleCopy()}
                        disabled={Boolean(target.error)}
                        aria-label={t('assistant.previewCopyUrl')}
                        className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center
                            text-gray-500 dark:text-neutral-400
                            hover:bg-gray-100 dark:hover:bg-surface-control
                            hover:text-gray-900 dark:hover:text-white transition-colors outline-none disabled:opacity-40"
                    >
                        {copied
                            ? <Tick01Icon size={13} strokeWidth={2.1} className="text-emerald-500" />
                            : <Copy01Icon size={13} strokeWidth={1.75} />}
                    </button>
                </Tooltip>

                <Tooltip label={t('assistant.previewOpenBrowser')} placement="bottom">
                    <button
                        type="button"
                        onClick={handleOpenExternal}
                        disabled={Boolean(target.error)}
                        aria-label={t('assistant.previewOpenBrowser')}
                        className="h-7 px-2 shrink-0 rounded-lg text-[11px] font-medium inline-flex items-center gap-1
                            bg-gray-900 dark:bg-white text-white dark:text-black
                            hover:opacity-90 transition-opacity disabled:opacity-40 outline-none"
                    >
                        <LinkSquare02Icon size={12} strokeWidth={1.85} />
                        <span>{t('assistant.previewOpenExternalShort')}</span>
                    </button>
                </Tooltip>

                <Tooltip label={t('assistant.previewClose')} placement="bottom">
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('assistant.previewClose')}
                        className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center
                            text-gray-500 dark:text-neutral-400
                            hover:bg-gray-100 dark:hover:bg-surface-control
                            hover:text-gray-900 dark:hover:text-white transition-colors outline-none"
                    >
                        <Cancel01Icon size={14} strokeWidth={1.9} />
                    </button>
                </Tooltip>
            </div>

            {/* Preview surface */}
            <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-auto bg-[#eceef1] dark:bg-[#0f0f12]">
                {target.error ? (
                    <div className="p-6 text-center text-xs text-gray-500 dark:text-neutral-400">
                        {t('assistant.previewEmpty')}
                    </div>
                ) : selfOrigin ? (
                    <div className="flex flex-col items-center gap-3 p-6 text-center max-w-sm">
                        <Globe02Icon size={20} strokeWidth={1.75} className="text-gray-400 dark:text-neutral-500" />
                        <p className="text-xs text-gray-600 dark:text-neutral-300">
                            {t('assistant.previewSameOrigin', { host: target.host })}
                        </p>
                        <button
                            type="button"
                            onClick={handleOpenExternal}
                            className="h-8 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium
                                bg-gray-900 dark:bg-white text-white dark:text-black hover:opacity-90 transition-opacity"
                        >
                            <LinkSquare02Icon size={13} strokeWidth={1.85} />
                            <span>{t('assistant.previewOpenBrowser')}</span>
                        </button>
                    </div>
                ) : probe.state === 'checking' ? (
                    <div className="chart-shimmer absolute inset-0 flex items-center justify-center text-xs text-gray-500 dark:text-neutral-400">
                        {t('assistant.previewConnecting', { host: target.label })}
                    </div>
                ) : probe.state === 'offline' ? (
                    <div className="flex flex-col items-center gap-3 p-6 text-center max-w-sm">
                        <div className="w-10 h-10 rounded-2xl bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-gray-400 dark:text-neutral-400">
                            <Globe02Icon size={19} strokeWidth={1.75} />
                        </div>
                        <div className="space-y-1">
                            <div className="text-sm font-medium text-gray-900 dark:text-white">
                                {t('assistant.previewOfflineTitle')}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-neutral-400 break-all">
                                {target.url}
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setReloadSeq(n => n + 1)}
                                className="h-8 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium
                                    bg-black/[0.07] dark:bg-white/10 text-gray-900 dark:text-white
                                    hover:bg-black/[0.12] dark:hover:bg-white/15 transition-colors"
                            >
                                <Refresh01Icon size={13} strokeWidth={1.85} />
                                <span>{t('assistant.previewRetry')}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenExternal}
                                className="h-8 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium
                                    text-gray-600 dark:text-neutral-300
                                    hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                            >
                                <LinkSquare02Icon size={13} strokeWidth={1.85} />
                                <span>{t('assistant.previewOpenBrowser')}</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <div
                        className={viewport === 'mobile'
                            ? 'my-4 w-[390px] max-w-full h-[min(844px,calc(100%-2rem))] rounded-[24px] overflow-hidden border border-black/15 dark:border-white/15 shadow-2xl bg-white'
                            : 'w-full h-full bg-white'}
                    >
                        <iframe
                            key={`${target.url}:${reloadSeq}`}
                            src={target.url}
                            title={target.label}
                            sandbox={SANDBOX_ATTR}
                            allow="clipboard-read; clipboard-write"
                            className={`w-full h-full border-0 bg-white ${resizing ? 'pointer-events-none' : ''}`}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

export default memo(AppPreviewPanel);
