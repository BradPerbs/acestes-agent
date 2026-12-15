/**
 * The transcript fold, held to the promises the panel's speed rests on.
 *
 * A long conversation stays quick because the fold leaves alone whatever an
 * event does not touch: a streamed word keeps the same list, a tool result
 * replaces one item and keeps the rest. Replaying a log and folding a batch
 * are shortcuts that change the list in place, so each is checked against
 * the plain one-event-at-a-time fold it stands in for.
 *
 * The module under test is ESM for the bundler, so it is imported
 * dynamically; everything else follows the repo's test style.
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

/** Frozen all the way down, so a fold that writes to its input throws. */
function deepFreeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const child of Object.values(value)) deepFreeze(child);
    }
    return value;
}

/** A turn with everything in it the transcript knows how to draw. */
function conversation() {
    let at = 1000;
    const next = event => ({ ...event, at: at++ });
    return [
        next({ type: 'user-message', text: 'Restart nginx on both' }),
        next({ type: 'text-delta', text: 'Checking ' }),
        next({ type: 'text-delta', text: 'first.' }),
        next({ type: 'tool-call', id: 't1', name: 'run_command', input: { command: 'systemctl status nginx', session: 's1' } }),
        next({ type: 'tool-call', id: 't2', name: 'run_command', input: { command: 'systemctl status nginx', session: 's2' } }),
        next({ type: 'approval-request', requestId: 'r1', name: 'run_command', input: { command: 'systemctl status nginx', session: 's2' }, sessionId: 's2' }),
        next({ type: 'tool-result', id: 't1', text: 'active (running)' }),
        next({ type: 'approval-settled', requestId: 'r1', status: 'approved' }),
        next({ type: 'tool-result', id: 't2', text: 'inactive', isError: true }),
        next({ type: 'question-request', requestId: 'q1', question: 'Restart it?', options: ['Yes', 'No'] }),
        next({ type: 'question-settled', requestId: 'q1', status: 'answered', answer: 'Yes' }),
        next({ type: 'assistant-text', text: 'Restarted web-02.' }),
        next({ type: 'turn-changes', turnId: 1000, files: [{ path: '/etc/nginx/nginx.conf', added: 1, removed: 1 }] }),
        next({ type: 'turn-reverted', turnId: 1000, reverted: ['/etc/nginx/nginx.conf'], failed: [] }),
        next({ type: 'result', costUsd: 0.01 }),
        next({ type: 'user-message', text: 'And the logs?' }),
        next({ type: 'thinking-delta', text: 'Look at journalctl' }),
        next({ type: 'tool-failed', name: 'read_file', message: 'no such file' }),
        next({ type: 'error', message: 'The run ended' }),
        next({ type: 'notice', text: 'Picked up after a restart.' }),
        next({ type: 'interrupted' }),
    ];
}

