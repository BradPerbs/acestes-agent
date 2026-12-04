/**
 * The look an agent's mark wears: a colour, a 3D shape, a material finish,
 * and an aura, each one of a known list, kept across a save and refused when
 * it is not one the renderer can draw. Also checks migration of legacy
 * helmet/finish records from earlier versions.
 *
 * `electron` is stubbed so the registry runs under plain node against a
 * scratch userData folder.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-agents-look-'));

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (text) => Buffer.from(`enc:${text}`, 'utf8'),
        decryptString: (buffer) => buffer.toString('utf8').slice(4),
    },
    ipcMain: { handle: () => {}, on: () => {} },
    BrowserWindow: { getAllWindows: () => [] },
    Notification: class { show() {} },
};
const originalLoad = Module._load;
Module._load = function patched(request, ...rest) {
    if (request === 'electron') return electronStub;
    return originalLoad.call(this, request, ...rest);
};

// Seed one plain legacy record (colour only) and one legacy helmet/finish record.
fs.writeFileSync(path.join(userData, 'agents.json'), JSON.stringify({
    version: 1,
    activeId: 'agent-1',
    agents: [
        { id: 'agent-1', name: 'Acestes', color: 'amber', createdAt: 1, settings: {}, mcpServers: [], sandbox: {}, hooks: [] },
        { id: 'agent-legacy', name: 'Legacy', color: 'emerald', helmet: 'viking', crest: 'horns', finish: 'solid', aura: 'embers', createdAt: 2, settings: {}, mcpServers: [], sandbox: {}, hooks: [] },
    ],
}, null, 2));

const agents = require(path.join(ROOT, 'agents'));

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

const shown = (id) => agents.snapshot().agents.find(agent => agent.id === id);

console.log('agent look');

check('an agent saved before there was a choice gets default shape and finish, and keeps its colour', () => {
    const agent = shown('agent-1');
    assert.strictEqual(agent.color, 'amber');
    assert.strictEqual(agent.shape, 'squircle');
    assert.strictEqual(agent.finish, 'satin');
    assert.strictEqual(agent.description, '');
});

check('a legacy helmet/finish record migrates cleanly to a distinct 3D shape and finish', () => {
    const agent = shown('agent-legacy');
    assert.strictEqual(agent.color, 'emerald');
    assert.strictEqual(agent.shape, 'hex');
    assert.strictEqual(agent.finish, 'gloss');
});

check('a new agent is made in the look it was given', () => {
    const result = agents.save({ name: 'Scout', color: 'black', shape: 'triangle', finish: 'glass' });
    const agent = shown(result.saved);
    assert.strictEqual(agent.color, 'black');
    assert.strictEqual(agent.shape, 'triangle');
    assert.strictEqual(agent.finish, 'glass');
});

check('an edit changes only the parts it names', () => {
    agents.save({ id: 'agent-1', shape: 'orb' });
    const agent = shown('agent-1');
    assert.strictEqual(agent.shape, 'orb');
    assert.strictEqual(agent.color, 'amber', 'the colour is untouched');
    assert.strictEqual(agent.finish, 'satin', 'the finish is untouched');
});

check('every shape can be worn and is kept', () => {
    for (const shape of ['squircle', 'orb', 'triangle', 'pebble', 'arch', 'hex', 'diamond', 'clover', 'spark', 'halo']) {
        const result = agents.save({ name: `Shape ${shape}`, shape });
        assert.strictEqual(shown(result.saved).shape, shape);
    }
});

check('an unknown shape is refused rather than stored', () => {
    agents.save({ id: 'agent-1', shape: 'fedora' });
    assert.strictEqual(shown('agent-1').shape, 'orb');

    const result = agents.save({ name: 'Odd', shape: '../../etc' });
    assert.strictEqual(shown(result.saved).shape, 'squircle');
});

check('a colour of the agent\'s own is kept, in capitals', () => {
    const result = agents.save({ name: 'Mint', color: '#3ad29f' });
    assert.strictEqual(shown(result.saved).color, '#3AD29F');

    agents.save({ id: result.saved, color: '#FF00AA' });
    assert.strictEqual(shown(result.saved).color, '#FF00AA');

    agents.save({ id: result.saved, color: 'teal' });
    assert.strictEqual(shown(result.saved).color, 'teal', 'and it can go back to one of the set');
});

check('a colour that is not a colour is refused rather than stored', () => {
    agents.save({ id: 'agent-1', color: '#FFF' });
    agents.save({ id: 'agent-1', color: 'red; background: url(x)' });
    agents.save({ id: 'agent-1', color: '#12345G' });
    assert.strictEqual(shown('agent-1').color, 'amber');

    const result = agents.save({ name: 'Unpainted', color: 'rgb(1,2,3)' });
    assert.strictEqual(shown(result.saved).color, 'sky');
});

check('the finish is kept, and one nobody can draw is refused', () => {
    const result = agents.save({ name: 'Enamel', color: 'violet', finish: 'gloss' });
    assert.strictEqual(shown(result.saved).finish, 'gloss');

    agents.save({ id: result.saved, finish: 'glitter' });
    assert.strictEqual(shown(result.saved).finish, 'gloss');

    agents.save({ id: result.saved, finish: 'glass' });
    assert.strictEqual(shown(result.saved).finish, 'glass');

    agents.save({ id: result.saved, finish: 'satin' });
    assert.strictEqual(shown(result.saved).finish, 'satin');
    assert.strictEqual(shown(result.saved).color, 'violet', 'the colour is untouched');
});

check('the description is kept, trimmed and capped, and can be emptied', () => {
    const result = agents.save({ name: 'Keeper', description: '  Web servers\n and backups  ' });
    assert.strictEqual(shown(result.saved).description, 'Web servers and backups');

    agents.save({ id: result.saved, description: 'x'.repeat(200) });
    assert.strictEqual(shown(result.saved).description.length, 60);

    agents.save({ id: result.saved, name: 'Keeper' });
    assert.strictEqual(shown(result.saved).description.length, 60, 'an edit that does not name it leaves it');

    agents.save({ id: result.saved, description: '' });
    assert.strictEqual(shown(result.saved).description, '');
});

check('the look is written to disk and read back', () => {
    const text = fs.readFileSync(path.join(userData, 'agents.json'), 'utf8');
    const saved = JSON.parse(text).agents;
    const scout = saved.find(agent => agent.name === 'Scout');
    assert.strictEqual(scout.color, 'black');
    assert.strictEqual(scout.shape, 'triangle');
    assert.strictEqual(scout.finish, 'glass');
    assert.strictEqual(saved.find(agent => agent.name === 'Mint').color, 'teal');
    assert.strictEqual(saved.find(agent => agent.name === 'Enamel').finish, 'satin');
});

console.log(`\n${passed} passed, ${failed} failed`);
fs.rmSync(userData, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
