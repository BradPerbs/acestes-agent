/**
 * Turbo computer use & full-duplex settings defaults test.
 */

const assert = require('assert');
const fs = require('fs');
const Module = require('module');
const os = require('os');
const path = require('path');

let failures = 0;
async function test(name, fn) {
    try {
        await fn();
        console.log(`  ok  ${name}`);
    } catch (error) {
        failures += 1;
        console.log(`  FAIL ${name}\n       ${error.stack || error.message}`);
    }
}

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-turbo-test-'));
const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: {
        isEncryptionAvailable: () => false,
        encryptString: () => { throw new Error('unavailable'); },
        decryptString: () => { throw new Error('unavailable'); },
    },
    MessageChannelMain: class { constructor() { this.port1 = {}; this.port2 = {}; } },
    ipcMain: { handle: () => {}, on: () => {} },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const settings = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'settings'));
const computer = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'computer'));

/** Minimal fake desktop-helper script that logs requests and returns realistic window objects. */
const fakeHelperScript = path.join(userData, 'fake-helper.js');
fs.writeFileSync(fakeHelperScript, `
const readline = require('readline');
const win = { hwnd: 101, title: 'Browser', process: 'chrome.exe', x: 0, y: 0, width: 1200, height: 800, foreground: true };
const log = [];
console.log(JSON.stringify({ event: 'ready' }));
readline.createInterface({ input: process.stdin }).on('line', (line) => {
    const req = JSON.parse(line);
    const base = { id: req.id, ok: true };
    if (req.cmd === 'windows') return console.log(JSON.stringify({ ...base, windows: [win] }));
    if (req.cmd === 'foreground' || req.cmd === 'focus') return console.log(JSON.stringify({ ...base, window: win }));
    if (req.cmd === 'target') return console.log(JSON.stringify({ ...base, x: 200, y: 150, rect: [180, 140, 40, 20], label: 'Search', window: win }));
    if (req.cmd === 'click' || req.cmd === 'keys' || req.cmd === 'scroll') return console.log(JSON.stringify({ ...base, window: win }));
    if (req.cmd === 'type') return console.log(JSON.stringify({ ...base, typed: (req.text || '').length, window: win }));
    if (req.cmd === 'settle') return console.log(JSON.stringify({ ...base, settled: true, ms: 20 }));
    if (req.cmd === 'tree') return console.log(JSON.stringify({ ...base, window: win, nodes: [{ id: 1, r: 'edit', n: 'Search' }] }));
    if (req.cmd === 'capture') return console.log(JSON.stringify({ ...base, window: win, data: '/9j/', mediaType: req.format === 'jpeg' ? 'image/jpeg' : 'image/png', width: 1200, height: 800, region: [0, 0, 1200, 800], scale: 1 }));
    console.log(JSON.stringify(base));
});
`, 'utf8');

