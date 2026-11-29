/**
 * How fast a turn generated its answer, for the chat's stats line.
 *
 * No harness reports tokens-per-second itself, so it is worked out here:
 * the result's output tokens over the time the model spent generating them.
 *
 * Generation time is measured live, per model call. A call starts at the
 * user's message or when the last tool it waited on answered, and ends at
 * its next tool call, an approval card, or the result. When the call
 * really streamed (several deltas spread over time) the wait for its first
 * token is prefill, queueing and, on a cold start, the runtime launching:
 * none of that is the model writing, so it is kept apart as time-to-first-
 * token and left out of the rate. A call that did not stream (a buffered
 * runtime flushing its reply at the end, or a call that only asked for a
 * tool) cannot be split, so the whole call counts. Tool runs and approval
 * waits are never inside a call, so they are never counted, and never
 * subtracted twice either (an approval card sits inside its tool's span).
 *
 * Reasoning the server counted but did not stream (`reasoning_tokens` with
 * no thinking deltas) would make "from the first token" too short, so such
 * a turn falls back to the whole calls.
 *
 * Without the live tracker for the turn (a run resumed after a restart),
 * the stored log is used instead: wall time from the message minus the
 * union of tool runs and approval waits.
 *
 * A turn whose runtime reports no usage (Codex, Kimi, OpenCode, Cursor)
 * gets nothing, and so does a turn under half a second of generation
 * (millisecond stamps say nothing reliable there) or past a thousand
 * tok/sec (a clock artifact, not a model). No number rather than a wrong one.
 */

