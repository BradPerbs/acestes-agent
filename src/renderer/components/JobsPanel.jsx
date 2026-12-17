import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert02Icon,
    ArrowDown01Icon,
    Calendar03Icon,
    Clock01Icon,
    Copy01Icon,
    Delete02Icon,
    KanbanIcon,
    LibraryIcon,
    Link01Icon,
    MoreVerticalIcon,
    PencilEdit02Icon,
    PlayIcon,
    PlusSignIcon,
    RefreshIcon,
} from 'hugeicons-react';
import Button, { IconButton } from './ui/Button';
import ConfirmDialog from './ui/ConfirmDialog';
import MenuButton from './ui/MenuButton';
import SearchField from './ui/SearchField';
import SegmentedControl from './ui/SegmentedControl';
import Select from './ui/Select';
import { FIELD_CLASS } from './ui/Field';
import IconTile from './hosts/IconTile';
import Toggle from './settings/ui/Toggle';
import AgentMark from './assistant/AgentMark';
import JobDialog from './jobs/JobDialog';
import JobLibrary, { TemplateCard } from './jobs/JobLibrary';
import { ModelBadge, PermissionBadge } from './jobs/RunnerControls';
import TaskDialog from './tasks/TaskDialog';
import TaskDrawer, { TASK_STATUS_META } from './tasks/TaskDrawer';
import { CARD_GRID } from '../lib/layout';
import { HEADING } from '../lib/text-styles';
import { CHIP, CHIP_OFF, CHIP_ON, KIND_ICON, LIVE_STATUSES, STATUS_DOT, duration, moment, when } from './jobs/schedule';
import { useT } from '../i18n';

/**
 * Tasks Board: unified mission control for one-off, delayed, dependent,
 * delegated, and recurring agent work.
 *
 * Three views in one place:
 *   - Board: 4 Kanban columns (Queued, Running, Needs you, Done)
 *   - List: full searchable log across all states including failed/canceled
 *   - Recurring: repeating schedules/routines and template library
 */

const SORTS = ['next', 'name', 'last', 'updated'];
const HISTORY_DOTS = 5;

