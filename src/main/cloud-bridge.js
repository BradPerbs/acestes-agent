const { app } = require('electron');
const os = require('os');

/**
 * Desktop Harness Bridge for Acestes Cloud.
 *
 * When signed into Acestes Cloud on a beta-enabled account and the user turns
 * on "Share local harnesses with Acestes Cloud", this module:
 *   1. Publishes the enabled local harnesses + models (Claude Code, Antigravity,
 *      Codex, Cursor, OpenCode, Grok, Kimi, etc.) to Acestes Cloud.
 *   2. Polls Acestes Cloud for queued Cloud bot turns targeting this computer.
 *   3. Runs each turn locally via `ai.hostCloudRun` with ONLY the bot's Cloud
 *      tools proxied back to Convex (`/api/desktop/bridge/tool`) and zero local
 *      filesystem or desktop MCP access.
 *   4. Streams output back to Convex in real time and marks the turn complete.
 */

const POLL_INTERVAL_MS = 2500;
const ERROR_BACKOFF_MS = 10_000;
const RESYNC_INTERVAL_MS = 5 * 60 * 1000;
const EVENT_FLUSH_MS = 180;
const RUN_HEARTBEAT_MS = 20_000;
const TURN_TIMEOUT_MS = 20 * 60 * 1000;

const RUNTIME_LABELS = {
    'claude-code': 'Claude Code',
    'claude-desktop': 'Claude Desktop',
    antigravity: 'Antigravity',
    codex: 'Codex',
    cursor: 'Cursor',
    opencode: 'OpenCode',
    grok: 'Grok',
    kimi: 'Kimi',
    qwen: 'Qwen',
    vibe: 'Vibe',
    pi: 'Pi',
    muse: 'Muse',
    local: 'Local',
    openai: 'OpenAI',
};

let deps = {
    getCredentials: () => null,
    getBridgeConfig: () => ({ enabled: false, deviceKey: '', runtimes: null }),
    isBetaEnabled: () => false,
    onStatusChange: () => {},
};

let pollTimer = null;
let resyncTimer = null;
let pollInFlight = false;
let syncInFlight = null;
let running = false;
let stopping = false;

const activeJobs = new Map(); // bridgeJobId -> { interrupt }

const bridgeState = {
    connected: false,
    bridgeId: '',
    deviceName: '',
    modelCount: 0,
    lastSyncAt: 0,
    lastPollAt: 0,
    lastError: '',
};

function configure(overrides = {}) {
    deps = { ...deps, ...overrides };
}

function getAi() {
    return require('./ai');
}

function getAiSettings() {
    return require('./ai/settings');
}

function getAccounts() {
    return require('./ai/accounts');
}

function runtimeLabel(runtime) {
    return RUNTIME_LABELS[runtime] || runtime;
}

/** Local harnesses currently enabled in Acestes Desktop (excluding acestes-cloud itself). */
function listAvailableRuntimes() {
    try {
        const s = getAiSettings().get();
        const enabled = Array.isArray(s?.providers) ? s.providers : [];
        return enabled
            .filter(p => p && p !== 'acestes-cloud' && Object.prototype.hasOwnProperty.call(RUNTIME_LABELS, p))
            .map(id => ({ id, label: runtimeLabel(id) }));
    } catch {
        return [];
    }
}

function resolveSharedRuntimes() {
    const available = listAvailableRuntimes();
    const cfg = deps.getBridgeConfig() || {};
    if (Array.isArray(cfg.runtimes)) {
        const availIds = new Set(available.map(r => r.id));
        return cfg.runtimes.filter(id => availIds.has(id));
    }
    return available.map(r => r.id);
}

function status() {
    const cfg = deps.getBridgeConfig() || {};
    const available = listAvailableRuntimes();
    const shared = resolveSharedRuntimes();
    return {
        enabled: Boolean(cfg.enabled),
        betaEnabled: Boolean(deps.isBetaEnabled()),
        connected: Boolean(cfg.enabled && bridgeState.connected),
        bridgeId: bridgeState.bridgeId,
        deviceName: bridgeState.deviceName || (os.hostname() || 'Acestes Desktop').slice(0, 80),
        availableRuntimes: available,
        sharedRuntimes: shared,
        modelCount: bridgeState.modelCount,
        activeRuns: activeJobs.size,
        lastSyncAt: bridgeState.lastSyncAt,
        lastError: bridgeState.lastError,
    };
}

