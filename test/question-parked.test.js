/**
 * Questions asked with ask_user:
 * - MCP-hosted runtimes wait according to their own per-call timeout
 *   (4 minutes for Antigravity/Pi, 45s for Codex/ACP/etc., 12s for OpenCode),
 *   instead of parking every MCP runtime after 12 seconds.
 * - When a question does park and the user clicks an option while the turn
 *   is still writing its "waiting for your choice" line, the card settles
 *   in the transcript immediately, the answer queues until the current turn
 *   finishes, and it is delivered cleanly as the next turn without losing
 *   busy state or landing out of order before the waiting message.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-question-parked-'));

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', on: () => {}, whenReady: () => new Promise(() => {}), isPackaged: false },
    safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: text => Buffer.from(String(text), 'utf8'),
        decryptString: buffer => Buffer.from(buffer).toString('utf8'),
    },
    ipcMain: { handle: () => {}, on: () => {} },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const embeddingsPath = require.resolve(path.join(ROOT, 'ai', 'embeddings'));
require.cache[embeddingsPath] = {
    id: embeddingsPath,
    filename: embeddingsPath,
    loaded: true,
    exports: {
        MODEL: 'test-model',
        DIMS: 3,
        isReady: () => false,
        warm: () => {},
        load: async () => {},
        status: () => ({ model: 'test-model', dims: 3, loading: false, failure: '' }),
        embed: async texts => texts.map(() => Float32Array.from([1, 0, 0])),
    },
};

const starts = [];
const fake = {
    supportsImages: false,
    async start(options) {
        const session = {
            sent: [],
            send(text) { this.sent.push(text); },
            async interrupt() {},
            async close() {},
            async setModel() {},
            async setEffort() {},
        };
        starts.push({ options, session });
        return session;
    },
    async title() { return 'Usage design'; },
};

const assistant = require(path.join(ROOT, 'ai'));
for (const name of Object.keys(assistant._test.providers)) assistant._test.providers[name] = fake;
const agents = require(path.join(ROOT, 'agents'));

let passed = 0;
let failed = 0;
async function check(label, fn) {
    try {
        await fn();
        console.log(`  ok   ${label}`);
        passed += 1;
    } catch (error) {
        console.log(`  FAIL ${label}\n       ${error.stack || error.message}`);
        failed += 1;
    }
}

const tick = () => new Promise(resolve => setTimeout(resolve, 20));

(async () => {
    const agentId = agents.activeId();
    assistant.settings.set({ provider: 'antigravity', providers: ['antigravity'], approval: 'never' }, agentId);

    const { conversationId } = assistant.create({ scope: 'global' });
    const conversation = assistant._test.conversation(conversationId);

    await check('questionWaitMs scales per runtime instead of parking everything at 12s', () => {
        const signal = new AbortController().signal;
        assert.strictEqual(assistant._test.questionWaitMs(conversationId, null), 15 * 60 * 1000, 'in-process waits 15 minutes');
        conversation.provider = 'antigravity';
        assert.strictEqual(assistant._test.questionWaitMs(conversationId, signal), 4 * 60 * 1000, 'antigravity waits 4 minutes');
        conversation.provider = 'pi';
        assert.strictEqual(assistant._test.questionWaitMs(conversationId, signal), 4 * 60 * 1000, 'pi waits 4 minutes');
        conversation.provider = 'codex';
        assert.strictEqual(assistant._test.questionWaitMs(conversationId, signal), 45 * 1000, 'codex waits 45s');
        conversation.provider = 'opencode';
        assert.strictEqual(assistant._test.questionWaitMs(conversationId, signal), 12 * 1000, 'opencode stays at 12s');
        conversation.provider = 'antigravity';
    });

    await check('answering a parked question while turn 1 is still finishing queues cleanly behind it', async () => {
        const sent = await assistant.send(conversationId, 'Refactor the billing UI');
        assert.ok(sent.success, sent.message);
        const start = starts.at(-1);
        assert.strictEqual(start.session.sent.length, 1);

        // Agent calls ask_user over MCP, and the client aborts/parks the question.
        const controller = new AbortController();
        const waiting = start.options.toolContext().askUser({
            question: 'How should usage be shown to regular users?',
            options: ['Percentage bar only', 'Hidden'],
            signal: controller.signal,
        });
        const req = conversation.events.filter(event => event.type === 'question-request').at(-1);
        assert.ok(req, 'question-request emitted');

        controller.abort();
        const parkedReply = await waiting;
        assert.strictEqual(parkedReply.answered, false);
        assert.strictEqual(parkedReply.parked, true);
        assert.strictEqual(conversation.busy, true, 'turn 1 is still wrapping up');

        // User clicks an option 2 seconds later while turn 1 is still writing its waiting line.
        const taken = assistant.respondToQuestion({
            requestId: req.requestId,
            answer: 'Percentage bar only',
            chosen: true,
        });
        assert.strictEqual(taken, true, 'main claims the parked click so renderer does not send mid-turn');
        assert.strictEqual(start.session.sent.length, 1, 'not sent into the middle of turn 1');

        const settled = conversation.events.filter(event => event.type === 'question-settled' && event.requestId === req.requestId);
        assert.strictEqual(settled.at(-1).status, 'answered', 'persisted as answered in transcript');
        assert.strictEqual(settled.at(-1).answer, 'Percentage bar only');

        // Turn 1 emits its waiting line and finishes.
        start.options.onEvent({ type: 'assistant-text', text: 'Waiting for your choice on how regular users see usage.' });
        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });
        await tick();

        assert.strictEqual(conversation.busy, true, 'conversation stays busy for turn 2');
        assert.strictEqual(start.session.sent.length, 2, 'turn 2 was sent once turn 1 ended');
        assert.ok(start.session.sent[1].includes('Percentage bar only'), start.session.sent[1]);

        // Verify event order: Waiting line -> result -> user-message (never user-message before Waiting).
        const typesAfterReq = conversation.events
            .slice(conversation.events.indexOf(req))
            .map(event => event.type);
        const waitIdx = typesAfterReq.indexOf('assistant-text');
        const resIdx = typesAfterReq.indexOf('result');
        const msgIdx = typesAfterReq.indexOf('user-message');
        assert.ok(waitIdx > 0 && resIdx > waitIdx && msgIdx > resIdx, `expected assistant-text -> result -> user-message, got ${typesAfterReq.join(' -> ')}`);

        // Turn 2 finishes normally.
        start.options.onEvent({ type: 'assistant-text', text: 'Refactoring to a percentage bar now.' });
        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });
        assert.strictEqual(conversation.busy, false);
    });

    await check('answering a parked question after turn 1 already ended delivers right away', async () => {
        const start = starts.at(-1);
        await assistant.send(conversationId, 'Next step');
        const controller = new AbortController();
        const waiting = start.options.toolContext().askUser({
            question: 'Which environment?',
            options: ['Staging', 'Production'],
            signal: controller.signal,
        });
        const req = conversation.events.filter(event => event.type === 'question-request').at(-1);
        controller.abort();
        await waiting;
        start.options.onEvent({ type: 'assistant-text', text: 'Waiting for which environment.' });
        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });
        assert.strictEqual(conversation.busy, false);

        const before = start.session.sent.length;
        const taken = assistant.respondToQuestion({ requestId: req.requestId, answer: 'Staging', chosen: true });
        assert.strictEqual(taken, true);
        await tick();
        assert.strictEqual(start.session.sent.length, before + 1);
        assert.ok(start.session.sent.at(-1).includes('Staging'));
        assert.strictEqual(conversation.busy, true);

        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });
        assert.strictEqual(conversation.busy, false);
    });

    await check('answering a parked question restored from disk (not in memory map) still settles and sends', async () => {
        const start = starts.at(-1);
        const before = start.session.sent.length;
        // Simulate a conversation loaded from history with a parked card.
        assistant._test.emit(conversationId, {
            type: 'question-request',
            requestId: 'ask-restored-1',
            question: 'Deploy now?',
            options: ['Yes', 'No'],
            secret: false,
            secretName: '',
        });
        assistant._test.emit(conversationId, {
            type: 'question-settled',
            requestId: 'ask-restored-1',
            status: 'parked',
            answer: '',
        });

        const taken = assistant.respondToQuestion({ requestId: 'ask-restored-1', answer: 'Yes', chosen: true });
        assert.strictEqual(taken, true);
        await tick();
        assert.strictEqual(start.session.sent.length, before + 1);
        assert.ok(start.session.sent.at(-1).includes('Yes'));
        const settled = conversation.events.filter(event => event.type === 'question-settled' && event.requestId === 'ask-restored-1').at(-1);
        assert.strictEqual(settled.status, 'answered');
        assert.strictEqual(settled.answer, 'Yes');

        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });
    });

    await check('stopping a turn drops any queued parked answer rather than firing after stop', async () => {
        const start = starts.at(-1);
        await assistant.send(conversationId, 'Another task');
        const controller = new AbortController();
        const waiting = start.options.toolContext().askUser({
            question: 'Keep going?',
            options: ['Yes', 'No'],
            signal: controller.signal,
        });
        const req = conversation.events.filter(event => event.type === 'question-request').at(-1);
        controller.abort();
        await waiting;

        const before = start.session.sent.length;
        assert.strictEqual(assistant.respondToQuestion({ requestId: req.requestId, answer: 'Yes', chosen: true }), true);
        await assistant.interrupt(conversationId);
        await tick();
        assert.strictEqual(start.session.sent.length, before, 'stopped turn does not flush queued answer');
        const warn = conversation.events.filter(event => event.type === 'warning').at(-1);
        assert.ok(warn && /stopped/.test(warn.message), 'tells the user the queued answer was not sent');
    });

    await check('a parked secret question is never sent as a chat message', async () => {
        const start = starts.at(-1);
        await assistant.send(conversationId, 'Need an API key');
        const controller = new AbortController();
        const waiting = start.options.toolContext().askUser({
            question: 'Paste your token',
            secret: 'my_token',
            signal: controller.signal,
        });
        const req = conversation.events.filter(event => event.type === 'question-request').at(-1);
        controller.abort();
        await waiting;
        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });

        const before = start.session.sent.length;
        const taken = assistant.respondToQuestion({ requestId: req.requestId, answer: 'super-secret-value', chosen: false });
        assert.strictEqual(taken, true);
        await tick();
        assert.strictEqual(start.session.sent.length, before, 'secret never sent as a message');
    });

    await check('a parked question answered from Telegram settles in desktop transcript and returns false for gateway sendToAgent', async () => {
        const start = starts.at(-1);
        await assistant.send(conversationId, 'From phone', [], [], [], { channel: 'telegram' });
        const controller = new AbortController();
        const waiting = start.options.toolContext().askUser({
            question: 'Restart nginx?',
            options: ['Yes', 'No'],
            signal: controller.signal,
        });
        const req = conversation.events.filter(event => event.type === 'question-request').at(-1);
        controller.abort();
        await waiting;
        start.options.onEvent({ type: 'result', subtype: 'success', isError: false, costUsd: 0 });

        const before = start.session.sent.length;
        const taken = assistant.respondToQuestion({ requestId: req.requestId, answer: 'Yes', chosen: true, by: 'telegram' });
        assert.strictEqual(taken, false, 'lets the channel gateway run its own sendToAgent/beginTurn');
        assert.strictEqual(start.session.sent.length, before, 'not double-sent by main');
        const settled = conversation.events.filter(event => event.type === 'question-settled' && event.requestId === req.requestId).at(-1);
        assert.strictEqual(settled.status, 'answered');
        assert.strictEqual(settled.by, 'telegram');
    });

    try { fs.rmSync(userData, { recursive: true, force: true }); } catch { /* Windows holds sqlite handle until exit */ }
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
