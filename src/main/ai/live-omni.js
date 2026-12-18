/**
 * Pluggable Full-Duplex Multimodal (Vision + Voice + Non-Blocking Tools) client
 * for Acestes Desktop Buddy ("Skydive" architecture).
 *
 * Streams continuous mic PCM16 audio + diff-gated live desktop JPEG frames over
 * one persistent WebSocket session and receives live 24 kHz spoken audio, barge-in
 * interrupts, transcripts, and native function calls:
 *
 *   - 'gemini-live'     Google Gemini Live BidiGenerateContent API (audio + video + NON_BLOCKING tools)
 *   - 'openai-realtime' OpenAI Realtime API (audio + input_image frames + function calling)
 *   - 'local-omni'      OpenAI-Realtime-compatible local server (vllm-omni MiniCPM-o-4_5 / Qwen3-Omni / Acestes-Live)
 */

const wsClient = require('./ws-client');
const tones = require('./buddy-tone');

const PROVIDERS = new Set(['gemini-live', 'openai-realtime', 'local-omni']);

const DEFAULT_PROVIDER = 'gemini-live';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';
const DEFAULT_OPENAI_MODEL = 'gpt-realtime';
const DEFAULT_LOCAL_OMNI_URL = 'ws://127.0.0.1:8999/v1/realtime';
const DEFAULT_LOCAL_OMNI_MODEL = 'openbmb/MiniCPM-o-4_5';

const GEMINI_VOICES = ['Aoede', 'Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'];
const OPENAI_VOICES = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'];

const SECRETS = {
    'gemini-live': 'gemini',
    'openai-realtime': 'openai-realtime',
    'local-omni': 'local-omni',
};

const GEMINI_WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.BidiGenerateContent';
const OPENAI_WS_BASE = 'wss://api.openai.com/v1/realtime';

function cleanProvider(value) {
    const raw = String(value || '').trim().toLowerCase();
    return PROVIDERS.has(raw) ? raw : DEFAULT_PROVIDER;
}

function cleanLocalUrl(value, fallback = DEFAULT_LOCAL_OMNI_URL) {
    const text = String(value ?? '').trim();
    if (!text) return fallback;
    try {
        const parsed = new URL(text);
        if (!['ws:', 'wss:', 'http:', 'https:'].includes(parsed.protocol)) return fallback;
        if (parsed.username || parsed.password) return fallback;
        const proto = parsed.protocol === 'http:' ? 'ws:' : parsed.protocol === 'https:' ? 'wss:' : parsed.protocol;
        const pathname = parsed.pathname.replace(/\/+$/, '') || '/v1/realtime';
        return `${proto}//${parsed.host}${pathname}`.slice(0, 300);
    } catch {
        return fallback;
    }
}

function isLocalAddress(url) {
    try {
        const host = new URL(url).hostname.toLowerCase();
        return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
    } catch {
        return false;
    }
}

/**
 * Shared two-tier Skydive tool definitions:
 *  - Tier 1 (Fast reflexes): direct Turbo desktop-helper execution (<150 ms)
 *  - Tier 2 (Deep work): NON_BLOCKING delegation/steering to the user's Acestes coding/SSH agent
 */
