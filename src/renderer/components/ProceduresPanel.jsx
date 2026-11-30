import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
    ArrowRight01Icon,
    ArrowRight02Icon,
    Delete02Icon,
    Flowchart01Icon,
    SearchRemoveIcon,
    Undo02Icon,
} from 'hugeicons-react';
import ConfirmDialog from './ui/ConfirmDialog';
import EmptyFrame from './ui/EmptyFrame';
import { useT } from '../i18n';
import { toastOptions } from '../lib/toast';

/**
 * The maps the selected agent keeps of how apps go, as something a person
 * can read and prune.
 *
 * A map is a graph: steps, and the transitions between them, each saying
 * when it applies, how to do it and what to avoid. The agent's runtime writes
 * them after a turn at the computer, from what was done and what went wrong,
 * and the agent is shown the part around where it is as it works in that app
 * again. They are a kind of memory, so they show on the Memory page, as the
 * Procedures view beside rules, facts and events: where a wrong step is taken
 * out, the last change is undone, or a whole map is thrown away. A change the
 * agent's actions went worse under is taken back by itself, and listed with
 * why. See ai/procedures.js.
 */

/** Ages are minutes and hours, not dates. */
function when(t, timestamp) {
    const age = Date.now() - timestamp;
    if (!timestamp || age < 60_000) return t('monitor.justNow');
    const minutes = Math.floor(age / 60_000);
    if (minutes < 60) return t('monitor.minutesAgo', { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t('monitor.hoursAgo', { count: hours });
    return t('monitor.daysAgo', { count: Math.floor(hours / 24) });
}

const TYPE_DOT = {
    START: 'bg-gray-300 dark:bg-neutral-600',
    END: 'bg-gray-300 dark:bg-neutral-600',
    ACTION: 'bg-violet-500',
    STATE: 'bg-sky-500',
    CHECK: 'bg-amber-500',
};

const ROW_BUTTON = `w-8 h-8 rounded-lg flex items-center justify-center transition-colors
    text-gray-400 dark:text-neutral-500`;

/** What changed in a revision, in a few words: "3 steps and 4 transitions added". */
function countsLine(t, counts = {}) {
    return [
        counts.nodesAdded ? t('procedures.stepsAdded', { count: counts.nodesAdded }) : '',
        counts.edgesAdded ? t('procedures.transitionsAdded', { count: counts.edgesAdded }) : '',
        (counts.nodesChanged || 0) + (counts.edgesChanged || 0)
            ? t('procedures.rewritten', { count: (counts.nodesChanged || 0) + (counts.edgesChanged || 0) }) : '',
        (counts.nodesRemoved || 0) + Math.max(0, counts.edgesRemoved || 0)
            ? t('procedures.removed', { count: (counts.nodesRemoved || 0) + Math.max(0, counts.edgesRemoved || 0) }) : '',
    ].filter(Boolean).join(', ');
}

/** One transition, under the step it leads on from. */
function Transition({ edge, onDelete }) {
    const t = useT();
    const followed = edge.ok + edge.failed;
    return (
        <div className="group/edge flex items-start gap-2 pl-4 py-1.5">
            <ArrowRight02Icon size={14} strokeWidth={2} className="shrink-0 mt-[3px] text-gray-400 dark:text-neutral-500" />
            <div className="min-w-0 flex-1 text-[13px]">
                <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium text-gray-900 dark:text-white break-all">{edge.target}</span>
                    {edge.relation !== 'LEADS_TO' && (
                        <span className="text-[11px] text-gray-500 dark:text-neutral-400">{t(`procedures.relation.${edge.relation}`)}</span>
                    )}
                    {edge.condition && (
                        <span className="text-gray-500 dark:text-neutral-400 break-words">{t('procedures.when', { condition: edge.condition })}</span>
                    )}
                </p>
                {edge.guidance && <p className="mt-0.5 text-gray-700 dark:text-neutral-300 break-words">{edge.guidance}</p>}
                {edge.pitfalls && (
                    <p className="mt-0.5 text-gray-500 dark:text-neutral-400 break-words">
                        <span className="font-medium">{t('procedures.avoid')}</span> {edge.pitfalls}
                    </p>
                )}
                {followed > 0 && (
                    <p className={`mt-0.5 text-[11px] ${edge.unreliable
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-gray-400 dark:text-neutral-500'}`}
                    >
                        {edge.unreliable
                            ? t('procedures.unreliable', { failed: edge.failed, count: followed })
                            : t('procedures.followed', { count: followed, failed: edge.failed })}
                    </p>
                )}
            </div>
            <button
                type="button"
                aria-label={t('procedures.deleteTransition')}
                title={t('procedures.deleteTransition')}
                onClick={onDelete}
                className={`${ROW_BUTTON} shrink-0 opacity-0 group-hover/edge:opacity-100 focus:opacity-100
                    hover:bg-red-500/10 hover:text-red-500 dark:hover:text-red-400`}
            >
                <Delete02Icon size={15} strokeWidth={1.5} />
            </button>
        </div>
    );
}

/** One step and what leads on from it. */
function Step({ node, edges, onDeleteNode, onDeleteEdge }) {
    const t = useT();
    const fixed = node.type === 'START' || node.type === 'END';
    return (
        <div className="group/step py-2.5 border-t border-gray-100 dark:border-neutral-800 first:border-t-0">
            <div className="flex items-start gap-2">
                <span className={`shrink-0 mt-[7px] w-1.5 h-1.5 rounded-full ${TYPE_DOT[node.type] || TYPE_DOT.ACTION}`} />
                <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="font-medium text-gray-900 dark:text-white break-all">{node.id}</span>
                        {!fixed && (
                            <span className="text-[11px] text-gray-500 dark:text-neutral-400">{t(`procedures.type.${node.type}`)}</span>
                        )}
                    </p>
                    {!fixed && node.description && (
                        <p className="text-[13px] text-gray-600 dark:text-neutral-300 break-words">{node.description}</p>
                    )}
                    {node.cues.length > 0 && (
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-neutral-400">
                            <span>{t('procedures.cues')}</span>
                            {node.cues.map(cue => (
                                <span key={cue} className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-neutral-800 font-mono">{cue}</span>
                            ))}
                        </p>
                    )}
                </div>
                {!fixed && (
                    <button
                        type="button"
                        aria-label={t('procedures.deleteStep')}
                        title={t('procedures.deleteStep')}
                        onClick={onDeleteNode}
                        className={`${ROW_BUTTON} shrink-0 opacity-0 group-hover/step:opacity-100 focus:opacity-100
                            hover:bg-red-500/10 hover:text-red-500 dark:hover:text-red-400`}
                    >
                        <Delete02Icon size={15} strokeWidth={1.5} />
                    </button>
                )}
            </div>
            {edges.map(edge => (
                <Transition
                    key={`${edge.source}>${edge.relation}>${edge.target}`}
                    edge={edge}
                    onDelete={() => onDeleteEdge(edge)}
                />
            ))}
        </div>
    );
}

/** One app's map: a line when closed, its steps and its history when open. */
function MapCard({ graph, open, onToggle, onEdit, onUndo, onRemove }) {
    const t = useT();
    const steps = graph.nodes.length - 2;
    const bySource = useMemo(() => {
        const out = new Map();
        for (const edge of graph.edges) {
            if (!out.has(edge.source)) out.set(edge.source, []);
            out.get(edge.source).push(edge);
        }
        return out;
    }, [graph.edges]);
    // End says nothing by itself; it is named by the transitions that reach it.
    const shown = graph.nodes.filter(node => node.type !== 'END');
    const undoable = graph.revisions.some(revision => !revision.takenBack);
    const history = [
        ...graph.revisions.map(revision => ({ ...revision, entry: 'revision' })),
        ...graph.rejected.filter(item => item.kind === 'structure').map(item => ({ ...item, entry: 'rejected' })),
    ].sort((a, b) => b.at - a.at).slice(0, 8);

    return (
        <div className="rounded-xl bg-white dark:bg-neutral-800/50 border border-gray-200 dark:border-neutral-800">
            <div className="group/row flex items-center gap-3 px-4 py-3">
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={open}
                    className="min-w-0 flex-1 flex items-start gap-2 text-left"
                >
                    <ArrowRight01Icon
                        size={15}
                        strokeWidth={2.5}
                        className={`shrink-0 mt-[3px] text-gray-400 transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
                    />
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-900 dark:text-white truncate">{graph.title}</span>
                        {graph.about && (
                            <span className="block text-[13px] text-gray-600 dark:text-neutral-300 break-words">{graph.about}</span>
                        )}
                        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-gray-500 dark:text-neutral-400">
                            <span>{t('procedures.steps', { count: steps })}</span>
                            <span>·</span>
                            <span>{t('procedures.transitions', { count: graph.edges.length })}</span>
                            <span>·</span>
                            <span>{when(t, graph.updatedAt)}</span>
                            {graph.trial && (
                                <>
                                    <span>·</span>
                                    <span className="text-sky-600 dark:text-sky-400">
                                        {t('procedures.onTrial', { done: graph.trial.ok + graph.trial.failed, needed: graph.trial.needed })}
                                    </span>
                                </>
                            )}
                        </span>
                    </span>
                </button>
                <div className="shrink-0 flex items-center gap-1 opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 transition-opacity">
                    {undoable && (
                        <button
                            type="button"
                            aria-label={t('procedures.undo')}
                            title={t('procedures.undo')}
                            onClick={onUndo}
                            className={`${ROW_BUTTON} hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-surface-control dark:hover:text-white`}
                        >
                            <Undo02Icon size={15} strokeWidth={1.5} />
                        </button>
                    )}
                    <button
                        type="button"
                        aria-label={t('procedures.deleteMap')}
                        title={t('procedures.deleteMap')}
                        onClick={onRemove}
                        className={`${ROW_BUTTON} hover:bg-red-500/10 hover:text-red-500 dark:hover:text-red-400`}
                    >
                        <Delete02Icon size={15} strokeWidth={1.5} />
                    </button>
                </div>
            </div>

            {open && (
                <div className="px-4 pb-3 border-t border-gray-100 dark:border-neutral-800">
                    {shown.map(node => (
                        <Step
                            key={node.id}
                            node={node}
                            edges={bySource.get(node.id) || []}
                            onDeleteNode={() => onEdit({ delete_nodes: [node.id] })}
                            // Every transition between the two goes with a
                            // deletion, so the others of the pair are added back.
                            onDeleteEdge={edge => onEdit({
                                delete_edges: [{ source: edge.source, target: edge.target }],
                                add_edges: graph.edges
                                    .filter(other => other.source === edge.source && other.target === edge.target && other.relation !== edge.relation)
                                    .map(other => ({
                                        source: other.source,
                                        target: other.target,
                                        relation: other.relation,
                                        condition: other.condition,
                                        guidance: other.guidance,
                                        pitfalls: other.pitfalls,
                                    })),
                            })}
                        />
                    ))}

                    {history.length > 0 && (
                        <div className="mt-1 pt-2.5 border-t border-gray-100 dark:border-neutral-800">
                            <p className="text-[11px] font-medium text-gray-500 dark:text-neutral-400">{t('procedures.history')}</p>
                            {history.map((item, index) => (
                                <p
                                    key={`${item.entry}-${item.id || item.at}-${index}`}
                                    className="mt-1 text-[12px] text-gray-500 dark:text-neutral-400 break-words"
                                >
                                    <span className="text-gray-700 dark:text-neutral-200">{t(`procedures.by.${item.by}`)}</span>
                                    {' · '}
                                    {when(t, item.at)}
                                    {' · '}
                                    {item.entry === 'rejected'
                                        ? <span className="text-amber-600 dark:text-amber-400">{t('procedures.refused', { why: item.why })}</span>
                                        : item.takenBack
                                            ? <span className="text-amber-600 dark:text-amber-400">{item.takenBack}</span>
                                            : (countsLine(t, item.counts) || item.reason)}
                                </p>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * The selected agent's maps, read now and again whenever one changes: the
 * refiner after a turn, the agent in one, or the gate taking a change back.
 * The Memory page holds this, since its header counts them.
 */
export function useProcedures(agentId = '') {
    const [graphs, setGraphs] = useState([]);

    const refresh = useCallback(async () => {
        if (!agentId) return;
        try {
            setGraphs((await window.api.procedures.list(agentId)) || []);
        } catch {
            // The list just shows what it had.
        }
    }, [agentId]);

    useEffect(() => {
        setGraphs([]);
        refresh();
        const off = window.api.procedures.onChange?.((change) => {
            if (!change?.agentId || change.agentId === agentId) refresh();
        });
        return () => off?.();
    }, [refresh, agentId]);

    return { graphs, refresh };
}

/**
 * The maps as a list, for the Memory page's Procedures view: `query` is what
 * the page's search field holds, matched against the app, its steps and what
 * the transitions say.
 */
function ProceduresPanel({ agentId = '', graphs = [], refresh = () => {}, query = '' }) {
    const t = useT();
    const [open, setOpen] = useState(() => new Set());
    const [confirming, setConfirming] = useState(null);

    const needle = query.trim().toLowerCase();
    const visible = useMemo(() => {
        if (!needle) return graphs;
        const has = text => String(text || '').toLowerCase().includes(needle);
        return graphs.filter(graph => has(graph.title) || has(graph.app) || has(graph.about)
            || graph.nodes.some(node => has(node.id) || has(node.description))
            || graph.edges.some(edge => has(edge.guidance) || has(edge.pitfalls) || has(edge.condition)));
    }, [graphs, needle]);

    const toggle = useCallback((id) => {
        setOpen((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const edit = useCallback(async (graph, edits) => {
        const result = await window.api.procedures.edit(agentId, graph.app, edits);
        refresh();
        if (result?.applied) return;
        if (result?.diagnostics?.length) toast.error(result.diagnostics.join(' '), toastOptions());
    }, [agentId, refresh]);

    const undo = useCallback(async (graph) => {
        const result = await window.api.procedures.undo(agentId, graph.app);
        refresh();
        if (result?.undone) toast.success(t('procedures.undone'), toastOptions({ duration: 2400 }));
    }, [agentId, refresh, t]);

    const confirmRemove = useCallback((graph) => {
        setConfirming({
            title: t('procedures.deleteMapTitle', { name: graph.title }),
            message: t('procedures.deleteMapMessage'),
            confirmLabel: t('common.delete'),
            onConfirm: async () => {
                setConfirming(null);
                await window.api.procedures.remove(agentId, graph.app);
                refresh();
            },
        });
    }, [agentId, refresh, t]);

    return (
        <>
            {visible.length === 0 ? (
                <EmptyFrame
                    icon={needle
                        ? <SearchRemoveIcon size={28} strokeWidth={1.5} />
                        : <Flowchart01Icon size={28} strokeWidth={1.5} />}
                    title={needle ? t('common.noMatchesTitle') : t('procedures.empty')}
                    note={needle ? `“${query.trim()}”` : t('procedures.emptyNote')}
                />
            ) : (
                <div className="flex flex-col gap-2" id="procedures-list">
                    {visible.map(graph => (
                        <MapCard
                            key={graph.id}
                            graph={graph}
                            open={open.has(graph.id)}
                            onToggle={() => toggle(graph.id)}
                            onEdit={edits => edit(graph, edits)}
                            onUndo={() => undo(graph)}
                            onRemove={() => confirmRemove(graph)}
                        />
                    ))}
                </div>
            )}

            {confirming && <ConfirmDialog {...confirming} onCancel={() => setConfirming(null)} />}
        </>
    );
}

export default memo(ProceduresPanel);
