/**
 * The transcript, as a fold over the conversation's events.
 *
 * The only place the shape of a transcript item is decided, so a panel that
 * replays a conversation from disk and one that watched it happen cannot
 * disagree. Kept out of the hook so it can be tested on its own and read
 * without the subscription wrapped round it. See `useAssistant`.
 */

/**
 * A blank turn-in-progress, for the streaming text bubble.
 *
 * `activity` is what the model is in the middle of, for the working line
 * (lib/working-activity.js): thinking, writing a call, or the runtime
 * summarising the history. Null when nothing has said.
 */
function emptyDraft() {
    return { text: '', thinking: '', activity: null };
}

/** The one thinking state, shared, so a stream of thoughts does not make one per word. */
const THINKING = Object.freeze({ phase: 'thinking', tool: '' });

/** tell_user, however the runtime prefixed our tools' names. */
const TOLD = /(^|[_.:/])tell_user$/;

/** preview_app, however the runtime prefixed our tools' names. */
const PREVIEW_TOOL = /(^|[_.:/])preview_app$/;

/**
 * A draft's thought without the narration that streamed into it: the last
 * copy of the note taken out, whatever real thinking came before kept.
 */
function withoutNarration(thinking, said) {
    const all = String(thinking || '');
    const note = String(said || '').trim();
    if (!note) return all;
    const at = all.lastIndexOf(note);
    if (at < 0) return all;
    return (all.slice(0, at) + all.slice(at + note.length)).trim();
}