const SKYDIVE_TOOLS = [
    {
        name: 'click_screen',
        description: 'Click a visible UI element on the live screen frame using pixel coordinates (x, y) from the latest video frame.',
        nonBlocking: false,
        sight: true,
        parameters: {
            type: 'object',
            properties: {
                x: { type: 'number', description: 'Horizontal pixel coordinate in the latest screen frame.' },
                y: { type: 'number', description: 'Vertical pixel coordinate in the latest screen frame.' },
                button: { type: 'string', enum: ['left', 'right', 'middle'], description: 'Mouse button (default left).' },
                double: { type: 'boolean', description: 'True for double-click.' },
                label: { type: 'string', description: 'Short name of what is being clicked (shown in notch).' },
            },
            required: ['x', 'y'],
        },
    },
    {
        name: 'type_text',
        description: 'Type text where the keyboard focus is. It types straight away: no field has to be clicked first.',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                text: { type: 'string', description: 'Exact text to type.' },
                submit: { type: 'boolean', description: 'Press Enter after typing.' },
            },
            required: ['text'],
        },
    },
    {
        name: 'press_keys',
        description: 'Press a key or keyboard shortcut. It is the way to close the current tab ("ctrl+w"), open a new tab ("ctrl+t"), go back ("alt+left"), undo ("ctrl+z"), select all ("ctrl+a"), copy ("ctrl+c"), paste ("ctrl+v"), send or submit what was typed ("enter"), cancel ("escape"), close the window ("alt+f4"), switch to the previous window ("alt+tab") and show the desktop ("win+d").',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                keys: { type: 'string', description: 'Key or shortcut combination.' },
            },
            required: ['keys'],
        },
    },
    {
        name: 'scroll_screen',
        description: 'Scroll the page or list under the cursor up or down.',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                direction: { type: 'string', enum: ['up', 'down'] },
                amount: { type: 'number', description: 'Scroll ticks (1 to 12, default 4).' },
                x: { type: 'number', description: 'Optional horizontal pixel coordinate in the frame.', sight: true },
                y: { type: 'number', description: 'Optional vertical pixel coordinate in the frame.', sight: true },
            },
            required: ['direction'],
        },
    },
    {
        name: 'open_app',
        description: 'Open a desktop application by name, or bring it to the front if it is already open (e.g. "chrome", "notepad", "terminal", "code").',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                name: { type: 'string', description: 'Application name or executable.' },
            },
            required: ['name'],
        },
    },
    {
        name: 'open_url',
        description: 'Go to a website: opens its address in a new browser tab.',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                url: { type: 'string', description: 'Full URL such as https://youtube.com' },
            },
            required: ['url'],
        },
    },
    {
        name: 'search_web',
        description: 'Search the web and show the results in a new browser tab. Only when they tell you to search, look up or google something, never to answer a question they asked the assistant.',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'What to search for.' },
            },
            required: ['query'],
        },
    },
    {
        name: 'focus_window',
        description: 'Bring a window that is already open to the front, by its title or app name.',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                name: { type: 'string', description: 'Window title or app name (e.g. "chrome", "Visual Studio Code", "Discord").' },
            },
            required: ['name'],
        },
    },
    {
        name: 'tap_ui',
        description: 'Click something in the active window by the text shown on it: a button, link, menu item, field or browser tab.',
        nonBlocking: false,
        parameters: {
            type: 'object',
            properties: {
                label: { type: 'string', description: 'The text shown on the button, tab, link or field.' },
            },
            required: ['label'],
        },
    },
    {
        name: 'draw_on_screen',
        description: 'Draw a temporary hand-drawn annotation on the user screen to point out or highlight something while explaining.',
        nonBlocking: true,
        sight: true,
        parameters: {
            type: 'object',
            properties: {
                kind: { type: 'string', enum: ['circle', 'highlight', 'arrow', 'underline'] },
                x: { type: 'number', description: 'Primary x coordinate in frame pixels.' },
                y: { type: 'number', description: 'Primary y coordinate in frame pixels.' },
                x2: { type: 'number', description: 'Optional end x (or width/radius) in frame pixels.' },
                y2: { type: 'number', description: 'Optional end y (or height) in frame pixels.' },
                label: { type: 'string', description: 'Optional short caption beside the drawing.' },
            },
            required: ['kind', 'x', 'y'],
        },
    },
    {
        name: 'draw_picture',
        description: 'Draw or sketch a picture with the mouse in a drawing app such as Paint, when they ask for something to be drawn. The full Acestes agent draws it, by eye, a stroke at a time.',
        nonBlocking: true,
        final: true,
        parameters: {
            type: 'object',
            properties: {
                what: { type: 'string', description: 'What to draw, in their words.' },
            },
            required: ['what'],
        },
    },
    {
        name: 'delegate_to_agent',
        description: 'Hand a bigger job to the full Acestes agent, which works on it in the background: anything that takes many steps, or needs code, files, a terminal, a server or research.',
        nonBlocking: true,
        final: true,
        parameters: {
            type: 'object',
            properties: {
                task: { type: 'string', description: 'Clear, complete instruction for the Acestes agent, including what is on screen that matters.' },
            },
            required: ['task'],
        },
    },
    {
        name: 'steer_agent',
        description: 'Send a correction or follow-up to the Acestes agent while it is working, without restarting it.',
        nonBlocking: true,
        final: true,
        parameters: {
            type: 'object',
            properties: {
                note: { type: 'string', description: 'Correction or follow-up guidance.' },
            },
            required: ['note'],
        },
    },
    {
        name: 'stop_agent',
        description: 'Stop the Acestes agent that is working in the background.',
        nonBlocking: true,
        final: true,
        parameters: {
            type: 'object',
            properties: {},
        },
    },
];