async function main() {
    const reducer = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'transcript-reducer.js')).href);
    const { INITIAL, applyEvent, applyBatch, replay, waitingOnUser } = reducer;
    const events = conversation();
    const oneByOne = events.reduce((state, event) => applyEvent(state, event), INITIAL);

    console.log('transcript reducer');

    // What marks a tab as waiting on the user. The same cases are put to the
    // main process's rule (archive.awaitingAnswer) in conversation-history.
    check('a chat is waiting on the user while a question or an approval stands, and not after', () => {
        let at = 1;
        const ev = event => ({ ...event, at: at++ });
        const ask = ev({ type: 'user-message', text: 'Clean up /var' });
        const question = ev({ type: 'question-request', requestId: 'q1', question: 'Delete the old logs?', options: ['Yes', 'No'] });
        const waiting = list => waitingOnUser(replay(list).items);

        assert.strictEqual(waiting([]), false, 'an empty chat');
        assert.strictEqual(waiting([ask]), false, 'working, nothing asked');
        assert.strictEqual(waiting([ask, question]), true, 'a question standing');

        const parked = [ask, question, ev({ type: 'question-settled', requestId: 'q1', status: 'parked' }), ev({ type: 'result' })];
        assert.strictEqual(waiting(parked), true, 'parked: the turn is over but the card is still up');
        assert.strictEqual(waiting([...parked, ev({ type: 'user-message', text: 'Yes' })]), false, 'the answer, sent as a message, ends it');

        assert.strictEqual(waiting([ask, question, ev({ type: 'question-settled', requestId: 'q1', status: 'answered', answer: 'Yes' })]), false, 'answered');
        assert.strictEqual(waiting([ask, question, ev({ type: 'question-settled', requestId: 'q1', status: 'dismissed' })]), false, 'stopped');

        const call = ev({ type: 'tool-call', id: 't1', name: 'run_command', input: { command: 'rm /var/log/old.log', session: 's1' } });
        const approval = ev({ type: 'approval-request', requestId: 'r1', name: 'run_command', input: { command: 'rm /var/log/old.log', session: 's1' }, sessionId: 's1' });
        assert.strictEqual(waiting([ask, call, approval]), true, 'an approval standing');
        assert.strictEqual(waiting([ask, call, approval, ev({ type: 'approval-settled', requestId: 'r1', status: 'approved' })]), false, 'approved');

        const forwarded = ev({ type: 'question-request', requestId: 'q2', question: 'Which host?', options: [], via: 'child-1' });
        assert.strictEqual(waiting([ask, forwarded]), true, 'a delegated run\'s question, drawn and answered here');
    });

    check('replaying a log gives what folding it one event at a time gives', () => {
        assert.deepStrictEqual(replay(events), oneByOne);
    });

    check('replaying does not touch the shared starting state', () => {
        replay(events);
        assert.deepStrictEqual(INITIAL.items, []);
    });

    check('a batch gives what its events one at a time give, however it is cut', () => {
        for (const size of [1, 2, 3, 5, 8, events.length]) {
            let state = INITIAL;
            for (let from = 0; from < events.length; from += size) {
                state = applyBatch(state, events.slice(from, from + size));
            }
            assert.deepStrictEqual(state, oneByOne, `batches of ${size}`);
        }
    });

    check('neither a single event nor a batch writes to the state it was given', () => {
        const frozen = deepFreeze(replay(events.slice(0, 8)));
        const rest = events.slice(8);
        assert.doesNotThrow(() => rest.reduce((state, event) => applyEvent(state, event), frozen));
        assert.doesNotThrow(() => applyBatch(frozen, rest));
    });

    check('a streamed word leaves the list, and every item in it, as it was', () => {
        const state = replay(events.slice(0, 4));
        const after = applyEvent(state, { type: 'text-delta', text: 'more', at: 1 });
        assert.strictEqual(after.items, state.items);
        assert.strictEqual(after.draft.text, 'more');
    });

    check('a result replaces its own item and keeps every other one', () => {
        const state = replay(events.slice(0, 6));
        const after = applyEvent(state, { type: 'tool-result', id: 't1', text: 'ok', at: 1 });
        assert.notStrictEqual(after.items, state.items);
        const changed = after.items.filter((item, index) => item !== state.items[index]);
        assert.strictEqual(changed.length, 1);
        assert.strictEqual(changed[0].id, 't1');
        assert.strictEqual(changed[0].status, 'done');
    });

    check('a warning is shown and the turn keeps running', () => {
        const state = replay([{ type: 'user-message', text: 'hi', at: 1 }]);
        const after = applyEvent(state, { type: 'warning', message: 'clamping SessionEnd hook timeout to 3s', at: 2 });
        assert.strictEqual(after.busy, true);
        const notice = after.items[after.items.length - 1];
        assert.strictEqual(notice.kind, 'notice');
        assert.strictEqual(notice.tone, 'warn');
    });

    check('a result lands on the call it answers, not the newest one', () => {
        const state = replay(events.slice(0, 5));
        const after = applyEvent(state, { type: 'tool-result', id: 't1', text: 'ok', at: 1 });
        assert.strictEqual(after.items.find(item => item.id === 't1').status, 'done');
        assert.strictEqual(after.items.find(item => item.id === 't2').status, 'running');
    });

    check('fragments merged into one are drawn exactly as the fragments were', () => {
        // The main process keeps a streaming block as one growing fragment
        // in the log; replaying that must match having watched it stream.
        const apart = replay([
            { type: 'user-message', text: 'hi', at: 1 },
            { type: 'text-delta', text: 'Hel', at: 2 },
            { type: 'text-delta', text: 'lo', at: 3 },
            { type: 'tool-call', id: 'x', name: 'list_hosts', input: {}, at: 4 },
        ]);
        const merged = replay([
            { type: 'user-message', text: 'hi', at: 1 },
            { type: 'text-delta', text: 'Hello', at: 2 },
            { type: 'tool-call', id: 'x', name: 'list_hosts', input: {}, at: 4 },
        ]);
        assert.deepStrictEqual(merged, apart);
        assert.strictEqual(merged.items[1].text, 'Hello');
    });

    check('a name from the runtime titles the conversation and draws nothing', () => {
        const before = replay([{ type: 'user-message', text: 'hi', at: 1 }]);
        const after = applyEvent(before, { type: 'title', title: 'Fix 502 errors on web-01', at: 2 });
        assert.strictEqual(before.title, '');
        assert.strictEqual(after.title, 'Fix 502 errors on web-01');
        assert.strictEqual(after.items, before.items, 'no row for it');
    });

    check('a subagent sent to the background keeps its row running until it reports', () => {
        const state = replay([
            { type: 'user-message', text: 'check the disks', at: 1 },
            { type: 'tool-call', id: 'agent-1', name: 'Agent', local: true, input: { description: 'Disk check' }, at: 2 },
            { type: 'task-started', taskId: 't1', toolUseId: 'agent-1', description: 'Disk check', background: true, at: 3 },
            // The call is answered straight away; the work is not done.
            { type: 'tool-result', id: 'agent-1', text: 'Async agent launched', at: 4 },
            { type: 'tool-call', id: 'bash-1', name: 'Bash', local: true, input: { command: 'df -h' }, parentId: 'agent-1', at: 5 },
            { type: 'task-progress', taskId: 't1', toolUseId: 'agent-1', description: 'Running df -h', toolUses: 1, at: 6 },
        ]);
        const agent = state.items.find(item => item.id === 'agent-1');
        assert.strictEqual(agent.status, 'done');
        assert.strictEqual(agent.task.status, 'running');
        assert.strictEqual(agent.task.background, true);
        assert.strictEqual(agent.task.activity, 'Running df -h');
        assert.strictEqual(agent.task.toolUses, 1);
        // The subagent's own call is its transcript's, not the parent's.
        assert.strictEqual(state.items.find(item => item.id === 'bash-1'), undefined);

        const ended = applyEvent(state, { type: 'task-ended', taskId: 't1', toolUseId: 'agent-1', status: 'completed', toolUses: 3, at: 7 });
        const done = ended.items.find(item => item.id === 'agent-1');
        assert.strictEqual(done.task.status, 'completed');
        assert.strictEqual(done.task.toolUses, 3);
    });

    check('a stopped turn stops the subagents still marked running', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1 },
            { type: 'tool-call', id: 'agent-1', name: 'Agent', local: true, input: {}, at: 2 },
            { type: 'task-started', taskId: 't1', toolUseId: 'agent-1', background: true, at: 3 },
            { type: 'interrupted', at: 4 },
        ]);
        assert.strictEqual(state.items.find(item => item.id === 'agent-1').task.status, 'stopped');
    });

    check('a late aborted block does not duplicate the flushed draft', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1 },
            { type: 'text-delta', text: 'Partial…', at: 2 },
            { type: 'interrupted', at: 3 },
            { type: 'assistant-text', text: 'Partial…', at: 4 },
        ]);
        const replies = state.items.filter(item => item.kind === 'assistant');
        assert.strictEqual(replies.length, 1);
        assert.strictEqual(replies[0].text, 'Partial…');
        assert.ok(state.items.some(item => item.kind === 'notice' && item.text === 'Stopped.'));
    });

    check('a narration note is drawn once, as what it said, not also as a thought', () => {
        const note = 'Staging has the key now. Approvals are a yes or no from a person.';
        const state = replay([
            { type: 'user-message', text: 'go', at: 1 },
            { type: 'thinking-start', at: 2 },
            { type: 'thinking-delta', text: note, at: 3 },
            { type: 'assistant-text', text: note, narration: true, at: 4 },
            { type: 'tool-call', id: 't1', name: 'ask_user', input: {}, at: 5 },
        ]);
        const said = state.items.filter(item => item.kind === 'assistant');
        assert.strictEqual(said.length, 1);
        assert.strictEqual(said[0].text, note);
        assert.strictEqual(said[0].thinking, '');
    });

    check('a question with a message draws the message as its words above the question', () => {
        const state = replay([
            { type: 'user-message', text: 'what are approvals?', at: 1 },
            { type: 'question-request', requestId: 'ask-1', message: 'Approvals are a yes or no from a person.', question: 'Build them next?', options: ['Yes', 'No'], at: 2 },
        ]);
        const kinds = state.items.map(item => item.kind);
        assert.deepStrictEqual(kinds.slice(-2), ['assistant', 'question']);
        assert.strictEqual(state.items[state.items.length - 2].text, 'Approvals are a yes or no from a person.');
    });

    check('tell_user draws its words as the agent\'s message and no row of its own', () => {
        const state = replay([
            { type: 'user-message', text: 'what are approvals? and set the key', at: 1 },
            { type: 'text-delta', text: 'Answering first.', at: 2 },
            { type: 'tool-call', id: 't1', name: 'tell_user', input: { text: 'Approvals are a yes or no from a person.' }, at: 3 },
            { type: 'assistant-text', text: 'Approvals are a yes or no from a person.', told: true, at: 4 },
            { type: 'tool-result', id: 't1', isError: false, text: '{"shown":true}', at: 5 },
            { type: 'tool-call', id: 't2', name: 'mcp__remote__tell_user', input: { text: 'Second.' }, at: 6 },
            { type: 'assistant-text', text: 'Second.', told: true, at: 7 },
        ]);
        assert.ok(!state.items.some(item => item.kind === 'tool'), 'no tell_user rows');
        assert.deepStrictEqual(
            state.items.filter(item => item.kind === 'assistant').map(item => item.text),
            ['Answering first.', 'Approvals are a yes or no from a person.', 'Second.'],
        );
    });

    check('a finished turn keeps its answer rate', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1000 },
            { type: 'assistant-text', text: 'Done.', at: 2000 },
            { type: 'result', subtype: 'success', usage: { output_tokens: 80 }, at: 5000 },
        ]);
        assert.deepStrictEqual(state.turnRates[1000], { tps: 20, tokens: 80, seconds: 4 });
    });

    check('figures the main process stamped win over the fallback', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1000 },
            {
                type: 'result', subtype: 'success', at: 9000,
                usage: { output_tokens: 80 }, outputTokens: 80, durationMs: 2000, tokensPerSec: 40,
            },
        ]);
        assert.deepStrictEqual(state.turnRates[1000], { tps: 40, tokens: 80, seconds: 2 });
    });

    check('the wall time comes along when the turn took longer', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1000 },
            {
                type: 'result', subtype: 'success', at: 11000,
                usage: { output_tokens: 80 }, outputTokens: 80, durationMs: 2000,
                tokensPerSec: 40, wallMs: 10000,
            },
        ]);
        assert.deepStrictEqual(state.turnRates[1000], { tps: 40, tokens: 80, seconds: 2, wall: 10 });
    });

    check('a turn with nothing to divide by keeps no rate', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1000 },
            { type: 'result', subtype: 'success', usage: null, at: 5000 },
        ]);
        assert.deepStrictEqual(state.turnRates, {});
        assert.strictEqual(state.turnStartAt, 1000);
    });

    check('a turn the runtime starts by itself is shown as work', () => {
        const state = replay([
            { type: 'user-message', text: 'go', at: 1 },
            { type: 'assistant-text', text: 'Waiting on the subagent.', at: 2 },
            { type: 'result', subtype: 'success', at: 3 },
        ]);
        assert.strictEqual(state.busy, false);
        const resumed = applyEvent(state, { type: 'turn-resumed', at: 4 });
        assert.strictEqual(resumed.busy, true);
        assert.strictEqual(resumed.items, state.items, 'no row for it');
    });

    check('a steer said mid-turn is a row of its own, and the turn and its draft go on', () => {
        const state = replay([
            { type: 'user-message', text: 'Fill in the form', at: 1 },
            { type: 'tool-call', id: 't1', name: 'click', input: { element: 3 }, at: 2 },
            { type: 'text-delta', text: 'Typing the ', at: 3 },
            { type: 'steer', text: 'use the work address', at: 4 },
        ]);
        assert.strictEqual(state.busy, true, 'still working');
        assert.strictEqual(state.draft.text, 'Typing the ', 'the reply being written is kept');
        const row = state.items.at(-1);
        assert.strictEqual(row.kind, 'steer');
        assert.strictEqual(row.text, 'use the work address');
        assert.strictEqual(state.turnStartAt, 1, 'not the start of a new turn');

        const spoken = replay([{ type: 'user-message', text: 'carry on', spoken: true, at: 1 }]);
        assert.strictEqual(spoken.items[0].spoken, true, 'a message said to the card says so');
    });

    check('a runtime that is not signed in leaves a notice with a sign-in on it', () => {
        const state = replay([
            { type: 'user-message', text: 'hi', at: 1 },
            { type: 'error', code: 'signInNeeded', provider: 'claude-code', accountId: 'default', message: 'Not signed in.', at: 2 },
            { type: 'result', subtype: 'success', isError: true, text: 'Not logged in · Please run /login', at: 3 },
        ]);
        const notices = state.items.filter(item => item.kind === 'notice');
        assert.strictEqual(notices.length, 1, 'one notice, not a second "ended early" one');
        assert.strictEqual(notices[0].tone, 'error');
        assert.deepStrictEqual(notices[0].signIn, { provider: 'claude-code', accountId: 'default' });
        assert(!state.items.some(item => item.kind === 'assistant'), 'the canned reply is not shown');
        assert.strictEqual(state.busy, false);

        const plain = replay([{ type: 'error', message: 'Something else broke', at: 1 }]);
        assert.strictEqual(plain.items[0].signIn, undefined, 'other errors carry no button');
    });

    check('a notice said mid-turn leaves the turn running; a plain one ends it', () => {
        const opening = [
            { type: 'user-message', text: 'tidy /var', at: 1 },
            { type: 'tool-call', id: 't1', name: 'run_command', input: { command: 'du -sh /var/*' }, at: 2 },
            { type: 'tool-result', id: 't1', text: '3G /var/log', at: 3 },
            { type: 'text-delta', text: 'Looking at ', at: 4 },
        ];
        const kept = replay([
            ...opening,
            { type: 'notice', tone: 'info', keepTurn: true, text: 'Earlier turns were summarised.', at: 5 },
        ]);
        assert.strictEqual(kept.busy, true, 'the working line and Stop stay');
        assert.strictEqual(kept.draft.text, 'Looking at ', 'the words being written are kept');
        assert.strictEqual(kept.items.at(-1).kind, 'notice');
        assert.strictEqual(kept.items.at(-1).text, 'Earlier turns were summarised.');

        const ended = replay([
            ...opening,
            { type: 'notice', tone: 'info', text: 'This turn was cut short when the app closed.', at: 5 },
        ]);
        assert.strictEqual(ended.busy, false, 'a turn read back unfinished is closed out');
    });

    check('what the model is in the middle of rides on the draft until the next thing happens', () => {
        const opening = [{ type: 'user-message', text: 'Fix it', at: 1 }];
        assert.strictEqual(replay(opening).draft.activity, null, 'a new turn says nothing yet');

        const thinking = replay([...opening, { type: 'thinking-delta', text: 'Hmm', at: 2 }]);
        assert.strictEqual(thinking.draft.activity.phase, 'thinking');

        const composing = replay([
            ...opening,
            { type: 'thinking-delta', text: 'Hmm', at: 2 },
            { type: 'activity', phase: 'composing', tool: 'write_file', at: 3 },
        ]);
        assert.deepStrictEqual(composing.draft.activity, { phase: 'composing', tool: 'write_file' });
        assert.strictEqual(composing.draft.thinking, 'Hmm', 'the thought it had stays');
        assert.strictEqual(composing.items.length, 1, 'and it is not a row');

        const called = applyEvent(composing, { type: 'tool-call', id: 't1', name: 'write_file', input: { path: 'a' }, at: 4 });
        assert.strictEqual(called.draft.activity, null, 'the call landing ends the writing of it');

        const summarising = replay([...opening, { type: 'activity', phase: 'compacting', at: 2 }]);
        assert.strictEqual(summarising.draft.activity.phase, 'compacting');
        const summarised = applyEvent(summarising, { type: 'activity', phase: '', at: 3 });
        assert.strictEqual(summarised.draft.activity, null, 'an empty phase says it is over');
        assert.strictEqual(summarised.busy, true, 'and the turn goes on');

        const speaking = applyEvent(thinking, { type: 'text-delta', text: 'Done', at: 3 });
        assert.strictEqual(speaking.draft.activity, null, 'words arriving are no longer thinking');
    });

    check('a user message replying to an earlier bubble keeps its quoted replyTo metadata', () => {
        const state = replay([
            { type: 'user-message', text: 'First question', at: 1 },
            { type: 'assistant-text', text: 'First answer', at: 2 },
            {
                type: 'user-message',
                text: 'Do that option',
                replyTo: { id: 'a-2-1', role: 'assistant', text: 'First answer' },
                at: 3,
            },
        ]);
        assert.strictEqual(state.items[0].replyTo, null);
        assert.deepStrictEqual(state.items[2].replyTo, {
            id: 'a-2-1',
            role: 'assistant',
            text: 'First answer',
        });
    });

    check('dismiss-notice removes an error banner by id', () => {
        const withErr = replay([
            { type: 'user-message', text: 'hi', at: 1 },
            { type: 'error', message: 'Rate limited (HTTP 429)', seq: 2, at: 2 },
        ]);
        assert.strictEqual(withErr.items.length, 2);
        assert.strictEqual(withErr.items[1].seq, 2);
        const dismissed = applyEvent(withErr, { type: 'dismiss-notice', id: 'e-2' });
        assert.strictEqual(dismissed.items.length, 1);
        assert.strictEqual(dismissed.items[0].kind, 'user');
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