async function main() {
    console.log('\nturbo computer use & defaults');

    await test('settings default to full-duplex Buddy + PersonaPlex + turbo computer pace', () => {
        const s = settings.get();
        assert.strictEqual(s.buddy, true);
        assert.strictEqual(s.buddyMode, 'duplex');
        assert.strictEqual(s.computerPace, 'turbo');
        assert.strictEqual(s.buddyPersonaPlexEnabled, true);
        assert.strictEqual(s.buddyPersonaPlexModel, 'kyutai/moshika-pytorch-q8');
        assert.strictEqual(s.buddyPersonaPlexLifecycle, 'auto');
        assert.strictEqual(s.buddyPersonaPlexIdleMinutes, 10);
        assert.strictEqual(s.buddyPersonaPlexVoice, 'NATF2.pt');
        assert.strictEqual(s.buddyPersonaPlexUrl, 'ws://127.0.0.1:8998/api/chat');

        settings.set({
            buddyMode: 'ptt',
            computerPace: 'fast',
            buddyPersonaPlexVoice: 'NATM2.pt',
            buddyPersonaPlexLifecycle: 'always',
            buddyPersonaPlexIdleMinutes: 25,
        });
        const next = settings.get();
        assert.strictEqual(next.buddyMode, 'ptt');
        assert.strictEqual(next.computerPace, 'fast');
        assert.strictEqual(next.buddyPersonaPlexVoice, 'NATM2.pt');
        assert.strictEqual(next.buddyPersonaPlexLifecycle, 'always');
        assert.strictEqual(next.buddyPersonaPlexIdleMinutes, 25);
    });

    await test('turbo pace uses 0ms glide, batched typing, fast JPEG capture, and skips redundant foreground calls', async () => {
        const calls = [];
        computer._test.setPlatform('win32');
        // Wrap helper to record every JSON command sent to desktop-helper.
        const spyHelper = path.join(userData, 'spy-helper.js');
        const logFile = path.join(userData, 'helper-log.jsonl');
        fs.writeFileSync(spyHelper, `
const fs = require('fs');
const readline = require('readline');
const win = { hwnd: 101, title: 'Browser', process: 'chrome.exe', x: 0, y: 0, width: 1200, height: 800, foreground: true };
console.log(JSON.stringify({ event: 'ready' }));
readline.createInterface({ input: process.stdin }).on('line', (line) => {
    const req = JSON.parse(line);
    fs.appendFileSync(${JSON.stringify(logFile)}, line + '\\n');
    const base = { id: req.id, ok: true };
    if (req.cmd === 'windows') return console.log(JSON.stringify({ ...base, windows: [win] }));
    if (req.cmd === 'foreground' || req.cmd === 'focus') return console.log(JSON.stringify({ ...base, window: win }));
    if (req.cmd === 'target') return console.log(JSON.stringify({ ...base, x: 200, y: 150, rect: [180, 140, 40, 20], label: 'Search', window: win }));
    if (req.cmd === 'click' || req.cmd === 'keys' || req.cmd === 'scroll') return console.log(JSON.stringify({ ...base, window: win }));
    if (req.cmd === 'type') return console.log(JSON.stringify({ ...base, typed: (req.text || '').length, window: win }));
    if (req.cmd === 'settle') return console.log(JSON.stringify({ ...base, settled: true, ms: 20 }));
    if (req.cmd === 'tree') return console.log(JSON.stringify({ ...base, window: win, nodes: [{ id: 1, r: 'edit', n: 'Search' }] }));
    if (req.cmd === 'capture') return console.log(JSON.stringify({ ...base, window: win, data: '/9j/', mediaType: req.format === 'jpeg' ? 'image/jpeg' : 'image/png', width: 1200, height: 800, region: [0, 0, 1200, 800], scale: 1 }));
    console.log(JSON.stringify(base));
});
`, 'utf8');

        computer._test.useHelper({ file: process.execPath, args: [spyHelper] });
        const api = computer.apiFor({
            id: 'turbo-conv-1',
            agentName: () => 'Acestes',
            runKind: () => 'interactive',
            settings: () => ({ computerUse: true, computerPace: 'turbo', approval: 'full' }),
            canSee: () => true,
            ask: async () => ({ answered: true, answer: 'Allow in this conversation' }),
            resolveSecrets: text => text,
        });

        await api.screenshot({ window: 'chrome' });
        await api.steps({
            steps: [
                { do: 'click', element: 1 },
                { do: 'type', text: 'hello turbo computer use' },
                { do: 'keys', keys: 'enter' },
            ],
        });

        const sent = fs.readFileSync(logFile, 'utf8').trim().split('\n').map(l => JSON.parse(l));
        const shot = sent.find(r => r.cmd === 'capture');
        const click = sent.find(r => r.cmd === 'click');
        const typed = sent.find(r => r.cmd === 'type');
        const keys = sent.find(r => r.cmd === 'keys');
        const settles = sent.filter(r => r.cmd === 'settle');
        const fgCalls = sent.filter(r => r.cmd === 'foreground');

        assert.strictEqual(shot.format, 'jpeg', 'turbo screenshot uses fast JPEG');
        assert.strictEqual(shot.fast, true, 'turbo screenshot enables fast shrink');
        assert.strictEqual(click.glide, 0, 'turbo click has 0ms glide');
        assert.strictEqual(click.settle, 10, 'turbo click has 10ms settle');
        assert.strictEqual(click.pressMs, 6, 'turbo click has 6ms press');
        assert.strictEqual(click.skipUnder, true, 'intermediate do_steps click skips slow UIA hit-test');
        assert.strictEqual(typed.batch, true, 'turbo typing enables batched SendInput');
        assert.strictEqual(typed.cps, 400, 'turbo typing runs at max cps');
        assert.strictEqual(keys.holdMs, 4, 'turbo keys use 4ms hold');
        assert.strictEqual(keys.afterMs, 10, 'turbo keys use 10ms after');
        assert.strictEqual(fgCalls.length, 0, 'zero redundant foreground IPC calls when actions return window');
        assert.ok(settles.every(s => s.poll === 20), 'turbo settle polls at 20ms');
        // 3 steps: click -> settle(90), type -> keys skips visual settle, end -> settle(280) => only 2 settles instead of 3!
        assert.strictEqual(settles.length, 2, 'type -> keys skips intermediate visual settle in turbo mode');

        computer.shutdown();
    });

    await test('reflexAction takes driving mode before launch/keys/click and normalizes app aliases', async () => {
        computer._test.reset();
        computer._test.setPlatform('win32');
        const strictHelper = path.join(userData, 'strict-reflex-helper.js');
        const strictLog = path.join(userData, 'strict-reflex-log.jsonl');
        fs.writeFileSync(strictHelper, `
const fs = require('fs');
const readline = require('readline');
let driving = false;
const win = { hwnd: 202, title: 'Google Chrome', process: 'chrome.exe', x: 0, y: 0, width: 1200, height: 800, foreground: true };
console.log(JSON.stringify({ event: 'ready' }));
readline.createInterface({ input: process.stdin }).on('line', (line) => {
    const req = JSON.parse(line);
    fs.appendFileSync(${JSON.stringify(strictLog)}, line + '\\n');
    if (req.cmd === 'drive') {
        driving = Boolean(req.on);
        return console.log(JSON.stringify({ id: req.id, ok: true }));
    }
    if (['launch', 'click', 'keys', 'type', 'scroll', 'tap', 'focus_match'].includes(req.cmd) && !driving) {
        return console.log(JSON.stringify({ id: req.id, ok: false, code: 'not-driving', error: 'Not driving: take the desktop first.' }));
    }
    if (req.cmd === 'launch') return console.log(JSON.stringify({ id: req.id, ok: true, window: win }));
    if (req.cmd === 'tap') return console.log(JSON.stringify({ id: req.id, ok: true, tapped: req.label, role: 'tab item', x: 300, y: 20 }));
    if (req.cmd === 'focus_match') return console.log(JSON.stringify({ id: req.id, ok: true, window: win }));
    return console.log(JSON.stringify({ id: req.id, ok: true, window: win }));
});
`, 'utf8');

        computer._test.useHelper({ file: process.execPath, args: [strictHelper] });
        const launchRes = await computer.reflexAction('launch', { name: 'Google Chrome' });
        assert.strictEqual(launchRes.ok, true, `reflex launch should succeed: ${launchRes.error || ''}`);
        const keysRes = await computer.reflexAction('keys', { keys: 'ctrl+t' });
        assert.strictEqual(keysRes.ok, true, `reflex keys should succeed: ${keysRes.error || ''}`);
        const urlRes = await computer.reflexAction('url', { url: 'youtube.com' });
        assert.strictEqual(urlRes.ok, true, `reflex url should succeed: ${urlRes.error || ''}`);
        const focusRes = await computer.reflexAction('focus', { name: 'Google Chrome' });
        assert.strictEqual(focusRes.ok, true, `reflex focus should succeed: ${focusRes.error || ''}`);
        const tapRes = await computer.reflexAction('tap', { label: 'YouTube' });
        assert.strictEqual(tapRes.ok, true, `reflex tap should succeed: ${tapRes.error || ''}`);

        const sent = fs.readFileSync(strictLog, 'utf8').trim().split('\n').map(l => JSON.parse(l));
        assert.strictEqual(sent[0].cmd, 'drive', 'first command must enable driving mode');
        assert.strictEqual(sent[0].on, true);
        const launchCall = sent.find(r => r.cmd === 'launch' && r.focusIfOpen);
        assert.strictEqual(launchCall.target, 'chrome', 'Google Chrome alias normalizes to chrome');
        const urlCall = sent.find(r => r.cmd === 'launch' && r.target === 'https://youtube.com');
        assert.ok(urlCall, 'reflex url normalizes scheme and launches directly');
        const focusCall = sent.find(r => r.cmd === 'focus_match');
        assert.strictEqual(focusCall.name, 'chrome', 'focus_match normalizes app aliases');
        const tapCall = sent.find(r => r.cmd === 'tap');
        assert.strictEqual(tapCall.label, 'YouTube', 'tap forwards UI control label');

        computer.shutdown();
    });

    console.log(`\n${failures ? `${failures} failed` : 'all passed'}`);
    process.exit(failures ? 1 : 0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