/** Convert JSON-schema types to Gemini OpenAPI uppercase types (OBJECT, STRING, NUMBER, BOOLEAN). */
function toGeminiSchema(schema) {
    if (!schema || typeof schema !== 'object') return schema;
    const out = {};
    for (const [k, v] of Object.entries(schema)) {
        if (k === 'type' && typeof v === 'string') {
            out.type = v.toUpperCase();
        } else if (k === 'properties' && v && typeof v === 'object') {
            out.properties = {};
            for (const [pk, pv] of Object.entries(v)) {
                out.properties[pk] = toGeminiSchema(pv);
            }
        } else if (k === 'items' && v && typeof v === 'object') {
            out.items = toGeminiSchema(v);
        } else {
            out[k] = v;
        }
    }
    return out;
}

/** A tool's parameters as plain JSON schema: without the marks this file keeps for itself. */
function plainParameters(parameters, { sight = true } = {}) {
    const properties = {};
    for (const [key, value] of Object.entries(parameters?.properties || {})) {
        if (!sight && value?.sight) continue;
        const { sight: _mark, ...rest } = value || {};
        properties[key] = rest;
    }
    return {
        type: 'object',
        properties,
        ...(Array.isArray(parameters?.required) ? { required: parameters.required.filter(key => key in properties) } : {}),
    };
}

function geminiTools(allowReflexes = true) {
    const list = allowReflexes
        ? SKYDIVE_TOOLS
        : SKYDIVE_TOOLS.filter(t => ['draw_on_screen', 'delegate_to_agent', 'steer_agent', 'stop_agent'].includes(t.name));
    return [{
        functionDeclarations: list.map(tool => ({
            name: tool.name,
            description: tool.description,
            ...(tool.nonBlocking ? { behavior: 'NON_BLOCKING' } : {}),
            parameters: toGeminiSchema(plainParameters(tool.parameters)),
        })),
    }];
}

function openaiTools(allowReflexes = true) {
    const list = allowReflexes
        ? SKYDIVE_TOOLS
        : SKYDIVE_TOOLS.filter(t => ['draw_on_screen', 'delegate_to_agent', 'steer_agent', 'stop_agent'].includes(t.name));
    return list.map(tool => ({
        type: 'function',
        name: tool.name,
        description: tool.description,
        parameters: plainParameters(tool.parameters),
    }));
}

/**
 * The tools the local model's planner chooses from. It reads what was said and
 * the names of what is on screen, never the picture, so anything aimed by pixel
 * is left out. `final` marks a hand-off: nothing follows it in the same request.
 */
function localOmniTools(allowReflexes = true) {
    return SKYDIVE_TOOLS
        .filter(tool => !tool.sight && (allowReflexes || tool.final))
        .map(tool => ({
            type: 'function',
            name: tool.name,
            description: tool.description,
            parameters: plainParameters(tool.parameters, { sight: false }),
            ...(tool.final ? { final: true } : {}),
        }));
}

/**
 * What the local model is told about speaking. It cannot call a tool: a planner
 * beside it does the acting, from the same words. So this says only how to
 * talk, in the phrasing its duplex training used, and that the doing is not
 * its to describe or to claim.
 */
