import SettingsPage from '../ui/SettingsPage';
import AssistantSection from '../AssistantSection';
import { useT } from '../../../i18n';

/**
 * Machine-wide AI runtimes, model visibility, CLI update checks and sign-in
 * accounts. Per-agent choices (default model, starred start and which accounts
 * a given agent uses) live in Agent Settings.
 */
export default function RuntimesPage() {
    const t = useT();

    return (
        <SettingsPage
            title={t('settings.runtimes.title')}
            description={t('settings.runtimes.desc')}
        >
            <AssistantSection />
        </SettingsPage>
    );
}
