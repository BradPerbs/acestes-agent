import { memo, useEffect, useMemo, useState } from 'react';
import {
    ArrowDown01Icon,
    ArrowUp01Icon,
    Cancel01Icon,
    Delete02Icon,
    Tick02Icon,
} from 'hugeicons-react';
import AgentMark from './AgentMark';
import GroupAvatar from './GroupAvatar';
import Button from '../ui/Button';
import { useT } from '../../i18n';

const MIN_MEMBERS = 2;
const MAX_MEMBERS = 12;

/**
 * Create or edit a multi-bot group chat.
 *
 * Member order matters: the first selected bot is the default lead that
 * answers general unaddressed messages when no specialist matches.
 */
function GroupModal({
    open = false,
    group = null,
    agents = [],
    onClose,
    onSave,
    onDelete = null,
}) {
    const t = useT();
    const isEditing = Boolean(group?.id);
    const [name, setName] = useState('');
    const [memberIds, setMemberIds] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        setError('');
        setSaving(false);
        if (group?.id) {
            setName(group.name || '');
            setMemberIds(Array.isArray(group.memberAgentIds) ? group.memberAgentIds.slice() : []);
        } else {
            setName('');
            setMemberIds(agents.slice(0, Math.min(2, agents.length)).map(a => a.id));
        }
    }, [open, group, agents]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (event) => {
            if (event.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const agentById = useMemo(() => new Map(agents.map(a => [a.id, a])), [agents]);
    const selectedMembers = useMemo(
        () => memberIds.map(id => agentById.get(id)).filter(Boolean),
        [memberIds, agentById],
    );

    if (!open) return null;

    const toggleMember = (agentId) => {
        setError('');
        setMemberIds((prev) => {
            if (prev.includes(agentId)) {
                return prev.filter(id => id !== agentId);
            }
            if (prev.length >= MAX_MEMBERS) {
                setError(`A group can have at most ${MAX_MEMBERS} bots.`);
                return prev;
            }
            return [...prev, agentId];
        });
    };

    const moveMember = (agentId, delta) => {
        setMemberIds((prev) => {
            const idx = prev.indexOf(agentId);
            const nextIdx = idx + delta;
            if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
            const copy = prev.slice();
            [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
            return copy;
        });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving) return;
        if (memberIds.length < MIN_MEMBERS) {
            setError(t('groups.minMembers', { count: MIN_MEMBERS }));
            return;
        }
        const defaultName = selectedMembers.slice(0, 3).map(m => m.name).join(', ');
        const finalName = name.trim() || defaultName || 'Group chat';
        setSaving(true);
        setError('');
        try {
            const res = await onSave?.({
                ...(group?.id ? { id: group.id } : {}),
                name: finalName,
                memberAgentIds: memberIds,
            });
            if (res?.error) {
                setError(res.error);
                setSaving(false);
                return;
            }
            onClose?.();
        } catch (err) {
            setError(err?.message || 'Could not save group.');
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!group?.id || !onDelete || saving) return;
        setSaving(true);
        try {
            await onDelete(group.id);
            onClose?.();
        } catch (err) {
            setError(err?.message || 'Could not delete group.');
            setSaving(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose?.();
            }}
        >
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-md rounded-2xl overflow-hidden
                    bg-white dark:bg-surface-raised
                    border border-gray-200 dark:border-surface-control
                    shadow-2xl shadow-black/20 dark:shadow-black/60"
            >
                <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200/80 dark:border-white/[0.08]">
                    <div className="flex items-center gap-3 min-w-0">
                        <GroupAvatar members={selectedMembers} size={34} />
                        <div className="min-w-0">
                            <h2 className="text-[15px] font-semibold text-gray-900 dark:text-white truncate">
                                {isEditing ? t('groups.editTitle') : t('groups.newTitle')}
                            </h2>
                            <p className="text-[12px] text-gray-500 dark:text-neutral-400">
                                {t('groups.subtitle')}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('common.close')}
                        className="w-7 h-7 rounded-full flex items-center justify-center
                            text-gray-400 hover:text-gray-900 hover:bg-gray-100
                            dark:hover:text-white dark:hover:bg-white/[0.08] transition-colors"
                    >
                        <Cancel01Icon size={14} strokeWidth={2} />
                    </button>
                </div>

                <div className="px-5 py-4 space-y-4">
                    <div>
                        <label className="block text-[12px] font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                            {t('groups.nameLabel')}
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t('groups.namePlaceholder')}
                            maxLength={80}
                            autoFocus
                            className="w-full h-9 px-3 rounded-lg text-[13px]
                                bg-gray-50 dark:bg-surface-control/60
                                border border-gray-200 dark:border-white/[0.1]
                                text-gray-900 dark:text-white
                                placeholder:text-gray-400 dark:placeholder:text-neutral-500
                                focus:outline-none focus:ring-2 focus:ring-gray-900/15 dark:focus:ring-white/20"
                        />
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[12px] font-medium text-gray-700 dark:text-gray-300">
                                {t('groups.membersLabel')} ({memberIds.length})
                            </label>
                            <span className="text-[11px] text-gray-500 dark:text-neutral-400">
                                {t('groups.leadHint')}
                            </span>
                        </div>

                        {agents.length < MIN_MEMBERS ? (
                            <p className="text-[12.5px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 rounded-xl px-3 py-2.5">
                                {t('groups.needMoreBots')}
                            </p>
                        ) : (
                            <div className="max-h-64 overflow-y-auto space-y-1 pr-0.5">
                                {agents.map((agent) => {
                                    const orderIndex = memberIds.indexOf(agent.id);
                                    const selected = orderIndex >= 0;
                                    return (
                                        <div
                                            key={agent.id}
                                            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl border transition-colors ${
                                                selected
                                                    ? 'border-gray-900/20 bg-gray-900/[0.04] dark:border-white/20 dark:bg-white/[0.06]'
                                                    : 'border-transparent hover:bg-gray-50 dark:hover:bg-white/[0.03]'
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => toggleMember(agent.id)}
                                                className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                                            >
                                                <span
                                                    className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                                                        selected
                                                            ? 'bg-gray-900 border-gray-900 text-white dark:bg-white dark:border-white dark:text-black'
                                                            : 'border-gray-300 dark:border-white/25'
                                                    }`}
                                                >
                                                    {selected && <Tick02Icon size={11} strokeWidth={2.5} />}
                                                </span>
                                                <AgentMark size={26} look={agent} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="text-[13px] font-medium text-gray-900 dark:text-white truncate">
                                                            {agent.name}
                                                        </span>
                                                        {orderIndex === 0 && (
                                                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-gray-200/80 dark:bg-white/10 text-gray-700 dark:text-gray-200">
                                                                {t('groups.leadBadge')}
                                                            </span>
                                                        )}
                                                    </span>
                                                    {agent.description && (
                                                        <span className="block text-[11px] text-gray-500 dark:text-neutral-400 truncate">
                                                            {agent.description}
                                                        </span>
                                                    )}
                                                </span>
                                            </button>

                                            {selected && memberIds.length > 1 && (
                                                <div className="flex items-center gap-0.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        disabled={orderIndex === 0}
                                                        onClick={() => moveMember(agent.id, -1)}
                                                        title={t('groups.moveUp')}
                                                        className="w-6 h-6 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-200/70 dark:hover:text-white dark:hover:bg-white/10 disabled:opacity-30"
                                                    >
                                                        <ArrowUp01Icon size={12} strokeWidth={2} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={orderIndex === memberIds.length - 1}
                                                        onClick={() => moveMember(agent.id, 1)}
                                                        title={t('groups.moveDown')}
                                                        className="w-6 h-6 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-200/70 dark:hover:text-white dark:hover:bg-white/10 disabled:opacity-30"
                                                    >
                                                        <ArrowDown01Icon size={12} strokeWidth={2} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {error && (
                        <p className="text-[12px] text-red-600 dark:text-red-400">{error}</p>
                    )}
                </div>

                <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-gray-200/80 dark:border-white/[0.08] bg-gray-50/70 dark:bg-white/[0.02]">
                    {isEditing && onDelete ? (
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12.5px] font-medium
                                text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                            <Delete02Icon size={14} strokeWidth={1.85} />
                            {t('groups.delete')}
                        </button>
                    ) : <span />}

                    <div className="flex items-center gap-2">
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={saving || memberIds.length < MIN_MEMBERS}
                        >
                            {isEditing ? t('common.save') : t('groups.create')}
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}

export default memo(GroupModal);
