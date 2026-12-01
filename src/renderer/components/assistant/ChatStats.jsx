import { memo, useMemo } from 'react';
import { DashboardSpeed01Icon, Database01Icon } from 'hugeicons-react';
import Tooltip from '../ui/Tooltip';
import { cacheHitRate } from './ContextRing';
import { localeTag, useT } from '../../i18n';

/**
 * The chat's stats, on the right of the composer's top bar opposite the mode
 * badge: how fast the latest reply was written and how much of the latest
 * request the cache served. One per chat rather than a number under every
 * turn; it moves as each turn finishes (the rate) and each model call reports
 * (the cache). How full the context is lives beside the model chip, as the
 * ring (ContextRing).
 *
 * The rate is the one turn-rate.js stamps on the result: output tokens
 * over generation time, with tool runs, approvals and the wait for first
 * tokens left out. The hover says what went into it.
 */

/** Whole numbers past twenty, one decimal below, so a slow turn still says something. */
function formatRate(tps) {
    if (!(tps > 0)) return '';
    return String(tps >= 20 ? Math.round(tps) : Math.round(tps * 10) / 10);
}

/** The newest turn's rate: they are keyed by the turn's first message time. */
function latestRate(turnRates) {
    let latest = null;
    let latestKey = -Infinity;
    for (const [key, rate] of Object.entries(turnRates || {})) {
        const at = Number(key);
        if (rate && at > latestKey) {
            latestKey = at;
            latest = rate;
        }
    }
    return latest;
}

function Row({ name, value }) {
    return (
        <span className="flex items-center justify-between gap-4 tabular-nums">
            <span className="opacity-70">{name}</span>
            <span>{value}</span>
        </span>
    );
}

const ITEM = 'h-5 px-1 flex items-center gap-1 text-[11px] font-medium tabular-nums select-none '
    + 'text-gray-500 dark:text-gray-400';

function ChatStats({ turnRates, context, provider }) {
    const t = useT();
    const number = new Intl.NumberFormat(localeTag());
    const rate = useMemo(() => latestRate(turnRates), [turnRates]);
    const speed = rate ? formatRate(rate.tps) : '';

    // A reading from another runtime than the one now answering describes a
    // model no longer in the conversation; the ring hides it, and so does this.
    const foreign = Boolean(context?.provider && provider && context.provider !== provider);
    const hitRate = foreign ? null : cacheHitRate(context);

    const speedLabel = rate && (
        <span className="flex flex-col gap-0.5 min-w-[13rem]">
            <Row name={t('assistant.stats.outputTokens')} value={number.format(rate.tokens)} />
            <Row name={t('assistant.stats.generating')} value={`${rate.seconds}s`} />
            {rate.firstToken > 0 && <Row name={t('assistant.stats.firstToken')} value={`${rate.firstToken}s`} />}
            {rate.wall > rate.seconds && <Row name={t('assistant.stats.turnTotal')} value={`${rate.wall}s`} />}
            <span className="mt-1 max-w-[16rem] opacity-70">{t('assistant.stats.speedHint')}</span>
        </span>
    );

    const cacheLabel = hitRate !== null && (
        <span className="flex flex-col gap-0.5 min-w-[13rem]">
            <Row name={t('assistant.context.cached')} value={number.format(Number(context.cached))} />
            <Row
                name={t('assistant.stats.input')}
                value={number.format(Number(context.prompt) || Number(context.used))}
            />
            <span className="mt-1 max-w-[16rem] opacity-70">{t('assistant.stats.cacheHint')}</span>
        </span>
    );

    // Nothing to say yet (no reply timed, no cache read): no empty line.
    if (!speed && hitRate === null) return null;

    return (
        <div className="ml-auto flex items-center gap-2 min-w-0">
            {speed && (
                <Tooltip label={speedLabel} placement="top">
                    <span className={ITEM}>
                        <DashboardSpeed01Icon size={12} strokeWidth={1.75} className="shrink-0" />
                        {t('assistant.stats.speed', { rate: speed })}
                    </span>
                </Tooltip>
            )}
            {hitRate !== null && (
                <Tooltip label={cacheLabel} placement="top">
                    <span className={ITEM}>
                        <Database01Icon size={12} strokeWidth={1.75} className="shrink-0" />
                        {t('assistant.stats.cacheHit', { rate: hitRate })}
                    </span>
                </Tooltip>
            )}
        </div>
    );
}

export default memo(ChatStats);
