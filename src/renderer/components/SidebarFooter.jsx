import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    ArrowLeft01Icon,
    CircleArrowUp02Icon,
    CloudIcon,
    LinkSquare02Icon,
    Loading03Icon,
    Logout01Icon,
    Refresh01Icon,
    Settings01Icon,
} from 'hugeicons-react';
import Tooltip from './ui/Tooltip';
import useUpdate from '../hooks/useUpdate';
import useCloud from '../hooks/useCloud';
import { useAgentSettings } from '../hooks/useUsageLimits';
import { useEnterOn } from '../hooks/useEnter';
import { formatRelativeTime } from '../lib/format';
import { SETTINGS_JUMP } from './settings/SettingsNav';
import { useT } from '../i18n';

const PANEL_WIDTH = 288;
const EDGE = 12;

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25';
const ACTIVE = 'bg-gray-900/[0.06] dark:bg-surface-control/80 text-gray-900 dark:text-white';
const IDLE = 'text-gray-500 dark:text-gray-400 hover:bg-gray-900/[0.06] hover:text-gray-900 dark:hover:bg-surface-control/80 dark:hover:text-white';
const NOTICE = 'w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left';

/** Three vertical bars of rising/varied height for usage, matching the footer's stroke weight. */
function UsageBarsIcon({ size = 17, strokeWidth = 1.8 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            aria-hidden="true"
        >
            <line x1="6.5" y1="19" x2="6.5" y2="14" />
            <line x1="12" y1="19" x2="12" y2="5.5" />
            <line x1="17.5" y1="19" x2="17.5" y2="10.5" />
        </svg>
    );
}

/**
 * The line under "Check for updates": the answer to the last press, or else
 * a short relative timestamp ("Checked yesterday") for when it last checked.
 */
function checkLine(t, status, message) {
    if (message) return message;
    if (!status || status.checking || status.downloading) return '';

    if (status.newer && !status.available && !status.ready) {
        return status.mode === 'install'
            ? t('settings.about.available', { version: status.latest.version })
            : t('settings.about.availableToDownload', { version: status.latest.version });
    }

    return status.checkedAt
        ? t('settings.about.checkedAt', { when: formatRelativeTime(status.checkedAt) })
        : '';
}

/**
 * The usage button in the sidebar footer: opens the Usage page in the main
 * area, where the footer then turns into the way back.
 */