const BOARD_COLUMNS = [
    { id: 'queued', statuses: ['waiting', 'ready'], dot: 'bg-sky-500' },
    { id: 'running', statuses: ['running'], dot: 'bg-blue-500 animate-pulse' },
    { id: 'blocked', statuses: ['blocked'], dot: 'bg-amber-500 animate-pulse' },
    { id: 'done', statuses: ['done', 'failed', 'canceled'], dot: 'bg-emerald-500' },
];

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
                            <span className="first-letter:uppercase">
                                {job.scheduleText || (typeof job.schedule === 'string' ? job.schedule : job.schedule?.expr || '')}
                            </span>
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
                            {(job.model || job.modelLabel || job.effort) ? (
                                <ModelBadge provider={job.provider} model={job.model} modelLabel={job.modelLabel} effort={job.effort} t={t} />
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

/** One card on the Kanban board. */
function TaskCard({ task, owner, showAgent, onSelect, onQuickRun, onQuickReopen, t }) {
    const meta = TASK_STATUS_META[task.status] || TASK_STATUS_META.ready;
    const labels = task.labels && typeof task.labels === 'object' ? Object.entries(task.labels).slice(0, 3) : [];
    const snippet = task.status === 'blocked'
        ? (task.blockedReason || task.brief)
        : (task.result?.error || task.result?.summary || task.brief);

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => onSelect(task.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(task.id); } }}
            className={`group/card rounded-xl border p-3 bg-white dark:bg-surface-raised cursor-pointer transition-all
                outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                ${task.status === 'blocked'
                    ? 'border-amber-300/80 dark:border-amber-500/40 hover:border-amber-400 dark:hover:border-amber-400/60'
                    : task.status === 'failed'
                        ? 'border-red-300/70 dark:border-red-500/35 hover:border-red-400'
                        : 'border-gray-200/90 dark:border-neutral-800 hover:border-gray-300 dark:hover:border-neutral-700'}`}
        >
            <div className="flex items-start gap-2">
                <span aria-hidden="true" className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${meta.dot}`} />
                <span className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-gray-900 dark:text-white line-clamp-2">
                    {task.title}
                </span>
                {task.status === 'waiting' && (
                    <button
                        type="button"
                        title={t('tasks.action.runNow')}
                        onClick={(e) => { e.stopPropagation(); onQuickRun(task.id); }}
                        className="shrink-0 opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 w-6 h-6 rounded-md
                            flex items-center justify-center text-gray-400 hover:text-gray-900 dark:hover:text-white
                            hover:bg-gray-100 dark:hover:bg-white/[0.08] transition-all"
                    >
                        <PlayIcon size={12} strokeWidth={2} />
                    </button>
                )}
                {task.status === 'failed' && (
                    <button
                        type="button"
                        title={t('tasks.action.reopen')}
                        onClick={(e) => { e.stopPropagation(); onQuickReopen(task.id); }}
                        className="shrink-0 opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 w-6 h-6 rounded-md
                            flex items-center justify-center text-gray-400 hover:text-gray-900 dark:hover:text-white
                            hover:bg-gray-100 dark:hover:bg-white/[0.08] transition-all"
                    >
                        <RefreshIcon size={12} strokeWidth={2} />
                    </button>
                )}
            </div>

            {snippet && (
                <p className={`mt-1.5 text-[11.5px] leading-relaxed line-clamp-2 break-words
                    ${task.status === 'failed'
                        ? 'text-red-600 dark:text-red-400'
                        : task.status === 'blocked'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-gray-500 dark:text-gray-400'}`}>
                    {snippet}
                </p>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                {showAgent && owner && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.06] text-gray-700 dark:text-gray-200 max-w-[8.5rem]">
                        <AgentMark size={11} look={owner} />
                        <span className="truncate">{owner.name}</span>
                    </span>
                )}
                {task.routineId && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.06]">
                        <Calendar03Icon size={10} strokeWidth={2} />
                        <span>{t('tasks.badge.routine')}</span>
                    </span>
                )}
                {task.status === 'waiting' && task.runAt && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.06] tabular-nums">
                        <Clock01Icon size={10} strokeWidth={2} />
                        <span>{when(task.runAt)}</span>
                    </span>
                )}
                {Array.isArray(task.needs) && task.needs.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.06] tabular-nums">
                        <Link01Icon size={10} strokeWidth={2} />
                        <span>{task.needs.length}</span>
                    </span>
                )}
                {task.status === 'failed' && (
                    <span className="px-1.5 py-0.5 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 font-medium">
                        {t('tasks.status.failed')}
                    </span>
                )}
                {task.status === 'canceled' && (
                    <span className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.06] text-gray-500">
                        {t('tasks.status.canceled')}
                    </span>
                )}
                {labels.map(([k, v]) => (
                    <span key={k} className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.06] truncate max-w-[7rem]">
                        {v === 'true' ? k : `${k}=${v}`}
                    </span>
                ))}
                <span className="ml-auto text-[10.5px] text-gray-400 dark:text-neutral-500 tabular-nums shrink-0">
                    {when(task.updatedAt)}
                </span>
            </div>
        </div>
    );
}

function TaskListRow({ task, owner, showAgent, onSelect, onQuickRun, onQuickReopen, t }) {
    const meta = TASK_STATUS_META[task.status] || TASK_STATUS_META.ready;
    const summary = task.status === 'blocked'
        ? (task.blockedReason || task.brief)
        : (task.result?.error || task.result?.summary || task.brief);

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => onSelect(task.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(task.id); } }}
            className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-surface-raised
                px-3.5 py-2.5 flex items-center gap-3 cursor-pointer hover:border-gray-300 dark:hover:border-neutral-700 transition-colors"
        >
            <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${meta.dot}`} />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-sm font-medium text-gray-900 dark:text-white">{task.title}</span>
                    <span className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium ${meta.badge}`}>
                        {t(`tasks.status.${task.status}`)}
                    </span>
                    {task.routineId && (
                        <span className="shrink-0 text-[10.5px] text-gray-400">{t('tasks.badge.routine')}</span>
                    )}
                </div>
                {summary && (
                    <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{summary}</p>
                )}
            </div>
            {showAgent && owner && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium
                    bg-gray-100 dark:bg-white/[0.06] text-gray-700 dark:text-gray-200 max-w-[9rem] shrink-0">
                    <AgentMark size={11} look={owner} />
                    <span className="truncate">{owner.name}</span>
                </span>
            )}
            <span className="text-[11px] text-gray-400 tabular-nums shrink-0">{when(task.updatedAt)}</span>
            {task.status === 'waiting' && (
                <IconButton title={t('tasks.action.runNow')} icon={<PlayIcon size={14} strokeWidth={2} />} onClick={(e) => { e.stopPropagation(); onQuickRun(task.id); }} />
            )}
            {task.status === 'failed' && (
                <IconButton title={t('tasks.action.reopen')} icon={<RefreshIcon size={14} strokeWidth={2} />} onClick={(e) => { e.stopPropagation(); onQuickReopen(task.id); }} />
            )}
        </div>
    );
}

