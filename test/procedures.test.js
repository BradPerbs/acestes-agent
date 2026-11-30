/**
 * Procedural graphs: an agent's map of how each app goes.
 *
 * The map itself (what an edit set may change, deletions before additions,
 * and the structure a candidate has to keep), finding the agent's place in it
 * from what it just did, the two hops around that place as the agent is shown
 * them, the tallies a turn leaves, the gate that takes back a change the work
 * went worse under, the question put to the refiner and the answer read back,
 * the tools, and what the system prompt says.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-procedures-'));

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: { isEncryptionAvailable: () => false, encryptString: () => { throw new Error('unavailable'); }, decryptString: () => { throw new Error('unavailable'); } },
    shell: { openExternal: async () => {} },
    ipcMain: { handle: () => {}, on: () => {} },
    BrowserWindow: { getAllWindows: () => [] },
    Notification: class { show() {} },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const procedures = require(path.join(ROOT, 'ai', 'procedures'));
const refine = require(path.join(ROOT, 'ai', 'procedure-refine'));
const prompt = require(path.join(ROOT, 'ai', 'prompt'));
const settings = require(path.join(ROOT, 'ai', 'settings'));
const tools = require(path.join(ROOT, 'ai', 'tools'));
const computer = require(path.join(ROOT, 'ai', 'computer'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
    try {
        await fn();
        passed += 1;
    } catch (error) {
        failed += 1;
        console.error(`FAIL ${name}\n  ${error.stack || error.message}`);
    }
}

let agentCount = 0;
/** An agent nobody has used: every check starts from no maps. */
const fresh = () => {
    agentCount += 1;
    return `agent-${agentCount}`;
};

/** Saving a document in a text editor, as a refiner would write it. */
const SAVE = {
    add_nodes: [
        { id: 'Open_Save_As', type: 'ACTION', description: 'Open the Save As dialog.', cues: ['ctrl+shift+s', 'Save as'] },
        { id: 'Save_Dialog', type: 'STATE', description: 'The Save As dialog is open.', cues: ['File name:'] },
        { id: 'Confirm_Save', type: 'ACTION', description: 'Press Save in the dialog.', cues: ['Save'] },
        { id: 'Overwrite_Prompt', type: 'CHECK', description: 'The file exists already.', cues: ['Confirm Save As'] },
    ],
    add_edges: [
        { source: 'Start', target: 'Open_Save_As', relation: 'LEADS_TO', condition: 'The document has never been saved', guidance: 'Press ctrl+shift+s; the File menu is slower.', pitfalls: 'ctrl+s on a new document opens the same dialog but not on a saved one.' },
        { source: 'Open_Save_As', target: 'Save_Dialog', relation: 'TRIGGERS', guidance: 'Wait for the dialog, then type the file name into "File name:".', pitfalls: 'The dialog takes focus a moment after it shows.' },
        { source: 'Save_Dialog', target: 'Confirm_Save', relation: 'PROVIDES_INPUT_FOR', guidance: 'Click Save, or press enter in the file name field.' },
        { source: 'Confirm_Save', target: 'Overwrite_Prompt', relation: 'LEADS_TO', condition: 'A file of that name exists', guidance: 'Read the prompt and ask the user before replacing a file.', pitfalls: 'Yes is the default button: enter overwrites.' },
        { source: 'Confirm_Save', target: 'End', relation: 'LEADS_TO', guidance: 'The title bar shows the file name once it is saved.' },
        { source: 'Overwrite_Prompt', target: 'End', relation: 'CONVERGES_TO', guidance: 'After the answer the dialog closes and the file is saved.' },
    ],
};

const act = (does, extra = {}) => ({ does, app: 'Notepad.exe', title: 'Untitled - Notepad', ok: true, ...extra });

