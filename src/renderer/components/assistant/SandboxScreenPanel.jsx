import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
    Alert02Icon,
    ArrowDownDoubleIcon,
    ArrowLeft01Icon,
    ArrowRight01Icon,
    ArrowRightDoubleIcon,
    Cancel01Icon,
    ComputerIcon,
    Copy01Icon,
    Delete02Icon,
    Download04Icon,
    File01Icon,
    FileAddIcon,
    FloppyDiskIcon,
    Folder01Icon,
    FolderAddIcon,
    Globe02Icon,
    LinkSquare02Icon,
    Loading03Icon,
    PlusSignIcon,
    Refresh01Icon,
    Tick01Icon,
    Upload04Icon,
    ViewIcon,
    ViewOffIcon,
} from 'hugeicons-react';
import { OsIcon } from '../../lib/os-icons';
import Tooltip from '../ui/Tooltip';
import { HAIRLINE, HeaderButton } from './AssistantConversation';
import { PANE_HEADER_HEIGHT } from '../../lib/layout';
import { useT } from '../../i18n';

/**
 * Live workspace for Spaceyard cloud sandboxes, sliding in beside a conversation:
 * - Desktop: Spaceyard Stream API (`POST /v1/sandboxes/{uuid}/stream`) VNC embed
 * - Preview: Spaceyard Port Reverse Proxy (`GET/POST/DELETE /v1/sandboxes/{uuid}/ports`)
 * - Files:   Spaceyard Native Files API (`GET/PUT/POST/DELETE /v1/sandboxes/{uuid}/files`)
 */

/** Cached embed URLs so switching tabs or hiding/showing the drawer reconnects without extra calls. */
const streamCache = new Map(); // `${uuid}:${viewOnly ? 'ro' : 'rw'}` -> { embedUrl, expiresAtMs, watchUrl }

/** Refresh a live embed token this long before Spaceyard expires it. */
const REFRESH_LEAD_MS = 120_000;
const QUICK_PORTS = [3000, 5173, 8000, 8080, 4321];
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|ico|bmp)$/i;

/** Infer a distro icon key from Spaceyard's image name (e.g. "Ubuntu 24.04 desktop"). */
function distroFromImage(image) {
    const text = String(image || '').toLowerCase();
    for (const key of ['ubuntu', 'debian', 'fedora', 'centos', 'rocky', 'alma', 'arch', 'alpine', 'kali', 'mint', 'opensuse', 'suse', 'manjaro', 'nixos', 'gentoo']) {
        if (text.includes(key)) return key;
    }
    return '';
}

/** A compact tab label: drops the auto-generated "Acestes: " prefix when Spaceyard named it. */
function displayName(sandbox) {
    const raw = String(sandbox?.name || '').trim();
    const cleaned = raw.replace(/^Acestes:\s*/i, '').trim();
    return cleaned || String(sandbox?.uuid || '').slice(0, 8);
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function shortHost(url) {
    try {
        return new URL(url).host;
    } catch {
        return url;
    }
}

function joinSandboxPath(dir, name, isWindows) {
    const clean = String(name || '').trim().replace(/^[/\\]+|[/\\]+$/g, '');
    if (!clean) return dir;
    if (isWindows) {
        return `${String(dir || 'C:\\').replace(/\\+$/, '')}\\${clean}`;
    }
    const base = dir === '/' ? '' : String(dir || '').replace(/\/+$/, '');
    return `${base}/${clean}`;
}

function parentSandboxPath(current, isWindows) {
    if (isWindows) {
        const trimmed = String(current || 'C:\\').replace(/\\+$/, '');
        const idx = trimmed.lastIndexOf('\\');
        if (idx <= 2) return `${trimmed.slice(0, 2) || 'C:'}\\`;
        return trimmed.slice(0, idx);
    }
    const trimmed = String(current || '/').replace(/\/+$/, '');
    if (!trimmed || trimmed === '/') return '/';
    const idx = trimmed.lastIndexOf('/');
    return idx <= 0 ? '/' : trimmed.slice(0, idx);
}

function pathCrumbs(current, isWindows) {
    if (isWindows) {
        const parts = String(current || 'C:\\').split('\\').filter(Boolean);
        if (parts.length === 0) return [{ label: 'C:\\', path: 'C:\\' }];
        const out = [];
        let acc = '';
        for (let i = 0; i < parts.length; i += 1) {
            acc = i === 0 ? `${parts[0]}\\` : `${acc.replace(/\\$/, '')}\\${parts[i]}`;
            out.push({ label: i === 0 ? `${parts[0]}\\` : parts[i], path: acc });
        }
        return out;
    }
    const parts = String(current || '/').split('/').filter(Boolean);
    const out = [{ label: '/', path: '/' }];
    let acc = '';
    for (const part of parts) {
        acc += `/${part}`;
        out.push({ label: part, path: acc });
    }
    return out;
}

function mimeFromName(filePath) {
    const lower = String(filePath || '').toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    return 'application/octet-stream';
}

function base64ToUint8(base64) {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.onload = () => {
            const result = String(reader.result || '');
            const comma = result.indexOf(',');
            resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.readAsDataURL(file);
    });
}

/** A crisp 2x2 grid glyph for watching multiple sandbox screens side by side. */
function GridGlyph({ size = 15 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="2" y="2" width="4.75" height="4.75" rx="1.2" />
            <rect x="9.25" y="2" width="4.75" height="4.75" rx="1.2" />
            <rect x="2" y="9.25" width="4.75" height="4.75" rx="1.2" />
            <rect x="9.25" y="9.25" width="4.75" height="4.75" rx="1.2" />
        </svg>
    );
}

/** A nudge along the tab strip, shown only when tabs extend past that end. */
function StripArrow({ direction, label, onClick }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className="shrink-0 w-6 h-7 flex items-center justify-center rounded-lg transition-colors outline-none
                text-gray-500 dark:text-gray-400 hover:bg-gray-100 hover:text-gray-900
                dark:hover:bg-surface-control dark:hover:text-white"
        >
            {direction < 0
                ? <ArrowLeft01Icon size={14} strokeWidth={2} />
                : <ArrowRight01Icon size={14} strokeWidth={2} />}
        </button>
    );
}

/** Small live indicator dot on a sandbox tab. */
function StatusDot({ status, primary }) {
    const starting = status === 'creating' || status === 'starting';
    if (starting) {
        return <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />;
    }
    return (
        <span
            className={`shrink-0 w-1.5 h-1.5 rounded-full ${primary ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500/75'}`}
            aria-hidden="true"
        />
    );
}