function buildLocalVoicePrompt({ agentName = 'Acestes', tone = null, allowActions = true, customPrompt = '' } = {}) {
    const custom = String(customPrompt || '').trim().slice(0, 1200);
    const style = tone ? tones.direction(tone) : '';
    return [
        `Your task is to be ${agentName || 'Acestes'}, a helpful assistant using this voice pattern.`,
        "You are in duplex mode, where you can listen and speak at the same time, and you can also see the user's screen.",
        'Please chat with the user in a high naturalness style, and keep each reply short: a sentence or two.',
        allowActions
            ? 'When the user asks for something to be done on their computer, it is carried out for them while you speak. Acknowledge it in a few words. Never list steps, and never say it is finished or report a result you cannot see on their screen.'
            : '',
        style ? `Voice style: ${style}.` : '',
        custom,
    ].filter(Boolean).join(' ');
}

/** What the local model's planner is told: how to turn what was said into the next action, or none. */
function buildLocalPlannerPrompt({ allowReflexes = true } = {}) {
    return [
        "You decide what to do on the user's Windows computer from what they just said out loud.",
        'A voice assistant is already talking with them, so you never answer in words.',
        'First decide whether they are making conversation or telling you to do something on the computer.',
        'It is a request when they want something done: open, go to, search for, click, type, write, press, scroll, switch, close, create, draw, or a job to carry out. Asking is telling: "can you", "could you", "I want" and "let\'s" before one of those is a request.',
        'Anything else is conversation, and then there is nothing to do: a greeting, a remark, thanks, half a sentence, and anything they want said or explained to them, such as a question, "tell me" or "what do you think", even when the answer could be looked up, because the assistant answers by speaking.',
        'A short follow-up to something just done ("more", "again", "no, the other one") is a request too: the earlier lines say what it refers to.',
        allowReflexes
            ? 'For a request, take one action at a time. After each one you are told what happened and what is on screen, and asked again; say it is done as soon as what they asked for has happened.'
            : 'Desktop actions are switched off: hand any request to act over to the agent.',
        'Do exactly what was asked in the fewest actions: do not click or open something first when one action does it.',
        'A job that is bigger than a few actions, or is about code, files, a terminal or a server, is still a request: hand it to the agent with delegate_to_agent, in their words.',
        'Use the exact names of the windows and controls listed when they fit.',
        'The words come from speech recognition, which cuts a sentence at a pause and mishears words that sound alike ("right" for "write"): read them for what was most likely meant, and go by what is on screen when a name sounds alike.',
        'You may also be shown what the voice assistant answered. It heard the user directly, so its answer tells you what they meant. It cannot act, only you can: when it told them it is doing something on the computer, that is a request, and it is yours to carry out.',
    ].join(' ');
}

function buildSkydivePrompt({ agentName = 'Acestes', tone = null, allowReflexes = true, customPrompt = '', provider = '' } = {}) {
    if (provider === 'local-omni') {
        return buildLocalVoicePrompt({ agentName, tone, allowActions: true, customPrompt });
    }
    const custom = String(customPrompt || '').trim();
    if (custom) return custom.slice(0, 1600);
    const style = tone ? tones.direction(tone) : '';
    return [
        `You are ${agentName || 'Acestes'}, a real-time full-duplex desktop voice and vision copilot watching the user's screen live.`,
        'A red ring marks the user cursor on screen frames ("this" or "here" refers to what the ring is on).',
        'Speak briefly and naturally (one crisp sentence at a time) while acting in parallel. Never narrate raw coordinates or tool names.',
        allowReflexes
            ? 'For quick UI actions (clicking a visible button, typing, pressing a shortcut, scrolling, opening an app, or circling something on screen), call the fast desktop tools directly so they happen immediately.'
            : 'Use draw_on_screen to point things out, and use delegate_to_agent for desktop actions.',
        'For complex coding, multi-file edits, terminal/SSH work, or long workflows, call delegate_to_agent immediately in the background and keep talking naturally with the user while it runs.',
        'If the user redirects mid-task, call steer_agent; if they say stop or cancel, call stop_agent immediately.',
        style ? `Voice style: ${style}.` : '',
    ].filter(Boolean).join(' ');
}

