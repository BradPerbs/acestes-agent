import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ArrowDown01Icon,
    CommandLineIcon,
    FlashIcon,
    FolderUnlockedIcon,
    SecurityCheckIcon,
    Shield01Icon,
} from 'hugeicons-react';
import PanelMenu from '../assistant/PanelMenu';
import ModelMenu from '../assistant/ModelMenu';
import { AgentPicker } from '../home/OctopusBar';
import ProviderMark from '../../lib/provider-marks';
import { EFFORTS, PROVIDER_ORDER, effortLabel } from '../../lib/ai-catalog';
import { useT } from '../../i18n';

/**
 * Chat-native runner controls for Schedules.
 *
 * Uses the exact same visual language and components as the chat composer:
 *   - AgentPicker (from Home/Octopus) when multiple Acestes agents exist
 *   - PanelMenu with the exact chat approval modes (Ask every time, Read-only,
 *     Workspace only, Yolo Mode, Full Access)
 *   - The real chat ModelMenu (ProviderMark, searchable runtimes, accounts,
 *     and the interactive EffortSlider)
 */

const NORMALIZE_APPROVAL = {
    writes: 'park',
    never: 'full',
};

export function normalizeApproval(value) {
    return NORMALIZE_APPROVAL[value] || value || 'park';
}

export const PERMISSION_META = {
    always: {
        value: 'always',
        labelKey: 'assistant.approvalAlways',
        hintKey: 'assistant.approvalAlwaysHint',
        icon: SecurityCheckIcon,
        loud: false,
    },
    'read-only': {
        value: 'read-only',
        labelKey: 'jobs.approvals.readOnlyLabel',
        hintKey: 'jobs.approvals.readOnlyHint',
        icon: Shield01Icon,
        loud: false,
    },
    park: {
        value: 'park',
        labelKey: 'assistant.approvalWrites',
        hintKey: 'assistant.approvalWritesHint',
        icon: Shield01Icon,
        loud: false,
    },
    full: {
        value: 'full',
        labelKey: 'assistant.approvalNever',
        hintKey: 'assistant.approvalNeverHint',
        icon: FlashIcon,
        loud: true,
    },
    unrestricted: {
        value: 'unrestricted',
        labelKey: 'assistant.approvalFull',
        hintKey: 'assistant.approvalFullHint',
        icon: FolderUnlockedIcon,
        loud: true,
    },
    allowlist: {
        value: 'allowlist',
        labelKey: 'jobs.approvals.allowlist',
        hintKey: 'jobs.approvals.allowlist.note',
        icon: CommandLineIcon,
        loud: false,
    },
};

const MENU_ORDER = ['always', 'read-only', 'park', 'full', 'unrestricted'];

