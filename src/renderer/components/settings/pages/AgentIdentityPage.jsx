import SettingsPage from '../ui/SettingsPage';
import AgentIdentitySection from '../AgentIdentitySection';
import { useT } from '../../../i18n';

/** One agent's appearance, name, short description and standing instructions. */
export default function AgentIdentityPage({ agent }) {
    const t = useT();
    const name = agent?.name || t('agents.agent');

    return (
        <SettingsPage
            title={t('settings.agentIdentity.title')}
            description={t('settings.agentIdentity.desc', { name })}
        >
            <AgentIdentitySection agentId={agent?.id || ''} />
        </SettingsPage>
    );
}
