const engine = require('./openai-compatible');
const cloud = require('../../cloud');

/**
 * Acestes Cloud managed and BYOK models, reached through the signed-in
 * Acestes Cloud OAuth session.
 *
 * Uses the same streaming tool-calling loop as `openai-compatible.js` so all
 * desktop tools (local files, shell, SSH, SFTP, Computer Use, Buddy, memory,
 * MCP) run natively on this computer while completions route through the
 * user's Acestes Cloud plan and custom API connections.
 */

const LABEL = 'Acestes Cloud';

const HEADERS = {
    'X-Acestes-Client': 'desktop',
};

function endpoint() {
    const creds = cloud.getCredentials();
    if (!creds) {
        return { baseUrl: '', apiKey: '', headers: HEADERS, label: LABEL };
    }
    return {
        baseUrl: `${creds.apiBaseUrl}/api/desktop/v1`,
        apiKey: creds.token,
        headers: HEADERS,
        label: LABEL,
    };
}

function mapCloudModels(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const mapped = rows
        .map((row) => {
            const id = String(row?.id || row?.value || '').trim();
            if (!id) return null;
            const label = String(row?.label || id).trim();
            const short = String(row?.short || label).trim();
            const customTag = row?.isCustomApi && row?.connectionName ? `${row.connectionName} (Custom API)` : '';
            const hint = String(row?.hint || customTag || '').trim();
            return {
                value: id,
                resolved: id,
                label,
                short,
                hint,
                description: hint,
                effort: Array.isArray(row?.effort) ? row.effort : [],
                preferred: Boolean(row?.preferred),
                context: Number.isFinite(Number(row?.context_length)) ? Number(row.context_length) : 0,
            };
        })
        .filter(Boolean);
    if (mapped.length > 0 && !mapped.some(m => m.preferred)) {
        mapped[0].preferred = true;
    }
    return mapped.length > 0 ? mapped : null;
}

async function listModels() {
    const creds = cloud.getCredentials();
    if (!creds) return null;

    try {
        const res = await fetch(`${creds.apiBaseUrl}/api/desktop/v1/models`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${creds.token}`,
                Accept: 'application/json',
                ...HEADERS,
            },
            signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
            const payload = await res.json().catch(() => null);
            const mapped = mapCloudModels(payload?.data);
            if (mapped) return mapped;
        }
    } catch {
        // Fall back to the last synced catalog below.
    }

    return mapCloudModels(cloud.status().models);
}

async function resolveModel(current) {
    if (current?.model) return current.model;
    const rows = await listModels();
    const preferred = rows?.find(r => r.preferred) || rows?.[0];
    if (!preferred) {
        throw new Error('Acestes Cloud returned no available models. Try syncing in Settings -> Acestes Cloud.');
    }
    return preferred.value;
}

function extraParams(current) {
    const effort = String(current?.effort || '').trim().toLowerCase();
    return effort ? { reasoning_effort: effort } : {};
}

async function start(options) {
    const creds = cloud.getCredentials();
    if (!creds) {
        throw new Error('Sign in to Acestes Cloud in Settings to use your cloud models.');
    }

    const upstreamOnEvent = typeof options?.onEvent === 'function' ? options.onEvent : () => {};
    const onEvent = (event) => {
        upstreamOnEvent(event);
        if (event?.type === 'result') {
            cloud.refreshUsageQuietly();
        }
    };

    return engine.start({
        ...options,
        onEvent,
        label: LABEL,
        prefix: 'cloud',
        endpoint,
        model: resolveModel,
        extra: extraParams,
    });
}

async function title({ settings: current = {}, instruction, prompt, signal } = {}) {
    if (!cloud.getCredentials()) return '';
    return engine.ask({
        endpoint: endpoint(),
        model: await resolveModel(current),
        instruction,
        prompt,
        signal,
    });
}

async function detect() {
    if (!cloud.isSignedIn()) {
        return { ok: false, reason: 'notSignedIn' };
    }
    const rows = await listModels();
    return rows?.length ? { ok: true } : { ok: false, reason: 'noServer' };
}

async function readLimits() {
    if (!cloud.isSignedIn()) {
        return {
            identity: { email: '', plan: '', organization: '', signedIn: false },
            windows: [],
        };
    }

    const result = await cloud.sync({ enableProvider: false, importAgents: false });
    const snapshot = result?.status || cloud.status();
    const user = snapshot.user;
    if (!snapshot.signedIn || !user) {
        return {
            identity: { email: '', plan: '', organization: '', signedIn: false },
            windows: [],
            error: result?.error || '',
        };
    }

    const used = Number.isFinite(Number(user.usageUsedPct)) ? Number(user.usageUsedPct) : 0;
    const status = user.isExhausted
        ? 'rejected'
        : user.isLowUsage
            ? 'allowed_warning'
            : 'allowed';

    return {
        identity: {
            email: user.email || user.username || '',
            plan: user.planName || user.plan || '',
            organization: 'Acestes Cloud',
            signedIn: true,
        },
        windows: [
            {
                id: 'plan_usage',
                label: user.extraUsagePct > 0 ? `+${user.extraUsagePct}% boost` : '',
                minutes: null,
                used,
                resetsAt: user.currentPeriodEnd || null,
                status,
            },
        ],
    };
}

function login({ onProgress = () => {} } = {}) {
    let cancelFn = () => cloud.cancelLogin();
    const done = (async () => {
        try {
            const handle = await cloud.startLogin({ openBrowser: true });
            if (handle?.cancel) cancelFn = handle.cancel;
            if (handle?.authUrl) {
                onProgress({ url: handle.authUrl, line: 'Approve Acestes Desktop in your browser.' });
            }
            const verdict = await handle.done;
            return { ok: Boolean(verdict?.ok), message: verdict?.message || '' };
        } catch (error) {
            return { ok: false, message: error?.message || 'Could not start Acestes Cloud sign-in.' };
        }
    })();

    return {
        done,
        cancel: () => cancelFn(),
    };
}

async function logout() {
    await cloud.logout();
}

module.exports = {
    start,
    title,
    listModels,
    detect,
    readLimits,
    login,
    logout,
    endpoint,
    resolveModel,
    LABEL,
};