/** Compact permission badge on Schedule cards, matching chat's icons and names. */
export function PermissionBadge({ value = 'park', t }) {
    const key = normalizeApproval(value);
    const meta = PERMISSION_META[key] || PERMISSION_META.park;
    const Icon = meta.icon;
    return (
        <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium
                ${meta.loud
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                    : 'bg-black/[0.055] dark:bg-white/[0.08] text-gray-600 dark:text-gray-300'}`}
        >
            <Icon size={12} strokeWidth={1.75} className="shrink-0" />
            <span>{t(meta.labelKey)}</span>
        </span>
    );
}

/** Turn raw structured model IDs (e.g. `byok:<connId>:<model>` or `desktop:<bridge>:<rt>:<acct>:<model>`) into a clean display label. */
export function formatModelBadgeLabel(model, modelLabel = '') {
    const explicit = String(modelLabel || '').trim();
    if (explicit) return explicit;
    const raw = String(model || '').trim();
    if (!raw) return '';
    if (raw.startsWith('byok:')) {
        const rest = raw.slice('byok:'.length);
        const colon = rest.indexOf(':');
        if (colon > 0 && colon < rest.length - 1) {
            return rest.slice(colon + 1).trim();
        }
    }
    if (raw.startsWith('desktop:')) {
        const rest = raw.slice('desktop:'.length);
        const first = rest.indexOf(':');
        const second = first > 0 ? rest.indexOf(':', first + 1) : -1;
        const third = second > 0 ? rest.indexOf(':', second + 1) : -1;
        if (third > 0 && third < rest.length - 1) {
            return rest.slice(third + 1).trim();
        }
    }
    return raw;
}

/** Compact model + effort badge on Schedule and Task cards, matching the composer chip. */
export function ModelBadge({ provider, model, modelLabel = '', effort, t }) {
    if (!model && !modelLabel && !effort) return null;
    const stop = effort ? EFFORTS.find(item => item.value === effort) : null;
    const effortText = stop ? effortLabel(stop) : effort;
    const displayModel = formatModelBadgeLabel(model, modelLabel);
    const labelText = displayModel || t('jobs.detail.agentDefault');
    return (
        <span
            title={effortText ? `${labelText} · ${effortText}` : labelText}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium
                bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300 max-w-[16rem]"
        >
            {provider && (
                <span className="shrink-0 flex items-center">
                    <ProviderMark provider={provider} size={12} />
                </span>
            )}
            <span className="truncate">{labelText}</span>
            {effortText && (
                <span className="shrink-0 opacity-65">{effortText}</span>
            )}
        </span>
    );
}

/** Chat-style approval chip using PanelMenu (exact same icons, names, and hover/amber states as chat). */
export function ScheduleApprovalMenu({ value = 'park', onChange }) {
    const t = useT();
    const currentKey = normalizeApproval(value);
    const current = PERMISSION_META[currentKey] || PERMISSION_META.park;
    const CurrentIcon = current.icon;

    const keys = currentKey === 'allowlist' ? [...MENU_ORDER, 'allowlist'] : MENU_ORDER;
    const options = keys.map((key) => {
        const meta = PERMISSION_META[key];
        const Icon = meta.icon;
        return {
            value: meta.value,
            label: t(meta.labelKey),
            hint: t(meta.hintKey),
            icon: <Icon size={14} strokeWidth={1.5} />,
        };
    });

    return (
        <PanelMenu
            portal
            direction="down"
            align="left"
            menuClassName="w-60"
            sections={[{
                value: currentKey,
                onChange,
                options,
            }]}
            trigger={({ open, toggle }) => (
                <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-label={t('assistant.approvalsLabel', { mode: t(current.labelKey) })}
                    onClick={toggle}
                    title={t('assistant.approvalsLabel', { mode: t(current.labelKey) })}
                    className={`h-7 pl-2 pr-1.5 rounded-xl flex items-center gap-1 text-[11px] font-medium transition-colors
                        outline-none focus-visible:ring-2
                        focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                        ${current.loud
                            ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                            : open
                                ? 'bg-gray-100 dark:bg-white/[0.08] text-gray-900 dark:text-gray-100'
                                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/[0.06] hover:text-gray-700 dark:hover:text-gray-200'}`}
                >
                    <CurrentIcon size={14} strokeWidth={1.6} className="shrink-0" />
                    <span>{t(current.labelKey)}</span>
                    <ArrowDown01Icon
                        size={11}
                        strokeWidth={2}
                        className={`shrink-0 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                </button>
            )}
        />
    );
}

/** Load an agent's runtime settings and catalogs so the real chat ModelMenu works directly. */
function useAgentModelMenu(agentId) {
    const [agentSettings, setAgentSettings] = useState(null);
    const [catalogs, setCatalogs] = useState({});
    const [loading, setLoading] = useState(false);

    const read = useCallback(async (onlyProviders = null, refresh = false) => {
        if (!window.api?.ai?.status) return;
        setLoading(true);
        try {
            const status = await window.api.ai.status(agentId);
            if (!status) return;
            const settings = status.agentSettings || status.settings || {};
            setAgentSettings(settings);
            const active = PROVIDER_ORDER.filter(name => (settings.providers || []).includes(name));
            const list = active.length > 0 ? active : (settings.provider ? [settings.provider] : []);

            const baseCatalogs = refresh ? {} : { ...(status.catalogs || {}) };
            if (!refresh) setCatalogs(current => ({ ...current, ...baseCatalogs }));

            const targets = Array.isArray(onlyProviders) && onlyProviders.length > 0
                ? onlyProviders
                : (refresh ? list : list.filter(p => !Array.isArray(baseCatalogs[p]) || baseCatalogs[p].length === 0));

            if (targets.length === 0 || !window.api?.ai?.models) return;
            const fetched = await Promise.all(targets.map(provider => (
                window.api.ai.models({ provider, refresh })
                    .then(rows => [provider, Array.isArray(rows) ? rows : []])
                    .catch(() => [provider, []])
            )));
            setCatalogs(current => ({ ...current, ...Object.fromEntries(fetched) }));
        } finally {
            setLoading(false);
        }
    }, [agentId]);

    useEffect(() => {
        read(null, false);
    }, [read]);

    const providers = useMemo(() => {
        const list = PROVIDER_ORDER.filter(name => (agentSettings?.providers || []).includes(name));
        return list.length > 0 ? list : (agentSettings?.provider ? [agentSettings.provider] : []);
    }, [agentSettings]);

    return {
        agentSettings,
        catalogs,
        providers,
        loading,
        onRefresh: (missing) => read(missing, !missing),
    };
}

/** The real chat ModelMenu (with EffortSlider) wired to a Schedule's provider/model/effort. */
export function ScheduleModelMenu({ agentId, provider, model, effort, onChange, accent }) {
    const { agentSettings, catalogs, providers, loading, onRefresh } = useAgentModelMenu(agentId);

    const effectiveSettings = useMemo(() => {
        if (!agentSettings) return null;
        return {
            ...agentSettings,
            provider: provider || agentSettings.provider,
            model: model || agentSettings.model,
            effort: effort || agentSettings.effort,
        };
    }, [agentSettings, provider, model, effort]);

    if (!effectiveSettings) return null;

    const handleChange = (patch) => {
        onChange({
            provider: patch.provider !== undefined ? patch.provider : provider,
            model: patch.model !== undefined ? patch.model : model,
            effort: patch.effort !== undefined ? patch.effort : effort,
        });
    };

    return (
        <ModelMenu
            portal
            placement="down"
            settings={effectiveSettings}
            catalogs={catalogs}
            providers={providers}
            loading={loading}
            onRefresh={onRefresh}
            onChange={handleChange}
            accent={accent}
        />
    );
}

/**
 * The Schedule prompt box, built directly in the chat composer's design language:
 *   - Top bar (when >1 agent): AgentPicker chip
 *   - Center: borderless prompt textarea
 *   - Bottom bar: Permissions chip on the left, Model & Effort chip on the right
 */
export function ScheduleComposer({
    agents = [],
    agentId = '',
    onAgentChange,
    prompt = '',
    onPromptChange,
    placeholder = '',
    provider = '',
    model = '',
    effort = '',
    onModelChange,
    approvals = 'park',
    onApprovalsChange,
}) {
    const t = useT();
    const targetAgent = useMemo(
        () => agents.find(entry => entry.id === agentId) || agents[0] || null,
        [agents, agentId],
    );

    return (
        <div
            className="rounded-2xl border border-gray-200 dark:border-white/[0.1]
                bg-white dark:bg-surface-base
                focus-within:border-gray-300 dark:focus-within:border-white/[0.2]
                transition-colors"
        >
            {agents.length > 1 && targetAgent && typeof onAgentChange === 'function' && (
                <div className="flex items-center gap-1.5 px-3 pt-2 pb-1.5 border-b border-gray-100 dark:border-white/[0.06]">
                    <span className="text-[11px] text-gray-400 dark:text-neutral-500">{t('jobs.agent')}</span>
                    <AgentPicker agents={agents} target={targetAgent} onPick={onAgentChange} />
                </div>
            )}

            <textarea
                rows={prompt.length > 360 ? 7 : 4}
                value={prompt}
                onChange={e => onPromptChange(e.target.value)}
                placeholder={placeholder}
                className="block w-full px-3.5 pt-2.5 pb-1.5 bg-transparent resize-y outline-none
                    text-[13px] leading-relaxed text-gray-900 dark:text-white
                    placeholder:text-gray-400 dark:placeholder:text-gray-600"
            />

            <div className="flex flex-wrap items-center gap-1 px-2 pb-2 pt-1">
                <ScheduleApprovalMenu value={approvals} onChange={onApprovalsChange} />
                <div className="ml-auto flex items-center gap-1">
                    <ScheduleModelMenu
                        agentId={agentId}
                        provider={provider}
                        model={model}
                        effort={effort}
                        onChange={onModelChange}
                        accent={targetAgent?.accent || targetAgent?.color}
                    />
                </div>
            </div>
        </div>
    );
}

/** Compact chat-composer toolbar strip for Schedule templates (no duplicate prompt textarea). */
export function ScheduleRunnerBar({
    agents = [],
    agentId = '',
    onAgentChange,
    provider = '',
    model = '',
    effort = '',
    onModelChange,
    approvals = 'read-only',
    onApprovalsChange,
}) {
    const targetAgent = useMemo(
        () => agents.find(entry => entry.id === agentId) || agents[0] || null,
        [agents, agentId],
    );

    return (
        <div
            className="rounded-2xl border border-gray-200 dark:border-white/[0.1]
                bg-white dark:bg-surface-base px-2.5 py-2 flex flex-wrap items-center gap-1.5"
        >
            {agents.length > 1 && targetAgent && typeof onAgentChange === 'function' && (
                <>
                    <AgentPicker agents={agents} target={targetAgent} onPick={onAgentChange} />
                    <span aria-hidden="true" className="h-4 w-px bg-gray-200 dark:bg-white/[0.08] mx-0.5" />
                </>
            )}
            <ScheduleApprovalMenu value={approvals} onChange={onApprovalsChange} />
            <div className="ml-auto flex items-center gap-1">
                <ScheduleModelMenu
                    agentId={agentId}
                    provider={provider}
                    model={model}
                    effort={effort}
                    onChange={onModelChange}
                    accent={targetAgent?.accent || targetAgent?.color}
                />
            </div>
        </div>
    );
}
