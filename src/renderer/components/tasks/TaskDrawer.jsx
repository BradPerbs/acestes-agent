import { useCallback, useEffect, useState } from 'react';
import {
    Alert02Icon,
    ArrowUpRight01Icon,
    Cancel01Icon,
    CheckmarkCircle02Icon,
    Clock01Icon,
    Delete02Icon,
    Link01Icon,
    PlayIcon,
    RefreshIcon,
    StopCircleIcon,
} from 'hugeicons-react';
import Button, { IconButton } from '../ui/Button';
import AgentMark from '../assistant/AgentMark';
import { ModelBadge, PermissionBadge } from '../jobs/RunnerControls';
import { duration, moment, when } from '../jobs/schedule';
import { useT } from '../../i18n';

export const TASK_STATUS_META = {
    waiting: { dot: 'bg-gray-400', badge: 'bg-black/[0.06] dark:bg-white/[0.08] text-gray-600 dark:text-gray-300' },
    ready: { dot: 'bg-sky-500', badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
    running: { dot: 'bg-blue-500 animate-pulse', badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
    blocked: { dot: 'bg-amber-500 animate-pulse', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
    done: { dot: 'bg-emerald-500', badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
    failed: { dot: 'bg-red-500', badge: 'bg-red-500/15 text-red-700 dark:text-red-300' },
    canceled: { dot: 'bg-gray-400 dark:bg-neutral-600', badge: 'bg-black/[0.05] dark:bg-white/[0.06] text-gray-500 dark:text-gray-400' },
};

const EVENT_LABEL = {
    created: 'Created',
    status: 'Status',
    progress: 'Update',
    comment: 'Comment',
    blocked: 'Needs you',
    unblocked: 'Unblocked',
    completed: 'Completed',
    failed: 'Failed',
    canceled: 'Canceled',
};

export default function TaskDrawer({
    taskId,
    agents = [],
    tasksById = new Map(),
    onClose,
    onChanged,
    onOpenConversation,
    onSelectTask,
}) {
    const t = useT();
    const [detail, setDetail] = useState(null);
    const [loading, setLoading] = useState(true);
    const [reply, setReply] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        if (!taskId || !window.api?.tasks?.get) return;
        try {
            const res = await window.api.tasks.get(taskId);
            setDetail(res || null);
        } finally {
            setLoading(false);
        }
    }, [taskId]);

    useEffect(() => {
        setLoading(true);
        load();
        const off = window.api?.tasks?.onChange?.((change) => {
            if (!change || !change.taskId || change.taskId === taskId) load();
        });
        return () => off?.();
    }, [taskId, load]);

    useEffect(() => {
        const onKey = (event) => {
            if (event.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const task = detail?.task || tasksById.get(taskId) || null;
    const events = detail?.events || [];
    const owner = agents.find(entry => entry.id === task?.agentId) || null;
    const statusMeta = TASK_STATUS_META[task?.status] || TASK_STATUS_META.ready;

    const runAction = async (fn) => {
        setError('');
        setBusy(true);
        try {
            const res = await fn();
            if (res?.error) setError(res.error);
            await load();
            onChanged?.();
        } catch (err) {
            setError(err?.message || 'Action failed.');
        } finally {
            setBusy(false);
        }
    };

    const handleReply = async (e) => {
        e?.preventDefault();
        const text = reply.trim();
        if (!text || !task) return;
        await runAction(async () => {
            const res = task.status === 'blocked'
                ? await window.api.tasks.unblock(task.id, text)
                : await window.api.tasks.comment(task.id, text);
            if (!res?.error) setReply('');
            return res;
        });
    };

    const handleDelete = async () => {
        if (!task) return;
        await runAction(() => window.api.tasks.remove(task.id));
        onClose?.();
    };

    if (!taskId) return null;

    const labels = task?.labels && typeof task.labels === 'object' ? Object.entries(task.labels) : [];
    const isOpen = task && ['waiting', 'ready', 'running', 'blocked'].includes(task.status);

    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]" onClick={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label={task?.title || t('tasks.detailTitle')}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-xl h-full rounded-l-[24px] bg-white dark:bg-surface-control
                    shadow-[0_24px_64px_-12px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.75)] flex flex-col min-h-0"
            >
                <div className="px-5 py-4 border-b border-black/[0.055] dark:border-white/[0.06] flex items-start gap-3 shrink-0">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            {task && (
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${statusMeta.badge}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                                    {t(`tasks.status.${task.status}`)}
                                </span>
                            )}
                            {owner && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium
                                    bg-black/[0.05] dark:bg-white/[0.08] text-gray-700 dark:text-gray-200">
                                    <AgentMark size={12} look={owner} />
                                    <span>{owner.name}</span>
                                </span>
                            )}
                            {task?.startedAt && (
                                <span className="text-[11px] text-gray-400 tabular-nums">{duration(task)}</span>
                            )}
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-gray-900 dark:text-white break-words">
                            {task?.title || (loading ? t('common.loading') : t('tasks.notFound'))}
                        </h3>
                    </div>
                    <IconButton title={t('common.close')} icon={<Cancel01Icon size={16} strokeWidth={2} />} onClick={onClose} />
                </div>

                {task && (
                    <>
                        <div className="px-5 py-2.5 border-b border-black/[0.055] dark:border-white/[0.06] flex flex-wrap items-center gap-1.5 shrink-0">
                            {task.status === 'waiting' && (
                                <Button size="sm" variant="primary" disabled={busy} icon={<PlayIcon size={13} strokeWidth={2} />} onClick={() => runAction(() => window.api.tasks.runNow(task.id))}>
                                    {t('tasks.action.runNow')}
                                </Button>
                            )}
                            {['failed', 'canceled', 'done'].includes(task.status) && (
                                <Button size="sm" variant="secondary" disabled={busy} icon={<RefreshIcon size={13} strokeWidth={2} />} onClick={() => runAction(() => window.api.tasks.reopen(task.id))}>
                                    {t('tasks.action.reopen')}
                                </Button>
                            )}
                            {isOpen && (
                                <Button size="sm" variant="ghost" disabled={busy} icon={<StopCircleIcon size={13} strokeWidth={2} />} onClick={() => runAction(() => window.api.tasks.cancel(task.id))}>
                                    {t('tasks.action.cancel')}
                                </Button>
                            )}
                            {task.conversationId && onOpenConversation && (
                                <Button size="sm" variant="ghost" icon={<ArrowUpRight01Icon size={13} strokeWidth={2} />} onClick={() => { onOpenConversation(task.conversationId); onClose?.(); }}>
                                    {t('tasks.action.openSession')}
                                </Button>
                            )}
                            <div className="ml-auto">
                                <IconButton title={t('common.delete')} icon={<Delete02Icon size={14} strokeWidth={2} />} onClick={handleDelete} disabled={busy} />
                            </div>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-4">
                            {error && (
                                <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                                    {error}
                                </div>
                            )}

                            {task.status === 'blocked' && (
                                <div className="rounded-2xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-500/[0.08] p-3.5 flex flex-col gap-2.5">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                        <Alert02Icon size={15} strokeWidth={2} />
                                        <span>
                                            {task.blockedKind === 'awaiting_approval'
                                                ? t('tasks.blocked.approval')
                                                : t('tasks.blocked.input')}
                                        </span>
                                    </div>
                                    {task.blockedReason && (
                                        <p className="text-xs text-amber-900/90 dark:text-amber-100/90 whitespace-pre-wrap break-words">
                                            {task.blockedReason}
                                        </p>
                                    )}
                                    {task.blockedKind === 'awaiting_approval' && (
                                        <div className="flex items-center gap-2">
                                            <Button
                                                size="sm"
                                                variant="primary"
                                                disabled={busy}
                                                icon={<CheckmarkCircle02Icon size={14} strokeWidth={2} />}
                                                onClick={() => runAction(() => window.api.tasks.unblock(task.id, 'Approved'))}
                                            >
                                                {t('tasks.action.approve')}
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                disabled={busy}
                                                onClick={() => runAction(() => window.api.tasks.unblock(task.id, 'Denied'))}
                                            >
                                                {t('tasks.action.deny')}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5">
                                {(task.model || task.modelLabel || task.effort) && (
                                    <ModelBadge provider={task.provider} model={task.model} modelLabel={task.modelLabel} effort={task.effort} t={t} />
                                )}
                                {task.policy?.approvals && (
                                    <PermissionBadge value={task.policy.approvals} t={t} />
                                )}
                                {task.runAt && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300">
                                        <Clock01Icon size={11} strokeWidth={2} />
                                        {moment(task.runAt)} ({when(task.runAt)})
                                    </span>
                                )}
                                {labels.map(([k, v]) => (
                                    <span key={k} className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300">
                                        {v === 'true' ? k : `${k}=${v}`}
                                    </span>
                                ))}
                            </div>

                            {Array.isArray(task.needs) && task.needs.length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                        <Link01Icon size={12} strokeWidth={2} />
                                        {t('tasks.dependsOn')}
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {task.needs.map(depId => {
                                            const dep = tasksById.get(depId);
                                            const depMeta = TASK_STATUS_META[dep?.status] || TASK_STATUS_META.waiting;
                                            return (
                                                <button
                                                    key={depId}
                                                    type="button"
                                                    onClick={() => onSelectTask?.(depId)}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs
                                                        bg-gray-100 dark:bg-white/[0.05] hover:bg-gray-200 dark:hover:bg-white/[0.09]
                                                        text-gray-700 dark:text-gray-200 transition-colors"
                                                >
                                                    <span className={`w-1.5 h-1.5 rounded-full ${depMeta.dot}`} />
                                                    <span className="truncate max-w-[14rem]">{dep?.title || depId}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-400">{t('tasks.thread')}</h4>
                                {events.length === 0 ? (
                                    <div className="rounded-xl bg-gray-50 dark:bg-white/[0.03] px-3.5 py-3 text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words">
                                        {task.brief}
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-2">
                                        {events.map((ev) => (
                                            <div
                                                key={ev.seq}
                                                className={`rounded-xl px-3.5 py-2.5 border text-xs ${ev.kind === 'failed'
                                                    ? 'border-red-500/25 bg-red-500/[0.06] text-red-800 dark:text-red-200'
                                                    : ev.kind === 'completed'
                                                        ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-gray-800 dark:text-gray-100'
                                                        : ev.kind === 'blocked'
                                                            ? 'border-amber-500/25 bg-amber-500/[0.06] text-amber-900 dark:text-amber-100'
                                                            : 'border-gray-100 dark:border-white/[0.06] bg-gray-50/80 dark:bg-white/[0.03] text-gray-700 dark:text-gray-200'}`}
                                            >
                                                <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400 mb-1">
                                                    <span className="font-semibold text-gray-700 dark:text-gray-200">
                                                        {ev.authorName || (ev.author === 'user' ? 'You' : ev.author === 'agent' ? (owner?.name || 'Agent') : 'System')}
                                                    </span>
                                                    <span>{EVENT_LABEL[ev.kind] || ev.kind}</span>
                                                    <span className="ml-auto tabular-nums">{when(ev.at)}</span>
                                                </div>
                                                {ev.text && (
                                                    <p className="leading-relaxed whitespace-pre-wrap break-words">{ev.text}</p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <form onSubmit={handleReply} className="px-5 py-3 border-t border-gray-100 dark:border-neutral-800 flex items-center gap-2 shrink-0">
                            <input
                                type="text"
                                value={reply}
                                onChange={e => setReply(e.target.value)}
                                placeholder={task.status === 'blocked' ? t('tasks.replyUnblockPlaceholder') : t('tasks.replyPlaceholder')}
                                className="flex-1 h-9 px-3 rounded-xl text-xs bg-gray-100 dark:bg-white/[0.06]
                                    text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500
                                    outline-none focus:ring-2 focus:ring-gray-900/15 dark:focus:ring-white/20"
                            />
                            <Button type="submit" size="sm" variant="primary" disabled={busy || !reply.trim()}>
                                {task.status === 'blocked' ? t('tasks.action.answer') : t('tasks.action.send')}
                            </Button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}