function SidebarUsageButton({ agentId, onOpen, tooltipPlacement = 'top' }) {
    const t = useT();
    const settings = useAgentSettings(agentId);

    // Hidden only once settings explicitly report the assistant switched off.
    if (settings && settings.enabled === false) return null;

    return (
        <Tooltip label={t('statusBar.usageHint')} placement={tooltipPlacement}>
            <button
                type="button"
                aria-label={t('statusBar.usageLabel')}
                onClick={onOpen}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${FOCUS} ${IDLE}`}
            >
                <UsageBarsIcon size={17} strokeWidth={1.8} />
            </button>
        </Tooltip>
    );
}

/**
 * The Acestes Cloud button in the sidebar footer: one-click OAuth sign-in when
 * signed out, or a compact account + plan usage popover when signed in.
 */
function SidebarCloudButton({ onOpenSettings, tooltipPlacement = 'top', popoverSide = 'top' }) {
    const t = useT();
    const { cloud, login, cancelLogin, sync, logout, open: openWeb } = useCloud();
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const btnRef = useRef(null);
    const panelRef = useRef(null);

    useEnterOn(panelRef, open && 'fade');

    const close = useCallback(() => setOpen(false), []);

    useLayoutEffect(() => {
        if (!open || !btnRef.current) return;
        const rect = btnRef.current.getBoundingClientRect();
        if (popoverSide === 'right') {
            setPos({
                bottom: Math.max(EDGE, window.innerHeight - rect.bottom),
                left: Math.max(EDGE, Math.min(rect.right + 8, window.innerWidth - PANEL_WIDTH - EDGE)),
            });
            return;
        }
        setPos({
            bottom: window.innerHeight - rect.top + 8,
            left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - EDGE)),
        });
    }, [open, popoverSide]);

    useEffect(() => {
        if (!open) return;
        const handlePointer = (event) => {
            if (panelRef.current?.contains(event.target)) return;
            if (btnRef.current?.contains(event.target)) return;
            close();
        };
        const handleKey = (event) => { if (event.key === 'Escape') close(); };
        document.addEventListener('mousedown', handlePointer);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('resize', close);
        window.addEventListener('blur', close);
        return () => {
            document.removeEventListener('mousedown', handlePointer);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('resize', close);
            window.removeEventListener('blur', close);
        };
    }, [open, close]);

    if (!cloud.supported) return null;

    const user = cloud.user;
    const remainingPct = user?.usageRemainingPct ?? 100;
    const isExhausted = Boolean(user?.isExhausted);
    const isLow = Boolean(user?.isLowUsage || isExhausted);

    const openCloudSettings = () => {
        close();
        try {
            localStorage.setItem('settings.category', 'cloud');
            window.dispatchEvent(new Event(SETTINGS_JUMP));
        } catch {
            // Ignore storage errors.
        }
        onOpenSettings?.();
    };

    const label = cloud.signedIn
        ? `${user?.displayName || user?.email || 'Acestes Cloud'} (${remainingPct}%)`
        : t('settings.cloud.signInTooltip');

    const dotClass = !cloud.signedIn
        ? ''
        : isExhausted
            ? 'bg-red-500'
            : isLow
                ? 'bg-amber-500'
                : 'bg-emerald-500';

    return (
        <>
            <Tooltip label={label} placement={tooltipPlacement} enabled={!open}>
                <button
                    ref={btnRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label={label}
                    onClick={() => setOpen(prev => !prev)}
                    className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${FOCUS} ${
                        open ? ACTIVE : IDLE
                    }`}
                >
                    {cloud.signingIn || cloud.syncing
                        ? <Loading03Icon size={16} strokeWidth={2} className="animate-spin text-violet-500" />
                        : <CloudIcon size={17} strokeWidth={1.75} className={cloud.signedIn ? 'text-violet-500 dark:text-violet-400' : undefined} />}
                    {dotClass && (
                        <span
                            aria-hidden="true"
                            className={`absolute top-1 right-1 w-2 h-2 rounded-full ${dotClass} ring-2 ring-white dark:ring-surface-base`}
                        />
                    )}
                </button>
            </Tooltip>

            {open && createPortal(
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label={t('settings.cloud.title')}
                    className="fixed p-2 rounded-xl bg-white dark:bg-neutral-900 border border-gray-200
                        dark:border-neutral-700 shadow-xl z-[9999] app-no-drag"
                    style={{
                        bottom: pos?.bottom ?? -9999,
                        left: pos?.left ?? EDGE,
                        width: PANEL_WIDTH,
                        visibility: pos ? 'visible' : 'hidden',
                    }}
                >
                    {!cloud.signedIn ? (
                        <div className="p-1.5 space-y-2.5">
                            <div className="flex items-center gap-2">
                                <CloudIcon size={16} strokeWidth={1.8} className="text-violet-500 shrink-0" />
                                <span className="text-xs font-semibold text-gray-900 dark:text-white">
                                    {t('settings.cloud.title')}
                                </span>
                            </div>
                            <p className="text-[11px] leading-relaxed text-gray-500 dark:text-neutral-400">
                                {t('settings.cloud.popoverSignedOut')}
                            </p>
                            {cloud.signingIn ? (
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-neutral-300">
                                        <Loading03Icon size={12} className="animate-spin text-violet-500" />
                                        {t('settings.cloud.waitingShort')}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => cancelLogin()}
                                        className="text-[11px] font-medium text-gray-500 hover:text-gray-900 dark:text-neutral-400 dark:hover:text-white"
                                    >
                                        {t('common.cancel')}
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => { login(); }}
                                    className="w-full h-8 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors"
                                >
                                    {t('settings.cloud.signIn')}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={openCloudSettings}
                                className="w-full flex items-center justify-center h-7 rounded-lg text-[11px] text-gray-500 dark:text-neutral-400 hover:bg-gray-100 dark:hover:bg-neutral-800 hover:text-gray-900 dark:hover:text-white transition-colors"
                            >
                                {t('settings.cloud.cloudSettings')}
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-1">
                            <div className="px-2 py-1.5 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                                            {user?.displayName || user?.username}
                                        </div>
                                        {user?.email && (
                                            <div className="text-[11px] text-gray-500 dark:text-neutral-400 truncate">
                                                {user.email}
                                            </div>
                                        )}
                                    </div>
                                    {user?.planName && (
                                        <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-violet-500/15 text-violet-600 dark:text-violet-300">
                                            {user.planName}
                                        </span>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                                        <span className="text-gray-500 dark:text-neutral-400">
                                            {t('settings.cloud.planUsageTitle')}
                                        </span>
                                        <span className="font-semibold text-gray-900 dark:text-white">
                                            {remainingPct}% {t('settings.cloud.left')}
                                        </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-white/[0.08] overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${
                                                isExhausted ? 'bg-red-500' : isLow ? 'bg-amber-500' : 'bg-violet-500'
                                            }`}
                                            style={{ width: `${Math.max(remainingPct > 0 ? 4 : 0, remainingPct)}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="-mx-2 my-1 border-t border-gray-100 dark:border-neutral-800" />

                            <button
                                type="button"
                                disabled={cloud.syncing}
                                onClick={() => { sync({ importAgents: true }); }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-gray-700 dark:text-neutral-200 hover:bg-gray-100 dark:hover:bg-neutral-800 disabled:opacity-60"
                            >
                                {cloud.syncing
                                    ? <Loading03Icon size={13} className="animate-spin" />
                                    : <Refresh01Icon size={13} strokeWidth={2} />}
                                <span>{t('settings.cloud.syncNow')}</span>
                            </button>

                            <button
                                type="button"
                                onClick={openCloudSettings}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-gray-700 dark:text-neutral-200 hover:bg-gray-100 dark:hover:bg-neutral-800"
                            >
                                <Settings01Icon size={13} strokeWidth={1.8} />
                                <span>{t('settings.cloud.cloudSettings')}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => { close(); openWeb(''); }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-gray-700 dark:text-neutral-200 hover:bg-gray-100 dark:hover:bg-neutral-800"
                            >
                                <LinkSquare02Icon size={13} strokeWidth={1.8} />
                                <span>{t('settings.cloud.openWeb')}</span>
                            </button>

                            <div className="-mx-2 my-1 border-t border-gray-100 dark:border-neutral-800" />

                            <button
                                type="button"
                                onClick={() => { close(); logout(); }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-gray-500 dark:text-neutral-400 hover:bg-gray-100 dark:hover:bg-neutral-800 hover:text-gray-900 dark:hover:text-white"
                            >
                                <Logout01Icon size={13} strokeWidth={1.8} />
                                <span>{t('settings.cloud.signOut')}</span>
                            </button>
                        </div>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}

/**
 * The update button at the bottom-right of the sidebar, moved here from the
 * title bar bell. Shows an up-arrow-in-circle inside a subtle circular button
 * and opens an upward popover to check, download, or restart to install.
 */
function SidebarUpdateButton({ tooltipPlacement = 'top', popoverSide = 'top' }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [checkBusy, setCheckBusy] = useState(false);
    const [installBusy, setInstallBusy] = useState(false);
    const [checkMessage, setCheckMessage] = useState('');
    const [pos, setPos] = useState(null);
    const btnRef = useRef(null);
    const panelRef = useRef(null);

    useEnterOn(panelRef, open && 'fade');

    const { status, check, open: openInBrowser, download, install } = useUpdate();

    const update = status?.available ? status.latest : null;
    const ready = Boolean(status?.ready);
    const downloading = Boolean(status?.downloading);

    const summary = !update ? '' : ready
        ? t('settings.about.ready', { version: status.readyVersion })
        : downloading
            ? t('settings.about.downloadingVersion', { version: update.version })
            : t('settings.about.available', { version: update.version });

    const verb = ready
        ? (installBusy ? t('settings.about.checkingShort') : t('settings.about.restartShort'))
        : downloading
            ? `${status.progress ?? 0}%`
            : t('settings.about.downloadShort');
    const act = ready
        ? install
        : downloading
            ? null
            : (status?.mode === 'install' ? download : openInBrowser);

    const checking = checkBusy || Boolean(status?.checking);
    const canCheck = Boolean(status) && !status.disabled;

    const close = useCallback(() => setOpen(false), []);

    const runCheck = async () => {
        setCheckBusy(true);
        setCheckMessage('');

        try {
            const result = await check();
            setCheckMessage(result.success ? '' : result.message);
        } catch (error) {
            setCheckMessage(error.message);
        } finally {
            setCheckBusy(false);
        }
    };

    useEffect(() => {
        if (open) setCheckMessage('');
    }, [open]);

    const checkNote = checking ? '' : checkLine(t, status, checkMessage);

    useLayoutEffect(() => {
        if (!open || !btnRef.current) return;
        const rect = btnRef.current.getBoundingClientRect();
        if (popoverSide === 'right') {
            setPos({
                bottom: Math.max(EDGE, window.innerHeight - rect.bottom),
                left: Math.max(EDGE, Math.min(rect.right + 8, window.innerWidth - PANEL_WIDTH - EDGE)),
            });
            return;
        }
        setPos({
            bottom: window.innerHeight - rect.top + 8,
            left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - EDGE)),
        });
    }, [open, popoverSide]);

    useEffect(() => {
        if (!open) return;

        const handlePointer = (event) => {
            if (panelRef.current?.contains(event.target)) return;
            if (btnRef.current?.contains(event.target)) return;
            close();
        };
        const handleKey = (event) => { if (event.key === 'Escape') close(); };

        document.addEventListener('mousedown', handlePointer);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('resize', close);
        window.addEventListener('blur', close);
        return () => {
            document.removeEventListener('mousedown', handlePointer);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('resize', close);
            window.removeEventListener('blur', close);
        };
    }, [open, close]);

    const notice = (
        <>
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="flex-1 min-w-0 truncate text-xs font-medium text-gray-900 dark:text-white">
                {summary}
            </span>
            <span className="shrink-0 text-[10px] font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                {verb}
            </span>
        </>
    );

    return (
        <>
            <Tooltip label={summary || t('settings.about.updates')} placement={tooltipPlacement} enabled={!open}>
                <button
                    ref={btnRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label={summary || t('settings.about.updates')}
                    onClick={() => setOpen(prev => !prev)}
                    className={`relative w-8 h-8 rounded-full flex items-center justify-center transition-colors ${FOCUS} ${
                        update
                            ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                            : open
                                ? 'bg-gray-900/[0.1] dark:bg-surface-hover text-gray-900 dark:text-white'
                                : 'bg-gray-900/[0.06] dark:bg-surface-control/80 text-gray-600 dark:text-gray-300 hover:bg-gray-900/[0.1] hover:text-gray-900 dark:hover:bg-surface-hover dark:hover:text-white'
                    }`}
                >
                    {checking
                        ? <Loading03Icon size={16} strokeWidth={2} className="animate-spin" />
                        : <CircleArrowUp02Icon size={17} strokeWidth={1.75} />}
                    {update && (
                        <span
                            aria-hidden="true"
                            className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-surface-base"
                        />
                    )}
                </button>
            </Tooltip>

            {open && createPortal(
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label={t('settings.about.updates')}
                    className="fixed p-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-gray-200
                        dark:border-neutral-700 shadow-xl z-[9999] app-no-drag"
                    style={{
                        bottom: pos?.bottom ?? -9999,
                        left: pos?.left ?? EDGE,
                        width: PANEL_WIDTH,
                        visibility: pos ? 'visible' : 'hidden',
                    }}
                >
                    {status?.version && (
                        <div className="flex items-center justify-between px-2 py-1 text-[11px] text-gray-500 dark:text-neutral-400">
                            <span className="font-medium text-gray-700 dark:text-gray-200">Acestes Agent</span>
                            <span className="tabular-nums">v{status.version}</span>
                        </div>
                    )}

                    {update && (
                        <>
                            <div className="-mx-1.5 my-1 border-t border-gray-100 dark:border-neutral-800" />
                            {act ? (
                                <button
                                    type="button"
                                    disabled={act === install && installBusy}
                                    className={`${NOTICE} transition-colors hover:bg-gray-100 dark:hover:bg-neutral-800 disabled:opacity-60 disabled:cursor-not-allowed`}
                                    onClick={async () => {
                                        if (act === install) {
                                            if (installBusy) return;
                                            setInstallBusy(true);
                                            try {
                                                const result = await install();
                                                if (result?.installed) close();
                                            } finally {
                                                setInstallBusy(false);
                                            }
                                            return;
                                        }
                                        close();
                                        act();
                                    }}
                                >
                                    {notice}
                                </button>
                            ) : (
                                <div className={NOTICE}>{notice}</div>
                            )}

                            {downloading && status.progress !== null && (
                                <div className="px-2 pb-1.5">
                                    <div
                                        role="progressbar"
                                        aria-label={t('settings.about.downloading')}
                                        aria-valuenow={status.progress}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        className="h-1 rounded-full bg-gray-200 dark:bg-neutral-700 overflow-hidden"
                                    >
                                        <div
                                            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300 ease-out"
                                            style={{ width: `${status.progress}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {canCheck && (
                        <>
                            <div className="-mx-1.5 my-1 border-t border-gray-100 dark:border-neutral-800" />
                            <button
                                type="button"
                                onClick={runCheck}
                                disabled={checking || Boolean(status.downloading) || installBusy}
                                className="w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-left transition-colors
                                    hover:bg-gray-100 dark:hover:bg-neutral-800
                                    disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
                            >
                                <span className="mt-px shrink-0 text-gray-500 dark:text-gray-400">
                                    {checking
                                        ? <Loading03Icon size={13} strokeWidth={2} className="animate-spin" />
                                        : <Refresh01Icon size={13} strokeWidth={2} />}
                                </span>
                                <span className="flex-1 min-w-0">
                                    <span className={`block text-xs font-medium ${
                                        status.downloading || installBusy
                                            ? 'text-gray-400 dark:text-neutral-500'
                                            : 'text-gray-900 dark:text-white'
                                    }`}>
                                        {checking ? t('settings.about.checkingShort') : t('settings.about.checkNow')}
                                    </span>
                                    {checkNote && (
                                        <span className="block mt-0.5 text-[11px] leading-snug text-gray-400 dark:text-neutral-500">
                                            {checkNote}
                                        </span>
                                    )}
                                </span>
                            </button>
                        </>
                    )}

                    {status?.disabled && (
                        <>
                            <div className="-mx-1.5 my-1 border-t border-gray-100 dark:border-neutral-800" />
                            <p className="px-2 py-1.5 text-[11px] text-gray-400 dark:text-neutral-500">
                                {t('settings.about.disabled')}
                            </p>
                        </>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}

/**
 * The app-level utility strip at the bottom of the sidebar: general Settings
 * and Usage on the left, Update on the right. Kept out of the agent block
 * above because these belong to the app as a whole, not one agent.
 *
 * While the Usage page is up, Settings and Usage give way to one wide Back
 * button, the way T3 Code's sidebar does for its Issues and Pull requests:
 * the page has taken the main area, so the way out sits where you came in.
 */
function SidebarFooter({ activeNav, onNavChange, onNavBack, activeAgent, vertical = false }) {
    const t = useT();
    const settingsActive = activeNav === 'settings';
    const tooltipPlacement = vertical ? 'right' : 'top';
    const popoverSide = vertical ? 'right' : 'top';

    if (vertical) {
        if (activeNav === 'usage') {
            return (
                <div className="shrink-0 flex flex-col items-center gap-1 pt-2 pb-1">
                    <Tooltip label={t('usage.back')} placement="right">
                        <button
                            type="button"
                            aria-label={t('usage.back')}
                            onClick={() => onNavBack?.()}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${FOCUS} ${IDLE}`}
                        >
                            <ArrowLeft01Icon size={17} strokeWidth={1.9} />
                        </button>
                    </Tooltip>

                    <SidebarUpdateButton tooltipPlacement={tooltipPlacement} popoverSide={popoverSide} />
                </div>
            );
        }

        return (
            <div className="shrink-0 flex flex-col items-center gap-1 pt-2 pb-1">
                <Tooltip label={t('nav.settings')} placement="right">
                    <button
                        type="button"
                        aria-label={t('nav.settings')}
                        aria-current={settingsActive ? 'page' : undefined}
                        onClick={() => onNavChange('settings')}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${FOCUS} ${
                            settingsActive ? ACTIVE : IDLE
                        }`}
                    >
                        <Settings01Icon
                            size={17}
                            strokeWidth={1.75}
                            className={settingsActive ? 'agent-accent' : undefined}
                        />
                    </button>
                </Tooltip>

                <SidebarUsageButton
                    agentId={activeAgent?.id}
                    onOpen={() => onNavChange('usage')}
                    tooltipPlacement={tooltipPlacement}
                />

                <SidebarCloudButton
                    onOpenSettings={() => onNavChange('settings')}
                    tooltipPlacement={tooltipPlacement}
                    popoverSide={popoverSide}
                />

                <SidebarUpdateButton tooltipPlacement={tooltipPlacement} popoverSide={popoverSide} />
            </div>
        );
    }

    if (activeNav === 'usage') {
        return (
            <div className="shrink-0 flex items-center justify-between gap-2 pt-2 pb-1 px-1.5">
                <button
                    type="button"
                    onClick={() => onNavBack?.()}
                    className={`flex-1 min-w-0 h-8 px-2.5 rounded-lg flex items-center gap-2 text-[13px] font-medium
                        transition-colors ${FOCUS} ${IDLE}`}
                >
                    <ArrowLeft01Icon size={16} strokeWidth={1.9} className="shrink-0" />
                    <span className="truncate">{t('usage.back')}</span>
                </button>

                <SidebarUpdateButton />
            </div>
        );
    }

    return (
        <div className="shrink-0 flex items-center justify-between gap-2 pt-2 pb-1 px-1.5">
            <div className="flex items-center gap-1">
                <Tooltip label={t('nav.settings')} placement="top">
                    <button
                        type="button"
                        aria-label={t('nav.settings')}
                        aria-current={settingsActive ? 'page' : undefined}
                        onClick={() => onNavChange('settings')}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${FOCUS} ${
                            settingsActive ? ACTIVE : IDLE
                        }`}
                    >
                        <Settings01Icon
                            size={17}
                            strokeWidth={1.75}
                            className={settingsActive ? 'agent-accent' : undefined}
                        />
                    </button>
                </Tooltip>

                <SidebarUsageButton
                    agentId={activeAgent?.id}
                    onOpen={() => onNavChange('usage')}
                />

                <SidebarCloudButton
                    onOpenSettings={() => onNavChange('settings')}
                />
            </div>

            <SidebarUpdateButton />
        </div>
    );
}

export default memo(SidebarFooter);
