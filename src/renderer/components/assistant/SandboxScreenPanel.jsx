import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    Alert02Icon,
    ArrowDownDoubleIcon,
    ArrowLeft01Icon,
    ArrowRight01Icon,
    ArrowRightDoubleIcon,
    ComputerIcon,
    LinkSquare02Icon,
    Loading03Icon,
    Refresh01Icon,
    ViewIcon,
    ViewOffIcon,
} from 'hugeicons-react';
import { OsIcon } from '../../lib/os-icons';
import Tooltip from '../ui/Tooltip';
import { HAIRLINE, HeaderButton } from './AssistantConversation';
import { PANE_HEADER_HEIGHT } from '../../lib/layout';
import { useT } from '../../i18n';

/**
 * Live screens for Spaceyard cloud sandboxes, sliding in beside a conversation.
 *
 * Uses Spaceyard's Stream API (`POST /v1/sandboxes/{uuid}/stream`), which
 * returns a standalone `embed_url` designed for an iframe and never exposes
 * the sandbox's OS password. When the agent uses more than one sandbox (or
 * spawns subagents that start sandboxes of their own), each appears as a tab
 * in the strip at the top, with an optional grid view to watch them all at once.
 */

/** Cached embed URLs so switching tabs or hiding/showing the drawer reconnects without extra calls. */
const streamCache = new Map(); // `${uuid}:${viewOnly ? 'ro' : 'rw'}` -> { embedUrl, expiresAtMs, watchUrl }

/** Refresh a live embed token this long before Spaceyard expires it. */
const REFRESH_LEAD_MS = 120_000;

/** Infer a distro icon key from Spaceyard's image name (e.g. "Ubuntu 24.04 desktop"). */
function distroFromImage(image) {
    const text = String(image || '').toLowerCase();
    for (const key of ['ubuntu', 'debian', 'fedora', 'centos', 'rocky', 'alma', 'arch', 'alpine', 'kali', 'mint', 'opensuse', 'suse', 'manjaro', 'nixos', 'gentoo']) {
        if (text.includes(key)) return key;
    }
    return '';
}

/** A compact tab label: drops the auto-generated "Acestes: " prefix when Spaceyard named it. */
function displayName(sandbox) {
    const raw = String(sandbox?.name || '').trim();
    const cleaned = raw.replace(/^Acestes:\s*/i, '').trim();
    return cleaned || String(sandbox?.uuid || '').slice(0, 8);
}

/** A crisp 2x2 grid glyph for watching multiple sandbox screens side by side. */
function GridGlyph({ size = 15 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="2" y="2" width="4.75" height="4.75" rx="1.2" />
            <rect x="9.25" y="2" width="4.75" height="4.75" rx="1.2" />
            <rect x="2" y="9.25" width="4.75" height="4.75" rx="1.2" />
            <rect x="9.25" y="9.25" width="4.75" height="4.75" rx="1.2" />
        </svg>
    );
}

/** A nudge along the tab strip, shown only when tabs extend past that end. */
function StripArrow({ direction, label, onClick }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className="shrink-0 w-6 h-7 flex items-center justify-center rounded-lg transition-colors outline-none
                text-gray-500 dark:text-gray-400 hover:bg-gray-100 hover:text-gray-900
                dark:hover:bg-surface-control dark:hover:text-white"
        >
            {direction < 0
                ? <ArrowLeft01Icon size={14} strokeWidth={2} />
                : <ArrowRight01Icon size={14} strokeWidth={2} />}
        </button>
    );
}

/** Small live indicator dot on a sandbox tab. */
function StatusDot({ status, primary }) {
    const starting = status === 'creating' || status === 'starting';
    if (starting) {
        return <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />;
    }
    return (
        <span
            className={`shrink-0 w-1.5 h-1.5 rounded-full ${primary ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500/75'}`}
            aria-hidden="true"
        />
    );
}

