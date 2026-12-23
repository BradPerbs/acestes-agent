const { app, safeStorage, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const cloudBridge = require('./cloud-bridge');

/**
 * Acestes Cloud OAuth 2.0 + PKCE client, encrypted session store, and cloud
 * settings sync (models, custom API connections, cloud agents, and plan usage).
 */

const DEFAULT_CLOUD_URL = String(process.env.ACESTES_CLOUD_URL || 'https://cloud.tryacestes.com').trim().replace(/\/+$/, '');
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const REFRESH_DEBOUNCE_MS = 1200;
const PROFILE_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

const stateFile = () => path.join(app.getPath('userData'), 'acestes-cloud.json');

let state = null;
let cachedToken = '';
let notify = () => {};
let focusWindow = () => {};
let onModelsChanged = () => {};
let pendingLogin = null;
let syncInFlight = null;
let refreshTimer = null;
let profileSyncTimer = null;

function setHooks({ notify: notifyFn, focusWindow: focusFn, onModelsChanged: modelsFn } = {}) {
    if (typeof notifyFn === 'function') notify = notifyFn;
    if (typeof focusFn === 'function') focusWindow = focusFn;
    if (typeof modelsFn === 'function') onModelsChanged = modelsFn;
}

function base64Url(buffer) {
    return Buffer.from(buffer)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function safeEqual(a, b) {
    const left = Buffer.from(String(a || ''), 'utf8');
    const right = Buffer.from(String(b || ''), 'utf8');
    if (left.length !== right.length || left.length === 0) return false;
    return crypto.timingSafeEqual(left, right);
}

function normalizeCloudUrl(raw) {
    const fallback = DEFAULT_CLOUD_URL;
    const text = String(raw || '').trim().replace(/\/+$/, '');
    if (!text) return fallback;
    try {
        const parsed = new URL(text);
        const host = parsed.hostname.toLowerCase();
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
        if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
            return fallback;
        }
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    } catch {
        return fallback;
    }
}

function isAllowedApiBase(rawApiBase, cloudUrl) {
    try {
        const api = new URL(rawApiBase);
        const cloud = new URL(cloudUrl);
        const apiHost = api.hostname.toLowerCase();
        const cloudHost = cloud.hostname.toLowerCase();
        const cloudIsLocal = cloudHost === 'localhost' || cloudHost === '127.0.0.1';
        const apiIsLocal = apiHost === 'localhost' || apiHost === '127.0.0.1';

        if (api.protocol === 'https:') {
            if (apiHost.endsWith('.convex.site')) return true;
            if (apiHost === 'tryacestes.com' || apiHost.endsWith('.tryacestes.com')) return true;
            if (apiHost === cloudHost) return true;
            return false;
        }
        if (api.protocol === 'http:' && cloudIsLocal && apiIsLocal) {
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

function encryptToken(token) {
    if (!token) return { encryptedToken: '', plainToken: '' };
    try {
        if (safeStorage?.isEncryptionAvailable?.()) {
            return { encryptedToken: safeStorage.encryptString(token).toString('base64'), plainToken: '' };
        }
    } catch {
        // Fall through on headless test environments where safeStorage is unavailable.
    }
    return { encryptedToken: '', plainToken: token };
}

function decryptToken(record) {
    if (!record) return '';
    if (record.encryptedToken) {
        try {
            if (safeStorage?.isEncryptionAvailable?.()) {
                return safeStorage.decryptString(Buffer.from(record.encryptedToken, 'base64'));
            }
        } catch {
            return '';
        }
    }
    return typeof record.plainToken === 'string' ? record.plainToken : '';
}

function emptyState() {
    return {
        version: 1,
        cloudUrl: DEFAULT_CLOUD_URL,
        apiBaseUrl: '',
        encryptedToken: '',
        plainToken: '',
        tokenPrefix: '',
        autoSyncAgents: true,
        bridgeDeviceKey: '',
        bridgeEnabled: false,
        bridgeRuntimes: null,
        user: null,
        plan: null,
        models: [],
        customApis: [],
        agents: [],
        usage: null,
        syncedAt: 0,
        lastError: '',
        sessionExpired: false,
    };
}

function load() {
    if (state) return state;
    const base = emptyState();
    try {
        const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
        if (parsed && typeof parsed === 'object') {
            base.cloudUrl = normalizeCloudUrl(parsed.cloudUrl || DEFAULT_CLOUD_URL);
            base.apiBaseUrl = typeof parsed.apiBaseUrl === 'string' ? parsed.apiBaseUrl.trim().replace(/\/+$/, '') : '';
            base.encryptedToken = typeof parsed.encryptedToken === 'string' ? parsed.encryptedToken : '';
            base.plainToken = typeof parsed.plainToken === 'string' ? parsed.plainToken : '';
            base.tokenPrefix = typeof parsed.tokenPrefix === 'string' ? parsed.tokenPrefix : '';
            base.autoSyncAgents = parsed.autoSyncAgents !== false;
            base.bridgeDeviceKey = typeof parsed.bridgeDeviceKey === 'string' ? parsed.bridgeDeviceKey.trim() : '';
            base.bridgeEnabled = Boolean(parsed.bridgeEnabled);
            base.bridgeRuntimes = Array.isArray(parsed.bridgeRuntimes)
                ? parsed.bridgeRuntimes.map(r => String(r || '').trim()).filter(Boolean)
                : null;
            base.user = parsed.user && typeof parsed.user === 'object' ? parsed.user : null;
            base.plan = parsed.plan && typeof parsed.plan === 'object' ? parsed.plan : null;
            base.models = Array.isArray(parsed.models) ? parsed.models : [];
            base.customApis = Array.isArray(parsed.customApis) ? parsed.customApis : [];
            base.agents = Array.isArray(parsed.agents) ? parsed.agents : [];
            base.usage = parsed.usage && typeof parsed.usage === 'object' ? parsed.usage : null;
            base.syncedAt = Number.isFinite(parsed.syncedAt) ? parsed.syncedAt : 0;
            base.sessionExpired = Boolean(parsed.sessionExpired);
        }
    } catch {
        // Fresh machine: signed out.
    }
    state = base;
    if (!state.bridgeDeviceKey) {
        state.bridgeDeviceKey = `desk-${crypto.randomBytes(12).toString('hex')}`;
        persist();
    }
    cachedToken = decryptToken(state);
    return state;
}

function persist() {
    if (!state) return;
    try {
        fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
        fs.writeFileSync(stateFile(), JSON.stringify(state, null, 2), { mode: 0o600 });
    } catch (error) {
        console.error('Could not save Acestes Cloud session:', error.message);
    }
}

function isSignedIn() {
    load();
    return Boolean(cachedToken && state.apiBaseUrl && !state.sessionExpired);
}

function getCredentials() {
    load();
    if (!cachedToken || !state.apiBaseUrl || state.sessionExpired) return null;
    return {
        token: cachedToken,
        apiBaseUrl: state.apiBaseUrl,
        cloudUrl: state.cloudUrl,
    };
}

function status() {
    const current = load();
    return {
        signedIn: Boolean(cachedToken && current.apiBaseUrl && !current.sessionExpired),
        sessionExpired: Boolean(current.sessionExpired),
        signingIn: Boolean(pendingLogin),
        authUrl: pendingLogin?.authUrl || '',
        syncing: Boolean(syncInFlight),
        cloudUrl: current.cloudUrl,
        apiBaseUrl: current.apiBaseUrl,
        autoSyncAgents: current.autoSyncAgents !== false,
        user: current.user,
        plan: current.plan,
        models: current.models,
        customApis: current.customApis,
        agents: current.agents,
        usage: current.usage,
        syncedAt: current.syncedAt,
        lastError: current.lastError || '',
        bridge: cloudBridge.status(),
    };
}

function emitStatus() {
    notify('cloud-status', status());
}

/** Push the current cloud plan usage into ai/limits.js so the Usage page & status bar show it. */
function pushLimitsFromState() {
    const current = load();
    let limits;
    try {
        limits = require('./ai/limits');
    } catch {
        return;
    }

    if (!cachedToken || current.sessionExpired || !current.user) {
        limits.recordIdentity('acestes-cloud', 'default', {
            email: '',
            plan: '',
            organization: '',
            signedIn: false,
        });
        limits.recordWindows('acestes-cloud', 'default', [], { replace: true, source: 'probe' });
        limits.flush();
        return;
    }

    const user = current.user;
    limits.recordIdentity('acestes-cloud', 'default', {
        email: user.email || user.username || '',
        plan: user.planName || user.plan || '',
        organization: 'Acestes Cloud',
        signedIn: true,
    });

    const used = Number.isFinite(Number(user.usageUsedPct)) ? Number(user.usageUsedPct) : 0;
    const windowStatus = user.isExhausted
        ? 'rejected'
        : user.isLowUsage
            ? 'allowed_warning'
            : 'allowed';

    limits.recordWindows('acestes-cloud', 'default', [
        {
            id: 'plan_usage',
            label: user.extraUsagePct > 0 ? `+${user.extraUsagePct}% boost` : '',
            minutes: null,
            used,
            resetsAt: user.currentPeriodEnd || null,
            status: windowStatus,
        },
    ], { replace: true, source: 'probe' });
    limits.flush();
}

function applyCloudAgentsAndSettings(data, { enableProvider = false, importAgents = false } = {}) {
    const aiSettings = require('./ai/settings');
    const agentsMod = require('./agents');

    const currentSettings = aiSettings.get();
    const providers = Array.isArray(currentSettings.providers) ? [...currentSettings.providers] : [];
    let settingsPatch = null;

    if (enableProvider && !providers.includes('acestes-cloud')) {
        providers.unshift('acestes-cloud');
        settingsPatch = { providers };
        if (currentSettings.providers.length === 0) {
            const preferred = (data.models || []).find(m => m.preferred) || data.models?.[0];
            settingsPatch.provider = 'acestes-cloud';
            if (preferred?.value) settingsPatch.model = preferred.value;
        }
    }

    if (settingsPatch) {
        aiSettings.set(settingsPatch);
    }

    let syncSummary = { added: 0, updated: 0, mapped: [] };
    if (importAgents && Array.isArray(data.agents) && data.agents.length > 0) {
        syncSummary = agentsMod.syncCloudAgents(data.agents);
        const validApprovals = new Set(['always', 'writes', 'never', 'full']);
        const validEfforts = new Set(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']);

        for (const entry of syncSummary.mapped) {
            const remote = entry.remote;
            const patch = {
                provider: 'acestes-cloud',
            };
            if (remote.defaultModel) patch.model = String(remote.defaultModel);
            if (validEfforts.has(remote.effort)) patch.effort = remote.effort;
            if (validApprovals.has(remote.approvalMode)) patch.approval = remote.approvalMode;
            const instructions = String(remote.instructions || remote.systemPrompt || '').trim();
            if (instructions) patch.instructions = instructions;
            if (remote.starredModel && typeof remote.starredModel === 'object' && remote.starredModel.model) {
                patch.starred = {
                    provider: 'acestes-cloud',
                    model: String(remote.starredModel.model),
                    effort: validEfforts.has(remote.starredModel.effort) ? remote.starredModel.effort : '',
                    approval: validApprovals.has(remote.starredModel.approval) ? remote.starredModel.approval : '',
                };
            }
            aiSettings.set(patch, entry.localId);
        }
    }

    return syncSummary;
}

async function sync({ enableProvider = false, importAgents } = {}) {
    const creds = getCredentials();
    if (!creds) {
        return { ok: false, error: 'Not signed in to Acestes Cloud.', status: status() };
    }
    if (syncInFlight) return syncInFlight;

    const current = load();
    const shouldImportAgents = importAgents !== undefined ? Boolean(importAgents) : current.autoSyncAgents !== false;

    const promise = (async () => {
        try {
            const res = await fetch(`${creds.apiBaseUrl}/api/desktop/bootstrap`, {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${creds.token}`,
                    Accept: 'application/json',
                },
                signal: AbortSignal.timeout(15000),
            });

            if (res.status === 401) {
                current.sessionExpired = true;
                current.lastError = 'Your Acestes Cloud session expired. Sign in again.';
                persist();
                pushLimitsFromState();
                emitStatus();
                return { ok: false, expired: true, error: current.lastError, status: status() };
            }

            const payload = await res.json().catch(() => null);
            if (!res.ok || !payload || typeof payload !== 'object') {
                const msg = payload?.error || `Acestes Cloud returned HTTP ${res.status}.`;
                current.lastError = msg;
                emitStatus();
                return { ok: false, error: msg, status: status() };
            }

            current.user = payload.user || null;
            current.plan = payload.plan || null;
            current.models = Array.isArray(payload.models) ? payload.models : [];
            current.customApis = Array.isArray(payload.customApis) ? payload.customApis : [];
            current.agents = Array.isArray(payload.agents) ? payload.agents : [];
            current.usage = payload.usage || null;
            current.syncedAt = Date.now();
            current.lastError = '';
            current.sessionExpired = false;
            persist();

            const agentSync = applyCloudAgentsAndSettings(payload, {
                enableProvider,
                importAgents: shouldImportAgents,
            });
            pushLimitsFromState();
            emitStatus();
            cloudBridge.refresh();

            try {
                onModelsChanged('acestes-cloud');
            } catch {
                // Non-fatal.
            }

            return { ok: true, agentSync, status: status() };
        } catch (error) {
            const msg = error?.message || 'Could not reach Acestes Cloud.';
            current.lastError = msg;
            emitStatus();
            return { ok: false, error: msg, status: status() };
        }
    })().finally(() => {
        syncInFlight = null;
        emitStatus();
    });

    syncInFlight = promise;
    emitStatus();
    return promise;
}

function refreshUsageQuietly() {
    if (!isSignedIn()) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        refreshTimer = null;
        sync({ enableProvider: false, importAgents: false }).catch(() => {});
    }, REFRESH_DEBOUNCE_MS);
    refreshTimer.unref?.();
}

function escapeHtml(text) {
    return String(text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function scheduleProfileRefresh() {
    clearInterval(profileSyncTimer);
    profileSyncTimer = setInterval(() => {
        if (!isSignedIn()) {
            stopProfileRefresh();
            return;
        }
        sync({ enableProvider: false, importAgents: false }).catch(() => {});
    }, PROFILE_REFRESH_INTERVAL_MS);
    profileSyncTimer.unref?.();
}

function stopProfileRefresh() {
    clearInterval(profileSyncTimer);
    profileSyncTimer = null;
}

function callbackHtml({ ok, title, detail }) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root{color-scheme:dark light;--bg:#f3f4f6;--card:#ffffff;--border:rgba(0,0,0,.09);--text:#111827;--muted:#6b7280;--accent:#7c3aed;--accent-hover:#6d28d9;--ok-bg:rgba(16,185,129,.12);--ok-fg:#059669;--err-bg:rgba(239,68,68,.12);--err-fg:#dc2626;--glow:rgba(139,92,246,.10)}
    @media (prefers-color-scheme: dark){:root{--bg:#0b0b0f;--card:#141418;--border:rgba(255,255,255,.09);--text:#f4f4f5;--muted:#a1a1aa;--accent:#7c3aed;--accent-hover:#6d28d9;--ok-bg:rgba(16,185,129,.15);--ok-fg:#34d399;--err-bg:rgba(239,68,68,.15);--err-fg:#f87171;--glow:rgba(139,92,246,.14)}}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(640px circle at 50% 42%,var(--glow),transparent 70%),var(--bg);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:24px}
    .card{max-width:400px;width:100%;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:28px 26px}
    .brand{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:-0.01em;color:var(--muted);margin-bottom:20px}
    .dot{width:8px;height:8px;border-radius:999px;background:var(--accent);box-shadow:0 0 10px rgba(124,58,237,.6)}
    .badge{width:40px;height:40px;border-radius:12px;margin-bottom:14px;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;background:${ok ? 'var(--ok-bg)' : 'var(--err-bg)'};color:${ok ? 'var(--ok-fg)' : 'var(--err-fg)'}}
    h1{margin:0 0 6px;font-size:20px;font-weight:600;letter-spacing:-0.025em;line-height:1.25}
    p{margin:0 0 22px;font-size:13.5px;line-height:1.55;color:var(--muted)}
    button{width:100%;background:var(--accent);color:#fff;border:0;border-radius:10px;padding:10px 18px;font-size:13.5px;font-weight:500;cursor:pointer;transition:background .15s ease}
    button:hover{background:var(--accent-hover)}
  </style>
</head>
<body>
  <div class="card">
    <div class="brand"><span class="dot"></span><span>Acestes Cloud</span></div>
    <div class="badge">${ok ? '&#10003;' : '!'}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(detail)}</p>
    <button type="button" onclick="window.close()">Close tab</button>
  </div>
  ${ok ? '<script>setTimeout(function(){try{window.close();}catch(e){}}, 1400);</script>' : ''}
</body>
</html>`;
}

function cleanupPendingLogin() {
    if (!pendingLogin) return;
    const entry = pendingLogin;
    pendingLogin = null;
    clearTimeout(entry.timer);
    try {
        entry.server.close();
    } catch {
        // Ignore close errors.
    }
    emitStatus();
}

function cancelLogin() {
    if (!pendingLogin) return { ok: true, status: status() };
    const resolve = pendingLogin.resolve;
    cleanupPendingLogin();
    resolve?.({ ok: false, cancelled: true, message: 'Sign-in cancelled.' });
    return { ok: true, status: status() };
}

/**
 * Start a browser-based OAuth 2.0 + PKCE sign-in with Acestes Cloud.
 * Returns a handle `{ started, authUrl, done, cancel }` so both the Cloud
 * Settings page and `account-actions.js` can drive the exact same flow.
 */
async function startLogin({ cloudUrl, openBrowser = true } = {}) {
    const current = load();
    if (cloudUrl !== undefined) {
        current.cloudUrl = normalizeCloudUrl(cloudUrl);
        persist();
    }
    const targetCloudUrl = current.cloudUrl || DEFAULT_CLOUD_URL;

    if (pendingLogin) {
        if (openBrowser && pendingLogin.authUrl) {
            shell.openExternal(pendingLogin.authUrl).catch(() => {});
        }
        return {
            started: true,
            already: true,
            authUrl: pendingLogin.authUrl,
            done: pendingLogin.done,
            cancel: cancelLogin,
        };
    }

    const codeVerifier = base64Url(crypto.randomBytes(32));
    const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
    const expectedState = crypto.randomBytes(24).toString('hex');
    const deviceName = (os.hostname() || 'Acestes Desktop').slice(0, 80);

    let resolveDone;
    const done = new Promise((resolve) => { resolveDone = resolve; });

    const server = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url || '/', 'http://127.0.0.1');
            if (url.pathname !== '/callback') {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Not found');
                return;
            }

            const errParam = url.searchParams.get('error') || '';
            const code = (url.searchParams.get('code') || '').trim();
            const returnedState = (url.searchParams.get('state') || '').trim();
            const apiBase = (url.searchParams.get('api_base') || '').trim().replace(/\/+$/, '');
            const returnedCloudUrl = (url.searchParams.get('cloud_url') || '').trim().replace(/\/+$/, '');

            if (errParam) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(callbackHtml({
                    ok: false,
                    title: 'Sign-in cancelled',
                    detail: 'You cancelled connecting Acestes Desktop. You can close this tab.',
                }));
                cleanupPendingLogin();
                resolveDone({ ok: false, cancelled: true, message: 'Sign-in was cancelled in the browser.' });
                return;
            }

            if (!code || !safeEqual(returnedState, expectedState)) {
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(callbackHtml({
                    ok: false,
                    title: 'Invalid sign-in response',
                    detail: 'The authorization state did not match. Close this tab and try again from Acestes Desktop.',
                }));
                cleanupPendingLogin();
                resolveDone({ ok: false, message: 'OAuth state mismatch.' });
                return;
            }

            if (!apiBase || !isAllowedApiBase(apiBase, targetCloudUrl)) {
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(callbackHtml({
                    ok: false,
                    title: 'Unsupported Acestes Cloud endpoint',
                    detail: 'The callback did not return a trusted Acestes Cloud API address.',
                }));
                cleanupPendingLogin();
                resolveDone({ ok: false, message: 'Untrusted Acestes Cloud API endpoint.' });
                return;
            }

            const exchangeRes = await fetch(`${apiBase}/api/desktop/oauth/token`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    code,
                    code_verifier: codeVerifier,
                    redirect_uri: redirectUri,
                    device_name: deviceName,
                    platform: process.platform,
                }),
                signal: AbortSignal.timeout(15000),
            });

            const exchangeJson = await exchangeRes.json().catch(() => null);
            if (!exchangeRes.ok || !exchangeJson?.access_token) {
                const msg = exchangeJson?.error || `Token exchange failed (HTTP ${exchangeRes.status}).`;
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(callbackHtml({
                    ok: false,
                    title: 'Could not complete sign-in',
                    detail: msg,
                }));
                current.lastError = msg;
                cleanupPendingLogin();
                resolveDone({ ok: false, message: msg });
                return;
            }

            const stored = encryptToken(exchangeJson.access_token);
            cachedToken = exchangeJson.access_token;
            current.encryptedToken = stored.encryptedToken;
            current.plainToken = stored.plainToken;
            current.tokenPrefix = String(exchangeJson.token_prefix || '');
            current.apiBaseUrl = apiBase;
            if (returnedCloudUrl) {
                current.cloudUrl = normalizeCloudUrl(returnedCloudUrl);
            }
            current.user = exchangeJson.user || null;
            current.plan = exchangeJson.plan || null;
            current.sessionExpired = false;
            current.lastError = '';
            persist();

            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(callbackHtml({
                ok: true,
                title: 'Connected to Acestes Desktop',
                detail: 'You are signed in. Your cloud models, agents, and plan usage are syncing now.',
            }));

            cleanupPendingLogin();
            try {
                focusWindow();
            } catch {
                // Ignore window focus errors.
            }

            const syncResult = await sync({
                enableProvider: true,
                importAgents: current.autoSyncAgents !== false,
            });
            scheduleProfileRefresh();
            resolveDone({ ok: true, sync: syncResult });
        } catch (error) {
            try {
                res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(callbackHtml({
                    ok: false,
                    title: 'Sign-in error',
                    detail: error?.message || 'Unexpected error finishing sign-in.',
                }));
            } catch {
                // Ignore response errors.
            }
            cleanupPendingLogin();
            resolveDone({ ok: false, message: error?.message || 'Sign-in failed.' });
        }
    });

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            server.removeListener('error', reject);
            resolve();
        });
    });

    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const redirectUri = `http://127.0.0.1:${port}/callback`;

    const auth = new URL(`${targetCloudUrl}/oauth/desktop`);
    auth.searchParams.set('client_id', 'acestes-desktop');
    auth.searchParams.set('redirect_uri', redirectUri);
    auth.searchParams.set('state', expectedState);
    auth.searchParams.set('code_challenge', codeChallenge);
    auth.searchParams.set('code_challenge_method', 'S256');
    auth.searchParams.set('device_name', deviceName);
    auth.searchParams.set('platform', process.platform);
    const authUrl = auth.toString();

    const timer = setTimeout(() => {
        if (!pendingLogin) return;
        const resolve = pendingLogin.resolve;
        cleanupPendingLogin();
        resolve?.({ ok: false, message: 'Sign-in timed out. Try again.' });
    }, LOGIN_TIMEOUT_MS);
    timer.unref?.();

    pendingLogin = { server, authUrl, timer, done, resolve: resolveDone };
    current.lastError = '';
    emitStatus();

    if (openBrowser) {
        shell.openExternal(authUrl).catch(() => {});
    }

    return {
        started: true,
        already: false,
        authUrl,
        done,
        cancel: cancelLogin,
    };
}