/** Output tokens, however the runtime spelled its usage. */
function outputTokens(usage) {
    if (!usage || typeof usage !== 'object') return 0;
    for (const name of ['output_tokens', 'completion_tokens', 'outputTokens', 'output']) {
        const n = Number(usage[name]);
        if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
}

/** Spans `[from, to]` merged, as the total time they cover. */
function unionMs(spans) {
    const sorted = spans.filter(span => span[1] > span[0]).sort((a, b) => a[0] - b[0]);
    let total = 0;
    let open = null;
    for (const span of sorted) {
        if (!open) {
            open = [...span];
        } else if (span[0] <= open[1]) {
            if (span[1] > open[1]) open[1] = span[1];
        } else {
            total += open[1] - open[0];
            open = [...span];
        }
    }
    if (open) total += open[1] - open[0];
    return total;
}

/**
 * What a turn spent waiting on approval cards, as spans.
 *
 * Request and settlement carry the same id. Cards never answered (a turn
 * cut off mid-question) count through to the end: the turn waited on them.
 */
function waitingSpans(events, start, end) {
    const asked = new Map();
    const spans = [];
    for (const event of events) {
        if (!event || !Number.isFinite(event.at) || event.at < start || event.at > end) continue;
        if (event.type === 'approval-request' && event.requestId) {
            asked.set(event.requestId, event.at);
        } else if (event.type === 'approval-settled' && asked.has(event.requestId)) {
            spans.push([asked.get(event.requestId), event.at]);
            asked.delete(event.requestId);
        }
    }
    for (const at of asked.values()) spans.push([at, end]);
    return spans;
}

/**
 * What a turn spent waiting on tool runs, as spans from each call to its
 * result. Calls and results share an id. A call never answered counts
 * through to the end of the turn. Results with no call contribute nothing.
 */
function toolSpans(events, start, end) {
    const pending = new Map();
    const spans = [];
    for (const event of events) {
        if (!event || !Number.isFinite(event.at)) continue;
        if (event.at < start || event.at > end) continue;
        if (event.type === 'tool-call' && event.id !== undefined && event.id !== null) {
            if (!pending.has(event.id) || event.at < pending.get(event.id)) {
                pending.set(event.id, event.at);
            }
        } else if (event.type === 'tool-result' && event.id !== undefined && event.id !== null && pending.has(event.id)) {
            const from = Math.max(pending.get(event.id), start);
            const to = Math.min(Math.max(event.at, pending.get(event.id)), end);
            pending.delete(event.id);
            spans.push([from, to]);
        }
    }
    for (const callAt of pending.values()) spans.push([Math.max(callAt, start), end]);
    return spans;
}

/** Tool runs only, overlapping calls counted once. */
function toolBusyMs(events, start, end) {
    return unionMs(toolSpans(events, start, end));
}

/** Active time under this long is stamp noise, not a measurement. */
const MIN_ACTIVE_MS = 500;

/** Past this the clock slipped, not the model sprinted: say nothing. */
const MAX_TPS = 1000;

/**
 * A call counts as streamed, and so splittable into waiting and writing,
 * only with this many deltas spread over at least this long. Fewer, or
 * closer together, is a buffered reply arriving in a lump.
 */
const MIN_STREAM_DELTAS = 4;
const MIN_STREAM_SPAN_MS = 250;

/** The live measure of one conversation's current turn. */
function createTracker() {
    return {
        sawDelta: false,
        sawThinking: false,
        turnAt: null,
        callAt: null,
        firstDelta: null,
        lastDelta: null,
        deltas: 0,
        pending: new Set(),
        awaitingApproval: false,
        generatingMs: 0,
        firstTokenMs: 0,
        callsMs: 0,
    };
}

function resetTurn(tracker, at) {
    Object.assign(tracker, createTracker(), { turnAt: at, callAt: at });
}

/** The model call in progress ends here: add up its time. */
function closeCall(tracker, at) {
    if (tracker.callAt === null || !Number.isFinite(at)) return;
    const whole = Math.max(0, at - tracker.callAt);
    const streamed = tracker.deltas >= MIN_STREAM_DELTAS
        && tracker.lastDelta - tracker.firstDelta >= MIN_STREAM_SPAN_MS;
    if (streamed) {
        tracker.firstTokenMs += Math.max(0, tracker.firstDelta - tracker.callAt);
        tracker.generatingMs += Math.max(0, at - tracker.firstDelta);
    } else {
        tracker.generatingMs += whole;
    }
    tracker.callsMs += whole;
    tracker.callAt = null;
    tracker.firstDelta = null;
    tracker.lastDelta = null;
    tracker.deltas = 0;
}

/** A new model call starts here, unless something is still being waited on. */
function openCall(tracker, at) {
    if (tracker.turnAt === null || tracker.pending.size > 0 || tracker.awaitingApproval) return;
    if (tracker.callAt === null) tracker.callAt = at;
}

/**
 * Fold one stamped event into the turn's live measure.
 *
 * Events mirrored up from a subagent (`via`) are that subagent's model, not
 * this one's, and are skipped: the parent is waiting on a tool then anyway.
 */
function noteEvent(tracker, stamped) {
    if (!tracker || !stamped || stamped.via) return tracker;
    const at = stamped.at;
    switch (stamped.type) {
        case 'user-message':
            resetTurn(tracker, at);
            break;
        case 'text-delta':
        case 'thinking-delta':
            tracker.sawDelta = true;
            if (stamped.type === 'thinking-delta') tracker.sawThinking = true;
            if (tracker.turnAt === null) break;
            // Text after a tool call with nothing pending: a new call whose
            // start was not marked. Its first delta is the best start there is.
            if (tracker.callAt === null && tracker.pending.size === 0 && !tracker.awaitingApproval) {
                tracker.callAt = at;
            }
            if (tracker.callAt === null) break;
            if (tracker.firstDelta === null) tracker.firstDelta = at;
            tracker.lastDelta = at;
            tracker.deltas += 1;
            break;
        case 'tool-call':
            closeCall(tracker, at);
            if (stamped.id !== undefined && stamped.id !== null) tracker.pending.add(stamped.id);
            break;
        case 'tool-result':
            tracker.pending.delete(stamped.id);
            openCall(tracker, at);
            break;
        case 'approval-request':
            closeCall(tracker, at);
            tracker.awaitingApproval = true;
            break;
        case 'approval-settled':
            tracker.awaitingApproval = false;
            openCall(tracker, at);
            break;
        default:
            break;
    }
    return tracker;
}

/** Reasoning tokens the runtime counted, however it spelled them. */
function reasoningTokens(usage) {
    if (!usage || typeof usage !== 'object') return 0;
    return Number(usage.reasoning_tokens)
        || Number(usage.completion_tokens_details?.reasoning_tokens)
        || Number(usage.output_tokens_details?.reasoning_tokens)
        || 0;
}

/** Where the latest turn began in the stored log, or null. */
function turnStart(log) {
    for (let index = log.length - 1; index >= 0; index -= 1) {
        const event = log[index];
        if (event && event.type === 'user-message' && !event.via) return event.at;
    }
    return null;
}

/**
 * Stamp a result event with its answer rate, in place.
 *
 * `events` is the conversation's log so far (the result itself not yet in
 * it); `stamped` is the result, already carrying its `at`; `tracker` is the
 * conversation's live measure, spent here. Adds `outputTokens`,
 * `durationMs` (generation time), `tokensPerSec`, `firstTokenMs` (the
 * wait for first tokens, summed over the turn's calls) when it could be
 * told apart, and `wallMs` when the turn took meaningfully longer than
 * generating. Leaves the event alone when there is nothing honest to say.
 */
function stampTurnRate(events, stamped, tracker) {
    try {
        if (!stamped || stamped.type !== 'result') return stamped;
        const tokens = Number(stamped.outputTokens) || outputTokens(stamped.usage);
        if (!(tokens > 0)) return stamped;
        const log = Array.isArray(events) ? events : [];
        const start = turnStart(log);
        if (start === null || !(stamped.at > start)) return stamped;
        const wall = stamped.at - start;

        let active = 0;
        let firstToken = 0;
        const live = tracker && tracker.turnAt === start;
        if (live) {
            closeCall(tracker, stamped.at);
            // Reasoning counted but never shown: timing from the first
            // visible token would leave its writing out.
            const hiddenReasoning = reasoningTokens(stamped.usage) > 0 && !tracker.sawThinking;
            active = hiddenReasoning ? tracker.callsMs : tracker.generatingMs;
            if (!hiddenReasoning) firstToken = tracker.firstTokenMs;
        } else {
            const excluded = unionMs([
                ...toolSpans(log, start, stamped.at),
                ...waitingSpans(log, start, stamped.at),
            ]);
            active = Math.max(0, wall - excluded);
        }

        if (!(active >= MIN_ACTIVE_MS)) return stamped;
        const tps = Math.round((tokens / (active / 1000)) * 10) / 10;
        if (!(tps > 0) || tps > MAX_TPS) return stamped;
        stamped.outputTokens = tokens;
        stamped.durationMs = active;
        if (firstToken > 0) stamped.firstTokenMs = firstToken;
        if (wall > active) stamped.wallMs = wall;
        stamped.tokensPerSec = tps;
    } catch {
        // A missing number is never worth breaking a turn over.
    } finally {
        if (tracker) {
            tracker.sawDelta = false;
            tracker.turnAt = null;
            tracker.callAt = null;
        }
    }
    return stamped;
}

module.exports = { stampTurnRate, noteEvent, createTracker, outputTokens, toolBusyMs };