function emitStatus() {
    try {
        deps.onStatusChange();
    } catch {
        // Ignore notifier errors.
    }
}

async function collectSharedModels(sharedRuntimes) {
    const ai = getAi();
    const accounts = getAccounts();
    const models = [];

    for (const runtime of sharedRuntimes) {
        let rows = null;
        try {
            rows = await ai.models({ provider: runtime });
        } catch {
            rows = null;
        }
        if (!Array.isArray(rows) || rows.length === 0) continue;

        const acctList = accounts.supports(runtime)
            ? accounts.list(runtime)
            : [{ id: 'default', label: '', builtIn: true }];
        const multiAcct = acctList.length > 1;

        for (const acct of acctList) {
            const accountId = acct.id || 'default';
            const accountLabel = multiAcct
                ? (acct.label || (acct.builtIn ? 'Default' : accountId))
                : '';
            for (const row of rows) {
                const modelId = String(row?.value || row?.resolved || '').trim();
                if (!modelId) continue;
                const label = String(row?.label || row?.short || modelId).trim();
                const short = String(row?.short || label).trim();
                const effort = Array.isArray(row?.effort)
                    ? row.effort.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
                    : [];
                models.push({
                    runtime,
                    runtimeLabel: runtimeLabel(runtime),
                    accountId,
                    ...(accountLabel ? { accountLabel } : {}),
                    modelId,
                    label,
                    short,
                    effort,
                });
            }
        }
    }

    return models;
}

async function apiPost(pathname, body, timeoutMs = 20_000) {
    const creds = deps.getCredentials();
    if (!creds) throw new Error('Not signed in to Acestes Cloud.');
    const res = await fetch(`${creds.apiBaseUrl}${pathname}`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${creds.token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
    });
    const payload = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, payload };
}

async function syncNow() {
    const cfg = deps.getBridgeConfig() || {};
    const creds = deps.getCredentials();
    if (!cfg.enabled || !creds || !deps.isBetaEnabled()) {
        return { ok: false, error: 'Bridge is disabled or unavailable.' };
    }
    if (syncInFlight) return syncInFlight;

    syncInFlight = (async () => {
        try {
            const sharedRuntimes = resolveSharedRuntimes();
            const models = await collectSharedModels(sharedRuntimes);
            const deviceName = (os.hostname() || 'Acestes Desktop').slice(0, 80);
            let appVersion = '';
            try { appVersion = app.getVersion() || ''; } catch { /* test env */ }

            const res = await apiPost('/api/desktop/bridge/sync', {
                deviceKey: cfg.deviceKey,
                deviceName,
                platform: process.platform,
                appVersion,
                sharedRuntimes,
                models,
            }, 25_000);

            if (!res.ok || !res.payload?.ok) {
                const msg = res.payload?.error || `Sync failed (HTTP ${res.status}).`;
                bridgeState.connected = false;
                bridgeState.lastError = msg;
                emitStatus();
                return { ok: false, error: msg, status: res.status };
            }

            bridgeState.connected = true;
            bridgeState.bridgeId = String(res.payload.bridgeId || '');
            bridgeState.deviceName = String(res.payload.deviceName || deviceName);
            bridgeState.modelCount = Number(res.payload.modelCount ?? models.length);
            bridgeState.lastSyncAt = Date.now();
            bridgeState.lastError = '';
            emitStatus();
            return { ok: true, modelCount: bridgeState.modelCount };
        } catch (error) {
            bridgeState.connected = false;
            bridgeState.lastError = error?.message || 'Could not reach Acestes Cloud.';
            emitStatus();
            return { ok: false, error: bridgeState.lastError };
        }
    })().finally(() => {
        syncInFlight = null;
    });

    return syncInFlight;
}

