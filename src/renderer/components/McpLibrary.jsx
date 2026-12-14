import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft01Icon, LinkSquare02Icon, Tick02Icon } from 'hugeicons-react';
import Sheet from './ui/Sheet';
import Button from './ui/Button';
import Field, { FIELD_CLASS } from './ui/Field';
import SearchField from './ui/SearchField';
import IconTile from './hosts/IconTile';
import ConnectorMark from '../lib/connector-marks';
import { CARD_GRID } from '../lib/layout';
import { HEADING } from '../lib/text-styles';
import { useT } from '../i18n';

/**
 * Shared Connectors directory primitives and the setup sheet.
 *
 * The Connectors page (McpPanel) renders the searchable, categorized catalog
 * inline so opening Connectors immediately feels like a rich app directory.
 * Picking any connector opens `ConnectorSetupSheet` over the page to fill in
 * what it needs (a token, a folder, a URL) and attach it to the agent.
 */

export const CATEGORIES = [
    'productivity',
    'communication',
    'developer',
    'web',
    'data',
    'ops',
    'sales',
    'marketing',
    'finance',
    'design',
    'files',
    'ai',
    'other',
];

export const CHIP = `h-7 px-2.5 rounded-lg text-xs font-medium transition-colors outline-none shrink-0 inline-flex items-center gap-1.5
    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25`;
export const CHIP_ON = 'bg-gray-900 text-white dark:bg-white dark:text-gray-900';
export const CHIP_OFF = `bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300
    hover:bg-gray-200 dark:hover:bg-neutral-700`;

/** What a card says on its bottom line: what it needs, or that it is ready. */
export function needsLine(template, t) {
    const required = (template.fields || []).filter(field => field.required);
    if (required.length === 0) return t('mcp.library.needsNothing');
    return t('mcp.library.needs', { fields: required.map(field => field.label).join(', ') });
}

/** Compact featured card for the Popular strip, inspired by Rakazo's Popular row. */
export function PopularCard({ template, added, onPick, t }) {
    const categoryLabel = template.category ? t(`mcp.library.category.${template.category}`) : '';
    return (
        <button
            type="button"
            onClick={() => onPick(template)}
            className="group/card text-left flex items-center gap-3 px-3 py-2.5 rounded-2xl border transition-colors outline-none
                bg-white dark:bg-surface-raised
                border-gray-200 dark:border-neutral-800
                hover:border-gray-300 dark:hover:border-neutral-700
                focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
        >
            <IconTile>
                <ConnectorMark icon={template.icon} id={template.id} name={template.name} size={18} />
                {added && (
                    <span
                        aria-hidden="true"
                        className="absolute -right-1 -bottom-1 w-4 h-4 rounded-full flex items-center justify-center
                            bg-emerald-500 text-white ring-2 ring-white dark:ring-surface-raised"
                    >
                        <Tick02Icon size={10} strokeWidth={3} />
                    </span>
                )}
            </IconTile>
            <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-gray-900 dark:text-white truncate">
                    {template.name}
                </div>
                <div className={`text-[11px] truncate ${added ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-gray-500 dark:text-gray-400'}`}>
                    {added ? t('mcp.library.added') : categoryLabel}
                </div>
            </div>
        </button>
    );
}

/** Full connector card for the main directory and official MCP registry results. */
export function TemplateCard({ template, added, onPick, t }) {
    const remote = template.transport === 'http';
    return (
        <button
            type="button"
            onClick={() => onPick(template)}
            className="group/card text-left flex items-start gap-3 p-3.5 rounded-2xl border transition-colors outline-none
                bg-white dark:bg-surface-raised
                border-gray-200 dark:border-neutral-800
                hover:border-gray-300 dark:hover:border-neutral-700
                focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
        >
            <IconTile>
                <ConnectorMark icon={template.icon} id={template.id} name={template.name} size={18} />
                {added && (
                    <span
                        aria-hidden="true"
                        className="absolute -right-1 -bottom-1 w-4 h-4 rounded-full flex items-center justify-center
                            bg-emerald-500 text-white ring-2 ring-white dark:ring-surface-raised"
                    >
                        <Tick02Icon size={10} strokeWidth={3} />
                    </span>
                )}
            </IconTile>
            <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2 min-w-0">
                    <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">{template.name}</span>
                    <span className="ml-auto shrink-0 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                        {remote ? t('mcp.http') : t('mcp.stdio')}
                    </span>
                </div>
                <p className="mt-0.5 text-xs leading-snug text-gray-600 dark:text-gray-400 line-clamp-2">
                    {template.description}
                </p>
                <p className={`mt-1.5 text-[11px] truncate ${added ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-gray-400 dark:text-gray-500'}`}>
                    {added ? t('mcp.library.added') : needsLine(template, t)}
                </p>
            </div>
        </button>
    );
}

