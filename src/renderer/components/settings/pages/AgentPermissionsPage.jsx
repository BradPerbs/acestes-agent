import SettingsPage from '../ui/SettingsPage';
import PermissionsSection from '../PermissionsSection';
import { useT } from '../../../i18n';

/** What one agent may do without asking: approvals, command lists, sandbox and hooks. */
export default function AgentPermissionsPage({ agent }) {
    const t = useT();
    const name = agent?.name || t('agents.agent');

    return (
        <SettingsPage
            title={t('settings.permissions.title')}
            description={t('settings.permissions.desc', { name })}
        >
            <PermissionsSection agentId={agent?.id || ''} />
        </SettingsPage>
    );
}
