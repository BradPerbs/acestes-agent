const http = require('http');
const https = require('https');

/**
 * Live app previews embedded in the chat transcript.
 *
 * Only local development servers (localhost, 127.0.0.1, [::1], *.localhost,
 * *.local) and Spaceyard reverse-proxy preview URLs (*.spaceyard.dev) are
 * permitted. Arbitrary internet origins are refused so untrusted text can
 * never frame third-party sites inside the app.
 */

const MAX_LABEL_LENGTH = 80;
const DEFAULT_PROBE_TIMEOUT_MS = 1500;

/** Hostnames allowed in an embedded app preview iframe. */
function isAllowedPreviewHost(hostname) {
    const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (host.endsWith('.localhost') && host.length > '.localhost'.length) return true;
    if (host.endsWith('.local') && host.length > '.local'.length) return true;
    if (host === 'console.spaceyard.dev') return true;
    if (host.endsWith('.spaceyard.dev') && host.length > '.spaceyard.dev'.length) return true;
    return false;
}

/** Whether this URL targets a local dev server rather than a remote Spaceyard host. */
function isLocalPreviewHost(hostname) {
    const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    return host === 'localhost'
        || host === '127.0.0.1'
        || host === '::1'
        || host.endsWith('.localhost')
        || host.endsWith('.local');
}