function JobsPanel({ agentId = '', agents = [], hosts = [], reachedForPage = 0, onOpenConversation }) {
    const t = useT();
    const hasTasksApi = Boolean(window.api?.tasks?.list);
    const [view, setView] = useState(hasTasksApi ? 'board' : 'recurring'); // 'board' | 'list' | 'recurring'
    const [tasks, setTasks] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [runs, setRuns] = useState([]);
    const [featured, setFeatured] = useState([]);
    const [loading, setLoading] = useState(true);
    const [allAgentsScope, setAllAgentsScope] = useState(false);
    const [creatingTask, setCreatingTask] = useState(false);
    const [selectedTaskId, setSelectedTaskId] = useState('');
    const [editing, setEditing] = useState(null); // null | { job } | { seed }
    const [library, setLibrary] = useState(null); // null | { initial }
    const [confirming, setConfirming] = useState(null);
    const [expanded, setExpanded] = useState(() => new Set());
    const [notice, setNotice] = useState('');
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [taskFilter, setTaskFilter] = useState('all');
    const [sort, setSort] = useState('next');
    const [, setClock] = useState(0);

    const filterAgentId = allAgentsScope && agents.length > 1 ? '' : agentId;

    const load = useCallback(async () => {
        try {
            const [taskList, jobList, history] = await Promise.all([
                window.api?.tasks?.list ? window.api.tasks.list({ agentId: filterAgentId, limit: 250 }).catch(() => []) : [],
                window.api?.jobs?.list ? window.api.jobs.list({ agentId: filterAgentId }).catch(() => []) : [],
                window.api?.runs?.list ? window.api.runs.list({ agentId: filterAgentId, jobs: true, limit: 500 }).catch(() => []) : [],
            ]);
            setTasks(Array.isArray(taskList) ? taskList : []);
            setJobs(Array.isArray(jobList) ? jobList : []);
            setRuns(Array.isArray(history) ? history : []);
        } finally {
            setLoading(false);
        }
    }, [filterAgentId]);

    const pending = useRef(null);
    const loadSoon = useCallback(() => {
        if (pending.current) return;
        pending.current = setTimeout(() => {
            pending.current = null;
            load();
        }, 350);
    }, [load]);

    useEffect(() => {
        load();
        const offTasks = window.api?.tasks?.onChange?.(() => loadSoon());
        const offJobs = window.api?.jobs?.onChange?.(() => loadSoon());
        const offRuns = window.api?.runs?.onChange?.(() => loadSoon());
        return () => {
            offTasks?.();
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
        const preferred = [
            'daily-site-check', 'morning-digest', 'github-open-issues', 'github-failed-workflows',
            'tls-certificates', 'api-endpoint-probe', 'disk-space', 'website-down', 'morning-briefing',
        ];
        window.api?.jobs?.templates?.({})
            .then((raw) => {
                const list = Array.isArray(raw) ? raw : [];
                const byId = new Map(list.map(item => [item.id, item]));
                const picked = [];
                for (const id of preferred) {
                    const hit = byId.get(id);
                    if (hit && !picked.includes(hit)) picked.push(hit);
                    if (picked.length >= 6) break;
                }
                for (const item of list) {
                    if (picked.length >= 6) break;
                    if (!picked.includes(item)) picked.push(item);
                }
                setFeatured(picked);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(''), 6000);
        return () => clearTimeout(timer);
    }, [notice]);

    const agentById = useMemo(() => new Map(agents.map(entry => [entry.id, entry])), [agents]);
    const tasksById = useMemo(() => new Map(tasks.map(entry => [entry.id, entry])), [tasks]);

    const runsByJob = useMemo(() => {
        const grouped = new Map();
        for (const run of runs) {
            if (!grouped.has(run.jobId)) grouped.set(run.jobId, []);
            grouped.get(run.jobId).push(run);
        }
        for (const list of grouped.values()) list.sort((a, b) => (b.startedAt || b.createdAt || 0) - (a.startedAt || a.createdAt || 0));
        return grouped;
    }, [runs]);

    const taskStats = useMemo(() => ({
        queued: tasks.filter(entry => entry.status === 'waiting' || entry.status === 'ready').length,
        running: tasks.filter(entry => entry.status === 'running').length,
        blocked: tasks.filter(entry => entry.status === 'blocked').length,
        done: tasks.filter(entry => entry.status === 'done').length,
        failed: tasks.filter(entry => entry.status === 'failed').length,
    }), [tasks]);

    const jobStats = useMemo(() => {
        const upcoming = jobs.filter(job => job.enabled && job.nextRunAt).sort((a, b) => a.nextRunAt - b.nextRunAt)[0] || null;
        return {
            active: jobs.filter(job => job.enabled).length,
            paused: jobs.filter(job => !job.enabled).length,
            attention: jobs.filter(needsAttention).length,
            upcoming,
        };
    }, [jobs]);

    useEffect(() => {
        if (filter === 'attention' && jobStats.attention === 0) setFilter('all');
    }, [filter, jobStats.attention]);

    const filteredTasks = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return tasks.filter((entry) => {
            if (view === 'list') {
                if (taskFilter === 'open' && !['waiting', 'ready', 'running', 'blocked'].includes(entry.status)) return false;
                if (taskFilter === 'blocked' && entry.status !== 'blocked') return false;
                if (taskFilter === 'done' && entry.status !== 'done') return false;
                if (taskFilter === 'failed' && entry.status !== 'failed') return false;
            }
            if (!needle) return true;
            const ownerName = agentById.get(entry.agentId)?.name || '';
            const labelText = entry.labels ? Object.entries(entry.labels).map(([k, v]) => `${k}=${v}`).join(' ') : '';
            return [entry.title, entry.brief, entry.result?.summary, entry.result?.error, ownerName, labelText]
                .some(text => String(text || '').toLowerCase().includes(needle));
        });
    }, [tasks, query, view, taskFilter, agentById]);

    const shownJobs = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const filtered = jobs.filter((job) => {
            if (filter === 'active' && !job.enabled) return false;
            if (filter === 'paused' && job.enabled) return false;
            if (filter === 'attention' && !needsAttention(job)) return false;
            if (!needle) return true;
            const ownerName = agentById.get(job.agentId)?.name || '';
            return [job.name, job.prompt, job.scheduleText, job.modelLabel, job.model, job.provider, ownerName]
                .some(text => String(text || '').toLowerCase().includes(needle));
        });
        return sortSchedules(filtered, sort);
    }, [jobs, query, filter, sort, agentById]);

    const toggleJob = useCallback(async (job, enabled) => {
        const result = await window.api.jobs.update(job.id, { enabled });
        if (result?.error) setNotice(result.error);
        load();
    }, [load]);

    const runJobNow = useCallback(async (job) => {
        const result = await window.api.jobs.runNow(job.id);
        setNotice(result?.error ? result.error : (result?.skipped ? t('jobs.skipped') : t('jobs.started', { name: job.name })));
        setExpanded(current => new Set(current).add(job.id));
        load();
    }, [load, t]);

    const duplicateJob = useCallback(async (job) => {
        const { id, token, webhookUrl, scheduleText, lastRunAt, lastStatus, nextRunAt, failures, runCount, createdAt, updatedAt, createdBy, ...rest } = job;
        const result = await window.api.jobs.create({ ...rest, name: t('jobs.copyName', { name: job.name }).slice(0, 120), enabled: false });
        setNotice(result?.error ? result.error : t('jobs.duplicated', { name: job.name }));
        load();
    }, [load, t]);

    const removeJob = useCallback((job) => {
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

    const quickRunTask = useCallback(async (id) => {
        const res = await window.api?.tasks?.runNow?.(id);
        if (res?.error) setNotice(res.error);
        load();
    }, [load]);

    const quickReopenTask = useCallback(async (id) => {
        const res = await window.api?.tasks?.reopen?.(id);
        if (res?.error) setNotice(res.error);
        load();
    }, [load]);

    const toggleExpanded = useCallback((jobId) => {
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(jobId)) next.delete(jobId);
            else next.add(jobId);
            return next;
        });
    }, []);

    const filterIds = jobStats.attention > 0 ? ['all', 'active', 'paused', 'attention'] : ['all', 'active', 'paused'];
    const currentAgent = agentById.get(agentId);

    const viewOptions = hasTasksApi
        ? [
            {
                value: 'board',
                label: t('tasks.view.board'),
                ...(taskStats.blocked > 0 ? { badge: taskStats.blocked, badgeTone: 'danger' } : {}),
            },
            { value: 'list', label: `${t('tasks.view.list')}${tasks.length ? ` (${tasks.length})` : ''}` },
            { value: 'recurring', label: `${t('tasks.view.recurring')}${jobs.length ? ` (${jobs.length})` : ''}` },
        ]
        : [{ value: 'recurring', label: t('tasks.view.recurring') }];

    return (
        <div className="flex flex-col h-full min-h-0">
            <div className="flex flex-wrap items-center gap-3 mb-4 shrink-0">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{t('tasks.title')}</h2>
                        {taskStats.blocked > 0 && (
                            <button
                                type="button"
                                onClick={() => setView('board')}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold
                                    bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            >
                                <Alert02Icon size={12} strokeWidth={2} />
                                {t('tasks.bar.needsYou', { count: taskStats.blocked })}
                            </button>
                        )}
                    </div>
                    <p className="text-xs text-gray-500 min-h-4" aria-live="polite">{notice || t('tasks.hint')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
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
                    <Button variant="secondary" icon={<LibraryIcon size={15} strokeWidth={2} />} onClick={() => setLibrary({ initial: null })}>
                        {t('jobs.library.open')}
                    </Button>
                    {view === 'recurring' || !hasTasksApi ? (
                        <Button variant="primary" icon={<PlusSignIcon size={15} strokeWidth={2.5} />} onClick={() => setEditing({})}>
                            {t('jobs.new')}
                        </Button>
                    ) : (
                        <Button variant="primary" icon={<PlusSignIcon size={15} strokeWidth={2.5} />} onClick={() => setCreatingTask(true)}>
                            {t('tasks.new')}
                        </Button>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 mb-3 shrink-0">
                <SegmentedControl
                    value={view}
                    onChange={setView}
                    ariaLabel={t('tasks.title')}
                    segments={viewOptions}
                />
                <div className="w-56 sm:ml-auto">
                    <SearchField
                        value={query}
                        onChange={setQuery}
                        ariaLabel={view === 'recurring' ? t('jobs.search') : t('tasks.search')}
                        placeholder={view === 'recurring' ? t('jobs.searchPlaceholder') : t('tasks.searchPlaceholder')}
                    />
                </div>
            </div>

            {view === 'board' && hasTasksApi && (
                !loading && tasks.length === 0 ? (
                    <div className="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-4 flex flex-col gap-6">
                        <div className="rounded-2xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/60 dark:bg-white/[0.02] px-6 py-8 flex flex-col items-center text-center">
                            <div className="w-11 h-11 rounded-2xl bg-gray-100 dark:bg-white/[0.06] border border-gray-200/70 dark:border-white/[0.08] flex items-center justify-center text-gray-600 dark:text-gray-300 mb-3">
                                <KanbanIcon size={21} strokeWidth={1.6} />
                            </div>
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('tasks.emptyTitle')}</h3>
                            <p className="mt-1 max-w-md text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">{t('tasks.emptyNote')}</p>
                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                                <Button variant="primary" icon={<PlusSignIcon size={15} strokeWidth={2.5} />} onClick={() => setCreatingTask(true)}>
                                    {t('tasks.new')}
                                </Button>
                                <Button variant="secondary" icon={<Calendar03Icon size={15} strokeWidth={2} />} onClick={() => setEditing({})}>
                                    {t('jobs.new')}
                                </Button>
                            </div>
                        </div>
                        {featured.length > 0 && (
                            <section className="flex flex-col gap-3">
                                <div className="flex items-center gap-2">
                                    <h3 className={HEADING}>{t('jobs.startWith')}</h3>
                                    <button
                                        type="button"
                                        onClick={() => setLibrary({ initial: null })}
                                        className="ml-auto text-xs font-medium text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors"
                                    >
                                        {t('jobs.library.seeAll')}
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {featured.map(template => (
                                        <TemplateCard key={template.id} template={template} added={jobs.some(j => j.template === template.id)} onPick={(picked) => setLibrary({ initial: picked })} t={t} />
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                ) : (
                    <div className="flex-1 min-h-0 overflow-x-auto pb-1">
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 h-full min-h-[20rem]">
                            {BOARD_COLUMNS.map(col => {
                                const items = filteredTasks.filter(entry => col.statuses.includes(entry.status));
                                return (
                                    <div
                                        key={col.id}
                                        className="flex flex-col min-h-0 rounded-2xl border border-gray-200/75 dark:border-white/[0.06]
                                            bg-gray-50/70 dark:bg-white/[0.02] overflow-hidden"
                                    >
                                        <div className="px-3 py-2.5 flex items-center gap-2 border-b border-gray-200/60 dark:border-white/[0.05] shrink-0">
                                            <span aria-hidden="true" className={`w-2 h-2 rounded-full ${col.dot}`} />
                                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                                                {t(`tasks.col.${col.id}`)}
                                            </span>
                                            <span className="ml-auto text-[11px] font-medium text-gray-400 dark:text-neutral-500 tabular-nums">
                                                {items.length}
                                            </span>
                                        </div>
                                        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
                                            {items.length === 0 ? (
                                                <p className="py-6 text-center text-[11.5px] text-gray-400 dark:text-neutral-500">
                                                    {t(`tasks.colEmpty.${col.id}`)}
                                                </p>
                                            ) : (
                                                items.map(task => (
                                                    <TaskCard
                                                        key={task.id}
                                                        task={task}
                                                        owner={agentById.get(task.agentId) || null}
                                                        showAgent={agents.length > 1}
                                                        onSelect={setSelectedTaskId}
                                                        onQuickRun={quickRunTask}
                                                        onQuickReopen={quickReopenTask}
                                                        t={t}
                                                    />
                                                ))
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )
            )}

            {view === 'list' && hasTasksApi && (
                <>
                    <div className="flex flex-wrap items-center gap-1.5 mb-3 shrink-0">
                        {['all', 'open', 'blocked', 'done', 'failed'].map(id => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={taskFilter === id}
                                onClick={() => setTaskFilter(id)}
                                className={`${CHIP} ${taskFilter === id ? CHIP_ON : CHIP_OFF}`}
                            >
                                {t(`tasks.filter.${id}`)}
                                {id === 'blocked' && taskStats.blocked > 0 && ` · ${taskStats.blocked}`}
                                {id === 'failed' && taskStats.failed > 0 && ` · ${taskStats.failed}`}
                            </button>
                        ))}
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 -mx-2 px-2 pb-1">
                        {filteredTasks.map(task => (
                            <TaskListRow
                                key={task.id}
                                task={task}
                                owner={agentById.get(task.agentId) || null}
                                showAgent={agents.length > 1}
                                onSelect={setSelectedTaskId}
                                onQuickRun={quickRunTask}
                                onQuickReopen={quickReopenTask}
                                t={t}
                            />
                        ))}
                        {!loading && filteredTasks.length === 0 && (
                            <p className="py-10 text-center text-xs text-gray-500 dark:text-gray-400">{t('tasks.noneMatch')}</p>
                        )}
                    </div>
                </>
            )}

            {view === 'recurring' && (
                !loading && jobs.length === 0 ? (
                    <div className="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-4 flex flex-col gap-6">
                        <div className="rounded-2xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/60 dark:bg-white/[0.02] px-6 py-8 flex flex-col items-center text-center">
                            <div className="w-11 h-11 rounded-2xl bg-gray-100 dark:bg-white/[0.06] border border-gray-200/70 dark:border-white/[0.08] flex items-center justify-center text-gray-600 dark:text-gray-300 mb-3">
                                <Calendar03Icon size={21} strokeWidth={1.6} />
                            </div>
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t('jobs.emptyTitle')}</h3>
                            <p className="mt-1 max-w-md text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">{t('jobs.emptyNote')}</p>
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
                            <section className="flex flex-col gap-3">
                                <div className="flex items-center gap-2">
                                    <h3 className={HEADING}>{t('jobs.startWith')}</h3>
                                    <button
                                        type="button"
                                        onClick={() => setLibrary({ initial: null })}
                                        className="ml-auto text-xs font-medium text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors"
                                    >
                                        {t('jobs.library.seeAll')}
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {featured.map(template => (
                                        <TemplateCard key={template.id} template={template} added={jobs.some(j => j.template === template.id)} onPick={(picked) => setLibrary({ initial: picked })} t={t} />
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
                                    {t('jobs.bar.active', { count: jobStats.active })}
                                </span>
                                {jobStats.paused > 0 && (
                                    <>
                                        <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                        <span className="tabular-nums">{t('jobs.bar.paused', { count: jobStats.paused })}</span>
                                    </>
                                )}
                                {jobStats.upcoming && (
                                    <>
                                        <span aria-hidden="true" className="text-gray-300 dark:text-neutral-700">·</span>
                                        <span className="truncate">
                                            {t('jobs.bar.nextUp', { name: jobStats.upcoming.name, when: when(jobStats.upcoming.nextRunAt) })}
                                        </span>
                                    </>
                                )}
                                <div className="ml-auto flex items-center gap-1.5">
                                    {filterIds.map(id => (
                                        <button
                                            key={id}
                                            type="button"
                                            aria-pressed={filter === id}
                                            onClick={() => setFilter(id)}
                                            className={`${CHIP} ${filter === id ? CHIP_ON : CHIP_OFF}`}
                                        >
                                            {t(`jobs.filter.${id}`)}
                                            {id === 'attention' && jobStats.attention > 0 && ` · ${jobStats.attention}`}
                                        </button>
                                    ))}
                                    <div className="w-36">
                                        <Select
                                            value={sort}
                                            onChange={setSort}
                                            className={`${FIELD_CLASS} !py-1 text-xs`}
                                            aria-label={t('jobs.sort')}
                                            options={SORTS.map(id => ({ value: id, label: t(`jobs.sort.${id}`) }))}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 -mx-2 px-2 pb-1">
                            {shownJobs.map(job => (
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
                                    onToggle={toggleJob}
                                    onRun={runJobNow}
                                    onDuplicate={duplicateJob}
                                    onRemove={removeJob}
                                    onCopyToken={copyToken}
                                    onOpenConversation={onOpenConversation}
                                />
                            ))}
                            {!loading && shownJobs.length === 0 && jobs.length > 0 && (
                                <p className="py-10 text-center text-xs text-gray-500 dark:text-gray-400">{t('jobs.noneMatch')}</p>
                            )}
                        </div>
                    </>
                )
            )}

            {creatingTask && (
                <TaskDialog
                    agentId={agentId}
                    agents={agents}
                    existingTasks={tasks}
                    onClose={() => setCreatingTask(false)}
                    onSaved={(task) => {
                        setNotice(t('tasks.createdNotice', { title: task?.title || '' }));
                        load();
                    }}
                    onSwitchToSchedule={(seed) => {
                        setCreatingTask(false);
                        setEditing({ seed });
                    }}
                />
            )}

            {selectedTaskId && (
                <TaskDrawer
                    taskId={selectedTaskId}
                    agents={agents}
                    tasksById={tasksById}
                    onClose={() => setSelectedTaskId('')}
                    onChanged={() => load()}
                    onOpenConversation={onOpenConversation}
                    onSelectTask={setSelectedTaskId}
                />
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
