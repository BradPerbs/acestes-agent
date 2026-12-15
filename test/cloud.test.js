/**
 * End-to-end tests for Acestes Cloud OAuth 2.0 + PKCE login, encrypted token
 * persistence, bootstrap sync (models, custom APIs, cloud agents, plan usage),
 * the `acestes-cloud` AI provider, and logout/revocation.
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'acestes-test-cloud-'));
const openedUrls = [];

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '3.4.7', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (text) => Buffer.from(`enc:${text}`, 'utf8'),
        decryptString: (buffer) => buffer.toString('utf8').slice(4),
    },
    shell: {
        openExternal: async (url) => { openedUrls.push(url); },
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

const cloud = require(path.join(ROOT, 'cloud'));
const cloudProvider = require(path.join(ROOT, 'ai', 'providers', 'acestes-cloud'));
const agents = require(path.join(ROOT, 'agents'));
const aiSettings = require(path.join(ROOT, 'ai', 'settings'));
const limits = require(path.join(ROOT, 'ai', 'limits'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
    try {
        await fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.stack || error.message}`);
    }
}

function base64Url(buf) {
    return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function main() {
    console.log('acestes cloud oauth & sync');

    let expectedCodeChallenge = '';
    let issuedCode = 'test-auth-code-123456';
    let revokedTokens = [];

    const mockServer = http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        let rawBody = '';
        for await (const chunk of req) rawBody += chunk;

        if (req.method === 'POST' && url.pathname === '/api/desktop/oauth/token') {
            const body = JSON.parse(rawBody || '{}');
            const computed = base64Url(crypto.createHash('sha256').update(String(body.code_verifier || '')).digest());
            if (body.code !== issuedCode || computed !== expectedCodeChallenge) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'PKCE verification failed.' }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                token_type: 'Bearer',
                access_token: 'ac_live_testtoken000111222333',
                token_prefix: 'ac_live_testto',
                user: {
                    id: 'u1',
                    username: 'brad',
                    email: 'brad@tryacestes.com',
                    displayName: 'Brad',
                    plan: 'pro',
                    planName: 'Pro',
                    isFreePlan: false,
                    billingStatus: 'active',
                    usageRemainingPct: 72,
                    usageUsedPct: 28,
                    extraUsagePct: 0,
                    isLowUsage: false,
                    isExhausted: false,
                    currentPeriodEnd: Date.now() + 14 * 86400 * 1000,
                },
                plan: { id: 'pro', name: 'Pro', usageSummary: '3x monthly usage', maxConcurrentSandboxes: 5 },
            }));
            return;
        }

        if (req.method === 'GET' && url.pathname === '/api/desktop/bootstrap') {
            if (req.headers.authorization !== 'Bearer ac_live_testtoken000111222333') {
                res.writeHead(401, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Unauthorized' }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                user: {
                    id: 'u1',
                    username: 'brad',
                    email: 'brad@tryacestes.com',
                    displayName: 'Brad',
                    plan: 'pro',
                    planName: 'Pro',
                    isFreePlan: false,
                    billingStatus: 'active',
                    usageRemainingPct: 68,
                    usageUsedPct: 32,
                    extraUsagePct: 10,
                    isLowUsage: false,
                    isExhausted: false,
                    currentPeriodEnd: Date.now() + 14 * 86400 * 1000,
                },
                plan: { id: 'pro', name: 'Pro', usageSummary: '3x monthly usage', maxConcurrentSandboxes: 5 },
                models: [
                    {
                        value: 'anthropic/claude-sonnet-4.5',
                        resolved: 'anthropic/claude-sonnet-4.5',
                        short: 'Claude Sonnet 4.5',
                        label: 'Claude Sonnet 4.5',
                        hint: 'Best balance',
                        icon: 'claude',
                        effort: ['low', 'medium', 'high'],
                        preferred: true,
                    },
                    {
                        value: 'byok:conn1:gpt-5',
                        resolved: 'byok:conn1:gpt-5',
                        short: 'GPT-5',
                        label: 'GPT-5',
                        hint: '',
                        icon: 'openai',
                        effort: ['medium', 'high'],
                        preferred: false,
                        isCustomApi: true,
                        connectionName: 'My Gateway',
                    },
                ],
                customApis: [
                    {
                        id: 'conn1',
                        name: 'My Gateway',
                        baseUrl: 'https://gateway.example.com/v1',
                        keyHint: 'sk-12...abcd',
                        enabled: true,
                        models: [{ modelId: 'gpt-5', label: 'GPT-5', value: 'byok:conn1:gpt-5' }],
                    },
                ],
                agents: [
                    {
                        id: 'cloud-agent-1',
                        name: 'Acestes',
                        description: 'Primary cloud agent',
                        color: 'violet',
                        shape: 'spark',
                        finish: 'satin',
                        systemPrompt: 'Always be concise.',
                        instructions: 'Always be concise.',
                        approvalMode: 'never',
                        defaultModel: 'anthropic/claude-sonnet-4.5',
                        effort: 'high',
                        mcpServers: [],
                    },
                    {
                        id: 'cloud-agent-2',
                        name: 'Ops Bot',
                        description: 'Server operations',
                        color: 'emerald',
                        shape: 'hex',
                        finish: 'gloss',
                        instructions: 'Check logs before restarting.',
                        approvalMode: 'writes',
                        defaultModel: 'byok:conn1:gpt-5',
                        effort: 'medium',
                        mcpServers: [{ name: 'Linear', transport: 'http', url: 'https://mcp.linear.app/mcp' }],
                    },
                ],
                usage: { totalRuns: 18, runsLast14d: 12, activeSandboxes: 1, maxConcurrentSandboxes: 5 },
                syncedAt: Date.now(),
            }));
            return;
        }

        if (req.method === 'GET' && url.pathname === '/api/desktop/v1/models') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                object: 'list',
                data: [
                    {
                        id: 'anthropic/claude-sonnet-4.5',
                        label: 'Claude Sonnet 4.5',
                        short: 'Claude Sonnet 4.5',
                        hint: 'Best balance',
                        effort: ['low', 'medium', 'high'],
                        preferred: true,
                    },
                    {
                        id: 'byok:conn1:gpt-5',
                        label: 'GPT-5',
                        short: 'GPT-5',
                        hint: '',
                        effort: ['medium', 'high'],
                        preferred: false,
                        isCustomApi: true,
                        connectionName: 'My Gateway',
                    },
                ],
            }));
            return;
        }

        if (req.method === 'POST' && url.pathname === '/api/desktop/oauth/revoke') {
            revokedTokens.push(req.headers.authorization);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
        }

        res.writeHead(404);
        res.end('Not found');
    });

    await new Promise(resolve => mockServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockServer.address().port;
    const mockBase = `http://127.0.0.1:${mockPort}`;

    await check('rejects untrusted api_base URLs while allowing convex.site and localhost dev', async () => {
        assert.strictEqual(cloud._test.isAllowedApiBase('https://evil.example.com', 'https://cloud.tryacestes.com'), false);
        assert.strictEqual(cloud._test.isAllowedApiBase('https://descriptive-elk-169.convex.site', 'https://cloud.tryacestes.com'), true);
        assert.strictEqual(cloud._test.isAllowedApiBase('http://127.0.0.1:4000', 'https://cloud.tryacestes.com'), false);
        assert.strictEqual(cloud._test.isAllowedApiBase(mockBase, 'http://localhost:5180'), true);
    });

    await check('completes full PKCE OAuth flow, syncs models/agents/plan usage, and encrypts token', async () => {
        let focused = false;
        cloud.setHooks({ focusWindow: () => { focused = true; } });

        const handle = await cloud.startLogin({ cloudUrl: 'http://localhost:5180', openBrowser: true });
        assert.strictEqual(handle.started, true);
        assert.ok(openedUrls.length > 0);

        const authUrl = new URL(handle.authUrl);
        assert.strictEqual(authUrl.pathname, '/oauth/desktop');
        assert.strictEqual(authUrl.searchParams.get('code_challenge_method'), 'S256');
        expectedCodeChallenge = authUrl.searchParams.get('code_challenge');
        const state = authUrl.searchParams.get('state');
        const redirectUri = authUrl.searchParams.get('redirect_uri');

        // Simulate the browser redirect from Acestes Cloud back to desktop loopback callback.
        const cb = new URL(redirectUri);
        cb.searchParams.set('code', issuedCode);
        cb.searchParams.set('state', state);
        cb.searchParams.set('api_base', mockBase);
        cb.searchParams.set('cloud_url', 'http://localhost:5180');

        const cbRes = await fetch(cb.toString());
        assert.strictEqual(cbRes.status, 200);
        const cbHtml = await cbRes.text();
        assert.ok(cbHtml.includes('Connected to Acestes Desktop'));

        const verdict = await handle.done;
        assert.strictEqual(verdict.ok, true);
        assert.strictEqual(focused, true);

        const st = cloud.status();
        assert.strictEqual(st.signedIn, true);
        assert.strictEqual(st.user.email, 'brad@tryacestes.com');
        assert.strictEqual(st.user.usageRemainingPct, 68);
        assert.strictEqual(st.models.length, 2);
        assert.strictEqual(st.customApis.length, 1);

        // Verify token is stored encrypted, never plaintext on disk.
        const rawDisk = JSON.parse(fs.readFileSync(path.join(userData, 'acestes-cloud.json'), 'utf8'));
        assert.ok(rawDisk.encryptedToken.length > 0);
        assert.strictEqual(rawDisk.plainToken, '');

        // Verify provider auto-enabled & cloud agents synced cleanly without duplicating "Acestes".
        const currentSettings = aiSettings.get();
        assert.ok(currentSettings.providers.includes('acestes-cloud'));

        const snap = agents.snapshot();
        assert.strictEqual(snap.agents.length, 2);
        const ops = snap.agents.find(a => a.name === 'Ops Bot');
        assert.ok(ops);
        assert.strictEqual(ops.cloudId, 'cloud-agent-2');
        assert.strictEqual(ops.mcpServers.length, 1);
        const opsSettings = aiSettings.get(ops.id);
        assert.strictEqual(opsSettings.provider, 'acestes-cloud');
        assert.strictEqual(opsSettings.model, 'byok:conn1:gpt-5');
        assert.strictEqual(opsSettings.instructions, 'Check logs before restarting.');
    });

    await check('acestes-cloud provider lists models, detects session, and reads plan limits', async () => {
        const det = await cloudProvider.detect();
        assert.strictEqual(det.ok, true);

        const models = await cloudProvider.listModels();
        assert.strictEqual(models.length, 2);
        assert.strictEqual(models[0].value, 'anthropic/claude-sonnet-4.5');
        assert.strictEqual(models[0].preferred, true);
        assert.deepStrictEqual(models[0].effort, ['low', 'medium', 'high']);
        assert.strictEqual(models[1].hint, 'My Gateway (Custom API)');

        const lim = await cloudProvider.readLimits();
        assert.strictEqual(lim.identity.signedIn, true);
        assert.strictEqual(lim.identity.email, 'brad@tryacestes.com');
        assert.strictEqual(lim.identity.plan, 'Pro');
        assert.strictEqual(lim.windows.length, 1);
        assert.strictEqual(lim.windows[0].id, 'plan_usage');
        assert.strictEqual(lim.windows[0].used, 32);

        const storedLimits = limits.snapshot()['acestes-cloud:default'];
        assert.ok(storedLimits);
        assert.strictEqual(storedLimits.identity.signedIn, true);
    });

    await check('logout revokes token, clears credentials, and disables acestes-cloud provider', async () => {
        await cloud.logout();
        // Give best-effort revoke request a brief tick.
        await new Promise(r => setTimeout(r, 80));
        assert.strictEqual(cloud.status().signedIn, false);
        assert.strictEqual(cloud.getCredentials(), null);
        assert.ok(revokedTokens.includes('Bearer ac_live_testtoken000111222333'));
        assert.strictEqual(aiSettings.get().providers.includes('acestes-cloud'), false);
    });

    mockServer.close();
    fs.rmSync(userData, { recursive: true, force: true });

    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
