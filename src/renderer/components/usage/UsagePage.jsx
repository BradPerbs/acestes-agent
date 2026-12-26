import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown01Icon, CloudIcon, LinkSquare02Icon, Loading03Icon, Refresh01Icon, Settings02Icon } from 'hugeicons-react';
import PanelMenu from '../assistant/PanelMenu';
import Tooltip from '../ui/Tooltip';
import ProviderMark from '../../lib/provider-marks';
import { PROVIDER_NAMES, PROVIDER_ORDER } from '../../lib/ai-catalog';
import { PLAN_RUNTIMES, keyOf, lastRead, span } from '../../lib/usage-limits';
import {
    RANGES, aggregate, formatShare, formatTokens, formatUsd, metricOf, monotonePath, niceTicks, processed, sourcesOf,
} from '../../lib/usage-history';
import useUsageLimits, { useAgentSettings, useUsageRows } from '../../hooks/useUsageLimits';
import useCloud from '../../hooks/useCloud';
import { LimitsSections } from './UsagePanel';
import { localeTag, useT } from '../../i18n';

/**
 * The Usage page: what this computer sent through each runtime, over a
 * chosen period, and the plan limits of every account. It takes the whole of
 * the main area rather than floating over it; the sidebar's footer turns into
 * the way back while it is up.
 *
 * Cost and Tokens are one layout over two measures: the headline and each
 * runtime's share on the left, the chart on the right, then the totals, the
 * split by token type and a table by model or by day. Limits is the
 * popover's table with the room of a page.
 */

const VIEW_KEY = 'usage.view';
const RANGE_KEY = 'usage.range';

/** A colour per runtime, close to its own brand where it has one. */
const COLORS = {
    'acestes-cloud': '#8B5CF6',
    'claude-code': '#D97757',
    'claude-desktop': '#E9A07A',
    codex: '#6E9CF7',
    cursor: '#9CA3AF',
    antigravity: '#8F7CF0',
    muse: '#E879A9',
    opencode: '#F2B33D',
    grok: '#56C2DB',
    kimi: '#4FB286',
    qwen: '#7C6CF2',
    vibe: '#F97316',
    pi: '#A3E635',
    local: '#94A3B8',
    openai: '#10A37F',
};
const colorOf = (provider) => COLORS[provider] || '#9CA3AF';

const MUTED = 'text-gray-500 dark:text-neutral-400';
const FAINT = 'text-gray-400 dark:text-neutral-500';
const STRONG = 'text-gray-900 dark:text-white';
const RULE = 'border-gray-200/80 dark:border-white/[0.07]';
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25';

const stored = (key, allowed, fallback) => {
    try {
        const value = window.localStorage.getItem(key);
        return allowed.includes(value) ? value : fallback;
    } catch {
        return fallback;
    }
};

const keep = (key, value) => {
    try { window.localStorage.setItem(key, value); } catch { /* no storage */ }
};

