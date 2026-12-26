import { Fragment, memo, useCallback, useRef } from 'react';
import {
    SlidersHorizontalIcon,
    CloudIcon,
    PaintBoardIcon,
    ServerStack01Icon,
    ShieldKeyIcon,
    Archive01Icon,
    InformationCircleIcon,
    CpuIcon,
    BubbleChatIcon,
    SmartPhone01Icon,
    ComputerPhoneSyncIcon,
    AiVoiceIcon,
} from 'hugeicons-react';
import Tooltip from '../ui/Tooltip';
import { useT } from '../../i18n';

/**
 * The app-wide settings categories, in the order they are shown. Every item
 * here belongs to the app or this computer as a whole; per-agent settings live
 * in AgentSettingsPanel.
 */
export const SETTINGS_CATEGORIES = [
    { id: 'general', icon: SlidersHorizontalIcon, group: 'app' },
    { id: 'cloud', icon: CloudIcon, group: 'app' },
    { id: 'runtimes', icon: CpuIcon, group: 'ai' },
    { id: 'chat', icon: BubbleChatIcon, group: 'ai' },
    // Buddy: the desktop notch, spoken voice (TTS) and voice input (STT).
    { id: 'buddy', icon: AiVoiceIcon, group: 'ai' },
    // Reaching agents from a chat app, through a bot of the user's own.
    { id: 'channels', icon: SmartPhone01Icon, group: 'ai' },
    // The user's other computers with Acestes on them, as one fleet.
    { id: 'devices', icon: ComputerPhoneSyncIcon, group: 'ai' },
    // Appearance, SSH & Servers, Security, Backup, About.
    { id: 'appearance', icon: PaintBoardIcon, group: 'machine' },
    { id: 'servers', icon: ServerStack01Icon, group: 'machine' },
    { id: 'security', icon: ShieldKeyIcon, group: 'machine' },
    { id: 'backup', icon: Archive01Icon, group: 'machine' },
    { id: 'about', icon: InformationCircleIcon, group: 'machine' },
];

/**
 * Which page a jump into App Settings for one card lands on.
 */
const FOCUS_CATEGORY = {
    cloud: 'cloud',
    runtimes: 'runtimes',
    accounts: 'runtimes',
    chat: 'chat',
    devices: 'devices',
    voice: 'buddy',
    buddy: 'buddy',
};

export const categoryForFocus = (focus) => FOCUS_CATEGORY[focus] || 'runtimes';

/**
 * Sent on the window when something outside settings asks for one of its
 * pages. Settings stays mounted behind a conversation tab, so a jump made
 * while it is already open would otherwise land on whatever page was up.
 */
export const SETTINGS_JUMP = 'settings-jump';

function SettingsNav({ active, onChange, collapsed = false }) {
    const listRef = useRef(null);
    const t = useT();

    const handleKeyDown = useCallback((event) => {
        const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;

        event.preventDefault();

        const total = SETTINGS_CATEGORIES.length;
        const current = SETTINGS_CATEGORIES.findIndex(category => category.id === active);
        const next = (current + step + total) % total;

        onChange(SETTINGS_CATEGORIES[next].id);
        listRef.current?.querySelectorAll('button')[next]?.focus();
    }, [active, onChange]);

    return (
        <nav
            ref={listRef}
            aria-label={t('settings.nav.aria')}
            onKeyDown={handleKeyDown}
            className={`sticky top-0 shrink-0 flex flex-col gap-0.5 ${collapsed ? 'w-9' : 'w-40'}`}
        >
            {SETTINGS_CATEGORIES.map(({ id, icon: Icon, group }, index) => {
                const isActive = id === active;
                const label = t(`settings.nav.${id}`);
                const startsGroup = index > 0 && SETTINGS_CATEGORIES[index - 1].group !== group;
                const rule = startsGroup && (
                    <div
                        role="separator"
                        aria-hidden="true"
                        className={`my-1.5 h-px bg-black/[0.06] dark:bg-white/[0.06] ${collapsed ? 'mx-1.5' : 'mx-3'}`}
                    />
                );

                const button = (
                    <button
                        key={id}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={collapsed ? label : undefined}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onChange(id)}
                        className={`flex items-center h-9 rounded-full text-left outline-none
                            text-sm transition-colors
                            focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                            ${collapsed ? 'w-9 justify-center' : 'gap-2.5 px-3.5'}
                            ${isActive
                                ? 'bg-black/[0.075] dark:bg-surface-control text-gray-900 dark:text-white font-semibold'
                                : 'text-gray-600 dark:text-gray-400 hover:bg-black/[0.04] dark:hover:bg-surface-control/60 hover:text-gray-900 dark:hover:text-white'
                            }`}
                    >
                        <Icon size={17} strokeWidth={isActive ? 2 : 1.5} className="shrink-0" />
                        {!collapsed && label}
                    </button>
                );

                return (
                    <Fragment key={id}>
                        {rule}
                        {collapsed
                            ? <Tooltip label={label} placement="right">{button}</Tooltip>
                            : button}
                    </Fragment>
                );
            })}
        </nav>
    );
}

export default memo(SettingsNav);
