import SettingsPage from '../ui/SettingsPage';
import AgentChatSection from '../AgentChatSection';
import { useT } from '../../../i18n';

/** Per-agent chat quick prompts and memory toggles. */
export default function AgentChatPage({ agent }) {
    const t = useT();
    const name = agent?.name || t('agents.agent');

    return (
        <SettingsPage
            title={t('settings.agentChat.title')}
            description={t('settings.agentChat.desc', { name })}
        >
            <AgentChatSection agentId={agent?.id || ''} />
        </SettingsPage>
    );
}
