import { memo, useCallback, useState } from 'react';
import { Cancel01Icon, CheckListIcon, GitCompareIcon } from 'hugeicons-react';
import TodoList from './TodoList';
import GitChanges from './GitChanges';
import Tooltip from '../ui/Tooltip';
import { useT } from '../../i18n';

/**
 * The column on the right: the selected project's to-do list and its Git
 * changes, as two tabs. It follows the project in the sidebar, which follows
 * the chat in front. Which tab was last open is kept.
 */
const TAB_KEY = 'projectPanel.tab';

function readTab() {
    try {
        return localStorage.getItem(TAB_KEY) === 'changes' ? 'changes' : 'todos';
    } catch {
        return 'todos';
    }
}

function TabButton({ active, icon, label, count, onClick }) {
    return (
        <button
            type="button"
            role="tab"
            aria-selected={active}
            onClick={onClick}
            className={`h-7 px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors select-none
                ${active
                    ? 'bg-gray-900/[0.06] dark:bg-white/[0.08] text-gray-900 dark:text-white'
                    : 'text-gray-500 dark:text-neutral-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
        >
            {icon}
            {label}
            {count > 0 && <span className="tabular-nums opacity-60">{count}</span>}
        </button>
    );
}

function ProjectPanel({ agentId, projectName, onClose, onOpenSettings }) {
    const t = useT();
    const [tab, setTab] = useState(readTab);
    const [openTodos, setOpenTodos] = useState(0);

    const pick = useCallback((next) => {
        setTab(next);
        try { localStorage.setItem(TAB_KEY, next); } catch { /* no storage */ }
    }, []);

    return (
        <aside
            id="project-panel"
            aria-label={t('projectPanel.label', { name: projectName || '' })}
            className="w-80 shrink-0 flex flex-col min-h-0 border-l border-gray-900/[0.08] dark:border-white/[0.07]
                bg-white/40 dark:bg-white/[0.015]"
        >
            <div className="shrink-0 h-11 px-2 flex items-center gap-1 border-b border-gray-900/[0.08] dark:border-white/[0.07]">
                <div role="tablist" className="flex items-center gap-1 flex-1 min-w-0">
                    <TabButton
                        active={tab === 'todos'}
                        icon={<CheckListIcon size={14} strokeWidth={1.75} />}
                        label={t('projectPanel.todos')}
                        count={openTodos}
                        onClick={() => pick('todos')}
                    />
                    <TabButton
                        active={tab === 'changes'}
                        icon={<GitCompareIcon size={14} strokeWidth={1.75} />}
                        label={t('projectPanel.changes')}
                        onClick={() => pick('changes')}
                    />
                </div>
                <Tooltip label={t('projectPanel.close')} placement="bottom">
                    <button
                        type="button"
                        aria-label={t('projectPanel.close')}
                        onClick={onClose}
                        className="w-7 h-7 shrink-0 flex items-center justify-center rounded-lg transition-colors
                            text-gray-400 hover:text-gray-900 hover:bg-gray-900/[0.05]
                            dark:text-neutral-500 dark:hover:text-white dark:hover:bg-white/[0.07]"
                    >
                        <Cancel01Icon size={14} strokeWidth={2} />
                    </button>
                </Tooltip>
            </div>

            {/* Both stay mounted so switching tabs keeps what was typed; the
                Changes tab only reads git while it is the one shown. */}
            <div className={tab === 'todos' ? 'flex flex-col flex-1 min-h-0' : 'hidden'}>
                <TodoList agentId={agentId} onCount={setOpenTodos} />
            </div>
            <div className={tab === 'changes' ? 'flex flex-col flex-1 min-h-0' : 'hidden'}>
                <GitChanges agentId={agentId} active={tab === 'changes'} onOpenSettings={onOpenSettings} />
            </div>
        </aside>
    );
}

export default memo(ProjectPanel);
