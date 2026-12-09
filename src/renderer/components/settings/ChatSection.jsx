import { useCallback, useState } from 'react';
import SettingCard from './ui/SettingCard';
import SettingRow from './ui/SettingRow';
import LoadingCard from './ui/LoadingCard';
import Toggle from './ui/Toggle';
import SegmentedControl from '../ui/SegmentedControl';
import ConfirmDialog from '../ui/ConfirmDialog';
import DoneSoundCard from './DoneSoundCard';
import useAssistantSettings, { FIELD_CLASS } from './useAssistantSettings';
import { useT } from '../../i18n';

/**
 * App-wide chat preferences: whether tool calls fold into grouped rows,
 * how long conversation history is kept on this machine, and the sound played
 * when a task finishes. Per-agent quick prompts and memory toggles live in
 * Agent Settings.
 */

/** The periods the history can be kept for. 0 is forever, and the default. */
const HISTORY_PERIODS = [0, 30, 90, 365];

export default function ChatSection() {
    const t = useT();
    const { settings, update } = useAssistantSettings();

    /**
     * A shorter period deletes conversations the moment it is chosen, so it
     * is asked about first. A longer one, or forever, deletes nothing.
     */
    const [confirming, setConfirming] = useState(null);
    const currentDays = Number(settings?.historyDays) || 0;
    const chooseHistory = useCallback((next) => {
        const shorter = next > 0 && (currentDays === 0 || next < currentDays);
        if (!shorter) {
            update({ historyDays: next });
            return;
        }
        setConfirming({
            title: t('settings.chat.historyConfirmTitle'),
            message: t('settings.chat.historyConfirmMessage', { count: next }),
            confirmLabel: t('settings.chat.historyConfirm'),
            onConfirm: () => {
                setConfirming(null);
                update({ historyDays: next });
            },
        });
    }, [currentDays, update, t]);

    if (!settings) return <LoadingCard />;

    return (
        <>
            <SettingCard>
                <SettingRow
                    align="center"
                    title={t('settings.assistant.groupToolCalls')}
                    description={t('settings.assistant.groupToolCallsDesc')}
                    control={
                        <Toggle
                            ariaLabel={t('settings.assistant.groupToolCalls')}
                            checked={settings.groupToolCalls !== false}
                            onChange={(value) => update({ groupToolCalls: value })}
                        />
                    }
                />
            </SettingCard>

            <SettingCard>
                <SettingRow
                    align="center"
                    title={t('settings.chat.history')}
                    description={t(currentDays > 0
                        ? 'settings.chat.historyDescLimited'
                        : 'settings.chat.historyDesc')}
                    control={
                        <SegmentedControl
                            ariaLabel={t('settings.chat.history')}
                            value={HISTORY_PERIODS.includes(currentDays) ? currentDays : 0}
                            onChange={chooseHistory}
                            segments={HISTORY_PERIODS.map(days => ({
                                value: days,
                                label: days === 0
                                    ? t('settings.chat.historyForever')
                                    : days === 365
                                        ? t('settings.chat.historyYear')
                                        : t('settings.chat.historyDays', { count: days }),
                            }))}
                        />
                    }
                />
            </SettingCard>

            <DoneSoundCard settings={settings} update={update} fieldClass={FIELD_CLASS} />

            {confirming && <ConfirmDialog {...confirming} onCancel={() => setConfirming(null)} />}
        </>
    );
}
