import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown01Icon, GitBranchIcon, Refresh01Icon } from 'hugeicons-react';
import DiffView from '../assistant/DiffView';
import Tooltip from '../ui/Tooltip';
import { useT } from '../../i18n';

/**
 * The project's Git changes: which repository (when its folders hold more
 * than one), the branch and how far it is ahead of or behind its upstream,
 * every changed file with a box to leave it out of the commit, its diff on
 * click, and then a message, Commit and Push.
 *
 * Every file is in the next commit unless its box is cleared, new ones
 * included: what is left out is remembered by path, so a file that appears
 * after the list was read is in by default. Read again when the panel opens,
 * when the window comes back into focus, after the agent has done something
 * (debounced: a turn is many events), and after a commit or a push.
 */

/** One status letter for a file, and its colour. */
function badgeOf(file) {
    if (file.conflicted) return { letter: '!', tone: 'text-red-600 dark:text-red-400' };
    if (file.untracked) return { letter: 'U', tone: 'text-emerald-600 dark:text-emerald-400' };
    const code = file.worktree !== '.' ? file.worktree : file.index;
    if (code === 'A') return { letter: 'A', tone: 'text-emerald-600 dark:text-emerald-400' };
    if (code === 'D') return { letter: 'D', tone: 'text-red-600 dark:text-red-400' };
    if (code === 'R' || file.origPath) return { letter: 'R', tone: 'text-sky-600 dark:text-sky-400' };
    return { letter: 'M', tone: 'text-amber-600 dark:text-amber-400' };
}

function splitPath(full) {
    const at = full.lastIndexOf('/');
    return at >= 0 ? { folder: full.slice(0, at + 1), name: full.slice(at + 1) } : { folder: '', name: full };
}

const BUTTON = `h-7 px-3 rounded-lg text-xs font-medium transition-colors select-none
    disabled:opacity-50 disabled:cursor-default`;

function FileRow({ file, included, expanded, diff, onInclude, onToggle }) {
    const t = useT();
    const { folder, name } = splitPath(file.path);
    const badge = badgeOf(file);
    return (
        <li>
            <div className="group/file flex items-center gap-2 pl-2 pr-2.5 h-8 rounded-lg
                hover:bg-gray-900/[0.04] dark:hover:bg-white/[0.04]">
                <input
                    type="checkbox"
                    checked={included}
                    onChange={event => onInclude(event.target.checked)}
                    aria-label={t('git.includeFile', { name })}
                    className="shrink-0 accent-gray-900 dark:accent-white"
                />
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={expanded}
                    title={file.origPath ? `${file.origPath} → ${file.path}` : file.path}
                    className="min-w-0 flex-1 flex items-baseline gap-1.5 text-left text-xs"
                >
                    <span className="shrink-0 font-medium text-gray-900 dark:text-white truncate max-w-[70%]">{name}</span>
                    <span className="min-w-0 truncate text-[11px] text-gray-500 dark:text-neutral-500">{folder}</span>
                </button>
                <span className={`shrink-0 w-3 text-center font-jetbrains text-[11px] font-semibold ${badge.tone}`}>
                    {badge.letter}
                </span>
            </div>
            {expanded && (
                <div className="mx-2 mb-1.5 rounded-lg overflow-hidden border border-black/[0.06] dark:border-white/[0.06]
                    bg-gray-50/60 dark:bg-black/20">
                    {!diff ? (
                        <p className="px-2.5 py-2 text-[11px] text-gray-500 dark:text-gray-400">{t('git.loadingDiff')}</p>
                    ) : diff.error ? (
                        <p className="px-2.5 py-2 text-[11px] text-red-600 dark:text-red-400">{diff.error}</p>
                    ) : diff.binary && diff.hunks.length === 0 ? (
                        <p className="px-2.5 py-2 text-[11px] text-gray-500 dark:text-gray-400">{t('git.binary')}</p>
                    ) : diff.hunks.length === 0 && !diff.tooLarge ? (
                        <p className="px-2.5 py-2 text-[11px] text-gray-500 dark:text-gray-400">{t('git.noTextChange')}</p>
                    ) : (
                        <DiffView diff={diff} path={file.path} header={false} />
                    )}
                </div>
            )}
        </li>
    );
}

