import SettingsPage from '../ui/SettingsPage';
import ChatSection from '../ChatSection';
import { useT } from '../../../i18n';

/** App-wide chat display, history retention and notification sounds. */
export default function ChatPage() {
    const t = useT();

    return (
        <SettingsPage
            title={t('settings.chat.appTitle')}
            description={t('settings.chat.appDesc')}
        >
            <ChatSection />
        </SettingsPage>
    );
}
