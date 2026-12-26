import { Fragment, memo, useCallback, useMemo, useRef } from 'react';
import {
    ArrowDown01Icon,
    AiChipIcon,
    BubbleChatIcon,
    CursorMagicSelection01Icon,
    UserShield01Icon,
} from 'hugeicons-react';
import AgentMark from '../assistant/AgentMark';
import PanelMenu from '../assistant/PanelMenu';
import Tooltip from '../ui/Tooltip';
import { useT } from '../../i18n';

const AgentIcon = ({ size = 17, className = '' }) => (
    <AgentMark size={size + 3} mono className={className} />
);

/**
 * The per-agent settings categories, in the order they appear in Agent Settings.
 */
export const AGENT_SETTINGS_CATEGORIES = [
    { id: 'identity', icon: AgentIcon },
    { id: 'model', icon: AiChipIcon },
    { id: 'permissions', icon: UserShield01Icon },
    { id: 'capabilities', icon: CursorMagicSelection01Icon },
    { id: 'chat', icon: BubbleChatIcon },
];

const AGENT_FOCUS_CATEGORY = {
    identity: 'identity',
    look: 'identity',
    instructions: 'identity',
    model: 'model',
    starred: 'model',
    agentAccounts: 'model',
    permissions: 'permissions',
    sandbox: 'permissions',
    hooks: 'permissions',
    capabilities: 'capabilities',
    agentic: 'capabilities',
    chat: 'chat',
    quickPrompts: 'chat',
    memory: 'chat',
};

export const AGENT_FOCUSES = new Set(Object.keys(AGENT_FOCUS_CATEGORY));

export const agentCategoryForFocus = (focus) => AGENT_FOCUS_CATEGORY[focus] || 'identity';

/** Dispatched on window when a jump targets a category inside Agent Settings. */
export const AGENT_SETTINGS_JUMP = 'agent-settings-jump';

function AgentSettingsNav({ active, onChange, agent, agents = [], onSelectAgent, collapsed = false }) {
    const listRef = useRef(null);
    const t = useT();

    const handleKeyDown = useCallback((event) => {
        const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;

        event.preventDefault();

        const total = AGENT_SETTINGS_CATEGORIES.length;
        const current = AGENT_SETTINGS_CATEGORIES.findIndex(category => category.id === active);
        const next = (current + step + total) % total;

        onChange(AGENT_SETTINGS_CATEGORIES[next].id);
        listRef.current?.querySelectorAll('[data-agent-nav-item]')[next]?.focus();
    }, [active, onChange]);

    const switcherSections = useMemo(() => [
        {
            heading: t('agents.heading'),
            value: agent?.id || '',
            onChange: (id) => onSelectAgent?.(id),
            options: agents.map(entry => ({
                value: entry.id,
                label: entry.name,
                hint: entry.description || undefined,
                icon: <AgentMark size={14} look={entry} />,
            })),
        },
    ], [agents, agent?.id, onSelectAgent, t]);

    const agentName = agent?.name || t('agents.agent');

    return (
        <nav
            ref={listRef}
            aria-label={t('settings.agentNav.aria')}
            onKeyDown={handleKeyDown}
            className={`sticky top-0 shrink-0 flex flex-col gap-0.5 ${collapsed ? 'w-9' : 'w-44'}`}
        >
            {/* Explicit agent switcher so it is always clear which agent is being configured. */}
            <div className="mb-1.5">
                {agents.length > 1 ? (
                    <PanelMenu
                        portal
                        side={collapsed ? 'right' : 'bottom'}
                        menuClassName="w-60"
                        sections={switcherSections}
                        trigger={({ open, toggle }) => {
                            const triggerButton = (
                                <button
                                    type="button"
                                    aria-label={agentName}
                                    aria-haspopup="menu"
                                    aria-expanded={open}
                                    onClick={toggle}
                                    className={`w-full flex items-center rounded-full transition-colors outline-none
                                        focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                                        ${collapsed
                                            ? 'w-9 h-9 justify-center'
                                            : 'gap-2.5 px-3 py-2 text-left'}
                                        ${open
                                            ? 'bg-black/[0.08] dark:bg-surface-control'
                                            : 'bg-black/[0.045] dark:bg-surface-control/70 hover:bg-black/[0.075] dark:hover:bg-surface-control'}`}
                                >
                                    <span className="shrink-0 flex items-center justify-center">
                                        <AgentMark size={20} look={agent} />
                                    </span>
                                    {!collapsed && (
                                        <>
                                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 dark:text-white">
                                                {agentName}
                                            </span>
                                            <ArrowDown01Icon
                                                size={13}
                                                strokeWidth={2}
                                                className="shrink-0 text-gray-400 dark:text-neutral-500"
                                            />
                                        </>
                                    )}
                                </button>
                            );
                            return collapsed
                                ? <Tooltip label={agentName} placement="right" enabled={!open}>{triggerButton}</Tooltip>
                                : triggerButton;
                        }}
                    />
                ) : (
                    <div
                        className={`flex items-center rounded-full bg-black/[0.045] dark:bg-surface-control/70
                            ${collapsed ? 'w-9 h-9 justify-center' : 'gap-2.5 px-3 py-2'}`}
                    >
                        <span className="shrink-0 flex items-center justify-center">
                            <AgentMark size={20} look={agent} />
                        </span>
                        {!collapsed && (
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 dark:text-white">
                                {agentName}
                            </span>
                        )}
                    </div>
                )}
            </div>

            {AGENT_SETTINGS_CATEGORIES.map(({ id, icon: Icon }) => {
                const isActive = id === active;
                const label = t(`settings.agentNav.${id}`);
                const button = (
                    <button
                        key={id}
                        type="button"
                        data-agent-nav-item=""
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={collapsed ? label : undefined}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onChange(id)}
                        className={`flex items-center h-9 rounded-full text-left outline-none
                            text-sm transition-colors
                            focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                            ${collapsed ? 'w-9 justify-center' : 'gap-2.5 px-3.5'}
                            ${isActive
                                ? 'bg-black/[0.075] dark:bg-surface-control text-gray-900 dark:text-white font-semibold'
                                : 'text-gray-600 dark:text-gray-400 hover:bg-black/[0.04] dark:hover:bg-surface-control/60 hover:text-gray-900 dark:hover:text-white'
                            }`}
                    >
                        <Icon size={17} strokeWidth={isActive ? 2 : 1.5} className="shrink-0" />
                        {!collapsed && label}
                    </button>
                );

                return (
                    <Fragment key={id}>
                        {collapsed
                            ? <Tooltip label={label} placement="right">{button}</Tooltip>
                            : button}
                    </Fragment>
                );
            })}
        </nav>
    );
}

export default memo(AgentSettingsNav);