/** Setup sheet for a single chosen connector template. */
export function ConnectorSetupSheet({ template, servers = [], agentId = '', dismiss, onClose, onBack, onAdd }) {
    const t = useT();
    const [values, setValues] = useState(() => (
        Object.fromEntries((template?.fields || []).map(field => [field.key, field.default || '']))
    ));
    const [name, setName] = useState(() => template?.name || '');
    const [error, setError] = useState('');
    const [adding, setAdding] = useState(false);

    useEffect(() => {
        if (!template) return;
        setValues(Object.fromEntries((template.fields || []).map(field => [field.key, field.default || ''])));
        setName(template.name || '');
        setError('');
    }, [template]);

    const names = useMemo(() => new Set(servers.map(server => server.name.toLowerCase())), [servers]);
    const clash = Boolean(template) && names.has(name.trim().toLowerCase());
    const missing = template ? (template.fields || []).filter(field => field.required && !String(values[field.key] || '').trim()) : [];
    const canAdd = Boolean(template) && !adding && missing.length === 0 && Boolean(name.trim()) && !clash;

    const add = useCallback(async () => {
        if (!canAdd || !template) return;
        setAdding(true);
        setError('');
        try {
            const made = await window.api.agents.libraryInstantiate({
                template: template.id,
                values,
                name: name.trim(),
                fallback: template,
                agentId,
            });
            if (made?.error) {
                setError(made.error);
                return;
            }
            await onAdd(made.server);
            onClose();
        } finally {
            setAdding(false);
        }
    }, [canAdd, template, values, name, agentId, onAdd, onClose]);

    if (!template) return null;

    return (
        <Sheet
            title={template.name}
            subtitle={template.description}
            dismiss={dismiss}
            onClose={onClose}
            footer={(
                <>
                    {onBack ? (
                        <Button onClick={onBack} icon={<ArrowLeft01Icon size={14} strokeWidth={2} />}>{t('mcp.library.back')}</Button>
                    ) : (
                        <Button onClick={onClose}>{t('common.cancel')}</Button>
                    )}
                    <Button variant="primary" onClick={add} disabled={!canAdd}>{t('mcp.library.add')}</Button>
                </>
            )}
        >
            <form onSubmit={(event) => { event.preventDefault(); add(); }} className="flex flex-col gap-5">
                <div className="flex items-start gap-3 rounded-xl px-3.5 py-3 bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-neutral-800">
                    <IconTile size="sm">
                        <ConnectorMark icon={template.icon} id={template.id} name={template.name} size={16} />
                    </IconTile>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-jetbrains leading-relaxed break-all text-gray-700 dark:text-gray-300">
                            {template.transport === 'http' ? template.url : [template.command, ...(template.args || [])].join(' ')}
                        </p>
                        {template.homepage && (
                            <a
                                href={template.homepage}
                                onClick={(event) => { event.preventDefault(); window.api.links?.open?.(template.homepage); }}
                                className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-gray-900 dark:hover:text-white"
                            >
                                <LinkSquare02Icon size={12} strokeWidth={2} />
                                {template.homepage.replace(/^https?:\/\/(www\.)?/, '')}
                            </a>
                        )}
                    </div>
                </div>

                <Field label={t('mcp.name')} error={clash ? t('mcp.library.nameTaken') : ''}>
                    <input
                        autoFocus={(template.fields || []).length === 0}
                        type="text"
                        value={name}
                        maxLength={60}
                        onChange={(event) => setName(event.target.value)}
                        className={FIELD_CLASS}
                    />
                </Field>

                {(template.fields || []).map((field, index) => (
                    <Field
                        key={field.key}
                        label={field.required ? field.label : t('mcp.library.optionalField', { label: field.label })}
                        hint={field.help}
                    >
                        <input
                            autoFocus={index === 0}
                            type={field.secret ? 'password' : 'text'}
                            value={values[field.key] || ''}
                            onChange={(event) => setValues(current => ({ ...current, [field.key]: event.target.value }))}
                            className={`${FIELD_CLASS} ${field.secret ? '' : 'font-jetbrains'}`}
                            placeholder={field.placeholder}
                            autoComplete="off"
                            spellCheck={false}
                        />
                    </Field>
                ))}

                {(template.fields || []).length === 0 && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">{t('mcp.library.nothingToFill')}</p>
                )}
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            </form>
        </Sheet>
    );
}