async function executeJob(job) {
    const bridgeJobId = String(job.bridgeJobId || '');
    if (!bridgeJobId || activeJobs.has(bridgeJobId)) return;

    const jobHandle = {
        cancelled: false,
        session: null,
        interrupt: async () => {
            jobHandle.cancelled = true;
            try { await jobHandle.session?.interrupt?.(); } catch { /* ignore */ }
        },
    };
    activeJobs.set(bridgeJobId, jobHandle);
    emitStatus();

    let queuedEvents = [];
    let flushTimer = null;
    let flushChain = Promise.resolve();
    let heartbeatTimer = null;
    let turnTimer = null;

    let providerSessionId = String(job.providerSessionId || '');
    let stepDeltaBuf = '';
    let allAssistantText = '';
    let streamedAnyDelta = false;
    let inputTokens = 0;
    let outputTokens = 0;
    let lastErrorText = '';
    let finished = false;
    let resolveTurn;
    const turnDone = new Promise((resolve) => { resolveTurn = resolve; });

    const enqueueEvent = (evt) => {
        if (!evt || jobHandle.cancelled) return;
        const last = queuedEvents[queuedEvents.length - 1];
        if (last && last.type === evt.type && (evt.type === 'assistant-delta' || evt.type === 'thinking-delta')) {
            last.text = `${last.text || ''}${evt.text || ''}`;
        } else {
            queuedEvents.push(evt);
        }
        if (!flushTimer) {
            flushTimer = setTimeout(() => {
                flushTimer = null;
                flushEvents(false);
            }, EVENT_FLUSH_MS);
            flushTimer.unref?.();
        }
    };

    const flushEvents = (forceHeartbeat = false) => {
        const batch = queuedEvents;
        queuedEvents = [];
        if (batch.length === 0 && !forceHeartbeat) return flushChain;
        flushChain = flushChain.then(async () => {
            if (jobHandle.cancelled) return;
            try {
                const res = await apiPost('/api/desktop/bridge/event', {
                    bridgeJobId,
                    events: batch,
                }, 15_000);
                if (res.payload?.cancelled) {
                    jobHandle.cancelled = true;
                    try { await jobHandle.session?.interrupt?.(); } catch { /* ignore */ }
                    if (!finished) {
                        finished = true;
                        resolveTurn({ status: 'cancelled' });
                    }
                }
            } catch {
                // Non-fatal; next heartbeat or complete will settle.
            }
        });
        return flushChain;
    };

    const finishTurn = (outcome) => {
        if (finished) return;
        finished = true;
        resolveTurn(outcome);
    };

    const onEvent = (event) => {
        if (!event || finished) return;
        switch (event.type) {
            case 'session':
                if (event.sessionId) {
                    providerSessionId = String(event.sessionId);
                    enqueueEvent({ type: 'session', sessionId: providerSessionId });
                }
                break;
            case 'text-delta':
            case 'assistant-delta': {
                const text = String(event.text || '');
                if (!text) break;
                if (!stepDeltaBuf && allAssistantText && !allAssistantText.endsWith('\n')) {
                    allAssistantText += '\n\n';
                    enqueueEvent({ type: 'assistant-delta', text: '\n\n' });
                }
                stepDeltaBuf += text;
                allAssistantText += text;
                streamedAnyDelta = true;
                enqueueEvent({ type: 'assistant-delta', text });
                break;
            }
            case 'assistant-text': {
                const text = String(event.text || '');
                if (!text) break;
                if (stepDeltaBuf) {
                    stepDeltaBuf = '';
                } else {
                    const prefix = allAssistantText && !allAssistantText.endsWith('\n') ? '\n\n' : '';
                    allAssistantText += `${prefix}${text}`;
                    streamedAnyDelta = true;
                    enqueueEvent({ type: 'assistant-delta', text: `${prefix}${text}` });
                }
                break;
            }
            case 'thinking-delta': {
                const text = String(event.text || '');
                if (text) enqueueEvent({ type: 'thinking-delta', text });
                break;
            }
            case 'tool-call':
            case 'tool-result':
                stepDeltaBuf = '';
                break;
            case 'notice':
                if (event.text) {
                    enqueueEvent({ type: 'notice', tone: event.tone || 'info', text: String(event.text) });
                }
                break;
            case 'usage':
            case 'context': {
                const u = event.usage || event;
                const inTok = Number(u.input_tokens ?? u.inputTokens ?? 0);
                const outTok = Number(u.output_tokens ?? u.outputTokens ?? 0);
                if (Number.isFinite(inTok) && inTok > inputTokens) inputTokens = inTok;
                if (Number.isFinite(outTok) && outTok > outputTokens) outputTokens = outTok;
                break;
            }
            case 'error':
                if (event.message) lastErrorText = String(event.message);
                break;
            case 'result':
            case 'done':
            case 'turn-end': {
                const u = event.usage || {};
                const inTok = Number(u.input_tokens ?? u.inputTokens ?? 0);
                const outTok = Number(u.output_tokens ?? u.outputTokens ?? 0);
                if (Number.isFinite(inTok) && inTok > 0) inputTokens = Math.max(inputTokens, inTok);
                if (Number.isFinite(outTok) && outTok > 0) outputTokens = Math.max(outputTokens, outTok);
                const failed = Boolean(event.isError || event.subtype === 'error');
                if (event.subtype === 'cancelled' || jobHandle.cancelled) {
                    finishTurn({ status: 'cancelled' });
                } else if (failed) {
                    finishTurn({ status: 'failed', error: lastErrorText || event.message || 'Harness turn failed.' });
                } else {
                    finishTurn({ status: 'completed' });
                }
                break;
            }
            default:
                break;
        }
    };

    const forwardTool = async (name, input) => {
        if (jobHandle.cancelled) {
            return { text: 'Turn cancelled.', isError: true };
        }
        stepDeltaBuf = '';
        await flushEvents(false);
        try {
            const res = await apiPost('/api/desktop/bridge/tool', {
                bridgeJobId,
                name,
                input: input && typeof input === 'object' ? input : {},
            }, 120_000);
            if (!res.ok || !res.payload) {
                return {
                    text: res.payload?.error || `Cloud tool call failed (HTTP ${res.status}).`,
                    isError: true,
                };
            }
            if (res.payload.pausedForQuestion) {
                // ask_user paused the cloud conversation cleanly; stop further tool steps.
                setTimeout(() => {
                    jobHandle.session?.interrupt?.().catch(() => {});
                }, 400);
            }
            return {
                text: String(res.payload.text ?? ''),
                isError: Boolean(res.payload.isError),
                ...(Array.isArray(res.payload.images) && res.payload.images.length > 0
                    ? { images: res.payload.images }
                    : {}),
            };
        } catch (error) {
            return {
                text: `Could not reach Acestes Cloud for tool ${name}: ${error?.message || String(error)}`,
                isError: true,
            };
        }
    };

    try {
        const ai = getAi();
        const started = await ai.hostCloudRun({
            runtime: job.runtime,
            accountId: job.accountId || 'default',
            modelId: job.modelId || '',
            effort: job.effort || '',
            systemPrompt: job.systemPrompt || '',
            cloudTools: Array.isArray(job.tools) ? job.tools : [],
            resumeSessionId: providerSessionId,
            forwardTool,
            onEvent,
        });
        jobHandle.session = started.session;

        heartbeatTimer = setInterval(() => {
            flushEvents(true);
        }, RUN_HEARTBEAT_MS);
        heartbeatTimer.unref?.();

        turnTimer = setTimeout(() => {
            jobHandle.interrupt();
            finishTurn({ status: 'failed', error: 'Desktop harness turn timed out.' });
        }, TURN_TIMEOUT_MS);
        turnTimer.unref?.();

        const images = Array.isArray(job.images)
            ? job.images.map(img => ({ mediaType: img.mediaType || 'image/png', data: img.data }))
            : [];

        started.session.send(String(job.promptText || 'Continue.'), images);
        const outcome = await turnDone;

        if (flushTimer) {
            clearTimeout(flushTimer);
            flushTimer = null;
        }
        await flushEvents(false);

        if (outcome.status !== 'cancelled') {
            await apiPost('/api/desktop/bridge/complete', {
                bridgeJobId,
                status: outcome.status === 'failed' ? 'failed' : 'completed',
                finalText: allAssistantText.trim(),
                ...(outcome.error ? { error: outcome.error } : {}),
                inputTokens,
                outputTokens,
                providerSessionId,
                streamedText: streamedAnyDelta,
            }, 25_000).catch(() => {});
        }
    } catch (error) {
        const msg = error?.message || 'Failed to start local harness.';
        await apiPost('/api/desktop/bridge/complete', {
            bridgeJobId,
            status: 'failed',
            error: msg,
            finalText: allAssistantText.trim(),
            inputTokens,
            outputTokens,
            providerSessionId,
            streamedText: streamedAnyDelta,
        }, 20_000).catch(() => {});
    } finally {
        clearInterval(heartbeatTimer);
        clearTimeout(turnTimer);
        if (flushTimer) clearTimeout(flushTimer);
        try { await jobHandle.session?.close?.(); } catch { /* ignore */ }
        activeJobs.delete(bridgeJobId);
        emitStatus();
    }
}