/** One sandbox tab in the drawer's top strip. */
function SandboxTab({ sandbox, label, ordinal = 1, active, onSelect }) {
    const t = useT();
    const ref = useRef(null);
    const distro = useMemo(() => distroFromImage(sandbox.image), [sandbox.image]);

    useEffect(() => {
        if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [active]);

    const tooltip = [
        ordinal > 1 ? `${label} ${ordinal}` : label,
        sandbox.image || (sandbox.os === 'windows' ? 'Windows' : 'Linux'),
        sandbox.fromSubagent && sandbox.sourceTitle
            ? t('assistant.sandboxFromSubagent', { title: sandbox.sourceTitle })
            : '',
    ].filter(Boolean).join('\n');

    return (
        <button
            ref={ref}
            type="button"
            role="tab"
            aria-selected={active}
            title={tooltip}
            onClick={onSelect}
            className={`local-term-tab min-w-[6.5rem] max-w-[14rem] h-7 px-2 flex items-center gap-1.5 rounded-lg text-xs
                transition-colors outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25 ${
                active
                    ? 'bg-gray-100 text-gray-900 dark:bg-surface-control dark:text-white'
                    : 'text-gray-500 dark:text-neutral-400 hover:bg-gray-100/70 hover:text-gray-900 dark:hover:bg-surface-control/60 dark:hover:text-white'
            }`}
            style={{ flex: '0 1 auto' }}
        >
            <OsIcon os={sandbox.os} distro={distro} className="w-3.5 h-3.5 shrink-0" />
            <span className="min-w-0 font-medium whitespace-nowrap truncate">{label}</span>
            {ordinal > 1 && (
                <span className="shrink-0 min-w-[1rem] h-4 px-1 rounded-md text-[10px] leading-4 font-semibold text-center
                    bg-gray-200/80 text-gray-600 dark:bg-white/10 dark:text-neutral-300"
                >
                    {ordinal}
                </span>
            )}
            <StatusDot status={sandbox.status} primary={sandbox.primary} />
        </button>
    );
}

/**
 * Live Preview pane for Spaceyard exposed ports (HTTPS + WebSocket reverse proxy).
 */
const SandboxPreviewPane = memo(function SandboxPreviewPane({ sandbox, agentId, resizing }) {
    const reactivePorts = useMemo(
        () => (Array.isArray(sandbox?.exposedPorts) ? sandbox.exposedPorts : []),
        [sandbox?.exposedPorts],
    );
    const [ports, setPorts] = useState(reactivePorts);
    const [selectedPort, setSelectedPort] = useState(null);
    const [portInput, setPortInput] = useState('5173');
    const [showAdd, setShowAdd] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [exposing, setExposing] = useState(false);
    const [revokingPort, setRevokingPort] = useState(null);
    const [reloadSeq, setReloadSeq] = useState(0);
    const [copiedUrl, setCopiedUrl] = useState('');

    useEffect(() => {
        setPorts(reactivePorts);
    }, [reactivePorts]);

    const refresh = useCallback(async () => {
        if (!sandbox?.uuid || sandbox.status !== 'running' || !window.api.spaceyard?.listPorts) return;
        setSyncing(true);
        try {
            const res = await window.api.spaceyard.listPorts(sandbox.uuid, agentId);
            if (res?.ok && Array.isArray(res.ports)) setPorts(res.ports);
            else if (Array.isArray(res)) setPorts(res);
        } catch {
            // Keep cached ports.
        } finally {
            setSyncing(false);
        }
    }, [sandbox?.uuid, sandbox?.status, agentId]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (ports.length === 0) {
            setSelectedPort(null);
            return;
        }
        setSelectedPort((prev) => (prev && ports.some(p => p.port === prev) ? prev : ports[0].port));
    }, [ports]);

    const active = ports.find(p => p.port === selectedPort) || ports[0] || null;

    const handleExpose = async (raw) => {
        const port = Math.round(Number(raw));
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            toast.error('Enter a valid port number (1 to 65535).');
            return;
        }
        if (!sandbox?.uuid || !window.api.spaceyard?.exposePort) return;
        setExposing(true);
        try {
            const res = await window.api.spaceyard.exposePort(sandbox.uuid, port, { ttl: 3600, agentId });
            if (res?.ok === false) {
                toast.error(res.error || `Could not expose port ${port}.`);
                return;
            }
            const entry = { port: res.port, url: res.url, token: res.token, expiresAt: res.expiresAt };
            setPorts((prev) => {
                const next = prev.filter(p => p.port !== entry.port);
                next.push(entry);
                next.sort((a, b) => a.port - b.port);
                return next;
            });
            setSelectedPort(entry.port);
            setShowAdd(false);
            setReloadSeq(n => n + 1);
            toast.success(`Port ${entry.port} is live.`);
        } catch (err) {
            toast.error(err?.message || `Could not expose port ${port}.`);
        } finally {
            setExposing(false);
        }
    };

    const handleRevoke = async (port) => {
        if (!sandbox?.uuid || !window.api.spaceyard?.revokePort) return;
        setRevokingPort(port);
        try {
            const res = await window.api.spaceyard.revokePort(sandbox.uuid, port, agentId);
            if (res?.ok === false) {
                toast.error(res.error || `Could not revoke port ${port}.`);
                return;
            }
            setPorts(prev => prev.filter(p => p.port !== port));
            toast.success(`Revoked port ${port}.`);
        } catch (err) {
            toast.error(err?.message || `Could not revoke port ${port}.`);
        } finally {
            setRevokingPort(null);
        }
    };

    const handleCopy = async (url) => {
        try {
            await navigator.clipboard.writeText(url);
            setCopiedUrl(url);
            setTimeout(() => setCopiedUrl(prev => (prev === url ? '' : prev)), 1500);
            toast.success('Preview URL copied.');
        } catch {
            try {
                await window.api.clipboard?.writeText?.(url);
                setCopiedUrl(url);
                setTimeout(() => setCopiedUrl(prev => (prev === url ? '' : prev)), 1500);
                toast.success('Preview URL copied.');
            } catch {
                toast.error('Could not copy URL.');
            }
        }
    };

    if (sandbox?.status === 'creating' || sandbox?.status === 'starting') {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-6 text-center bg-white dark:bg-surface-base">
                <Loading03Icon size={18} strokeWidth={2} className="animate-spin text-amber-400" />
                <p className="text-xs font-medium text-gray-800 dark:text-neutral-200">Sandbox is starting...</p>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 flex flex-col bg-[#f4f5f7] dark:bg-surface-control/75">
            <div className="shrink-0 px-3 py-2 flex items-center gap-1.5 flex-wrap border-b border-black/[0.05] dark:border-white/[0.06]">
                {ports.map((entry) => {
                    const isSelected = active?.port === entry.port;
                    return (
                        <div
                            key={entry.port}
                            className={`inline-flex items-center rounded-full text-xs transition-colors ${
                                isSelected
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-black/[0.05] dark:bg-surface-raised/80 text-gray-600 dark:text-neutral-300'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => setSelectedPort(entry.port)}
                                className="h-7 px-2 inline-flex items-center gap-1.5 font-medium outline-none"
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                <span className="tabular-nums">:{entry.port}</span>
                            </button>
                            <button
                                type="button"
                                aria-label={`Revoke port ${entry.port}`}
                                title={`Revoke port ${entry.port}`}
                                disabled={revokingPort === entry.port}
                                onClick={() => void handleRevoke(entry.port)}
                                className="h-7 w-6 inline-flex items-center justify-center rounded-r-lg text-gray-400 hover:text-red-500 hover:bg-black/5 dark:hover:bg-white/5 transition-colors outline-none"
                            >
                                {revokingPort === entry.port
                                    ? <Loading03Icon size={12} strokeWidth={2} className="animate-spin" />
                                    : <Cancel01Icon size={12} strokeWidth={2} />}
                            </button>
                        </div>
                    );
                })}

                <button
                    type="button"
                    onClick={() => setShowAdd(v => !v)}
                    className="h-7 px-2 rounded-lg border border-dashed border-gray-300 dark:border-white/15 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-surface-control inline-flex items-center gap-1 transition-colors outline-none"
                >
                    <PlusSignIcon size={13} strokeWidth={2} />
                    <span>Expose port</span>
                </button>

                <button
                    type="button"
                    onClick={() => void refresh()}
                    disabled={syncing}
                    title="Refresh exposed ports"
                    aria-label="Refresh exposed ports"
                    className="ml-auto h-7 w-7 rounded-lg inline-flex items-center justify-center text-gray-500 dark:text-neutral-400 hover:bg-gray-100 dark:hover:bg-surface-control hover:text-gray-900 dark:hover:text-white transition-colors outline-none"
                >
                    <Refresh01Icon size={14} strokeWidth={1.75} className={syncing ? 'animate-spin' : ''} />
                </button>
            </div>

            {showAdd && (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void handleExpose(portInput);
                    }}
                    className={`shrink-0 px-3 py-2 flex flex-wrap items-center gap-2 border-b ${HAIRLINE} bg-gray-50 dark:bg-surface-raised`}
                >
                    <input
                        type="number"
                        min={1}
                        max={65535}
                        value={portInput}
                        onChange={(e) => setPortInput(e.target.value)}
                        placeholder="5173"
                        className="h-7 w-24 px-2.5 rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-surface-base text-xs text-gray-900 dark:text-white outline-none tabular-nums"
                    />
                    <button
                        type="submit"
                        disabled={exposing}
                        className="h-7 px-3 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-black text-xs font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1"
                    >
                        {exposing && <Loading03Icon size={12} strokeWidth={2} className="animate-spin" />}
                        <span>Expose</span>
                    </button>
                    <div className="flex items-center gap-1 flex-wrap">
                        {QUICK_PORTS.map((p) => (
                            <button
                                key={p}
                                type="button"
                                disabled={exposing}
                                onClick={() => void handleExpose(p)}
                                className="h-6 px-2 rounded-md text-[11px] font-medium bg-gray-200/70 dark:bg-white/[0.06] text-gray-700 dark:text-neutral-300 hover:bg-gray-300/70 dark:hover:bg-white/10 transition-colors tabular-nums"
                            >
                                :{p}
                            </button>
                        ))}
                    </div>
                </form>
            )}

            {active ? (
                <>
                    <div className={`shrink-0 px-2.5 py-1.5 flex items-center gap-1.5 border-b ${HAIRLINE} bg-white dark:bg-surface-raised/40`}>
                        <button
                            type="button"
                            onClick={() => setReloadSeq(n => n + 1)}
                            title="Reload preview"
                            aria-label="Reload preview"
                            className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center text-gray-500 dark:text-neutral-400 hover:bg-gray-100 dark:hover:bg-surface-control hover:text-gray-900 dark:hover:text-white transition-colors"
                        >
                            <Refresh01Icon size={14} strokeWidth={1.75} />
                        </button>
                        <div className="min-w-0 flex-1 h-7 px-2.5 rounded-lg bg-gray-100 dark:bg-surface-control/70 flex items-center gap-1.5 text-[11px] text-gray-700 dark:text-neutral-300">
                            <Globe02Icon size={12} strokeWidth={1.75} className="text-emerald-500 shrink-0" />
                            <span className="truncate">{shortHost(active.url)}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => void handleCopy(active.url)}
                            title="Copy preview URL"
                            aria-label="Copy preview URL"
                            className="h-7 px-2 shrink-0 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 text-gray-600 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-surface-control transition-colors"
                        >
                            {copiedUrl === active.url
                                ? <Tick01Icon size={13} strokeWidth={2} className="text-emerald-500" />
                                : <Copy01Icon size={13} strokeWidth={1.75} />}
                            <span>{copiedUrl === active.url ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => window.api.links?.open?.(active.url)}
                            title="Open in browser"
                            className="h-7 px-2 shrink-0 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 bg-gray-900 dark:bg-white text-white dark:text-black hover:opacity-90 transition-opacity"
                        >
                            <LinkSquare02Icon size={13} strokeWidth={1.75} />
                            <span>Open</span>
                        </button>
                    </div>
                    <div className="relative flex-1 min-h-0 bg-white">
                        <iframe
                            key={`${active.url}:${reloadSeq}`}
                            src={active.url}
                            title={`Preview port ${active.port}`}
                            allow="clipboard-read; clipboard-write"
                            className={`w-full h-full border-0 bg-white ${resizing ? 'pointer-events-none' : ''}`}
                        />
                    </div>
                </>
            ) : (
                <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col items-center justify-center text-center gap-4">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                        <Globe02Icon size={20} strokeWidth={1.75} />
                    </div>
                    <div className="space-y-1 max-w-sm">
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                            No live previews exposed yet
                        </h3>
                        <p className="text-xs leading-relaxed text-gray-500 dark:text-neutral-400">
                            Start a dev server such as npm run dev in this sandbox and expose its port for an instant HTTPS preview here.
                        </p>
                    </div>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            void handleExpose(portInput);
                        }}
                        className="flex items-center gap-2"
                    >
                        <input
                            type="number"
                            min={1}
                            max={65535}
                            value={portInput}
                            onChange={(e) => setPortInput(e.target.value)}
                            placeholder="5173"
                            aria-label="Port number"
                            className="h-8 w-24 px-2.5 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-surface-raised text-xs text-gray-900 dark:text-white outline-none tabular-nums"
                        />
                        <button
                            type="submit"
                            disabled={exposing}
                            className="h-8 px-3.5 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-black text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                            {exposing && <Loading03Icon size={13} strokeWidth={2} className="animate-spin" />}
                            <span>Expose port</span>
                        </button>
                    </form>
                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {QUICK_PORTS.map((p) => (
                            <button
                                key={p}
                                type="button"
                                disabled={exposing}
                                onClick={() => void handleExpose(p)}
                                className="h-7 px-2.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-surface-control text-gray-700 dark:text-neutral-300 hover:bg-gray-200 dark:hover:bg-surface-hover transition-colors tabular-nums"
                            >
                                Expose :{p}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
});

/**
 * Native Spaceyard Files explorer and inline text/code editor.
 */
const SandboxFilesPane = memo(function SandboxFilesPane({ sandbox, agentId }) {
    const isWindows = sandbox?.os === 'windows';
    const defaultRoot = isWindows ? 'C:\\' : '/';

    const [currentPath, setCurrentPath] = useState(defaultRoot);
    const [entries, setEntries] = useState([]);
    const [truncated, setTruncated] = useState(false);
    const [loadingList, setLoadingList] = useState(false);
    const [listError, setListError] = useState('');

    const [openFile, setOpenFile] = useState(null);
    const [loadingFile, setLoadingFile] = useState(false);
    const [savingFile, setSavingFile] = useState(false);

    const [creatingKind, setCreatingKind] = useState(null);
    const [newName, setNewName] = useState('');
    const [uploading, setUploading] = useState(false);
    const uploadInputRef = useRef(null);

    const sortEntries = (list) => [...(Array.isArray(list) ? list : [])].sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return String(a.name || '').localeCompare(String(b.name || ''));
    });

    const loadDirectory = useCallback(async (targetPath) => {
        if (!sandbox?.uuid || sandbox.status !== 'running' || !window.api.spaceyard?.listFiles) return;
        setLoadingList(true);
        setListError('');
        try {
            const res = await window.api.spaceyard.listFiles(sandbox.uuid, targetPath, agentId);
            if (res?.ok === false) {
                setListError(res.error || 'Could not list directory.');
                return;
            }
            setCurrentPath(res?.path || targetPath || defaultRoot);
            setEntries(sortEntries(res?.entries));
            setTruncated(Boolean(res?.truncated));
        } catch (err) {
            setListError(err?.message || 'Could not list directory.');
        } finally {
            setLoadingList(false);
        }
    }, [sandbox?.uuid, sandbox?.status, agentId, defaultRoot]);

    const initializedUuidRef = useRef('');
    useEffect(() => {
        if (!sandbox?.uuid || sandbox.status !== 'running' || !window.api.spaceyard?.listFiles) return;
        if (initializedUuidRef.current === sandbox.uuid) return;
        initializedUuidRef.current = sandbox.uuid;
        setOpenFile(null);
        if (!isWindows) {
            window.api.spaceyard.listFiles(sandbox.uuid, '/workspace', agentId)
                .then((res) => {
                    if (res?.ok === false) return loadDirectory('/');
                    setCurrentPath(res?.path || '/workspace');
                    setEntries(sortEntries(res?.entries));
                    setTruncated(Boolean(res?.truncated));
                    return undefined;
                })
                .catch(() => void loadDirectory('/'));
        } else {
            void loadDirectory('C:\\');
        }
    }, [sandbox?.uuid, sandbox?.status, isWindows, agentId, loadDirectory]);

    const handleOpenEntry = async (entry) => {
        if (entry.type === 'directory') {
            await loadDirectory(entry.path);
            return;
        }
        if (!sandbox?.uuid || !window.api.spaceyard?.readFile) return;
        setLoadingFile(true);
        try {
            const res = await window.api.spaceyard.readFile(sandbox.uuid, entry.path, { agentId });
            if (res?.ok === false) {
                toast.error(res.error || `Could not open ${entry.name}.`);
                return;
            }
            setOpenFile({
                path: res.path || entry.path,
                bytes: Number(res.bytes || 0),
                encoding: res.encoding || 'utf8',
                content: res.content || '',
                draft: res.content || '',
                dirty: false,
            });
        } catch (err) {
            toast.error(err?.message || `Could not open ${entry.name}.`);
        } finally {
            setLoadingFile(false);
        }
    };

    const handleSaveFile = async () => {
        if (!openFile || !sandbox?.uuid || openFile.encoding !== 'utf8' || !window.api.spaceyard?.writeFile) return;
        setSavingFile(true);
        try {
            const res = await window.api.spaceyard.writeFile(sandbox.uuid, openFile.path, openFile.draft, {
                encoding: 'utf8',
                agentId,
            });
            if (res?.ok === false) {
                toast.error(res.error || 'Could not save file.');
                return;
            }
            setOpenFile((prev) => (prev ? { ...prev, bytes: Number(res?.bytes || prev.bytes), content: prev.draft, dirty: false } : null));
            toast.success('File saved.');
            void loadDirectory(currentPath);
        } catch (err) {
            toast.error(err?.message || 'Could not save file.');
        } finally {
            setSavingFile(false);
        }
    };

    const handleDownloadOpenFile = () => {
        if (!openFile) return;
        const blob = openFile.encoding === 'base64'
            ? new Blob([base64ToUint8(openFile.content)], { type: mimeFromName(openFile.path) })
            : new Blob([openFile.draft], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = openFile.path.split(/[/\\]/).pop() || 'file';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        const trimmed = newName.trim();
        if (!trimmed || !sandbox?.uuid || !creatingKind) return;
        const dest = joinSandboxPath(currentPath, trimmed, isWindows);
        try {
            if (creatingKind === 'folder') {
                const res = await window.api.spaceyard?.mkdir?.(sandbox.uuid, dest, agentId);
                if (res?.ok === false) {
                    toast.error(res.error || 'Could not create folder.');
                    return;
                }
                toast.success(`Created folder ${trimmed}.`);
            } else {
                const res = await window.api.spaceyard?.writeFile?.(sandbox.uuid, dest, '', { encoding: 'utf8', agentId });
                if (res?.ok === false) {
                    toast.error(res.error || 'Could not create file.');
                    return;
                }
                toast.success(`Created ${trimmed}.`);
                setOpenFile({ path: dest, bytes: 0, encoding: 'utf8', content: '', draft: '', dirty: false });
            }
            setCreatingKind(null);
            setNewName('');
            await loadDirectory(currentPath);
        } catch (err) {
            toast.error(err?.message || 'Could not create item.');
        }
    };

    const handleUploadFiles = async (fileList) => {
        if (!fileList || fileList.length === 0 || !sandbox?.uuid || !window.api.spaceyard?.writeFile) return;
        setUploading(true);
        let okCount = 0;
        try {
            for (const file of Array.from(fileList)) {
                if (file.size > 10 * 1024 * 1024) {
                    toast.error(`${file.name} exceeds the 10 MB Spaceyard file limit.`);
                    continue;
                }
                const b64 = await fileToBase64(file);
                const dest = joinSandboxPath(currentPath, file.name, isWindows);
                const res = await window.api.spaceyard.writeFile(sandbox.uuid, dest, b64, { encoding: 'base64', agentId });
                if (res?.ok === false) {
                    toast.error(res.error || `Failed to upload ${file.name}.`);
                    continue;
                }
                okCount += 1;
            }
            if (okCount > 0) {
                toast.success(`Uploaded ${okCount} ${okCount === 1 ? 'file' : 'files'}.`);
                await loadDirectory(currentPath);
            }
        } catch (err) {
            toast.error(err?.message || 'Upload failed.');
        } finally {
            setUploading(false);
            if (uploadInputRef.current) uploadInputRef.current.value = '';
        }
    };

    const handleDeleteEntry = async (entry) => {
        if (!sandbox?.uuid || !window.api.spaceyard?.deleteFile) return;
        const confirmed = window.confirm(
            entry.type === 'directory'
                ? `Delete folder "${entry.name}" and all of its contents?`
                : `Delete "${entry.name}"?`,
        );
        if (!confirmed) return;
        try {
            const res = await window.api.spaceyard.deleteFile(sandbox.uuid, entry.path, {
                recursive: entry.type === 'directory',
                agentId,
            });
            if (res?.ok === false) {
                toast.error(res.error || `Could not delete ${entry.name}.`);
                return;
            }
            if (openFile?.path === entry.path) setOpenFile(null);
            toast.success(`Deleted ${entry.name}.`);
            await loadDirectory(currentPath);
        } catch (err) {
            toast.error(err?.message || `Could not delete ${entry.name}.`);
        }
    };

    if (sandbox?.status === 'creating' || sandbox?.status === 'starting') {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-6 text-center bg-white dark:bg-surface-base">
                <Loading03Icon size={18} strokeWidth={2} className="animate-spin text-amber-400" />
                <p className="text-xs font-medium text-gray-800 dark:text-neutral-200">Sandbox is starting...</p>
            </div>
        );
    }

    if (openFile) {
        const isImage = openFile.encoding === 'base64' && IMAGE_EXT_RE.test(openFile.path);
        const fileName = openFile.path.split(/[/\\]/).pop() || openFile.path;
        return (
            <div className="absolute inset-0 flex flex-col bg-white dark:bg-surface-base">
                <div className={`shrink-0 px-2.5 py-1.5 flex items-center gap-1.5 border-b ${HAIRLINE} bg-gray-50/70 dark:bg-surface-raised/60`}>
                    <button
                        type="button"
                        onClick={() => setOpenFile(null)}
                        className="h-7 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1 text-gray-700 dark:text-neutral-200 hover:bg-gray-200/70 dark:hover:bg-surface-control transition-colors"
                    >
                        <ArrowLeft01Icon size={14} strokeWidth={2} />
                        <span>Files</span>
                    </button>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                            <span className="truncate">{fileName}</span>
                            {openFile.dirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />}
                        </div>
                        <div className="truncate text-[10px] text-gray-500 dark:text-neutral-400">
                            {openFile.path} · {formatBytes(openFile.bytes)}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleDownloadOpenFile}
                        title="Download file"
                        aria-label="Download file"
                        className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center text-gray-600 dark:text-neutral-300 hover:bg-gray-200/70 dark:hover:bg-surface-control transition-colors"
                    >
                        <Download04Icon size={14} strokeWidth={1.75} />
                    </button>
                    {openFile.encoding === 'utf8' && (
                        <button
                            type="button"
                            disabled={!openFile.dirty || savingFile}
                            onClick={() => void handleSaveFile()}
                            className="h-7 px-2.5 shrink-0 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-black text-xs font-medium hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-1 transition-opacity"
                        >
                            {savingFile
                                ? <Loading03Icon size={13} strokeWidth={2} className="animate-spin" />
                                : <FloppyDiskIcon size={13} strokeWidth={1.75} />}
                            <span>Save</span>
                        </button>
                    )}
                </div>

                <div className="relative flex-1 min-h-0 flex flex-col">
                    {openFile.encoding === 'utf8' ? (
                        <textarea
                            value={openFile.draft}
                            onChange={(e) => {
                                const next = e.target.value;
                                setOpenFile(prev => (prev ? { ...prev, draft: next, dirty: next !== prev.content } : null));
                            }}
                            onKeyDown={(e) => {
                                if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                                    e.preventDefault();
                                    void handleSaveFile();
                                }
                            }}
                            spellCheck={false}
                            className="flex-1 w-full h-full resize-none p-3.5 bg-white dark:bg-surface-base text-gray-900 dark:text-neutral-100 font-mono text-[12px] leading-relaxed outline-none"
                        />
                    ) : isImage ? (
                        <div className="flex-1 min-h-0 overflow-auto p-4 flex items-center justify-center bg-gray-50 dark:bg-neutral-950">
                            <img
                                src={`data:${mimeFromName(openFile.path)};base64,${openFile.content}`}
                                alt={fileName}
                                className="max-w-full max-h-full rounded-lg border border-gray-200 dark:border-white/10"
                            />
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
                            <File01Icon size={28} strokeWidth={1.5} className="text-gray-400" />
                            <div className="space-y-1">
                                <p className="text-xs font-medium text-gray-800 dark:text-neutral-200">
                                    Binary file ({formatBytes(openFile.bytes)})
                                </p>
                                <p className="text-[11px] text-gray-500 dark:text-neutral-400">
                                    Download this file to open it on your computer.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleDownloadOpenFile}
                                className="h-8 px-3.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-black text-xs font-medium inline-flex items-center gap-1.5"
                            >
                                <Download04Icon size={14} strokeWidth={1.75} />
                                <span>Download</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    const crumbs = pathCrumbs(currentPath, isWindows);

    return (
        <div className="absolute inset-0 flex flex-col bg-white dark:bg-surface-base">
            <input
                ref={uploadInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => void handleUploadFiles(e.target.files)}
            />
            <div className={`shrink-0 px-2.5 py-1.5 flex items-center gap-1 border-b ${HAIRLINE} bg-gray-50/70 dark:bg-surface-raised/60`}>
                <div className="min-w-0 flex-1 flex items-center gap-0.5 overflow-x-auto scrollbar-none text-xs">
                    {crumbs.map((crumb, idx) => (
                        <Fragment key={crumb.path}>
                            {idx > 0 && <ArrowRight01Icon size={12} strokeWidth={2} className="shrink-0 text-gray-400" />}
                            <button
                                type="button"
                                onClick={() => void loadDirectory(crumb.path)}
                                className={`px-1.5 py-0.5 rounded-md shrink-0 transition-colors ${
                                    idx === crumbs.length - 1
                                        ? 'font-semibold text-gray-900 dark:text-white'
                                        : 'text-gray-500 dark:text-neutral-400 hover:bg-gray-200/70 dark:hover:bg-surface-control'
                                }`}
                            >
                                {crumb.label}
                            </button>
                        </Fragment>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={() => {
                        setCreatingKind(k => (k === 'file' ? null : 'file'));
                        setNewName('');
                    }}
                    title="New file"
                    aria-label="New file"
                    className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center text-gray-600 dark:text-neutral-300 hover:bg-gray-200/70 dark:hover:bg-surface-control transition-colors"
                >
                    <FileAddIcon size={14} strokeWidth={1.75} />
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setCreatingKind(k => (k === 'folder' ? null : 'folder'));
                        setNewName('');
                    }}
                    title="New folder"
                    aria-label="New folder"
                    className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center text-gray-600 dark:text-neutral-300 hover:bg-gray-200/70 dark:hover:bg-surface-control transition-colors"
                >
                    <FolderAddIcon size={14} strokeWidth={1.75} />
                </button>
                <button
                    type="button"
                    disabled={uploading}
                    onClick={() => uploadInputRef.current?.click()}
                    title="Upload file to sandbox"
                    aria-label="Upload file to sandbox"
                    className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center text-gray-600 dark:text-neutral-300 hover:bg-gray-200/70 dark:hover:bg-surface-control transition-colors"
                >
                    {uploading
                        ? <Loading03Icon size={14} strokeWidth={2} className="animate-spin" />
                        : <Upload04Icon size={14} strokeWidth={1.75} />}
                </button>
                <button
                    type="button"
                    disabled={loadingList}
                    onClick={() => void loadDirectory(currentPath)}
                    title="Refresh directory"
                    aria-label="Refresh directory"
                    className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center text-gray-600 dark:text-neutral-300 hover:bg-gray-200/70 dark:hover:bg-surface-control transition-colors"
                >
                    <Refresh01Icon size={14} strokeWidth={1.75} className={loadingList ? 'animate-spin' : ''} />
                </button>
            </div>

            {creatingKind && (
                <form
                    onSubmit={(e) => void handleCreate(e)}
                    className={`shrink-0 px-2.5 py-2 flex items-center gap-2 border-b ${HAIRLINE} bg-gray-50 dark:bg-surface-raised`}
                >
                    <input
                        type="text"
                        autoFocus
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder={creatingKind === 'folder' ? 'folder-name' : 'filename.ts'}
                        className="h-7 flex-1 min-w-0 px-2.5 rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-surface-base text-xs text-gray-900 dark:text-white outline-none"
                    />
                    <button
                        type="submit"
                        className="h-7 px-3 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-black text-xs font-medium"
                    >
                        Create
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setCreatingKind(null);
                            setNewName('');
                        }}
                        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-gray-500 hover:bg-gray-200/70 dark:hover:bg-surface-control"
                    >
                        <Cancel01Icon size={14} strokeWidth={2} />
                    </button>
                </form>
            )}

            <div className="relative flex-1 min-h-0 overflow-y-auto">
                {loadingFile && (
                    <div className="absolute inset-0 z-10 bg-white/70 dark:bg-surface-base/75 backdrop-blur-[1px] flex items-center justify-center gap-2 text-xs text-gray-600 dark:text-neutral-300">
                        <Loading03Icon size={15} strokeWidth={2} className="animate-spin" />
                        <span>Opening file...</span>
                    </div>
                )}

                {listError ? (
                    <div className="p-6 text-center space-y-2">
                        <p className="text-xs text-red-600 dark:text-red-400">{listError}</p>
                        <button
                            type="button"
                            onClick={() => void loadDirectory(defaultRoot)}
                            className="h-7 px-3 rounded-lg text-xs font-medium bg-gray-100 dark:bg-surface-control text-gray-800 dark:text-white"
                        >
                            Go to {defaultRoot}
                        </button>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100 dark:divide-white/[0.04]">
                        {currentPath !== defaultRoot && (
                            <button
                                type="button"
                                onClick={() => void loadDirectory(parentSandboxPath(currentPath, isWindows))}
                                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs text-gray-600 dark:text-neutral-300 hover:bg-gray-50 dark:hover:bg-surface-control/60 transition-colors"
                            >
                                <Folder01Icon size={15} strokeWidth={1.75} className="text-gray-400 shrink-0" />
                                <span>..</span>
                            </button>
                        )}

                        {entries.length === 0 && !loadingList ? (
                            <div className="p-8 text-center text-xs text-gray-500 dark:text-neutral-400">
                                This folder is empty.
                            </div>
                        ) : (
                            entries.map((entry) => {
                                const isDir = entry.type === 'directory';
                                return (
                                    <div
                                        key={entry.path}
                                        className="group flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-surface-control/60 transition-colors"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => void handleOpenEntry(entry)}
                                            className="min-w-0 flex-1 flex items-center gap-2.5 text-left outline-none"
                                        >
                                            {isDir
                                                ? <Folder01Icon size={15} strokeWidth={1.75} className="text-amber-500 shrink-0" />
                                                : <File01Icon size={15} strokeWidth={1.75} className="text-violet-500/80 dark:text-violet-400/80 shrink-0" />}
                                            <span className="min-w-0 flex-1 truncate text-xs font-medium text-gray-900 dark:text-neutral-100">
                                                {entry.name}
                                            </span>
                                            {!isDir && (
                                                <span className="shrink-0 text-[11px] text-gray-400 dark:text-neutral-500 tabular-nums">
                                                    {formatBytes(entry.size)}
                                                </span>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void handleDeleteEntry(entry)}
                                            title={`Delete ${entry.name}`}
                                            aria-label={`Delete ${entry.name}`}
                                            className="h-6 w-6 shrink-0 rounded-md inline-flex items-center justify-center text-gray-400 opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-500/10 transition-all"
                                        >
                                            <Delete02Icon size={13} strokeWidth={1.75} />
                                        </button>
                                    </div>
                                );
                            })
                        )}

                        {truncated && (
                            <div className="px-3 py-2 text-[11px] text-amber-600 dark:text-amber-400">
                                Showing the first 1,000 entries in this directory.
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
});

/**
 * One sandbox's live VNC viewport.
 *
 * Waits until the drawer has finished sliding in (`settled`) before requesting
 * the stream and building the iframe, so the slide animation stays smooth.
 */
const SandboxViewport = memo(function SandboxViewport({
    sandbox,
    label,
    agentId,
    viewOnly,
    reloadSeq,
    visible,
    settled,
    resizing,
}) {
    const t = useT();
    const isStarting = sandbox.status === 'creating' || sandbox.status === 'starting';
    const [ready, setReady] = useState(settled);
    const [embedUrl, setEmbedUrl] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const refreshTimer = useRef(0);
    const distro = useMemo(() => distroFromImage(sandbox.image), [sandbox.image]);

    useEffect(() => {
        if (settled) setReady(true);
    }, [settled]);

    const cacheKey = `${sandbox.uuid}:${viewOnly ? 'ro' : 'rw'}`;

    useEffect(() => {
        clearTimeout(refreshTimer.current);
        if (!visible || !ready || isStarting) return undefined;

        let alive = true;
        const forceFresh = reloadSeq > 0 || attempt > 0;
        const cached = !forceFresh ? streamCache.get(cacheKey) : null;
        const now = Date.now();

        const scheduleRefresh = (expiresAtMs) => {
            clearTimeout(refreshTimer.current);
            if (!Number.isFinite(expiresAtMs)) return;
            const delay = Math.max(30_000, expiresAtMs - Date.now() - REFRESH_LEAD_MS);
            refreshTimer.current = setTimeout(() => {
                if (alive) setAttempt(n => n + 1);
            }, delay);
        };

        if (cached && (!cached.expiresAtMs || cached.expiresAtMs - now > REFRESH_LEAD_MS)) {
            setEmbedUrl(cached.embedUrl);
            setError('');
            setLoading(false);
            scheduleRefresh(cached.expiresAtMs);
            return () => {
                alive = false;
                clearTimeout(refreshTimer.current);
            };
        }

        setLoading(true);
        setError('');
        window.api.spaceyard?.stream?.(sandbox.uuid, { viewOnly, agentId })
            .then((result) => {
                if (!alive) return;
                setLoading(false);
                if (!result?.ok || !result.embedUrl) {
                    setError(result?.error || t('assistant.sandboxStreamFailed'));
                    return;
                }
                const expiresAtMs = result.expiresAt ? Date.parse(result.expiresAt) : NaN;
                streamCache.set(cacheKey, {
                    embedUrl: result.embedUrl,
                    expiresAtMs,
                    watchUrl: result.watchUrl || sandbox.watchUrl,
                });
                setEmbedUrl(result.embedUrl);
                setError('');
                scheduleRefresh(expiresAtMs);
            })
            .catch((err) => {
                if (!alive) return;
                setLoading(false);
                setError(err?.message || t('assistant.sandboxStreamFailed'));
            });

        return () => {
            alive = false;
            clearTimeout(refreshTimer.current);
        };
    }, [sandbox.uuid, sandbox.watchUrl, agentId, viewOnly, reloadSeq, attempt, visible, ready, isStarting, cacheKey, t]);

    if (isStarting) {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-neutral-950 text-neutral-300">
                <div className="relative w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center">
                    <OsIcon os={sandbox.os} distro={distro} className="w-6 h-6" />
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                    <Loading03Icon size={14} strokeWidth={2} className="animate-spin text-amber-400" />
                    <span>{t('assistant.sandboxStarting', { name: label })}</span>
                </div>
                <p className="max-w-xs text-[11px] leading-relaxed text-neutral-400">
                    {t('assistant.sandboxStartingHint')}
                </p>
            </div>
        );
    }

    if (error && !embedUrl) {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-neutral-950 text-neutral-300">
                <Alert02Icon size={22} strokeWidth={1.75} className="text-amber-400" />
                <p className="max-w-xs text-xs leading-relaxed text-neutral-300">{error}</p>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setAttempt(n => n + 1)}
                        className="h-7 px-3 rounded-lg text-xs font-medium bg-white/10 text-white
                            hover:bg-white/15 transition-colors outline-none"
                    >
                        {t('assistant.sandboxReconnect')}
                    </button>
                    {sandbox.watchUrl && (
                        <button
                            type="button"
                            onClick={() => window.api.links?.open(sandbox.watchUrl)}
                            className="h-7 px-3 rounded-lg text-xs font-medium text-neutral-300
                                hover:text-white hover:bg-white/[0.06] transition-colors outline-none"
                        >
                            {t('assistant.sandboxOpenConsole')}
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-black overflow-hidden">
            {embedUrl && (
                <iframe
                    key={`${embedUrl}:${reloadSeq}`}
                    src={embedUrl}
                    title={label}
                    allow="clipboard-read; clipboard-write"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full border-0 bg-black ${resizing ? 'pointer-events-none' : ''}`}
                />
            )}
            {(!embedUrl || loading) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-neutral-950/90 text-neutral-300 pointer-events-none">
                    <Loading03Icon size={18} strokeWidth={2} className="animate-spin text-neutral-400" />
                    <span className="text-xs text-neutral-400">{t('assistant.sandboxConnecting')}</span>
                </div>
            )}
        </div>
    );
});

function SandboxScreenPanel({
    sandboxes,
    agentId = '',
    visible = true,
    settled = true,
    direction = 'row',
    resizing = false,
    mode: controlledMode,
    onModeChange,
    desktopOnly = false,
}) {
    const t = useT();
    const { items, activeUuid, layout, select, hide, toggleLayout, focusFromGrid } = sandboxes;

    const [internalMode, setInternalMode] = useState('desktop');
    const mode = desktopOnly ? 'desktop' : (controlledMode || internalMode);
    const setMode = useCallback((next) => {
        if (onModeChange) onModeChange(next);
        else setInternalMode(next);
    }, [onModeChange]);

    // Interactive by default (Spaceyard's own default), with a one-click lock
    // to watch-only mode so clicks cannot interfere while watching the agent.
    const [viewOnly, setViewOnly] = useState(false);
    // Per-sandbox reload counter so clicking Reload refreshes the active screen.
    const [reloadSeqs, setReloadSeqs] = useState({});

    const activeSandbox = items.find(item => item.uuid === activeUuid) || items[0] || null;
    const exposedCount = Array.isArray(activeSandbox?.exposedPorts) ? activeSandbox.exposedPorts.length : 0;
    const supportsWorkspaceTabs = !desktopOnly && Boolean(window.api.spaceyard?.listPorts && window.api.spaceyard?.listFiles);

    // Labels with ordinals if two sandboxes share the same display name.
    const labels = useMemo(() => {
        const seen = new Map();
        return new Map(items.map((item) => {
            const name = displayName(item);
            const count = (seen.get(name) || 0) + 1;
            seen.set(name, count);
            return [item.uuid, { name, ordinal: count }];
        }));
    }, [items]);

    // Scroll overflow arrows for the sandbox tab strip, matching LocalTerminalPanel.
    const stripRef = useRef(null);
    const [edges, setEdges] = useState({ left: false, right: false });
    const measureEdges = useCallback(() => {
        const strip = stripRef.current;
        if (!strip) return;
        const left = strip.scrollLeft > 1;
        const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 3;
        setEdges(previous => (previous.left === left && previous.right === right ? previous : { left, right }));
    }, []);
    useEffect(() => {
        const strip = stripRef.current;
        if (!strip) return undefined;
        const observer = new ResizeObserver(measureEdges);
        observer.observe(strip);
        return () => observer.disconnect();
    }, [measureEdges]);
    useLayoutEffect(measureEdges, [measureEdges, items, labels]);

    const scrollStrip = useCallback((step) => {
        const strip = stripRef.current;
        if (!strip) return;
        strip.scrollBy({ left: step * Math.max(120, strip.clientWidth * 0.7), behavior: 'smooth' });
    }, []);

    const reloadActive = useCallback(() => {
        if (layout === 'grid') {
            setReloadSeqs((prev) => {
                const next = { ...prev };
                for (const item of items) next[item.uuid] = (prev[item.uuid] || 0) + 1;
                return next;
            });
            return;
        }
        if (!activeSandbox) return;
        setReloadSeqs(prev => ({ ...prev, [activeSandbox.uuid]: (prev[activeSandbox.uuid] || 0) + 1 }));
    }, [layout, items, activeSandbox]);

    return (
        // Keep keys typed inside the panel from triggering conversation chords (Ctrl+W / Ctrl+T).
        <div data-sandbox-screens className="relative h-full w-full flex flex-col rounded-[22px] overflow-hidden bg-[#f4f5f7] dark:bg-surface-control/75" onKeyDown={(event) => event.stopPropagation()}>
            <div
                className="shrink-0 pl-2.5 pr-2 flex items-center gap-1 border-b border-black/[0.05] dark:border-white/[0.06]"
                style={{ height: PANE_HEADER_HEIGHT }}
            >
                <div className="relative min-w-0 flex-1 flex items-center">
                    {edges.left && (
                        <div className="absolute left-0 inset-y-0 z-10 flex items-center">
                            <StripArrow direction={-1} label={t('assistant.sandboxScrollLeft')} onClick={() => scrollStrip(-1)} />
                        </div>
                    )}
                    <div
                        ref={stripRef}
                        role="tablist"
                        aria-label={t('assistant.sandboxScreens')}
                        className="local-term-strip min-w-0 flex-1 flex items-center gap-1 overflow-x-auto scrollbar-none"
                        style={{ scrollPaddingInline: 28 }}
                        data-fade-left={edges.left ? 'true' : 'false'}
                        data-fade-right={edges.right ? 'true' : 'false'}
                        onScroll={measureEdges}
                        onWheel={(event) => {
                            if (event.deltaY === 0 || event.deltaX !== 0) return;
                            event.currentTarget.scrollLeft += event.deltaY;
                        }}
                    >
                        {items.map((item) => (
                            <SandboxTab
                                key={item.uuid}
                                sandbox={item}
                                label={labels.get(item.uuid)?.name || displayName(item)}
                                ordinal={labels.get(item.uuid)?.ordinal || 1}
                                active={layout === 'tabs' && item.uuid === activeSandbox?.uuid}
                                onSelect={() => {
                                    if (layout === 'grid') focusFromGrid(item.uuid);
                                    else select(item.uuid);
                                }}
                            />
                        ))}
                    </div>
                    {edges.right && (
                        <div className="absolute right-0 inset-y-0 z-10 flex items-center">
                            <StripArrow direction={1} label={t('assistant.sandboxScrollRight')} onClick={() => scrollStrip(1)} />
                        </div>
                    )}
                </div>

                {supportsWorkspaceTabs && (
                    <div
                        role="tablist"
                        aria-label="Sandbox view"
                        className="shrink-0 inline-flex items-center p-0.5 rounded-full bg-black/[0.055] dark:bg-surface-raised/85"
                    >
                        {[
                            { id: 'desktop', label: 'Desktop', Icon: ComputerIcon, badge: 0 },
                            { id: 'preview', label: 'Preview', Icon: Globe02Icon, badge: exposedCount },
                            { id: 'files', label: 'Files', Icon: Folder01Icon, badge: 0 },
                        ].map(({ id, label, Icon, badge }) => {
                            const active = mode === id;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setMode(id)}
                                    className={`h-6 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors outline-none ${
                                        active
                                            ? 'bg-white dark:bg-surface-hover text-gray-900 dark:text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none'
                                            : 'text-gray-500 dark:text-neutral-400 hover:text-gray-900 dark:hover:text-white'
                                    }`}
                                >
                                    <Icon size={13} strokeWidth={1.75} />
                                    <span>{label}</span>
                                    {badge > 0 && (
                                        <span className="min-w-[14px] h-3.5 px-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold inline-flex items-center justify-center tabular-nums">
                                            {badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}

                {mode === 'desktop' && items.length > 1 && (
                    <HeaderButton
                        title={layout === 'grid' ? t('assistant.sandboxSingleView') : t('assistant.sandboxGridView')}
                        icon={layout === 'grid'
                            ? <ComputerIcon size={16} strokeWidth={1.75} className="text-gray-900 dark:text-white" />
                            : <GridGlyph size={15} />}
                        onClick={toggleLayout}
                    />
                )}

                {mode === 'desktop' && (
                    <HeaderButton
                        title={viewOnly ? t('assistant.sandboxEnableControl') : t('assistant.sandboxWatchOnly')}
                        hint={viewOnly ? t('assistant.sandboxWatchOnlyActiveHint') : t('assistant.sandboxInteractiveHint')}
                        icon={viewOnly
                            ? <ViewIcon size={16} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
                            : <ViewOffIcon size={16} strokeWidth={1.75} />}
                        onClick={() => setViewOnly(value => !value)}
                    />
                )}

                {mode === 'desktop' && (
                    <HeaderButton
                        title={t('assistant.sandboxReconnect')}
                        icon={<Refresh01Icon size={16} strokeWidth={1.75} />}
                        onClick={reloadActive}
                    />
                )}

                {activeSandbox?.watchUrl && (
                    <HeaderButton
                        title={t('assistant.sandboxOpenConsole')}
                        icon={<LinkSquare02Icon size={16} strokeWidth={1.75} />}
                        onClick={() => window.api.links?.open(activeSandbox.watchUrl)}
                    />
                )}

                <HeaderButton
                    title={t('assistant.sandboxHide')}
                    hint={t('assistant.sandboxHideHint')}
                    icon={direction === 'row'
                        ? <ArrowRightDoubleIcon size={16} strokeWidth={1.75} />
                        : <ArrowDownDoubleIcon size={16} strokeWidth={1.75} />}
                    onClick={hide}
                />
            </div>

            <div className="relative flex-1 min-h-0 bg-black">
                {mode === 'preview' && activeSandbox ? (
                    <SandboxPreviewPane sandbox={activeSandbox} agentId={agentId} resizing={resizing} />
                ) : mode === 'files' && activeSandbox ? (
                    <SandboxFilesPane sandbox={activeSandbox} agentId={agentId} />
                ) : layout === 'grid' && items.length > 1 ? (
                    <div
                        className="absolute inset-0 p-1.5 gap-1.5 grid bg-neutral-950"
                        style={{
                            gridTemplateColumns: items.length === 2 ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                            gridAutoRows: 'minmax(0, 1fr)',
                        }}
                    >
                        {items.map((item) => {
                            const info = labels.get(item.uuid);
                            const name = info?.ordinal > 1 ? `${info.name} ${info.ordinal}` : (info?.name || displayName(item));
                            const distro = distroFromImage(item.image);
                            return (
                                <div
                                    key={item.uuid}
                                    className="relative min-w-0 min-h-0 flex flex-col rounded-lg overflow-hidden border border-white/10 bg-black"
                                >
                                    <button
                                        type="button"
                                        onClick={() => focusFromGrid(item.uuid)}
                                        title={t('assistant.sandboxFocusTile')}
                                        className="shrink-0 h-7 px-2 flex items-center gap-1.5 bg-neutral-900/95 border-b border-white/[0.08]
                                            text-left text-[11px] font-medium text-neutral-200 hover:bg-neutral-800/90 transition-colors"
                                    >
                                        <OsIcon os={item.os} distro={distro} className="w-3.5 h-3.5 shrink-0" />
                                        <span className="min-w-0 flex-1 truncate">{name}</span>
                                        <StatusDot status={item.status} primary={item.primary} />
                                    </button>
                                    <div className="relative flex-1 min-h-0">
                                        {visible && (
                                            <SandboxViewport
                                                sandbox={item}
                                                label={name}
                                                agentId={agentId}
                                                viewOnly={viewOnly}
                                                reloadSeq={reloadSeqs[item.uuid] || 0}
                                                visible={visible}
                                                settled={settled}
                                                resizing={resizing}
                                            />
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    items.map((item) => {
                        const isFront = item.uuid === activeSandbox?.uuid;
                        const info = labels.get(item.uuid);
                        const name = info?.ordinal > 1 ? `${info.name} ${info.ordinal}` : (info?.name || displayName(item));
                        return (
                            // Leave visibility unset on the front tab so a hidden parent
                            // conversation tab stays hidden (never bleeds through).
                            <div
                                key={item.uuid}
                                className="absolute inset-0"
                                style={{ visibility: isFront ? undefined : 'hidden' }}
                            >
                                {visible && (
                                    <SandboxViewport
                                        sandbox={item}
                                        label={name}
                                        agentId={agentId}
                                        viewOnly={viewOnly}
                                        reloadSeq={reloadSeqs[item.uuid] || 0}
                                        visible={visible}
                                        settled={settled}
                                        resizing={resizing}
                                    />
                                )}
                            </div>
                        );
                    })
                )}

                {mode === 'desktop' && viewOnly && (
                    <Tooltip label={t('assistant.sandboxWatchOnlyActiveHint')} placement="top">
                        <button
                            type="button"
                            onClick={() => setViewOnly(false)}
                            className="absolute bottom-2.5 right-2.5 z-10 h-6 px-2.5 rounded-full flex items-center gap-1.5
                                text-[11px] font-medium bg-black/75 text-amber-300 border border-amber-400/30
                                backdrop-blur-sm hover:bg-black/90 transition-colors"
                        >
                            <ViewIcon size={12} strokeWidth={2} />
                            <span>{t('assistant.sandboxWatchOnlyBadge')}</span>
                        </button>
                    </Tooltip>
                )}
            </div>
        </div>
    );
}

export default memo(SandboxScreenPanel);