async function logout() {
    cancelLogin();
    stopProfileRefresh();
    await cloudBridge.stop({ disconnect: true }).catch(() => {});
    const current = load();
    const creds = getCredentials();

    if (creds) {
        fetch(`${creds.apiBaseUrl}/api/desktop/oauth/revoke`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${creds.token}` },
            signal: AbortSignal.timeout(8000),
        }).catch(() => {});
    }

    cachedToken = '';
    current.encryptedToken = '';
    current.plainToken = '';
    current.tokenPrefix = '';
    current.apiBaseUrl = '';
    current.user = null;
    current.plan = null;
    current.models = [];
    current.customApis = [];
    current.agents = [];
    current.usage = null;
    current.syncedAt = 0;
    current.lastError = '';
    current.sessionExpired = false;
    persist();

    try {
        const aiSettings = require('./ai/settings');
        const existing = aiSettings.get();
        if (Array.isArray(existing.providers) && existing.providers.includes('acestes-cloud')) {
            aiSettings.set({ providers: existing.providers.filter(p => p !== 'acestes-cloud') });
        }
    } catch {
        // Ignore if settings not initialized.
    }

    pushLimitsFromState();
    emitStatus();

    try {
        onModelsChanged('acestes-cloud');
    } catch {
        // Ignore.
    }

    return { ok: true, status: status() };
}

function setConfig(patch = {}) {
    const current = load();
    if (patch.cloudUrl !== undefined) {
        current.cloudUrl = normalizeCloudUrl(patch.cloudUrl);
    }
    if (patch.autoSyncAgents !== undefined) {
        current.autoSyncAgents = Boolean(patch.autoSyncAgents);
    }
    let bridgeChanged = false;
    if (patch.bridgeEnabled !== undefined) {
        current.bridgeEnabled = Boolean(patch.bridgeEnabled);
        bridgeChanged = true;
    }
    if (patch.bridgeRuntimes !== undefined) {
        current.bridgeRuntimes = Array.isArray(patch.bridgeRuntimes)
            ? patch.bridgeRuntimes.map(r => String(r || '').trim()).filter(Boolean)
            : null;
        bridgeChanged = true;
    }
    persist();
    if (bridgeChanged) {
        cloudBridge.refresh();
    }
    emitStatus();
    return status();
}

function bridgeSync() {
    return cloudBridge.syncNow();
}

function shutdown() {
    stopProfileRefresh();
    return cloudBridge.stop({ disconnect: true });
}

function keepAlive() {
    return cloudBridge.keepAlive();
}

function openCloud(subpath = '') {
    const current = load();
    const base = normalizeCloudUrl(current.cloudUrl);
    const cleanPath = String(subpath || '').trim();
    const target = cleanPath ? `${base}${cleanPath.startsWith('/') ? '' : '/'}${cleanPath}` : base;
    shell.openExternal(target).catch(() => {});
    return { ok: true, url: target };
}

function init() {
    load();
    cloudBridge.configure({
        getCredentials,
        getBridgeConfig: () => {
            const current = load();
            return {
                enabled: Boolean(current.bridgeEnabled),
                deviceKey: current.bridgeDeviceKey || '',
                runtimes: Array.isArray(current.bridgeRuntimes) ? current.bridgeRuntimes : null,
            };
        },
        isBetaEnabled: () => Boolean(load().user?.desktopHarnessesBetaEnabled),
        onStatusChange: emitStatus,
    });
    pushLimitsFromState();
    if (isSignedIn()) {
        cloudBridge.refresh();
        // Quietly refresh cloud profile, models, and plan usage shortly after launch and periodically thereafter.
        const timer = setTimeout(() => {
            sync({ enableProvider: false, importAgents: false }).catch(() => {});
        }, 2000);
        timer.unref?.();
        scheduleProfileRefresh();
    }
}

module.exports = {
    DEFAULT_CLOUD_URL,
    setHooks,
    init,
    status,
    isSignedIn,
    getCredentials,
    startLogin,
    cancelLogin,
    sync,
    refreshUsageQuietly,
    logout,
    setConfig,
    openCloud,
    bridgeSync,
    shutdown,
    keepAlive,
    _test: {
        reset: () => {
            cleanupPendingLogin();
            stopProfileRefresh();
            state = null;
            cachedToken = '';
        },
        normalizeCloudUrl,
        isAllowedApiBase,
    },
};
