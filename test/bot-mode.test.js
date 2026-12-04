/**
 * Bots mode backend support:
 *
 * - Each agent can store a `botConversationId` pinning its ongoing chat.
 * - Archive summaries keep a clean single-line `preview` from the latest
 *   user or assistant message (skipping subagent replies and markdown noise).
 * - `ai.listBotThreads()` returns one conversation per agent: its pinned
 *   bot thread if still present, otherwise its most recently updated thread,
 *   and omits agents with no messages yet.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-bot-mode-'));

const electronStub = {
    app: {
        getPath: (what) => (what === 'userData' ? userData : os.tmpdir()),
        getVersion: () => '1.0.0',
        on: () => {},
        whenReady: () => new Promise(() => {}),
    },
    safeStorage: {
        isEncryptionAvailable: () => false,
        encryptString: () => { throw new Error('unavailable'); },
        decryptString: () => { throw new Error('unavailable'); },
    },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
    ipcMain: { handle: () => {}, on: () => {} },
    BrowserWindow: { getAllWindows: () => [] },
    Notification: class { show() {} },
};

const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    if (request === '@huggingface/transformers') throw new Error('no model in tests');
    return realLoad.call(this, request, parent, isMain);
};

const fresh = (name) => {
    for (const key of Object.keys(require.cache)) {
        if (key.includes(`${path.sep}main${path.sep}`)) delete require.cache[key];
    }
    return require(path.join(ROOT, name));
};

let passed = 0;
let failed = 0;
const checkAsync = async (label, fn) => {
    try {
        await fn();
        console.log(`  ok   ${label}`);
        passed += 1;
    } catch (error) {
        console.log(`  FAIL ${label}`);
        console.log(`       ${error.stack || error.message}`);
        failed += 1;
    }
};

function makeConversation(id, { agentId, title = `Chat ${id}`, events = [], updatedAt = Date.now() } = {}) {
    return {
        id,
        agentId,
        scope: 'global',
        boundSessionId: '',
        sessionIds: [],
        hostIds: [],
        providerSessionId: '',
        provider: '',
        accountId: '',
        title,
        titleSource: '',
        createdAt: updatedAt - 1000,
        updatedAt,
        pinned: false,
        busy: false,
        events,
    };
}

async function run() {
    console.log('bot-mode.test.js');

    await checkAsync('archive.summaryOf builds clean single-line preview from latest reply and skips subagents', async () => {
        const archive = fresh('ai/archive');
        const conv = makeConversation('c-preview', {
            agentId: 'a1',
            events: [
                { type: 'user-message', text: 'Check my inbox' },
                { type: 'assistant-text', text: '### Digest\n**Your overnight digest** is `ready` with [3 items](https://example.com).' },
                { type: 'assistant-text', parentId: 'sub-1', text: 'Subagent internal chatter' },
            ],
        });
        const summary = archive.summaryOf(conv);
        assert.strictEqual(summary.preview, 'Digest Your overnight digest is ready with 3 items.');
        assert.strictEqual(summary.firstMessage, 'Check my inbox');
        assert.strictEqual(summary.lastMessage, '');
    });

    await checkAsync('agents.save persists botConversationId across restarts', async () => {
        const agents = fresh('agents');
        const created = agents.save({ name: 'Schedule Manager' });
        const id = created.saved;
        const updated = agents.save({ id, botConversationId: 'conv-pinned-1' });
        const found = updated.agents.find(a => a.id === id);
        assert.strictEqual(found.botConversationId, 'conv-pinned-1');

        const reloaded = fresh('agents');
        const persisted = reloaded.snapshot().agents.find(a => a.id === id);
        assert.strictEqual(persisted.botConversationId, 'conv-pinned-1');
    });

    await checkAsync('ai.listBotThreads picks pinned thread, falls back to latest, and omits empty agents', async () => {
        const agents = fresh('agents');
        const a1 = agents.snapshot().agents[0].id;
        const a2 = agents.save({ name: 'Slack Manager' }).saved;
        const a3 = agents.save({ name: 'Fresh Bot' }).saved;

        // Seed archived conversations directly via archive + flush, then read back via ai/index.
        const archive = fresh('ai/archive');
        const now = Date.now();
        const seeded = new Map();
        const c1Old = makeConversation('c1-old', {
            agentId: a1,
            title: 'Ongoing bot thread',
            updatedAt: now - 60_000,
            events: [
                { type: 'user-message', text: 'Morning' },
                { type: 'assistant-text', text: 'Your overnight digest is ready.' },
            ],
        });
        const c1New = makeConversation('c1-new', {
            agentId: a1,
            title: 'Side coding chat',
            updatedAt: now - 5_000,
            events: [
                { type: 'user-message', text: 'Fix lint' },
                { type: 'assistant-text', text: 'Lint fixed.' },
            ],
        });
        const c2Latest = makeConversation('c2-latest', {
            agentId: a2,
            title: 'Slack triage',
            updatedAt: now - 10_000,
            events: [
                { type: 'user-message', text: 'Any intros?' },
                { type: 'assistant-text', text: '8 intros drafted, sitting in drafts.' },
            ],
        });
        for (const c of [c1Old, c1New, c2Latest]) seeded.set(c.id, c);

        archive.setSource({
            get: id => seeded.get(id),
            all: () => [...seeded.values()],
            canRelease: () => false,
        });
        archive.load();
        archive.resume();
        for (const c of seeded.values()) archive.save(c.id);
        archive.flush();

        // Pin c1Old as a1's bot conversation; give a2 a stale deleted pin so it falls back to c2Latest.
        agents.save({ id: a1, botConversationId: 'c1-old' });
        agents.save({ id: a2, botConversationId: 'c2-deleted' });

        const ai = fresh('ai/index');
        const threads = ai.listBotThreads();

        assert.strictEqual(threads[a1].conversationId, 'c1-old');
        assert.strictEqual(threads[a1].preview, 'Your overnight digest is ready.');

        assert.strictEqual(threads[a2].conversationId, 'c2-latest');
        assert.strictEqual(threads[a2].preview, '8 intros drafted, sitting in drafts.');

        assert.strictEqual(threads[a3], undefined);
    });

    await checkAsync('archive.stub falls back to lastMessage or firstMessage when preview is absent', async () => {
        const archive = fresh('ai/archive');
        const stubbed = archive.stub({
            id: 'c-legacy',
            agentId: 'a1',
            title: 'Legacy chat',
            createdAt: 1000,
            updatedAt: 2000,
            messages: 2,
            firstMessage: 'First question',
            lastMessage: '**Follow up** message',
        });
        assert.strictEqual(archive.summaryOf(stubbed).preview, 'Follow up message');
    });

    try { fs.rmSync(userData, { recursive: true, force: true }); } catch { /* ignore on Windows */ }
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed > 0 ? 1 : 0);
}

run();
