import SettingsPage from '../ui/SettingsPage';
import SettingCard from '../ui/SettingCard';
import SettingRow from '../ui/SettingRow';
import LoadingCard from '../ui/LoadingCard';
import Button from '../../ui/Button';
import ModelsCard from '../ModelsCard';
import AccountsCard from '../AccountsCard';
import useAssistantSettings from '../useAssistantSettings';
import { PROVIDER_ORDER } from '../../../lib/ai-catalog';
import { useT } from '../../../i18n';

/**
 * Which default model, starred start, and machine accounts one agent uses.
 * Enabling runtimes and managing the machine's accounts live in App Settings.
 */
export default function AgentModelPage({ agent, onOpenAppSettings }) {
    const t = useT();
    const name = agent?.name || t('agents.agent');
    const { settings, update } = useAssistantSettings(agent?.id || '');

    const activated = settings
        ? PROVIDER_ORDER.filter(provider => (settings.providers || []).includes(provider))
        : [];

    return (
        <SettingsPage
            title={t('settings.agentModel.title')}
            description={t('settings.agentModel.desc', { name })}
        >
            {!settings ? (
                <LoadingCard />
            ) : activated.length === 0 ? (
                <SettingCard>
                    <SettingRow
                        align="center"
                        title={t('settings.agentModel.noRuntimes')}
                        description={t('settings.agentModel.noRuntimesDesc')}
                        control={onOpenAppSettings && (
                            <Button size="sm" variant="secondary" onClick={() => onOpenAppSettings('runtimes')}>
                                {t('settings.agentModel.openRuntimes')}
                            </Button>
                        )}
                    />
                </SettingCard>
            ) : (
                <>
                    <ModelsCard mode="agent" settings={settings} onSettings={update} />
                    <AccountsCard
                        mode="agent"
                        providers={activated}
                        settings={settings}
                        onSettings={update}
                        onManageAccounts={onOpenAppSettings ? () => onOpenAppSettings('accounts') : undefined}
                    />
                </>
            )}
        </SettingsPage>
    );
}
