/**
 * Two-tier Skydive tool executor + optional trajectory recorder for Acestes Buddy.
 *
 *   Tier 1 (Fast reflexes, <150 ms):
 *     click_screen, type_text, press_keys, scroll_screen, open_app, draw_on_screen
 *     -> Executed directly via Turbo desktop-helper.exe (or Buddy's screen overlay),
 *        converting live frame pixel coordinates cleanly into screen coordinates.
 *
 *   Tier 2 (Heavy background work, NON_BLOCKING):
 *     delegate_to_agent, steer_agent, stop_agent
 *     -> Hands off complex coding, SSH, or multi-step work to the user's Acestes agent
 *        while the live multimodal voice+vision session keeps talking seamlessly.
 *
 *   Trajectory Recorder (optional, off by default):
 *     Logs `{ at, cursor, frame, tool, args, result }` into `userData/skydive-traces/`
 *     so real desktop interactions can fine-tune a custom Acestes-Live omni LoRA model.
 */

const fs = require('fs');
const path = require('path');

let electron = {};
try {
    electron = require('electron');
} catch {
    // Plain Node test run.
}

/** Convert frame pixel coordinates (x, y) into physical screen coordinates using the live frame's region + scale. */
function framePointToScreen(frame, x, y) {
    const fx = Number(x);
    const fy = Number(y);
    if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
    if (!frame || !Array.isArray(frame.region) || frame.region.length < 4) {
        return { x: Math.round(fx), y: Math.round(fy) };
    }
    const scale = Number(frame.scale) || 1;
    const clampedX = frame.width ? Math.max(0, Math.min(frame.width - 1, fx)) : fx;
    const clampedY = frame.height ? Math.max(0, Math.min(frame.height - 1, fy)) : fy;
    return {
        x: Math.round(frame.region[0] + clampedX / scale),
        y: Math.round(frame.region[1] + clampedY / scale),
    };
}

/** Convert frame pixel coordinates into Electron DIP coordinates for Buddy's drawing overlay. */
function framePointToDip(frame, x, y) {
    const screenPt = framePointToScreen(frame, x, y);
    if (!screenPt) return null;
    try {
        if (typeof electron.screen?.screenToDipPoint === 'function') {
            return electron.screen.screenToDipPoint(screenPt);
        }
    } catch {
        // Fall through to physical coords in tests.
    }
    return screenPt;
}

/**
 * A glance at the desktop (computer.glance) as the few lines a planner reads:
 * the window in front, what can be pressed in it, and what else is open.
 */
function describeScreen(glance, { maxControls = 30, maxWindows = 6 } = {}) {
    if (!glance || typeof glance !== 'object') return '';
    const quote = value => `"${String(value || '').replace(/\s+/g, ' ').replace(/"/g, "'").trim().slice(0, 70)}"`;
    const lines = [];
    const front = glance.window;
    if (front?.title || front?.process) {
        lines.push(`Active window: ${quote(front.title || front.process)}${front.process ? ` (${front.process})` : ''}`);
    }
    const controls = (Array.isArray(glance.controls) ? glance.controls : [])
        .filter(control => control?.name)
        .slice(0, maxControls)
        .map(control => `${quote(control.name)} ${control.role || 'control'}`);
    if (controls.length) lines.push(`Controls in it: ${controls.join(', ')}`);
    const others = (Array.isArray(glance.windows) ? glance.windows : [])
        .filter(other => other?.title)
        .slice(0, maxWindows)
        .map(other => `${quote(other.title)}${other.process ? ` (${other.process})` : ''}`);
    if (others.length) lines.push(`Other open windows: ${others.join(', ')}`);
    return lines.join('\n');
}

/** Append one trajectory step (JPEG frame + action + result) for future LoRA fine-tuning. */
function recordTraceStep({ enabled = false, sessionId = 'default', frame = null, tool = '', args = {}, result = {}, userText = '' } = {}) {
    if (!enabled) return;
    try {
        const base = typeof electron.app?.getPath === 'function'
            ? path.join(electron.app.getPath('userData'), 'skydive-traces')
            : path.join(process.cwd(), '.skydive-traces');
        const dir = path.join(base, String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '_'));
        fs.mkdirSync(dir, { recursive: true });
        const stepId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        let frameFile = '';
        if (frame?.data) {
            frameFile = `${stepId}.jpg`;
            fs.writeFileSync(path.join(dir, frameFile), Buffer.from(frame.data, 'base64'));
        }
        const record = {
            at: Date.now(),
            frameFile,
            frameMeta: frame ? {
                width: frame.width,
                height: frame.height,
                region: frame.region,
                scale: frame.scale,
                pointer: frame.pointer,
                cursor: frame.cursor,
            } : null,
            userText: String(userText || '').slice(0, 400),
            tool,
            args,
            result,
        };
        fs.appendFileSync(path.join(dir, 'trace.jsonl'), `${JSON.stringify(record)}\n`, 'utf8');
    } catch {
        // Never break live desktop execution if trace recording fails.
    }
}

