/**
 * Screen navigation history: pushing visits, deduping, back/forward stepping,
 * skipping closed tabs, upgrading an empty conversation tab once it receives
 * its first message, and pruning deleted conversations.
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
        createNavHistory,
        pushNavHistory,
        replaceNavHistory,
        pruneNavHistory,
        canStepNav,
        stepNavHistory,
        navEntryKey,
    } = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'nav-history.js')).href);

    console.log('\nnav history: basic stack');

    check('starts with one entry and neither direction enabled', () => {
        const state = createNavHistory({ tabId: 'home', nav: 'home' });
        assert.strictEqual(state.entries.length, 1);
        assert.strictEqual(state.index, 0);
        assert.strictEqual(canStepNav(state, -1), false);
        assert.strictEqual(canStepNav(state, 1), false);
    });

    check('pushes distinct screens and steps back and forward', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'home' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'settings' });
        state = pushNavHistory(state, { tabId: 'conv-1', conversationId: 'c1' });

        assert.strictEqual(canStepNav(state, -1), true);
        assert.strictEqual(canStepNav(state, 1), false);

        let stepped = stepNavHistory(state, -1);
        state = stepped.state;
        assert.strictEqual(stepped.entry.nav, 'settings');
        assert.strictEqual(canStepNav(state, -1), true);
        assert.strictEqual(canStepNav(state, 1), true);

        stepped = stepNavHistory(state, -1);
        state = stepped.state;
        assert.strictEqual(stepped.entry.nav, 'home');
        assert.strictEqual(canStepNav(state, -1), false);
        assert.strictEqual(canStepNav(state, 1), true);

        stepped = stepNavHistory(state, 1);
        state = stepped.state;
        assert.strictEqual(stepped.entry.nav, 'settings');
    });

    check('pushing after going back truncates forward entries', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'home' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'hosts' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'settings' });
        state = stepNavHistory(state, -1).state; // now on hosts
        state = pushNavHistory(state, { tabId: 'home', nav: 'usage' });

        assert.strictEqual(canStepNav(state, 1), false);
        assert.deepStrictEqual(state.entries.map(e => e.nav), ['home', 'hosts', 'usage']);
    });

    check('deduplicates repeated visits to the same screen', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'hosts', folderId: 'f1' });
        const same = pushNavHistory(state, { tabId: 'home', nav: 'hosts', folderId: 'f1' });
        assert.strictEqual(same, state);

        const nextFolder = pushNavHistory(state, { tabId: 'home', nav: 'hosts', folderId: 'f2' });
        assert.strictEqual(nextFolder.entries.length, 2);
        assert.notStrictEqual(navEntryKey(nextFolder.entries[0]), navEntryKey(nextFolder.entries[1]));
    });

    check('upgrades an empty conversation tab in place when it gains a conversationId', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'home' });
        state = pushNavHistory(state, { tabId: 'conv-1', conversationId: '' });
        state = pushNavHistory(state, { tabId: 'conv-1', conversationId: 'real-conv-id' });
        assert.strictEqual(state.entries.length, 2);
        assert.strictEqual(state.entries[1].conversationId, 'real-conv-id');
    });

    check('caps history length', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'p0' });
        for (let i = 1; i <= 10; i += 1) {
            state = pushNavHistory(state, { tabId: 'home', nav: `p${i}` }, 5);
        }
        assert.strictEqual(state.entries.length, 5);
        assert.strictEqual(state.index, 4);
        assert.strictEqual(state.entries[0].nav, 'p6');
        assert.strictEqual(state.entries[4].nav, 'p10');
    });

    check('replaceNavHistory swaps top entry without creating a back step', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'home' });
        state = replaceNavHistory(state, { tabId: 'term-1' });
        assert.strictEqual(state.entries.length, 1);
        assert.strictEqual(state.entries[0].tabId, 'term-1');
        assert.strictEqual(canStepNav(state, -1), false);
    });

    console.log('\nnav history: reachability and pruning');

    check('skips closed tabs when stepping back or forward', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'home' });
        state = pushNavHistory(state, { tabId: 'term-closed' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'settings' });

        const canVisit = (entry) => entry.tabId !== 'term-closed';
        assert.strictEqual(canStepNav(state, -1, canVisit), true);
        const stepped = stepNavHistory(state, -1, canVisit);
        assert.strictEqual(stepped.entry.nav, 'home');
        assert.strictEqual(stepped.state.index, 0);
    });

    check('canStepNav is false if only unreachable entries remain', () => {
        let state = createNavHistory({ tabId: 'term-closed' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'home' });
        const canVisit = (entry) => entry.tabId !== 'term-closed';
        assert.strictEqual(canStepNav(state, -1, canVisit), false);
    });

    check('pruneNavHistory removes deleted conversations and collapses adjacent duplicates', () => {
        let state = createNavHistory({ tabId: 'home', nav: 'home' });
        state = pushNavHistory(state, { tabId: 'conv-1', conversationId: 'c1' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'home' });
        state = pushNavHistory(state, { tabId: 'home', nav: 'settings' });

        state = pruneNavHistory(state, (entry) => entry.conversationId !== 'c1');
        assert.deepStrictEqual(state.entries.map(e => e.nav), ['home', 'settings']);
        assert.strictEqual(state.index, 1);
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
