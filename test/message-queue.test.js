/**
 * Message queue drain gate tests.
 *
 * Covers the race where `window.api.ai.send` resolves before `user-message`
 * flushes into `busy = true`, plus batch-collapsed turns, send failures,
 * conversation switches, and `turnEndCount` in the transcript reducer.
 */
const path = require('path');
const assert = require('assert');
const { pathToFileURL } = require('url');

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

(async () => {
    const queueUrl = pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'message-queue.js')).href;
    const reducerUrl = pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'transcript-reducer.js')).href;
    const mq = await import(queueUrl);
    const tr = await import(reducerUrl);

    console.log('message-queue');

    check('two queued messages drain one per turn even when send resolves before busy flips', () => {
        let state = tr.INITIAL;
        let gate = null;
        let queue = [{ id: '1', text: 'first' }, { id: '2', text: 'second' }];
        const sent = [];
        let token = 0;

        // Turn 0 runs and finishes.
        state = tr.applyBatch(state, [
            { type: 'user-message', text: 'initial', at: 1 },
            { type: 'result', costUsd: 0, at: 2 },
        ]);
        assert.strictEqual(state.busy, false);
        assert.strictEqual(state.turnEndCount, 1);

        const tryDrain = () => {
            gate = mq.syncDrainGate(gate, {
                conversationId: 'c1',
                busy: state.busy,
                turnEndCount: state.turnEndCount,
            });
            if (!mq.canDrain(gate, { conversationId: 'c1', busy: state.busy, starting: false })) return null;
            const next = queue[0];
            if (!next) return null;
            queue = queue.slice(1);
            token += 1;
            gate = mq.beginDrain({
                conversationId: 'c1',
                token,
                turnEndCount: state.turnEndCount,
            });
            sent.push(next.text);
            return token;
        };

        // Turn 0 ended: drain dispatches only the first message.
        const firstToken = tryDrain();
        assert.strictEqual(firstToken, 1);
        assert.deepStrictEqual(sent, ['first']);
        assert.strictEqual(queue.length, 1);
        assert.strictEqual(mq.isDraining(gate, 'c1'), true);

        // `setQueues` re-renders before `send()` resolves: second must wait.
        assert.strictEqual(tryDrain(), null);
        assert.deepStrictEqual(sent, ['first']);

        // `send()` resolves `{ success: true }` BEFORE `user-message` flushes!
        const settled = mq.finishDrainSend(gate, {
            token: firstToken,
            ok: true,
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        gate = settled.gate;
        assert.strictEqual(settled.restore, false);
        assert.strictEqual(settled.wake, false);
        assert.strictEqual(gate.status, 'awaiting-turn');
        assert.strictEqual(mq.isDraining(gate, 'c1'), true);

        // Multiple re-renders (e.g. runs-changed, status updates) while busy is STILL false.
        assert.strictEqual(tryDrain(), null);
        assert.strictEqual(tryDrain(), null);
        assert.deepStrictEqual(sent, ['first']);
        assert.strictEqual(queue.length, 1);

        // Now `user-message` flushes and Turn 1 enters `busy = true`.
        state = tr.applyEvent(state, { type: 'user-message', text: 'first', at: 3 });
        assert.strictEqual(state.busy, true);
        assert.strictEqual(tryDrain(), null);
        assert.strictEqual(gate, null);
        assert.deepStrictEqual(sent, ['first']);

        // Turn 1 finishes: now the second message drains.
        state = tr.applyEvent(state, { type: 'result', costUsd: 0, at: 4 });
        assert.strictEqual(state.busy, false);
        assert.strictEqual(state.turnEndCount, 2);
        const secondToken = tryDrain();
        assert.strictEqual(secondToken, 2);
        assert.deepStrictEqual(sent, ['first', 'second']);
        assert.strictEqual(queue.length, 0);
    });

    check('busy flipping true before send resolves still holds the second message until turn ends', () => {
        let state = tr.applyBatch(tr.INITIAL, [
            { type: 'user-message', text: 'initial', at: 1 },
            { type: 'result', costUsd: 0, at: 2 },
        ]);
        let gate = mq.beginDrain({
            conversationId: 'c1',
            token: 1,
            turnEndCount: state.turnEndCount,
        });

        // `user-message` arrives before `send()` finishes (e.g. slow memory lookup).
        state = tr.applyEvent(state, { type: 'user-message', text: 'first', at: 3 });
        gate = mq.syncDrainGate(gate, {
            conversationId: 'c1',
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(gate.status, 'sending');
        assert.strictEqual(gate.sawBusy, true);

        // `send()` resolves while busy is already true: gate clears, busy takes over.
        const settled = mq.finishDrainSend(gate, {
            token: 1,
            ok: true,
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(settled.gate, null);
        assert.strictEqual(mq.canDrain(settled.gate, { conversationId: 'c1', busy: state.busy, starting: false }), false);
    });

    check('same-batch start and end advances turnEndCount so the queue does not stall', () => {
        let state = tr.applyBatch(tr.INITIAL, [
            { type: 'user-message', text: 'initial', at: 1 },
            { type: 'result', costUsd: 0, at: 2 },
        ]);
        let gate = mq.beginDrain({
            conversationId: 'c1',
            token: 1,
            turnEndCount: state.turnEndCount,
        });

        // `send()` resolves while busy is still false.
        let settled = mq.finishDrainSend(gate, {
            token: 1,
            ok: true,
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        gate = settled.gate;
        assert.strictEqual(gate.status, 'awaiting-turn');

        // Turn 1 starts AND finishes inside one batch (busy never renders true).
        state = tr.applyBatch(state, [
            { type: 'user-message', text: 'first', at: 3 },
            { type: 'result', costUsd: 0, at: 4 },
        ]);
        assert.strictEqual(state.busy, false);
        assert.strictEqual(state.turnEndCount, 2);

        gate = mq.syncDrainGate(gate, {
            conversationId: 'c1',
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(gate, null);
        assert.strictEqual(mq.canDrain(gate, { conversationId: 'c1', busy: state.busy, starting: false }), true);
    });

    check('same-batch start and end finishing before send resolves asks to wake drain', () => {
        let state = tr.applyBatch(tr.INITIAL, [
            { type: 'user-message', text: 'initial', at: 1 },
            { type: 'result', costUsd: 0, at: 2 },
        ]);
        const gate = mq.beginDrain({
            conversationId: 'c1',
            token: 1,
            turnEndCount: state.turnEndCount,
        });
        state = tr.applyBatch(state, [
            { type: 'user-message', text: 'first', at: 3 },
            { type: 'result', costUsd: 0, at: 4 },
        ]);
        const settled = mq.finishDrainSend(gate, {
            token: 1,
            ok: true,
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(settled.gate, null);
        assert.strictEqual(settled.wake, true);
    });

    check('validation failure before user-message restores the message and pauses without looping', () => {
        let state = tr.applyBatch(tr.INITIAL, [
            { type: 'user-message', text: 'initial', at: 1 },
            { type: 'result', costUsd: 0, at: 2 },
        ]);
        let gate = mq.beginDrain({
            conversationId: 'c1',
            token: 1,
            turnEndCount: state.turnEndCount,
        });

        // Main refuses the send before emitting user-message, hook dispatches an idle error.
        state = tr.applyEvent(state, { type: 'error', message: 'This agent cannot read images.', at: 3 });
        assert.strictEqual(state.busy, false);
        assert.strictEqual(state.turnEndCount, 1);

        const settled = mq.finishDrainSend(gate, {
            token: 1,
            ok: false,
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        gate = settled.gate;
        assert.strictEqual(settled.restore, true);
        assert.strictEqual(gate.status, 'paused');
        assert.strictEqual(mq.isDraining(gate, 'c1'), false);

        // Re-render does not immediately retry in a loop.
        gate = mq.syncDrainGate(gate, {
            conversationId: 'c1',
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(mq.canDrain(gate, { conversationId: 'c1', busy: state.busy, starting: false }), false);

        // Once the user starts a new turn, the pause clears.
        state = tr.applyEvent(state, { type: 'user-message', text: 'manual', at: 4 });
        gate = mq.syncDrainGate(gate, {
            conversationId: 'c1',
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(gate, null);
    });

    check('failure after user-message was recorded pauses without duplicating the message', () => {
        let state = tr.applyBatch(tr.INITIAL, [
            { type: 'user-message', text: 'initial', at: 1 },
            { type: 'result', costUsd: 0, at: 2 },
        ]);
        let gate = mq.beginDrain({
            conversationId: 'c1',
            token: 1,
            turnEndCount: state.turnEndCount,
        });
        state = tr.applyBatch(state, [
            { type: 'user-message', text: 'first', at: 3 },
            { type: 'error', message: 'Provider failed to start', at: 4 },
        ]);
        const settled = mq.finishDrainSend(gate, {
            token: 1,
            ok: false,
            busy: state.busy,
            turnEndCount: state.turnEndCount,
        });
        assert.strictEqual(settled.restore, false);
        assert.strictEqual(settled.gate.status, 'paused');
    });

    check('switching conversations clears an in-flight gate and ignores stale settlement', () => {
        let gate = mq.beginDrain({
            conversationId: 'c1',
            token: 1,
            turnEndCount: 1,
        });
        gate = mq.syncDrainGate(gate, {
            conversationId: 'c2',
            busy: false,
            turnEndCount: 0,
        });
        assert.strictEqual(gate, null);
        assert.strictEqual(mq.canDrain(gate, { conversationId: 'c2', busy: false, starting: false }), true);

        const settled = mq.finishDrainSend(gate, {
            token: 1,
            ok: true,
            busy: false,
            turnEndCount: 0,
        });
        assert.strictEqual(settled.gate, null);
        assert.strictEqual(settled.restore, false);
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
})();
