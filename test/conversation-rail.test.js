/**
 * Conversation turn rail: extracting user turns and assistant previews,
 * stripping markdown, computing wave tick widths, and clamping card placement.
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

async function main() {
    const {
        TICK_BASE_WIDTH,
        TICK_BOOKMARK_WIDTH,
        TICK_ACTIVE_WIDTH,
        TICK_PEAK_WIDTH,
        MAX_RAIL_TICKS,
        MIN_RAIL_TICKS,
        stripPreview,
        extractTurns,
        computeTickStyle,
        clampCardTop,
        computeMaxRailTicks,
        sliceRailWindow,
    } = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'conversation-rail.js')).href);

    console.log('\nconversation rail: markdown preview stripping');

    check('strips markdown formatting and collapses whitespace', () => {
        const input = '## Heading\n\nGood **idea**. Check `nginx.conf` and [the docs](https://example.com).';
        assert.strictEqual(stripPreview(input), 'Heading Good idea. Check nginx.conf and the docs.');
    });

    check('truncates long previews with an ellipsis', () => {
        const long = 'word '.repeat(80);
        const out = stripPreview(long, 40);
        assert.ok(out.length <= 42);
        assert.ok(out.endsWith('...'));
    });

    console.log('\nconversation rail: turn extraction');

    check('pairs each user turn with its assistant reply and tool count', () => {
        const items = [
            { id: 'u1', kind: 'user', text: 'maybe we can ask Chad' },
            { id: 't1', kind: 'tool', name: 'search' },
            { id: 'a1', kind: 'assistant', text: 'Good idea. Chad was copied on the email.' },
            { id: 'u2', kind: 'user', text: 'Send him a message' },
            { id: 't2', kind: 'tool', name: 'teams_send' },
            { id: 't3', kind: 'tool', name: 'teams_check' },
            { id: 'a2', kind: 'assistant', text: 'I sent Chad your message at 2:09 PM.' },
        ];
        const turns = extractTurns(items);
        assert.strictEqual(turns.length, 2);
        assert.strictEqual(turns[0].id, 'u1');
        assert.strictEqual(turns[0].prompt, 'maybe we can ask Chad');
        assert.strictEqual(turns[0].reply, 'Good idea. Chad was copied on the email.');
        assert.strictEqual(turns[0].toolCount, 1);
        assert.strictEqual(turns[1].id, 'u2');
        assert.strictEqual(turns[1].toolCount, 2);
        assert.strictEqual(turns[1].reply, 'I sent Chad your message at 2:09 PM.');
    });

    check('describes attachment-only user prompts and includes live draft on final turn', () => {
        const items = [
            { id: 'u1', kind: 'user', text: '', images: [{ name: 'error.png' }] },
        ];
        const turns = extractTurns(items, { draftText: 'Looking at the screenshot now.', busy: true });
        assert.strictEqual(turns.length, 1);
        assert.strictEqual(turns[0].prompt, 'error.png');
        assert.strictEqual(turns[0].reply, 'Looking at the screenshot now.');
        assert.strictEqual(turns[0].live, true);
    });

    console.log('\nconversation rail: wave geometry and clamping');

    check('resting ticks distinguish active, bookmarked and normal states', () => {
        assert.strictEqual(computeTickStyle(0, { activeIndex: 2 }).width, TICK_BASE_WIDTH);
        assert.strictEqual(computeTickStyle(2, { activeIndex: 2 }).width, TICK_ACTIVE_WIDTH);
        assert.strictEqual(computeTickStyle(1, { activeIndex: 2, bookmarked: true }).width, TICK_BOOKMARK_WIDTH);
    });

    check('hovered wave peaks at distance 0 and tapers symmetrically', () => {
        const d0 = computeTickStyle(5, { hoverFloat: 5 }).width;
        const d1a = computeTickStyle(4, { hoverFloat: 5 }).width;
        const d1b = computeTickStyle(6, { hoverFloat: 5 }).width;
        const d2 = computeTickStyle(3, { hoverFloat: 5 }).width;
        const d5 = computeTickStyle(0, { hoverFloat: 5 }).width;

        assert.strictEqual(d0, TICK_PEAK_WIDTH);
        assert.strictEqual(d1a, d1b);
        assert.ok(d0 > d1a && d1a > d2 && d2 > d5);
        assert.strictEqual(d5, TICK_BASE_WIDTH);
    });

    check('clampCardTop keeps the floating card inside the viewport bounds', () => {
        assert.strictEqual(clampCardTop(10, 120, 500, 12), 12);
        assert.strictEqual(clampCardTop(250, 120, 500, 12), 190);
        assert.strictEqual(clampCardTop(490, 120, 500, 12), 368);
    });

    console.log('\nconversation rail: sliding window bounds');

    check('computeMaxRailTicks caps tall panes and scales down for shorter panes', () => {
        assert.strictEqual(computeMaxRailTicks(0), MAX_RAIL_TICKS);
        assert.strictEqual(computeMaxRailTicks(1200), MAX_RAIL_TICKS);
        assert.strictEqual(computeMaxRailTicks(120), MIN_RAIL_TICKS);
        const mid = computeMaxRailTicks(400);
        assert.ok(mid >= MIN_RAIL_TICKS && mid <= MAX_RAIL_TICKS);
    });

    check('sliceRailWindow returns the full range when turns fit within maxTicks', () => {
        assert.deepStrictEqual(sliceRailWindow(0, 0, 24), { start: 0, end: 0, hasBefore: false, hasAfter: false });
        assert.deepStrictEqual(sliceRailWindow(12, 11, 24), { start: 0, end: 12, hasBefore: false, hasAfter: false });
    });

    check('sliceRailWindow centers around activeIndex and clamps cleanly at both ends', () => {
        assert.deepStrictEqual(sliceRailWindow(100, 99, 24), { start: 76, end: 100, hasBefore: true, hasAfter: false });
        assert.deepStrictEqual(sliceRailWindow(100, 0, 24), { start: 0, end: 24, hasBefore: false, hasAfter: true });
        assert.deepStrictEqual(sliceRailWindow(100, 50, 24), { start: 38, end: 62, hasBefore: true, hasAfter: true });
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
