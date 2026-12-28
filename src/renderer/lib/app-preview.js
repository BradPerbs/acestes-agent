/**
 * Renderer-side helpers for inline live app previews.
 *
 * Mirrors the allowlist in `src/main/ai/app-preview.js` so markdown fences
 * and transcript cards validate URLs locally before ever rendering an iframe.
 */

const MAX_LABEL_LENGTH = 80;

export function isAllowedPreviewHost(hostname) {
    const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (host.endsWith('.localhost') && host.length > '.localhost'.length) return true;
    if (host.endsWith('.local') && host.length > '.local'.length) return true;
    if (host === 'console.spaceyard.dev') return true;
    if (host.endsWith('.spaceyard.dev') && host.length > '.spaceyard.dev'.length) return true;
    return false;
}

export function normalizePreviewTarget(rawUrl, { port = 0, label = '' } = {}) {
    let candidate = String(rawUrl || '').trim();
    const portNum = Number.isFinite(Number(port)) ? Math.round(Number(port)) : 0;

    if (!candidate && portNum >= 1 && portNum <= 65535) {
        candidate = `http://localhost:${portNum}`;
    } else if (/^\d{1,5}$/.test(candidate)) {
        const n = Number(candidate);
        if (n >= 1 && n <= 65535) candidate = `http://localhost:${n}`;
    } else if (candidate && !/^https?:\/\//i.test(candidate)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(candidate) && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[\w.-]+\.(?:local|localhost|spaceyard\.dev)):\d+/i.test(candidate)) {
            return { error: 'Only http:// and https:// URLs can be previewed.' };
        }
        const scheme = /\.spaceyard\.dev(?:[:/]|$)/i.test(candidate) ? 'https://' : 'http://';
        candidate = `${scheme}${candidate}`;
    }

    if (!candidate) return { error: 'Missing preview URL.' };

    let parsed;
    try {
        parsed = new URL(candidate);
    } catch {
        return { error: 'Not a valid URL.' };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { error: 'Only http:// and https:// URLs can be previewed.' };
    }

    const bareHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (bareHost === '0.0.0.0' || bareHost === '::') {
        parsed.hostname = 'localhost';
    }

    if (!isAllowedPreviewHost(parsed.hostname)) {
        return { error: 'Only local dev servers and Spaceyard preview URLs can be embedded.' };
    }

    parsed.username = '';
    parsed.password = '';

    const cleanLabel = String(label || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_LABEL_LENGTH);

    return {
        url: parsed.href,
        origin: parsed.origin,
        host: parsed.host,
        label: cleanLabel || parsed.host || parsed.hostname,
        port: parsed.port ? Number(parsed.port) : (parsed.protocol === 'https:' ? 443 : 80),
    };
}

/**
 * Parse a ```preview markdown fence body.
 * Accepts either a JSON object `{"url":"http://localhost:5173","label":"summit.local"}`
 * or a plain URL on its own line.
 */
export function parsePreviewFence(code) {
    const trimmed = String(code || '').trim();
    if (!trimmed) return { error: 'Empty preview block.' };

    if (trimmed.startsWith('{')) {
        let parsed;
        try {
            parsed = JSON.parse(trimmed);
        } catch {
            return { error: 'Invalid JSON in preview block.' };
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { error: 'Preview spec must be a JSON object.' };
        }
        const target = normalizePreviewTarget(parsed.url || '', {
            port: parsed.port || 0,
            label: parsed.label || parsed.title || '',
        });
        if (target.error) return { error: target.error };
        return { preview: target };
    }

    const firstLine = trimmed.split('\n')[0].trim();
    const target = normalizePreviewTarget(firstLine);
    if (target.error) return { error: target.error };
    return { preview: target };
}

/** Whether framing this URL would embed the current Acestes Electron window inside itself. */
export function isSelfWindowOrigin(url) {
    try {
        if (typeof window === 'undefined' || !window.location?.origin) return false;
        if (!window.location.origin.startsWith('http://') && !window.location.origin.startsWith('https://')) {
            return false;
        }
        return new URL(url).origin === window.location.origin;
    } catch {
        return false;
    }
}
