import { memo, useCallback, useEffect, useState } from 'react';
import SettingsNav, { SETTINGS_CATEGORIES, SETTINGS_JUMP } from './SettingsNav';
import { StackedProvider } from './ui/stacked';
import useNarrow from '../../hooks/useNarrow';
import GeneralPage from './pages/GeneralPage';
import CloudPage from './pages/CloudPage';
import RuntimesPage from './pages/RuntimesPage';
import ChatPage from './pages/ChatPage';
import BuddyPage from './pages/BuddyPage';
import ChannelsPage from './pages/ChannelsPage';
import DevicesPage from './pages/DevicesPage';
import AppearancePage from './pages/AppearancePage';
import ServersPage from './pages/ServersPage';
import SecurityPage from './pages/SecurityPage';
import BackupPage from './pages/BackupPage';
import AboutPage from './pages/AboutPage';

/** Keyed by the ids in SETTINGS_CATEGORIES, so every category needs an entry. */
const PAGES = {
    general: GeneralPage,
    cloud: CloudPage,
    runtimes: RuntimesPage,
    chat: ChatPage,
    buddy: BuddyPage,
    channels: ChannelsPage,
    devices: DevicesPage,
    appearance: AppearancePage,
    servers: ServersPage,
    security: SecurityPage,
    backup: BackupPage,
    about: AboutPage,
};

/**
 * Categories that used to exist here and moved elsewhere (into Servers tabs,
 * Buddy, Runtimes, or Agent Settings). A remembered selection lands cleanly
 * instead of breaking.
 */
const FOLDED = {
    terminal: 'servers',
    monitoring: 'servers',
    logging: 'servers',
    voice: 'buddy',
    assistant: 'runtimes',
    permissions: 'general',
    agentic: 'general',
};

const NARROW = [780, 660];
const CATEGORY_KEY = 'settings.category';

const readCategory = () => {
    const saved = FOLDED[localStorage.getItem(CATEGORY_KEY)] || localStorage.getItem(CATEGORY_KEY);
    return SETTINGS_CATEGORIES.some(category => category.id === saved) ? saved : 'general';
};

/**
 * The app-wide settings shell: a category list on the left, one page on the
 * right. Per-agent settings live in AgentSettingsPanel.
 */
function SettingsPanel(props) {
    const [category, setCategory] = useState(readCategory);
    const [panelRef, [railed, stacked]] = useNarrow(NARROW);

    const changeCategory = useCallback((next) => {
        setCategory(next);
        localStorage.setItem(CATEGORY_KEY, next);
    }, []);

    useEffect(() => {
        const onJump = () => setCategory(readCategory());
        window.addEventListener(SETTINGS_JUMP, onJump);
        return () => window.removeEventListener(SETTINGS_JUMP, onJump);
    }, []);

    const Page = PAGES[category] || PAGES.general;

    return (
        <div ref={panelRef} className="flex items-start gap-6" id="settings-panel">
            <SettingsNav active={category} onChange={changeCategory} collapsed={railed} />

            <div className="flex-1 min-w-0 max-w-3xl pb-8">
                <StackedProvider value={stacked}>
                    <Page {...props} />
                </StackedProvider>
            </div>
        </div>
    );
}

export default memo(SettingsPanel);
