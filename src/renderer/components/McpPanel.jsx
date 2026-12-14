import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Delete02Icon, Edit02Icon, GlobalIcon, PlusSignIcon, RefreshIcon } from 'hugeicons-react';
import Dialog from './ui/Dialog';
import {
    CATEGORIES,
    CHIP,
    CHIP_OFF,
    CHIP_ON,
    ConnectorSetupSheet,
    PopularCard,
    TemplateCard,
} from './McpLibrary';
import Button from './ui/Button';
import ConfirmDialog from './ui/ConfirmDialog';
import Field, { FIELD_CLASS, MONO_FIELD_CLASS } from './ui/Field';
import SearchField from './ui/SearchField';
import SegmentedControl from './ui/SegmentedControl';
import IconTile from './hosts/IconTile';
import ConnectorMark from '../lib/connector-marks';
import { CARD_GRID } from '../lib/layout';
import { HEADING } from '../lib/text-styles';
import { useT } from '../i18n';

/**
 * Connectors (MCP servers) for an agent.
 *
 * Shows the agent's connected items at the top (with live handshake status,
 * tool count, and edit/check/remove actions) and the full searchable,
 * categorized Connectors directory inline below: Popular highlights, 180+
 * curated connectors across every domain, plus live search and paginated
 * browsing of the official MCP registry.
 */

const TRANSPORTS = ['stdio', 'http'];
const POPULAR_GRID = 'grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(min(12.5rem,100%),1fr))]';

/** `KEY=value` lines to an object, and back. */
const parseEnv = (text) => Object.fromEntries(
    String(text || '').split('\n')
        .map(line => line.trim())
        .filter(line => line && line.includes('='))
        .map(line => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1)]),
);
const formatEnv = (env) => Object.entries(env || {}).map(([key, value]) => `${key}=${value}`).join('\n');

