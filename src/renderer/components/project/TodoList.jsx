import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckmarkCircle02Icon, CircleIcon, Delete02Icon } from 'hugeicons-react';
import { useT } from '../../i18n';

/**
 * One project's to-do list: a line to add to, the open items, then the done
 * ones under them, struck through. Click the circle to tick; double-click
 * the text to reword it (Enter keeps it, Escape leaves it). Every change goes
 * to main, which answers with the whole list, so what is drawn is what is
 * stored.
 */
function TodoItem({ item, onToggle, onRename, onRemove }) {
    const t = useT();
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(item.text);
    const fieldRef = useRef(null);

    useEffect(() => {
        if (editing) {
            fieldRef.current?.focus();
            fieldRef.current?.select();
        }
    }, [editing]);

    const finish = (keep) => {
        setEditing(false);
        if (keep && draft.trim() && draft.trim() !== item.text) onRename(draft);
        else setDraft(item.text);
    };

    return (
        <li className="group/todo flex items-start gap-2 px-2 py-1.5 rounded-lg
            hover:bg-gray-900/[0.04] dark:hover:bg-white/[0.04]">
            <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={item.done ? t('todos.markOpen') : t('todos.markDone')}
                onClick={onToggle}
                className={`mt-px shrink-0 transition-colors ${item.done
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-gray-400 dark:text-neutral-500 hover:text-gray-700 dark:hover:text-gray-200'}`}
            >
                {item.done
                    ? <CheckmarkCircle02Icon size={16} strokeWidth={2} />
                    : <CircleIcon size={16} strokeWidth={1.75} />}
            </button>

            {editing ? (
                <input
                    ref={fieldRef}
                    value={draft}
                    onChange={event => setDraft(event.target.value)}
                    onBlur={() => finish(true)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') finish(true);
                        else if (event.key === 'Escape') finish(false);
                    }}
                    className="min-w-0 flex-1 bg-transparent outline-none text-[13px] leading-5
                        text-gray-900 dark:text-white"
                />
            ) : (
                <span
                    onDoubleClick={() => setEditing(true)}
                    title={t('todos.editHint')}
                    className={`min-w-0 flex-1 text-[13px] leading-5 break-words select-text ${item.done
                        ? 'line-through text-gray-400 dark:text-neutral-500'
                        : 'text-gray-800 dark:text-gray-200'}`}
                >
                    {item.text}
                </span>
            )}

            <button
                type="button"
                aria-label={t('todos.remove')}
                onClick={onRemove}
                className="shrink-0 mt-px opacity-0 group-hover/todo:opacity-100 focus-visible:opacity-100
                    transition-opacity text-gray-400 hover:text-red-600 dark:text-neutral-500 dark:hover:text-red-400"
            >
                <Delete02Icon size={14} strokeWidth={1.75} />
            </button>
        </li>
    );
}

export default function TodoList({ agentId, onCount }) {
    const t = useT();
    const [items, setItems] = useState([]);
    const [text, setText] = useState('');
    const agentRef = useRef(agentId);
    agentRef.current = agentId;

    /** Take main's answer, unless the project changed while it was on its way. */
    const take = useCallback((forAgent) => (list) => {
        if (agentRef.current === forAgent) setItems(Array.isArray(list) ? list : []);
    }, []);

    useEffect(() => {
        setItems([]);
        if (!agentId) return;
        window.api.todos.list(agentId).then(take(agentId)).catch(() => {});
    }, [agentId, take]);

    const open = items.filter(item => !item.done);
    const done = items.filter(item => item.done);

    useEffect(() => {
        onCount?.(open.length);
    }, [open.length, onCount]);

    const add = () => {
        if (!text.trim() || !agentId) return;
        window.api.todos.add(agentId, text).then(take(agentId)).catch(() => {});
        setText('');
    };

    const itemProps = item => ({
        item,
        onToggle: () => window.api.todos.update(agentId, item.id, { done: !item.done }).then(take(agentId)),
        onRename: value => window.api.todos.update(agentId, item.id, { text: value }).then(take(agentId)),
        onRemove: () => window.api.todos.remove(agentId, item.id).then(take(agentId)),
    });

    return (
        <div className="flex flex-col min-h-0 flex-1">
            <div className="px-3 pt-3 pb-2">
                <input
                    value={text}
                    onChange={event => setText(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') add(); }}
                    placeholder={t('todos.addPlaceholder')}
                    aria-label={t('todos.addPlaceholder')}
                    className="w-full h-8 px-2.5 rounded-lg text-[13px] outline-none transition-colors
                        bg-gray-900/[0.04] dark:bg-white/[0.05]
                        border border-transparent focus:border-gray-300 dark:focus:border-neutral-600
                        text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500"
                />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-1.5 pb-3">
                {items.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-gray-500 dark:text-neutral-500">{t('todos.empty')}</p>
                ) : (
                    <>
                        <ul className="flex flex-col">{open.map(item => <TodoItem key={item.id} {...itemProps(item)} />)}</ul>
                        {done.length > 0 && (
                            <>
                                <div className="mt-2 mb-1 px-2 flex items-center justify-between
                                    text-[11px] font-medium text-gray-500 dark:text-neutral-500 select-none">
                                    <span>{t('todos.doneHeading', { count: done.length })}</span>
                                    <button
                                        type="button"
                                        onClick={() => window.api.todos.clearDone(agentId).then(take(agentId))}
                                        className="hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
                                    >
                                        {t('todos.clearDone')}
                                    </button>
                                </div>
                                <ul className="flex flex-col">{done.map(item => <TodoItem key={item.id} {...itemProps(item)} />)}</ul>
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