/**
 * Create a tool executor bound to Buddy's desktop helper, agent dispatcher, and overlay.
 */
/**
 * The address to open for what a model asked for. A small model told "open a
 * new tab" asks for a page that is not one (google.com/newtab): it gets the
 * page it meant.
 */
function openableUrl(url) {
    const text = String(url || '').trim();
    if (/^(chrome|edge|about):\/?\/?(newtab|new-tab-page|blank)\/?$/i.test(text)) return 'https://www.google.com';
    if (/^(https?:\/\/)?(www\.)?google\.[a-z.]+\/(newtab|new-tab|new_tab)\/?$/i.test(text)) return 'https://www.google.com';
    return text;
}

function createExecutor({
    computer,
    getLatestFrame = () => computer?.latestScreenFrame?.() || null,
    canUseComputer = () => true,
    allowReflexes = () => true,
    recordTraces = () => false,
    sessionId = () => 'skydive',
    onReflexLabel = () => {},
    onDraw = () => {},
    onDelegate = async () => ({ ok: false, error: 'Agent dispatcher unavailable.' }),
    onSteer = async () => ({ ok: false, error: 'No active agent to steer.' }),
    onStop = async () => ({ ok: true }),
    // A model that sees the screen may hand a click it cannot place to the agent. One that
    // only reads the names of the controls is told the name was wrong, and picks again.
    delegateMissedTaps = () => true,
} = {}) {
    return async function executeToolCall({ name = '', args = {}, userText = '' } = {}) {
        const frame = getLatestFrame();
        let result = { ok: false, error: `Unknown tool: ${name}` };

        try {
            if (name === 'click_screen') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    const pt = framePointToScreen(frame, args.x, args.y);
                    if (!pt) {
                        result = { ok: false, error: 'Missing x/y coordinates.' };
                    } else {
                        onReflexLabel(args.label ? `Clicking ${args.label}` : 'Clicking', pt);
                        const res = await computer.reflexAction('click', {
                            x: pt.x,
                            y: pt.y,
                            button: args.button || 'left',
                            double: Boolean(args.double),
                        });
                        result = { ok: Boolean(res?.ok), x: pt.x, y: pt.y, ...(res?.error ? { error: res.error } : {}) };
                    }
                }
            } else if (name === 'type_text') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    onReflexLabel('Typing');
                    const res = await computer.reflexAction('type', {
                        text: String(args.text || ''),
                        submit: Boolean(args.submit),
                    });
                    result = { ok: Boolean(res?.ok), typed: String(args.text || '').length, ...(res?.error ? { error: res.error } : {}) };
                }
            } else if (name === 'press_keys') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    onReflexLabel(`Pressing ${args.keys || 'keys'}`);
                    const res = await computer.reflexAction('keys', { keys: String(args.keys || '') });
                    result = { ok: Boolean(res?.ok), keys: String(args.keys || ''), ...(res?.error ? { error: res.error } : {}) };
                }
            } else if (name === 'scroll_screen') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    const pt = (args.x != null && args.y != null) ? framePointToScreen(frame, args.x, args.y) : null;
                    onReflexLabel(`Scrolling ${args.direction || 'down'}`);
                    const res = await computer.reflexAction('scroll', {
                        direction: args.direction || 'down',
                        amount: args.amount || 4,
                        ...(pt ? { x: pt.x, y: pt.y } : {}),
                    });
                    result = { ok: Boolean(res?.ok), direction: args.direction || 'down', ...(res?.error ? { error: res.error } : {}) };
                }
            } else if (name === 'open_app') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    onReflexLabel(`Opening ${args.name || 'app'}`);
                    const res = await computer.reflexAction('launch', { name: String(args.name || '') });
                    result = { ok: Boolean(res?.ok), name: String(args.name || ''), ...(res?.error ? { error: res.error } : {}) };
                }
            } else if (name === 'open_url') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    const url = openableUrl(args.url);
                    onReflexLabel(`Opening ${url.replace(/^https?:\/\//i, '').slice(0, 32)}`);
                    const res = await computer.reflexAction('url', { url });
                    result = { ok: Boolean(res?.ok), url, ...(res?.error ? { error: res.error } : {}) };
                }
            } else if (name === 'search_web') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    const query = String(args.query || '').trim();
                    if (!query) {
                        result = { ok: false, error: 'Missing search query.' };
                    } else {
                        onReflexLabel(`Searching ${query.slice(0, 32)}`);
                        const res = await computer.reflexAction('url', {
                            url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
                        });
                        result = { ok: Boolean(res?.ok), query, ...(res?.error ? { error: res.error } : {}) };
                    }
                }
            } else if (name === 'focus_window') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    const target = String(args.name || '').trim();
                    onReflexLabel(`Switching to ${target || 'window'}`);
                    const res = await computer.reflexAction('focus', { name: target });
                    if (res?.ok) {
                        result = { ok: true, name: target };
                    } else {
                        // Also try clicking a matching tab/control in the active window (e.g. "YouTube" tab in Chrome).
                        const tapped = await computer.reflexAction('tap', { label: target });
                        if (tapped?.ok) {
                            result = { ok: true, tapped: tapped.tapped || target };
                        } else {
                            // Window not open yet: launch it instead so "switch to Chrome" still works seamlessly.
                            const launched = await computer.reflexAction('launch', { name: target });
                            result = { ok: Boolean(launched?.ok), name: target, ...(launched?.error ? { error: launched.error } : {}) };
                        }
                    }
                }
            } else if (name === 'tap_ui') {
                if (!canUseComputer() || !allowReflexes()) {
                    result = { ok: false, error: 'Fast desktop reflexes are disabled in Settings.' };
                } else {
                    const label = String(args.label || '').trim();
                    onReflexLabel(`Clicking ${label}`);
                    const res = await computer.reflexAction('tap', { label });
                    if (res?.ok) {
                        result = { ok: true, tapped: res.tapped || label, role: res.role || '' };
                    } else if (label && !delegateMissedTaps()) {
                        // Said the name of a window, not of a control in this one: that is a switch.
                        const focused = await computer.reflexAction('focus', { name: label });
                        result = focused?.ok
                            ? { ok: true, focused: label }
                            : { ok: false, error: `Nothing called "${label}" in the active window.` };
                    } else if (label) {
                        // Seamless fallback to full Acestes agent if the control is in another window or canvas.
                        result = await onDelegate(`Click or switch to "${label}" on screen.`, frame);
                    } else {
                        result = { ok: false, error: res?.error || 'Control not found.' };
                    }
                }
            } else if (name === 'draw_on_screen') {
                const kind = ['circle', 'highlight', 'arrow', 'underline'].includes(args.kind) ? args.kind : 'circle';
                const p1 = framePointToDip(frame, args.x, args.y);
                const p2 = (args.x2 != null && args.y2 != null) ? framePointToDip(frame, args.x2, args.y2) : null;
                if (!p1) {
                    result = { ok: false, error: 'Missing coordinates to draw.' };
                } else {
                    let shape;
                    if (kind === 'circle') {
                        const r = p2 ? Math.max(24, Math.min(240, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y)))) : 42;
                        shape = { kind: 'circle', x: p1.x, y: p1.y, r, label: String(args.label || '').slice(0, 60) };
                    } else if (kind === 'arrow') {
                        const tx = p2 ? p2.x : p1.x;
                        const ty = p2 ? p2.y : p1.y;
                        const fx = p2 ? p1.x : p1.x - 90;
                        const fy = p2 ? p1.y : p1.y - 60;
                        shape = { kind: 'arrow', x1: fx, y1: fy, x2: tx, y2: ty, label: String(args.label || '').slice(0, 60) };
                    } else if (kind === 'highlight') {
                        const w = p2 ? Math.max(40, Math.abs(p2.x - p1.x)) : 160;
                        const h = p2 ? Math.max(24, Math.abs(p2.y - p1.y)) : 44;
                        shape = { kind: 'highlight', x: Math.min(p1.x, p2 ? p2.x : p1.x - w / 2), y: Math.min(p1.y, p2 ? p2.y : p1.y - h / 2), w, h, label: String(args.label || '').slice(0, 60) };
                    } else {
                        const tx = p2 ? p2.x : p1.x + 140;
                        shape = { kind: 'underline', x1: p1.x, y1: p1.y, x2: tx, y2: p2 ? p2.y : p1.y, label: String(args.label || '').slice(0, 60) };
                    }
                    onDraw(shape);
                    result = { ok: true, drawn: kind };
                }
            } else if (name === 'delegate_to_agent') {
                const task = String(args.task || '').trim();
                if (!task) result = { ok: false, error: 'Missing task description.' };
                else result = await onDelegate(task, frame);
            } else if (name === 'draw_picture') {
                // A picture is drawn by eye, a stroke at a time: the agent's work, which sees the canvas.
                const what = String(args.what || '').trim();
                if (!what) result = { ok: false, error: 'Nothing to draw was named.' };
                else {
                    result = await onDelegate(
                        `Draw this with the mouse, in the drawing app that is open (open Paint if there is none): ${what}. `
                        + 'Pick the pencil or a brush, then drag on the canvas in several strokes until the picture can be recognised.',
                        frame,
                    );
                }
            } else if (name === 'steer_agent') {
                const note = String(args.note || '').trim();
                if (!note) result = { ok: false, error: 'Missing steering note.' };
                else result = await onSteer(note);
            } else if (name === 'stop_agent') {
                result = await onStop();
            }
        } catch (error) {
            result = { ok: false, error: error?.message || String(error) };
        }

        recordTraceStep({
            enabled: Boolean(recordTraces()),
            sessionId: sessionId(),
            frame,
            tool: name,
            args,
            result,
            userText,
        });
        return result;
    };
}

module.exports = {
    framePointToScreen,
    framePointToDip,
    describeScreen,
    openableUrl,
    recordTraceStep,
    createExecutor,
};
