/**
 * One runtime offered in the model menu under more than one sign-in.
 *
 * Ticking a second Claude Code account for the menu lists every model once
 * per account, and picking a row pins the conversation to that account as
 * well as the model. Checked here: the setting, the pin as the main process
 * keeps and resolves it, the agent's own account moving without dragging a
 * pinned conversation along, what is carried to the other account, and the
 * menu's rows as the renderer builds them.
 *
 * `electron` is stubbed so it runs under plain node, and the renderer's
 * modules are ESM written for the bundler, so they are imported with a
 * resolve hook that adds the extensions the bundler would.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const RENDERER = path.join(__dirname, '..', 'src', 'renderer');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-model-accounts-'));
const machineClaude = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-model-accounts-claude-'));
process.env.CLAUDE_CONFIG_DIR = machineClaude;

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: { isEncryptionAvailable: () => false, encryptString: () => { throw new Error('unavailable'); }, decryptString: () => { throw new Error('unavailable'); } },
    shell: { openExternal: async () => {} },
    ipcMain: { handle: () => {}, on: () => {} },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

// `../i18n` the way the bundler reads it, as `../i18n/index.js`.
Module.registerHooks({
    resolve(specifier, context, nextResolve) {
        try {
            return nextResolve(specifier, context);
        } catch (error) {
            if (!specifier.startsWith('.')) throw error;
            for (const suffix of ['.js', '/index.js']) {
                try {
                    return nextResolve(specifier + suffix, context);
                } catch {
                    // The next spelling.
                }
            }
            throw error;
        }
    },
});
const memoryStore = new Map();
globalThis.localStorage = {
    getItem: key => (memoryStore.has(key) ? memoryStore.get(key) : null),
    setItem: (key, value) => memoryStore.set(key, String(value)),
};
globalThis.document = { documentElement: {} };

const accounts = require(path.join(ROOT, 'ai', 'accounts'));
const settings = require(path.join(ROOT, 'ai', 'settings'));
const archive = require(path.join(ROOT, 'ai', 'archive'));
const assistant = require(path.join(ROOT, 'ai'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
    try {
        await fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.stack || error.message}`);
    }
}

const work = accounts.add({ provider: 'claude-code', label: 'Work' }).account;
const play = accounts.add({ provider: 'claude-code', label: 'Play' }).account;

(async () => {
    const importRenderer = file => import(pathToFileURL(path.join(RENDERER, 'lib', file)).href);
    const catalog = await importRenderer('ai-catalog.js');
    const usage = await importRenderer('usage-limits.js');
    const reducer = await importRenderer('transcript-reducer.js');

    console.log('\nthe setting');

    await check('the menu accounts are kept per runtime, deduplicated, and an empty list is dropped', () => {
        const clean = settings._test.sanitize({
            menuAccounts: { 'claude-code': [work.id, work.id, '', 7, play.id], bogus: ['x'], codex: [] },
        });
        assert.deepStrictEqual(clean.menuAccounts, { 'claude-code': [work.id, play.id] });
        assert.deepStrictEqual(settings._test.sanitize({ menuAccounts: ['nope'] }).menuAccounts, {});
    });

    await check('one runtime\'s list lands over the others, and is per agent', () => {
        settings.set({ menuAccounts: { 'claude-code': [work.id] } });
        const after = settings.set({ menuAccounts: { codex: ['acct-codex'] } });
        assert.deepStrictEqual(after.menuAccounts, { 'claude-code': [work.id], codex: ['acct-codex'] });
        const cleared = settings.set({ menuAccounts: { codex: [] } });
        assert.deepStrictEqual(cleared.menuAccounts, { 'claude-code': [work.id] });
        const stored = JSON.parse(fs.readFileSync(path.join(userData, 'agents.json'), 'utf8'));
        const agent = (stored.agents || []).find(entry => entry.settings?.menuAccounts);
        assert.ok(agent, 'kept with the agent, beside the account in use');
    });

    console.log('\nthe pin');

    const { conversationId } = assistant.create({ scope: 'global' });
    const conversation = assistant._test.conversation(conversationId);

    await check('picking a row from another account pins the conversation to it', () => {
        const { pinned } = assistant.setConversationModel(conversationId, {
            provider: 'claude-code', model: 'opus', effort: 'high', account: work.id,
        });
        assert.deepStrictEqual(pinned, { provider: 'claude-code', model: 'opus', effort: 'high', account: work.id });
        const effective = assistant.effectiveSettings(conversation);
        assert.strictEqual(effective.accountId, work.id);
        assert.deepStrictEqual(effective.accountEnv, { CLAUDE_CONFIG_DIR: work.home });
    });

    await check('an effort change keeps the account', () => {
        const { pinned } = assistant.setConversationModel(conversationId, { effort: 'low' });
        assert.strictEqual(pinned.account, work.id);
    });

    await check('moving to another account of the same runtime restarts its query', () => {
        settings.set({ menuAccounts: { 'claude-code': [work.id, play.id] } });
        conversation.session = { setModel: () => {}, setEffort: () => {}, close: async () => {} };
        conversation.needsRestart = false;
        assistant.setConversationModel(conversationId, { provider: 'claude-code', model: 'opus', account: play.id });
        assert.strictEqual(conversation.needsRestart, true, 'the account is fixed in the process environment');
        conversation.session = null;
        conversation.needsRestart = false;
    });

    await check('flipping bare mode drops the CLI-side session so the new offering applies', () => {
        conversation.session = { setModel: () => {}, setEffort: () => {}, close: async () => {} };
        conversation.providerSessionId = 'sess-123';
        conversation.needsRestart = false;
        const before = settings.get();
        const after = settings.set({ bareProvider: true });
        assistant.reconfigure(before, after, after.agentId);
        assert.strictEqual(conversation.providerSessionId, '', 'resuming would keep the old prompt and tools');
        assert.strictEqual(conversation.needsRestart, true);
        conversation.session = null;
        conversation.needsRestart = false;
        conversation.providerSessionId = '';
        settings.set({ bareProvider: false });
    });

    await check('an empty account goes back to the agent\'s own choice', () => {
        const { pinned } = assistant.setConversationModel(conversationId, { provider: 'claude-code', model: 'opus', account: '' });
        assert.strictEqual(pinned.account, undefined);
        assert.strictEqual(assistant.effectiveSettings(conversation).accountId, accounts.DEFAULT_ID);
    });

    await check('a change of runtime that names no account drops it', () => {
        assistant.setConversationModel(conversationId, { provider: 'claude-code', model: 'opus', account: work.id });
        const { pinned } = assistant.setConversationModel(conversationId, { provider: 'codex', model: 'gpt-5' });
        assert.strictEqual(pinned.account, undefined, 'an account belongs to its runtime');
    });

    await check('an account removed since falls back to the agent\'s own, not the machine\'s', () => {
        settings.set({ accounts: { 'claude-code': play.id } });
        conversation.settingsPatch = { provider: 'claude-code', model: 'opus', account: 'acct-gone' };
        assert.strictEqual(assistant.effectiveSettings(conversation).accountId, play.id);
        settings.set({ accounts: { 'claude-code': 'default' } });
    });

    await check('the agent\'s account moving leaves a conversation pinned to its own alone', () => {
        const other = assistant.create({ scope: 'global' }).conversationId;
        const following = assistant._test.conversation(other);
        conversation.settingsPatch = { provider: 'claude-code', model: 'opus', account: work.id };
        for (const entry of [conversation, following]) {
            entry.provider = 'claude-code';
            entry.session = { setModel: () => {}, setEffort: () => {}, close: async () => {} };
            entry.needsRestart = false;
        }
        const before = settings.get();
        const after = settings.set({ accounts: { 'claude-code': play.id } });
        assistant.reconfigure(before, after, after.agentId);
        assert.strictEqual(following.needsRestart, true, 'one following the agent moves with it');
        assert.strictEqual(conversation.needsRestart, false, 'one pinned to an account stays on it');
        for (const entry of [conversation, following]) entry.session = null;
        settings.set({ accounts: { 'claude-code': 'default' } });
    });

    await check('unticking a conversation\'s account puts it back on the agent\'s, and restarts it', () => {
        settings.set({ menuAccounts: { 'claude-code': [work.id, play.id] } });
        conversation.settingsPatch = { provider: 'claude-code', model: 'opus', account: work.id };
        conversation.provider = 'claude-code';
        conversation.session = { setModel: () => {}, setEffort: () => {}, close: async () => {} };
        conversation.needsRestart = false;
        assert.strictEqual(assistant.effectiveSettings(conversation).accountId, work.id);
        const before = settings.get();
        const after = settings.set({ menuAccounts: { 'claude-code': [play.id] } });
        assistant.reconfigure(before, after, after.agentId);
        assert.strictEqual(assistant.effectiveSettings(conversation).accountId, accounts.DEFAULT_ID, 'an unticked account is not used');
        assert.strictEqual(conversation.needsRestart, true);
        conversation.session = null;
        conversation.needsRestart = false;
    });

    await check('the pin survives the archive, account and all', () => {
        conversation.settingsPatch = { provider: 'claude-code', model: 'opus', account: work.id };
        const record = archive.pack(conversation);
        const back = archive.unpack(JSON.parse(JSON.stringify(record)), 'claude-code');
        assert.deepStrictEqual(back.settingsPatch, { provider: 'claude-code', model: 'opus', account: work.id });
    });

    await check('what was said before the latest message is what goes to the other account', () => {
        const id = assistant.create({ scope: 'global' }).conversationId;
        const emit = event => assistant._test.emit(id, event);
        emit({ type: 'user-message', text: 'Check the disks' });
        emit({ type: 'tool-call', id: 'c1', name: 'run_command', input: { command: 'df -h' } });
        emit({ type: 'tool-result', id: 'c1', text: '/dev/sda1 40%' });
        emit({ type: 'assistant-text', text: 'Disks are at 40%.' });
        emit({ type: 'result', costUsd: 0 });
        emit({ type: 'user-message', text: 'And memory?' });
        const said = assistant._test.saidBefore(id);
        assert.match(said, /Check the disks/);
        assert.match(said, /Disks are at 40%/);
        assert.doesNotMatch(said, /And memory/, 'the latest message goes on its own');
        assert.doesNotMatch(said, /df -h/, 'messages only');
    });

    await check('an account this conversation\'s agent has not ticked is not pinned', () => {
        // The menu once offered the selected agent's ticks in another agent's
        // tab; the pin was kept, the chip named it, and every turn still went
        // to the agent's own account, the one at its limit.
        settings.set({ accounts: { 'claude-code': play.id }, menuAccounts: { 'claude-code': [] } });
        const id = assistant.create({ scope: 'global' }).conversationId;
        const entry = assistant._test.conversation(id);
        const { pinned } = assistant.setConversationModel(id, { provider: 'claude-code', model: 'opus', account: 'default' });
        assert.strictEqual(pinned.account, undefined, 'not offered for this agent, so not kept');
        assert.strictEqual(assistant.effectiveSettings(entry).accountId, play.id);
        settings.set({ menuAccounts: { 'claude-code': ['default'] } });
        const again = assistant.setConversationModel(id, { provider: 'claude-code', model: 'opus', account: 'default' });
        assert.strictEqual(again.pinned.account, 'default', 'kept once it is ticked');
        assert.strictEqual(assistant.effectiveSettings(entry).accountId, accounts.DEFAULT_ID);
        settings.set({ accounts: { 'claude-code': 'default' }, menuAccounts: { 'claude-code': [work.id, play.id] } });
    });

    await check('a change of model, effort or account draws a divider, but not in an empty chat', () => {
        const id = assistant.create({ scope: 'global' }).conversationId;
        const entry = assistant._test.conversation(id);
        const dividers = () => entry.events.filter(event => event.type === 'model-changed');
        assistant.setConversationModel(id, { provider: 'claude-code', model: 'opus', effort: 'high' });
        assert.strictEqual(dividers().length, 0, 'nothing said yet');
        assistant._test.emit(id, { type: 'user-message', text: 'Check the disks' });
        assistant.setConversationModel(id, { provider: 'claude-code', model: 'opus', effort: 'xhigh' });
        assert.strictEqual(dividers().at(-1)?.text, 'Switched to extra high effort');
        assistant.setConversationModel(id, { provider: 'claude-code', model: 'opus', effort: 'xhigh', account: work.id });
        assert.strictEqual(dividers().at(-1)?.text, 'Switched to Work');
        assistant.setConversationModel(id, { provider: 'claude-code', model: 'sonnet', effort: 'xhigh', account: work.id });
        assert.match(dividers().at(-1)?.text, /^Switched to (Sonnet|sonnet)/);
        const count = dividers().length;
        assistant.setConversationModel(id, { provider: 'claude-code', model: 'sonnet', effort: 'xhigh', account: work.id });
        assert.strictEqual(dividers().length, count, 'the same pick again changes nothing');
    });

    await check('the transcript draws the change as a divider that does not end the turn', () => {
        const state = reducer.replay([
            { type: 'user-message', text: 'Hi', at: 1 },
            { type: 'assistant-text', text: 'Hello', at: 2 },
            { type: 'result', costUsd: 0, at: 3 },
            { type: 'model-changed', text: 'Switched to Work', at: 4 },
        ]);
        const last = state.items.at(-1);
        assert.strictEqual(last.kind, 'divider');
        assert.strictEqual(last.text, 'Switched to Work');
    });

    console.log('\nthe menu');

    const catalogs = { 'claude-code': [{ value: 'opus', label: 'Opus 5.5' }, { value: 'sonnet', label: 'Sonnet 5' }] };
    const overview = {
        accounts: { 'claude-code': accounts.list('claude-code') },
        limits: { [`claude-code:${work.id}`]: { identity: { signedIn: true, email: 'me@work.example' } } },
    };
    const t = key => ({ 'statusBar.machine': 'This computer', 'settings.accounts.machineLogin': 'This computer’s login' }[key] || key);

    await check('with one account in the menu it is the menu it always was', () => {
        const agent = { provider: 'claude-code', providers: ['claude-code'], accounts: {}, menuAccounts: {} };
        assert.deepStrictEqual(usage.offeredAccounts(overview, agent, 'claude-code'), []);
        const rows = catalog.mergedModelRows(catalogs, ['claude-code'], agent);
        assert.deepStrictEqual(rows.map(row => row.key), ['claude-code:opus', 'claude-code:sonnet']);
        assert.ok(rows.every(row => row.account === undefined));
    });

    await check('two accounts ticked give two of each model, one per account', () => {
        const agent = { provider: 'claude-code', model: 'opus', providers: ['claude-code'], accounts: {}, menuAccounts: { 'claude-code': [work.id] } };
        const offered = usage.offeredAccounts(overview, agent, 'claude-code');
        assert.deepStrictEqual(offered.map(account => account.id), ['default', work.id], 'the one in use, and the one ticked');
        const names = offered.map(account => usage.accountName(account, overview.limits[`claude-code:${account.id}`], t));
        assert.deepStrictEqual(names.map(name => name.full), ['This computer’s login', 'Work · me@work.example']);
        const shape = {
            'claude-code': {
                current: usage.answeringAccount(overview, agent, 'claude-code').id,
                accounts: offered.map((account, index) => ({ id: account.id, name: names[index].full, short: names[index].short })),
            },
        };
        const rows = catalog.mergedModelRows(catalogs, ['claude-code'], agent, shape);
        assert.deepStrictEqual(rows.map(row => row.key), [
            'claude-code@default:opus', 'claude-code@default:sonnet',
            `claude-code@${work.id}:opus`, `claude-code@${work.id}:sonnet`,
        ]);
        assert.strictEqual(rows.filter(row => row.label === 'Opus 5.5').length, 2, 'Opus once per account');
        assert.strictEqual(catalog.currentModelRow(rows, agent, shape).key, 'claude-code@default:opus', 'ticked under the account answering');

        // The same conversation pinned to the work account ticks the work row.
        const pinned = { ...agent, account: work.id };
        const moved = { 'claude-code': { ...shape['claude-code'], current: usage.answeringAccount(overview, pinned, 'claude-code').id } };
        const again = catalog.mergedModelRows(catalogs, ['claude-code'], pinned, moved);
        assert.strictEqual(catalog.currentModelRow(again, pinned, moved).key, `claude-code@${work.id}:opus`);
        assert.strictEqual(catalog.currentModelRow(again, pinned, moved).accountShort, 'Work');
    });

    await check('only the ticked accounts are in the menu, whatever a conversation was pinned to', () => {
        const agent = { provider: 'claude-code', account: play.id, accounts: {}, menuAccounts: {} };
        assert.deepStrictEqual(usage.offeredAccounts(overview, agent, 'claude-code'), [], 'one ticked is the plain menu');
        assert.strictEqual(usage.answeringAccount(overview, agent, 'claude-code').id, 'default', 'an unticked pin is not used');
    });

    await check('one click on a box: tick adds, untick removes, the last one stays', () => {
        const one = { accounts: {}, menuAccounts: {} };
        // Tick the second: both in use.
        assert.deepStrictEqual(usage.toggleAccountPatch(overview, one, 'claude-code', work.id), { menuAccounts: { 'claude-code': [work.id] } });
        // The only one ticked cannot be cleared.
        assert.strictEqual(usage.toggleAccountPatch(overview, one, 'claude-code', 'default'), null);
        const both = { accounts: {}, menuAccounts: { 'claude-code': [work.id] } };
        assert.deepStrictEqual(usage.tickedAccounts(overview, both, 'claude-code').map(account => account.id), ['default', work.id]);
        // Untick the other: back to one.
        assert.deepStrictEqual(usage.toggleAccountPatch(overview, both, 'claude-code', work.id), { menuAccounts: { 'claude-code': [] } });
        // Untick the one in use: the next ticked one takes over.
        assert.deepStrictEqual(
            usage.toggleAccountPatch(overview, both, 'claude-code', 'default'),
            { accounts: { 'claude-code': work.id }, menuAccounts: { 'claude-code': [] } },
        );
        // And that lands as only the work account ticked, in main as here.
        settings.set({ accounts: { 'claude-code': 'default' }, menuAccounts: { 'claude-code': [work.id] } });
        const landed = settings.set(usage.toggleAccountPatch(overview, both, 'claude-code', 'default'));
        assert.strictEqual(landed.accounts['claude-code'], work.id);
        assert.deepStrictEqual(usage.tickedAccounts(overview, landed, 'claude-code').map(account => account.id), [work.id]);
    });

    await check('a new conversation starts on the last account only while it is still offered', () => {
        const agentId = assistant.settings.get().agentId;
        settings.set({ provider: 'claude-code', model: '', accounts: { 'claude-code': 'default' }, menuAccounts: { 'claude-code': [work.id] } });
        assistant.startModel.remember({ provider: 'claude-code', model: 'opus', account: work.id });
        assert.strictEqual(assistant.startPick(agentId).account, work.id);
        settings.set({ menuAccounts: { 'claude-code': [] } });
        assert.deepStrictEqual(assistant.startPick(agentId), { provider: 'claude-code', model: 'opus' });
        assistant.startModel.remember({ provider: 'claude-code', model: 'opus', account: 'default' });
        assert.strictEqual(assistant.startPick(agentId).account, 'default', 'the machine\'s own is in use when none is chosen');
    });

    await check('composer plan windows follow the selected model and quota group', () => {
        // Antigravity splits Gemini and Claude/GPT into two quota groups.
        const agyWindows = [
            { id: 'five_hour', label: '', minutes: 300, used: 12 },
            { id: 'seven_day', label: '', minutes: 10080, used: 84 },
            { id: 'other:five_hour', label: 'Claude & GPT', minutes: 300, used: 33 },
            { id: 'other:seven_day', label: 'Claude & GPT', minutes: 10080, used: 16 },
        ];
        assert.deepStrictEqual(
            usage.modelBarWindows(agyWindows, { provider: 'antigravity', model: 'gemini-4-neon' }).map(window => [window.id, window.used]),
            [['five_hour', 12], ['seven_day', 84]],
            'Gemini picks its own group and surfaces a tight 7d window',
        );
        assert.deepStrictEqual(
            usage.modelBarWindows(agyWindows, { provider: 'antigravity', model: 'claude-opus-4.6' }).map(window => [window.id, window.used]),
            [['other:five_hour', 33]],
            'Non-Gemini models on Antigravity pick the Claude & GPT group',
        );

        // Codex picks a matching secondary bucket (e.g. Spark) when selected.
        const codexWindows = [
            { id: 'five_hour', label: '', minutes: 300, used: 20 },
            { id: 'seven_day', label: '', minutes: 10080, used: 10 },
            { id: 'codex_bengalfox:five_hour', label: 'GPT-5.3-Codex-Spark', minutes: 300, used: 65 },
            { id: 'codex_bengalfox:seven_day', label: 'GPT-5.3-Codex-Spark', minutes: 10080, used: 40 },
        ];
        assert.deepStrictEqual(
            usage.modelBarWindows(codexWindows, { provider: 'codex', model: 'gpt-5.3-codex' }).map(window => window.id),
            ['five_hour'],
        );
        assert.deepStrictEqual(
            usage.modelBarWindows(codexWindows, { provider: 'codex', model: 'gpt-5.3-codex-spark' }).map(window => window.id),
            ['codex_bengalfox:five_hour'],
        );

        // Claude keeps plan-wide windows plus only the matching per-model weekly window.
        const claudeWindows = [
            { id: 'five_hour', label: '', minutes: 300, used: 25 },
            { id: 'seven_day', label: '', minutes: 10080, used: 40 },
            { id: 'seven_day_opus', label: '', minutes: 10080, used: 88 },
            { id: 'seven_day_sonnet', label: '', minutes: 10080, used: 90 },
            { id: 'model:fable', label: 'Fable', minutes: 10080, used: 92 },
        ];
        assert.deepStrictEqual(
            usage.selectModelWindows(claudeWindows, { provider: 'claude-code', model: 'claude-opus-4-6' }).map(window => window.id),
            ['five_hour', 'seven_day', 'seven_day_opus'],
        );
        assert.deepStrictEqual(
            usage.modelBarWindows(claudeWindows, { provider: 'claude-code', model: 'claude-opus-4-6' }).map(window => window.id),
            ['five_hour', 'seven_day_opus'],
        );
        assert.deepStrictEqual(
            usage.modelBarWindows(claudeWindows, { provider: 'claude-code', model: 'fable' }).map(window => window.id),
            ['five_hour', 'model:fable'],
        );

        // Weekly-only plans (such as Grok) still show their weekly meter.
        assert.deepStrictEqual(
            usage.modelBarWindows([{ id: 'seven_day', label: '', minutes: 10080, used: 18 }], { provider: 'grok', model: 'grok-4' }).map(window => window.id),
            ['seven_day'],
        );
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    // Best effort: on Windows the archive can still be holding the folder.
    for (const folder of [userData, machineClaude]) {
        try {
            fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        } catch {
            // Left in the temp folder.
        }
    }
    process.exit(failed > 0 ? 1 : 0);
})();
