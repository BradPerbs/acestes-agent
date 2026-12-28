const http = require('http');
const path = require('path');
const assert = require('assert');
const { pathToFileURL } = require('url');
const appPreview = require('../src/main/ai/app-preview');
const previewTools = require('../src/main/ai/preview-tools');
const zodModule = require('zod');

const z = zodModule.z || zodModule;

let passed = 0;
let failed = 0;

async function check(name, fn) {
    try {
        await fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.message}`);
    }
}

async function main() {
    console.log('app preview');

    await check('normalises local URLs, bare ports, 0.0.0.0, .local and Spaceyard URLs', () => {
        const vite = appPreview.normalizePreviewUrl('http://localhost:5173');
        assert.strictEqual(vite.url, 'http://localhost:5173/');
        assert.strictEqual(vite.label, 'localhost:5173');
        assert.strictEqual(vite.local, true);

        const byPort = appPreview.normalizePreviewUrl('', { port: 3000, label: 'summit.local' });
        assert.strictEqual(byPort.url, 'http://localhost:3000/');
        assert.strictEqual(byPort.label, 'summit.local');

        const allIfaces = appPreview.normalizePreviewUrl('http://0.0.0.0:8000/app');
        assert.strictEqual(allIfaces.url, 'http://localhost:8000/app');
        assert.strictEqual(allIfaces.host, 'localhost:8000');

        const localDomain = appPreview.normalizePreviewUrl('summit.local');
        assert.strictEqual(localDomain.url, 'http://summit.local/');
        assert.strictEqual(localDomain.local, true);

        const sy = appPreview.normalizePreviewUrl('https://5173-tok123.spaceyard.dev');
        assert.strictEqual(sy.url, 'https://5173-tok123.spaceyard.dev/');
        assert.strictEqual(sy.local, false);
    });

    await check('rejects non-local external domains and dangerous schemes', () => {
        assert.ok(appPreview.normalizePreviewUrl('https://example.com').error);
        assert.ok(appPreview.normalizePreviewUrl('file:///etc/passwd').error);
        assert.ok(appPreview.normalizePreviewUrl('javascript:alert(1)').error);
        assert.ok(appPreview.normalizePreviewUrl('https://evil-spaceyard.dev.attacker.com').error);
        assert.strictEqual(appPreview.isAllowedPreviewUrl('https://evil.com'), false);
    });

    await check('extracts deduplicated local and Spaceyard URLs from command output', () => {
        const log = [
            '  VITE v5.4.0  ready in 312 ms',
            '  ➜  Local:   http://localhost:5173/',
            '  ➜  Network: http://0.0.0.0:5173/',
            '  Docs: https://vitejs.dev/config/',
            '  Preview: https://5173-abc123.spaceyard.dev/home.',
        ].join('\n');
        const found = appPreview.extractPreviewUrls(log);
        assert.deepStrictEqual(
            found.map(entry => entry.url),
            ['http://localhost:5173/', 'https://5173-abc123.spaceyard.dev/home'],
        );
    });

    await check('strips X-Frame-Options and CSP frame-ancestors without dropping other directives', () => {
        const cleaned = appPreview.stripLocalFrameHeaders({
            'X-Frame-Options': ['DENY'],
            'Content-Security-Policy': ["default-src 'self'; frame-ancestors 'none'; script-src 'self'"],
            'Content-Type': ['text/html'],
        });
        assert.strictEqual('X-Frame-Options' in cleaned, false);
        assert.deepStrictEqual(cleaned['Content-Security-Policy'], ["default-src 'self'; script-src 'self'"]);
        assert.deepStrictEqual(cleaned['Content-Type'], ['text/html']);
    });

    await check('probes live local HTML and JSON servers accurately', async () => {
        const server = http.createServer((req, res) => {
            if (req.url === '/api') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end('{"ok":true}');
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<!doctype html><html><head><title>Summit</title></head><body>Hi</body></html>');
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        try {
            const htmlProbe = await appPreview.probePreviewUrl(`http://127.0.0.1:${port}/`);
            assert.strictEqual(htmlProbe.ok, true);
            assert.strictEqual(htmlProbe.isHtml, true);
            assert.strictEqual(htmlProbe.pageTitle, 'Summit');

            const apiProbe = await appPreview.probePreviewUrl(`http://127.0.0.1:${port}/api`);
            assert.strictEqual(apiProbe.ok, true);
            assert.strictEqual(apiProbe.isHtml, false);
        } finally {
            await new Promise(resolve => server.close(resolve));
        }

        const deadProbe = await appPreview.probePreviewUrl(`http://127.0.0.1:${port}/`, { timeoutMs: 500 });
        assert.strictEqual(deadProbe.ok, false);
    });

    await check('preview_app tool delegates to ctx.preview.show cleanly', async () => {
        const tools = previewTools.build({
            z,
            ok: payload => ({ text: JSON.stringify(payload) }),
            fail: message => ({ text: message, isError: true }),
        });
        assert.strictEqual(tools.length, 1);
        assert.strictEqual(tools[0].name, 'preview_app');
        assert.strictEqual(tools[0].readOnly, true);

        const calls = [];
        const res = await tools[0].handler(
            { url: 'http://localhost:5173', label: 'summit.local' },
            { preview: { show: async (args) => { calls.push(args); return { shown: true, ...args }; } } },
        );
        assert.strictEqual(res.isError, undefined);
        assert.strictEqual(calls.length, 1);
        assert.strictEqual(calls[0].url, 'http://localhost:5173');
        assert.strictEqual(calls[0].label, 'summit.local');
    });

    await check('transcript reducer folds app-preview events and suppresses redundant preview_app tool rows', async () => {
        const reducer = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'transcript-reducer.js')).href);
        const state = reducer.replay([
            { type: 'user-message', text: 'Build a site for Summit', at: 1 },
            { type: 'tool-call', id: 'c1', name: 'mcp__remote__preview_app', input: { url: 'http://localhost:5173' }, at: 2 },
            { type: 'app-preview', previewId: 'pv-1', url: 'http://localhost:5173/', label: 'summit.local', host: 'localhost:5173', port: 5173, local: true, source: 'tool', at: 3 },
            { type: 'tool-result', id: 'c1', text: '{"shown":true}', at: 4 },
            { type: 'assistant-text', text: 'The first draft is ready.', at: 5 },
            { type: 'result', costUsd: 0, at: 6 },
        ]);
        assert.strictEqual(state.items.some(item => item.kind === 'tool'), false);
        const preview = state.items.find(item => item.kind === 'preview');
        assert.ok(preview);
        assert.strictEqual(preview.url, 'http://localhost:5173/');
        assert.strictEqual(preview.label, 'summit.local');
    });

    await check('renderer parsePreviewFence validates JSON and plain URL blocks', async () => {
        const mod = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'app-preview.js')).href);
        const jsonRes = mod.parsePreviewFence('{"url":"http://localhost:5173","label":"summit.local"}');
        assert.strictEqual(jsonRes.preview.url, 'http://localhost:5173/');
        assert.strictEqual(jsonRes.preview.label, 'summit.local');

        const plainRes = mod.parsePreviewFence('http://127.0.0.1:4321');
        assert.strictEqual(plainRes.preview.url, 'http://127.0.0.1:4321/');

        const badRes = mod.parsePreviewFence('https://example.com');
        assert.ok(badRes.error);
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed > 0) process.exit(1);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