function scheduleNextPoll(delayMs = POLL_INTERVAL_MS) {
    clearTimeout(pollTimer);
    if (!running || stopping) return;
    pollTimer = setTimeout(() => {
        pollTimer = null;
        pollOnce();
    }, delayMs);
    pollTimer.unref?.();
}

async function pollOnce() {
    if (!running || stopping || pollInFlight) return;
    const cfg = deps.getBridgeConfig() || {};
    const creds = deps.getCredentials();
    if (!cfg.enabled || !creds || !deps.isBetaEnabled()) {
        stop({ disconnect: false });
        return;
    }

    pollInFlight = true;
    let nextDelay = POLL_INTERVAL_MS;
    try {
        const res = await apiPost('/api/desktop/bridge/poll', {
            deviceKey: cfg.deviceKey,
        }, 15_000);
        bridgeState.lastPollAt = Date.now();

        if (res.status === 401 || res.status === 403) {
            bridgeState.connected = false;
            bridgeState.lastError = res.status === 403
                ? 'Desktop Harnesses (Beta) is not enabled on your Acestes Cloud account.'
                : 'Acestes Cloud session expired.';
            emitStatus();
            stop({ disconnect: false });
            return;
        }

        if (!res.ok || !res.payload?.ok) {
            bridgeState.connected = false;
            bridgeState.lastError = res.payload?.error || `Cloud bridge poll failed (HTTP ${res.status}).`;
            emitStatus();
            nextDelay = ERROR_BACKOFF_MS;
            return;
        }

        if (res.payload.needsSync) {
            await syncNow();
        } else if (!bridgeState.connected) {
            bridgeState.connected = true;
            bridgeState.lastError = '';
            emitStatus();
        }

        if (res.payload.job) {
            executeJob(res.payload.job).catch(() => {});
            nextDelay = 500;
        }
    } catch (error) {
        bridgeState.connected = false;
        bridgeState.lastError = error?.message || 'Cannot reach Acestes Cloud.';
        emitStatus();
        nextDelay = ERROR_BACKOFF_MS;
    } finally {
        pollInFlight = false;
        if (running && !stopping) scheduleNextPoll(nextDelay);
    }
}

