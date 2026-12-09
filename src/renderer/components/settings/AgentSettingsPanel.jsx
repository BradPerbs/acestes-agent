import { memo, useCallback, useEffect, useState } from 'react';
import AgentSettingsNav, { AGENT_SETTINGS_CATEGORIES, AGENT_SETTINGS_JUMP } from './AgentSettingsNav';
import { StackedProvider } from './ui/stacked';
import useNarrow from '../../hooks/useNarrow';
import AgentIdentityPage from './pages/AgentIdentityPage';
import AgentModelPage from './pages/AgentModelPage';
import AgentPermissionsPage from './pages/AgentPermissionsPage';
import AgentCapabilitiesPage from './pages/AgentCapabilitiesPage';
import AgentChatPage from './pages/AgentChatPage';

const PAGES = {
    identity: AgentIdentityPage,
    model: AgentModelPage,
    permissions: AgentPermissionsPage,
    capabilities: AgentCapabilitiesPage,
    chat: AgentChatPage,
};

const NARROW = [780, 660];
const CATEGORY_KEY = 'agentSettings.category';

const readCategory = () => {
    const saved = localStorage.getItem(CATEGORY_KEY);
    return AGENT_SETTINGS_CATEGORIES.some(category => category.id === saved) ? saved : 'identity';
};

/**
 * Per-agent settings shell: an agent switcher and category list on the left,
 * one agent-scoped page on the right. Kept separate from App Settings so
 * per-agent configuration and machine-wide preferences never mix.
 */
function AgentSettingsPanel({ agentId = '', agents = [], onSelectAgent, onOpenAppSettings }) {
    const [category, setCategory] = useState(readCategory);
    const [panelRef, [railed, stacked]] = useNarrow(NARROW);

    const changeCategory = useCallback((next) => {
        setCategory(next);
        localStorage.setItem(CATEGORY_KEY, next);
    }, []);

    useEffect(() => {
        const onJump = () => setCategory(readCategory());
        window.addEventListener(AGENT_SETTINGS_JUMP, onJump);
        return () => window.removeEventListener(AGENT_SETTINGS_JUMP, onJump);
    }, []);

    const agent = agents.find(entry => entry.id === agentId) || agents[0] || null;
    const Page = PAGES[category] || PAGES.identity;

    return (
        <div ref={panelRef} className="flex items-start gap-6" id="agent-settings-panel">
            <AgentSettingsNav
                active={category}
                onChange={changeCategory}
                agent={agent}
                agents={agents}
                onSelectAgent={onSelectAgent}
                collapsed={railed}
            />

            <div className="flex-1 min-w-0 max-w-3xl pb-8">
                <StackedProvider value={stacked}>
                    <Page agent={agent} onOpenAppSettings={onOpenAppSettings} />
                </StackedProvider>
            </div>
        </div>
    );
}

export default memo(AgentSettingsPanel);