export default function GitChanges({ agentId, active, onOpenSettings }) {
    const t = useT();
    const [repos, setRepos] = useState(null);
    const [repo, setRepo] = useState('');
    const [state, setState] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState('');
    const [excluded, setExcluded] = useState(() => new Set());
    const [expanded, setExpanded] = useState(() => new Set());
    const [diffs, setDiffs] = useState({});
    const [message, setMessage] = useState('');
    const agentRef = useRef(agentId);
    agentRef.current = agentId;

    // The project's repositories, again whenever the project changes.
    useEffect(() => {
        setRepos(null);
        setRepo('');
        setState(null);
        setError('');
        setNotice('');
        setExcluded(new Set());
        setExpanded(new Set());
        setDiffs({});
        setMessage('');
        if (!agentId) return;
        window.api.git.repos(agentId).then((list) => {
            if (agentRef.current !== agentId) return;
            const found = Array.isArray(list) ? list : [];
            setRepos(found);
            setRepo(found[0]?.path || '');
        }).catch((failure) => {
            if (agentRef.current !== agentId) return;
            setRepos([]);
            setError(failure.message);
        });
    }, [agentId]);

    const refresh = useCallback(async () => {
        if (!agentId || !repo) return;
        setLoading(true);
        try {
            const answer = await window.api.git.status(agentId, repo);
            if (agentRef.current !== agentId) return;
            setState(answer);
            setError('');
            // Diffs already open are read again: the file may have moved on.
            setDiffs({});
        } catch (failure) {
            if (agentRef.current === agentId) setError(failure.message);
        } finally {
            setLoading(false);
        }
    }, [agentId, repo]);

    useEffect(() => {
        if (active) refresh();
    }, [active, refresh]);

    // Back in the window, or the agent at work: read it again, while shown.
    useEffect(() => {
        if (!active) return undefined;
        let timer = null;
        const later = () => {
            clearTimeout(timer);
            timer = setTimeout(refresh, 1500);
        };
        const off = window.api.ai.onEvent(later);
        window.addEventListener('focus', refresh);
        return () => {
            clearTimeout(timer);
            off?.();
            window.removeEventListener('focus', refresh);
        };
    }, [active, refresh]);

    const files = state?.files || [];

    // The open diffs, read as they are opened (and again after a refresh).
    useEffect(() => {
        for (const file of files) {
            // `null` is a read under way: present, so not asked for twice.
            if (!expanded.has(file.path) || file.path in diffs) continue;
            setDiffs(current => ({ ...current, [file.path]: null }));
            window.api.git.diff(agentId, repo, file.path, file.untracked)
                .then(diff => setDiffs(current => ({ ...current, [file.path]: diff })))
                .catch(failure => setDiffs(current => ({ ...current, [file.path]: { error: failure.message } })));
        }
    }, [files, expanded, diffs, agentId, repo]);

    const picked = useMemo(() => files.filter(file => !excluded.has(file.path)), [files, excluded]);
    const allIn = files.length > 0 && picked.length === files.length;

    const include = (filePath, yes) => setExcluded((current) => {
        const next = new Set(current);
        if (yes) next.delete(filePath);
        else next.add(filePath);
        return next;
    });

    const toggleAll = () => setExcluded(allIn ? new Set(files.map(file => file.path)) : new Set());

    const toggleDiff = filePath => setExpanded((current) => {
        const next = new Set(current);
        if (next.has(filePath)) next.delete(filePath);
        else next.add(filePath);
        return next;
    });

    const commit = async () => {
        if (!message.trim() || picked.length === 0 || busy) return;
        setBusy('commit');
        setError('');
        setNotice('');
        try {
            // Both sides of a rename, so the old path's removal is committed too.
            const paths = picked.flatMap(file => (file.origPath ? [file.path, file.origPath] : [file.path]));
            const result = await window.api.git.commit(agentId, repo, message, paths);
            setMessage('');
            setExcluded(new Set());
            setExpanded(new Set());
            setNotice(t('git.committed', { summary: result.summary }));
        } catch (failure) {
            setError(failure.message);
        } finally {
            setBusy('');
            refresh();
        }
    };

    const push = async () => {
        if (busy) return;
        setBusy('push');
        setError('');
        setNotice('');
        try {
            await window.api.git.push(agentId, repo);
            setNotice(t('git.pushed'));
        } catch (failure) {
            setError(failure.message);
        } finally {
            setBusy('');
            refresh();
        }
    };

    if (repos === null) {
        return <p className="px-4 py-3 text-xs text-gray-500 dark:text-neutral-500">{t('git.looking')}</p>;
    }
    if (repos.length === 0) {
        return (
            <div className="px-4 py-3 text-xs leading-relaxed text-gray-500 dark:text-neutral-500">
                <p>{error || t('git.noRepo')}</p>
                {onOpenSettings && (
                    <button
                        type="button"
                        onClick={onOpenSettings}
                        className="mt-2 font-medium text-gray-900 dark:text-white hover:underline"
                    >
                        {t('git.openFolders')}
                    </button>
                )}
            </div>
        );
    }

    const branch = state?.branch;
    const canPush = Boolean(state?.hasRemote && branch?.head && branch.head !== '(detached)'
        && (branch.ahead > 0 || !branch.upstream));

    return (
        <div className="flex flex-col min-h-0 flex-1">
            {/* Which repository, and where its branch stands. */}
            <div className="px-3 pt-3 pb-2 flex flex-col gap-2">
                {repos.length > 1 && (
                    <div className="relative">
                        <select
                            value={repo}
                            onChange={(event) => {
                                setRepo(event.target.value);
                                setState(null);
                                setExcluded(new Set());
                                setExpanded(new Set());
                                setDiffs({});
                            }}
                            aria-label={t('git.repository')}
                            className="w-full h-8 pl-2.5 pr-7 rounded-lg appearance-none text-xs outline-none
                                bg-gray-900/[0.04] dark:bg-white/[0.05] text-gray-900 dark:text-white"
                        >
                            {repos.map(entry => <option key={entry.path} value={entry.path}>{entry.name}</option>)}
                        </select>
                        <ArrowDown01Icon size={12} strokeWidth={2}
                            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    </div>
                )}
                <div className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 min-w-0">
                    <GitBranchIcon size={14} strokeWidth={1.75} className="shrink-0" />
                    <span className="font-medium truncate" title={repo}>
                        {branch?.head || '—'}
                    </span>
                    {branch?.upstream && (branch.ahead > 0 || branch.behind > 0) && (
                        <span className="shrink-0 tabular-nums text-[11px] text-gray-500 dark:text-neutral-500"
                            title={t('git.aheadBehind', { ahead: branch.ahead, behind: branch.behind, upstream: branch.upstream })}>
                            {branch.ahead > 0 && `↑${branch.ahead}`}{branch.ahead > 0 && branch.behind > 0 && ' '}{branch.behind > 0 && `↓${branch.behind}`}
                        </span>
                    )}
                    <span className="flex-1" />
                    <Tooltip label={t('git.refresh')} placement="bottom">
                        <button
                            type="button"
                            aria-label={t('git.refresh')}
                            onClick={refresh}
                            className="w-6 h-6 shrink-0 flex items-center justify-center rounded-md transition-colors
                                text-gray-400 hover:text-gray-900 hover:bg-gray-900/[0.05]
                                dark:text-neutral-500 dark:hover:text-white dark:hover:bg-white/[0.07]"
                        >
                            <Refresh01Icon size={13} strokeWidth={2} className={loading ? 'animate-spin' : ''} />
                        </button>
                    </Tooltip>
                </div>
            </div>

            {/* The changed files. */}
            <div className="flex-1 min-h-0 overflow-y-auto px-1.5">
                {files.length === 0 ? (
                    <p className="px-2 py-1 text-xs text-gray-500 dark:text-neutral-500">
                        {state ? t('git.clean') : t('git.reading')}
                    </p>
                ) : (
                    <>
                        <div className="px-2 pb-1 flex items-center gap-2 text-[11px] font-medium
                            text-gray-500 dark:text-neutral-500 select-none">
                            <input
                                type="checkbox"
                                checked={allIn}
                                ref={(box) => { if (box) box.indeterminate = picked.length > 0 && !allIn; }}
                                onChange={toggleAll}
                                aria-label={t('git.includeAll')}
                                className="accent-gray-900 dark:accent-white"
                            />
                            <span>{t('git.changes', { count: files.length })}</span>
                        </div>
                        <ul>
                            {files.map(file => (
                                <FileRow
                                    key={file.path}
                                    file={file}
                                    included={!excluded.has(file.path)}
                                    expanded={expanded.has(file.path)}
                                    diff={diffs[file.path]}
                                    onInclude={yes => include(file.path, yes)}
                                    onToggle={() => toggleDiff(file.path)}
                                />
                            ))}
                        </ul>
                        {state?.truncated && (
                            <p className="px-2 py-1 text-[11px] text-gray-500 dark:text-neutral-500">{t('git.truncated')}</p>
                        )}
                    </>
                )}
            </div>

            {/* The commit, and the push. */}
            <div className="shrink-0 p-3 flex flex-col gap-2 border-t border-gray-900/[0.08] dark:border-white/[0.08]">
                {error && <p className="text-[11px] leading-snug text-red-600 dark:text-red-400 whitespace-pre-wrap break-words max-h-24 overflow-y-auto">{error}</p>}
                {notice && !error && <p className="text-[11px] leading-snug text-emerald-700 dark:text-emerald-400 break-words">{notice}</p>}
                <textarea
                    value={message}
                    onChange={event => setMessage(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault();
                            commit();
                        }
                    }}
                    rows={2}
                    placeholder={t('git.messagePlaceholder')}
                    aria-label={t('git.messagePlaceholder')}
                    className="w-full px-2.5 py-1.5 rounded-lg resize-none text-xs leading-5 outline-none transition-colors
                        bg-gray-900/[0.04] dark:bg-white/[0.05]
                        border border-transparent focus:border-gray-300 dark:focus:border-neutral-600
                        text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-neutral-500"
                />
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={commit}
                        disabled={!message.trim() || picked.length === 0 || Boolean(busy)}
                        className={`${BUTTON} flex-1 bg-gray-900 text-white hover:opacity-90
                            dark:bg-white dark:text-black`}
                    >
                        {busy === 'commit' ? t('git.committing') : t('git.commit', { count: picked.length })}
                    </button>
                    <button
                        type="button"
                        onClick={push}
                        disabled={!canPush || Boolean(busy)}
                        title={!state?.hasRemote ? t('git.noRemote') : undefined}
                        className={`${BUTTON} border border-gray-200 dark:border-white/[0.1]
                            text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/[0.08]`}
                    >
                        {busy === 'push'
                            ? t('git.pushing')
                            : branch?.ahead > 0 ? t('git.pushCount', { count: branch.ahead }) : t('git.push')}
                    </button>
                </div>
            </div>
        </div>
    );
}
