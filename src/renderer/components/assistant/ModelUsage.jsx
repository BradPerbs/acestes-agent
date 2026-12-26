import { memo, useEffect, useMemo, useState } from 'react';
import { Loading03Icon } from 'hugeicons-react';
import Tooltip from '../ui/Tooltip';
import useUsageLimits from '../../hooks/useUsageLimits';
import { PROVIDER_NAMES } from '../../lib/ai-catalog';
import {
    PLAN_RUNTIMES, STALE_AFTER, accountName, answeringAccount, keyOf, lastRead,
    modelBarWindows, selectModelWindows, span, toneOf, windowLabel, windowShort,
} from '../../lib/usage-limits';
import { useT } from '../../i18n';

/**
 * Plan usage for the model currently selected in this chat's composer,
 * sitting on the right of the composer's top bar beside the tok/s and cache
 * stats. Clicking refreshes the answering account's limits; hovering lists
 * every window that applies to the selected model along with reset times.
 */

const TICK = 60 * 1000;
const RETRY_AFTER = 3 * 60 * 1000;
const FADED_AFTER = 60 * 60 * 1000;

const FILL = {
    ok: 'bg-gray-500 dark:bg-neutral-300/80',
    warn: 'bg-amber-500',
    over: 'bg-red-500',
};

const TEXT = {
    ok: 'text-gray-500 dark:text-gray-400',
    warn: 'text-amber-600 dark:text-amber-400',
    over: 'text-red-600 dark:text-red-400',
};

function shortName(window, disambiguate) {
    if (disambiguate) {
        if (window.id === 'seven_day_opus') return 'Opus';
        if (window.id === 'seven_day_sonnet') return 'Sonnet';
        if (window.id.startsWith('model:')) return window.label || '7d';
    }
    return windowShort(window);
}

function Meter({ window, label }) {
    const tone = toneOf(window);
    const used = Math.round(window.used ?? 0);
    return (
        <span className="flex items-center gap-1.5">
            {label && <span className="text-gray-400 dark:text-neutral-500">{label}</span>}
            <span className="relative w-7 h-[3px] rounded-full bg-gray-300/80 dark:bg-white/[0.09] overflow-hidden">
                <span
                    className={`absolute inset-y-0 left-0 rounded-full ${FILL[tone]} transition-[width] duration-700`}
                    style={{ width: `${Math.max(used, used > 0 ? 4 : 0)}%` }}
                />
            </span>
            <span className={TEXT[tone]}>{used}%</span>
        </span>
    );
}

function PendingMeter() {
    return (
        <span className="flex items-center gap-1.5 text-gray-400 dark:text-neutral-500">
            <span>5h</span>
            <span className="w-7 h-[3px] rounded-full bg-gray-300/80 dark:bg-white/[0.09] animate-pulse" />
            <span>-</span>
        </span>
    );
}

function TooltipRow({ name, value }) {
    return (
        <span className="flex items-center justify-between gap-4 tabular-nums">
            <span className="opacity-70">{name}</span>
            <span>{value}</span>
        </span>
    );
}

function ModelUsage({ settings, active = true }) {
    const t = useT();
    const { overview, checking, check } = useUsageLimits();
    const [now, setNow] = useState(() => Date.now());

    const provider = settings?.provider || '';
    const model = settings?.model || '';
    const planned = Boolean(settings) && settings.enabled !== false && PLAN_RUNTIMES.has(provider);
    const account = planned ? answeringAccount(overview, settings, provider) : null;
    const accountKey = account ? keyOf(provider, account.id) : '';
    const entry = accountKey ? overview.limits?.[accountKey] : null;
    const busy = Boolean(accountKey) && checking.has(accountKey);

    // Keep reset countdowns and faded state up to date while this tab is visible.
    useEffect(() => {
        if (!active || !planned) return undefined;
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), TICK);
        return () => clearInterval(timer);
    }, [active, planned]);

    // If this tab is on a different agent or account than the background sweep
    // just checked, read it once when it comes into view and is stale.
    useEffect(() => {
        if (!active || !account || !provider) return;
        const at = entry?.checkedAt || 0;
        const after = entry?.error ? RETRY_AFTER : STALE_AFTER;
        if (Date.now() - at > after && !checking.has(accountKey)) {
            check(provider, account.id);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, provider, account?.id, entry?.checkedAt, check]);

    const target = useMemo(() => ({ provider, model }), [provider, model]);
    const windows = useMemo(() => modelBarWindows(entry?.windows, target), [entry?.windows, target]);
    const allWindows = useMemo(() => selectModelWindows(entry?.windows, target), [entry?.windows, target]);

    if (!account) return null;

    const pending = windows.length === 0 && !entry?.error && (!entry || busy);
    if (windows.length === 0 && !pending) return null;

    const readAt = lastRead(entry);
    const faded = !pending && readAt > 0 && now - readAt > FADED_AFTER;
    const multipleWeekly = windows.filter(window => windowShort(window) === '7d').length > 1;
    const name = accountName(account, entry, t);
    const heading = name.short
        ? `${PROVIDER_NAMES[provider] || provider} · ${name.short}`
        : (PROVIDER_NAMES[provider] || provider);

    const tooltip = (
        <span className="flex flex-col gap-0.5 min-w-[14rem]">
            <span className="font-medium pb-0.5">{heading}</span>
            {allWindows.map((window) => {
                const used = `${Math.round(window.used ?? 0)}%`;
                const future = window.resetsAt && window.resetsAt > now;
                const reset = future
                    ? t('statusBar.resetsShort', { span: span(window.resetsAt - now) })
                    : window.lapsed ? t('settings.accounts.reset') : '';
                return (
                    <TooltipRow
                        key={window.id}
                        name={windowLabel(window, t)}
                        value={reset ? `${used} · ${reset}` : used}
                    />
                );
            })}
            <span className="mt-1 max-w-[16rem] opacity-70">
                {busy
                    ? t('settings.accounts.checking')
                    : readAt > 0
                        ? `${t('statusBar.checked', { span: span(now - readAt) })} · ${t('assistant.stats.usageHint')}`
                        : t('assistant.stats.usageHint')}
            </span>
        </span>
    );

    return (
        <Tooltip label={tooltip} placement="top">
            <button
                type="button"
                aria-label={t('statusBar.usageLabel')}
                disabled={busy}
                onClick={() => check(provider, account.id)}
                className={`h-5 px-1.5 flex items-center gap-2 shrink-0 rounded-full text-[11px] leading-none
                    font-medium tabular-nums select-none transition-[background-color,opacity] outline-none
                    hover:bg-black/[0.04] dark:hover:bg-white/[0.06]
                    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                    ${faded ? 'opacity-50' : ''}`}
            >
                {pending && <PendingMeter />}
                {!pending && windows.map(window => (
                    <Meter key={window.id} window={window} label={shortName(window, multipleWeekly)} />
                ))}
                {busy && !pending && (
                    <Loading03Icon size={10} className="shrink-0 animate-spin text-gray-400 dark:text-neutral-500" />
                )}
            </button>
        </Tooltip>
    );
}

export default memo(ModelUsage);