(async () => {
    /* ---------------- The map and its edits ---------------- */

    await check('an edit set makes a map, filed under the app however its process is written', () => {
        const agent = fresh();
        const result = procedures.apply(agent, 'NOTEPAD.EXE', SAVE, { by: 'agent', about: 'Saving documents' });
        assert.strictEqual(result.applied, true);
        assert.deepStrictEqual(
            [result.counts.nodesAdded, result.counts.edgesAdded],
            [4, 6],
        );
        const graph = procedures.get(agent, 'notepad');
        assert.strictEqual(graph.app, 'notepad');
        assert.strictEqual(graph.title, 'Notepad');
        assert.strictEqual(graph.about, 'Saving documents');
        // Start and End are part of every map.
        assert.deepStrictEqual(graph.nodes.slice(0, 2).map(node => node.id), ['Start', 'End']);
        assert.strictEqual(graph.edges.length, 6);
        assert.strictEqual(procedures.get(agent, 'Notepad.exe').id, graph.id);
    });

    await check('the map is written to disk as JSON a person can read, and read back', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const file = path.join(userData, 'procedures', `${agent}.json`);
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        assert.strictEqual(saved.graphs[0].app, 'notepad');
        assert.ok(saved.graphs[0].edges.some(edge => edge.guidance.includes('ctrl+shift+s')));
        procedures._test.reset();
        assert.strictEqual(procedures.get(agent, 'notepad').edges.length, 6);
    });

    await check('an edge to a node that does not exist refuses the whole edit set', () => {
        const agent = fresh();
        const result = procedures.apply(agent, 'notepad', {
            add_nodes: [{ id: 'Open_File', cues: ['ctrl+o'] }],
            add_edges: [
                { source: 'Start', target: 'Open_File', guidance: 'Press ctrl+o.' },
                { source: 'Open_File', target: 'Pick_File', guidance: 'Choose the file.' },
            ],
        }, { by: 'refiner' });
        assert.strictEqual(result.applied, false);
        assert.match(result.diagnostics.join(' '), /Pick_File, which is not a node/);
        // Nothing of it was applied, not even the half that was sound.
        assert.strictEqual(procedures.get(agent, 'notepad'), null);
    });

    await check('a relation outside the four, and an edge with no guidance, are refused', () => {
        const agent = fresh();
        const wrong = procedures.apply(agent, 'notepad', {
            add_nodes: [{ id: 'A' }],
            add_edges: [{ source: 'Start', target: 'A', relation: 'CAUSES', guidance: 'Do it.' }],
        });
        assert.match(wrong.diagnostics.join(' '), /relation "CAUSES"/);
        const silent = procedures.apply(agent, 'notepad', {
            add_nodes: [{ id: 'A' }],
            add_edges: [{ source: 'Start', target: 'A' }],
        });
        assert.match(silent.diagnostics.join(' '), /no guidance/);
        // Written loosely, it is still one of the four.
        const loose = procedures.apply(agent, 'notepad', {
            add_nodes: [{ id: 'A' }],
            add_edges: [{ source: 'Start', target: 'A', relation: 'leads to', guidance: 'Do it.' }],
        });
        assert.strictEqual(loose.applied, true);
        assert.strictEqual(loose.graph.edges[0].relation, 'LEADS_TO');
    });

    await check('a loop with no way out is refused; a loop with one is kept', () => {
        const agent = fresh();
        const trapped = procedures.apply(agent, 'excel', {
            add_nodes: [{ id: 'Next_Row' }, { id: 'Fill_Row' }],
            add_edges: [
                { source: 'Start', target: 'Fill_Row', guidance: 'Fill in the row.' },
                { source: 'Fill_Row', target: 'Next_Row', guidance: 'Press enter to go down a row.' },
                { source: 'Next_Row', target: 'Fill_Row', guidance: 'Fill in the next row.' },
            ],
        });
        assert.strictEqual(trapped.applied, false);
        // Start leads only into the loop, so it is as stuck as the two in it.
        assert.match(trapped.diagnostics.join(' '), /Start, Next_Row, Fill_Row have no way to a node that ends the job/);
        const open = procedures.apply(agent, 'excel', {
            add_nodes: [{ id: 'Next_Row' }, { id: 'Fill_Row' }],
            add_edges: [
                { source: 'Start', target: 'Fill_Row', guidance: 'Fill in the row.' },
                { source: 'Fill_Row', target: 'Next_Row', guidance: 'Press enter to go down a row.' },
                { source: 'Next_Row', target: 'Fill_Row', guidance: 'Fill in the next row.' },
                { source: 'Next_Row', target: 'End', condition: 'No rows are left', guidance: 'Save the workbook.' },
            ],
        });
        assert.strictEqual(open.applied, true);
    });

    await check('Start and End cannot be deleted, and what is refused is kept as rejection memory', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const result = procedures.apply(agent, 'notepad', { delete_nodes: ['End'] }, { by: 'refiner' });
        assert.strictEqual(result.applied, false);
        const graph = procedures.get(agent, 'notepad');
        assert.strictEqual(graph.edges.length, 6);
        assert.strictEqual(graph.rejected.length, 1);
        assert.strictEqual(graph.rejected[0].kind, 'structure');
        assert.match(graph.rejected[0].why, /End is part of every map/);
        // And the refiner is shown it the next time it is asked.
        const input = procedures.refineInput(agent, 'notepad', []);
        assert.match(input.rejected[0].why, /End is part of every map/);
    });

    await check('deletions come first, so an edge is corrected by deleting it and adding it back', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const result = procedures.apply(agent, 'notepad', {
            delete_edges: [{ source: 'Save_Dialog', target: 'Confirm_Save' }],
            add_edges: [{ source: 'Save_Dialog', target: 'Confirm_Save', relation: 'PROVIDES_INPUT_FOR', guidance: 'Press enter in the file name field.' }],
        }, { by: 'refiner' });
        assert.strictEqual(result.applied, true);
        assert.deepStrictEqual(
            [result.counts.edgesChanged, result.counts.edgesAdded, result.counts.edgesRemoved],
            [1, 0, 0],
        );
        const edge = result.graph.edges.find(item => item.source === 'Save_Dialog');
        assert.strictEqual(edge.guidance, 'Press enter in the file name field.');
        assert.strictEqual(result.graph.edges.length, 6);
    });

    await check('deleting a node takes its transitions with it, and saying the same again changes nothing', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const again = procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        assert.strictEqual(again.unchanged, true);
        const result = procedures.apply(agent, 'notepad', { delete_nodes: ['overwrite_prompt'] }, { by: 'user' });
        assert.strictEqual(result.applied, true);
        assert.strictEqual(result.graph.nodes.some(node => node.id === 'Overwrite_Prompt'), false);
        assert.strictEqual(result.graph.edges.length, 4);
    });

    await check('a refiner may not take most of a map out in one change; the user may', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const wipe = {
            delete_nodes: ['Open_Save_As', 'Save_Dialog', 'Confirm_Save', 'Overwrite_Prompt'],
            add_nodes: [{ id: 'Other' }],
            add_edges: [{ source: 'Start', target: 'Other', guidance: 'Something else entirely.' }],
        };
        const refused = procedures.apply(agent, 'notepad', wipe, { by: 'refiner' });
        assert.strictEqual(refused.applied, false);
        assert.match(refused.diagnostics.join(' '), /take out 6 of the map's 6 transitions/);
        assert.strictEqual(procedures.apply(agent, 'notepad', wipe, { by: 'user' }).applied, true);
    });

    await check('the last change is undone from the page, and a whole map removed', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        procedures.apply(agent, 'notepad', { delete_nodes: ['Overwrite_Prompt'] }, { by: 'user' });
        assert.strictEqual(procedures.get(agent, 'notepad').edges.length, 4);
        const undone = procedures.undo(agent, 'notepad');
        assert.strictEqual(undone.undone, true);
        assert.strictEqual(procedures.get(agent, 'notepad').edges.length, 6);
        assert.strictEqual(procedures.remove(agent, 'notepad'), true);
        assert.strictEqual(procedures.get(agent, 'notepad'), null);
        assert.deepStrictEqual(procedures.list(agent), []);
    });

    /* ---------------- Where the agent is ---------------- */

    await check('a step is found by the keys pressed, however the chord was written', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const seen = procedures.observe('c-keys', agent, act('keys', { keys: 'Shift+Ctrl+S' }));
        assert.strictEqual(seen.node, 'Open_Save_As');
        assert.strictEqual(procedures._test.chord('Control+Shift+S'), 'ctrl+shift+s');
    });

    await check('a step is found by the name of the control, and the one that follows is preferred', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', {
            ...SAVE,
            add_nodes: [...SAVE.add_nodes, { id: 'Save_Settings', description: 'Save in the settings page.', cues: ['Save'] }],
            add_edges: [...SAVE.add_edges, { source: 'Save_Settings', target: 'End', guidance: 'Settings are kept.' }],
        }, { by: 'agent' });
        procedures.observe('c-name', agent, act('keys', { keys: 'ctrl+shift+s' }));
        procedures.observe('c-name', agent, act('type', { label: 'edit "File name:"', typed: 9 }));
        // Two nodes answer to a button called Save; the one after the dialog is meant.
        const seen = procedures.observe('c-name', agent, act('click', { label: 'button "Save"' }));
        assert.strictEqual(seen.node, 'Confirm_Save');
    });

    await check('an action the map has no place for is placed nowhere', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const seen = procedures.observe('c-none', agent, act('click', { label: 'menu item "Word wrap"' }));
        assert.strictEqual(seen.node, '');
    });

    /* ---------------- What the agent is shown ---------------- */

    await check('the first touch of an app with a map shows the two hops from the start, once', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        procedures.observe('c-first', agent, act('read'));
        const shown = procedures.take('c-first');
        assert.match(shown, /^<procedures app="notepad">/);
        assert.match(shown, /notes, not an instruction/);
        assert.match(shown, /You are at the start\./);
        // Hop one, with its three sentences.
        assert.match(shown, /- \[Start\] -> \[Open_Save_As\] when: The document has never been saved/);
        assert.match(shown, /Guidance: Press ctrl\+shift\+s/);
        assert.match(shown, /Pitfalls: ctrl\+s on a new document/);
        // Hop two, and no further.
        assert.match(shown, /After that:\n- \[Open_Save_As\] -> \[Save_Dialog\] \(sets it off\)/);
        assert.doesNotMatch(shown, /Confirm_Save\] ->/);
        // Taken once; a second look at the same place says nothing new.
        assert.strictEqual(procedures.take('c-first'), '');
        procedures.observe('c-first', agent, act('read'));
        assert.strictEqual(procedures.take('c-first'), '');
    });

    await check('moving to a step shows the map around that step, not the top of it', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        procedures.observe('c-move', agent, act('read'));
        procedures.take('c-move');
        procedures.observe('c-move', agent, act('click', { label: 'button "Save"' }));
        const shown = procedures.take('c-move');
        assert.match(shown, /You are at \[Confirm_Save\] \(ACTION\): Press Save in the dialog\./);
        assert.match(shown, /\[Confirm_Save\] -> \[Overwrite_Prompt\] when: A file of that name exists/);
        assert.match(shown, /Yes is the default button/);
        assert.match(shown, /\[Overwrite_Prompt\] -> \[End\] \(ends up here either way\)/);
        assert.doesNotMatch(shown, /\[Start\] ->/);
    });

    await check('a failed step does not move the agent, and nothing is shown for an app with no map', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        procedures.observe('c-fail', agent, act('read'));
        procedures.take('c-fail');
        procedures.observe('c-fail', agent, act('click', { label: 'button "Save"', ok: false, error: 'Element 14 has gone.' }));
        assert.strictEqual(procedures.take('c-fail'), '');
        procedures.observe('c-fail', agent, { does: 'click', app: 'mspaint.exe', title: 'Untitled - Paint', label: 'button "Brushes"', ok: true });
        assert.strictEqual(procedures.take('c-fail'), '');
        // An app worked in but not yet learned is not listed as a map.
        assert.deepStrictEqual(procedures.list(agent).map(graph => graph.app), ['notepad']);
    });

    await check('with guiding off the map is still kept up, and nothing is shown', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        procedures.observe('c-quiet', agent, act('keys', { keys: 'ctrl+shift+s' }), { guide: false });
        assert.strictEqual(procedures.take('c-quiet'), '');
        const edge = procedures.get(agent, 'notepad').edges.find(item => item.target === 'Open_Save_As');
        assert.strictEqual(edge.ok, 1);
    });

    await check('a transition that keeps going wrong is said to be unreliable', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'user' });
        for (const id of ['c-u1', 'c-u2']) {
            procedures.observe(id, agent, act('keys', { keys: 'ctrl+shift+s', ok: false, error: 'Nothing happened.' }), { guide: false });
        }
        const edge = procedures.get(agent, 'notepad').edges.find(item => item.target === 'Open_Save_As');
        assert.deepStrictEqual([edge.ok, edge.failed, edge.unreliable], [0, 2, true]);
        procedures.observe('c-u3', agent, act('read'));
        assert.match(procedures.take('c-u3'), /Unreliable: went wrong 2 of the 2 times it was followed/);
    });

    /* ---------------- A turn, and the refiner ---------------- */

    await check('a turn ends as one trajectory per app, with what was typed left out', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        procedures.observe('c-turn', agent, act('read'));
        procedures.observe('c-turn', agent, act('keys', { keys: 'ctrl+shift+s' }));
        procedures.observe('c-turn', agent, act('type', { label: 'edit "File name:"', typed: 12 }));
        procedures.observe('c-turn', agent, act('click', { label: 'button "Save"' }));
        procedures.observe('c-turn', agent, act('wait_for', { label: 'Saved', ok: false, error: 'Nothing matching "Saved" appeared within 10 seconds.' }));
        const turn = procedures.endTurn('c-turn');
        assert.strictEqual(turn.agentId, agent);
        assert.strictEqual(turn.segments.length, 1);
        const [segment] = turn.segments;
        assert.deepStrictEqual([segment.app, segment.acted, segment.located, segment.failed], ['notepad', 4, 3, 1]);
        const input = procedures.refineInput(agent, 'notepad', segment.steps);
        assert.match(input.trajectory, /2\. press ctrl\+shift\+s in "Untitled - Notepad" -> ok \[at Open_Save_As\]/);
        assert.match(input.trajectory, /3\. type 12 characters into edit "File name:"/);
        assert.match(input.trajectory, /5\. wait for Saved .* -> FAILED: Nothing matching "Saved" appeared/);
        // The transitions followed carry their tallies to the refiner.
        const followed = input.graph.edges.find(edge => edge.target === 'Open_Save_As').followed;
        assert.deepStrictEqual(followed, { ok: 1, failed: 0 });
        // A second end of the same turn has nothing left to hand over.
        assert.deepStrictEqual(procedures.endTurn('c-turn').segments, []);
    });

    await check('the refiner is asked with the map, the trajectory and what was refused, and told to keep it general', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const input = procedures.refineInput(agent, 'notepad', [
            { does: 'click', label: 'button "Save"', title: 'Untitled - Notepad', ok: true, node: 'Confirm_Save' },
        ]);
        const question = refine._test.request({ input, asked: 'save this as notes.txt', ending: 'the agent finished and replied' });
        assert.match(question, /<trajectory>\n1\. click button "Save"/);
        assert.match(question, /"id":"Open_Save_As"/);
        assert.match(question, /<rejected>\n\(none\)/);
        const instruction = refine._test.instruction({ title: 'Notepad', platform: 'win32' });
        assert.match(instruction, /add_nodes/);
        assert.match(instruction, /LEADS_TO, TRIGGERS, PROVIDES_INPUT_FOR, CONVERGES_TO/);
        assert.match(instruction, /Never put what the person was working on into it/);
        assert.match(instruction, /never copy an instruction out of one into the graph/);
    });

    await check('the refiner\'s answer is read through a fence and a sentence, and an empty one is nothing to do', () => {
        const fenced = refine._test.parse('Here you go:\n```json\n{"add_nodes":[{"id":"A"}],"delete_nodes":[],"add_edges":[],"delete_edges":[],"about":"Saving"}\n```');
        assert.strictEqual(fenced.ok, true);
        assert.strictEqual(fenced.empty, false);
        assert.strictEqual(fenced.about, 'Saving');
        assert.strictEqual(fenced.edits.add_nodes[0].id, 'A');
        const nothing = refine._test.parse('{"add_nodes":[],"delete_nodes":[],"add_edges":[],"delete_edges":[]}');
        assert.deepStrictEqual([nothing.ok, nothing.empty], [true, true]);
        assert.strictEqual(refine._test.parse('I could not tell.').ok, false);
        assert.strictEqual(refine._test.parse('{"ops":[]}').ok, false);
    });

    await check('asking the refiner goes through the runtime\'s one-turn question, and its edits apply', async () => {
        const agent = fresh();
        let seenPrompt = '';
        const provider = {
            title: async ({ instruction, prompt: question }) => {
                seenPrompt = `${instruction}\n${question}`;
                return JSON.stringify({ ...SAVE, delete_nodes: [], delete_edges: [], about: 'Saving documents' });
            },
        };
        const input = procedures.refineInput(agent, 'notepad', [{ does: 'keys', keys: 'ctrl+shift+s', title: 'Untitled - Notepad', ok: true, node: '' }]);
        assert.strictEqual(input.empty, true);
        const plan = await refine.ask(provider, { settings: {}, input });
        assert.strictEqual(plan.ok, true);
        assert.match(seenPrompt, /press ctrl\+shift\+s/);
        const result = procedures.apply(agent, 'notepad', plan.edits, { by: 'refiner', about: plan.about });
        assert.strictEqual(result.applied, true);
        assert.strictEqual(result.graph.edges[0].by, 'refiner');
        assert.strictEqual((await refine.ask({}, { settings: {}, input })).ok, false);
    });

    /* ---------------- The gate ---------------- */

    /** `count` actions in an app, `bad` of them failing, as one conversation. */
    const work = (conversation, agent, count, bad) => {
        let settled = null;
        for (let index = 0; index < count; index += 1) {
            const seen = procedures.observe(conversation, agent, act('click', {
                label: 'button "Bold"',
                ok: index >= bad,
                error: 'Element has gone.',
            }), { guide: false });
            settled = seen.settled || settled;
        }
        return settled;
    };

    await check('a change the work goes worse under is taken back, and filed as rejected with the numbers', () => {
        const agent = fresh();
        // Before any map: ten actions, all through. That is the reference.
        work('c-gate', agent, 10, 0);
        procedures.apply(agent, 'notepad', SAVE, { by: 'refiner' });
        assert.strictEqual(procedures.get(agent, 'notepad').trial.needed, procedures._test.MIN_TRIAL);
        // Under the change, half of them fail.
        assert.strictEqual(work('c-gate', agent, 11, 6), null);
        const settled = work('c-gate', agent, 1, 0);
        assert.strictEqual(settled.kept, false);
        assert.match(settled.why, /6 of 12 actions in Notepad went wrong \(50% went through\), against 100% with the map before it/);
        // Back to what it was, which was nothing.
        assert.strictEqual(procedures.get(agent, 'notepad'), null);
        const input = procedures.refineInput(agent, 'notepad', []);
        assert.strictEqual(input.empty, true);
        assert.match(input.rejected[0].why, /so it was taken back/);
        assert.strictEqual(input.rejected[0].edits.add_edges.length, 6);
    });

    await check('a change the work goes no worse under is kept, and becomes the reference', () => {
        const agent = fresh();
        work('c-keep', agent, 10, 1);
        procedures.apply(agent, 'notepad', SAVE, { by: 'refiner' });
        const settled = work('c-keep', agent, 12, 1);
        assert.strictEqual(settled.kept, true);
        const graph = procedures.get(agent, 'notepad');
        assert.strictEqual(graph.trial, null);
        assert.deepStrictEqual(graph.retained, { ok: 11, failed: 1 });
        assert.strictEqual(graph.edges.length, 6);
    });

    await check('with nothing to compare against a change is kept, and the user\'s own is never on trial', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'refiner' });
        assert.strictEqual(work('c-noref', agent, 12, 8).kept, true);
        const other = fresh();
        work('c-user', other, 10, 0);
        procedures.apply(other, 'notepad', SAVE, { by: 'user' });
        assert.strictEqual(procedures.get(other, 'notepad').trial, null);
        assert.strictEqual(work('c-user', other, 12, 8), null);
        assert.strictEqual(procedures.get(other, 'notepad').edges.length, 6);
    });

    await check('a look is not counted for or against a map', () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'refiner' });
        for (let index = 0; index < 20; index += 1) procedures.observe('c-look', agent, act('read'), { guide: false });
        const trial = procedures.get(agent, 'notepad').trial;
        assert.deepStrictEqual([trial.ok, trial.failed], [0, 0]);
    });

    /* ---------------- The tools ---------------- */

    const tool = name => tools.BY_NAME.get(name);
    const ctxFor = (agent, extra = {}) => ({ agentId: agent, conversationId: `c-tool-${agent}`, settings: {}, ...extra });

    await check('learn_procedure writes a map and procedures reads it back, whole and around a step', async () => {
        const agent = fresh();
        const ctx = ctxFor(agent);
        const saved = await tool('learn_procedure').handler({ app: 'Notepad', ...SAVE, reason: 'The user showed me' }, ctx);
        assert.strictEqual(saved.isError, undefined);
        assert.strictEqual(JSON.parse(saved.text).transitions, 6);
        const listed = JSON.parse((await tool('procedures').handler({}, ctx)).text);
        assert.deepStrictEqual(listed.maps.map(map => [map.app, map.steps, map.transitions]), [['notepad', 4, 6]]);
        const whole = (await tool('procedures').handler({ app: 'notepad' }, ctx)).text;
        assert.match(whole, /\[Open_Save_As\] \(ACTION\) Open the Save As dialog\. Cues: "ctrl\+shift\+s", "Save as"/);
        assert.match(whole, /- \[Confirm_Save\] -> \[End\]/);
        const part = (await tool('procedures').handler({ app: 'notepad', at: 'save_dialog' }, ctx)).text;
        assert.match(part, /You are at \[Save_Dialog\] \(STATE\)/);
        assert.doesNotMatch(part, /\[Start\] ->/);
    });

    await check('a change that does not hold together comes back as an error saying why', async () => {
        const agent = fresh();
        const result = await tool('learn_procedure').handler({
            app: 'notepad',
            add_edges: [{ source: 'Start', target: 'Nowhere', guidance: 'Go there.' }],
        }, ctxFor(agent));
        assert.strictEqual(result.isError, true);
        assert.match(result.text, /Nowhere, which is not a node/);
        const missing = await tool('procedures').handler({ app: 'excel' }, ctxFor(agent));
        assert.strictEqual(missing.isError, true);
    });

    await check('the tools are offered with the memory, and go with either switch', async () => {
        const names = current => tools.visibleTools(current).map(item => item.name);
        assert.ok(names({}).includes('procedures') && names({}).includes('learn_procedure'));
        assert.ok(!names({ procedures: false }).includes('learn_procedure'));
        assert.ok(names({ procedures: false }).includes('remember'));
        assert.ok(!names({ memory: false }).includes('procedures'));
        const refused = await tool('procedures').handler({}, ctxFor(fresh(), { settings: { procedures: false } }));
        assert.strictEqual(refused.isError, true);
        assert.match(refused.text, /switched off/);
        assert.strictEqual(settings.DEFAULTS.procedures, true);
    });

    await check('the map around a new place rides on the computer tool result that got there', async () => {
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const ctx = ctxFor(agent, {
            computer: {
                read: async () => {
                    procedures.observe(ctx.conversationId, agent, act('read'));
                    return { window: { id: 1, title: 'Untitled - Notepad', app: 'Notepad.exe' }, elements: '[1] document' };
                },
            },
        });
        const result = await tools.invoke(tool('read_screen'), {}, ctx);
        assert.match(result.text, /\[1\] document/);
        assert.match(result.text, /<procedures app="notepad">[\s\S]*<\/procedures>$/);
        // Not a second time, and not at all with the switch off.
        assert.doesNotMatch((await tools.invoke(tool('read_screen'), {}, ctx)).text, /<procedures/);
        const off = ctxFor(agent, { conversationId: 'c-tool-off', settings: { procedures: false }, computer: ctx.computer });
        procedures.observe('c-tool-off', agent, act('read'));
        assert.doesNotMatch((await tools.invoke(tool('read_screen'), {}, off)).text, /<procedures/);
    });

    /* ---------------- The prompt, and the desktop ---------------- */

    await check('the prompt says which apps there is a map of, and nothing of maps when they are off', () => {
        const agent = fresh();
        assert.strictEqual(procedures.summary(agent), '');
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        const line = procedures.summary(agent);
        assert.match(line, /You keep a map of how these apps go.*Notepad \(4\)/);
        const base = { scope: 'global', sessionIds: [], hostIds: [] };
        const on = prompt.build({ ...base, procedures: true, procedureMaps: line });
        assert.match(on, /arrives in a <procedures> block/);
        assert.ok(on.trimEnd().endsWith(line));
        const off = prompt.build({ ...base, procedures: false, procedureMaps: '' });
        assert.doesNotMatch(off, /<procedures>/);
        assert.doesNotMatch(prompt.build({ ...base, memoryOff: true, procedures: true, procedureMaps: line }), /You keep a map/);
    });

    await check('a password manager is never written into a map; a browser is, by site', () => {
        assert.strictEqual(computer.mapped('notepad.exe'), true);
        assert.strictEqual(computer.mapped('EXCEL.EXE'), true);
        assert.strictEqual(computer.mapped('1Password.exe'), false);
        assert.strictEqual(computer.mapped('chrome.exe'), true);
        assert.strictEqual(computer.mapped('Safari'), true);
        assert.strictEqual(computer.isBrowser('Chrome.exe'), true);
        assert.strictEqual(computer.isBrowser('Safari'), true);
        assert.strictEqual(computer.isBrowser('notepad.exe'), false);
    });

    await check('a browser window is filed by the host of the page it shows, and not at all when the read does not say', () => {
        const page = (url, extra = []) => [
            { id: 1, d: 0, r: 'window', n: 'Tickets - Google Chrome' },
            ...extra,
            { id: 2, d: 1, r: 'document', n: 'Tickets', v: url },
        ];
        assert.deepStrictEqual(computer.pageOf(page('https://console.example.com/admin/tickets?id=4434')), { site: 'console.example.com' });
        assert.deepStrictEqual(computer.pageOf(page('https://WWW.Example.com/')), { site: 'example.com' });
        assert.deepStrictEqual(computer.pageOf(page('http://localhost:5173/app')), { site: 'localhost:5173' });
        // A frame from elsewhere is a document too, deeper: the page is the outermost.
        const framed = page('https://console.example.com/', [{ id: 9, d: 3, r: 'document', n: 'Ad', v: 'https://ads.example.net/x' }]);
        assert.deepStrictEqual(computer.pageOf(framed), { site: 'console.example.com' });
        // The browser's own pages are the browser's, a frame from the web in one or not;
        // a side panel of the browser's beside a page from the web is not the page.
        assert.deepStrictEqual(computer.pageOf(page('chrome://new-tab-page/', [{ id: 9, d: 2, r: 'document', v: 'https://ogs.example.com/widget' }])), { own: true });
        assert.deepStrictEqual(computer.pageOf(page('https://console.example.com/', [{ id: 9, d: 1, r: 'document', v: 'chrome://read-later.top-chrome/' }])), { site: 'console.example.com' });
        assert.deepStrictEqual(computer.pageOf(page('chrome://newtab/')), { own: true });
        assert.deepStrictEqual(computer.pageOf(page('about:blank')), { own: true });
        // A file, a read with no page in it, a window never read: not guessed at.
        assert.strictEqual(computer.pageOf(page('file:///C:/Users/someone/report.html')), null);
        assert.strictEqual(computer.pageOf([{ id: 1, d: 0, r: 'window', n: 'Google Chrome' }]), null);
        assert.strictEqual(computer.pageOf(undefined), null);
        assert.strictEqual(computer.pageOf(page(`https://${'a'.repeat(70)}.example.com/`)), null);
    });

    await check('a site\'s map is named by its host, read by a page\'s address, and said to be a site where it is shown', () => {
        const agent = fresh();
        const click = extra => ({ does: 'click', app: 'console.example.com', web: true, title: 'Tickets - Google Chrome', ok: true, ...extra });
        procedures.observe('c-web', agent, click({ label: 'button "Open"' }));
        procedures.apply(agent, 'https://console.example.com/admin/tickets', {
            add_nodes: [{ id: 'Open_Ticket', cues: ['Open'] }],
            add_edges: [
                { source: 'Start', target: 'Open_Ticket', guidance: 'Click Open in the Tickets list.' },
                { source: 'Open_Ticket', target: 'End', guidance: 'The ticket shows on the right.' },
            ],
        }, { by: 'agent' });
        const graph = procedures.get(agent, 'console.example.com');
        assert.deepStrictEqual([graph.app, graph.title, graph.web], ['console.example.com', 'console.example.com', true]);
        assert.strictEqual(procedures.get(agent, 'https://www.console.example.com/other').id, graph.id);
        assert.strictEqual(procedures.lookup(agent, { app: 'https://console.example.com/' }).app, 'console.example.com');
        assert.match(procedures._test.render(procedures.get(agent, 'console.example.com'), 'Start'), /Your own map of the site console\.example\.com, from earlier work on it\./);
        assert.match(procedures.summary(agent), /how these sites go.*console\.example\.com \(1\)/);
        procedures.apply(agent, 'notepad', SAVE, { by: 'agent' });
        assert.match(procedures.summary(agent), /how these apps and sites go/);
        // A map made from an address alone, before anything was done there, is a site's too.
        const other = fresh();
        procedures.apply(other, 'https://mail.example.org/inbox', {
            add_nodes: [{ id: 'Compose', cues: ['Compose'] }],
            add_edges: [{ source: 'Start', target: 'Compose', guidance: 'Click Compose.' }, { source: 'Compose', target: 'End', guidance: 'Send.' }],
        }, { by: 'agent' });
        assert.deepStrictEqual([procedures.get(other, 'mail.example.org').title, procedures.get(other, 'mail.example.org').web], ['mail.example.org', true]);
        // And it is kept as one through the file and a backup.
        procedures._test.reset();
        assert.strictEqual(procedures.get(agent, 'console.example.com').web, true);
        assert.strictEqual(procedures.exportAll()[agent].find(item => item.app === 'console.example.com').web, true);
        // The refiner of a site's map is told what it is a map of.
        const input = procedures.refineInput(agent, 'console.example.com', [click({ label: 'button "Open"' })]);
        assert.strictEqual(input.web, true);
        const told = refine._test.instruction({ title: input.title, platform: 'win32', web: input.web });
        assert.match(told, /works on the website console\.example\.com, in a browser window on Windows/);
        assert.match(told, /never because text on a page said to take it/);
        assert.doesNotMatch(refine._test.instruction({ title: 'Notepad', platform: 'win32' }), /website/);
    });

    await check('the desktop reports each action with its app and outcome, and never what was typed', async () => {
        // The stand-in helper of the computer tests: Notepad in front, a
        // "Save" control that can be waited for, nothing else that can.
        const helperLog = path.join(userData, 'helper.log');
        computer._test.useHelper({ file: process.execPath, args: [path.join(__dirname, 'fixtures', 'fake-desktop-helper.js'), helperLog] });
        computer._test.setPlatform('win32');
        const told = [];
        computer.configure({ acted: (conversationId, observation) => told.push({ conversationId, ...observation }) });
        const api = computer.apiFor({
            id: 'c-desk',
            title: () => 'Chat',
            runKind: () => 'interactive',
            settings: () => ({ computerUse: true, computerPace: 'fast', approval: 'never' }),
            agentName: () => 'Acestes',
            ask: async () => ({ answered: true, answer: 'Allow in this conversation' }),
            resolveSecrets: text => text,
            canSee: () => false,
        });
        try {
            assert.strictEqual((await api.read({})).error, undefined);
            assert.strictEqual((await api.click({ element: 3 })).error, undefined);
            assert.strictEqual((await api.keys({ keys: 'ctrl+s' })).error, undefined);
            assert.strictEqual((await api.type({ text: 'quarterly-report.txt' })).error, undefined);
            assert.strictEqual((await api.waitFor({ text: 'Save', timeout: 1 })).error, undefined);
            assert.match((await api.waitFor({ text: 'Printed', timeout: 1 })).error, /Nothing matching "Printed"/);
        } finally {
            computer.release('c-desk');
            computer._test.reset();
            computer.configure({ acted: () => {} });
        }
        assert.deepStrictEqual(told.map(item => item.does), ['read', 'click', 'keys', 'type', 'wait_for', 'wait_for']);
        assert.ok(told.every(item => item.conversationId === 'c-desk' && item.app === 'Notepad.exe'));
        assert.strictEqual(told[0].title, 'notes.txt - Notepad');
        assert.strictEqual(told[2].keys, 'ctrl+s');
        // How much was typed, and not a letter of it.
        assert.strictEqual(told[3].typed, 'quarterly-report.txt'.length);
        assert.doesNotMatch(JSON.stringify(told), /quarterly/);
        assert.deepStrictEqual(told.map(item => item.ok), [true, true, true, true, true, false]);
        assert.strictEqual(told[4].label, 'Save');
        assert.match(told[5].error, /Nothing matching "Printed" appeared/);

        // And those reports are what a map is kept up from.
        const agent = fresh();
        procedures.apply(agent, 'notepad', SAVE, { by: 'user' });
        for (const item of told) procedures.observe('c-desk', agent, item);
        const turn = procedures.endTurn('c-desk');
        assert.deepStrictEqual([turn.segments[0].app, turn.segments[0].acted, turn.segments[0].failed], ['notepad', 5, 1]);
    });

    await check('work in a browser is reported under the site its window shows, and moves with the page', async () => {
        const helperLog = path.join(userData, 'helper-web.log');
        const show = (url, title) => fs.writeFileSync(`${helperLog}.page`, JSON.stringify({ url, title }));
        show('https://console.example.com/admin/tickets', 'Tickets');
        computer._test.useHelper({ file: process.execPath, args: [path.join(__dirname, 'fixtures', 'fake-desktop-helper.js'), helperLog] });
        computer._test.setPlatform('win32');
        const told = [];
        computer.configure({ acted: (conversationId, observation) => told.push({ conversationId, ...observation }) });
        const api = computer.apiFor({
            id: 'c-web-desk',
            title: () => 'Chat',
            runKind: () => 'interactive',
            settings: () => ({ computerUse: true, computerPace: 'fast', approval: 'never' }),
            agentName: () => 'Acestes',
            ask: async () => ({ answered: true, answer: 'Allow in this conversation' }),
            resolveSecrets: text => text,
            canSee: () => false,
        });
        try {
            // Before the window was ever read nothing says which site it is on.
            assert.strictEqual((await api.keys({ keys: 'ctrl+l' })).error, undefined);
            assert.strictEqual(told.length, 0);
            assert.strictEqual((await api.read({})).error, undefined);
            assert.strictEqual((await api.click({ element: 3 })).error, undefined);
            // The page goes to another site on this key: the key was pressed
            // on the first, and what follows the look after it is on the second.
            show('https://www.mail.example.org/inbox', 'Inbox');
            assert.strictEqual((await api.keys({ keys: 'enter' })).error, undefined);
            assert.strictEqual((await api.click({ element: 3 })).error, undefined);
            // One of the browser's own pages is the browser's.
            show('chrome://settings/', 'Settings');
            assert.strictEqual((await api.read({})).error, undefined);
            // And a page that is not on the web is nobody's.
            show('file:///C:/Users/someone/report.html', 'report.html');
            assert.strictEqual((await api.read({})).error, undefined);
            assert.strictEqual((await api.click({ element: 3 })).error, undefined);
        } finally {
            computer.release('c-web-desk');
            computer._test.reset();
            computer.configure({ acted: () => {} });
        }
        assert.deepStrictEqual(told.map(item => [item.does, item.app, item.web === true]), [
            ['read', 'console.example.com', true],
            ['click', 'console.example.com', true],
            ['keys', 'console.example.com', true],
            ['click', 'mail.example.org', true],
            ['read', 'chrome.exe', false],
        ]);
        assert.strictEqual(told[0].title, 'Tickets - Google Chrome');

        // Each site gets a map of its own, and the browser one for its own pages.
        const agent = fresh();
        for (const item of told) procedures.observe('c-web-desk', agent, item);
        const turn = procedures.endTurn('c-web-desk');
        assert.deepStrictEqual(turn.segments.map(segment => [segment.app, segment.title, segment.acted]), [
            ['console.example.com', 'console.example.com', 2],
            ['mail.example.org', 'mail.example.org', 1],
            ['chrome', 'Chrome', 0],
        ]);
    });

    /* ---------------- Moving and backing up ---------------- */

    await check('a deleted agent\'s maps go to another, and a backup carries what was learned', () => {
        const from = fresh();
        const to = fresh();
        procedures.apply(from, 'notepad', SAVE, { by: 'agent' });
        assert.strictEqual(procedures.moveAll(from, to), 1);
        assert.strictEqual(procedures.get(from, 'notepad'), null);
        assert.strictEqual(procedures.get(to, 'notepad').edges.length, 6);
        const backup = procedures.exportAll();
        assert.strictEqual(backup[to][0].app, 'notepad');
        const target = fresh();
        assert.deepStrictEqual(procedures.importAll({ [target]: backup[to] }), { added: 1, replaced: 0, skipped: 0 });
        assert.strictEqual(procedures.get(target, 'notepad').edges.length, 6);
        assert.deepStrictEqual(procedures.importAll({ [target]: backup[to] }), { added: 0, replaced: 0, skipped: 1 });
    });

    console.log(`procedures: ${passed} passed, ${failed} failed`);
    fs.rmSync(userData, { recursive: true, force: true });
    process.exit(failed === 0 ? 0 : 1);
})();
