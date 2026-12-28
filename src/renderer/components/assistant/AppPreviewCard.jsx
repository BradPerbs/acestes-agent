import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowUpRight01Icon,
    Globe02Icon,
    LinkSquare02Icon,
    Refresh01Icon,
} from 'hugeicons-react';
import { isSelfWindowOrigin, normalizePreviewTarget } from '../../lib/app-preview';
import { useT } from '../../i18n';

/**
 * An inline live preview card of a running web app, embedded right inside
 * the chat transcript.
 *
 * Shows a clean header with the app's address (globe + host/label) and an
 * "Open preview" button that slides open the full-size docked preview panel
 * beside the chat. Inside the card, desktop websites are rendered in a
 * scaled 1200x750 virtual viewport so wide layouts look like real desktop
 * previews rather than cramped mobile columns while staying live and
 * interactive.
 */

const VIRTUAL_WIDTH = 1200;
const VIRTUAL_HEIGHT = 750;
const DESKTOP_NATIVE_MIN = 1024;
const SANDBOX_ATTR = 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads';

function AppPreviewCard({ item, onOpenPreview = null }) {
    const t = useT();
    const target = useMemo(
        () => normalizePreviewTarget(item?.url || '', { port: item?.port || 0, label: item?.label || item?.title || '' }),
        [item?.url, item?.port, item?.label, item?.title],
    );

    const viewportRef = useRef(null);
    const [viewportWidth, setViewportWidth] = useState(0);
    const [reloadSeq, setReloadSeq] = useState(0);
    const [probe, setProbe] = useState(() => ({ state: 'checking', error: '' }));

    const selfOrigin = useMemo(
        () => (!target.error && isSelfWindowOrigin(target.url)),
        [target.error, target.url],
    );

    // Measure card width so we can scale a crisp desktop viewport into the chat column.
    useEffect(() => {
        const node = viewportRef.current;
        if (!node || typeof ResizeObserver !== 'function') return undefined;
        const measure = () => setViewportWidth(node.clientWidth || 0);
        measure();
        const observer = new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect?.width;
            if (Number.isFinite(width)) setViewportWidth(width);
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    // Probe reachability via main process so stopped dev servers from older
    // chats show a clean matte offline state instead of Chromium's error page.
    useEffect(() => {
        if (target.error || selfOrigin) return undefined;
        const probeApi = window.api?.ai?.probePreview;
        if (typeof probeApi !== 'function') {
            setProbe({ state: 'live', error: '' });
            return undefined;
        }
        let cancelled = false;
        let retryTimer = 0;

        const run = async (attempt) => {
            if (cancelled) return;
            if (attempt === 0) setProbe({ state: 'checking', error: '' });
            try {
                const res = await probeApi(target.url);
                if (cancelled) return;
                if (res?.ok) {
                    setProbe({ state: 'live', error: '' });
                    return;
                }
                // Give a freshly-launched dev server one short automatic retry.
                const isFresh = Number.isFinite(item?.at) && (Date.now() - item.at) < 15_000;
                if (attempt < 2 && isFresh) {
                    retryTimer = setTimeout(() => void run(attempt + 1), 1100);
                    return;
                }
                setProbe({ state: 'offline', error: res?.error || '' });
            } catch (err) {
                if (!cancelled) setProbe({ state: 'offline', error: err?.message || '' });
            }
        };

        void run(0);
        return () => {
            cancelled = true;
            clearTimeout(retryTimer);
        };
    }, [target.error, target.url, selfOrigin, reloadSeq, item?.at]);

    const handleReload = useCallback(() => {
        setReloadSeq(n => n + 1);
    }, []);

    const handleOpenPreview = useCallback(() => {
        if (target.error) return;
        if (typeof onOpenPreview === 'function') {
            onOpenPreview({
                id: item?.previewId || item?.id || target.url,
                url: target.url,
                label: target.label,
                host: target.host,
                port: target.port,
            });
            return;
        }
        window.api?.links?.open?.(target.url);
    }, [onOpenPreview, item?.previewId, item?.id, target]);

    const handleOpenExternal = useCallback(() => {
        if (!target.error) window.api?.links?.open?.(target.url);
    }, [target]);

    if (target.error) return null;

    const useScaledDesktop = viewportWidth > 0 && viewportWidth < DESKTOP_NATIVE_MIN;
    const scale = useScaledDesktop ? viewportWidth / VIRTUAL_WIDTH : 1;

    return (
        <div
            data-find-skip=""
            className="group/preview w-full rounded-2xl overflow-hidden
                border border-black/[0.08] dark:border-white/[0.1]
                bg-gray-100/85 dark:bg-[#17171a]
                shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.32)]"
        >
            {/* Header bar: globe + host/label on the left, reload + Open preview on the right */}
            <div className="h-9 px-3 flex items-center justify-between gap-2 select-none
                bg-gray-100/95 dark:bg-[#1c1c20]
                border-b border-black/[0.06] dark:border-white/[0.08]">
                <div className="min-w-0 flex items-center gap-2">
                    <Globe02Icon size={14} strokeWidth={1.75} className="shrink-0 text-gray-400 dark:text-neutral-400" />
                    <span
                        className="truncate text-[12px] font-medium text-gray-700 dark:text-neutral-200 tracking-[-0.005em]"
                        title={target.url}
                    >
                        {target.label}
                    </span>
                    {probe.state === 'live' && (
                        <span
                            className="shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-500/90"
                            title={t('assistant.previewLive')}
                            aria-hidden="true"
                        />
                    )}
                </div>

                <div className="shrink-0 flex items-center gap-1">
                    <button
                        type="button"
                        onClick={handleReload}
                        title={t('assistant.previewReload')}
                        aria-label={t('assistant.previewReload')}
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center transition-all outline-none
                            text-gray-400 dark:text-neutral-400
                            hover:text-gray-900 dark:hover:text-white
                            hover:bg-black/[0.06] dark:hover:bg-white/[0.08]
                            opacity-0 group-hover/preview:opacity-100 focus-visible:opacity-100"
                    >
                        <Refresh01Icon size={13} strokeWidth={1.85} className={probe.state === 'checking' ? 'animate-spin' : ''} />
                    </button>
                    <button
                        type="button"
                        onClick={handleOpenPreview}
                        title={target.url}
                        className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[12px] font-medium transition-colors outline-none
                            text-gray-600 dark:text-neutral-300
                            hover:text-gray-900 dark:hover:text-white
                            hover:bg-black/[0.05] dark:hover:bg-white/[0.08]
                            focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
                    >
                        <span>{t('assistant.previewOpen')}</span>
                        <ArrowUpRight01Icon size={13} strokeWidth={1.9} className="shrink-0" />
                    </button>
                </div>
            </div>

            {/* Live embedded viewport */}
            <div
                ref={viewportRef}
                className="relative w-full aspect-[16/10] bg-white dark:bg-[#111113] overflow-hidden"
            >
                {selfOrigin ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-6 text-center bg-gray-50 dark:bg-[#131316]">
                        <Globe02Icon size={18} strokeWidth={1.75} className="text-gray-400 dark:text-neutral-500" />
                        <p className="text-[12px] text-gray-600 dark:text-neutral-300 max-w-xs">
                            {t('assistant.previewSameOrigin', { host: target.host })}
                        </p>
                        <button
                            type="button"
                            onClick={handleOpenExternal}
                            className="h-7 px-3 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-medium
                                bg-gray-900 dark:bg-white text-white dark:text-black hover:opacity-90 transition-opacity"
                        >
                            <LinkSquare02Icon size={12} strokeWidth={1.9} />
                            <span>{t('assistant.previewOpenBrowser')}</span>
                        </button>
                    </div>
                ) : probe.state === 'checking' ? (
                    <div className="chart-shimmer absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center bg-gray-50 dark:bg-[#131316]">
                        <span className="text-[11.5px] text-gray-500 dark:text-neutral-400">
                            {t('assistant.previewConnecting', { host: target.label })}
                        </span>
                    </div>
                ) : probe.state === 'offline' ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-6 text-center bg-gray-50 dark:bg-[#131316]">
                        <div className="w-9 h-9 rounded-xl bg-black/[0.045] dark:bg-white/[0.06] flex items-center justify-center text-gray-400 dark:text-neutral-400">
                            <Globe02Icon size={17} strokeWidth={1.75} />
                        </div>
                        <div className="space-y-0.5 max-w-xs">
                            <div className="text-[12.5px] font-medium text-gray-800 dark:text-neutral-200">
                                {t('assistant.previewOfflineTitle')}
                            </div>
                            <div className="text-[11px] text-gray-500 dark:text-neutral-400 truncate" title={target.url}>
                                {target.url}
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                                type="button"
                                onClick={handleReload}
                                className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-medium
                                    bg-black/[0.06] dark:bg-white/[0.08] text-gray-800 dark:text-neutral-200
                                    hover:bg-black/[0.1] dark:hover:bg-white/[0.14] transition-colors"
                            >
                                <Refresh01Icon size={12} strokeWidth={1.85} />
                                <span>{t('assistant.previewRetry')}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenExternal}
                                className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-medium
                                    text-gray-600 dark:text-neutral-300
                                    hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
                            >
                                <LinkSquare02Icon size={12} strokeWidth={1.85} />
                                <span>{t('assistant.previewOpenBrowser')}</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <iframe
                        key={`${target.url}:${reloadSeq}`}
                        src={target.url}
                        title={target.label}
                        sandbox={SANDBOX_ATTR}
                        allow="clipboard-read; clipboard-write"
                        loading="lazy"
                        className="border-0 bg-white block"
                        style={useScaledDesktop ? {
                            width: `${VIRTUAL_WIDTH}px`,
                            height: `${VIRTUAL_HEIGHT}px`,
                            transform: `scale(${scale})`,
                            transformOrigin: 'top left',
                        } : {
                            width: '100%',
                            height: '100%',
                        }}
                    />
                )}
            </div>
        </div>
    );
}

export default memo(AppPreviewCard);