/** One sandbox tab in the drawer's top strip. */
function SandboxTab({ sandbox, label, ordinal = 1, active, onSelect }) {
    const t = useT();
    const ref = useRef(null);
    const distro = useMemo(() => distroFromImage(sandbox.image), [sandbox.image]);

    useEffect(() => {
        if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [active]);

    const tooltip = [
        ordinal > 1 ? `${label} ${ordinal}` : label,
        sandbox.image || (sandbox.os === 'windows' ? 'Windows' : 'Linux'),
        sandbox.fromSubagent && sandbox.sourceTitle
            ? t('assistant.sandboxFromSubagent', { title: sandbox.sourceTitle })
            : '',
    ].filter(Boolean).join('\n');

    return (
        <button
            ref={ref}
            type="button"
            role="tab"
            aria-selected={active}
            title={tooltip}
            onClick={onSelect}
            className={`local-term-tab min-w-[6.5rem] max-w-[14rem] h-7 px-2 flex items-center gap-1.5 rounded-lg text-xs
                transition-colors outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25 ${
                active
                    ? 'bg-gray-100 text-gray-900 dark:bg-surface-control dark:text-white'
                    : 'text-gray-500 dark:text-neutral-400 hover:bg-gray-100/70 hover:text-gray-900 dark:hover:bg-surface-control/60 dark:hover:text-white'
            }`}
            style={{ flex: '0 1 auto' }}
        >
            <OsIcon os={sandbox.os} distro={distro} className="w-3.5 h-3.5 shrink-0" />
            <span className="min-w-0 font-medium whitespace-nowrap truncate">{label}</span>
            {ordinal > 1 && (
                <span className="shrink-0 min-w-[1rem] h-4 px-1 rounded-md text-[10px] leading-4 font-semibold text-center
                    bg-gray-200/80 text-gray-600 dark:bg-white/10 dark:text-neutral-300"
                >
                    {ordinal}
                </span>
            )}
            <StatusDot status={sandbox.status} primary={sandbox.primary} />
        </button>
    );
}

/**
 * One sandbox's live VNC viewport.
 *
 * Waits until the drawer has finished sliding in (`settled`) before requesting
 * the stream and building the iframe, so the slide animation stays smooth.
 */
const SandboxViewport = memo(function SandboxViewport({
    sandbox,
    label,
    agentId,
    viewOnly,
    reloadSeq,
    visible,
    settled,
    resizing,
}) {
    const t = useT();
    const isStarting = sandbox.status === 'creating' || sandbox.status === 'starting';
    const [ready, setReady] = useState(settled);
    const [embedUrl, setEmbedUrl] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const refreshTimer = useRef(0);
    const distro = useMemo(() => distroFromImage(sandbox.image), [sandbox.image]);

    useEffect(() => {
        if (settled) setReady(true);
    }, [settled]);

    const cacheKey = `${sandbox.uuid}:${viewOnly ? 'ro' : 'rw'}`;

    useEffect(() => {
        clearTimeout(refreshTimer.current);
        if (!visible || !ready || isStarting) return undefined;

        let alive = true;
        const forceFresh = reloadSeq > 0 || attempt > 0;
        const cached = !forceFresh ? streamCache.get(cacheKey) : null;
        const now = Date.now();

        const scheduleRefresh = (expiresAtMs) => {
            clearTimeout(refreshTimer.current);
            if (!Number.isFinite(expiresAtMs)) return;
            const delay = Math.max(30_000, expiresAtMs - Date.now() - REFRESH_LEAD_MS);
            refreshTimer.current = setTimeout(() => {
                if (alive) setAttempt(n => n + 1);
            }, delay);
        };

        if (cached && (!cached.expiresAtMs || cached.expiresAtMs - now > REFRESH_LEAD_MS)) {
            setEmbedUrl(cached.embedUrl);
            setError('');
            setLoading(false);
            scheduleRefresh(cached.expiresAtMs);
            return () => {
                alive = false;
                clearTimeout(refreshTimer.current);
            };
        }

        setLoading(true);
        setError('');
        window.api.spaceyard?.stream?.(sandbox.uuid, { viewOnly, agentId })
            .then((result) => {
                if (!alive) return;
                setLoading(false);
                if (!result?.ok || !result.embedUrl) {
                    setError(result?.error || t('assistant.sandboxStreamFailed'));
                    return;
                }
                const expiresAtMs = result.expiresAt ? Date.parse(result.expiresAt) : NaN;
                streamCache.set(cacheKey, {
                    embedUrl: result.embedUrl,
                    expiresAtMs,
                    watchUrl: result.watchUrl || sandbox.watchUrl,
                });
                setEmbedUrl(result.embedUrl);
                setError('');
                scheduleRefresh(expiresAtMs);
            })
            .catch((err) => {
                if (!alive) return;
                setLoading(false);
                setError(err?.message || t('assistant.sandboxStreamFailed'));
            });

        return () => {
            alive = false;
            clearTimeout(refreshTimer.current);
        };
    }, [sandbox.uuid, sandbox.watchUrl, agentId, viewOnly, reloadSeq, attempt, visible, ready, isStarting, cacheKey, t]);

    if (isStarting) {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-neutral-950 text-neutral-300">
                <div className="relative w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center">
                    <OsIcon os={sandbox.os} distro={distro} className="w-6 h-6" />
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                    <Loading03Icon size={14} strokeWidth={2} className="animate-spin text-amber-400" />
                    <span>{t('assistant.sandboxStarting', { name: label })}</span>
                </div>
                <p className="max-w-xs text-[11px] leading-relaxed text-neutral-400">
                    {t('assistant.sandboxStartingHint')}
                </p>
            </div>
        );
    }

    if (error && !embedUrl) {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-neutral-950 text-neutral-300">
                <Alert02Icon size={22} strokeWidth={1.75} className="text-amber-400" />
                <p className="max-w-xs text-xs leading-relaxed text-neutral-300">{error}</p>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setAttempt(n => n + 1)}
                        className="h-7 px-3 rounded-lg text-xs font-medium bg-white/10 text-white
                            hover:bg-white/15 transition-colors outline-none"
                    >
                        {t('assistant.sandboxReconnect')}
                    </button>
                    {sandbox.watchUrl && (
                        <button
                            type="button"
                            onClick={() => window.api.links?.open(sandbox.watchUrl)}
                            className="h-7 px-3 rounded-lg text-xs font-medium text-neutral-300
                                hover:text-white hover:bg-white/[0.06] transition-colors outline-none"
                        >
                            {t('assistant.sandboxOpenConsole')}
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-black overflow-hidden">
            {embedUrl && (
                <iframe
                    key={`${embedUrl}:${reloadSeq}`}
                    src={embedUrl}
                    title={label}
                    allow="clipboard-read; clipboard-write"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full border-0 bg-black ${resizing ? 'pointer-events-none' : ''}`}
                />
            )}
            {(!embedUrl || loading) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-neutral-950/90 text-neutral-300 pointer-events-none">
                    <Loading03Icon size={18} strokeWidth={2} className="animate-spin text-neutral-400" />
                    <span className="text-xs text-neutral-400">{t('assistant.sandboxConnecting')}</span>
                </div>
            )}
        </div>
    );
});

function SandboxScreenPanel({
    sandboxes,
    agentId = '',
    visible = true,
    settled = true,
    direction = 'row',
    resizing = false,
}) {
    const t = useT();
    const { items, activeUuid, layout, select, hide, toggleLayout, focusFromGrid } = sandboxes;

    // Interactive by default (Spaceyard's own default), with a one-click lock
    // to watch-only mode so clicks cannot interfere while watching the agent.
    const [viewOnly, setViewOnly] = useState(false);
    // Per-sandbox reload counter so clicking Reload refreshes the active screen.
    const [reloadSeqs, setReloadSeqs] = useState({});

    const activeSandbox = items.find(item => item.uuid === activeUuid) || items[0] || null;

    // Labels with ordinals if two sandboxes share the same display name.
    const labels = useMemo(() => {
        const seen = new Map();
        return new Map(items.map((item) => {
            const name = displayName(item);
            const count = (seen.get(name) || 0) + 1;
            seen.set(name, count);
            return [item.uuid, { name, ordinal: count }];
        }));
    }, [items]);

    // Scroll overflow arrows for the sandbox tab strip, matching LocalTerminalPanel.
    const stripRef = useRef(null);
    const [edges, setEdges] = useState({ left: false, right: false });
    const measureEdges = useCallback(() => {
        const strip = stripRef.current;
        if (!strip) return;
        const left = strip.scrollLeft > 1;
        const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 3;
        setEdges(previous => (previous.left === left && previous.right === right ? previous : { left, right }));
    }, []);
    useEffect(() => {
        const strip = stripRef.current;
        if (!strip) return undefined;
        const observer = new ResizeObserver(measureEdges);
        observer.observe(strip);
        return () => observer.disconnect();
    }, [measureEdges]);
    useLayoutEffect(measureEdges, [measureEdges, items, labels]);

    const scrollStrip = useCallback((step) => {
        const strip = stripRef.current;
        if (!strip) return;
        strip.scrollBy({ left: step * Math.max(120, strip.clientWidth * 0.7), behavior: 'smooth' });
    }, []);

    const reloadActive = useCallback(() => {
        if (layout === 'grid') {
            setReloadSeqs((prev) => {
                const next = { ...prev };
                for (const item of items) next[item.uuid] = (prev[item.uuid] || 0) + 1;
                return next;
            });
            return;
        }
        if (!activeSandbox) return;
        setReloadSeqs(prev => ({ ...prev, [activeSandbox.uuid]: (prev[activeSandbox.uuid] || 0) + 1 }));
    }, [layout, items, activeSandbox]);

    return (
        // Keep keys typed inside the panel from triggering conversation chords (Ctrl+W / Ctrl+T).
        <div data-sandbox-screens className="absolute inset-0 flex flex-col bg-white dark:bg-surface-raised" onKeyDown={(event) => event.stopPropagation()}>
            <div
                className={`shrink-0 pl-2 pr-2 flex items-center gap-1 border-b ${HAIRLINE}`}
                style={{ height: PANE_HEADER_HEIGHT }}
            >
                <div className="relative min-w-0 flex-1 flex items-center">
                    {edges.left && (
                        <div className="absolute left-0 inset-y-0 z-10 flex items-center">
                            <StripArrow direction={-1} label={t('assistant.sandboxScrollLeft')} onClick={() => scrollStrip(-1)} />
                        </div>
                    )}
                    <div
                        ref={stripRef}
                        role="tablist"
                        aria-label={t('assistant.sandboxScreens')}
                        className="local-term-strip min-w-0 flex-1 flex items-center gap-1 overflow-x-auto scrollbar-none"
                        style={{ scrollPaddingInline: 28 }}
                        data-fade-left={edges.left ? 'true' : 'false'}
                        data-fade-right={edges.right ? 'true' : 'false'}
                        onScroll={measureEdges}
                        onWheel={(event) => {
                            if (event.deltaY === 0 || event.deltaX !== 0) return;
                            event.currentTarget.scrollLeft += event.deltaY;
                        }}
                    >
                        {items.map((item) => (
                            <SandboxTab
                                key={item.uuid}
                                sandbox={item}
                                label={labels.get(item.uuid)?.name || displayName(item)}
                                ordinal={labels.get(item.uuid)?.ordinal || 1}
                                active={layout === 'tabs' && item.uuid === activeSandbox?.uuid}
                                onSelect={() => {
                                    if (layout === 'grid') focusFromGrid(item.uuid);
                                    else select(item.uuid);
                                }}
                            />
                        ))}
                    </div>
                    {edges.right && (
                        <div className="absolute right-0 inset-y-0 z-10 flex items-center">
                            <StripArrow direction={1} label={t('assistant.sandboxScrollRight')} onClick={() => scrollStrip(1)} />
                        </div>
                    )}
                </div>

                {items.length > 1 && (
                    <HeaderButton
                        title={layout === 'grid' ? t('assistant.sandboxSingleView') : t('assistant.sandboxGridView')}
                        icon={layout === 'grid'
                            ? <ComputerIcon size={16} strokeWidth={1.75} className="text-gray-900 dark:text-white" />
                            : <GridGlyph size={15} />}
                        onClick={toggleLayout}
                    />
                )}

                <HeaderButton
                    title={viewOnly ? t('assistant.sandboxEnableControl') : t('assistant.sandboxWatchOnly')}
                    hint={viewOnly ? t('assistant.sandboxWatchOnlyActiveHint') : t('assistant.sandboxInteractiveHint')}
                    icon={viewOnly
                        ? <ViewIcon size={16} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
                        : <ViewOffIcon size={16} strokeWidth={1.75} />}
                    onClick={() => setViewOnly(value => !value)}
                />

                <HeaderButton
                    title={t('assistant.sandboxReconnect')}
                    icon={<Refresh01Icon size={16} strokeWidth={1.75} />}
                    onClick={reloadActive}
                />

                {activeSandbox?.watchUrl && (
                    <HeaderButton
                        title={t('assistant.sandboxOpenConsole')}
                        icon={<LinkSquare02Icon size={16} strokeWidth={1.75} />}
                        onClick={() => window.api.links?.open(activeSandbox.watchUrl)}
                    />
                )}

                <HeaderButton
                    title={t('assistant.sandboxHide')}
                    hint={t('assistant.sandboxHideHint')}
                    icon={direction === 'row'
                        ? <ArrowRightDoubleIcon size={16} strokeWidth={1.75} />
                        : <ArrowDownDoubleIcon size={16} strokeWidth={1.75} />}
                    onClick={hide}
                />
            </div>

            <div className="relative flex-1 min-h-0 bg-black">
                {layout === 'grid' && items.length > 1 ? (
                    <div
                        className="absolute inset-0 p-1.5 gap-1.5 grid bg-neutral-950"
                        style={{
                            gridTemplateColumns: items.length === 2 ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                            gridAutoRows: 'minmax(0, 1fr)',
                        }}
                    >
                        {items.map((item) => {
                            const info = labels.get(item.uuid);
                            const name = info?.ordinal > 1 ? `${info.name} ${info.ordinal}` : (info?.name || displayName(item));
                            const distro = distroFromImage(item.image);
                            return (
                                <div
                                    key={item.uuid}
                                    className="relative min-w-0 min-h-0 flex flex-col rounded-lg overflow-hidden border border-white/10 bg-black"
                                >
                                    <button
                                        type="button"
                                        onClick={() => focusFromGrid(item.uuid)}
                                        title={t('assistant.sandboxFocusTile')}
                                        className="shrink-0 h-7 px-2 flex items-center gap-1.5 bg-neutral-900/95 border-b border-white/[0.08]
                                            text-left text-[11px] font-medium text-neutral-200 hover:bg-neutral-800/90 transition-colors"
                                    >
                                        <OsIcon os={item.os} distro={distro} className="w-3.5 h-3.5 shrink-0" />
                                        <span className="min-w-0 flex-1 truncate">{name}</span>
                                        <StatusDot status={item.status} primary={item.primary} />
                                    </button>
                                    <div className="relative flex-1 min-h-0">
                                        {visible && (
                                            <SandboxViewport
                                                sandbox={item}
                                                label={name}
                                                agentId={agentId}
                                                viewOnly={viewOnly}
                                                reloadSeq={reloadSeqs[item.uuid] || 0}
                                                visible={visible}
                                                settled={settled}
                                                resizing={resizing}
                                            />
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    items.map((item) => {
                        const isFront = item.uuid === activeSandbox?.uuid;
                        const info = labels.get(item.uuid);
                        const name = info?.ordinal > 1 ? `${info.name} ${info.ordinal}` : (info?.name || displayName(item));
                        return (
                            // Leave visibility unset on the front tab so a hidden parent
                            // conversation tab stays hidden (never bleeds through).
                            <div
                                key={item.uuid}
                                className="absolute inset-0"
                                style={{ visibility: isFront ? undefined : 'hidden' }}
                            >
                                {visible && (
                                    <SandboxViewport
                                        sandbox={item}
                                        label={name}
                                        agentId={agentId}
                                        viewOnly={viewOnly}
                                        reloadSeq={reloadSeqs[item.uuid] || 0}
                                        visible={visible}
                                        settled={settled}
                                        resizing={resizing}
                                    />
                                )}
                            </div>
                        );
                    })
                )}

                {viewOnly && (
                    <Tooltip label={t('assistant.sandboxWatchOnlyActiveHint')} placement="top">
                        <button
                            type="button"
                            onClick={() => setViewOnly(false)}
                            className="absolute bottom-2.5 right-2.5 z-10 h-6 px-2.5 rounded-full flex items-center gap-1.5
                                text-[11px] font-medium bg-black/75 text-amber-300 border border-amber-400/30
                                backdrop-blur-sm hover:bg-black/90 transition-colors"
                        >
                            <ViewIcon size={12} strokeWidth={2} />
                            <span>{t('assistant.sandboxWatchOnlyBadge')}</span>
                        </button>
                    </Tooltip>
                )}
            </div>
        </div>
    );
}

export default memo(SandboxScreenPanel);