/** Validate a URL string against the preview allowlist. */
function isAllowedPreviewUrl(raw) {
    try {
        const parsed = new URL(String(raw || '').trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        return isAllowedPreviewHost(parsed.hostname);
    } catch {
        return false;
    }
}

/** Clean a custom label or fall back to the URL's host. */
function cleanLabel(label, parsed) {
    const text = String(label || '').replace(/[\r\n\t]+/g, ' ').trim();
    if (text) return text.slice(0, MAX_LABEL_LENGTH);
    return parsed.host || parsed.hostname || parsed.href;
}

/**
 * Normalise a URL or bare port into a validated preview target.
 *
 * Accepts:
 * - "http://localhost:5173" / "http://127.0.0.1:3000/dashboard"
 * - "https://5173-abc.spaceyard.dev"
 * - "localhost:5173" / "summit.local" / "0.0.0.0:8000"
 * - port: 5173
 */
function normalizePreviewUrl(rawUrl, { port = 0, label = '' } = {}) {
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

    if (!candidate) {
        return { error: 'Provide a local URL (such as http://localhost:5173), a Spaceyard preview URL, or a port number.' };
    }

    let parsed;
    try {
        parsed = new URL(candidate);
    } catch {
        return { error: `Not a valid preview URL: "${rawUrl}".` };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { error: `Cannot preview ${parsed.protocol.replace(':', '')} URLs. Use http:// or https://.` };
    }

    // Servers bound to all interfaces print 0.0.0.0 or [::]; rewrite to
    // localhost so Chromium can connect to them on every platform.
    const bareHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (bareHost === '0.0.0.0' || bareHost === '::') {
        parsed.hostname = 'localhost';
    }

    if (!isAllowedPreviewHost(parsed.hostname)) {
        return {
            error: `Previewing "${parsed.hostname}" is not allowed. Only local addresses (localhost, 127.0.0.1, *.local) and Spaceyard preview URLs (*.spaceyard.dev) can be embedded in chat.`,
        };
    }

    // Strip embedded credentials if any were ever passed.
    parsed.username = '';
    parsed.password = '';

    const normalizedPort = parsed.port
        ? Number(parsed.port)
        : (parsed.protocol === 'https:' ? 443 : 80);

    return {
        url: parsed.href,
        origin: parsed.origin,
        host: parsed.host,
        hostname: parsed.hostname,
        port: normalizedPort,
        local: isLocalPreviewHost(parsed.hostname),
        label: cleanLabel(label, parsed),
    };
}

/** One lightweight HTTP(S) header probe against an allowed preview URL. */
function probeOnce(url, timeoutMs = DEFAULT_PROBE_TIMEOUT_MS) {
    return new Promise((resolve) => {
        let parsed;
        try {
            parsed = new URL(url);
        } catch {
            resolve({ ok: false, error: 'Invalid URL' });
            return;
        }
        if (!isAllowedPreviewHost(parsed.hostname)) {
            resolve({ ok: false, error: 'Host not allowed for preview' });
            return;
        }

        const transport = parsed.protocol === 'https:' ? https : http;
        let settled = false;
        const done = (result) => {
            if (settled) return;
            settled = true;
            resolve(result);
        };

        const req = transport.request(
            {
                protocol: parsed.protocol,
                hostname: parsed.hostname,
                port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
                path: `${parsed.pathname || '/'}${parsed.search || ''}`,
                method: 'GET',
                headers: {
                    Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
                    'User-Agent': 'Acestes-Preview/1.0',
                },
                timeout: timeoutMs,
                rejectUnauthorized: !isLocalPreviewHost(parsed.hostname),
            },
            (res) => {
                const statusCode = res.statusCode || 0;
                const contentType = String(res.headers['content-type'] || '').toLowerCase();
                const location = String(res.headers.location || '');
                const isHtml = contentType.includes('text/html')
                    || contentType.includes('application/xhtml')
                    || (statusCode >= 300 && statusCode < 400 && Boolean(location));

                // Peek briefly at the first chunk so we can read <title> (and
                // avoid framing Acestes's own unpackaged Vite window).
                let head = '';
                let finished = false;
                const finish = () => {
                    if (finished) return;
                    finished = true;
                    try { res.destroy(); } catch { /* ignore */ }
                    const titleMatch = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                    const pageTitle = titleMatch
                        ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LENGTH)
                        : '';
                    done({
                        ok: statusCode >= 200 && statusCode < 500,
                        statusCode,
                        contentType,
                        isHtml: isHtml || /<!doctype\s+html|<html\b/i.test(head),
                        pageTitle,
                    });
                };

                res.on('data', (chunk) => {
                    head += chunk.toString('utf8');
                    if (head.length >= 4096) finish();
                });
                res.on('end', finish);
                res.on('close', finish);
                res.on('error', finish);
            },
        );

        req.on('timeout', () => {
            req.destroy(new Error('Timed out'));
            done({ ok: false, error: 'Timed out waiting for server' });
        });
        req.on('error', (err) => {
            done({ ok: false, error: err?.code || err?.message || 'Could not connect' });
        });
        req.end();
    });
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Check whether an allowed preview URL is reachable right now, with optional
 * short retries for a dev server that just finished launching.
 */
async function probePreviewUrl(rawUrl, { timeoutMs = DEFAULT_PROBE_TIMEOUT_MS, retries = 0, retryDelayMs = 450 } = {}) {
    const normalized = normalizePreviewUrl(rawUrl);
    if (normalized.error) return { ok: false, error: normalized.error };

    let last = await probeOnce(normalized.url, timeoutMs);
    for (let attempt = 0; attempt < retries && !last.ok; attempt += 1) {
        await sleep(retryDelayMs);
        last = await probeOnce(normalized.url, timeoutMs);
    }
    return {
        ...last,
        url: normalized.url,
        host: normalized.host,
        label: normalized.label,
    };
}

/** Match local dev server URLs and Spaceyard preview URLs inside text or terminal logs. */
const PREVIEW_URL_RE = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:local|localhost|spaceyard\.dev))(?::\d{1,5})?(?:\/[^\s"'`<>)\]]*)?/gi;
const URL_TAIL_RE = /[.,;:!?'")\]]+$/;

/** Extract deduplicated, normalised preview URLs from tool output or prose. */
function extractPreviewUrls(text) {
    const source = String(text || '');
    if (!source) return [];
    const seen = new Set();
    const out = [];
    let match;
    PREVIEW_URL_RE.lastIndex = 0;
    while ((match = PREVIEW_URL_RE.exec(source)) !== null) {
        const raw = match[0].replace(URL_TAIL_RE, '');
        const normalized = normalizePreviewUrl(raw);
        if (normalized.error) continue;
        if (seen.has(normalized.url)) continue;
        seen.add(normalized.url);
        out.push(normalized);
    }
    return out;
}

/**
 * Strip X-Frame-Options and CSP frame-ancestors from sub-frame responses
 * coming from local dev servers so frameworks like Django, Rails, Helmet or
 * Next.js render cleanly inside the chat preview iframe.
 */
function stripLocalFrameHeaders(headers) {
    if (!headers || typeof headers !== 'object') return headers;
    const next = {};
    for (const [key, value] of Object.entries(headers)) {
        const lower = key.toLowerCase();
        if (lower === 'x-frame-options') continue;
        if (lower === 'content-security-policy' && Array.isArray(value)) {
            const rewritten = value
                .map(entry => String(entry || '')
                    .split(';')
                    .map(part => part.trim())
                    .filter(part => part && !/^frame-ancestors\b/i.test(part))
                    .join('; '))
                .filter(Boolean);
            if (rewritten.length > 0) next[key] = rewritten;
            continue;
        }
        next[key] = value;
    }
    return next;
}

module.exports = {
    isAllowedPreviewHost,
    isLocalPreviewHost,
    isAllowedPreviewUrl,
    normalizePreviewUrl,
    probePreviewUrl,
    extractPreviewUrls,
    stripLocalFrameHeaders,
};
