import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowDown01Icon, Calendar03Icon, Copy01Icon, Delete02Icon, LibraryIcon, MoreVerticalIcon, PencilEdit02Icon, PlayIcon, PlusSignIcon,
} from 'hugeicons-react';
import Button, { IconButton } from './ui/Button';
import ConfirmDialog from './ui/ConfirmDialog';
import MenuButton from './ui/MenuButton';
import SearchField from './ui/SearchField';
import Select from './ui/Select';
import { FIELD_CLASS } from './ui/Field';
import IconTile from './hosts/IconTile';
import Toggle from './settings/ui/Toggle';
import AgentMark from './assistant/AgentMark';
import JobDialog from './jobs/JobDialog';
import JobLibrary, { TemplateCard } from './jobs/JobLibrary';
import { ModelBadge, PermissionBadge } from './jobs/RunnerControls';
import { CARD_GRID } from '../lib/layout';
import { HEADING } from '../lib/text-styles';
import { CHIP, CHIP_OFF, CHIP_ON, KIND_ICON, LIVE_STATUSES, STATUS_DOT, duration, moment, when } from './jobs/schedule';
import { useT } from '../i18n';

/**
 * Schedules: automated tasks your agents run on a schedule.
 *
 * Each card surfaces what matters at a glance: schedule timing, which agent runs it,
 * which model & effort it uses, and its permissions level, with one-click toggle, run,
 * and edit controls.
 */

const SORTS = ['next', 'name', 'last', 'updated'];
const HISTORY_DOTS = 5;

/** A schedule needs a look when it keeps failing, or its last run failed. */
const needsAttention = (job) => job.failures > 0 || job.lastStatus === 'failed' || (!job.enabled && job.failures >= 10);

function sortSchedules(list, sort) {
    const sorted = [...list];
    switch (sort) {
        case 'name': return sorted.sort((a, b) => a.name.localeCompare(b.name));
        case 'last': return sorted.sort((a, b) => (b.lastRunAt || 0) - (a.lastRunAt || 0));
        case 'updated': return sorted.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        default:
            return sorted.sort((a, b) => {
                const left = a.enabled && a.nextRunAt ? a.nextRunAt : Infinity;
                const right = b.enabled && b.nextRunAt ? b.nextRunAt : Infinity;
                if (left !== right) return left - right;
                if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
                return a.name.localeCompare(b.name);
            });
    }
}

/** Recent runs as subtle compact dots, oldest on the left. */
function HistoryDots({ runs, t }) {
    const recent = runs.slice(0, HISTORY_DOTS).reverse();
    if (recent.length === 0) return null;
    return (
        <span className="hidden md:flex items-center gap-1 shrink-0" aria-label={t('jobs.history', { count: recent.length })}>
            {recent.map(run => (
                <span
                    key={run.id}
                    title={`${t(`runs.status.${run.status}`)} · ${moment(run.startedAt || run.updatedAt)}`}
                    className={`w-2 h-2 rounded-full ${STATUS_DOT[run.status] || STATUS_DOT.done}`}
                />
            ))}
        </span>
    );
}

function MetaChip({ children }) {
    return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium
            bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300">
            {children}
        </span>
    );
}

