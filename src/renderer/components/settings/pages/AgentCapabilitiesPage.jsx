import SettingsPage from '../ui/SettingsPage';
import AgenticSection from '../AgenticSection';
import { useT } from '../../../i18n';

/** What one agent can reach and operate: servers, local files, desktop apps, cloud sandboxes and tools. */
export default function AgentCapabilitiesPage({ agent }) {
    const t = useT();
    const name = agent?.name || t('agents.agent');

    return (
        <SettingsPage
            title={t('settings.agentCapabilities.title')}
            description={t('settings.agentic.desc', { name })}
        >
            <AgenticSection agentId={agent?.id || ''} />
        </SettingsPage>
    );
}