/** Output tokens, however the runtime spelled its usage. */
function outputTokensOf(usage) {
    if (!usage || typeof usage !== 'object') return 0;
    for (const key of ['output_tokens', 'completion_tokens', 'outputTokens', 'output']) {
        const n = Number(usage[key]);
        if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
}

/**
 * A turn's answer rate, for the number beside its branch icon.
 *
 * The main process stamps exact figures on the result (active time: wall
 * minus approval waits minus tool runs, with the wall time alongside); a result
 * read back from before that carry them is worked out here from the turn's
 * first message instead. Nothing when there is no usage to divide or no
 * time to divide by, and the row then shows no number rather than a wrong
 * one.
 */
function turnRate(event, startAt) {
    const tokens = Number(event.outputTokens) || outputTokensOf(event.usage);
    const ms = Number(event.durationMs)
        || (Number.isFinite(event.at) && Number.isFinite(startAt) && event.at > startAt
            ? event.at - startAt
            : 0);
    if (!(tokens > 0) || !(ms > 0)) return null;
    const rate = {
        tps: Number(event.tokensPerSec) || Math.round((tokens / (ms / 1000)) * 10) / 10,
        tokens,
        seconds: Math.round((ms / 1000) * 10) / 10,
    };
    // The wall time alongside, when the turn spent longer than generating:
    // tools running, approvals waiting. Old turns measured the wall itself
    // and carry no second figure.
    const wallMs = Number(event.wallMs);
    if (wallMs > ms) rate.wall = Math.round((wallMs / 1000) * 10) / 10;
    // The wait for first tokens, kept out of the rate, when it could be
    // told apart from the writing. See turn-rate.js.
    const firstTokenMs = Number(event.firstTokenMs);
    if (firstTokenMs > 0) rate.firstToken = Math.round((firstTokenMs / 1000) * 10) / 10;
    return rate;
}

/** The last index whose item passes, searching from the newest. */
function lastIndexWhere(items, test) {
    for (let index = items.length - 1; index >= 0; index -= 1) {
        if (test(items[index])) return index;
    }
    return -1;
}

/** The row of the call that started a subagent, by the call or by the task. */
function taskRow(items, event) {
    return lastIndexWhere(items, item => item.kind === 'tool'
        && ((event.toolUseId && item.id === event.toolUseId) || (item.task && item.task.id === event.taskId)));
}

/**
 * Every subagent still marked running, marked stopped: the turn it belonged
 * to is over, so nothing is going to say it finished. Leaves the list as it
 * was when there is none, which is nearly always.
 */
function settleTasks(items, edit) {
    if (!items.some(item => item.task?.status === 'running')) return;
    const list = edit();
    list.forEach((item, index) => {
        if (item.task?.status === 'running') list[index] = { ...item, task: { ...item.task, status: 'stopped' } };
    });
}

/**
 * Fold one event into the transcript.
 *
 * Pure, and the only place the shape of an item is decided, so replaying
 * history and receiving live events cannot drift.
 *
 * The list is copied the first time an event changes it and not at all when
 * it does not. A streamed word only moves the draft, so the list, and every
 * item in it, is the same object it was: the transcript can tell from that
 * alone that none of its rows need drawing again. An edit replaces the one
 * item it touches and leaves the others as they were, for the same reason.
 *
 * `owned` says the list already belongs to the caller and may be changed in
 * place: a replay building one from nothing, or a batch that has already
 * made its copy. Without it, replaying a long conversation copied the whole
 * list once per event.
 */
function step(state, event, owned) {
    let items = state.items;
    const edit = () => {
        if (!owned && items === state.items) items = items.slice();
        return items;
    };
    let draft = state.draft;
    let draftsByAgent = state.draftsByAgent || {};
    let activeAgentIds = state.activeAgentIds || [];
    let busy = state.busy;
    let turnEndCount = state.turnEndCount || 0;
    let costUsd = state.costUsd;
    let turnStartAt = state.turnStartAt;
    let turnRates = state.turnRates;

    const agentKey = typeof event.agentId === 'string' && event.agentId ? event.agentId : '';
    const updateAgentDraft = (fn) => {
        if (!agentKey) return;
        const prev = draftsByAgent[agentKey] || { ...emptyDraft(), agentId: agentKey, agentName: event.agentName || '' };
        const next = fn(prev);
        draftsByAgent = { ...draftsByAgent, [agentKey]: { ...next, agentId: agentKey, agentName: event.agentName || prev.agentName || '' } };
    };
    const clearAgentDraft = (id) => {
        if (!id || !draftsByAgent[id]) return;
        const copy = { ...draftsByAgent };
        delete copy[id];
        draftsByAgent = copy;
    };

    /**
     * The row a question belongs to.
     *
     * By session first, because the same command sent to three servers is three
     * rows of the same tool with the same title, and the last one started is not
     * the one being asked about. A row carrying a question already is not
     * running, so no two questions can land on the same row. The last row of
     * that tool is the fallback for a call that named no session, which is the
     * ordinary single-server case.
     */
    const findRunningTool = (name, session) => {
        let fallback = -1;
        for (let index = items.length - 1; index >= 0; index -= 1) {
            const item = items[index];
            if (item.kind !== 'tool' || item.name !== name || item.status !== 'running') continue;
            if (session && item.input?.session === session) return index;
            if (fallback < 0) fallback = index;
        }
        return fallback;
    };

    switch (event.type) {
        case 'user-message':
            // Images carry their bytes while the app runs; one read back from
            // disk has only a name and a type, and is drawn as a chip. A
            // mention is only ever a kind, an id and a name here: the record
            // itself lives in the inventory. `specs` is what a message written
            // before mentions existed carries, read as the snippets they were.
            edit().push({
                kind: 'user',
                id: event.at,
                text: event.text,
                images: event.images || [],
                files: event.files || [],
                mentions: event.mentions
                    || (event.specs || []).map(spec => ({ ...spec, kind: 'snippet' })),
                // Quoted message this message replies to, when the user replied
                // to a specific bubble in the thread.
                replyTo: event.replyTo && typeof event.replyTo === 'object' && event.replyTo.text
                    ? {
                        id: String(event.replyTo.id || ''),
                        role: event.replyTo.role === 'user' ? 'user' : 'assistant',
                        text: String(event.replyTo.text),
                        ...(event.replyTo.agentId ? { agentId: String(event.replyTo.agentId) } : {}),
                        ...(event.replyTo.agentName ? { agentName: String(event.replyTo.agentName) } : {}),
                    }
                    : null,
                // Written somewhere other than the app (a chat app), when it was.
                channel: event.channel || '',
                // Said to the buddy rather than typed.
                spoken: Boolean(event.spoken),
            });
            busy = true;
            draft = emptyDraft();
            draftsByAgent = {};
            turnStartAt = event.at;
            break;

        case 'agent-start':
            busy = true;
            if (agentKey) {
                if (!activeAgentIds.includes(agentKey)) activeAgentIds = [...activeAgentIds, agentKey];
                updateAgentDraft(prev => ({ ...prev, activity: prev.activity || THINKING }));
            }
            break;

        case 'agent-done':
            if (agentKey) {
                clearAgentDraft(agentKey);
                if (activeAgentIds.includes(agentKey)) {
                    activeAgentIds = activeAgentIds.filter(id => id !== agentKey);
                }
            }
            break;

        case 'group-handoff':
            edit().push({
                kind: 'handoff',
                id: `ho-${event.at}-${items.length}`,
                agentId: agentKey,
                agentName: event.agentName || '',
                toAgentId: event.toAgentId || '',
                toAgentName: event.toAgentName || '',
                text: event.text || '',
            });
            break;

        // Words the user said while the turn ran (to the buddy, held or by
        // the voice key), at the moment the agent was handed them. Part of the
        // turn, not the start of another: the turn and its draft go on.
        case 'steer':
            edit().push({ kind: 'steer', id: `st-${event.at}-${items.length}`, text: event.text || '' });
            break;

        case 'thinking-start':
            if (agentKey) updateAgentDraft(prev => ({ ...prev, thinking: prev.thinking || '', activity: THINKING }));
            else draft = { ...draft, thinking: draft.thinking || '', activity: THINKING };
            break;

        case 'thinking-delta':
            if (agentKey) updateAgentDraft(prev => ({ ...prev, thinking: prev.thinking + (event.text || ''), activity: THINKING }));
            else draft = { ...draft, thinking: draft.thinking + (event.text || ''), activity: THINKING };
            break;

        case 'text-delta':
            if (agentKey) updateAgentDraft(prev => ({ ...prev, text: prev.text + (event.text || ''), activity: null }));
            else draft = { ...draft, text: draft.text + (event.text || ''), activity: null };
            break;

        // What the model is in the middle of, said by the runtime as it
        // happens: writing a call (`composing`, with the tool), or the history
        // being summarised (`compacting`). An empty phase says it is over.
        // Never in the log: the main process sends these to the window only.
        case 'activity':
            draft = {
                ...draft,
                activity: event.phase ? { phase: event.phase, tool: event.tool || '' } : null,
            };
            break;

        case 'assistant-text':
            if (event.parentId) break;
            // The finished block replaces whatever streamed into the draft.
            // Deltas are a preview; this is the authoritative text.
            // …except when it arrives twice: stopping mid-stream flushes the
            // draft as an item plus a `Stopped.` notice, and Pi's aborted
            // message_end lands a moment later with the same partial text.
            // The same double-arrival happens when narration flushed ahead
            // of a tool call repeats in the step's closing block. A finished
            // block identical to the nearest assistant item above (past only
            // notices) adds nothing, so it is dropped instead of drawn twice.
            // A narration block (claude-code.js) streamed in as thinking, so
            // the draft's thought holds the same words: they are drawn once,
            // as what it said.
            {
                const activeDraft = agentKey ? (draftsByAgent[agentKey] || emptyDraft()) : draft;
                const thinking = event.narration ? withoutNarration(activeDraft.thinking, event.text) : activeDraft.thinking;
                let cursor = items.length - 1;
                while (cursor >= 0 && items[cursor].kind === 'notice') cursor -= 1;
                const prev = cursor >= 0 ? items[cursor] : null;
                if (prev?.kind === 'assistant'
                    && (prev.agentId || '') === agentKey
                    && String(prev.text || '') === String(event.text || '')
                    && String(prev.thinking || '') === String(thinking || '')) {
                    if (agentKey) clearAgentDraft(agentKey);
                    else draft = emptyDraft();
                    break;
                }
                edit().push({
                    kind: 'assistant',
                    id: `a-${event.at}-${items.length}`,
                    text: event.text,
                    thinking,
                    ...(agentKey ? { agentId: agentKey, agentName: event.agentName || '' } : {}),
                });
            }
            if (agentKey) clearAgentDraft(agentKey);
            else draft = emptyDraft();
            break;

        case 'tool-call':
            // A subagent's own work is its transcript, which opens from the
            // row of the call that started it; the parent shows that row.
            if (event.parentId) break;
            // tell_user's words arrive a moment later as its message
            // (`told`); preview_app's card arrives as `app-preview`. A tool
            // row for either would only add noise above the output itself.
            if (TOLD.test(String(event.name || '')) || PREVIEW_TOOL.test(String(event.name || ''))) {
                if (draft.text.trim() || draft.thinking.trim()) {
                    edit().push({ kind: 'assistant', id: `a-${event.at}-pre`, text: draft.text, thinking: draft.thinking });
                }
                draft = emptyDraft();
                break;
            }
            edit().push({
                kind: 'tool',
                id: event.id,
                name: event.name,
                local: event.local,
                input: event.input || {},
                // What an edit changes, worked out in the main process from
                // the call's own arguments. Absent on everything else.
                diff: event.diff || null,
                status: 'running',
                result: '',
                isError: false,
            });
            // Anything that streamed before the call belongs above it: the
            // narration and, where the model thought without speaking, its
            // thinking on its own. Thinking-only used to be dropped here,
            // which is why work between calls never showed a thought.
            if (draft.text.trim() || draft.thinking.trim()) {
                edit().splice(items.length - 1, 0, {
                    kind: 'assistant',
                    id: `a-${event.at}-pre`,
                    text: draft.text,
                    thinking: draft.thinking,
                });
            }
            draft = emptyDraft();
            break;

        case 'tool-result': {
            if (event.parentId) break;
            const index = lastIndexWhere(items, item => item.kind === 'tool' && item.id === event.id);
            if (index >= 0) {
                edit()[index] = {
                    ...items[index],
                    status: event.isError ? 'error' : 'done',
                    result: event.text || '',
                    isError: Boolean(event.isError),
                };
            }
            break;
        }

        // A subagent, on the row of the call that started it. A background
        // one's call returns at once, so the row says it is done while the
        // subagent is still at work; the task is what says otherwise.
        case 'task-started': {
            const index = taskRow(items, event);
            if (index >= 0) {
                edit()[index] = {
                    ...items[index],
                    task: {
                        id: event.taskId,
                        status: 'running',
                        background: Boolean(event.background),
                        description: event.description || '',
                        agent: event.agent || '',
                        activity: '',
                        toolUses: 0,
                    },
                };
            }
            break;
        }

        case 'task-progress':
        case 'task-ended': {
            const index = taskRow(items, event);
            const task = index >= 0 ? items[index].task : null;
            if (task) {
                edit()[index] = {
                    ...items[index],
                    task: event.type === 'task-ended'
                        ? { ...task, status: event.status || 'completed', toolUses: event.toolUses || task.toolUses }
                        : { ...task, activity: event.description || task.activity, toolUses: event.toolUses || task.toolUses },
                };
            }
            break;
        }

        // The runtime picked the conversation up again by itself, to pass on
        // what a subagent brought back after the turn that sent it was over.
        case 'turn-resumed':
            busy = true;
            draft = emptyDraft();
            break;

        case 'approval-request': {
            const approval = {
                requestId: event.requestId,
                name: event.name,
                title: event.title,
                input: event.input || {},
                diff: event.diff || null,
                local: event.local,
                readOnly: event.readOnly,
                sessionId: event.sessionId || '',
                host: event.host,
                status: 'pending',
                feedback: '',
            };

            // The question belongs to the call, so it is attached to the row
            // that call already has rather than living beside it. The panel
            // draws its card from this and holds the row back while it stands,
            // so the command is on screen once; answering it puts the row back
            // with the answer recorded on it. The row is marked waiting rather
            // than running meanwhile, so nothing claims work is happening while
            // it is actually stopped on a question.
            const index = findRunningTool(event.name, event.input?.session);
            if (index >= 0) {
                edit()[index] = { ...items[index], status: 'waiting', approval };
            } else {
                // No row to land on: a call the transcript never saw start.
                // Rare, and a card of its own is better than a lost question.
                edit().push({ kind: 'approval', id: event.requestId, ...approval });
            }
            break;
        }

        case 'approval-settled': {
            const index = lastIndexWhere(items, item => (
                item.kind === 'approval'
                    ? item.requestId === event.requestId
                    : item.kind === 'tool' && item.approval?.requestId === event.requestId
            ));
            if (index >= 0) {
                const item = items[index];
                // The answer may be applied twice: once by the click, which is
                // what makes the card settle without waiting for a round trip,
                // and once by the main process when it resolves. Only the
                // first carries what the user typed, so it is kept.
                const feedback = event.feedback || item.approval?.feedback || item.feedback || '';
                // Where it was answered, when not in a window (a chat app).
                const by = event.by || item.approval?.by || item.by || '';
                edit()[index] = item.kind === 'approval'
                    ? { ...item, status: event.status, feedback, by }
                    : {
                        ...item,
                        // Answered, so the row goes back to reporting the call.
                        // A refused one never runs, and `tool-result` closes it
                        // out either way.
                        status: event.status === 'approved' ? 'running' : item.status,
                        approval: { ...item.approval, status: event.status, feedback, by },
                    };
            }
            break;
        }

        // A question the agent asked, as opposed to a call it wants to make.
        // Its own kind of row: nothing in the transcript is waiting on it the
        // way a tool row waits on an approval, so it stands on its own.
        case 'question-request':
            // What it wanted read first is its words, above the question.
            if (String(event.message || '').trim()) {
                edit().push({
                    kind: 'assistant',
                    id: `a-${event.requestId}-message`,
                    text: event.message,
                    thinking: '',
                });
            }
            edit().push({
                kind: 'question',
                id: event.requestId,
                requestId: event.requestId,
                question: event.question || '',
                options: event.options || [],
                // A secret is typed into a masked field and never shown back.
                secret: Boolean(event.secret),
                secretName: event.secretName || '',
                status: 'pending',
                answer: '',
            });
            break;

        case 'question-settled': {
            const index = lastIndexWhere(items, item => item.kind === 'question' && item.requestId === event.requestId);
            if (index >= 0) {
                const item = items[index];
                edit()[index] = {
                    ...item,
                    status: event.status,
                    answer: event.answer || item.answer || '',
                };
            }
            break;
        }

        // A live chart (watch_metric), where the call that started it is. Its
        // samples are not events: they arrive on a channel of their own while
        // it runs, and the chart holds them. The end carries the last window
        // of points, which is what a conversation read back draws.
        case 'metric-started':
            edit().push({
                kind: 'metric',
                id: `m-${event.watchId}`,
                watchId: event.watchId,
                spec: event.spec || {},
                status: 'running',
                reason: '',
                points: [],
                stats: null,
                startedAt: event.at,
            });
            break;

        case 'metric-ended': {
            const index = lastIndexWhere(items, item => item.kind === 'metric' && item.watchId === event.watchId);
            if (index >= 0) {
                edit()[index] = {
                    ...items[index],
                    status: event.status || 'done',
                    reason: event.reason || '',
                    points: Array.isArray(event.points) ? event.points : [],
                    stats: event.stats || null,
                    endedAt: event.at,
                };
            }
            break;
        }

        // An inline live preview of a running local or sandbox web app.
        case 'app-preview': {
            const previewId = String(event.previewId || `pv-${event.at}-${items.length}`);
            const nextItem = {
                kind: 'preview',
                id: previewId,
                previewId,
                url: String(event.url || ''),
                label: String(event.label || ''),
                host: String(event.host || ''),
                port: Number(event.port) || 0,
                local: Boolean(event.local),
                source: event.source || 'tool',
                at: event.at,
            };
            const existing = lastIndexWhere(items, item => item.kind === 'preview' && item.previewId === previewId);
            if (existing >= 0) edit()[existing] = nextItem;
            else edit().push(nextItem);
            break;
        }

        // What the turn did to files, as the card at its foot. `from` is set
        // on a branch's copy: the card is there to read, and undoing it
        // belongs to the conversation that made the change.
        case 'turn-changes':
            edit().push({
                kind: 'changes',
                id: `c-${event.turnId}-${items.length}`,
                turnId: event.turnId,
                files: event.files || [],
                from: event.from || '',
                status: 'applied',
                failed: [],
            });
            break;

        case 'turn-reverted': {
            const index = lastIndexWhere(items, item => item.kind === 'changes' && String(item.turnId) === String(event.turnId));
            if (index >= 0) {
                const failed = event.failed || [];
                edit()[index] = {
                    ...items[index],
                    status: failed.length === 0 ? 'reverted' : 'partial',
                    failed,
                };
            }
            break;
        }

        // The runtime's name for the conversation, once it has given one.
        case 'title':
            return { ...state, title: event.title || '' };

        case 'account':
            return { ...state, account: event };

        case 'rate-limit':
            return { ...state, rateLimit: event };

        // How full the model's context is after the latest reply.
        case 'context':
            return { ...state, context: event };

        // What the runtime has running in the background: the whole set,
        // replacing the last. See the badge over the composer.
        case 'background-tasks':
            return { ...state, background: Array.isArray(event.tasks) ? event.tasks : [] };

        case 'result':
            // Thinking left over when the turn ends with no reply to carry
            // it (no assistant-text follows) is kept as a thought of its own
            // rather than dropped with the draft.
            if (draft.text.trim() || draft.thinking.trim()) {
                edit().push({
                    kind: 'assistant',
                    id: `a-${event.at}-end`,
                    text: draft.text,
                    thinking: draft.thinking,
                });
                draft = emptyDraft();
            }
            busy = false;
            activeAgentIds = [];
            draftsByAgent = {};
            costUsd += event.costUsd || 0;
            // The turn's answer rate, keyed by the message that started it,
            // which is the id `findTurnEnds` knows the turn by.
            const rate = turnRate(event, turnStartAt);
            if (rate && turnStartAt) turnRates = { ...turnRates, [turnStartAt]: rate };
            if (event.isError && event.subtype !== 'success') {
                edit().push({
                    kind: 'notice',
                    id: `n-${event.at}`,
                    tone: 'warn',
                    text: event.subtype === 'error_max_turns'
                        ? 'The assistant reached its step limit for this turn. Ask it to continue if it was on the right track.'
                        : `The run ended early (${event.subtype}).`,
                });
            }
            break;

        case 'error':
            if (!agentKey || activeAgentIds.length <= 1) {
                busy = false;
                activeAgentIds = [];
                draftsByAgent = {};
            } else {
                clearAgentDraft(agentKey);
                activeAgentIds = activeAgentIds.filter(id => id !== agentKey);
            }
            settleTasks(items, edit);
            if (draft.text.trim() || draft.thinking.trim()) {
                edit().push({
                    kind: 'assistant',
                    id: `a-${event.at}-end`,
                    text: draft.text,
                    thinking: draft.thinking,
                });
            }
            edit().push({
                kind: 'notice',
                id: `e-${event.at}`,
                ...(event.seq !== undefined ? { seq: event.seq } : {}),
                tone: 'error',
                text: event.message,
                // A runtime that is not signed in: the notice carries a Sign
                // in for the account the conversation runs on.
                ...(event.code === 'signInNeeded' && event.provider
                    ? { signIn: { provider: event.provider, accountId: event.accountId || '' } }
                    : {}),
            });
            draft = emptyDraft();
            break;

        case 'dismiss-notice': {
            const targetId = String(event.id || '');
            if (!targetId) break;
            const at = items.findIndex(item => item.kind === 'notice' && String(item.id) === targetId);
            if (at >= 0) edit().splice(at, 1);
            break;
        }

        // A line the app wrote into the transcript itself, rather than anything
        // the model said. The main process uses it to close out a conversation
        // read back from disk whose last turn never finished, because the
        // process running it went away.
        //
        // One said while the turn goes on (`keepTurn`: history compacted, a
        // hook that could not run, the turn handed to another computer's
        // model) is a line and nothing more. Ending the turn on it took the
        // working line and Stop away while the agent was still at work: on
        // the OpenAI-compatible runtime, for every call after the first
        // compaction.
        case 'notice':
            if (event.keepTurn) {
                edit().push({
                    kind: 'notice',
                    id: `nx-${event.at}-${items.length}`,
                    tone: event.tone || 'info',
                    text: event.text,
                });
                break;
            }
            busy = false;
            settleTasks(items, edit);
            edit().push({
                kind: 'notice',
                id: `nx-${event.at}-${items.length}`,
                tone: event.tone || 'info',
                text: event.text,
            });
            draft = emptyDraft();
            break;

        // The composer's chip moved this chat to another model, effort or
        // account. A divider rather than a notice, and the turn is left as it
        // is: the change can land in the middle of one.
        case 'model-changed':
            edit().push({ kind: 'divider', id: `mc-${event.at}-${items.length}`, text: event.text || '' });
            break;

        // Something the provider wanted said that is not the end of the turn,
        // so the turn is left running.
        case 'warning':
            edit().push({ kind: 'notice', id: `w-${event.at}-${items.length}`, tone: 'warn', text: event.message });
            break;

        case 'tool-failed':
            edit().push({
                kind: 'notice',
                id: `tf-${event.at}`,
                tone: 'warn',
                text: `${event.name} failed: ${event.message}`,
            });
            break;

        case 'interrupted':
            busy = false;
            activeAgentIds = [];
            draftsByAgent = {};
            settleTasks(items, edit);
            if (draft.text.trim() || draft.thinking.trim()) {
                edit().push({
                    kind: 'assistant',
                    id: `a-${event.at}-end`,
                    text: draft.text,
                    thinking: draft.thinking,
                });
            }
            edit().push({ kind: 'notice', id: `i-${event.at}`, tone: 'info', text: 'Stopped.' });
            draft = emptyDraft();
            break;

        case 'closed':
            busy = false;
            activeAgentIds = [];
            draftsByAgent = {};
            settleTasks(items, edit);
            // The runtime's process is gone, and what it ran with it.
            if (state.background?.length) state = { ...state, background: [] };
            break;

        default:
            break;
    }

    if (state.busy && !busy) turnEndCount += 1;
    return { ...state, items, draft, draftsByAgent, activeAgentIds, busy, turnEndCount, costUsd, turnStartAt, turnRates };
}

/**
 * Whether the conversation is stopped on the user: a question the agent asked
 * or an approval card, still standing since the last thing they said.
 *
 * What the tab strip and the lists mark, so that with twenty chats open the
 * one waiting for an answer can be found without opening each. A parked
 * question counts: the agent handed the turn back, but the card is still up
 * and the answer is what it is waiting for. Only back to the user's last
 * message, which is what answers a parked one. The same rule as the main
 * process's `awaitingAnswer` (archive.js), over the items folded here.
 */
export function waitingOnUser(items) {
    for (let index = items.length - 1; index >= 0; index -= 1) {
        const item = items[index];
        if (item.kind === 'user') return false;
        if (item.kind === 'question' && (item.status === 'pending' || item.status === 'parked')) return true;
        if (item.kind === 'tool' && item.approval?.status === 'pending') return true;
        if (item.kind === 'approval' && item.status === 'pending') return true;
    }
    return false;
}

/** One event, on a list that is not the caller's to change. */
export function applyEvent(state, event) {
    return step(state, event, false);
}

/** A whole log, folded onto a list of its own in one pass. */
export function replay(events) {
    let state = { ...INITIAL, items: [] };
    for (const event of events) state = step(state, event, true);
    return state;
}

/**
 * A batch of live events onto the state as it stands: copied once, by the
 * first event that changes the list, and changed in place from there.
 */
export function applyBatch(previous, events) {
    let state = previous;
    for (const event of events) state = step(state, event, state.items !== previous.items);
    return state;
}

export const INITIAL = {
    items: [],
    draft: emptyDraft(),
    draftsByAgent: {},
    activeAgentIds: [],
    busy: false,
    // Incremented every time a running turn settles back to idle, even when
    // the start and end events land in the same animation-frame batch.
    turnEndCount: 0,
    costUsd: 0,
    // When the running turn's first message arrived, and each finished
    // turn's answer rate by that message's id, for the number beside the
    // turn's branch icon. Rebuilt by replay, so old turns get theirs too.
    turnStartAt: 0,
    turnRates: {},
    // How this conversation is paid for, and where the plan's window stands.
    // Both arrive from the runtime rather than being configured here.
    account: null,
    rateLimit: null,
    // `{ used, limit, percent, model, provider }`: the latest reply's tokens
    // against the model's context window, for the composer's ring.
    context: null,
    // `[{ id, kind, type, description }]`: what the runtime has running in
    // the background (shells, subagents, monitors), latest set only.
    background: [],
    // What the runtime named the conversation. Empty until it has, and for
    // one it never named, where the first message stands in.
    title: '',
};
