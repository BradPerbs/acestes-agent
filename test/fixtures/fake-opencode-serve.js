/**
 * A scripted `opencode serve`, for the OpenCode provider's naming tests.
 *
 * Speaks the subset of OpenCode's HTTP API that `title()` uses: provider
 * discovery, session creation, optional model-variant pin, prompt, message
 * readback and session deletion. Writes a JSON log of what it saw to
 * FAKE_OPENCODE_LOG when that variable is set.
 */

const fs = require('fs');
const http = require('http');

const argValue = (prefix, fallback) => {
    const found = process.argv.find(arg => arg.startsWith(prefix));
    return found ? found.slice(prefix.length) : fallback;
};

const hostname = argValue('--hostname=', '127.0.0.1');
const port = Number(argValue('--port=', '0')) || 0;
const logPath = process.env.FAKE_OPENCODE_LOG || '';

const state = {
    cwd: process.cwd(),
    config: (() => {
        try { return JSON.parse(process.env.OPENCODE_CONFIG_CONTENT || '{}'); } catch { return null; }
    })(),
    accountMarker: process.env.FAKE_ACCOUNT_MARKER || '',
    created: [],
    modelCalls: [],
    prompts: [],
    readbacks: 0,
    deleted: [],
    lastReply: '',
};

const flushLog = () => {
    if (!logPath) return;
    try { fs.writeFileSync(logPath, JSON.stringify(state), 'utf8'); } catch { /* ignore */ }
};

function readBody(req) {
    return new Promise((resolve) => {
        const chunks = [];
        req.on('data', chunk => chunks.push(chunk));
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
        });
    });
}

function sendJson(res, status, body) {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
    res.end(text);
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${hostname}:${port}`);
    const pathname = url.pathname;
    const method = req.method;

    if (method === 'GET' && pathname === '/config/providers') {
        sendJson(res, 200, {
            providers: [
                {
                    id: 'anthropic',
                    name: 'Anthropic',
                    models: {
                        'claude-sonnet-4': {
                            id: 'claude-sonnet-4',
                            name: 'Claude Sonnet 4',
                            variants: { low: {}, medium: {}, high: {} },
                        },
                        'claude-plain': {
                            id: 'claude-plain',
                            name: 'Claude Plain',
                        },
                    },
                },
                {
                    id: 'openai',
                    name: 'OpenAI',
                    models: {
                        'gpt-retry': {
                            id: 'gpt-retry',
                            name: 'GPT Retry',
                            variants: { low: {}, high: {} },
                        },
                    },
                },
            ],
        });
        return;
    }

    if (method === 'POST' && pathname === '/session') {
        const body = await readBody(req);
        const id = `ses-${state.created.length + 1}`;
        state.created.push({ id, title: body?.title || '', directory: url.searchParams.get('directory') || '' });
        flushLog();
        sendJson(res, 200, { id, title: body?.title || '' });
        return;
    }

    const modelMatch = method === 'POST' && /^\/api\/session\/([^/]+)\/model$/.exec(pathname);
    if (modelMatch) {
        const body = await readBody(req);
        state.modelCalls.push({ sessionId: decodeURIComponent(modelMatch[1]), model: body?.model || null });
        flushLog();
        sendJson(res, 200, { ok: true });
        return;
    }

    const promptMatch = method === 'POST' && /^\/session\/([^/]+)\/message$/.exec(pathname);
    if (promptMatch) {
        const body = await readBody(req);
        state.prompts.push({
            sessionId: decodeURIComponent(promptMatch[1]),
            agent: body?.agent || '',
            model: body?.model || null,
            parts: body?.parts || [],
        });
        flushLog();

        const modelID = body?.model?.modelID || '';
        if (modelID === 'gpt-retry' && body?.model?.variant) {
            sendJson(res, 400, { message: 'variant not accepted' });
            return;
        }
        if (modelID === 'gpt-retry') {
            state.lastReply = 'Fallback readback title';
            // Simulate an OpenCode build that returns no parts inline, forcing a readback.
            sendJson(res, 200, { info: { id: 'msg-1', role: 'assistant' }, parts: [] });
            return;
        }
        if (body?.parts?.[0]?.text?.includes('HANG_FOREVER')) {
            // Stay open until the client aborts.
            return;
        }
        sendJson(res, 200, {
            info: { id: 'msg-1', role: 'assistant' },
            parts: [
                { type: 'reasoning', text: 'thinking about a title' },
                { type: 'text', text: 'synthetic note', synthetic: true },
                { type: 'text', text: 'Title: "Fix 502 errors on web-01."' },
            ],
        });
        return;
    }

    const readMatch = method === 'GET' && /^\/session\/([^/]+)\/message$/.exec(pathname);
    if (readMatch) {
        state.readbacks += 1;
        flushLog();
        sendJson(res, 200, [
            { info: { id: 'msg-0', role: 'user' }, parts: [{ type: 'text', text: 'prompt' }] },
            { info: { id: 'msg-1', role: 'assistant' }, parts: [{ type: 'text', text: state.lastReply }] },
        ]);
        return;
    }

    const deleteMatch = method === 'DELETE' && /^\/session\/([^/]+)$/.exec(pathname);
    if (deleteMatch) {
        state.deleted.push(decodeURIComponent(deleteMatch[1]));
        flushLog();
        sendJson(res, 200, { deleted: true });
        return;
    }

    sendJson(res, 404, { message: `unexpected ${method} ${pathname}` });
});

server.listen(port, hostname, () => {
    const address = server.address();
    process.stdout.write(`opencode server listening on http://${hostname}:${address.port}\n`);
});
