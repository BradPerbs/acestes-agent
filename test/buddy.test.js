/**
 * The buddy (src/main/ai/buddy.js): Ctrl+Alt held anywhere, the agent told
 * what was said with a picture of where the pointer is, and its turn drawn
 * beside the cursor and in the notch.
 *
 * `electron` is stubbed with windows that record what they are sent and a
 * screen with two displays; the agent and the computer are stand-ins that
 * record what the buddy asks of them. Then computer.js's half, against the
 * fake helper: push to talk is armed and its events come through, and the
 * picture with the pointer becomes the conversation's latest screenshot.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const windows = [];
class FakeWindow {
    constructor(options) {
        this.options = options;
        this.calls = [];
        this.sent = [];
        this.destroyed = false;
        this.handlers = {};
        this.webContents = {
            send: (channel, payload) => this.sent.push({ channel, payload: JSON.parse(JSON.stringify(payload ?? null)) }),
            setWindowOpenHandler: () => {},
            on: () => {},
        };
        windows.push(this);
    }
    setAlwaysOnTop(...args) { this.calls.push(['setAlwaysOnTop', ...args]); }
    setIgnoreMouseEvents(...args) { this.calls.push(['setIgnoreMouseEvents', ...args]); }
    setContentProtection(...args) { this.calls.push(['setContentProtection', ...args]); }
    once(name, handler) { this.handlers[name] = handler; }
    loadURL(url) { this.url = url; }
    isDestroyed() { return this.destroyed; }
    showInactive() { this.shown = true; }
    setBounds(bounds) { this.bounds = bounds; }
    destroy() { this.destroyed = true; }
    last(channel) { return [...this.sent].reverse().find(entry => entry.channel === channel)?.payload; }
}

let cursor = { x: 600, y: 400 };
const DISPLAYS = [
    { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
    { id: 2, bounds: { x: 1920, y: 0, width: 1280, height: 1024 } },
];
const electronStub = {
    BrowserWindow: FakeWindow,
    screen: {
        getAllDisplays: () => DISPLAYS,
        getPrimaryDisplay: () => DISPLAYS[0],
        getCursorScreenPoint: () => cursor,
        getDisplayNearestPoint: point => DISPLAYS.find(display => point.x >= display.bounds.x && point.x < display.bounds.x + display.bounds.width) || DISPLAYS[0],
        // A desk at 150%: physical pixels are DIPs times one and a half.
        dipToScreenPoint: point => ({ x: point.x * 1.5, y: point.y * 1.5 }),
        screenToDipPoint: point => ({ x: point.x / 1.5, y: point.y / 1.5 }),
        on: () => {},
    },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const buddy = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'buddy'));

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let failures = 0;
async function test(name, fn) {
    try {
        await fn();
        console.log(`  ok  ${name}`);
    } catch (error) {
        failures += 1;
        console.log(`  FAIL ${name}\n       ${error.stack}`);
    }
}

/* What the buddy asks of the agent and the computer, recorded. */
const asked = [];
let settingsNow = { buddy: true, buddyNotch: true, buddySpeak: true, buddyAgent: '', voiceInput: true, voiceEngine: 'parakeet', computerUse: true };
let observer = null;
const busy = new Set();
let made = 0;
const ai = {
    create: (target) => {
        made += 1;
        asked.push(['create', target]);
        return { conversationId: `conv-${made}` };
    },
    startOnPick: id => asked.push(['startOnPick', id]),
    warm: async id => asked.push(['warm', id]),
    has: () => true,
    isBusy: id => busy.has(id),
    send: async (...args) => {
        asked.push(['send', ...args]);
        return { success: true };
    },
    steer: async (...args) => {
        asked.push(['steer', ...args]);
        return { success: true, steered: true };
    },
    interrupt: async (id) => {
        asked.push(['interrupt', id]);
        return true;
    },
    observe: (fn) => {
        observer = fn;
        return () => { observer = null; };
    },
};
const frames = new Map();
const computer = {
    pushToTalk: async (mods, options) => {
        asked.push(['pushToTalk', mods, ...(options ? [options] : [])]);
        return { ok: true };
    },
    look: async () => {
        asked.push(['look']);
        return {
            ok: true,
            image: { name: 'screen.jpg', mediaType: 'image/jpeg', data: '/9j/' },
            width: 1000,
            height: 500,
            pointer: [300, 200],
            frame: { hwnd: 0, screen: true, region: [0, 0, 2000, 1000], scale: 0.5, width: 1000, height: 500, mode: 'image' },
        };
    },
    seed: (id, frame) => {
        asked.push(['seed', id]);
        frames.set(id, frame);
    },
    frameToScreen: (id, x, y) => {
        const frame = frames.get(id);
        return frame ? { x: frame.region[0] + x / frame.scale, y: frame.region[1] + y / frame.scale } : null;
    },
    screenToFrame: (id, x, y) => {
        const frame = frames.get(id);
        return frame ? { x: Math.round(x * frame.scale), y: Math.round(y * frame.scale) } : null;
    },
};
let locked = false;
buddy.configure({
    ai,
    computer,
    settings: { get: () => settingsNow },
    isLocked: () => locked,
    urlOf: () => 'http://localhost:5173/',
    showConversation: id => asked.push(['show', id]),
    openConversation: id => asked.push(['open', id]),
});
buddy._test.setPlatform('win32');

const state = () => buddy._test.state();
const said = name => asked.filter(entry => entry[0] === name);
/** Every window says it is ready, as each renderer does once it is listening. */
const allReady = () => windows.forEach(window => buddy.ready(window.webContents));
/** The window that was told to listen, and what it was told last. */
const listener = () => windows.find(window => window.sent.some(entry => entry.channel === 'buddy-listen'));
const emit = (event, info = {}) => observer?.(event, { conversationId: buddy.conversation(), remembering: false, ...info });