async function start() {
    const cfg = deps.getBridgeConfig() || {};
    const creds = deps.getCredentials();
    if (!cfg.enabled || !creds || !deps.isBetaEnabled()) {
        stop({ disconnect: false });
        return;
    }
    stopping = false;
    if (running) {
        syncNow().catch(() => {});
        return;
    }
    running = true;
    emitStatus();

    await syncNow();
    if (!running || stopping) return;

    clearInterval(resyncTimer);
    resyncTimer = setInterval(() => {
        if (running && !stopping) syncNow().catch(() => {});
    }, RESYNC_INTERVAL_MS);
    resyncTimer.unref?.();

    scheduleNextPoll(POLL_INTERVAL_MS);
}

async function stop({ disconnect = false } = {}) {
    stopping = true;
    running = false;
    clearTimeout(pollTimer);
    pollTimer = null;
    clearInterval(resyncTimer);
    resyncTimer = null;

    for (const handle of activeJobs.values()) {
        handle.interrupt().catch(() => {});
    }

    const wasConnected = bridgeState.connected;
    bridgeState.connected = false;
    emitStatus();

    if (disconnect && (wasConnected || deps.getCredentials())) {
        const cfg = deps.getBridgeConfig() || {};
        if (cfg.deviceKey && deps.getCredentials()) {
            await apiPost('/api/desktop/bridge/disconnect', {
                deviceKey: cfg.deviceKey,
            }, 4000).catch(() => {});
        }
    }
}

function refresh() {
    const cfg = deps.getBridgeConfig() || {};
    if (cfg.enabled && deps.getCredentials() && deps.isBetaEnabled()) {
        start().catch(() => {});
    } else {
        stop({ disconnect: true }).catch(() => {});
    }
}

function keepAlive() {
    const cfg = deps.getBridgeConfig() || {};
    return Boolean((cfg.enabled && running && deps.getCredentials() && deps.isBetaEnabled()) || activeJobs.size > 0);
}

module.exports = {
    RUNTIME_LABELS,
    configure,
    status,
    start,
    stop,
    refresh,
    syncNow,
    keepAlive,
    listAvailableRuntimes,
};