/** A row of choices in one pill, the one in force raised: T3's range and view pickers. */
function Segmented({ options, value, onChange, label }) {
    return (
        <div role="radiogroup" aria-label={label} className="flex items-center p-[3px] rounded-full bg-black/[0.055] dark:bg-surface-control/85">
            {options.map(option => {
                const on = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => onChange(option.value)}
                        className={`h-7 px-3 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors ${FOCUS} ${on
                            ? 'bg-white dark:bg-surface-hover shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none text-gray-900 dark:text-white'
                            : 'text-gray-500 dark:text-neutral-400 hover:text-gray-900 dark:hover:text-white'}`}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

/** One crumb of the title that is also a menu: `All providers ⌄`. */
function Crumb({ sections, children }) {
    return (
        <PanelMenu
            portal
            menuClassName="w-60"
            sections={sections}
            trigger={({ open, toggle }) => (
                <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onClick={toggle}
                    className={`flex items-center gap-1 h-8 px-1.5 -mx-1.5 rounded-lg text-[15px] font-semibold ${STRONG}
                        transition-colors hover:bg-gray-900/[0.05] dark:hover:bg-white/[0.06] ${FOCUS}`}
                >
                    {children}
                    <ArrowDown01Icon size={14} strokeWidth={2} className={FAINT} />
                </button>
            )}
        />
    );
}

function useWidth(ref) {
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        setWidth(node.clientWidth);
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => setWidth(node.clientWidth));
        observer.observe(node);
        return () => observer.disconnect();
    }, [ref]);
    return width;
}

const PLOT_HEIGHT = 300;
const PAD = { top: 10, right: 6, bottom: 26, left: 62 };

/** A slot's label under the chart and in its tip: `NOV 18`, or `14:00` within a day. */
function slotLabel(slot, hourly, upper = true) {
    if (hourly) return `${slot.hour}:00`;
    try {
        const text = new Date(slot.at).toLocaleDateString(localeTag(), { month: 'short', day: 'numeric' });
        return upper ? text.toUpperCase() : text;
    } catch {
        return slot.day;
    }
}

/**
 * Smooth areas, one per runtime, over a shared value axis. The biggest is
 * drawn first so a small one is never buried under it, and a hover shows
 * every runtime's figure for that column.
 */
function AreaChart({ data, metric, format }) {
    const boxRef = useRef(null);
    const width = useWidth(boxRef);
    const [hover, setHover] = useState(null);
    const { slots, hourly } = data;

    const series = useMemo(() => data.providers
        .map(row => ({ provider: row.provider, values: row.columns.map(column => metricOf(column, metric)) }))
        .sort((a, b) => b.values.reduce((s, v) => s + v, 0) - a.values.reduce((s, v) => s + v, 0)), [data, metric]);

    const top = Math.max(0, ...series.flatMap(entry => entry.values));
    const ticks = niceTicks(top);
    const ceiling = ticks[ticks.length - 1] || 1;
    const innerW = Math.max(0, width - PAD.left - PAD.right);
    const innerH = PLOT_HEIGHT - PAD.top - PAD.bottom;
    const x = (index) => PAD.left + (slots.length <= 1 ? innerW / 2 : (index / (slots.length - 1)) * innerW);
    const y = (value) => PAD.top + innerH - (value / ceiling) * innerH;
    const floor = y(0);

    const labelAt = [0, Math.floor((slots.length - 1) / 2), slots.length - 1];

    const onMove = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const px = event.clientX - rect.left;
        if (innerW <= 0 || slots.length === 0) return;
        const index = Math.round(((px - PAD.left) / innerW) * (slots.length - 1));
        setHover(Math.max(0, Math.min(slots.length - 1, index)));
    };

    return (
        <div ref={boxRef} className="relative w-full" style={{ height: PLOT_HEIGHT }}>
            {width > 0 && (
                <svg
                    width={width}
                    height={PLOT_HEIGHT}
                    className="block overflow-visible"
                    onMouseMove={onMove}
                    onMouseLeave={() => setHover(null)}
                    role="img"
                >
                    {ticks.map(tick => (
                        <g key={tick}>
                            <line
                                x1={PAD.left}
                                x2={PAD.left + innerW}
                                y1={y(tick)}
                                y2={y(tick)}
                                className="stroke-gray-200 dark:stroke-white/[0.07]"
                                strokeWidth={1}
                            />
                            <text
                                x={PAD.left - 12}
                                y={y(tick)}
                                dy="0.32em"
                                textAnchor="end"
                                className="fill-gray-500 dark:fill-neutral-400 text-[11px] tabular-nums"
                            >
                                {format(tick, true)}
                            </text>
                        </g>
                    ))}

                    {series.map(entry => {
                        const points = entry.values.map((value, index) => [x(index), y(value)]);
                        const line = monotonePath(points);
                        const area = points.length
                            ? `${line}L${points[points.length - 1][0]},${floor}L${points[0][0]},${floor}Z`
                            : '';
                        const color = colorOf(entry.provider);
                        return (
                            <g key={entry.provider}>
                                <path d={area} fill={color} fillOpacity={0.09} />
                                <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
                            </g>
                        );
                    })}

                    {labelAt.filter((index, at) => labelAt.indexOf(index) === at && slots[index]).map((index, at) => (
                        <text
                            key={index}
                            x={x(index)}
                            y={PLOT_HEIGHT - 6}
                            textAnchor={at === 0 ? 'start' : at === labelAt.length - 1 ? 'end' : 'middle'}
                            className="fill-gray-500 dark:fill-neutral-400 text-[11px] tracking-wide"
                        >
                            {slotLabel(slots[index], hourly)}
                        </text>
                    ))}

                    {hover !== null && (
                        <g pointerEvents="none">
                            <line
                                x1={x(hover)}
                                x2={x(hover)}
                                y1={PAD.top}
                                y2={floor}
                                className="stroke-gray-400/60 dark:stroke-white/20"
                                strokeDasharray="3 3"
                            />
                            {series.map(entry => (
                                <circle
                                    key={entry.provider}
                                    cx={x(hover)}
                                    cy={y(entry.values[hover])}
                                    r={3.5}
                                    fill={colorOf(entry.provider)}
                                    className="stroke-white dark:stroke-neutral-900"
                                    strokeWidth={1.5}
                                />
                            ))}
                        </g>
                    )}
                </svg>
            )}

            {hover !== null && slots[hover] && (
                <div
                    className="absolute z-10 pointer-events-none min-w-[10rem] px-3 py-2 rounded-lg text-xs
                        bg-white dark:bg-neutral-900 border border-gray-200 dark:border-white/[0.1] shadow-lg"
                    style={{
                        top: PAD.top,
                        left: x(hover) > width * 0.6 ? undefined : x(hover) + 12,
                        right: x(hover) > width * 0.6 ? width - x(hover) + 12 : undefined,
                    }}
                >
                    <div className={`mb-1 font-medium ${MUTED}`}>{slotLabel(slots[hover], hourly, false)}</div>
                    {series.map(entry => (
                        <div key={entry.provider} className="flex items-center gap-2 py-0.5">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(entry.provider) }} />
                            <span className={`flex-1 truncate ${MUTED}`}>{PROVIDER_NAMES[entry.provider] || entry.provider}</span>
                            <span className={`font-semibold tabular-nums ${STRONG}`}>{format(entry.values[hover])}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/** The four kinds of token as one bar, darkest for the bulk that is cache reads. */
const TYPES = [
    { id: 'input', labelKey: 'usage.type.input', swatch: 'bg-gray-400 dark:bg-neutral-500' },
    { id: 'cached', labelKey: 'usage.type.cacheRead', swatch: 'bg-gray-700 dark:bg-neutral-700' },
    { id: 'cacheWrite', labelKey: 'usage.type.cacheWrite', swatch: 'bg-gray-300 dark:bg-neutral-400' },
    { id: 'output', labelKey: 'usage.type.output', swatch: 'bg-gray-900 dark:bg-white' },
];

function TypeBar({ totals }) {
    const t = useT();
    const whole = processed(totals);
    return (
        <section>
            <h3 className={`text-[15px] font-semibold ${STRONG}`}>{t('usage.tokensByType')}</h3>
            <div className="mt-3 flex gap-[3px] h-2.5 max-w-3xl rounded-full overflow-hidden bg-gray-900/[0.05] dark:bg-white/[0.05]">
                {whole > 0 && TYPES.map(type => {
                    const value = totals[type.id] || 0;
                    if (value <= 0) return null;
                    return (
                        <div
                            key={type.id}
                            className={`h-full rounded-full ${type.swatch}`}
                            style={{ width: `${(value / whole) * 100}%`, minWidth: 6 }}
                        />
                    );
                })}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 max-w-3xl">
                {TYPES.map(type => (
                    <span key={type.id} className="flex items-center gap-1.5 text-[13px]">
                        <span className={`w-2.5 h-2.5 rounded-[3px] ${type.swatch}`} />
                        <span className={MUTED}>{t(type.labelKey)}</span>
                        <span className={`font-semibold tabular-nums ${STRONG}`}>{formatTokens(totals[type.id] || 0)}</span>
                    </span>
                ))}
            </div>
        </section>
    );
}

function Breakdown({ data, metric }) {
    const t = useT();
    const [by, setBy] = useState('model');
    const whole = metricOf(data.totals, metric);
    const byWhat = data.hourly ? t('usage.byHour') : t('usage.byDay');

    const rows = by === 'model'
        ? data.models
            .map(entry => ({
                key: `${entry.provider}|${entry.model}`,
                provider: entry.provider,
                label: entry.model || t('usage.modelUnknown'),
                unknown: !entry.model,
                totals: entry.totals,
            }))
            .sort((a, b) => metricOf(b.totals, metric) - metricOf(a.totals, metric) || processed(b.totals) - processed(a.totals))
        : data.columns.map(column => ({
            key: column.slot.id,
            label: data.hourly ? `${slotLabel(column.slot, false, false)}, ${column.slot.hour}:00` : slotLabel(column.slot, false, false),
            totals: column.totals,
        }));

    return (
        <section>
            <div className="flex items-center justify-between gap-4">
                <h3 className={`text-[15px] font-semibold ${STRONG}`}>{t('usage.breakdown')}</h3>
                <Segmented
                    label={t('usage.breakdown')}
                    value={by}
                    onChange={setBy}
                    options={[{ value: 'model', label: t('usage.byModel') }, { value: 'day', label: byWhat }]}
                />
            </div>

            <table className="mt-3 w-full text-[13px] tabular-nums">
                <thead>
                    <tr className={`border-b ${RULE} ${MUTED}`}>
                        <th className="w-8 py-2 text-left font-normal">#</th>
                        <th className="py-2 text-left font-normal">{by === 'model' ? t('usage.col.model') : byWhat}</th>
                        <th className="w-24 py-2 text-right font-normal">{t('usage.col.turns')}</th>
                        <th className="w-28 py-2 text-right font-normal">{t('usage.col.cost')}</th>
                        <th className="w-20 py-2 text-right font-normal">{t('usage.col.share')}</th>
                        <th className="w-24 py-2 pr-1 text-right font-normal">{t('usage.col.tokens')}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => {
                        const share = whole > 0 ? metricOf(row.totals, metric) / whole : 0;
                        return (
                            <tr key={row.key} className={`border-b last:border-b-0 ${RULE}`}>
                                <td className={`py-2.5 align-top ${MUTED}`}>{index + 1}</td>
                                <td className="py-2.5 pr-4">
                                    <div className="inline-flex flex-col max-w-full">
                                        <span className="flex items-center gap-2 min-w-0">
                                            {row.provider && (
                                                <span className="shrink-0 text-gray-700 dark:text-gray-200 leading-none" title={PROVIDER_NAMES[row.provider]}>
                                                    <ProviderMark provider={row.provider} size={14} />
                                                </span>
                                            )}
                                            <span className={`truncate ${row.unknown ? MUTED : `font-jetbrains ${STRONG}`}`}>{row.label}</span>
                                        </span>
                                        {/* The row's share as a hairline under its name, in its runtime's colour. */}
                                        <span className="mt-1.5 h-[2px] rounded-full bg-gray-900/[0.06] dark:bg-white/[0.06] w-64 max-w-full overflow-hidden">
                                            <span
                                                className="block h-full rounded-full"
                                                style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%`, background: row.provider ? colorOf(row.provider) : 'currentColor' }}
                                            />
                                        </span>
                                    </div>
                                </td>
                                <td className={`py-2.5 text-right align-top ${MUTED}`}>{Math.round(row.totals.turns)}</td>
                                <td className={`py-2.5 text-right align-top font-semibold ${STRONG}`}>{formatUsd(row.totals.costUsd)}</td>
                                <td className={`py-2.5 text-right align-top ${MUTED}`}>{formatShare(metricOf(row.totals, metric), whole)}</td>
                                <td className={`py-2.5 pr-1 text-right align-top ${MUTED}`}>{formatTokens(processed(row.totals))}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </section>
    );
}

/** The Cost and Tokens views: headline, runtimes, chart, totals, types, table. */
function Spend({ data, metric }) {
    const t = useT();
    const format = metric === 'cost'
        ? (value, axis) => (axis ? formatUsd(value, { short: true }) : formatUsd(value))
        : (value) => formatTokens(value);
    const whole = metricOf(data.totals, metric);
    const rows = [...data.providers].sort((a, b) => metricOf(b.totals, metric) - metricOf(a.totals, metric) || processed(b.totals) - processed(a.totals));
    const count = (row) => (row.sessions > 0
        ? t('usage.sessions', { count: row.sessions })
        : t('usage.turns', { count: row.totals.turns }));

    const chartTitle = metric === 'cost'
        ? (data.hourly ? t('usage.hourlyCost') : t('usage.dailyCost'))
        : (data.hourly ? t('usage.hourlyTokens') : t('usage.dailyTokens'));

    if (data.totals.turns === 0) {
        return (
            <div className="flex-1 flex items-center justify-center py-24">
                <p className={`text-sm ${MUTED}`}>{t('usage.empty')}</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-10">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(15rem,22rem)_minmax(0,1fr)] gap-x-12 gap-y-8">
                <div className="min-w-0">
                    <div className={`text-[44px] leading-none font-bold tracking-tight tabular-nums ${STRONG}`}>{format(whole)}</div>
                    <div className={`mt-2 text-[13px] ${MUTED}`}>
                        {data.sessions > 0 ? t('usage.sessions', { count: data.sessions }) : t('usage.turns', { count: data.totals.turns })}
                        {metric === 'cost' && <span> · {t('usage.apiEstimate')}</span>}
                    </div>

                    <ul className="mt-7 flex flex-col gap-5">
                        {rows.map(row => (
                            <li key={row.provider} className="min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(row.provider) }} />
                                    <span className="shrink-0 text-gray-800 dark:text-gray-100 leading-none"><ProviderMark provider={row.provider} size={16} /></span>
                                    <span className={`truncate text-[15px] font-medium ${STRONG}`}>{PROVIDER_NAMES[row.provider] || row.provider}</span>
                                    <span className={`shrink-0 text-xs ${FAINT}`}>{count(row)}</span>
                                    <span className={`ml-auto pl-3 shrink-0 text-[15px] font-semibold tabular-nums ${STRONG}`}>{format(metricOf(row.totals, metric))}</span>
                                </div>
                                <div className={`mt-1 pl-4 text-[13px] ${MUTED}`}>
                                    {metric === 'cost'
                                        ? t('usage.shareOfCost', { share: formatShare(row.totals.costUsd, whole) })
                                        : t('usage.shareOfTokens', { share: formatShare(processed(row.totals), whole) })}
                                    <span> · </span>
                                    {metric === 'cost'
                                        ? t('usage.tokensCount', { tokens: formatTokens(processed(row.totals)) })
                                        : formatUsd(row.totals.costUsd)}
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="min-w-0">
                    <h3 className={`text-[15px] font-semibold ${STRONG}`}>{chartTitle}</h3>
                    <div className="mt-4">
                        <AreaChart data={data} metric={metric} format={format} />
                    </div>
                </div>
            </div>

            <section>
                <h3 className={`text-[15px] font-semibold ${STRONG}`}>{t('usage.totals')}</h3>
                <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-y-4 gap-x-6">
                    {[
                        [t('usage.processed'), formatTokens(processed(data.totals))],
                        [t('usage.cachedInput'), formatTokens(data.totals.cached)],
                        [t('usage.uncachedInput'), formatTokens(data.totals.input)],
                        [t('usage.output'), formatTokens(data.totals.output)],
                        [t('usage.cost'), formatUsd(data.totals.costUsd)],
                    ].map(([label, value]) => (
                        <div key={label}>
                            <dt className={`text-[13px] ${MUTED}`}>{label}</dt>
                            <dd className={`mt-1 text-xl font-semibold tabular-nums ${STRONG}`}>{value}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <TypeBar totals={data.totals} />

            <Breakdown data={data} metric={metric} />

            <p className={`text-xs ${FAINT}`}>{t('usage.note')}</p>
        </div>
    );
}

function UsagePage({ agentId, agentName, onOpenSettings }) {
    const t = useT();
    const [view, setView] = useState(() => stored(VIEW_KEY, ['cost', 'tokens', 'limits'], 'tokens'));
    const [range, setRange] = useState(() => stored(RANGE_KEY, RANGES, '30d'));
    const [provider, setProvider] = useState('all');
    const [account, setAccount] = useState('all');
    const [history, setHistory] = useState(null);
    const [loading, setLoading] = useState(false);
    const [now, setNow] = useState(() => Date.now());

    const settings = useAgentSettings(agentId);
    const { overview, checking, check } = useUsageLimits();
    const { cloud, sync: syncCloud, open: openCloud } = useCloud();
    const rows = useUsageRows(overview, settings);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const next = await window.api.ai.accounts.history?.();
            setHistory(next || {});
        } catch {
            setHistory(current => current || {});
        } finally {
            setLoading(false);
            setNow(Date.now());
        }
    }, []);

    // Read on arrival, and again whenever a turn moves the figures: the main
    // process pushes the limits after every recorded turn.
    useEffect(() => {
        load();
        let timer = null;
        const off = window.api.ai.accounts.onLimits?.(() => {
            clearTimeout(timer);
            timer = setTimeout(load, 400);
        });
        return () => {
            clearTimeout(timer);
            off?.();
        };
    }, [load]);

    // Reset countdowns and the hourly view keep up with the clock.
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 60 * 1000);
        return () => clearInterval(timer);
    }, []);

    const sources = useMemo(() => sourcesOf(history), [history]);
    const providerList = useMemo(
        () => PROVIDER_ORDER.filter(id => sources.has(id)).concat([...sources.keys()].filter(id => !PROVIDER_ORDER.includes(id))),
        [sources],
    );
    const accountList = provider === 'all' ? [] : [...(sources.get(provider) || [])];

    const accountName = (id) => {
        const known = (overview.accounts?.[provider] || []).find(entry => entry.id === id);
        const email = overview.limits?.[keyOf(provider, id)]?.identity?.email;
        if (email) return email;
        if (known?.builtIn || id === 'default') return t('settings.accounts.machineLogin');
        return known?.label || id;
    };

    const data = useMemo(
        () => aggregate(history || {}, { range, provider, account, now }),
        [history, range, provider, account, now],
    );

    const planned = rows.filter(row => row.multi && PLAN_RUNTIMES.has(row.provider));
    const every = planned.flatMap(row => (overview.accounts?.[row.provider] || []).map(entry => ({ provider: row.provider, account: entry })));
    const busyLimits = every.some(({ provider: p, account: a }) => checking.has(keyOf(p, a.id)));
    const newest = Math.max(0, ...every.map(({ provider: p, account: a }) => lastRead(overview.limits?.[keyOf(p, a.id)])));

    const refresh = () => {
        if (view === 'limits') {
            for (const { provider: p, account: a } of every) check(p, a.id);
            if (cloud.signedIn) syncCloud({ importAgents: false });
        } else {
            load();
        }
    };
    const busy = view === 'limits' ? busyLimits : loading;

    const providerSections = [{
        value: provider,
        onChange: (value) => { setProvider(value); setAccount('all'); },
        options: [
            { value: 'all', label: t('usage.allProviders') },
            ...providerList.map(id => ({
                value: id,
                label: PROVIDER_NAMES[id] || id,
                icon: <ProviderMark provider={id} size={14} />,
            })),
        ],
    }];

    const accountSections = [{
        value: account,
        onChange: setAccount,
        options: [
            { value: 'all', label: t('usage.allAccounts') },
            ...accountList.map(id => ({ value: id, label: accountName(id) })),
        ],
    }];

    return (
        <div className="absolute inset-0 flex flex-col" id="usage-page">
            <header className={`shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3 border-b ${RULE}`}>
                <nav aria-label={t('usage.title')} className="flex items-center gap-3 min-w-0 mr-auto">
                    <h2 className={`text-[15px] font-medium ${MUTED}`}>{t('usage.title')}</h2>
                    {view !== 'limits' && (
                        <>
                            <span className={FAINT}>/</span>
                            <Crumb sections={providerSections}>
                                {provider === 'all' ? t('usage.allProviders') : (PROVIDER_NAMES[provider] || provider)}
                            </Crumb>
                            {provider !== 'all' && accountList.length > 1 && (
                                <>
                                    <span className={FAINT}>/</span>
                                    <Crumb sections={accountSections}>
                                        <span className="truncate max-w-[14rem]">{account === 'all' ? t('usage.allAccounts') : accountName(account)}</span>
                                    </Crumb>
                                </>
                            )}
                        </>
                    )}
                </nav>

                <div className="flex items-center gap-2">
                    {view !== 'limits' && (
                        <Segmented
                            label={t('usage.period')}
                            value={range}
                            onChange={(value) => { setRange(value); keep(RANGE_KEY, value); }}
                            options={RANGES.map(id => ({ value: id, label: t(`usage.range.${id}`) }))}
                        />
                    )}
                    <Segmented
                        label={t('usage.view')}
                        value={view}
                        onChange={(value) => { setView(value); keep(VIEW_KEY, value); }}
                        options={[
                            { value: 'cost', label: t('usage.view.cost') },
                            { value: 'tokens', label: t('usage.view.tokens') },
                            { value: 'limits', label: t('usage.view.limits') },
                        ]}
                    />
                    <Tooltip label={view === 'limits' ? t('settings.accounts.checkAll') : t('usage.refresh')} placement="bottom">
                        <button
                            type="button"
                            onClick={refresh}
                            disabled={busy}
                            aria-label={view === 'limits' ? t('settings.accounts.checkAll') : t('usage.refresh')}
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${FOCUS} ${MUTED}
                                hover:bg-black/[0.05] hover:text-gray-900 dark:hover:bg-surface-control dark:hover:text-white disabled:opacity-60`}
                        >
                            {busy
                                ? <Loading03Icon size={15} className="animate-spin" />
                                : <Refresh01Icon size={15} strokeWidth={2} />}
                        </button>
                    </Tooltip>
                </div>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-6 sm:px-10 py-8 max-w-[1400px]">
                    {view === 'limits' ? (
                        <div className="flex flex-col">
                            <div className="flex items-baseline justify-between gap-4">
                                <p className={`text-[13px] ${MUTED}`}>
                                    {busyLimits
                                        ? t('settings.accounts.checking')
                                        : newest > 0 ? t('statusBar.checked', { span: span(now - newest) }) : t('statusBar.desc')}
                                    <span> · {t('statusBar.subtitle')}</span>
                                </p>
                                <button
                                    type="button"
                                    onClick={() => onOpenSettings?.('accounts')}
                                    className={`flex items-center gap-1.5 shrink-0 text-[13px] font-medium ${MUTED} hover:text-gray-900 dark:hover:text-white transition-colors`}
                                >
                                    <Settings02Icon size={13} strokeWidth={2} />
                                    {t('statusBar.manage')}
                                </button>
                            </div>
                            <div className="mt-2">
                                {cloud.signedIn && cloud.user && (
                                    <div className="mb-5 p-5 rounded-[22px] bg-[#f4f5f7] dark:bg-surface-control/75 space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                                                    <CloudIcon size={15} strokeWidth={1.8} />
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-[13px] font-semibold ${STRONG} truncate`}>
                                                            Acestes Cloud · {cloud.user.planName || cloud.user.plan}
                                                        </span>
                                                        {cloud.user.extraUsagePct > 0 && (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-violet-500/15 text-violet-700 dark:text-violet-300 tabular-nums">
                                                                +{cloud.user.extraUsagePct}% {t('settings.cloud.boost')}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className={`text-[11px] ${MUTED} truncate`}>
                                                        {cloud.user.email || cloud.user.username}
                                                        {cloud.user.currentPeriodEnd
                                                            ? ` · ${t('settings.cloud.resetsOn', { date: new Date(cloud.user.currentPeriodEnd).toLocaleDateString() })}`
                                                            : ''}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                <span className={`text-sm font-semibold tabular-nums ${STRONG}`}>
                                                    {cloud.user.usageRemainingPct ?? 100}% {t('settings.cloud.left')}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => openCloud('')}
                                                    className={`inline-flex items-center gap-1 text-xs font-medium ${MUTED} hover:text-gray-900 dark:hover:text-white transition-colors`}
                                                >
                                                    <span>{cloud.user.isFreePlan ? t('settings.cloud.upgradePlan') : t('settings.cloud.managePlan')}</span>
                                                    <LinkSquare02Icon size={12} strokeWidth={1.8} />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="h-1.5 w-full rounded-full bg-gray-200/80 dark:bg-white/[0.08] overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-[width] duration-500 ${
                                                    cloud.user.isExhausted
                                                        ? 'bg-red-500'
                                                        : cloud.user.isLowUsage
                                                            ? 'bg-amber-500'
                                                            : 'bg-violet-500'
                                                }`}
                                                style={{ width: `${Math.max((cloud.user.usageRemainingPct ?? 100) > 0 ? 4 : 0, cloud.user.usageRemainingPct ?? 100)}%` }}
                                            />
                                        </div>
                                    </div>
                                )}
                                <LimitsSections rows={rows} overview={overview} settings={settings} now={now} wide />
                            </div>
                            {agentName && <p className={`mt-4 text-xs ${FAINT}`}>{t('statusBar.forAgent', { name: agentName })}</p>}
                        </div>
                    ) : history === null ? (
                        <div className="flex items-center justify-center py-24">
                            <Loading03Icon size={18} className={`animate-spin ${FAINT}`} />
                        </div>
                    ) : (
                        <Spend data={data} metric={view} />
                    )}
                </div>
            </div>
        </div>
    );
}

export default memo(UsagePage);