async function main() {
    console.log('buddy');

    await test('switched on, it has a click-through window per display and watches Ctrl+Alt', async () => {
        await buddy.sync();
        assert.strictEqual(buddy.isOn(), true);
        assert.strictEqual(windows.length, 2);
        for (const window of windows) {
            assert.strictEqual(window.options.focusable, false);
            assert.strictEqual(window.options.transparent, true);
            assert.ok(window.calls.some(call => call[0] === 'setIgnoreMouseEvents' && call[1] === true));
            assert.ok(window.calls.some(call => call[0] === 'setContentProtection' && call[1] === true));
            assert.ok(window.calls.some(call => call[0] === 'setAlwaysOnTop' && call[2] === 'screen-saver'));
        }
        // Short of the whole display, or Windows takes it for a full-screen
        // app and holds back every notification while the buddy is on.
        windows.forEach((window, index) => {
            const display = DISPLAYS[index].bounds;
            assert.deepStrictEqual(
                { x: window.options.x, y: window.options.y, width: window.options.width },
                { x: display.x, y: display.y, width: display.width },
            );
            assert.ok(window.options.height < display.height, `window ${index} covers its whole display`);
            window.handlers['ready-to-show']();
            assert.ok(window.bounds.height < display.height, `window ${index} is sized to its whole display when shown`);
        });
        assert.ok(windows[0].url.endsWith('#buddy=1'));
        assert.ok(windows[1].url.endsWith('#buddy=2'));
        // With Space as the switch key: Ctrl+Alt+Space, the next agent.
        assert.deepStrictEqual(said('pushToTalk').pop(), ['pushToTalk', 'ctrl+alt', { next: 'space' }]);
        allReady();
        assert.deepStrictEqual(windows[0].last('buddy-hello'), { displayId: 1, bounds: DISPLAYS[0].bounds, primary: true });
        assert.strictEqual(windows[1].last('buddy-hello').primary, false);
        assert.strictEqual(windows[0].last('buddy-state').phase, 'idle');
    });

    await test('holding the chord listens in the window under the cursor, and warms a conversation', async () => {
        cursor = { x: 2400, y: 300 };
        buddy.onPtt({ state: 'down', seq: 1 });
        assert.strictEqual(state().phase, 'listening');
        assert.strictEqual(state().mode, 'ask');
        assert.strictEqual(listener(), windows[1]);
        assert.strictEqual(windows[1].last('buddy-listen').action, 'start');
        assert.strictEqual(windows[1].last('buddy-listen').live, true);
        assert.deepStrictEqual(said('create').pop(), ['create', { agentId: '', scope: 'global' }]);
        assert.ok(said('warm').length === 1);
        assert.ok(buddy.owns('conv-1'));
    });

    await test('words so far are shown; letting go stops listening and looks at the screen', async () => {
        buddy.heard(windows[1].webContents, { text: 'click the', final: false });
        assert.strictEqual(state().heard, 'click the');
        await wait(260);
        buddy.onPtt({ state: 'up', seq: 2 });
        assert.strictEqual(windows[1].last('buddy-listen').action, 'stop');
        assert.strictEqual(state().phase, 'hearing');
        assert.strictEqual(said('look').length, 1);
    });

    await test('what was said goes to the agent with the picture, briefed the first time', async () => {
        buddy.heard(windows[1].webContents, { text: 'click the save button', final: true });
        await wait(10);
        const [, id, text, images, , , options] = said('send').pop();
        assert.strictEqual(id, 'conv-1');
        assert.strictEqual(text, 'click the save button');
        assert.strictEqual(images.length, 1);
        assert.strictEqual(images[0].mediaType, 'image/jpeg');
        assert.strictEqual(options.spoken, true);
        assert.ok(options.note.includes('held Ctrl+Alt'));
        assert.ok(options.note.includes('(300, 200)'));
        assert.ok(options.note.includes('1000x500'));
        assert.ok(options.note.includes('[POINT:x,y:label]'));
        assert.deepStrictEqual(said('seed').pop(), ['seed', 'conv-1']);
        assert.strictEqual(state().phase, 'thinking');
    });

    await test('the turn is drawn as it goes: acting, aimed, and the reply read out with its point', async () => {
        busy.add('conv-1');
        emit({ type: 'user-message', text: 'click the save button' });
        emit({ type: 'assistant-text', text: 'Let me look.' });
        emit({ type: 'tool-call', name: 'click', input: { x: 120, y: 40 } });
        assert.strictEqual(state().phase, 'acting');
        assert.strictEqual(state().action.name, 'click');
        assert.strictEqual(state().said, 'Let me look.');
        buddy.aimed('conv-1', 'button "Save"');
        assert.strictEqual(state().action.aim, 'button "Save"');
        emit({ type: 'tool-result', name: 'click' });
        assert.strictEqual(state().phase, 'thinking');
        emit({ type: 'assistant-text', text: 'Saved it. The **export** is up here. [POINT:400,100:export]' });
        busy.delete('conv-1');
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().phase, 'speaking');
        assert.strictEqual(state().reply, 'Saved it. The **export** is up here.');
        assert.strictEqual(state().say.text, 'Saved it. The export is up here.');
        assert.strictEqual(state().say.engine, 'system');
        assert.strictEqual(state().recap, 'Saved it. The export is up here.');
        // 400,100 in a half-size picture is 800,200 on the screen, 533,133 in DIPs at 150%.
        assert.deepStrictEqual({ x: state().point.x, y: state().point.y, label: state().point.label }, { x: 533, y: 133, label: 'export' });
        buddy.spoke(windows[0].webContents, { id: state().say.id });
        assert.strictEqual(state().phase, 'done');
    });

    await test('a subagent\'s work, the note-taking turn and other conversations are not drawn', async () => {
        emit({ type: 'tool-call', name: 'click', parentId: 'sub-1' });
        emit({ type: 'tool-call', name: 'remember' }, { remembering: true });
        emit({ type: 'tool-call', name: 'click' }, { conversationId: 'conv-other' });
        assert.strictEqual(state().phase, 'done');
    });

    await test('asked again, it carries on in the same conversation with a short note', async () => {
        buddy.onPtt({ state: 'down', seq: 3 });
        assert.strictEqual(said('create').length, 1);
        await wait(260);
        buddy.onPtt({ state: 'up', seq: 4 });
        buddy.heard(listener().webContents, { text: 'now the next one', final: true });
        await wait(10);
        const [, id, , , , , options] = said('send').pop();
        assert.strictEqual(id, 'conv-1');
        assert.ok(options.note.startsWith('Said through the buddy again'));
        assert.ok(!options.note.includes('How to work'));
        assert.ok(options.note.includes('[CIRCLE]'));
    });

    await test('a reply that draws: its shapes placed on the desktop, and the mark goes to the first', async () => {
        busy.add('conv-1');
        emit({ type: 'user-message', text: 'now the next one' });
        emit({ type: 'assistant-text', text: 'The setting is here. [SAY: It is the toggle at the top.] [CIRCLE:400,100,20:this one] [ARROW:600,300,400,100]' });
        busy.delete('conv-1');
        emit({ type: 'result', subtype: 'success' });
        const drawing = state().drawing;
        assert.ok(drawing && drawing.at > 0);
        // 400,100 in a half-size picture is 800,200 on the screen, 533,133 in DIPs
        // at 150%; 20 pixels of the picture are 27 DIPs.
        assert.deepStrictEqual(drawing.shapes, [
            { kind: 'circle', x: 533, y: 133, r: 27, label: 'this one' },
            { kind: 'arrow', x1: 800, y1: 400, x2: 533, y2: 133, label: '' },
        ]);
        // No [POINT]: the mark goes to the loop, with nothing to say of its own.
        assert.deepStrictEqual({ x: state().point.x, y: state().point.y, label: state().point.label }, { x: 552, y: 152, label: '' });
        assert.strictEqual(state().reply, 'The setting is here.');
        assert.strictEqual(state().say.text, 'It is the toggle at the top.');
        assert.ok(windows[0].last('buddy-state').drawing, 'the windows are told what to draw');
        buddy.spoke(windows[0].webContents, { id: state().say.id });
        assert.ok(state().drawing, 'said, it stays a while to be looked at');
    });

    await test('spoken to while it works, what is said steers the turn with where the pointer is', async () => {
        busy.add('conv-1');
        cursor = { x: 400, y: 200 };
        const sends = said('send').length;
        buddy.onPtt({ state: 'down', seq: 5 });
        assert.strictEqual(state().mode, 'steer');
        assert.strictEqual(state().drawing, null, 'talking again takes the drawing down');
        await wait(260);
        buddy.onPtt({ state: 'up', seq: 6 });
        // No picture for a steer: the agent takes its own.
        assert.strictEqual(said('look').length, 2);
        buddy.heard(listener().webContents, { text: 'no, that one', final: true });
        await wait(10);
        assert.strictEqual(said('send').length, sends);
        // 400,200 DIPs is 600,300 physical, 300,150 in the half-size picture.
        assert.deepStrictEqual(said('steer').pop(), ['steer', 'conv-1', 'no, that one (pointing at 300,150 in your latest screenshot)']);
        busy.delete('conv-1');
    });

    await test('a shortcut after all (Ctrl+Alt+T) throws the recording away and sends nothing', async () => {
        const sends = said('send').length;
        buddy.onPtt({ state: 'down', seq: 7 });
        buddy.onPtt({ state: 'cancel', seq: 8 });
        assert.strictEqual(listener().last('buddy-listen').action, 'cancel');
        assert.strictEqual(state().phase, 'idle');
        buddy.heard(listener().webContents, { text: '', final: true });
        assert.strictEqual(said('send').length, sends);
    });

    await test('events out of order are put right by their numbers', async () => {
        buddy.onPtt({ state: 'up', seq: 8 });
        buddy.onPtt({ state: 'down', seq: 3 });
        assert.strictEqual(state().phase, 'idle');
    });

    await test('nothing heard after a real hold says so; after a slip of the hand it does not', async () => {
        buddy.onPtt({ state: 'down', seq: 9 });
        await wait(260);
        buddy.onPtt({ state: 'up', seq: 10 });
        buddy.heard(listener().webContents, { text: '', final: true });
        buddy.heard(listener().webContents, { notice: 'Nothing was heard.' });
        assert.strictEqual(state().phase, 'notice');
        assert.strictEqual(state().notice, 'Nothing was heard.');

        buddy.onPtt({ state: 'down', seq: 11 });
        buddy.onPtt({ state: 'up', seq: 12 });
        buddy.heard(listener().webContents, { text: '', final: true });
        buddy.heard(listener().webContents, { notice: 'Nothing was heard.' });
        assert.notStrictEqual(state().phase, 'notice');
    });

    await test('no microphone while listening ends it and says why', async () => {
        buddy.onPtt({ state: 'down', seq: 13 });
        buddy.heard(listener().webContents, { notice: 'No microphone was found.' });
        assert.strictEqual(listener().last('buddy-listen').action, 'cancel');
        assert.strictEqual(state().notice, 'No microphone was found.');
        buddy.onPtt({ state: 'up', seq: 14 });
        assert.strictEqual(state().phase, 'notice');
    });

    await test('locked, or with voice input off, it says so and does not listen', async () => {
        locked = true;
        buddy.onPtt({ state: 'down', seq: 15 });
        assert.strictEqual(state().phase, 'notice');
        assert.ok(/locked/i.test(state().notice));
        locked = false;
        buddy.onPtt({ state: 'up', seq: 16 });
        settingsNow = { ...settingsNow, voiceInput: false };
        buddy.onPtt({ state: 'down', seq: 17 });
        assert.ok(/Voice input/.test(state().notice));
        settingsNow = { ...settingsNow, voiceInput: true };
        buddy.onPtt({ state: 'up', seq: 18 });
    });

    await test('a question it stands on is shown and said aloud, and the failure of a turn said', async () => {
        busy.add('conv-1');
        emit({ type: 'question-request', question: 'Which file?', options: ['a.txt', 'b.txt'] });
        assert.strictEqual(state().phase, 'waiting');
        assert.deepStrictEqual(state().ask, { question: 'Which file?', options: ['a.txt', 'b.txt'] });
        assert.strictEqual(state().say.text, 'Which file? a.txt or b.txt?');
        emit({ type: 'question-settled' });
        assert.strictEqual(state().ask, null);
        busy.delete('conv-1');
        emit({ type: 'error', message: 'The model is overloaded.' });
        assert.strictEqual(state().phase, 'notice');
        assert.strictEqual(state().notice, 'The model is overloaded.');
    });

    await test('the hand on the mouse is shown as paused', async () => {
        buddy.held(['conv-1'], 'took-over');
        assert.strictEqual(state().held, 'took-over');
        buddy.held(['conv-other'], 'escape');
        assert.strictEqual(state().held, 'took-over');
    });

    await test('a reply\'s point and say tags are read, and what is spoken is plain', () => {
        const { readTags, speakable } = buddy._test;
        assert.deepStrictEqual(readTags('Over here. [POINT:12,34:save button]'), { body: 'Over here.', point: { x: 12, y: 34, label: 'save button' }, recap: '', shapes: [] });
        assert.deepStrictEqual(readTags('Nothing to show. [POINT:none]'), { body: 'Nothing to show.', point: null, recap: '', shapes: [] });
        assert.deepStrictEqual(readTags('On the other one [POINT:5,6:terminal:screen2]').point, { x: 5, y: 6, label: 'terminal' });
        assert.deepStrictEqual(
            readTags('I went through all twelve rows.\n\n[SAY: Marked the two November invoices as sent.]\n[POINT:4,5:export]'),
            { body: 'I went through all twelve rows.', point: { x: 4, y: 5, label: 'export' }, recap: 'Marked the two November invoices as sent.', shapes: [] },
        );
        assert.strictEqual(speakable('Run `npm test`, see [the docs](https://x.y) or https://a.b\n- one\n- two'), 'Run npm test, see the docs or the link one two');
    });

    await test('a reply\'s drawings are read in order, checked, and taken out of the reply', () => {
        const { readTags } = buddy._test;
        const read = readTags([
            'Two steps.',
            '[SAY: Settings first, then Privacy.]',
            '[CIRCLE:120,40,18:1 Settings]',
            '[ARROW:500,300,220,180:2 Privacy]',
            '[HIGHLIGHT:10,20,300,80]',
            '[underline: 40, 400, 220 : the error]',
        ].join('\n'));
        assert.strictEqual(read.body, 'Two steps.');
        assert.strictEqual(read.recap, 'Settings first, then Privacy.');
        assert.deepStrictEqual(read.shapes, [
            { kind: 'circle', label: '1 Settings', x: 120, y: 40, r: 18 },
            { kind: 'arrow', label: '2 Privacy', x1: 500, y1: 300, x2: 220, y2: 180 },
            { kind: 'highlight', label: '', x: 10, y: 20, w: 300, h: 80 },
            { kind: 'underline', label: 'the error', x: 40, y: 400, w: 220 },
        ]);
        // Wrong count, no size, no length: taken out of the reply, not drawn.
        const bad = readTags('Hm. [CIRCLE:1,2] [HIGHLIGHT:5,5,0,40:x] [ARROW:10,10,12,11:y] [CIRCLE:a,b,c]');
        assert.strictEqual(bad.body, 'Hm.');
        assert.deepStrictEqual(bad.shapes, []);
        // A few at most.
        const many = readTags(Array.from({ length: 9 }, (_, i) => `[CIRCLE:${i * 10 + 20},50,12]`).join(' '));
        assert.strictEqual(many.shapes.length, 6);
    });

    await test('the brief tells the agent how to draw', () => {
        const note = buddy._test.noteFor('conv-new', { ok: true, width: 1000, height: 500, pointer: [1, 2] });
        for (const tag of ['[CIRCLE:x,y,r:label]', '[HIGHLIGHT:x,y,w,h:label]', '[ARROW:x1,y1,x2,y2:label]', '[UNDERLINE:x,y,w:label]']) {
            assert.ok(note.includes(tag), `the brief names ${tag}`);
        }
    });

    await test('what is said aloud is a recap: the agent\'s own, else the first sentence or two', () => {
        const { recapOf, questionWords } = buddy._test;
        assert.strictEqual(recapOf('A long reply. With **detail**.', 'Done, both invoices are sent.'), 'Done, both invoices are sent.');
        assert.strictEqual(recapOf('Short and done.', ''), 'Short and done.');
        const long = 'I opened the billing page and filtered to unpaid. There were two due in November. '
            + 'I marked both as sent, then checked the totals against the ledger, which matched to the cent, '
            + 'and I also noticed a duplicate customer record you may want to merge later.';
        const recap = recapOf(long, '');
        assert.strictEqual(recap, 'I opened the billing page and filtered to unpaid. There were two due in November.');
        const runOn = `${'word '.repeat(80)}end`;
        assert.ok(recapOf(runOn, '').length <= 161);
        assert.strictEqual(questionWords({ question: 'Which file?', options: ['a.txt', 'b.txt'] }), 'Which file? a.txt or b.txt?');
        assert.strictEqual(questionWords({ question: 'Go on?', options: [] }), 'Go on?');
    });

    /* The ElevenLabs voice: the key from the keychain, the audio streamed to the main display's window. */
    const streams = [];
    let ttsFails = '';
    const fakeTts = {
        RATE: 24000,
        stream: async ({ key, text, voiceId, model, voiceSettings, signal, onAudio }) => {
            streams.push({ key, text, voiceId, model, voiceSettings, signal });
            if (ttsFails) throw new Error(ttsFails);
            onAudio(new Uint8Array([1, 2, 3]));
            await wait(30);
            if (signal?.aborted) throw new Error('aborted');
            onAudio(new Uint8Array([4, 5]));
            return { rate: 24000, bytes: 5 };
        },
        voices: async () => ({ voices: [{ id: 'voiceAAAAAAAA', name: 'Eldrin', category: 'premade' }] }),
    };
    let keychain = {};
    buddy.configure({ tts: fakeTts, secrets: { read: name => keychain[name] || '', has: name => Boolean(keychain[name]) } });

    await test('with ElevenLabs and a key, the recap streams to the main display\'s window', async () => {
        keychain = { elevenlabs: 'sk_test' };
        settingsNow = { ...settingsNow, buddyVoice: 'elevenlabs', buddyVoiceModel: 'eleven_v4', buddyVoiceId: 'voiceBBBBBBBB' };
        await buddy.sync();
        assert.strictEqual(buddy.status().voiceKey, true);
        windows[0].sent.length = 0;
        busy.add('conv-1');
        emit({ type: 'user-message', text: 'mark them' });
        emit({ type: 'assistant-text', text: 'Long details here.\n[SAY: Both invoices are marked as sent.]' });
        busy.delete('conv-1');
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().say.engine, 'elevenlabs');
        assert.strictEqual(state().say.text, 'Both invoices are marked as sent.');
        assert.strictEqual(state().recap, 'Both invoices are marked as sent.');
        assert.strictEqual(state().reply, 'Long details here.');
        await wait(80);
        const last = streams[streams.length - 1];
        assert.deepStrictEqual({ key: last.key, text: last.text, voiceId: last.voiceId, model: last.model },
            { key: 'sk_test', text: 'Both invoices are marked as sent.', voiceId: 'voiceBBBBBBBB', model: 'eleven_v4' });
        const audio = windows[0].sent.filter(entry => entry.channel === 'buddy-audio').map(entry => entry.payload);
        assert.strictEqual(audio.length, 3);
        assert.ok(audio.every(message => message.id === state().say.id));
        assert.ok(audio[0].chunk && audio[1].chunk && audio[2].done);
        // The state naming the say went before its audio.
        const order = windows[0].sent.map(entry => entry.channel);
        assert.ok(order.lastIndexOf('buddy-state') < order.indexOf('buddy-audio'));
        buddy.spoke(windows[0].webContents, { id: state().say.id });
        assert.strictEqual(state().phase, 'done');
    });

    await test('talking over it stops ElevenLabs mid-sentence', async () => {
        busy.add('conv-1');
        emit({ type: 'question-request', question: 'Which one?', options: [] });
        // Started a tick after the state that names it, and half way through.
        await wait(5);
        const asked = streams[streams.length - 1];
        assert.strictEqual(asked.text, 'Which one?');
        buddy.onPtt({ state: 'down', seq: 100 });
        assert.strictEqual(asked.signal.aborted, true);
        assert.strictEqual(state().say, null);
        buddy.onPtt({ state: 'cancel', seq: 101 });
        emit({ type: 'question-settled' });
        busy.delete('conv-1');
    });

    await test('if ElevenLabs refuses, this computer\'s voice says it and the notch says why', async () => {
        ttsFails = 'Your ElevenLabs credits are used up.';
        windows[0].sent.length = 0;
        emit({ type: 'user-message', text: 'again' });
        emit({ type: 'assistant-text', text: 'Done.' });
        emit({ type: 'result', subtype: 'success' });
        await wait(20);
        const audio = windows[0].sent.filter(entry => entry.channel === 'buddy-audio').map(entry => entry.payload);
        assert.deepStrictEqual(audio, [{ id: state().say.id, error: 'Your ElevenLabs credits are used up.' }]);
        assert.strictEqual(state().say.engine, 'system');
        assert.strictEqual(state().say.trouble, 'Your ElevenLabs credits are used up.');
        ttsFails = '';
    });

    await test('with no key yet it falls back to this computer\'s voice, and says so', async () => {
        keychain = {};
        emit({ type: 'user-message', text: 'and again' });
        emit({ type: 'assistant-text', text: 'All set.' });
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().say.engine, 'system');
        assert.ok(/No ElevenLabs key/.test(state().say.trouble));
        assert.strictEqual(buddy.status().voiceKey, false);
        settingsNow = { ...settingsNow, buddyVoice: 'system' };
    });

    /* OpenRouter's speech models: the key from the keychain, the audio at the rate it says. */
    const orStreams = [];
    const fakeOpenRouter = {
        RATE: 24000,
        DEFAULT_MODEL: 'elevenlabs/eleven-flash-v2.5',
        stream: async ({ key, text, model, voice, instructions, signal, onAudio }) => {
            orStreams.push({ key, text, model, voice, instructions, signal });
            onAudio(new Uint8Array([1, 2, 3, 4]), 44100);
            await wait(10);
            return { rate: 44100, bytes: 4 };
        },
        models: async () => ({ models: [{ id: 'fish-audio/s2.1-pro', name: 'Fish Audio: S2.1 Pro', voices: [], price: 15 }] }),
    };
    buddy.configure({ openrouterTts: fakeOpenRouter });

    await test('with OpenRouter and a key, the recap streams in its model and voice, with the rate the audio came at', async () => {
        keychain = { openrouter: 'sk-or-1' };
        settingsNow = {
            ...settingsNow,
            buddyVoice: 'openrouter',
            buddyOpenRouterModel: 'fish-audio/s2.1-pro',
            buddyOpenRouterVoice: '',
            buddyTone: 'friendly',
            buddyToneNote: '',
        };
        await buddy.sync();
        assert.strictEqual(buddy.status().openrouterKey, 'keychain');
        windows[0].sent.length = 0;
        emit({ type: 'user-message', text: 'send them' });
        emit({ type: 'assistant-text', text: '[SAY: {warmly} Both invoices are sent.]' });
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().say.engine, 'openrouter');
        await wait(40);
        const last = orStreams[orStreams.length - 1];
        // No cues for a voice that would read them out; the tone goes as words instead.
        assert.deepStrictEqual({ key: last.key, text: last.text, model: last.model, voice: last.voice },
            { key: 'sk-or-1', text: 'Both invoices are sent.', model: 'fish-audio/s2.1-pro', voice: '' });
        assert.ok(/warm and friendly/.test(last.instructions), last.instructions);
        const audio = windows[0].sent.filter(entry => entry.channel === 'buddy-audio').map(entry => entry.payload);
        assert.strictEqual(audio[0].rate, 44100);
        assert.ok(audio[0].chunk && audio[audio.length - 1].done);
        buddy.spoke(windows[0].webContents, { id: state().say.id });
        // The plain tone gives no direction at all.
        const toneOf = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'buddy-tone'));
        assert.strictEqual(toneOf.direction(toneOf.toneOf({})), '');
    });

    await test('with no OpenRouter key it says so, unless the OpenAI-compatible API is OpenRouter and has one', async () => {
        keychain = {};
        emit({ type: 'user-message', text: 'again' });
        emit({ type: 'assistant-text', text: 'All set.' });
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().say.engine, 'system');
        assert.ok(/No OpenRouter key/.test(state().say.trouble), state().say.trouble);
        assert.strictEqual(buddy.status().openrouterKey, '');
        assert.ok(/no OpenRouter key/.test((await buddy.tryVoice({ engine: 'openrouter' })).error));
        // The agent's API on OpenRouter, with a key: the same account, so that key.
        const plainSettings = { get: () => settingsNow };
        buddy.configure({
            settings: {
                get: () => ({ ...settingsNow, apiBaseUrl: 'https://openrouter.ai/api/v1', apiKeys: { openai: true } }),
                readApiKey: provider => (provider === 'openai' ? 'sk-or-api' : ''),
            },
        });
        assert.strictEqual(buddy.status().openrouterKey, 'provider');
        const tried = await buddy.tryVoice({ engine: 'openrouter', tone: 'neutral' });
        assert.strictEqual(tried.rate, 44100);
        assert.ok(tried.data);
        assert.strictEqual(orStreams[orStreams.length - 1].key, 'sk-or-api');
        // Another API's key is never sent to OpenRouter.
        buddy.configure({
            settings: {
                get: () => ({ ...settingsNow, apiBaseUrl: 'https://api.example.com/v1', apiKeys: { openai: true } }),
                readApiKey: () => 'sk-elsewhere',
            },
        });
        assert.strictEqual(buddy.status().openrouterKey, '');
        buddy.configure({ settings: plainSettings });
        settingsNow = { ...settingsNow, buddyVoice: 'system', buddyTone: 'neutral' };
        await buddy.sync();
    });

    await test('with speaking off, nothing is said', async () => {
        settingsNow = { ...settingsNow, buddySpeak: false };
        await buddy.sync();
        emit({ type: 'user-message', text: 'quiet' });
        emit({ type: 'assistant-text', text: 'Done quietly.' });
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().say, null);
        assert.strictEqual(state().phase, 'done');
        assert.strictEqual(state().recap, 'Done quietly.');
        settingsNow = { ...settingsNow, buddySpeak: true };
        await buddy.sync();
    });

    /* The tone: the words the agent is asked for, and how the voice says them. */
    const tones = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'buddy-tone'));
    const primary = () => windows.filter(window => !window.destroyed)[0];

    await test('a tone is a name and the person\'s words; cues are tags for Eleven v4 and gone for anything else', () => {
        assert.strictEqual(tones.toneOf({}).name, 'neutral');
        assert.strictEqual(tones.toneOf({ buddyTone: 'nonsense' }).name, 'neutral');
        const funny = tones.toneOf({ buddyTone: 'funny', buddyToneNote: '  emphatic,\n joking ' });
        assert.strictEqual(funny.note, 'emphatic, joking');
        assert.strictEqual(tones.withoutCues('Done {laughs} and saved {excited}!'), 'Done and saved!');
        assert.strictEqual(tones.cuesAsTags('{Laughs} Done, {big sigh} saved.'), '[laughs] Done, [big sigh] saved.');
        // Anything else in braces is no cue, and goes.
        assert.strictEqual(tones.cuesAsTags('Done {<b>x</b>} now'), 'Done now');
        assert.deepStrictEqual(tones.voiceSettings(funny, 'eleven_v4'), { stability: 0.35, similarity_boost: 0.75 });
        assert.deepStrictEqual(tones.voiceSettings(funny, 'eleven_flash_v2_5'), { stability: 0.35, similarity_boost: 0.75, style: 0.5, speed: 1.05 });
        assert.strictEqual(tones.expressive(tones.toneOf({ buddyTone: 'serious' })), false);
        assert.strictEqual(tones.expressive(tones.toneOf({ buddyTone: 'serious', buddyToneNote: 'dry wit' })), true);
    });

    await test('the agent is told the tone every time, and offered cues only when Eleven v4 will perform them', async () => {
        const look = { ok: true, width: 10, height: 10 };
        keychain = { elevenlabs: 'sk_test' };
        settingsNow = { ...settingsNow, buddySpeak: true, buddyTone: 'neutral', buddyToneNote: '', buddyVoice: 'system' };
        await buddy.sync();
        const plain = buddy._test.noteFor('conv-tone-a', look);
        assert.ok(/ten to fifteen words/.test(plain));
        assert.ok(!/in this voice/.test(plain));
        assert.ok(!/curly braces/.test(plain));
        settingsNow = { ...settingsNow, buddyTone: 'funny', buddyToneNote: 'emphatic, joking', buddyVoice: 'elevenlabs', buddyVoiceModel: 'eleven_v4' };
        await buddy.sync();
        const funny = buddy._test.noteFor('conv-tone-b', look);
        assert.ok(/ten to twenty words/.test(funny));
        assert.ok(/in this voice: funny and playful/.test(funny));
        assert.ok(/in their own words: emphatic, joking/.test(funny));
        assert.ok(/\{laughs\}/.test(funny));
        // Flash would read them out, so none are offered.
        settingsNow = { ...settingsNow, buddyVoiceModel: 'eleven_flash_v2_5' };
        await buddy.sync();
        assert.ok(!/curly braces/.test(buddy._test.noteFor('conv-tone-c', look)));
        // A conversation told already hears it again, in a line: it may have changed.
        const again = buddy._test.noteFor(buddy.conversation(), look);
        assert.ok(/again/.test(again) && /funny and playful/.test(again) && /ten to twenty words/.test(again));
    });

    await test('a recap with cues: Eleven v4 hears them as tags, livelier; the notch and this computer\'s voice never see them', async () => {
        settingsNow = { ...settingsNow, buddyVoiceModel: 'eleven_v4' };
        await buddy.sync();
        const id = buddy.conversation();
        busy.add(id);
        emit({ type: 'user-message', text: 'save it' });
        emit({ type: 'assistant-text', text: 'Saved.\n[SAY: {laughs} Saved it, the report survives another day.]' });
        busy.delete(id);
        emit({ type: 'result', subtype: 'success' });
        assert.strictEqual(state().recap, 'Saved it, the report survives another day.');
        // What this computer's voice would say if ElevenLabs failed: no cues.
        assert.strictEqual(state().say.text, 'Saved it, the report survives another day.');
        assert.strictEqual(state().say.pace, 1.08);
        await wait(60);
        assert.strictEqual(streams[streams.length - 1].text, '[laughs] Saved it, the report survives another day.');
        assert.deepStrictEqual(streams[streams.length - 1].voiceSettings, { stability: 0.35, similarity_boost: 0.75 });
        buddy.spoke(primary().webContents, { id: state().say.id });
        // Flash would read the cue out: it goes, and style and speed come instead.
        settingsNow = { ...settingsNow, buddyVoiceModel: 'eleven_flash_v2_5' };
        await buddy.sync();
        busy.add(id);
        emit({ type: 'user-message', text: 'again' });
        emit({ type: 'assistant-text', text: '[SAY: {excited} Saved it again.]' });
        busy.delete(id);
        emit({ type: 'result', subtype: 'success' });
        await wait(60);
        assert.strictEqual(streams[streams.length - 1].text, 'Saved it again.');
        assert.strictEqual(streams[streams.length - 1].voiceSettings.style, 0.5);
        buddy.spoke(primary().webContents, { id: state().say.id });
    });

    await test('Try it in Settings says the tone\'s sample: words and pace for this computer\'s voice, tagged audio for Eleven v4', async () => {
        const system = await buddy.tryVoice({ tone: 'hype', engine: 'system' });
        assert.ok(system.system.text.startsWith('Let\'s go!'), system.system.text);
        assert.ok(!/[{}[\]]/.test(system.system.text));
        assert.strictEqual(system.system.pace, 1.12);
        const eleven = await buddy.tryVoice({ tone: 'funny', note: '', engine: 'elevenlabs', model: 'eleven_v4' });
        assert.ok(eleven.data);
        assert.ok(streams[streams.length - 1].text.includes('[laughs]'));
        assert.strictEqual(streams[streams.length - 1].voiceSettings.stability, 0.35);
        keychain = {};
        assert.ok((await buddy.tryVoice({ tone: 'funny', engine: 'elevenlabs' })).error);
        settingsNow = { ...settingsNow, buddyTone: 'neutral', buddyToneNote: '', buddyVoice: 'system', buddyVoiceModel: 'eleven_v4' };
        await buddy.sync();
    });

    await test('every conversation it talks in is a tab in the app, opened once, in the background', () => {
        const shown = said('show').map(entry => entry[1]);
        const sentIn = [...new Set(said('send').map(entry => entry[1]))];
        assert.ok(sentIn.length > 0);
        assert.deepStrictEqual([...shown].sort(), [...sentIn].sort());
        // Never brought up in front by itself.
        assert.strictEqual(said('open').length, 0);
    });

    await test('Stop in the notch stops the turn, Open brings its chat up in the app; from elsewhere, nothing', async () => {
        const notch = windows.filter(window => !window.destroyed)[0].webContents;
        const stranger = { send: () => {} };
        const id = buddy.conversation();
        // Nothing running: nothing to stop.
        assert.strictEqual(buddy.stopTurn(notch), false);
        busy.add(id);
        emit({ type: 'user-message', text: 'tidy my desktop' });
        assert.strictEqual(buddy.stopTurn(stranger), false);
        assert.strictEqual(said('interrupt').length, 0);
        assert.strictEqual(buddy.stopTurn(notch), true);
        await wait(0);
        assert.deepStrictEqual(said('interrupt').pop(), ['interrupt', id]);
        // Said at once, before the turn has wound down.
        assert.strictEqual(state().held, 'escape');
        busy.delete(id);
        emit({ type: 'interrupted' });
        assert.strictEqual(state().phase, 'idle');
        assert.strictEqual(state().held, '');
        assert.strictEqual(buddy.openInApp(stranger), false);
        assert.strictEqual(buddy.openInApp(notch), true);
        assert.deepStrictEqual(said('open').pop(), ['open', id]);
    });

    /* Who it talks to: Ctrl+Alt+Space for the next agent, or a click on one in the notch. */
    const AGENTS = [
        { id: 'a1', name: 'Acestino', color: 'violet' },
        { id: 'a2', name: 'Codex', color: 'emerald' },
        { id: 'a3', name: 'Reader', color: 'sky' },
    ];
    const saved = [];
    const plainSettings = { get: () => settingsNow };
    buddy.configure({
        agents: { snapshot: () => ({ activeId: 'a1', agents: AGENTS }) },
        // As settings.js answers: one agent's view, else the buddy's (or the selected) one's.
        settings: { get: id => ({ ...settingsNow, agentId: id || settingsNow.buddyAgent || 'a1', computerUse: (id || settingsNow.buddyAgent || 'a1') !== 'a3' }) },
        setSettings: (patch) => {
            saved.push(patch);
            settingsNow = { ...settingsNow, ...patch };
        },
    });
    const live = () => windows.filter(window => !window.destroyed);

    await test('the agents are in the notch\'s state, with who it talks to and who may use the computer', async () => {
        await buddy.sync();
        assert.deepStrictEqual(state().agents.map(agent => agent.id), ['a1', 'a2', 'a3']);
        assert.strictEqual(state().agentId, 'a1');
        assert.deepStrictEqual(state().agents[2], { id: 'a3', name: 'Reader', color: 'sky', computerUse: false });
        assert.strictEqual(state().switchChord, 'Ctrl Alt Space');
    });

    await test('Ctrl+Alt+Space mid-sentence lets the words go, switches, saves it, and the next hold talks to the new agent afresh', async () => {
        cursor = { x: 600, y: 400 };
        // The last agent is still at work: a hold now would steer it.
        const old = buddy.conversation();
        busy.add(old);
        buddy.onPtt({ state: 'down', seq: 400 });
        assert.strictEqual(state().mode, 'steer');
        const before = state().switcher;
        buddy.onPtt({ state: 'next', seq: 401 });
        assert.strictEqual(listener().last('buddy-listen').action, 'cancel');
        assert.notStrictEqual(state().phase, 'listening');
        assert.strictEqual(state().agentId, 'a2');
        assert.strictEqual(state().switcher, before + 1);
        assert.deepStrictEqual(saved.pop(), { buddyAgent: 'a2' });
        // Its turn carries on, and is still the one drawn, until the next hold.
        assert.strictEqual(buddy.conversation(), old);
        const creates = said('create').length;
        buddy.onPtt({ state: 'down', seq: 402 });
        assert.strictEqual(state().mode, 'ask');
        assert.strictEqual(said('create').length, creates + 1);
        assert.deepStrictEqual(said('create').pop(), ['create', { agentId: 'a2', scope: 'global' }]);
        assert.notStrictEqual(buddy.conversation(), old);
        buddy.onPtt({ state: 'cancel', seq: 403 });
        busy.delete(old);
    });

    await test('pressed again it goes on round the list, back to the first', async () => {
        buddy.onPtt({ state: 'next', seq: 404 });
        assert.strictEqual(state().agentId, 'a3');
        buddy.onPtt({ state: 'next', seq: 405 });
        assert.strictEqual(state().agentId, 'a1');
        assert.deepStrictEqual(saved.slice(-2), [{ buddyAgent: 'a3' }, { buddyAgent: 'a1' }]);
    });

    await test('a click on an agent in the notch picks it; from anywhere else, or one not listed, nothing', () => {
        const notch = live()[0].webContents;
        assert.strictEqual(buddy.pick(notch, { agentId: 'a2' }), true);
        assert.strictEqual(state().agentId, 'a2');
        assert.strictEqual(buddy.pick({ send: () => {} }, { agentId: 'a3' }), false);
        assert.strictEqual(buddy.pick(notch, { agentId: 'nobody' }), false);
        assert.strictEqual(state().agentId, 'a2');
        // The one it already talks to: shown again, not saved again.
        const count = saved.length;
        assert.strictEqual(buddy.pick(notch, { agentId: 'a2' }), true);
        assert.strictEqual(saved.length, count);
    });

    await test('only the row of agents takes the mouse, only with the pointer on it, and not for long', async () => {
        const [main, other] = live();
        const mouse = window => window.calls.filter(call => call[0] === 'setIgnoreMouseEvents').map(call => call[1]);
        main.calls.length = 0;
        other.calls.length = 0;
        cursor = { x: 300, y: 600 };
        await wait(50);
        assert.strictEqual(buddy.hit(main.webContents, { x: 780, y: 40, width: 360, height: 30 }), true);
        assert.deepStrictEqual(mouse(main), [], 'the pointer is elsewhere: still click-through');
        cursor = { x: 900, y: 52 };
        await wait(60);
        assert.deepStrictEqual(mouse(main), [false]);
        cursor = { x: 900, y: 200 };
        await wait(60);
        assert.deepStrictEqual(mouse(main), [false, true]);
        // Gone from the notch while the pointer is on it: click-through at once.
        cursor = { x: 900, y: 52 };
        await wait(60);
        buddy.hit(main.webContents, null);
        assert.deepStrictEqual(mouse(main), [false, true, false, true]);
        // On the second display, in its own pixels.
        buddy.hit(other.webContents, { x: 10, y: 10, width: 60, height: 20 });
        cursor = { x: 1940, y: 20 };
        await wait(60);
        assert.deepStrictEqual(mouse(other), [false]);
        buddy.hit(other.webContents, null);
        assert.deepStrictEqual(mouse(other), [false, true]);
        // Not from a window of its own, nor a place that is no place.
        assert.strictEqual(buddy.hit({ send: () => {} }, { x: 0, y: 0, width: 10, height: 10 }), false);
        buddy.hit(main.webContents, { x: 0, y: 0, width: -5, height: 'x' });
        cursor = { x: 1, y: 1 };
        await wait(60);
        assert.deepStrictEqual(mouse(main), [false, true, false, true]);
    });

    await test('the notch is at the top middle until it is dragged, and stays where it is left', async () => {
        const [main] = live();
        assert.deepStrictEqual(state().place, { display: 1, x: 0.5, y: 0, dock: 'top' });
        // Let go on its own display: where its window says, kept as a setting.
        cursor = { x: 480, y: 540 };
        assert.strictEqual(buddy.moveNotch(main.webContents, { x: 0.25, y: 0.5, dock: false }), true);
        assert.deepStrictEqual(saved[saved.length - 1], { buddyNotchPlace: { display: '1', x: 0.25, y: 0.5, dock: false } });
        assert.deepStrictEqual(state().place, { display: 1, x: 0.25, y: 0.5, dock: false });
        // Docked: on the edge, whatever y said; `true`, as an older window says it, is the top.
        buddy.moveNotch(main.webContents, { x: 0.8, y: 0.3, dock: 'top' });
        assert.deepStrictEqual(state().place, { display: 1, x: 0.8, y: 0, dock: 'top' });
        buddy.moveNotch(main.webContents, { x: 0.6, y: 0.3, dock: true });
        assert.deepStrictEqual(state().place, { display: 1, x: 0.6, y: 0, dock: 'top' });
        // On a side: on that side, whatever x said.
        cursor = { x: 4, y: 300 };
        buddy.moveNotch(main.webContents, { x: 0.01, y: 0.3, dock: 'left' });
        assert.deepStrictEqual(state().place, { display: 1, x: 0, y: 0.3, dock: 'left' });
        assert.deepStrictEqual(saved[saved.length - 1], { buddyNotchPlace: { display: '1', x: 0, y: 0.3, dock: 'left' } });
        cursor = { x: 1915, y: 800 };
        buddy.moveNotch(main.webContents, { x: 0.98, y: 0.74, dock: 'right' });
        assert.deepStrictEqual(state().place, { display: 1, x: 1, y: 0.74, dock: 'right' });
        // An edge it does not dock to: floating.
        buddy.moveNotch(main.webContents, { x: 0.5, y: 0.99, dock: 'bottom' });
        assert.deepStrictEqual(state().place, { display: 1, x: 0.5, y: 0.99, dock: false });
        // Let go over the other display: there, under the pointer; at its top edge, docked.
        cursor = { x: 1920 + 640, y: 512 };
        buddy.moveNotch(main.webContents, { x: 1, y: 0.47, dock: false });
        assert.deepStrictEqual(state().place, { display: 2, x: 0.5, y: 0.5, dock: false });
        cursor = { x: 1920 + 320, y: 10 };
        buddy.moveNotch(main.webContents, { x: 1, y: 0.01, dock: false });
        assert.deepStrictEqual(state().place, { display: 2, x: 0.25, y: 0, dock: 'top' });
        assert.deepStrictEqual(saved[saved.length - 1], { buddyNotchPlace: { display: '2', x: 0.25, y: 0, dock: 'top' } });
        // At its right side, standing on it; in its top right corner, the nearer edge.
        cursor = { x: 1920 + 1270, y: 256 };
        buddy.moveNotch(main.webContents, { x: 1, y: 0.25, dock: false });
        assert.deepStrictEqual(state().place, { display: 2, x: 1, y: 0.25, dock: 'right' });
        cursor = { x: 1920 + 1275, y: 20 };
        buddy.moveNotch(main.webContents, { x: 1, y: 0.02, dock: false });
        assert.deepStrictEqual(state().place, { display: 2, x: 1, y: 0.0195, dock: 'right' });
        // Not from a window of its own, nor a place that is no place.
        const count = saved.length;
        assert.strictEqual(buddy.moveNotch({ send: () => {} }, { x: 0.5, y: 0.5 }), false);
        assert.strictEqual(buddy.moveNotch(main.webContents, { x: 'left', y: 0.5 }), false);
        assert.strictEqual(saved.length, count);
        // As read back after a restart; on a display that is not there now, the same place on the main one.
        settingsNow = { ...settingsNow, buddyNotchPlace: { display: '99', x: 0.3, y: 0.7, dock: false } };
        await buddy.sync();
        assert.deepStrictEqual(state().place, { display: 1, x: 0.3, y: 0.7, dock: false });
        // Put back from Settings.
        settingsNow = { ...settingsNow, buddyNotchPlace: null };
        await buddy.sync();
        assert.deepStrictEqual(state().place, { display: 1, x: 0.5, y: 0, dock: 'top' });
    });

    await test('pointed at another agent in Settings, the next hold starts afresh with that one', async () => {
        settingsNow = { ...settingsNow, buddyAgent: 'a3' };
        await buddy.sync();
        assert.strictEqual(state().agentId, 'a3');
        buddy.onPtt({ state: 'down', seq: 406 });
        assert.deepStrictEqual(said('create').pop(), ['create', { agentId: 'a3', scope: 'global' }]);
        buddy.onPtt({ state: 'cancel', seq: 407 });
        settingsNow = { ...settingsNow, buddyAgent: '' };
        buddy.configure({ settings: plainSettings, agents: null, setSettings: null });
        await buddy.sync();
    });

    await test('switched off, its windows go and Ctrl+Alt is no longer watched', async () => {
        settingsNow = { ...settingsNow, buddy: false };
        await buddy.sync();
        assert.strictEqual(buddy.isOn(), false);
        assert.ok(windows.every(window => window.destroyed));
        assert.deepStrictEqual(said('pushToTalk').pop(), ['pushToTalk', '']);
        assert.strictEqual(observer, null);
    });

    await test('not on Windows, it stays off', async () => {
        buddy._test.setPlatform('linux');
        settingsNow = { ...settingsNow, buddy: true };
        const before = windows.length;
        await buddy.sync();
        assert.strictEqual(buddy.isOn(), false);
        assert.strictEqual(windows.length, before);
        buddy._test.setPlatform('win32');
        settingsNow = { ...settingsNow, buddy: false };
    });

    /* computer.js's half, against the fake helper. */
    console.log('computer: push to talk and the buddy\'s picture');
    const computer2 = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'computer'));
    const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-buddy-')), 'helper.log');
    computer2._test.useHelper({ file: process.execPath, args: [path.join(__dirname, 'fixtures', 'fake-desktop-helper.js'), log] });
    computer2._test.setPlatform('win32');
    const events = [];
    computer2.configure({ ptt: message => events.push(message), hideFromCapture: () => {} });

    await test('push to talk is armed in the helper, and its events come through', async () => {
        const answer = await computer2.pushToTalk('ctrl+alt+test');
        assert.strictEqual(answer.ok, true);
        await wait(150);
        assert.deepStrictEqual(events.map(event => event.state), ['down', 'up']);
        const off = await computer2.pushToTalk('');
        assert.strictEqual(off.ok, true);
    });

    await test('a helper started afresh is armed again, switch key and all', async () => {
        await computer2.pushToTalk('ctrl+alt', { next: 'space' });
        const before = fs.readFileSync(log, 'utf8').split('\n').filter(line => line.includes('"ptt"')).length;
        process.kill(computer2._test.helperPid());
        // Started again a second after it went, which for a node stand-in
        // takes a moment more.
        for (let tries = 0; tries < 40; tries += 1) {
            await wait(100);
            const count = fs.readFileSync(log, 'utf8').split('\n').filter(line => line.includes('"ptt"')).length;
            if (count > before) break;
        }
        const lines = fs.readFileSync(log, 'utf8').split('\n').filter(line => line.includes('"ptt"'));
        assert.ok(lines.length > before, 'the new helper was told to watch the chord');
        assert.ok(lines[lines.length - 1].includes('"mods":"ctrl+alt"'));
        assert.ok(lines[lines.length - 1].includes('"next":"space"'), lines[lines.length - 1]);
        await computer2.pushToTalk('');
    });

    await test('the picture of the pointer\'s monitor becomes the latest screenshot', async () => {
        const look = await computer2.look();
        assert.strictEqual(look.ok, true);
        assert.strictEqual(look.image.mediaType, 'image/jpeg');
        assert.deepStrictEqual(look.pointer, [300, 200]);
        computer2.seed('conv-x', look.frame);
        assert.deepStrictEqual(computer2.frameToScreen('conv-x', 300, 200), { x: 600, y: 400 });
        assert.deepStrictEqual(computer2.screenToFrame('conv-x', 600, 400), { x: 300, y: 200, width: 1000, height: 500 });
        assert.strictEqual(computer2.screenToFrame('conv-x', 5000, 400), null);
        assert.strictEqual(computer2.frameToScreen('conv-none', 1, 1), null);
    });

    await test('push to talk is refused off Windows', async () => {
        computer2._test.setPlatform('darwin');
        const answer = await computer2.pushToTalk('ctrl+alt');
        assert.strictEqual(answer.ok, false);
        computer2._test.setPlatform('win32');
    });

    computer2.shutdown();

    /* elevenlabs.js against a stand-in for ElevenLabs' API. */
    console.log('elevenlabs');
    const elevenlabs = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'elevenlabs'));
    const calls = [];
    const streamBody = parts => new ReadableStream({
        start(controller) {
            for (const part of parts) controller.enqueue(new Uint8Array(part));
            controller.close();
        },
    });
    const reply = (status, body, parts) => ({
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
        body: parts ? streamBody(parts) : null,
    });
    let answer = () => reply(200, {}, [[1, 2], [3, 4, 5]]);
    elevenlabs._test.useFetch(async (url, options = {}) => {
        calls.push({ url, options });
        // As a real free account lists them: a Voice Library voice first, which such an account may not use.
        if (url.includes('/v2/voices')) {
            return reply(200, {
                voices: [
                    { voice_id: 'libraryVoice1', name: 'Danilo', category: 'professional' },
                    { voice_id: 'ownVoice12345', name: 'Hades', category: 'generated' },
                    { voice_id: 'firstVoice123', name: 'Roger', category: 'premade' },
                    { voice_id: 'bad id', name: 'x' },
                ],
            });
        }
        return answer(url, options);
    });

    await test('it streams raw PCM from the stream endpoint, with the key, model and voice', async () => {
        const chunks = [];
        const result = await elevenlabs.stream({ key: 'sk_1', text: 'Both are sent.', voiceId: 'voiceBBBBBBBB', model: 'eleven_v4', onAudio: chunk => chunks.push([...chunk]) });
        const call = calls[calls.length - 1];
        assert.strictEqual(call.url, 'https://api.elevenlabs.io/v1/text-to-speech/voiceBBBBBBBB/stream?output_format=pcm_24000');
        assert.strictEqual(call.options.method, 'POST');
        assert.strictEqual(call.options.headers['xi-api-key'], 'sk_1');
        assert.deepStrictEqual(JSON.parse(call.options.body), { text: 'Both are sent.', model_id: 'eleven_v4' });
        assert.deepStrictEqual(chunks, [[1, 2], [3, 4, 5]]);
        assert.deepStrictEqual(result, { rate: 24000, bytes: 5 });
    });

    await test('with no voice picked it uses one any plan can, not a library voice; a model it does not know becomes v4', async () => {
        await elevenlabs.stream({ key: 'sk_1', text: 'Hi.', voiceId: '', model: 'eleven_v9', onAudio: () => {} });
        const call = calls[calls.length - 1];
        assert.ok(call.url.includes('/text-to-speech/firstVoice123/stream'));
        assert.strictEqual(JSON.parse(call.options.body).model_id, 'eleven_v4');
        const listed = await elevenlabs.voices('sk_1');
        assert.deepStrictEqual(listed.voices.map(voice => voice.id), ['firstVoice123', 'ownVoice12345', 'libraryVoice1']);
        assert.deepStrictEqual(listed.voices[0], { id: 'firstVoice123', name: 'Roger', category: 'premade' });
    });

    await test('a tone\'s delivery goes as voice_settings: known fields only, kept in range, none when not given', async () => {
        await elevenlabs.stream({
            key: 'sk_1',
            text: 'Hi.',
            voiceId: 'voiceBBBBBBBB',
            model: 'eleven_flash_v2_5',
            voiceSettings: { stability: 0.3, style: 3, speed: 9, loudness: 1 },
            onAudio: () => {},
        });
        assert.deepStrictEqual(JSON.parse(calls[calls.length - 1].options.body).voice_settings, { stability: 0.3, style: 1, speed: 1.2 });
        await elevenlabs.stream({ key: 'sk_1', text: 'Hi.', voiceId: 'voiceBBBBBBBB', onAudio: () => {} });
        assert.ok(!('voice_settings' in JSON.parse(calls[calls.length - 1].options.body)));
    });

    await test('its refusals are said plainly: a bad key, no credits, a plan without the model', async () => {
        const refused = async (status, detail) => {
            answer = () => reply(status, { detail });
            try {
                await elevenlabs.stream({ key: 'sk_1', text: 'x', voiceId: 'voiceBBBBBBBB', onAudio: () => {} });
                return 'no error';
            } catch (error) {
                return error.message;
            }
        };
        assert.ok(/refused the key/.test(await refused(401, { code: 'invalid_api_key', status: 'invalid_api_key' })));
        assert.ok(/credits are used up/.test(await refused(402, { code: 'insufficient_credits' })));
        // ElevenLabs' own answer when a free account asks for a library voice: a 402, but not about credits.
        const library = await refused(402, { type: 'payment_required', code: 'paid_plan_required', status: 'payment_required', message: 'Free users cannot use library voices via the API.' });
        assert.ok(/cannot use Voice Library voices/.test(library), library);
        assert.ok(!/credits/.test(library), library);
        assert.ok(/plan does not include/.test(await refused(403, { code: 'model_access_denied' })));
        assert.ok(/answered 422: field required/.test(await refused(422, [{ loc: ['body', 'text'], msg: 'field required', type: 'missing' }])));
        await assert.rejects(elevenlabs.stream({ key: '', text: 'x', onAudio: () => {} }), /no ElevenLabs key/);
        answer = () => reply(200, {}, [[1, 2]]);
    });

    /* openrouter-tts.js against a stand-in for OpenRouter's API, shaped as it answered on 2026-11-11. */
    console.log('openrouter-tts');
    const orTts = require(path.join(__dirname, '..', 'src', 'main', 'ai', 'openrouter-tts'));
    const orCalls = [];
    const orReply = (status, body, parts, type = 'audio/pcm;rate=24000;channels=1') => ({
        ok: status >= 200 && status < 300,
        status,
        headers: { get: name => (name.toLowerCase() === 'content-type' ? type : null) },
        json: async () => body,
        body: parts ? streamBody(parts) : null,
    });
    let orAnswer = () => orReply(200, {}, [[1, 2], [3, 4]]);
    orTts._test.useFetch(async (url, options = {}) => {
        orCalls.push({ url, options });
        if (url.includes('/models?output_modalities=speech')) {
            return orReply(200, {
                data: [
                    { id: 'hexgrad/kokoro-82m', name: 'hexgrad: Kokoro 82M', supported_voices: ['af_alloy', 'af_heart'], pricing: { prompt: '0.00000062', completion: '0' } },
                    { id: 'elevenlabs/eleven-flash-v2.5', name: 'ElevenLabs: Eleven Flash v2.5', supported_voices: ['george', 'sarah'], pricing: { prompt: '0.00004', completion: '0' } },
                    { id: 'google/gemini-3.8-flash-tts', name: 'Google: Gemini 3.8 Flash TTS', supported_voices: ['Zephyr'], pricing: { prompt: '0.0000005', completion: '0.000009' } },
                    { id: 'fish-audio/s2.1-pro-free:free', name: 'Fish Audio: S2.1 Pro Free (free)', supported_voices: null, pricing: { prompt: '0', completion: '0' } },
                    { id: 'not a model', name: 'x' },
                ],
            });
        }
        return orAnswer(url, options);
    });

    await test('it streams PCM from /audio/speech with the key, model, voice and direction, at the rate the answer gives', async () => {
        const chunks = [];
        orAnswer = () => orReply(200, {}, [[1, 2], [3, 4, 5]], 'audio/pcm;rate=44100;channels=1');
        const result = await orTts.stream({
            key: 'sk-or-1',
            text: 'Both are sent.',
            model: 'fish-audio/s2.1-pro-free:free',
            voice: '',
            instructions: 'Read this aloud, warm.',
            onAudio: (chunk, rate) => chunks.push([[...chunk], rate]),
        });
        const call = orCalls[orCalls.length - 1];
        assert.strictEqual(call.url, 'https://openrouter.ai/api/v1/audio/speech');
        assert.strictEqual(call.options.method, 'POST');
        assert.strictEqual(call.options.headers.Authorization, 'Bearer sk-or-1');
        // A model with no voices of its own to pick is asked without one.
        assert.deepStrictEqual(JSON.parse(call.options.body), {
            model: 'fish-audio/s2.1-pro-free:free',
            input: 'Both are sent.',
            instructions: 'Read this aloud, warm.',
            response_format: 'pcm',
        });
        assert.deepStrictEqual(chunks, [[[1, 2], 44100], [[3, 4, 5], 44100]]);
        assert.deepStrictEqual(result, { rate: 44100, bytes: 5 });
        orAnswer = () => orReply(200, {}, [[1, 2]]);
    });

    await test('with no voice picked it takes the model\'s first; with no model, the default; a voice picked goes as it is', async () => {
        await orTts.stream({ key: 'sk-or-1', text: 'Hi.', model: '', onAudio: () => {} });
        let body = JSON.parse(orCalls[orCalls.length - 1].options.body);
        assert.deepStrictEqual({ model: body.model, voice: body.voice }, { model: 'elevenlabs/eleven-flash-v2.5', voice: 'george' });
        await orTts.stream({ key: 'sk-or-1', text: 'Hi.', model: 'hexgrad/kokoro-82m', voice: 'af_heart', onAudio: () => {} });
        body = JSON.parse(orCalls[orCalls.length - 1].options.body);
        assert.deepStrictEqual({ model: body.model, voice: body.voice }, { model: 'hexgrad/kokoro-82m', voice: 'af_heart' });
        assert.ok(!('instructions' in body));
        // A model id that is not one becomes the default rather than going out as it is.
        await orTts.stream({ key: 'sk-or-1', text: 'Hi.', model: '../../x', voice: 'george', onAudio: () => {} });
        assert.strictEqual(JSON.parse(orCalls[orCalls.length - 1].options.body).model, 'elevenlabs/eleven-flash-v2.5');
        assert.strictEqual(orTts._test.rateOf({ headers: { get: () => 'audio/pcm' } }), 24000);
    });

    await test('the speech models are listed with their voices and a price per million characters, when there is one', async () => {
        const { models } = await orTts.models();
        assert.deepStrictEqual(models.map(model => model.id), [
            'elevenlabs/eleven-flash-v2.5', 'fish-audio/s2.1-pro-free:free', 'google/gemini-3.8-flash-tts', 'hexgrad/kokoro-82m',
        ]);
        const byId = Object.fromEntries(models.map(model => [model.id, model]));
        assert.strictEqual(byId['elevenlabs/eleven-flash-v2.5'].price, 40);
        assert.strictEqual(byId['hexgrad/kokoro-82m'].price, 0.62);
        assert.strictEqual(byId['fish-audio/s2.1-pro-free:free'].price, 0);
        // Priced by its output too: no one figure to show.
        assert.strictEqual(byId['google/gemini-3.8-flash-tts'].price, null);
        assert.deepStrictEqual(byId['fish-audio/s2.1-pro-free:free'].voices, []);
        // Listed without a key, and once in a while rather than on every call.
        const listings = orCalls.filter(call => call.url.includes('/models'));
        assert.ok(listings.every(call => !call.options.headers?.Authorization));
        assert.strictEqual(listings.length, 1);
    });

    await test('its refusals are said plainly: a bad key, no credits, a voice the model lacks, an MP3-only model', async () => {
        const refused = async (status, message) => {
            orAnswer = () => orReply(status, { error: { code: status, message } }, null, 'application/json');
            try {
                await orTts.stream({ key: 'sk-or-1', text: 'x', model: 'hexgrad/kokoro-82m', voice: 'af_heart', onAudio: () => {} });
                return 'no error';
            } catch (error) {
                return error.message;
            }
        };
        assert.ok(/refused the key/.test(await refused(401, 'User not found.')));
        assert.ok(/credits are used up/.test(await refused(402, 'Insufficient credits. Add more using https://openrouter.ai/credits')));
        assert.ok(/does not have the voice/.test(await refused(400, 'Unknown voice "x". Supported voices: a, b')));
        assert.ok(/only sends MP3/.test(await refused(400, 'MiniMax TTS only supports response_format="mp3" for streaming. Got "pcm".')));
        assert.ok(/model is gone/.test(await refused(400, 'Model nope/not-a-model does not exist')));
        assert.ok(/answered 502: Provider returned error/.test(await refused(502, 'Provider returned error')));
        await assert.rejects(orTts.stream({ key: '', text: 'x', onAudio: () => {} }), /no OpenRouter key/);
        orAnswer = () => orReply(200, {}, [[1, 2]]);
    });

    console.log('buddy drawings (renderer/lib/sketch.js)');
    const sketch = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'sketch.js')).href);
    /** Every x,y pair of a path's data. */
    const pointsOf = d => [...String(d).matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map(m => [Number(m[1]), Number(m[2])]);

    await test('a shape is drawn the same every time, and another differently', () => {
        const one = sketch.sketchOf({ kind: 'circle', x: 300, y: 200, r: 20 });
        assert.deepStrictEqual(sketch.sketchOf({ kind: 'circle', x: 300, y: 200, r: 20 }), one);
        assert.notDeepStrictEqual(sketch.sketchOf({ kind: 'circle', x: 301, y: 200, r: 20 }).paths, one.paths);
        assert.strictEqual(sketch.sketchOf({ kind: 'nothing' }), null);
    });

    await test('a loop goes round the thing, clear of it, a little more than once', () => {
        const { paths, label } = sketch.sketchOf({ kind: 'circle', x: 300, y: 200, r: 20 });
        const ends = pointsOf(paths[0]).filter((_, i, all) => i === 0 || i === all.length - 1);
        const distances = pointsOf(paths[0]).map(([x, y]) => Math.hypot(x - 300, y - 200));
        assert.ok(Math.min(...distances) > 20, `never on the thing (${Math.min(...distances)})`);
        assert.ok(Math.max(...distances) < 40, `not far from it (${Math.max(...distances)})`);
        // It ends past where it began, as a hand closing a loop does.
        assert.ok(Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]) < 30);
        assert.ok(label.x > 320, 'the label is beside the loop');
    });

    await test('a box surrounds its region, with a fill the size of it and the label above', () => {
        const { paths, fill, label } = sketch.sketchOf({ kind: 'highlight', x: 100, y: 200, w: 300, h: 80 });
        const points = pointsOf(paths[0]);
        assert.ok(Math.min(...points.map(p => p[0])) < 100 && Math.max(...points.map(p => p[0])) > 400);
        assert.ok(Math.min(...points.map(p => p[1])) < 200 && Math.max(...points.map(p => p[1])) > 280);
        assert.deepStrictEqual(fill, { x: 94, y: 194, width: 312, height: 92 });
        assert.ok(label.y < 194, 'above the box');
        // At the top of the screen there is no room above: the label goes just inside.
        assert.ok(sketch.sketchOf({ kind: 'highlight', x: 10, y: 4, w: 100, h: 30 }).label.y > 0);
    });

    await test('an arrow runs from its tail to just short of the thing, its head pointing at it', () => {
        const { paths, head, label } = sketch.sketchOf({ kind: 'arrow', x1: 100, y1: 300, x2: 400, y2: 300 });
        const shaft = pointsOf(paths[0]);
        assert.deepStrictEqual(shaft[0], [100, 300]);
        const tip = shaft[shaft.length - 1];
        assert.ok(tip[0] < 400 && tip[0] > 385, `stops just short (${tip[0]})`);
        const barbs = pointsOf(head);
        assert.deepStrictEqual(barbs[1], tip);
        // Both barbs trail back from the tip, one on each side of the shaft.
        assert.ok(barbs[0][0] < tip[0] && barbs[2][0] < tip[0]);
        assert.ok((barbs[0][1] - tip[1]) * (barbs[2][1] - tip[1]) < 0);
        assert.ok(label.x < 100 && label.align === 'centre', 'the label sits behind the tail');
    });

    await test('a line under words runs their length, under the baseline', () => {
        const { paths, label } = sketch.sketchOf({ kind: 'underline', x: 50, y: 120, w: 200 });
        const points = pointsOf(paths[0]);
        assert.ok(points[0][0] < 50 && points[points.length - 1][0] > 250);
        assert.ok(points.every(([, y]) => y > 120 && y < 130));
        assert.ok(label.x > 250 && label.y < 120, 'the label goes after the words, not over the next line');
    });

    await test('a shape is put on its display by where it is drawn about, in that window\'s pixels', () => {
        assert.deepStrictEqual(sketch.centreOf({ kind: 'highlight', x: 10, y: 20, w: 100, h: 40 }), { x: 60, y: 40 });
        assert.deepStrictEqual(sketch.centreOf({ kind: 'arrow', x1: 0, y1: 0, x2: 2000, y2: 100 }), { x: 2000, y: 100 });
        assert.deepStrictEqual(
            sketch.moved({ kind: 'arrow', x1: 1930, y1: 10, x2: 2000, y2: 100, label: 'a' }, 1920, 0),
            { kind: 'arrow', x1: 10, y1: 10, x2: 80, y2: 100, label: 'a' },
        );
    });

    console.log('buddy cursor look & theme palettes');
    const buddyLook = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'buddy-look.js')).href);
    const appColors = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'app-colors.js')).href);

    await test('buddy look settings resolve shapes, colors, custom hex, agent color, and rainbow attributes', () => {
        const clean = buddyLook.cleanLook({ color: 'neon', shape: 'rocket', trail: 'comet', size: 'l', glow: 'neon' });
        assert.deepStrictEqual(clean, {
            color: 'neon', shape: 'rocket', emoji: buddyLook.DEFAULT_EMOJI, trail: 'comet', size: 'l', glow: 'neon',
        });
        assert.strictEqual(buddyLook.cleanLook({ color: 'bad', shape: 'bad' }).color, 'violet');
        assert.strictEqual(buddyLook.cleanLook({ color: '#12abef' }).color, '#12abef');

        const rainbowAttrs = buddyLook.lookAttributes({ color: 'rainbow', glow: 'neon', size: 'xl' });
        assert.strictEqual(rainbowAttrs['data-rainbow'], 'true');
        assert.strictEqual(rainbowAttrs['data-glow'], 'neon');
        assert.strictEqual(rainbowAttrs.style['--mark-size'], '1.65');

        const agentAttrs = buddyLook.lookAttributes({ color: 'agent' }, 'emerald');
        assert.strictEqual(agentAttrs.style['--buddy-to'], '#059669');
        assert.strictEqual(agentAttrs['data-rainbow'], undefined);
    });

    await test('buddy.sync() forwards cursor look changes to overlay state', async () => {
        settingsNow = {
            ...settingsNow,
            buddy: true,
            buddyMarkColor: 'aurora',
            buddyMarkShape: 'cat',
            buddyMarkTrail: 'bubbles',
            buddyMarkSize: 'l',
            buddyMarkGlow: 'neon',
            buddyMarkEmoji: '\u{1F431}',
        };
        await buddy.sync();
        assert.deepStrictEqual(state().look, {
            color: 'aurora',
            shape: 'cat',
            emoji: '\u{1F431}',
            trail: 'bubbles',
            size: 'l',
            glow: 'neon',
        });
    });

    await test('theme presets have unique ids, valid hex ramps, vivid/classic groups, and randomPalette works', () => {
        const ids = appColors.APP_COLOR_PRESETS.map(p => p.id);
        assert.strictEqual(new Set(ids).size, ids.length, 'unique preset ids');
        assert.ok(ids.length >= 45, `expected expanded presets, got ${ids.length}`);
        const groups = new Set(appColors.APP_COLOR_PRESETS.map(appColors.presetGroup));
        assert.ok(groups.has('vivid') && groups.has('classic'));
        for (const preset of appColors.APP_COLOR_PRESETS) {
            for (const field of appColors.APP_COLOR_FIELDS) {
                assert.match(preset.colors[field.key], /^#[0-9a-f]{6}$/i, `${preset.id}.${field.key}`);
            }
        }
        const rolled = appColors.randomPalette(() => 0.42);
        for (const field of appColors.APP_COLOR_FIELDS) {
            assert.match(rolled[field.key], /^#[0-9a-f]{6}$/i, `random.${field.key}`);
        }
        assert.strictEqual(appColors.INITIAL_THEME, 'dark');
        assert.deepStrictEqual(appColors.DEFAULT_APP_COLORS, {
            base: '#131315',
            raised: '#1c1c1e',
            control: '#27272a',
            hover: '#323236',
            active: '#3f3f44',
            muted: '#8e8e93',
        });
        assert.deepStrictEqual(appColors.INITIAL_APP_COLORS, appColors.DEFAULT_APP_COLORS);
        assert.strictEqual(appColors.matchPreset(appColors.DEFAULT_APP_COLORS), 'cloud-matte');
    });

    buddy.shutdown();

    if (failures > 0) {
        console.log(`${failures} failing`);
        process.exit(1);
    }
    console.log('all passed');
    process.exit(0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