function Shelf({ title, children }) {
    return (
        <section className="flex flex-col gap-2.5">
            <h3 className={HEADING}>{title}</h3>
            <div className={CARD_GRID}>{children}</div>
        </section>
    );
}

/** Standalone sheet browser kept for any caller opening the catalog in a sheet. */
export default function McpLibrary({ servers = [], dismiss, onClose, onAdd }) {
    const t = useT();
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [curated, setCurated] = useState([]);
    const [registry, setRegistry] = useState({ templates: [], error: '', searching: false, nextCursor: '' });
    const [picked, setPicked] = useState(null);

    useEffect(() => {
        let cancelled = false;
        window.api.agents.library({ query, category }).then((list) => { if (!cancelled) setCurated(list || []); }).catch(() => {});
        return () => { cancelled = true; };
    }, [query, category]);

    useEffect(() => {
        const needle = query.trim();
        if (needle.length < 2) {
            setRegistry({ templates: [], error: '', searching: false, nextCursor: '' });
            return undefined;
        }
        let cancelled = false;
        setRegistry(current => ({ ...current, searching: true }));
        const timer = setTimeout(() => {
            window.api.agents.librarySearch({ query: needle, limit: 24 }).then((found) => {
                if (cancelled) return;
                setRegistry({
                    templates: found?.templates || [],
                    error: found?.error || '',
                    searching: false,
                    nextCursor: found?.nextCursor || '',
                });
            }).catch((failure) => {
                if (!cancelled) setRegistry({ templates: [], error: failure.message, searching: false, nextCursor: '' });
            });
        }, 350);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [query]);

    const added = useCallback((template) => servers.some(server => server.template === template.id), [servers]);

    if (picked) {
        return (
            <ConnectorSetupSheet
                template={picked}
                servers={servers}
                dismiss={dismiss}
                onClose={onClose}
                onBack={() => setPicked(null)}
                onAdd={onAdd}
            />
        );
    }

    const empty = curated.length === 0 && !registry.searching && registry.templates.length === 0;

    return (
        <Sheet
            title={t('mcp.library.title')}
            subtitle={t('mcp.library.subtitle')}
            dismiss={dismiss}
            onClose={onClose}
            footer={<Button onClick={onClose}>{t('common.close')}</Button>}
        >
            <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <SearchField
                        value={query}
                        onChange={setQuery}
                        ariaLabel={t('mcp.library.search')}
                        placeholder={t('mcp.library.searchPlaceholder')}
                    />
                </div>
                <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-1 px-1">
                    {['', ...CATEGORIES].map(value => (
                        <button
                            key={value || 'all'}
                            type="button"
                            aria-pressed={category === value}
                            onClick={() => setCategory(value)}
                            className={`${CHIP} ${category === value ? CHIP_ON : CHIP_OFF}`}
                        >
                            {value ? t(`mcp.library.category.${value}`) : t('mcp.library.category.all')}
                        </button>
                    ))}
                </div>

                {curated.length > 0 && (
                    <Shelf title={t('mcp.library.shelfCurated')}>
                        {curated.map(template => (
                            <TemplateCard key={template.id} template={template} added={added(template)} onPick={setPicked} t={t} />
                        ))}
                    </Shelf>
                )}

                {(registry.searching || registry.templates.length > 0 || registry.error) && (
                    <Shelf title={registry.searching ? t('mcp.library.registrySearching') : t('mcp.library.registry', { count: registry.templates.length })}>
                        {registry.error && (
                            <p className="col-span-full text-xs text-amber-600 dark:text-amber-400">{registry.error}</p>
                        )}
                        {registry.templates.map(template => (
                            <TemplateCard key={template.id} template={template} added={added(template)} onPick={setPicked} t={t} />
                        ))}
                    </Shelf>
                )}

                {empty && (
                    <p className="py-10 text-center text-xs text-gray-500 dark:text-gray-400">{t('mcp.library.none')}</p>
                )}
            </div>
        </Sheet>
    );
}