function RunLine({ run, onOpenConversation, t }) {
    const summary = run.result?.summary || run.result?.reason || run.progress || '';
    return (
        <div className="rounded-lg bg-gray-50 dark:bg-white/[0.035] px-3 py-2">
            <div className="flex items-center gap-2 text-[11px]">
                <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[run.status] || STATUS_DOT.done}`} />
                <span className="font-medium text-gray-700 dark:text-gray-300">{t(`runs.status.${run.status}`)}</span>
                <span className="text-gray-500 tabular-nums">{moment(run.startedAt || run.updatedAt)}</span>
                {run.trigger?.source && run.trigger.source !== 'schedule' && (
                    <span className="text-gray-400">
                        {t(`jobs.trigger.${run.trigger.source.startsWith('event:') ? 'event' : run.trigger.source}`)}
                    </span>
                )}
                <span className="ml-auto flex items-center gap-3 text-gray-500 tabular-nums">
                    {duration(run) && <span>{duration(run)}</span>}
                    {run.conversationId && onOpenConversation && (
                        <button
                            type="button"
                            onClick={() => onOpenConversation(run.conversationId)}
                            className="font-medium text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white underline-offset-2 hover:underline"
                        >
                            {t('jobs.openRun')}
                        </button>
                    )}
                </span>
            </div>
            {summary && (
                <p className="mt-1 text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words line-clamp-3">{summary}</p>
            )}
        </div>
    );
}

function ScheduleRow({ job, owner, showAgent, runs, expanded, onExpand, onEdit, onToggle, onRun, onDuplicate, onRemove, onCopyToken, onOpenConversation, t }) {
    const Icon = KIND_ICON[job.schedule?.kind] || KIND_ICON.every;
    const live = runs.some(run => LIVE_STATUSES.has(run.status));
    const attention = needsAttention(job);

    const budget = job.policy?.budget || {};
    const limits = [
        budget.maxToolCalls && t('jobs.summary.calls', { count: budget.maxToolCalls }),
        budget.maxCostUsd && `$${budget.maxCostUsd}`,
        budget.maxMinutes && t('jobs.summary.minutes', { count: budget.maxMinutes }),
    ].filter(Boolean).join(', ');

    const delivery = [
        job.delivery?.notify !== false && t('jobs.summary.notify'),
        job.delivery?.channel && t('jobs.summary.channels'),
        job.delivery?.webhook && t('jobs.summary.webhook'),
        job.delivery?.file && t('jobs.summary.file'),
    ].filter(Boolean).join(', ');

    const menu = [
        { label: t('jobs.duplicate'), icon: <Copy01Icon size={14} strokeWidth={2} />, onSelect: () => onDuplicate(job) },
        ...(job.webhookUrl ? [{ label: t('jobs.copyCurl'), icon: <Copy01Icon size={14} strokeWidth={2} />, onSelect: () => onCopyToken(job) }] : []),
        { separator: true },
        { label: t('common.delete'), icon: <Delete02Icon size={14} strokeWidth={2} />, danger: true, onSelect: () => onRemove(job) },
    ];

    const statusKey = job.lastStatus ? `jobs.status.${job.lastStatus}` : '';

    return (
        <div
            className={`rounded-2xl border bg-white dark:bg-surface-raised overflow-hidden transition-colors
                ${attention ? 'border-amber-300/80 dark:border-amber-500/35' : 'border-gray-200 dark:border-neutral-800'}`}
        >
            <div className="px-3.5 py-3 flex items-center gap-3">
                <Toggle checked={job.enabled} onChange={value => onToggle(job, value)} ariaLabel={t('jobs.toggle', { name: job.name })} />
                <button
                    type="button"
                    onClick={onExpand}
                    aria-expanded={expanded}
                    className="min-w-0 flex-1 flex items-center gap-3 text-left outline-none rounded-lg
                        focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
                >
                    <IconTile size="sm">
                        <Icon size={16} strokeWidth={1.5} className={job.enabled ? 'text-gray-600 dark:text-gray-300' : 'text-gray-400 dark:text-neutral-600'} />
                        {live && (
                            <span aria-hidden="true" className="absolute -right-0.5 -bottom-0.5 w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse ring-2 ring-white dark:ring-surface-raised" />
                        )}
                    </IconTile>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className={`truncate text-sm font-medium ${job.enabled ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
                                {job.name}
                            </span>
                            {live && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                    {t('jobs.runningNow')}
                                </span>
                            )}
                            {!live && attention && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-400">
                                    {job.failures > 1 ? t('jobs.failures', { count: job.failures }) : t('jobs.filter.attention')}
                                </span>
                            )}
                            {job.createdBy === 'agent' && (
                                <span className="shrink-0 text-[10px] text-gray-400 dark:text-neutral-500">{t('jobs.byAgent')}</span>
                            )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
                            <span className="first-letter:uppercase">{job.scheduleText}</span>
                            {!live && job.enabled && job.nextRunAt && (
                                <>
                                    <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                    <span className="tabular-nums">{t('jobs.next', { when: when(job.nextRunAt) })}</span>
                                </>
                            )}
                            {!job.enabled && (
                                <>
                                    <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                    <span>{t('jobs.paused')}</span>
                                </>
                            )}
                            {job.lastStatus && job.lastRunAt && !live && (
                                <>
                                    <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                    <span className={job.lastStatus === 'failed' ? 'text-red-600 dark:text-red-400' : ''}>
                                        {t('jobs.last', { status: t(statusKey), when: when(job.lastRunAt) })}
                                    </span>
                                </>
                            )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {showAgent && owner && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium
                                    bg-gray-100 dark:bg-white/[0.06] text-gray-700 dark:text-gray-200 max-w-[11rem]">
                                    <AgentMark size={12} look={owner} />
                                    <span className="truncate">{owner.name}</span>
                                </span>
                            )}
                            {(job.model || job.effort) ? (
                                <ModelBadge provider={job.provider} model={job.model} effort={job.effort} t={t} />
                            ) : (
                                <MetaChip>{t('jobs.detail.agentDefault')}</MetaChip>
                            )}
                            <PermissionBadge value={job.policy?.approvals || 'park'} t={t} />
                        </div>
                    </div>
                    <HistoryDots runs={runs} t={t} />
                    <ArrowDown01Icon size={14} strokeWidth={2} className={`shrink-0 text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                    <IconButton title={t('jobs.runNow')} icon={<PlayIcon size={15} strokeWidth={2} />} onClick={() => onRun(job)} disabled={live} />
                    <IconButton title={t('common.edit')} icon={<PencilEdit02Icon size={15} strokeWidth={2} />} onClick={() => onEdit(job)} />
                    <MenuButton icon={<MoreVerticalIcon size={15} strokeWidth={2} />} title={t('jobs.more')} items={menu} />
                </div>
            </div>

            {expanded && (
                <div className="px-4 pb-4 pt-3 border-t border-gray-100 dark:border-neutral-800 flex flex-col gap-3">
                    {job.prompt && (
                        <div className="rounded-xl bg-gray-50 dark:bg-white/[0.03] px-3 py-2.5">
                            <p className="text-xs leading-relaxed text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words line-clamp-6">
                                {job.prompt}
                            </p>
                        </div>
                    )}
                    {job.schedule?.kind === 'heartbeat' && job.schedule.probe?.command && (
                        <p className="text-[11px] font-jetbrains break-all text-gray-600 dark:text-gray-300">
                            {t('jobs.library.probe', { command: job.schedule.probe.command })}
                        </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                        {delivery && <MetaChip>{delivery}</MetaChip>}
                        {limits && <MetaChip>{limits}</MetaChip>}
                        {job.missed === 'catchup' && <MetaChip>{t('jobs.missed.catchup')}</MetaChip>}
                        {job.enabled && job.nextRunAt && (
                            <MetaChip>{t('jobs.preview.next', { times: moment(job.nextRunAt) })}</MetaChip>
                        )}
                        {job.runCount > 0 && (
                            <MetaChip>{t('jobs.detail.runCount', { count: job.runCount })}</MetaChip>
                        )}
                    </div>

                    {job.webhookUrl && (
                        <button
                            type="button"
                            onClick={() => onCopyToken(job)}
                            className="self-start flex items-center gap-1.5 text-[11px] font-jetbrains text-gray-500 hover:text-gray-900 dark:hover:text-white break-all text-left"
                        >
                            <Copy01Icon size={12} strokeWidth={2} className="shrink-0" /> POST {job.webhookUrl}
                        </button>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <h4 className={HEADING}>{t('jobs.recentRuns')}</h4>
                        {runs.length === 0 ? (
                            <p className="text-xs text-gray-400">{t('jobs.noRuns')}</p>
                        ) : (
                            runs.slice(0, 5).map(run => (
                                <RunLine key={run.id} run={run} onOpenConversation={onOpenConversation} t={t} />
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function JobsPanel({ agentId = '', agents = [], hosts = [], reachedForPage = 0, onOpenConversation }) {
    const t = useT();
    const [jobs, setJobs] = useState([]);
    const [runs, setRuns] = useState([]);
    const [featured, setFeatured] = useState([]);
    const [loading, setLoading] = useState(true);
    const [allAgentsScope, setAllAgentsScope] = useState(false);
    const [editing, setEditing] = useState(null); // null | { job } | { seed }
    const [library, setLibrary] = useState(null); // null | { initial }
    const [confirming, setConfirming] = useState(null);
    const [expanded, setExpanded] = useState(() => new Set());
    const [notice, setNotice] = useState('');
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [sort, setSort] = useState('next');
    const [, setClock] = useState(0);

    const filterAgentId = allAgentsScope && agents.length > 1 ? '' : agentId;

    const load = useCallback(async () => {
        if (!window.api?.jobs) {
            setLoading(false);
            return;
        }
        try {
            const [list, history] = await Promise.all([
                window.api.jobs.list({ agentId: filterAgentId }),
                window.api.runs?.list?.({ agentId: filterAgentId, jobs: true, limit: 500 }) ?? [],
            ]);
            setJobs(list || []);
            setRuns(history || []);
        } finally {
            setLoading(false);
        }
    }, [filterAgentId]);

    // Runs change on every step; redraw at most twice a second.
    const pending = useRef(null);
    const loadSoon = useCallback(() => {
        if (pending.current) return;
        pending.current = setTimeout(() => {
            pending.current = null;
            load();
        }, 500);
    }, [load]);

    useEffect(() => {
        load();
        const offJobs = window.api.jobs?.onChange?.(() => loadSoon());
        const offRuns = window.api.runs?.onChange?.(() => loadSoon());
        return () => {
            offJobs?.();
            offRuns?.();
            clearTimeout(pending.current);
            pending.current = null;
        };
    }, [load, loadSoon]);

    useEffect(() => {
        const timer = setInterval(() => setClock(value => value + 1), 30000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        window.api.jobs?.templates?.({})
            .then(list => setFeatured((list || []).filter(template => [
                'github-open-issues', 'disk-space', 'tls-certificates', 'website-down', 'morning-briefing', 'github-failed-workflows',
            ].includes(template.id))))
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(''), 6000);
        return () => clearTimeout(timer);
    }, [notice]);

    const agentById = useMemo(
        () => new Map(agents.map(entry => [entry.id, entry])),
        [agents],
    );

    const runsByJob = useMemo(() => {
        const grouped = new Map();
        for (const run of runs) {
            if (!grouped.has(run.jobId)) grouped.set(run.jobId, []);
            grouped.get(run.jobId).push(run);
        }
        for (const list of grouped.values()) list.sort((a, b) => (b.startedAt || b.createdAt || 0) - (a.startedAt || a.createdAt || 0));
        return grouped;
    }, [runs]);

    const stats = useMemo(() => {
        const upcoming = jobs.filter(job => job.enabled && job.nextRunAt).sort((a, b) => a.nextRunAt - b.nextRunAt)[0] || null;
        return {
            active: jobs.filter(job => job.enabled).length,
            paused: jobs.filter(job => !job.enabled).length,
            attention: jobs.filter(needsAttention).length,
            upcoming,
        };
    }, [jobs]);

    useEffect(() => {
        if (filter === 'attention' && stats.attention === 0) setFilter('all');
    }, [filter, stats.attention]);

    const shown = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const filtered = jobs.filter((job) => {
            if (filter === 'active' && !job.enabled) return false;
            if (filter === 'paused' && job.enabled) return false;
            if (filter === 'attention' && !needsAttention(job)) return false;
            if (!needle) return true;
            const ownerName = agentById.get(job.agentId)?.name || '';
            return [job.name, job.prompt, job.scheduleText, job.model, job.provider, ownerName]
                .some(text => String(text || '').toLowerCase().includes(needle));
        });
        return sortSchedules(filtered, sort);
    }, [jobs, query, filter, sort, agentById]);

    const toggle = useCallback(async (job, enabled) => {
        const result = await window.api.jobs.update(job.id, { enabled });
        if (result?.error) setNotice(result.error);
        load();
    }, [load]);

    const runNow = useCallback(async (job) => {
        const result = await window.api.jobs.runNow(job.id);
        setNotice(result?.error ? result.error : (result?.skipped ? t('jobs.skipped') : t('jobs.started', { name: job.name })));
        setExpanded(current => new Set(current).add(job.id));
        load();
    }, [load, t]);

    const duplicate = useCallback(async (job) => {
        const { id, token, webhookUrl, scheduleText, lastRunAt, lastStatus, nextRunAt, failures, runCount, createdAt, updatedAt, createdBy, ...rest } = job;
        const result = await window.api.jobs.create({ ...rest, name: t('jobs.copyName', { name: job.name }).slice(0, 120), enabled: false });
        setNotice(result?.error ? result.error : t('jobs.duplicated', { name: job.name }));
        load();
    }, [load, t]);

    const remove = useCallback((job) => {
        setConfirming({
            title: t('jobs.deleteTitle'),
            message: t('jobs.deleteMessage', { name: job.name }),
            confirmLabel: t('common.delete'),
            onConfirm: async () => {
                setConfirming(null);
                await window.api.jobs.remove(job.id);
                load();
            },
        });
    }, [load, t]);

    const copyToken = useCallback(async (job) => {
        const token = await window.api.jobs.token(job.id);
        const example = `curl -X POST ${job.webhookUrl} -H "Authorization: Bearer ${token}" -H "Content-Type: text/plain" --data "what happened"`;
        try {
            await navigator.clipboard.writeText(example);
            setNotice(t('jobs.copied'));
        } catch {
            setNotice(example);
        }
    }, [t]);

    const toggleExpanded = useCallback((jobId) => {
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(jobId)) next.delete(jobId);
            else next.add(jobId);
            return next;
        });
    }, []);

    const filterIds = stats.attention > 0 ? ['all', 'active', 'paused', 'attention'] : ['all', 'active', 'paused'];
    const showToolbar = jobs.length > 1 || Boolean(query.trim()) || filter !== 'all';
    const currentAgent = agentById.get(agentId);

    return (
        <div className="flex flex-col h-full min-h-0">
            <div className="flex flex-wrap items-center gap-3 mb-4 shrink-0">
                <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{t('jobs.title')}</h2>
                    <p className="text-xs text-gray-500 min-h-4" aria-live="polite">{notice || t('jobs.hint')}</p>
                </div>
                <div className="flex items-center gap-2">
                    {agents.length > 1 && (
                        <button
                            type="button"
                            aria-pressed={allAgentsScope}
                            onClick={() => setAllAgentsScope(value => !value)}
                            className={`${CHIP} ${allAgentsScope ? CHIP_ON : CHIP_OFF}`}
                        >
                            {allAgentsScope
                                ? t('jobs.scope.allAgents')
                                : t('jobs.scope.thisAgent', { name: currentAgent?.name || t('agents.agent') })}
                        </button>
                    )}
                    <Button variant="secondary" icon={<LibraryIcon size={16} strokeWidth={2} />} onClick={() => setLibrary({ initial: null })}>
                        {t('jobs.library.open')}
                    </Button>
                    <Button variant="primary" icon={<PlusSignIcon size={16} strokeWidth={2.5} />} onClick={() => setEditing({})}>
                        {t('jobs.new')}
                    </Button>
                </div>
            </div>

            {!loading && jobs.length === 0 ? (
                <div className="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-1 flex flex-col gap-6">
                    <div className="rounded-2xl border border-dashed border-gray-300 dark:border-white/[0.12] px-6 py-8 flex flex-col items-center text-center">
                        <div className="w-11 h-11 rounded-2xl bg-gray-100 dark:bg-white/[0.06] flex items-center justify-center text-gray-500 dark:text-gray-300 mb-3">
                            <Calendar03Icon size={22} strokeWidth={1.5} />
                        </div>
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('jobs.emptyTitle')}</h3>
                        <p className="mt-1 max-w-md text-[13px] text-gray-500 dark:text-gray-400">{t('jobs.emptyNote')}</p>
                        <div className="mt-4 flex items-center gap-2">
                            <Button variant="primary" icon={<PlusSignIcon size={15} strokeWidth={2.5} />} onClick={() => setEditing({})}>
                                {t('jobs.new')}
                            </Button>
                            <Button variant="secondary" icon={<LibraryIcon size={15} strokeWidth={2} />} onClick={() => setLibrary({ initial: null })}>
                                {t('jobs.library.seeAll')}
                            </Button>
                        </div>
                    </div>
                    {featured.length > 0 && (
                        <section className="flex flex-col gap-2.5">
                            <div className="flex items-center gap-2">
                                <h3 className={HEADING}>{t('jobs.startWith')}</h3>
                                <button
                                    type="button"
                                    onClick={() => setLibrary({ initial: null })}
                                    className="ml-auto text-xs font-medium text-gray-500 hover:text-gray-900 dark:hover:text-white"
                                >
                                    {t('jobs.library.seeAll')}
                                </button>
                            </div>
                            <div className={CARD_GRID}>
                                {featured.map(template => (
                                    <TemplateCard key={template.id} template={template} added={false} onPick={(picked) => setLibrary({ initial: picked })} t={t} />
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            ) : (
                <>
                    {jobs.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-3 text-xs text-gray-500 dark:text-gray-400 shrink-0">
                            <span className="font-medium text-gray-700 dark:text-gray-200 tabular-nums">
                                {t('jobs.bar.active', { count: stats.active })}
                            </span>
                            {stats.paused > 0 && (
                                <>
                                    <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                    <span className="tabular-nums">{t('jobs.bar.paused', { count: stats.paused })}</span>
                                </>
                            )}
                            {stats.upcoming && (
                                <>
                                    <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                    <span className="truncate">
                                        {t('jobs.bar.nextUp', { name: stats.upcoming.name, when: when(stats.upcoming.nextRunAt) })}
                                    </span>
                                </>
                            )}
                            {stats.attention > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setFilter(current => (current === 'attention' ? 'all' : 'attention'))}
                                    className="ml-auto px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors
                                        bg-amber-500/12 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20"
                                >
                                    {t('jobs.bar.attention', { count: stats.attention })}
                                </button>
                            )}
                        </div>
                    )}

                    {showToolbar && (
                        <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
                            <SearchField value={query} onChange={setQuery} ariaLabel={t('jobs.search')} placeholder={t('jobs.searchPlaceholder')} />
                            <div className="flex gap-1.5">
                                {filterIds.map(id => (
                                    <button
                                        key={id}
                                        type="button"
                                        aria-pressed={filter === id}
                                        onClick={() => setFilter(id)}
                                        className={`${CHIP} ${filter === id ? CHIP_ON : CHIP_OFF}`}
                                    >
                                        {t(`jobs.filter.${id}`)}
                                        {id === 'attention' && stats.attention > 0 && ` · ${stats.attention}`}
                                    </button>
                                ))}
                            </div>
                            <div className="w-40 sm:ml-auto">
                                <Select
                                    value={sort}
                                    onChange={setSort}
                                    className={`${FIELD_CLASS} !py-1.5 text-xs`}
                                    aria-label={t('jobs.sort')}
                                    options={SORTS.map(id => ({ value: id, label: t(`jobs.sort.${id}`) }))}
                                />
                            </div>
                        </div>
                    )}

                    <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 -mx-2 px-2 pb-1">
                        {shown.map(job => (
                            <ScheduleRow
                                key={job.id}
                                job={job}
                                owner={agentById.get(job.agentId) || null}
                                showAgent={agents.length > 1}
                                runs={runsByJob.get(job.id) || []}
                                expanded={expanded.has(job.id)}
                                onExpand={() => toggleExpanded(job.id)}
                                t={t}
                                onEdit={(entry) => setEditing({ job: entry })}
                                onToggle={toggle}
                                onRun={runNow}
                                onDuplicate={duplicate}
                                onRemove={remove}
                                onCopyToken={copyToken}
                                onOpenConversation={onOpenConversation}
                            />
                        ))}
                        {!loading && shown.length === 0 && jobs.length > 0 && (
                            <p className="py-10 text-center text-xs text-gray-500 dark:text-gray-400">{t('jobs.noneMatch')}</p>
                        )}
                    </div>
                </>
            )}

            {editing && (
                <JobDialog
                    job={editing.job || null}
                    seed={editing.seed || null}
                    agentId={agentId}
                    agents={agents}
                    hosts={hosts}
                    onClose={() => setEditing(null)}
                    onSaved={() => load()}
                />
            )}

            {library && (
                <JobLibrary
                    agentId={agentId}
                    agents={agents}
                    jobs={jobs}
                    hosts={hosts}
                    initial={library.initial}
                    dismiss={reachedForPage}
                    onClose={() => setLibrary(null)}
                    onAdded={(job) => {
                        setNotice(t('jobs.added', { name: job?.name || '' }));
                        load();
                    }}
                    onCustomise={(seed) => {
                        setLibrary(null);
                        setEditing({ seed });
                    }}
                />
            )}

            {confirming && <ConfirmDialog {...confirming} onCancel={() => setConfirming(null)} />}
        </div>
    );
}

export default memo(JobsPanel);