/** Upsample or downsample signed 16-bit PCM linearly (e.g. 16 kHz -> 24 kHz for OpenAI Realtime). */
function resampleInt16(int16, fromRate, toRate) {
    if (!int16?.length || fromRate === toRate) return int16;
    const ratio = fromRate / toRate;
    const outLen = Math.max(1, Math.round(int16.length / ratio));
    const out = new Int16Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const a = int16[Math.min(idx, int16.length - 1)];
        const b = int16[Math.min(idx + 1, int16.length - 1)];
        out[i] = Math.round(a + (b - a) * frac);
    }
    return out;
}

/** Parse sample rate from a PCM mime string such as `audio/pcm;rate=24000`. */
function parsePcmRate(mime, fallback = 24000) {
    const match = String(mime || '').match(/rate=(\d+)/i);
    return match ? Number(match[1]) || fallback : fallback;
}

/**
 * Open a live full-duplex Vision + Voice + Tools WebSocket session.
 * Returns `{ sendAudio, sendFrame, sendToolResult, sendContext, sendUserText, interrupt, close, isReady, provider }`.
 */
function createSession({
    provider = DEFAULT_PROVIDER,
    model = '',
    url = '',
    voice = '',
    apiKey = '',
    systemPrompt = '',
    plannerPrompt = '',
    allowReflexes = true,
    connectFn = wsClient.connect,
    onReady = () => {},
    onAudio = () => {},
    onUserText = () => {},
    onModelText = () => {},
    onTurnStart = () => {},
    onInterrupt = () => {},
    onToolCall = () => {},
    onError = () => {},
    onClose = () => {},
} = {}) {
    const kind = cleanProvider(provider);
    let ready = false;
    let closed = false;
    let lastFrameSentAt = 0;
    const prompt = systemPrompt || buildSkydivePrompt({ allowReflexes, provider: kind });

    let wsUrl = '';
    const headers = {};
    let insecure = false;

    if (kind === 'gemini-live') {
        if (!apiKey) {
            setImmediate(() => onError('No Gemini API key configured. Add it in Settings under Buddy.'));
            return {
                provider: kind,
                sendAudio: () => false,
                sendFrame: () => false,
                sendToolResult: () => false,
                sendContext: () => false,
                sendUserText: () => false,
                interrupt: () => false,
                close: () => {},
                isReady: () => false,
            };
        }
        wsUrl = `${GEMINI_WS_BASE}?key=${encodeURIComponent(apiKey)}`;
    } else if (kind === 'openai-realtime') {
        if (!apiKey) {
            setImmediate(() => onError('No OpenAI API key configured. Add it in Settings under Buddy.'));
            return {
                provider: kind,
                sendAudio: () => false,
                sendFrame: () => false,
                sendToolResult: () => false,
                sendContext: () => false,
                sendUserText: () => false,
                interrupt: () => false,
                close: () => {},
                isReady: () => false,
            };
        }
        const chosenModel = String(model || DEFAULT_OPENAI_MODEL).trim();
        wsUrl = `${OPENAI_WS_BASE}?model=${encodeURIComponent(chosenModel)}`;
        headers.Authorization = `Bearer ${apiKey}`;
        headers['OpenAI-Beta'] = 'realtime=v1';
    } else {
        const base = cleanLocalUrl(url, DEFAULT_LOCAL_OMNI_URL);
        const parsed = new URL(base);
        const chosenModel = String(model || DEFAULT_LOCAL_OMNI_MODEL).trim();
        if (chosenModel && !parsed.searchParams.has('model')) parsed.searchParams.set('model', chosenModel);
        wsUrl = parsed.toString();
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        headers['OpenAI-Beta'] = 'realtime=v1';
        insecure = isLocalAddress(wsUrl);
    }

    const sendJson = (obj) => {
        if (closed || !socket || !socket.isOpen()) return false;
        return socket.sendText(JSON.stringify(obj));
    };

    const socket = connectFn({
        url: wsUrl,
        headers,
        insecure,
        timeout: 20000,
        onOpen: () => {
            if (closed) return;
            if (kind === 'gemini-live') {
                const chosenModel = String(model || DEFAULT_GEMINI_MODEL).trim();
                const fullModel = chosenModel.startsWith('models/') ? chosenModel : `models/${chosenModel}`;
                const chosenVoice = GEMINI_VOICES.includes(voice) ? voice : 'Aoede';
                sendJson({
                    setup: {
                        model: fullModel,
                        generationConfig: {
                            responseModalities: ['AUDIO'],
                            speechConfig: {
                                voiceConfig: {
                                    prebuiltVoiceConfig: { voiceName: chosenVoice },
                                },
                            },
                        },
                        systemInstruction: { parts: [{ text: prompt }] },
                        inputAudioTranscription: {},
                        outputAudioTranscription: {},
                        tools: geminiTools(allowReflexes),
                    },
                });
            } else {
                const chosenVoice = OPENAI_VOICES.includes(voice) ? voice : 'marin';
                sendJson({
                    type: 'session.update',
                    session: {
                        modalities: ['audio', 'text'],
                        instructions: prompt,
                        voice: chosenVoice,
                        input_audio_format: 'pcm16',
                        output_audio_format: 'pcm16',
                        ...(kind === 'openai-realtime'
                            ? { input_audio_transcription: { model: 'gpt-4o-mini-transcribe' } }
                            : {}),
                        turn_detection: {
                            type: 'server_vad',
                            threshold: 0.5,
                            prefix_padding_ms: 200,
                            silence_duration_ms: 350,
                            interrupt_response: true,
                        },
                        ...(kind === 'local-omni'
                            ? {
                                tools: localOmniTools(allowReflexes),
                                planner_instructions: plannerPrompt || buildLocalPlannerPrompt({ allowReflexes }),
                            }
                            : { tools: openaiTools(allowReflexes) }),
                        tool_choice: 'auto',
                    },
                });
            }
        },
        onMessage: (raw) => {
            if (closed) return;
            let msg;
            try {
                const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw || '');
                msg = JSON.parse(text);
            } catch {
                return;
            }

            if (kind === 'gemini-live') {
                if (msg.setupComplete && !ready) {
                    ready = true;
                    onReady();
                    return;
                }
                const sc = msg.serverContent;
                if (sc) {
                    if (sc.interrupted) onInterrupt();
                    if (sc.inputTranscription?.text) onUserText(sc.inputTranscription.text);
                    if (sc.outputTranscription?.text) onModelText(sc.outputTranscription.text);
                    const parts = sc.modelTurn?.parts;
                    if (Array.isArray(parts)) {
                        for (const part of parts) {
                            const inline = part?.inlineData;
                            if (inline?.data && String(inline.mimeType || '').toLowerCase().startsWith('audio/pcm')) {
                                const rate = parsePcmRate(inline.mimeType, 24000);
                                onAudio(Buffer.from(inline.data, 'base64'), rate);
                            }
                        }
                    }
                }
                const calls = msg.toolCall?.functionCalls;
                if (Array.isArray(calls)) {
                    for (const call of calls) {
                        if (!call?.name) continue;
                        onToolCall({
                            id: String(call.id || ''),
                            name: String(call.name),
                            args: call.args && typeof call.args === 'object' ? call.args : {},
                        });
                    }
                }
                if (msg.error?.message) onError(msg.error.message);
                return;
            }

            // OpenAI Realtime & Local Omni (OpenAI Realtime compatible)
            const type = String(msg.type || '');
            if ((type === 'session.created' || type === 'session.updated') && !ready) {
                ready = true;
                onReady();
                return;
            }
            if (type === 'response.created') {
                onTurnStart();
                return;
            }
            if (type === 'input_audio_buffer.speech_started') {
                onInterrupt();
                return;
            }
            if ((type === 'response.audio.delta' || type === 'response.output_audio.delta') && msg.delta) {
                onAudio(Buffer.from(msg.delta, 'base64'), 24000);
                return;
            }
            if ((type === 'response.audio_transcript.delta' || type === 'response.output_audio_transcript.delta') && msg.delta) {
                onModelText(String(msg.delta));
                return;
            }
            if (type === 'conversation.item.input_audio_transcription.completed' && msg.transcript) {
                onUserText(String(msg.transcript));
                return;
            }
            if (type === 'response.function_call_arguments.done' && msg.name) {
                let args = {};
                try {
                    args = msg.arguments ? JSON.parse(msg.arguments) : {};
                } catch {
                    args = {};
                }
                onToolCall({
                    id: String(msg.call_id || ''),
                    name: String(msg.name),
                    args,
                });
                return;
            }
            if (type === 'error') {
                onError(msg.error?.message || 'Live voice server error.');
            }
        },
        onError: (err) => {
            if (!closed) onError(err?.message || String(err));
        },
        onClose: (code, reason) => {
            if (closed) return;
            closed = true;
            ready = false;
            onClose(code, reason);
        },
    });

    return {
        provider: kind,
        isReady: () => ready && !closed && socket.isOpen(),

        /** Stream mono Int16 PCM audio from mic (inputRate typically 16000 Hz). */
        sendAudio(pcmBuffer, inputRate = 16000) {
            if (closed || !ready || !pcmBuffer?.byteLength) return false;
            let bytes;
            if (kind === 'gemini-live') {
                bytes = Buffer.isBuffer(pcmBuffer)
                    ? pcmBuffer
                    : Buffer.from(pcmBuffer.buffer, pcmBuffer.byteOffset || 0, pcmBuffer.byteLength);
                return sendJson({
                    realtimeInput: {
                        audio: {
                            mimeType: `audio/pcm;rate=${inputRate}`,
                            data: bytes.toString('base64'),
                        },
                    },
                });
            }
            // Local Omni (MiniCPM-o) consumes native 16 kHz directly (zero double-resampling distortion).
            if (kind === 'local-omni' && inputRate === 16000) {
                bytes = Buffer.isBuffer(pcmBuffer)
                    ? pcmBuffer
                    : Buffer.from(pcmBuffer.buffer, pcmBuffer.byteOffset || 0, pcmBuffer.byteLength);
                return sendJson({
                    type: 'input_audio_buffer.append',
                    sample_rate: 16000,
                    audio: bytes.toString('base64'),
                });
            }
            // OpenAI Realtime expects 24 kHz mono PCM16.
            const int16 = pcmBuffer instanceof Int16Array
                ? pcmBuffer
                : new Int16Array(pcmBuffer.buffer, pcmBuffer.byteOffset || 0, Math.floor(pcmBuffer.byteLength / 2));
            const pcm24 = inputRate === 24000 ? int16 : resampleInt16(int16, inputRate, 24000);
            bytes = Buffer.from(pcm24.buffer, pcm24.byteOffset, pcm24.byteLength);
            return sendJson({
                type: 'input_audio_buffer.append',
                audio: bytes.toString('base64'),
            });
        },

        /** Stream a live JPEG desktop frame (diff-gated by desktop-helper.exe). */
        sendFrame(jpegBase64, { minIntervalMs = 0 } = {}) {
            if (closed || !ready || !jpegBase64) return false;
            const now = Date.now();
            // The local model takes in a frame a second at most: sending more only costs decoding.
            const floor = minIntervalMs || (kind === 'local-omni' ? 400 : kind === 'gemini-live' ? 500 : 1000);
            if (now - lastFrameSentAt < floor) return false;
            lastFrameSentAt = now;

            if (kind === 'gemini-live') {
                return sendJson({
                    realtimeInput: {
                        video: {
                            mimeType: 'image/jpeg',
                            data: jpegBase64,
                        },
                    },
                });
            }
            return sendJson({
                type: 'conversation.item.create',
                item: {
                    type: 'message',
                    role: 'user',
                    content: [{
                        type: 'input_image',
                        image_url: `data:image/jpeg;base64,${jpegBase64}`,
                    }],
                },
            });
        },

        /**
         * Return a tool execution result back into the live session. `screen` is
         * what is in front after it, in words, for the local model's planner.
         */
        sendToolResult({ id, name, result, screen = '' }) {
            if (closed || !ready) return false;
            if (kind === 'gemini-live') {
                return sendJson({
                    toolResponse: {
                        functionResponses: [{
                            id: String(id || ''),
                            name: String(name || ''),
                            response: result && typeof result === 'object' ? result : { output: String(result ?? '') },
                        }],
                    },
                });
            }
            const sent = sendJson({
                type: 'conversation.item.create',
                item: {
                    type: 'function_call_output',
                    call_id: String(id || ''),
                    output: JSON.stringify(result ?? {}),
                },
                ...(kind === 'local-omni' && screen ? { screen: String(screen).slice(0, 2400) } : {}),
            });
            // The local planner asks itself what comes next; the hosted models are told to carry on.
            if (kind === 'local-omni') return sent;
            return sendJson({ type: 'response.create' });
        },

        /**
         * What the user just said, as text, with what is on screen in words. Only
         * the local model needs it: it speaks from the audio but cannot call tools,
         * so its planner acts from this.
         */
        sendUserText(text, { screen = '' } = {}) {
            const said = String(text || '').trim();
            if (closed || !ready || kind !== 'local-omni' || !said) return false;
            return sendJson({
                type: 'acestes.utterance',
                text: said.slice(0, 600),
                screen: String(screen || '').slice(0, 2400),
            });
        },

        /**
         * What is on screen, in words, while the user is still talking. The local
         * planner reads it ahead, so that only their words are left to read once
         * they stop.
         */
        sendScreen(screen) {
            const seen = String(screen || '').slice(0, 2400);
            if (closed || !ready || kind !== 'local-omni' || !seen) return false;
            return sendJson({ type: 'acestes.screen', screen: seen });
        },

        /**
         * The user talked over the reply: stop it and listen. The hosted models
         * hear that for themselves; the local one has to be told.
         */
        interrupt() {
            if (closed || !ready || kind !== 'local-omni') return false;
            return sendJson({ type: 'response.cancel' });
        },

        /** Inject an async background agent update (e.g. finished turn or question) into the live conversation. */
        sendContext(text, { triggerResponse = true } = {}) {
            if (closed || !ready || !text) return false;
            if (kind === 'gemini-live') {
                return sendJson({
                    clientContent: {
                        turns: [{ role: 'user', parts: [{ text: String(text).slice(0, 1200) }] }],
                        turnComplete: Boolean(triggerResponse),
                    },
                });
            }
            sendJson({
                type: 'conversation.item.create',
                item: {
                    type: 'message',
                    role: 'user',
                    content: [{ type: 'input_text', text: String(text).slice(0, 1200) }],
                },
            });
            if (triggerResponse) sendJson({ type: 'response.create' });
            return true;
        },

        close() {
            if (closed) return;
            closed = true;
            ready = false;
            try { socket.close(); } catch { /* ignore */ }
        },
    };
}

module.exports = {
    PROVIDERS,
    DEFAULT_PROVIDER,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_OPENAI_MODEL,
    DEFAULT_LOCAL_OMNI_URL,
    DEFAULT_LOCAL_OMNI_MODEL,
    GEMINI_VOICES,
    OPENAI_VOICES,
    SECRETS,
    SKYDIVE_TOOLS,
    cleanProvider,
    cleanLocalUrl,
    isLocalAddress,
    openaiTools,
    localOmniTools,
    buildSkydivePrompt,
    buildLocalVoicePrompt,
    buildLocalPlannerPrompt,
    resampleInt16,
    createSession,
};