function ServerDialog({ server, onClose, onSave }) {
    const t = useT();
    const [form, setForm] = useState(() => ({
        name: server?.name || '',
        transport: server?.transport || 'stdio',
        command: server?.command || '',
        args: (server?.args || []).join(' '),
        url: server?.url || '',
        env: formatEnv(server?.env),
        headers: formatEnv(server?.headers),
    }));
    const [saving, setSaving] = useState(false);

    const change = (field) => (event) => setForm(current => ({ ...current, [field]: event.target.value }));

    const valid = form.name.trim()
        && (form.transport === 'stdio' ? form.command.trim() : /^https?:\/\//i.test(form.url.trim()));

    const submit = async () => {
        if (!valid || saving) return;
        setSaving(true);
        try {
            await onSave({
                id: server?.id,
                name: form.name.trim(),
                transport: form.transport,
                command: form.command.trim(),
                args: form.args.split(/\s+/).map(entry => entry.trim()).filter(Boolean),
                url: form.url.trim(),
                env: parseEnv(form.env),
                headers: parseEnv(form.headers),
                template: server?.template || '',
            });
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            title={server ? t('mcp.editTitle') : t('mcp.newTitle')}
            onClose={onClose}
            width="32rem"
            footer={(
                <>
                    <Button onClick={onClose}>{t('common.cancel')}</Button>
                    <Button variant="primary" onClick={submit} disabled={!valid || saving}>
                        {t('common.save')}
                    </Button>
                </>
            )}
        >
            <form
                onSubmit={(event) => { event.preventDefault(); submit(); }}
                className="flex flex-col gap-4"
            >
                <Field label={t('mcp.name')}>
                    <input
                        autoFocus
                        type="text"
                        value={form.name}
                        maxLength={60}
                        onChange={change('name')}
                        className={FIELD_CLASS}
                        placeholder="filesystem"
                    />
                </Field>

                <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                        {t('mcp.transport')}
                    </span>
                    <SegmentedControl
                        ariaLabel={t('mcp.transport')}
                        value={form.transport}
                        onChange={(next) => setForm(current => ({ ...current, transport: next }))}
                        segments={TRANSPORTS.map(value => ({ value, label: t(`mcp.${value}`) }))}
                    />
                </div>

                {form.transport === 'stdio' ? (
                    <>
                        <Field label={t('mcp.command')}>
                            <input
                                type="text"
                                value={form.command}
                                onChange={change('command')}
                                className={`${FIELD_CLASS} font-mono`}
                                placeholder="npx"
                            />
                        </Field>
                        <Field label={t('mcp.args')} hint={t('mcp.argsHint')}>
                            <input
                                type="text"
                                value={form.args}
                                onChange={change('args')}
                                className={`${FIELD_CLASS} font-mono`}
                                placeholder="-y @modelcontextprotocol/server-filesystem /srv"
                            />
                        </Field>
                    </>
                ) : (
                    <>
                        <Field label={t('mcp.url')}>
                            <input
                                type="text"
                                value={form.url}
                                onChange={change('url')}
                                className={`${FIELD_CLASS} font-mono`}
                                placeholder="https://mcp.example.com/mcp"
                            />
                        </Field>
                        <Field label={t('mcp.headers')} hint={t('mcp.headersHint')}>
                            <textarea
                                value={form.headers}
                                onChange={change('headers')}
                                rows={2}
                                spellCheck={false}
                                className={`${MONO_FIELD_CLASS} resize-y`}
                                placeholder="Authorization=Bearer …"
                            />
                        </Field>
                    </>
                )}

                {form.transport === 'stdio' && (
                    <Field label={t('mcp.env')} hint={t('mcp.envHint')}>
                        <textarea
                            value={form.env}
                            onChange={change('env')}
                            rows={3}
                            spellCheck={false}
                            className={`${MONO_FIELD_CLASS} resize-y`}
                            placeholder="API_TOKEN=…"
                        />
                    </Field>
                )}
            </form>
        </Dialog>
    );
}

const ROW_ACTION = `w-8 h-8 rounded-lg flex items-center justify-center transition-colors
    text-gray-400 dark:text-neutral-500 disabled:opacity-40 disabled:cursor-default`;

/** The dot on the connector's tile: grey until asked, pulsing while asked, then green or red. */
function dotClass(status) {
    if (!status) return 'bg-gray-300 dark:bg-neutral-600';
    if (status.checking) return 'bg-gray-300 dark:bg-neutral-600 animate-pulse';
    return status.ok ? 'bg-emerald-500' : 'bg-red-500';
}

/** The words for what the handshake said. */
function statusLabel(status, t) {
    if (!status) return t('mcp.status.unchecked');
    if (status.checking) return t('mcp.status.checking');
    if (!status.ok) return t('mcp.status.down');
    const count = status.tools?.length || 0;
    const ms = status.latencyMs ?? 0;
    if (count === 0) return t('mcp.status.noTools', { ms });
    if (count === 1) return t('mcp.status.okOne', { ms });
    return t('mcp.status.ok', { count, ms });
}

function statusClass(status) {
    if (!status || status.checking) return 'text-gray-400 dark:text-neutral-500';
    return status.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
}

function McpPanel({ agent, onSave, reachedForPage = 0 }) {
    const t = useT();
    const agentId = agent?.id || '';
    const servers = agent?.mcpServers || [];
    const searchRef = useRef(null);

    /** `{ server }` while editing, `{ server: null }` while adding custom. */
    const [editing, setEditing] = useState(null);
    const [confirming, setConfirming] = useState(null);
    /** Picked template currently open in ConnectorSetupSheet. */
    const [picked, setPicked] = useState(null);

    // Inline Connectors catalog state.
    const [allCurated, setAllCurated] = useState([]);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [registry, setRegistry] = useState({
        templates: [],
        error: '',
        searching: false,
        loadingMore: false,
        nextCursor: '',
        browsing: false,
    });

    // serverId -> what the last handshake said; `ready` once the main
    // process has been asked what it already knew.
    const [statuses, setStatuses] = useState({});
    const [ready, setReady] = useState(false);

    // Load full curated catalog once; client-side filtering keeps category
    // switching and typing instant.
    useEffect(() => {
        let cancelled = false;
        window.api.agents.library({}).then((list) => {
            if (!cancelled) setAllCurated(Array.isArray(list) ? list : []);
        }).catch(() => {});
        return () => { cancelled = true; };
    }, []);

    // Press "/" anywhere outside an input to focus the connector search box.
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
            const tag = event.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return;
            if (editing || picked || confirming) return;
            event.preventDefault();
            searchRef.current?.focus();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [editing, picked, confirming]);

    useEffect(() => {
        if (!agentId) return undefined;
        let cancelled = false;
        setStatuses({});
        setReady(false);
        window.api.agents.serverStatuses(agentId).then((known) => {
            if (cancelled) return;
            setStatuses(known || {});
            setReady(true);
        }).catch(() => { if (!cancelled) setReady(true); });
        const off = window.api.agents.onServerStatus((event) => {
            if (!event || event.agentId !== agentId) return;
            setStatuses(current => ({ ...current, [event.serverId]: event.status }));
        });
        return () => { cancelled = true; off(); };
    }, [agentId]);

    const unchecked = useMemo(
        () => servers.filter(server => !statuses[server.id]).map(server => server.id).join(','),
        [servers, statuses],
    );
    useEffect(() => {
        if (!agentId || !ready || !unchecked) return;
        for (const serverId of unchecked.split(',')) {
            window.api.agents.checkServer({ agentId, serverId }).catch(() => {});
        }
    }, [agentId, ready, unchecked]);

    // Live search of the official MCP registry once typing pauses.
    useEffect(() => {
        const needle = query.trim();
        if (needle.length < 2) {
            setRegistry(current => (current.browsing
                ? current
                : { templates: [], error: '', searching: false, loadingMore: false, nextCursor: '', browsing: false }));
            return undefined;
        }
        let cancelled = false;
        setRegistry({ templates: [], error: '', searching: true, loadingMore: false, nextCursor: '', browsing: false });
        const timer = setTimeout(() => {
            window.api.agents.librarySearch({ query: needle, limit: 24 }).then((found) => {
                if (cancelled) return;
                setRegistry({
                    templates: found?.templates || [],
                    error: found?.error || '',
                    searching: false,
                    loadingMore: false,
                    nextCursor: found?.nextCursor || '',
                    browsing: false,
                });
            }).catch((failure) => {
                if (!cancelled) {
                    setRegistry({
                        templates: [],
                        error: failure.message,
                        searching: false,
                        loadingMore: false,
                        nextCursor: '',
                        browsing: false,
                    });
                }
            });
        }, 350);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [query]);

    const browseRegistry = useCallback(async () => {
        setRegistry({ templates: [], error: '', searching: true, loadingMore: false, nextCursor: '', browsing: true });
        try {
            const found = await window.api.agents.librarySearch({ query: '', browse: true, limit: 24 });
            setRegistry({
                templates: found?.templates || [],
                error: found?.error || '',
                searching: false,
                loadingMore: false,
                nextCursor: found?.nextCursor || '',
                browsing: true,
            });
        } catch (failure) {
            setRegistry({
                templates: [],
                error: failure.message,
                searching: false,
                loadingMore: false,
                nextCursor: '',
                browsing: true,
            });
        }
    }, []);

    const loadMoreRegistry = useCallback(async () => {
        if (!registry.nextCursor || registry.loadingMore) return;
        setRegistry(current => ({ ...current, loadingMore: true }));
        try {
            const needle = query.trim();
            const found = await window.api.agents.librarySearch({
                query: needle.length >= 2 ? needle : '',
                browse: needle.length < 2,
                cursor: registry.nextCursor,
                limit: 24,
            });
            setRegistry(current => {
                const seen = new Set(current.templates.map(item => item.id));
                const next = (found?.templates || []).filter(item => !seen.has(item.id));
                return {
                    ...current,
                    templates: [...current.templates, ...next],
                    error: found?.error || current.error,
                    loadingMore: false,
                    nextCursor: found?.nextCursor || '',
                };
            });
        } catch (failure) {
            setRegistry(current => ({ ...current, error: failure.message, loadingMore: false }));
        }
    }, [registry.nextCursor, registry.loadingMore, query]);

    const check = useCallback((serverId) => {
        window.api.agents.checkServer({ agentId, serverId }).catch(() => {});
    }, [agentId]);

    const checkAll = useCallback(() => {
        window.api.agents.checkServer({ agentId }).catch(() => {});
    }, [agentId]);

    const write = useCallback((next) => onSave?.(next), [onSave]);

    const handleSave = useCallback(async (record) => {
        const next = record.id
            ? servers.map(server => (server.id === record.id ? record : server))
            : [...servers, record];
        await write(next);
        if (record.id) {
            setStatuses(current => {
                const { [record.id]: gone, ...rest } = current;
                return rest;
            });
        }
    }, [servers, write]);

    const confirmDelete = useCallback((server) => {
        setConfirming({
            title: t('mcp.deleteTitle'),
            message: t('mcp.deleteMessage', { name: server.name }),
            confirmLabel: t('common.delete'),
            onConfirm: async () => {
                setConfirming(null);
                await write(servers.filter(entry => entry.id !== server.id));
            },
        });
    }, [servers, write, t]);

    const needle = query.trim().toLowerCase();

    const categoryCounts = useMemo(() => {
        const counts = { '': allCurated.length };
        for (const item of allCurated) {
            counts[item.category] = (counts[item.category] || 0) + 1;
        }
        return counts;
    }, [allCurated]);

    const curatedById = useMemo(() => {
        const map = new Map();
        for (const item of allCurated) map.set(item.id, item);
        return map;
    }, [allCurated]);

    const filteredServers = useMemo(() => {
        if (!needle) return servers;
        return servers.filter(server => [
            server.name,
            server.url,
            server.command,
            ...(server.args || []),
            server.template,
        ].filter(Boolean).join(' ').toLowerCase().includes(needle));
    }, [servers, needle]);

    const filteredCurated = useMemo(() => (
        allCurated
            .filter(template => !category || template.category === category)
            .filter(template => !needle || [
                template.name,
                template.description,
                template.id,
                template.category,
                ...(template.tags || []),
            ].join(' ').toLowerCase().includes(needle))
    ), [allCurated, category, needle]);

    const popularCurated = useMemo(() => allCurated.filter(template => template.popular), [allCurated]);
    const showPopular = !needle && !category && popularCurated.length > 0;

    const addedTemplateIds = useMemo(() => new Set(servers.map(server => server.template).filter(Boolean)), [servers]);
    const isAdded = useCallback((template) => addedTemplateIds.has(template.id), [addedTemplateIds]);

    const anyChecking = servers.some(server => statuses[server.id]?.checking);
    const showRegistrySection = registry.searching || registry.templates.length > 0 || Boolean(registry.error);
    const catalogEmpty = filteredCurated.length === 0 && !registry.searching && registry.templates.length === 0;

    return (
        <div className="flex flex-col gap-3.5 h-full min-h-0" id="mcp-panel">
            {/* Top controls: search bar, check all, custom connector */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
                <SearchField
                    ref={searchRef}
                    value={query}
                    onChange={setQuery}
                    ariaLabel={t('mcp.library.search')}
                    placeholder={t('mcp.library.searchPlaceholder')}
                />
                {servers.length > 0 && (
                    <Button
                        variant="secondary"
                        icon={<RefreshIcon size={16} strokeWidth={2} className={anyChecking ? 'animate-spin' : ''} />}
                        onClick={checkAll}
                        disabled={anyChecking}
                    >
                        {t('mcp.checkAll')}
                    </Button>
                )}
                <Button
                    variant="primary"
                    icon={<PlusSignIcon size={16} strokeWidth={2.5} />}
                    onClick={() => setEditing({ server: null })}
                >
                    {t('mcp.new')}
                </Button>
            </div>

            {/* Category filter strip */}
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none shrink-0 -mx-1 px-1 pb-0.5" role="radiogroup" aria-label={t('mcp.library.title')}>
                {['', ...CATEGORIES].map(value => {
                    const count = categoryCounts[value] || 0;
                    if (value && count === 0) return null;
                    const active = category === value;
                    return (
                        <button
                            key={value || 'all'}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setCategory(value)}
                            className={`${CHIP} ${active ? CHIP_ON : CHIP_OFF}`}
                        >
                            <span>{value ? t(`mcp.library.category.${value}`) : t('mcp.library.category.all')}</span>
                            {count > 0 && (
                                <span className={`tabular-nums text-[10px] ${active ? 'opacity-75' : 'text-gray-400 dark:text-gray-500'}`}>
                                    {count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Scrollable directory body */}
            <div className="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-4 flex flex-col gap-6">
                {/* Connected items on this agent */}
                {filteredServers.length > 0 && (
                    <section className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className={HEADING}>
                                {t('mcp.connectedCount', { count: filteredServers.length })}
                            </h3>
                        </div>
                        <div className="flex flex-col gap-2">
                            {filteredServers.map(server => {
                                const status = statuses[server.id];
                                const template = server.template ? curatedById.get(server.template) : null;
                                return (
                                    <div
                                        key={server.id}
                                        className="group/row flex items-center gap-3 px-3.5 py-2.5 rounded-2xl
                                            bg-white dark:bg-surface-raised border border-gray-200 dark:border-neutral-800"
                                    >
                                        <IconTile size="sm">
                                            <ConnectorMark
                                                icon={template?.icon || ''}
                                                id={server.template || server.name}
                                                name={server.name}
                                                size={16}
                                            />
                                            <span
                                                aria-hidden="true"
                                                className={`absolute -right-1 -bottom-1 w-2.5 h-2.5 rounded-full ring-2
                                                    ring-white dark:ring-surface-raised ${dotClass(status)}`}
                                            />
                                        </IconTile>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                                                    {server.name}
                                                </span>
                                                <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[11px] font-medium
                                                    bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400">
                                                    {t(`mcp.${server.transport}`)}
                                                </span>
                                            </div>
                                            <div className="text-xs font-mono text-gray-500 dark:text-gray-400 truncate">
                                                {server.transport === 'http'
                                                    ? server.url
                                                    : [server.command, ...(server.args || [])].join(' ')}
                                            </div>
                                            {status && !status.checking && !status.ok && status.error && (
                                                <div className="mt-0.5 text-[11px] text-red-600 dark:text-red-400 truncate" title={status.error}>
                                                    {status.error}
                                                </div>
                                            )}
                                        </div>
                                        <span
                                            className={`shrink-0 text-[11px] font-medium tabular-nums ${statusClass(status)}`}
                                            title={status?.ok ? [status.name, status.version].filter(Boolean).join(' ') : undefined}
                                        >
                                            {statusLabel(status, t)}
                                        </span>
                                        <div className="shrink-0 flex items-center gap-1 opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 transition-opacity">
                                            <button
                                                type="button"
                                                aria-label={t('mcp.check')}
                                                title={t('mcp.check')}
                                                disabled={Boolean(status?.checking)}
                                                onClick={() => check(server.id)}
                                                className={`${ROW_ACTION} hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-surface-control dark:hover:text-white`}
                                            >
                                                <RefreshIcon size={15} strokeWidth={1.5} className={status?.checking ? 'animate-spin' : ''} />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={t('common.edit')}
                                                onClick={() => setEditing({ server })}
                                                className={`${ROW_ACTION} hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-surface-control dark:hover:text-white`}
                                            >
                                                <Edit02Icon size={15} strokeWidth={1.5} />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={t('common.deleteNamed', { name: server.name })}
                                                onClick={() => confirmDelete(server)}
                                                className={`${ROW_ACTION} hover:bg-red-500/10 hover:text-red-500 dark:hover:text-red-400`}
                                            >
                                                <Delete02Icon size={15} strokeWidth={1.5} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Popular featured grid (when viewing All with no search query) */}
                {showPopular && (
                    <section className="flex flex-col gap-2.5">
                        <h3 className={HEADING}>{t('mcp.library.shelfPopular')}</h3>
                        <div className={POPULAR_GRID}>
                            {popularCurated.map(template => (
                                <PopularCard
                                    key={`pop:${template.id}`}
                                    template={template}
                                    added={isAdded(template)}
                                    onPick={setPicked}
                                    t={t}
                                />
                            ))}
                        </div>
                    </section>
                )}

                {/* Curated Connectors grid */}
                {filteredCurated.length > 0 && (
                    <section className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className={HEADING}>
                                {category
                                    ? `${t(`mcp.library.category.${category}`)} · ${filteredCurated.length}`
                                    : `${t('mcp.library.shelfCurated')} · ${filteredCurated.length}`}
                            </h3>
                        </div>
                        <div className={CARD_GRID}>
                            {filteredCurated.map(template => (
                                <TemplateCard
                                    key={template.id}
                                    template={template}
                                    added={isAdded(template)}
                                    onPick={setPicked}
                                    t={t}
                                />
                            ))}
                        </div>
                    </section>
                )}

                {/* Live official MCP registry results */}
                {showRegistrySection && (
                    <section className="flex flex-col gap-2.5">
                        <h3 className={HEADING}>
                            {registry.searching
                                ? t('mcp.library.registrySearching')
                                : t('mcp.library.registry', { count: registry.templates.length })}
                        </h3>
                        {registry.error && (
                            <p className="text-xs text-amber-600 dark:text-amber-400">{registry.error}</p>
                        )}
                        {registry.templates.length > 0 && (
                            <div className={CARD_GRID}>
                                {registry.templates.map(template => (
                                    <TemplateCard
                                        key={template.id}
                                        template={template}
                                        added={isAdded(template)}
                                        onPick={setPicked}
                                        t={t}
                                    />
                                ))}
                            </div>
                        )}
                        {registry.nextCursor && (
                            <div className="flex justify-center pt-1">
                                <Button
                                    variant="secondary"
                                    onClick={loadMoreRegistry}
                                    disabled={registry.loadingMore}
                                >
                                    {registry.loadingMore
                                        ? t('mcp.library.registryLoadingMore')
                                        : t('mcp.library.registryLoadMore')}
                                </Button>
                            </div>
                        )}
                    </section>
                )}

                {/* Browse thousands more in the official MCP registry */}
                {!showRegistrySection && !needle && (
                    <section className="rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white/60 dark:bg-white/[0.02] px-4 py-3.5 flex flex-wrap items-center gap-3">
                        <IconTile size="sm">
                            <GlobalIcon size={16} strokeWidth={1.6} className="text-gray-600 dark:text-gray-300" />
                        </IconTile>
                        <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-gray-900 dark:text-white">
                                {t('mcp.library.registryBrowseTitle')}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {t('mcp.library.registryBrowseNote')}
                            </p>
                        </div>
                        <Button variant="secondary" onClick={browseRegistry}>
                            {t('mcp.library.registryBrowse')}
                        </Button>
                    </section>
                )}

                {catalogEmpty && (
                    <p className="py-10 text-center text-xs text-gray-500 dark:text-gray-400">
                        {t('mcp.library.none')}
                    </p>
                )}
            </div>

            {editing && (
                <ServerDialog
                    server={editing.server}
                    onClose={() => setEditing(null)}
                    onSave={handleSave}
                />
            )}

            {picked && (
                <ConnectorSetupSheet
                    template={picked}
                    servers={servers}
                    agentId={agentId}
                    dismiss={reachedForPage}
                    onClose={() => setPicked(null)}
                    onAdd={handleSave}
                />
            )}

            {confirming && <ConfirmDialog {...confirming} onCancel={() => setConfirming(null)} />}
        </div>
    );
}

export default memo(McpPanel);
