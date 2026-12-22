import SettingsPage from '../ui/SettingsPage';
import LoadingCard from '../ui/LoadingCard';
import BuddyCard from '../BuddyCard';
import BuddyLookCard from '../BuddyLookCard';
import PersonaPlexCard from '../PersonaPlexCard';
import SpokenVoiceCard from '../SpokenVoiceCard';
import VoiceCard from '../VoiceCard';
import useAssistantSettings, { FIELD_CLASS } from '../useAssistantSettings';
import { useT } from '../../../i18n';

/**
 * Buddy: the desktop notch and cursor mark, the voice it answers in out loud
 * (this computer's, ElevenLabs or OpenRouter), and voice input (the composer's
 * microphone and Buddy's Ctrl+Alt). All three belong to the machine and work
 * together, so they live on one page rather than split across Agentic Use and
 * Voice.
 */
export default function BuddyPage() {
    const t = useT();
    const { settings, update } = useAssistantSettings();
    // The desktop notch and cursor mark need the Windows or macOS helper.
    const desktop = ['win32', 'darwin'].includes(window.api.platform);

    return (
        <SettingsPage title={t('settings.buddyPage.title')} description={t('settings.buddyPage.desc')}>
            {settings ? (
                <>
                    {desktop && <BuddyCard settings={settings} update={update} />}
                    {desktop && <PersonaPlexCard settings={settings} update={update} />}
                    {desktop && <BuddyLookCard settings={settings} update={update} />}
                    <SpokenVoiceCard settings={settings} update={update} />
                    <VoiceCard settings={settings} update={update} fieldClass={FIELD_CLASS} />
                </>
            ) : (
                <LoadingCard />
            )}
        </SettingsPage>
    );
}
