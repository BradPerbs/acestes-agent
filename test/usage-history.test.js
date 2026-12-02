/**
 * The Usage page's arithmetic (src/renderer/lib/usage-history.js) and the
 * per-hour, per-model tally the main process keeps for it. The renderer
 * module is ESM for the bundler, so it is imported dynamically.
 */
const path = require('path');
const assert = require('assert');
const Module = require('module');
const os = require('os');
const fs = require('fs');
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

// limits.js asks electron for the user-data folder; a temp one stands in.
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-history-'));
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
    if (request === 'electron') return { app: { getPath: () => userData } };
    return originalLoad.call(this, request, parent, isMain);
};

(async () => {
    const lib = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'usage-history.js')).href);
    const limits = require('../src/main/ai/limits');

    console.log('usage history');

    check('tokens are formatted to three figures without trailing zeros', () => {
        assert.strictEqual(lib.formatTokens(4010000000), '4.01B');
        assert.strictEqual(lib.formatTokens(288000000), '288M');
        assert.strictEqual(lib.formatTokens(13300000), '13.3M');
        assert.strictEqual(lib.formatTokens(11000000), '11M');
        assert.strictEqual(lib.formatTokens(950), '950');
    });

    check('dollars to the cent, and under a cent said so', () => {
        assert.strictEqual(lib.formatUsd(1533.68), '$1,533.68');
        assert.strictEqual(lib.formatUsd(0.004), '<$0.01');
        assert.strictEqual(lib.formatUsd(0), '$0.00');
    });

    check('ticks are round and reach past the top', () => {
        assert.deepStrictEqual(lib.niceTicks(650), [0, 200, 400, 600, 800]);
        assert.deepStrictEqual(lib.niceTicks(240), [0, 100, 200, 300, 400]);
        assert.ok(lib.niceTicks(240)[4] >= 240);
    });

    check('the smooth line never dips under a run of zeros', () => {
        const d = lib.monotonePath([[0, 100], [10, 0], [20, 0], [30, 0], [40, 100]]);
        const ys = d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, index) => index % 2 === 1);
        assert.ok(Math.max(...ys) <= 100, `control point below the floor: ${d}`);
    });

    check('a 30-day range is thirty calendar days ending today', () => {
        const now = new Date(2026, 11, 2, 15, 0).getTime();
        const slots = lib.slotsFor('30d', now);
        assert.strictEqual(slots.length, 30);
        assert.strictEqual(slots[29].day, '2026-12-02');
        assert.strictEqual(slots[0].day, '2026-11-03');
    });

    check('the past 24 hours is hourly, ending this hour', () => {
        const now = new Date(2026, 11, 2, 15, 40).getTime();
        const slots = lib.slotsFor('24h', now);
        assert.strictEqual(slots.length, 24);
        assert.deepStrictEqual([slots[23].day, slots[23].hour], ['2026-12-02', '15']);
        assert.deepStrictEqual([slots[0].day, slots[0].hour], ['2026-12-01', '16']);
    });

    const now = new Date(2026, 11, 2, 15, 0).getTime();
    const history = {
        'claude-code:default': {
            '2026-12-02': {
                turns: 3, errors: 0, input: 300, output: 60, cached: 9000, cacheWrite: 600, costUsd: 3,
                hours: { 14: { turns: 1, input: 100, output: 20, cached: 3000, cacheWrite: 200, costUsd: 1 } },
                models: { 'claude-opus-5-5': { turns: 2, input: 200, output: 40, cached: 6000, cacheWrite: 400, costUsd: 2.5 } },
                convs: ['a', 'b'],
            },
            // From before models were kept: totals only.
            '2026-11-20': { turns: 2, errors: 0, input: 100, output: 10, cached: 0, costUsd: 0.5 },
        },
        'antigravity:default': {
            '2026-12-01': { turns: 1, errors: 0, input: 50, output: 5, cached: 0, costUsd: 0, models: { 'gemini-3-pro': { turns: 1, input: 50, output: 5, cached: 0, cacheWrite: 0, costUsd: 0 } }, convs: ['c'] },
        },
    };

    check('30 days adds every runtime, and counts sessions', () => {
        const data = lib.aggregate(history, { range: '30d', now });
        assert.strictEqual(data.totals.turns, 6);
        assert.strictEqual(data.totals.costUsd, 3.5);
        assert.strictEqual(data.sessions, 3);
        assert.strictEqual(data.providers.length, 2);
        const claude = data.providers.find(row => row.provider === 'claude-code');
        assert.strictEqual(claude.sessions, 2);
        assert.strictEqual(claude.columns[29].turns, 3);
    });

    check('what a day holds beyond its models is a "not recorded" row, so the rows add up', () => {
        const data = lib.aggregate(history, { range: '30d', now, provider: 'claude-code' });
        const unknown = data.models.find(entry => entry.model === '');
        const opus = data.models.find(entry => entry.model === 'claude-opus-5-5');
        assert.strictEqual(opus.totals.turns, 2);
        assert.strictEqual(unknown.totals.turns, 3);
        assert.strictEqual(Math.round((opus.totals.costUsd + unknown.totals.costUsd) * 100) / 100, 3.5);
    });

    check('the past 24 hours reads the hours, and scales the day\'s models to them', () => {
        const data = lib.aggregate(history, { range: '24h', now, provider: 'claude-code' });
        assert.strictEqual(data.totals.turns, 1);
        assert.strictEqual(data.totals.costUsd, 1);
        const sum = data.models.reduce((total, entry) => total + entry.totals.costUsd, 0);
        assert.ok(Math.abs(sum - 1) < 1e-9, `models sum to ${sum}`);
    });

    check('a provider and account filter narrow it', () => {
        const data = lib.aggregate(history, { range: '30d', now, provider: 'antigravity', account: 'default' });
        assert.strictEqual(data.totals.turns, 1);
        assert.strictEqual(lib.aggregate(history, { range: '30d', now, provider: 'antigravity', account: 'other' }).totals.turns, 0);
    });

    check('the 7-day range leaves out an older day', () => {
        assert.strictEqual(lib.aggregate(history, { range: '7d', now }).totals.turns, 4);
    });

    check('a recorded turn keeps its hour, model, cache writes and conversation', () => {
        limits._test.reset();
        const at = new Date(2026, 11, 2, 9, 30).getTime();
        limits.recordTurn('claude-code', 'acct-h', {
            usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 20 },
            costUsd: 0.25,
            model: 'opus',
            modelUsage: {
                'claude-haiku-4-5': { inputTokens: 1, outputTokens: 1, costUSD: 0.001 },
                'claude-opus-5-5': { inputTokens: 9, outputTokens: 4, cacheReadInputTokens: 100, costUSD: 0.249 },
            },
            conversationId: 'conv-1',
            at,
        });
        limits.recordTurn('claude-code', 'acct-h', { usage: { input_tokens: 1 }, conversationId: 'conv-1', at });
        const bucket = limits.history()['claude-code:acct-h']['2026-12-02'];
        assert.strictEqual(bucket.turns, 2);
        assert.strictEqual(bucket.cacheWrite, 20);
        assert.strictEqual(bucket.hours['09'].turns, 2);
        assert.strictEqual(bucket.models['claude-opus-5-5'].turns, 1);
        assert.strictEqual(bucket.models[''].turns, 1);
        assert.deepStrictEqual(bucket.convs, ['conv-1']);
        // The page's figures leave the snapshot's daily sums as they were.
        assert.deepStrictEqual(Object.keys(limits.snapshot()['claude-code:acct-h'].usage.today).sort(),
            ['cached', 'costUsd', 'errors', 'input', 'output', 'turns']);
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    try { fs.rmSync(userData, { recursive: true, force: true }); } catch { /* best effort */ }
    process.exit(failed ? 1 : 0);
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
