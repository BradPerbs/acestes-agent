/**
 * A turn's answer rate, for the number beside its branch icon.
 *
 * The result's output tokens over the turn's active time: wall time from
 * the user's message minus approval waits minus tool runs. Turns whose
 * runtime reports no usage get nothing, as do turns too fast to measure
 * or past any plausible model pace; the panel shows no number rather than
 * a wrong one.
 */
const assert = require('assert');
const { stampTurnRate, noteEvent, createTracker, toolBusyMs } = require('../src/main/ai/turn-rate');

let passed = 0;
let failed = 0;
function check(name, fn) {
    try {
        fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.message}`);
    }
}

/** A result stamped `ms` after `start`, on a log holding one message. */
function stamped(start, ms, extra = {}) {
    const events = [{ type: 'user-message', text: 'go', at: start }];
    const result = { type: 'result', subtype: 'success', at: start + ms, ...extra };
    stampTurnRate(events, result, createTracker());
    return result;
}

console.log('turn rate');

check('output tokens over wall time is the rate', () => {
    const result = stamped(1000, 4000, { usage: { output_tokens: 80 } });
    assert.strictEqual(result.outputTokens, 80);
    assert.strictEqual(result.durationMs, 4000);
    assert.strictEqual(result.tokensPerSec, 20);
});

check('every usage spelling the runtimes use is read', () => {
    assert.strictEqual(stamped(0, 2000, { usage: { completion_tokens: 40 } }).tokensPerSec, 20);
    assert.strictEqual(stamped(0, 2000, { usage: { outputTokens: 40 } }).tokensPerSec, 20);
    assert.strictEqual(stamped(0, 2000, { usage: { output: 40 } }).tokensPerSec, 20);
});

check('approval waits come out of the time', () => {
    const events = [
        { type: 'user-message', text: 'go', at: 1000 },
        { type: 'approval-request', requestId: 'r1', at: 1500 },
        { type: 'approval-settled', requestId: 'r1', status: 'approved', at: 3500 },
    ];
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 40 }, at: 5000 };
    stampTurnRate(events, result, createTracker());
    // Four wall seconds, two of them waiting on the user.
    assert.strictEqual(result.durationMs, 2000);
    assert.strictEqual(result.tokensPerSec, 20);
});

check('tool runs come out of the time, and the wall stays alongside', () => {
    const events = [
        { type: 'user-message', text: 'go', at: 0 },
        { type: 'tool-call', id: 'c1', at: 1000 },
        { type: 'tool-result', id: 'c1', at: 6000 },
    ];
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 100 }, at: 10000 };
    stampTurnRate(events, result, createTracker());
    // Ten wall seconds, five of them a tool run: a buffered flush of the
    // whole reply at the end reads 20 tok/sec, not 2000.
    assert.strictEqual(result.durationMs, 5000);
    assert.strictEqual(result.tokensPerSec, 20);
    assert.strictEqual(result.wallMs, 10000);
});

check('overlapping tools count once', () => {
    const events = [
        { type: 'user-message', text: 'go', at: 0 },
        { type: 'tool-call', id: 'c1', at: 1000 },
        { type: 'tool-call', id: 'c2', at: 2000 },
        { type: 'tool-result', id: 'c1', at: 4000 },
        { type: 'tool-result', id: 'c2', at: 5000 },
    ];
    assert.strictEqual(toolBusyMs(events, 0, 10000), 4000);
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 120 }, at: 10000 };
    stampTurnRate(events, result, createTracker());
    assert.strictEqual(result.durationMs, 6000);
    assert.strictEqual(result.tokensPerSec, 20);
});

check('a tool call never answered counts to the end of the turn', () => {
    const events = [
        { type: 'user-message', text: 'go', at: 0 },
        { type: 'tool-call', id: 'c1', at: 8000 },
    ];
    assert.strictEqual(toolBusyMs(events, 0, 10000), 2000);
});

check('tools from an earlier turn are not subtracted', () => {
    const events = [
        { type: 'user-message', text: 'first', at: 0 },
        { type: 'tool-call', id: 'c1', at: 1000 },
        { type: 'tool-result', id: 'c1', at: 9000 },
        { type: 'user-message', text: 'second', at: 20000 },
    ];
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 40 }, at: 22000 };
    stampTurnRate(events, result, createTracker());
    assert.strictEqual(result.durationMs, 2000);
    assert.strictEqual(result.tokensPerSec, 20);
});

check('a turn with no usage gets no number', () => {
    const result = stamped(1000, 4000, { usage: null });
    assert.strictEqual(result.tokensPerSec, undefined);
    assert.strictEqual(result.durationMs, undefined);
});

check('a turn with no message to measure from is left alone', () => {
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 40 }, at: 5000 };
    stampTurnRate([], result, createTracker());
    assert.strictEqual(result.tokensPerSec, undefined);
});

check('only the latest turn is measured', () => {
    const events = [
        { type: 'user-message', text: 'first', at: 1000 },
        { type: 'user-message', text: 'second', at: 9000 },
    ];
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 20 }, at: 11000 };
    stampTurnRate(events, result, createTracker());
    assert.strictEqual(result.durationMs, 2000);
    assert.strictEqual(result.tokensPerSec, 10);
});

check('a turn too fast to measure gets no number', () => {
    const result = stamped(0, 300, { usage: { output_tokens: 100 } });
    assert.strictEqual(result.tokensPerSec, undefined);
    assert.strictEqual(result.durationMs, undefined);
});

check('an absurd pace is a clock artifact, not a measurement', () => {
    const result = stamped(0, 1000, { usage: { output_tokens: 5000 } });
    assert.strictEqual(result.tokensPerSec, undefined);
    assert.strictEqual(result.durationMs, undefined);
});

check('deltas mark the turn streamed', () => {
    const tracker = createTracker();
    assert.strictEqual(tracker.sawDelta, false);
    noteEvent(tracker, { type: 'text-delta', at: 1000 });
    assert.strictEqual(tracker.sawDelta, true);
});

check('a new message restarts the timing', () => {
    const tracker = createTracker();
    noteEvent(tracker, { type: 'text-delta', at: 1000 });
    noteEvent(tracker, { type: 'user-message', at: 3000 });
    assert.strictEqual(tracker.sawDelta, false);
});

check('stamping spends the tracker for the next turn', () => {
    const tracker = createTracker();
    noteEvent(tracker, { type: 'text-delta', at: 1000 });
    stampTurnRate([], { type: 'result', usage: { output_tokens: 10 }, at: 3000 }, tracker);
    assert.strictEqual(tracker.sawDelta, false);
});

check('an approval inside a tool run is not subtracted twice', () => {
    // The card is asked after the call is announced and before its result,
    // so its wait sits inside the tool's span. Counted once: 10s wall, 6s
    // of tool (4s of it the approval), 4s of model.
    const events = [
        { type: 'user-message', text: 'go', at: 0 },
        { type: 'tool-call', id: 'c1', at: 2000 },
        { type: 'approval-request', requestId: 'r1', at: 2100 },
        { type: 'approval-settled', requestId: 'r1', at: 6100 },
        { type: 'tool-result', id: 'c1', at: 8000 },
    ];
    const result = { type: 'result', subtype: 'success', usage: { output_tokens: 80 }, at: 10000 };
    stampTurnRate(events, result, createTracker());
    assert.strictEqual(result.durationMs, 4000);
    assert.strictEqual(result.tokensPerSec, 20);
});

/** Feed events through a live tracker as `emit` does, then stamp the result. */
function live(events, result) {
    const tracker = createTracker();
    const log = [];
    for (const event of events) {
        noteEvent(tracker, event);
        log.push(event);
    }
    stampTurnRate(log, result, tracker);
    return result;
}

/** `count` deltas evenly from `from` to `to`. */
function deltas(from, to, count = 10, type = 'text-delta') {
    return Array.from({ length: count }, (_, index) => ({
        type,
        text: 'x',
        at: from + Math.round(((to - from) * index) / (count - 1)),
    }));
}

check('live: the wait for the first token is kept out of the rate', () => {
    // 3s of prefill, then 2s of streaming: 100 tokens in 2s, not in 5s.
    const result = live(
        [{ type: 'user-message', text: 'go', at: 0 }, ...deltas(3000, 5000)],
        { type: 'result', usage: { output_tokens: 100 }, at: 5000 },
    );
    assert.strictEqual(result.durationMs, 2000);
    assert.strictEqual(result.tokensPerSec, 50);
    assert.strictEqual(result.firstTokenMs, 3000);
    assert.strictEqual(result.wallMs, 5000);
});

check('live: a buffered reply counts its whole call', () => {
    // One lump at the end says nothing about when writing began.
    const result = live(
        [{ type: 'user-message', text: 'go', at: 0 }, { type: 'text-delta', text: 'all', at: 3900 }],
        { type: 'result', usage: { output_tokens: 80 }, at: 4000 },
    );
    assert.strictEqual(result.durationMs, 4000);
    assert.strictEqual(result.tokensPerSec, 20);
    assert.strictEqual(result.firstTokenMs, undefined);
});

check('live: each call is split on its own; tools and approvals are left out', () => {
    const result = live([
        { type: 'user-message', text: 'go', at: 0 },
        ...deltas(1000, 2000),                       // call 1: 1s wait, 1s writing
        { type: 'tool-call', id: 'c1', at: 2000 },
        { type: 'approval-request', requestId: 'r1', at: 2100 },
        { type: 'approval-settled', requestId: 'r1', at: 9000 },
        { type: 'tool-result', id: 'c1', at: 12000 },
        ...deltas(14000, 17000),                     // call 2: 2s wait, 3s writing
    ], { type: 'result', usage: { output_tokens: 200 }, at: 17000 });
    assert.strictEqual(result.durationMs, 4000);
    assert.strictEqual(result.firstTokenMs, 3000);
    assert.strictEqual(result.tokensPerSec, 50);
});

check('live: a call that only asks for a tool counts whole', () => {
    const result = live([
        { type: 'user-message', text: 'go', at: 0 },
        { type: 'tool-call', id: 'c1', at: 1500 },   // 1.5s, no text
        { type: 'tool-result', id: 'c1', at: 5000 },
        ...deltas(5500, 7000),                       // 0.5s wait, 1.5s writing
    ], { type: 'result', usage: { output_tokens: 90 }, at: 7000 });
    assert.strictEqual(result.durationMs, 3000);
    assert.strictEqual(result.tokensPerSec, 30);
});

check('live: reasoning counted but never streamed falls back to whole calls', () => {
    const result = live(
        [{ type: 'user-message', text: 'go', at: 0 }, ...deltas(3000, 4000)],
        { type: 'result', usage: { completion_tokens: 100, reasoning_tokens: 60 }, at: 4000 },
    );
    assert.strictEqual(result.durationMs, 4000);
    assert.strictEqual(result.tokensPerSec, 25);
    assert.strictEqual(result.firstTokenMs, undefined);
});

check('live: streamed reasoning is generation, not waiting', () => {
    const result = live([
        { type: 'user-message', text: 'go', at: 0 },
        ...deltas(1000, 3000, 10, 'thinking-delta'),
        ...deltas(3100, 5000),
    ], { type: 'result', usage: { completion_tokens: 200, reasoning_tokens: 120 }, at: 5000 });
    assert.strictEqual(result.durationMs, 4000);
    assert.strictEqual(result.firstTokenMs, 1000);
    assert.strictEqual(result.tokensPerSec, 50);
});

check('live: a subagent\'s mirrored events are not this model\'s', () => {
    const result = live([
        { type: 'user-message', text: 'go', at: 0 },
        { type: 'tool-call', id: 'task', at: 500 },
        ...deltas(1000, 9000).map(event => ({ ...event, via: 'child' })),
        { type: 'tool-result', id: 'task', at: 9500 },
        ...deltas(10000, 11000),
    ], { type: 'result', usage: { output_tokens: 75 }, at: 11000 });
    // 0.5s first call (whole), then 0.5s wait and 1s writing.
    assert.strictEqual(result.durationMs, 1500);
    assert.strictEqual(result.tokensPerSec, 50);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
