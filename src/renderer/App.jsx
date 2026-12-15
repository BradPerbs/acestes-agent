import { Suspense, lazy, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { toastStyle as getToastStyle } from './lib/toast';
import { DEFAULT_VOLUME, playMessageSound } from './lib/sounds';
import TitleBar from './components/TitleBar';
import Sidebar from './components/Sidebar';
import HomeView from './components/HomeView';
import { categoryForFocus, SETTINGS_JUMP } from './components/settings/SettingsNav';
import { AGENT_FOCUSES, AGENT_SETTINGS_JUMP, agentCategoryForFocus } from './components/settings/AgentSettingsNav';
import ConfirmDialog from './components/ui/ConfirmDialog';
import useConversationTabs, { readStoredConversationTabs } from './hooks/useConversationTabs';
import useConversationSplit, { MAX_CONVERSATION_PANES, SPLIT_SESSION_HEADER } from './hooks/useConversationSplit';
import { useAgents } from './hooks/useAgents';
import { useBotThreads } from './hooks/useBotThreads';
import { useGroups } from './hooks/useGroups';
import { useGroupThreads } from './hooks/useGroupThreads';
import GroupModal from './components/assistant/GroupModal';
import { useConversationList } from './hooks/useConversationList';
import { useSidebarConversations } from './hooks/useSidebarConversations';
import { INVENTORY_PAGES } from './components/InventoryTabs';

// Loaded on demand so 0-tab Home stays free of xterm, markdown/shiki, and modal code.
const TerminalView = lazy(() => import('./components/TerminalView'));
const HostModal = lazy(() => import('./components/HostModal'));
const NewTabView = lazy(() => import('./components/NewTabView'));
const FolderModal = lazy(() => import('./components/FolderModal'));
const SessionScreen = lazy(() => import('./components/ui/SessionScreen'));
const SplitLayout = lazy(() => import('./components/panes/SplitLayout'));
const PanePicker = lazy(() => import('./components/panes/PanePicker'));
const ConversationView = lazy(() => import('./components/assistant/ConversationView'));
const ConversationSplitView = lazy(() => import('./components/assistant/ConversationSplitView'));
const ProjectPanel = lazy(() => import('./components/project/ProjectPanel'));
import { nextAgentLook } from './lib/agent-look';
import { useTheme } from './hooks/useTheme';
import { useSessions } from './hooks/useSessions';
import { useTerminalTheme } from './hooks/useTerminalTheme';
import { useTerminalSettings } from './hooks/useTerminalSettings';
import { useKeychain } from './hooks/useKeychain';
import { useT } from './i18n';
import { APP_GUTTER } from './lib/layout';
import { IS_MAC } from './lib/platform';
import {
    canStepNav,
    createNavHistory,
    navEntryKey,
    pruneNavHistory,
    pushNavHistory,
    replaceNavHistory,
    stepNavHistory,
} from './lib/nav-history';
import StatusBar from './components/StatusBar';
import { useKeepLimitsFresh } from './hooks/useUsageLimits';
import { hostOs } from './lib/os-icons';
import { tagCounts } from './lib/tags';
import {
    createGroup,
    joinGroup,
    nextGroupColor,
    numberSessions,
    reorderTabs,
    suggestGroupName,
} from './lib/tabs';
import {
    MAX_PANES,
    PANE_INSET,
    cloneLayout,
    collectPanes,
    createPane,
    deserializeLayout,
    equalizeSplit,
    findPane,
    insetBoxStyle,
    measureLayout,
    neighborPane,
    paneCount,
    removePane,
    resizeSplit,
    serializeLayout,
    splitPane,
    updatePane,
    updatePanes,
} from './lib/panes';

// Which terminal tabs were open when the app last closed, so a launch (or a
// stray reload) can pick up where the user left off.
const SESSION_TABS_KEY = 'session.tabs';

// Tab groups outlive the tabs in them: closing every tab of a group and opening
// a new session into it later is ordinary, so the group survives on its own.
const TAB_GROUPS_KEY = 'session.tabGroups';

// Whether the sidebar has been put away beside pages. Kept across launches,
// since hiding it is a way of working rather than a moment's tidying.
const SIDEBAR_HIDDEN_KEY = 'sidebar.hidden';
// Which sidebar layout is active: 'coding' (multiple chats per agent) or 'bots'
// (one ongoing chat per bot, messenger-style). Kept across launches.
const SIDEBAR_MODE_KEY = 'sidebar.mode';
const PROJECT_PANEL_KEY = 'projectPanel.open';

// A terminal takes the width, so the sidebar shuts beside one by itself.
const takesTheWidth = (tab) => tab?.type === 'terminal' || tab?.type === 'launcher';

const readSavedSession = () => {
    if (localStorage.getItem('restoreSessions') === 'false') return null;
    try {
        const saved = JSON.parse(localStorage.getItem(SESSION_TABS_KEY) || 'null');
        return Array.isArray(saved?.tabs) && saved.tabs.length > 0 ? saved : null;
    } catch {
        return null;
    }
};

const readSavedGroups = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(TAB_GROUPS_KEY) || 'null');
        if (!Array.isArray(saved)) return [];
        return saved
            .filter(group => group?.id && group?.name)
            .map(group => ({
                id: String(group.id),
                name: String(group.name).slice(0, 40),
                color: String(group.color || 'slate'),
            }));
    } catch {
        return [];
    }
};

/**
 * How wide the keyboard reaches.
 *
 *   off      the focused pane, which is what a terminal has always done
 *   tab      every live session in the tab in front
 *   window   every live session anywhere in the window
 *
 * Deliberately not persisted. Broadcasting is a mode you enter to do one thing,
 * the same `apt upgrade` on nine boxes, and a launch that silently restored it
 * would send the next thing typed to all nine.
 */
const BROADCAST_SCOPES = ['off', 'tab', 'window'];

/** No agents to offer, as one array, so the memoised title bar is not redrawn for a fresh one. */
const NO_AGENTS = [];

/**
 * A terminal tab, holding one pane to begin with.
 *
 * The first pane deliberately reuses the tab's own id as its session key: it is
 * the id the main process already knows this connection by, and the id a
 * restored session was saved under.
 */
const createTerminalTab = (id, host, view = null, { attach = false } = {}) => ({
    id,
    type: 'terminal',
    layout: createPane({ id, host, title: host.name, view, attach }),
    focusedPaneId: id,
    zoomedPaneId: null,
});

/** Alt+arrow moves between panes; these are the directions it can mean. */
const ARROW_DIRECTIONS = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
};

function App() {
    const t = useT();

    // Theme management
    const { theme, setTheme, appColors, setAppColors } = useTheme();
    const { terminalTheme, setTerminalTheme, customTerminalTheme, setCustomTerminalTheme } = useTerminalTheme();
    const {
        terminalSettings,
        setTerminalSettings,
        resetTerminalSettings,
        fonts: terminalFonts,
    } = useTerminalSettings();

    // Navigation state. Home leads: a greeting and a box to start a
    // conversation in. The conversations themselves are in the sidebar.
    const [activeNav, setActiveNav] = useState('home');

    const activeNavRef = useRef(activeNav);
    activeNavRef.current = activeNav;

    /**
     * Bumped when the chrome is used to ask for a page that is already up: the
     * sidebar item you are standing on, the Home tab while Home is showing.
     *
     * That click has nothing to change, so on its own it does nothing at all,
     * and an editor sitting over the page stays there. But asking for a page
     * you can see is a way of asking for it back, which means what is over it
     * goes: this is the only signal that says so, since neither the section nor
     * the tab has moved. Real navigation is not routed through here: leaving a
     * page takes its sheet with it further down, and instantly, because that
     * sheet belongs to a page you are no longer looking at.
     */
    const [reachedForPage, setReachedForPage] = useState(0);

    /**
     * The inventory is one entry in the sidebar and several pages here, so
     * the entry opens whichever of them was up last.
     */
    const lastInventory = useRef('overview');
    useEffect(() => {
        if (INVENTORY_PAGES.includes(activeNav)) lastInventory.current = activeNav;
    }, [activeNav]);

    const handleNavChange = useCallback((nav) => {
        const page = nav === 'inventory' ? lastInventory.current : nav;
        // The Usage page takes the main area and the sidebar's footer becomes
        // its Back button, so it remembers where it was opened from.
        if (page === 'usage' && activeNavRef.current !== 'usage') {
            navBeforeUsage.current = { nav: activeNavRef.current, tabId: activeTabIdRef.current };
        }
        // Leaving the agent creation/edit studio when picking any sidebar nav item.
        setAgentEditor(null);
        // The sidebar stays up beside a conversation, so a click on it from
        // there is also the trip back to Home.
        if (activeTabIdRef.current !== 'home') setActiveTabId('home');
        if (page === activeNavRef.current) setReachedForPage(count => count + 1);
        else setActiveNav(page);
    }, []);

    /** Back out of the Usage page to the page, and the tab, it was opened from. */
    const navBeforeUsage = useRef(null);
    const handleNavBack = useCallback(() => {
        const before = navBeforeUsage.current || { nav: 'home', tabId: 'home' };
        navBeforeUsage.current = null;
        setActiveNav(before.nav && before.nav !== 'usage' ? before.nav : 'home');
        const tabStillOpen = before.tabId && tabsRef.current.some(tab => tab.id === before.tabId);
        setActiveTabId(tabStillOpen ? before.tabId : 'home');
    }, []);

    /**
     * The tabs, and which is in front.
     *
     * Home first, then the conversations as they were left at the last close,
     * read at once since they need nothing but their ids. The sessions come
     * later, once the host list is in, and are appended after them. Read
     * once, before the first render, so both states start from one reading.
     */
    const storedConversations = useRef(undefined);
    if (storedConversations.current === undefined) storedConversations.current = readStoredConversationTabs();

    const [tabs, setTabs] = useState(() => [
        { id: 'home', type: 'home', title: 'Home' },
        ...storedConversations.current.tabs,
    ]);
    const [activeTabId, setActiveTabId] = useState(() => storedConversations.current.activeId || 'home');
    const [tabGroups, setTabGroups] = useState(readSavedGroups);

    // Where typing goes: 'off' | 'tab' | 'window'. See BROADCAST_SCOPES.
    const [broadcast, setBroadcast] = useState('off');

    /**
     * The sidebar, open or put away.
     *
     * Beside a page it is open unless it has been hidden, and that choice is
     * kept. Beside a terminal it is shut unless it has been asked open for
     * that tab, which lasts only while the tab is in front: the terminal still
     * wants the width back the next time it comes forward.
     */
    const [sidebarHidden, setSidebarHidden] = useState(() => localStorage.getItem(SIDEBAR_HIDDEN_KEY) === 'true');
    const [sidebarPeekTabId, setSidebarPeekTabId] = useState(null);

    useEffect(() => {
        localStorage.setItem(SIDEBAR_HIDDEN_KEY, String(sidebarHidden));
    }, [sidebarHidden]);

    const [sidebarMode, setSidebarMode] = useState(() => (
        localStorage.getItem(SIDEBAR_MODE_KEY) === 'bots' ? 'bots' : 'coding'
    ));
    const sidebarModeRef = useRef(sidebarMode);
    sidebarModeRef.current = sidebarMode;
    useEffect(() => {
        localStorage.setItem(SIDEBAR_MODE_KEY, sidebarMode);
    }, [sidebarMode]);
    const toggleSidebarMode = useCallback(() => {
        setSidebarMode(mode => (mode === 'bots' ? 'coding' : 'bots'));
    }, []);

    // In Bots mode, play a soft incoming-message sound whenever an agent reply
    // arrives in any conversation (skipping subagent chatter and coalescing
    // rapid back-to-back blocks).
    useEffect(() => {
        if (sidebarMode !== 'bots' || !window.api?.ai?.onEvent) return undefined;
        let lastPlayed = 0;
        let lastConvId = '';
        let lastText = '';
        let volume = DEFAULT_VOLUME;
        window.api.ai.getSettings?.()
            .then((cfg) => {
                if (Number.isFinite(cfg?.doneSoundVolume) && cfg.doneSoundVolume > 0) {
                    volume = cfg.doneSoundVolume;
                }
            })
            .catch(() => {});
        return window.api.ai.onEvent(({ conversationId, event }) => {
            if (!event || event.type !== 'assistant-text' || event.parentId) return;
            const text = String(event.text || '').trim();
            if (!text) return;
            if (conversationId === lastConvId && text === lastText) return;
            lastConvId = conversationId || '';
            lastText = text;
            const now = Date.now();
            if (now - lastPlayed < 400) return;
            lastPlayed = now;
            playMessageSound(volume);
        });
    }, [sidebarMode]);

    /** The project panel on the right (to-do list and Git changes), open or not. Kept. */
    const [projectPanelOpen, setProjectPanelOpen] = useState(() => localStorage.getItem(PROJECT_PANEL_KEY) === 'true');
    useEffect(() => {
        localStorage.setItem(PROJECT_PANEL_KEY, String(projectPanelOpen));
    }, [projectPanelOpen]);
    const toggleProjectPanel = useCallback(() => setProjectPanelOpen(open => !open), []);
    const closeProjectPanel = useCallback(() => setProjectPanelOpen(false), []);

    useEffect(() => {
        setSidebarPeekTabId(null);
    }, [activeTabId]);

    /**
     * Whether the agent is here at all.
     *
     * Switched off, there are no conversation tabs and no Conversations page:
     * the app is a terminal and nothing else, which is how some people want
     * it and what the setting on the AI Agent page is for.
     *
     * True until the answer comes back, since that is what it is on nearly
     * every machine, and tabs that flicker into existence a moment after the
     * window opens are worse than ones that were always going to be there.
     */
    const [assistantShown, setAssistantShown] = useState(true);
    const assistantShownRef = useRef(assistantShown);
    assistantShownRef.current = assistantShown;
    // paneId -> resolve, for a connection the assistant asked for and is
    // waiting on. Opening a tab is not the same as being connected, and the
    // tool cannot hand back a session id until it is.
    const assistantConnects = useRef(new Map());

    // Mirrors for callbacks that must not re-bind on every tab change.
    const tabsRef = useRef(tabs);
    tabsRef.current = tabs;

    // Terminals belong to a project, not to the chat they were opened from,
    // so closing a chat ends none of them: every other chat of the project
    // keeps showing the same tabs. They end with their tab, with their
    // project (see agents-remove in main), or with the shell itself.

    // For the status bar's right end. Home is always there, so it is not one
    // of the tabs someone opened; a split terminal tab is one tab and as many
    // sessions as it has panes with a host in them.
    const tabCounts = useMemo(() => ({
        open: tabs.filter(tab => tab.type !== 'home').length,
        sessions: tabs
            .filter(tab => tab.type === 'terminal')
            .reduce((sum, tab) => sum + collectPanes(tab.layout).filter(pane => pane.host).length, 0),
        conversations: tabs.filter(tab => tab.type === 'conversation').length,
    }), [tabs]);

    const activeTabIdRef = useRef(activeTabId);
    activeTabIdRef.current = activeTabId;

    // Read on every keystroke by a callback that must never re-bind: rebuilding
    // it would mean re-registering xterm's data handler in every open pane.
    const broadcastRef = useRef(broadcast);
    broadcastRef.current = broadcast;

    // The tabs the conversation split holds, kept current further down where
    // the split is known. A terminal in it shares the split's sidebar.
    const splitTabIdsRef = useRef(new Set());

    const toggleSidebar = useCallback(() => {
        const tab = tabsRef.current.find(entry => entry.id === activeTabIdRef.current);
        if (takesTheWidth(tab) && !splitTabIdsRef.current.has(tab.id)) {
            setSidebarPeekTabId(current => (current === tab.id ? null : tab.id));
        }
        else setSidebarHidden(current => !current);
    }, []);

    // Data management
    const {
        hosts,
        folders,
        saveHost,
        deleteHost,
        duplicateHost,
        saveFolder,
        deleteFolder,
        deleteMany,
        arrangeItems,
        tagHosts,
        loadData,
    } = useSessions();
    const { keys, loadData: loadKeys, saveKey, deleteKey, generateKey } = useKeychain();

    /** The agents, and the one selected: whose everything below is. */
    const {
        agents,
        activeId: activeAgentId,
        active: activeAgent,
        select: selectAgent,
        save: saveAgent,
        remove: removeAgent,
    } = useAgents();
    useKeepLimitsFresh(activeAgentId);
    // The whole history, for the Conversations page, read only while it is
    // open; the sidebar has its own recent list, with older ones on demand.
    const { conversations, refresh: refreshConversationPage } = useConversationList(activeAgentId, {
        enabled: activeNav === 'conversations',
    });
    const sidebarConversations = useSidebarConversations(activeAgentId);
    const { reload: reloadSidebarConversations } = sidebarConversations;
    const { threads: botThreads, loaded: botThreadsLoaded, refresh: refreshBotThreads } = useBotThreads({
        enabled: sidebarMode === 'bots',
        agents,
    });
    const { groups, createGroup, updateGroup, removeGroup } = useGroups();
    const { threads: groupThreads, refresh: refreshGroupThreads } = useGroupThreads({
        enabled: sidebarMode === 'bots',
        groups,
    });
    const [groupModal, setGroupModal] = useState({ open: false, group: null });
    const botThreadsRef = useRef(botThreads);
    botThreadsRef.current = botThreads;
    const botThreadsLoadedRef = useRef(botThreadsLoaded);
    botThreadsLoadedRef.current = botThreadsLoaded;
    const groupsRef = useRef(groups);
    groupsRef.current = groups;
    const groupThreadsRef = useRef(groupThreads);
    groupThreadsRef.current = groupThreads;
    const agentsRef = useRef(agents);
    agentsRef.current = agents;
    const groupFor = useCallback(
        (tab) => {
            if (!tab) return null;
            if (tab.groupId) return groups.find(g => g.id === tab.groupId) || null;
            if (tab.conversationId) return groups.find(g => g.conversationId === tab.conversationId) || null;
            return null;
        },
        [groups],
    );
    /** After a pin, a delete or a restore: both lists, the sidebar's older part from the top. */
    const refreshConversations = useCallback(() => {
        refreshConversationPage();
        reloadSidebarConversations();
        refreshBotThreads();
        refreshGroupThreads();
    }, [refreshConversationPage, reloadSidebarConversations, refreshBotThreads, refreshGroupThreads]);

    /**
     * A conversation nobody has said anything in yet is a new chat to whoever
     * is selected, so it follows the selection. Without this, an empty tab
     * left from an earlier agent (restored at start, or opened before a
     * switch) quietly stayed that agent's: the first message went to it, and
     * its terminals started in its folders, not the ones in the sidebar.
     * Safe because such a tab has nothing in main yet: the conversation is
     * made on the first message, under the tab's agent at that moment.
     * The one exception is a chat started with a named agent from the agent
     * menu, which was asked for as that agent's and so stays it.
     */
    useEffect(() => {
        if (!activeAgentId) return;
        setTabs((previous) => {
            let moved = false;
            const next = previous.map((tab) => {
                if (tab.type !== 'conversation' || tab.conversationId || tab.keepAgent
                    || tab.agentId === activeAgentId) return tab;
                moved = true;
                return { ...tab, agentId: activeAgentId };
            });
            return moved ? next : previous;
        });
    }, [activeAgentId]);

    /**
     * The other way round: a chat brought forward whose agent is settled
     * selects that agent, so the sidebar (its conversations, hosts, keys, and
     * where a new chat goes) is the project of the chat in front. Without it,
     * switching tabs at the top left the sidebar on the previous project.
     * Keyed on the front tab only, not on the selection, so picking another
     * agent in the sidebar is not undone while this chat stays in front. An
     * empty chat is left alone: it follows the selection (above), not the
     * other way round.
     */
    const frontTab = tabs.find(tab => tab.id === activeTabId);
    const frontAgentId = frontTab?.type === 'conversation'
        && (frontTab.conversationId || frontTab.keepAgent) ? frontTab.agentId : '';
    const activeAgentIdRef = useRef(activeAgentId);
    activeAgentIdRef.current = activeAgentId;
    // Agents arrive after the first render; a restored chat in front should
    // still select its agent once they do, but not on every later change to
    // the list (a new agent is selected on creation and must stay so).
    const agentsLoaded = agents.length > 0;
    useEffect(() => {
        if (!frontAgentId || frontAgentId === activeAgentIdRef.current) return;
        if (agents.some(agent => agent.id === frontAgentId)) selectAgent(frontAgentId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTabId, frontAgentId, agentsLoaded]);

    /**
     * An empty chat moved to another agent from its header. Kept as that
     * agent's (it was asked for), which also has the effect above select it,
     * so the sidebar shows the project the chat now belongs to. Refused once
     * the chat has a conversation: that already lives under its agent in main.
     */
    const changeTabAgent = useCallback((tabId, agentId) => {
        setTabs(previous => previous.map(tab => (
            tab.id === tabId && tab.type === 'conversation' && !tab.conversationId
                ? { ...tab, agentId, keepAgent: true }
                : tab
        )));
    }, []);

    /** Keep a conversation at the top of the lists, or let it go. */
    const pinConversation = useCallback(async (conversationId, pinned) => {
        await window.api.ai.pin(conversationId, pinned);
        // Not an event on the conversation, so the list does not hear it on
        // its own.
        refreshConversations();
    }, [refreshConversations]);

    /**
     * The agent whose mark a conversation wears, which is what carries the
     * look: its colour, shape, and finish. The record itself rather than a
     * look made from it, so it is the same object from one render to the next.
     */
    const lookFor = useCallback((agentId) => (
        agents.find(agent => agent.id === agentId) || activeAgent || null
    ), [agents, activeAgent]);

    /**
     * The inventory as the selected agent sees it: its own records and no
     * others. A record saved without an owner is given one by the store.
     * Everything on screen reads from these; the full lists
     * stay for the session restore and for the agent's own tool calls, which
     * name a host by id.
     */
    const inAgent = useCallback((record) => (
        !activeAgentId || record.agentId === activeAgentId
    ), [activeAgentId]);
    const agentHosts = useMemo(() => hosts.filter(inAgent), [hosts, inAgent]);
    const agentKeys = useMemo(() => keys.filter(inAgent), [keys, inAgent]);

    /** A new key is filed under the selected agent; an edit keeps its owner. */
    const handleSaveKey = useCallback((key) => (
        saveKey(key.id ? key : { ...key, agentId: activeAgentId })
    ), [saveKey, activeAgentId]);
    const [currentFolderId, setCurrentFolderId] = useState('');

    // Modal state
    const [hostModalOpen, setHostModalOpen] = useState(false);
    const [folderModalOpen, setFolderModalOpen] = useState(false);
    const [editingHost, setEditingHost] = useState(null);
    const [editingFolder, setEditingFolder] = useState(null);

    // Fullscreen state - which tab is currently fullscreen (null if none)
    const [fullscreenTabId, setFullscreenTabId] = useState(null);

    // Pending host key confirmations, oldest first
    const [hostKeyPrompts, setHostKeyPrompts] = useState([]);

    // Pending keyboard-interactive rounds, oldest first. Queued rather than
    // held one at a time: two tabs can be mid-handshake at once, and a
    // one-time code is worth nothing by the time the other finishes timing out.
    const [authPrompts, setAuthPrompts] = useState([]);

    const tabCounter = useRef(0);

    // Read once, on first render. The persist effect below would otherwise
    // overwrite the record with the tab-less startup state before the restore
    // effect gets to read it.
    const savedSessionRef = useRef(undefined);
    if (savedSessionRef.current === undefined) savedSessionRef.current = readSavedSession();
    // Set when startup session restore activates a saved tab, replacing the
    // initial history entry rather than leaving a phantom Home behind it.
    const navReplaceNextRef = useRef(false);

    // Load data on mount
    useEffect(() => {
        loadData();
    }, [loadData]);

    // Reopen the terminal tabs from the last run once the host list is in.
    // Hosts deleted since then are skipped. Every restored pane keeps its old
    // id on purpose: connecting under the same id makes the main process
    // replace any orphaned session (left by a reload) instead of stacking a
    // second one.
    useEffect(() => {
        const saved = savedSessionRef.current;
        if (!saved || hosts.length === 0) return;
        savedSessionRef.current = null;

        const hostsById = Object.fromEntries(hosts.map(host => [host.id, host]));

        const restored = saved.tabs
            .map((entry) => {
                if (!entry?.id) return null;

                // What the user called the tab, what colour they gave it and
                // which group it sat in are theirs, not the session's, so they
                // come back whether or not the layout does.
                const identity = {
                    customTitle: entry.customTitle || null,
                    color: entry.color || null,
                    groupId: entry.groupId || null,
                };

                // Written before tabs could split: one host, one pane.
                if (!entry.layout) {
                    const host = hostsById[entry.hostId];
                    return host ? { ...createTerminalTab(entry.id, host), ...identity } : null;
                }

                const layout = deserializeLayout(entry.layout, hostsById);
                if (!layout) return null;

                const panes = collectPanes(layout);
                const focused = panes.some(pane => pane.id === entry.focusedPaneId)
                    ? entry.focusedPaneId
                    : panes[0].id;

                return {
                    id: entry.id,
                    type: 'terminal',
                    layout,
                    focusedPaneId: focused,
                    zoomedPaneId: null,
                    ...identity,
                };
            })
            .filter(Boolean);
        if (restored.length === 0) return;

        setTabs(prev => [...prev, ...restored.filter(t => !prev.some(p => p.id === t.id))]);
        if (restored.some(t => t.id === saved.activeTabId)) {
            navReplaceNextRef.current = true;
            setActiveTabId(saved.activeTabId);
        }
    }, [hosts]);

    // Remember which terminal tabs are open, and how each one is laid out.
    // Held back until the restore effect has consumed the previous record, or
    // startup would wipe it.
    useEffect(() => {
        if (savedSessionRef.current) return;
        const openTabs = tabs
            .filter(tab => tab.type === 'terminal')
            .map(tab => ({
                id: tab.id,
                layout: serializeLayout(tab.layout),
                focusedPaneId: tab.focusedPaneId,
                customTitle: tab.customTitle || null,
                color: tab.color || null,
                groupId: tab.groupId || null,
            }))
            .filter(entry => entry.layout);
        localStorage.setItem(SESSION_TABS_KEY, JSON.stringify({ tabs: openTabs, activeTabId }));
    }, [tabs, activeTabId]);

    // Groups are saved separately, and are not gated on the restore having run:
    // they are not sessions, so an empty one is still worth keeping.
    useEffect(() => {
        localStorage.setItem(TAB_GROUPS_KEY, JSON.stringify(tabGroups));
    }, [tabGroups]);

    // Warn once if the OS keystore is unavailable, so the user knows their
    // credentials are only obfuscated on disk rather than encrypted.
    useEffect(() => {
        window.api.store.status().then(({ encryptionAvailable }) => {
            if (!encryptionAvailable) {
                toast.error(
                    'OS keystore unavailable: stored credentials are not encrypted on this machine.',
                    { style: getToastStyle() }
                );
            }
        }).catch(() => {});
    }, []);

    /** The tab holding a pane, and the pane itself. */
    const locatePane = useCallback((paneId) => {
        for (const tab of tabsRef.current) {
            if (tab.type !== 'terminal') continue;
            const pane = findPane(tab.layout, paneId);
            if (pane) return { tab, pane };
        }
        return null;
    }, []);

    /**
     * Put a prompt raised mid-handshake in front of the pane that raised it.
     *
     * Both kinds are stamped with the pane that was dialling (see ipc.js), and
     * both are answered on that pane's own screen rather than in a modal over
     * the window. Which means the tab holding it has to be the tab in front:
     * the session cannot go any further until the question is answered, so
     * there is nothing to be gained by leaving it asking in the background.
     *
     * A prompt that names no pane, or names one that has since closed, is still
     * queued. It is asked over the window instead (see `strayPrompt` below).
     * Nothing here ever answers on the user's behalf: a question about a host
     * key that quietly declines itself is a connection that fails for no
     * visible reason, which is worse than asking it in the wrong place.
     */
    const routePrompt = useCallback((prompt, queue) => {
        const named = prompt?.tabId ? locatePane(prompt.tabId) : null;

        // No pane named, or one that has closed. Fall back to the pane in
        // front, which is where a dial the user has just started is: a question
        // in the wrong pane can still be read and answered, and it is the same
        // question either way.
        const fallback = named ? null : (() => {
            const tabs = tabsRef.current.filter(tab => tab.type === 'terminal');
            const active = tabs.find(tab => tab.id === activeTabIdRef.current) || tabs[0];
            if (!active) return null;
            const paneId = active.focusedPaneId || collectPanes(active.layout)[0]?.id;
            return paneId ? { tab: active, pane: { id: paneId } } : null;
        })();

        const found = named || fallback;
        if (found) setActiveTabId(found.tab.id);

        // Stamped with the pane it will be asked in, so everything downstream
        // is keyed on one thing whether it was named or guessed at.
        queue(current => [...current, { ...prompt, tabId: found?.pane.id || prompt.tabId }]);
    }, [locatePane]);

    // Host key confirmations raised by the main process mid-handshake
    useEffect(() => window.api.hostKeys.onPrompt((prompt) => {
        routePrompt(prompt, setHostKeyPrompts);
    }), [routePrompt]);

    const handleHostKeyResponse = useCallback((requestId, accepted) => {
        window.api.hostKeys.respond(requestId, accepted);
        setHostKeyPrompts(prev => prev.filter(p => p.requestId !== requestId));
    }, []);

    // Keyboard-interactive rounds the main process could not answer on its own
    // (a one-time code, a push approval, an expired password).
    useEffect(() => window.api.auth.onPrompt((prompt) => {
        routePrompt(prompt, setAuthPrompts);
    }), [routePrompt]);

    const handleAuthPromptResponse = useCallback((requestId, answers) => {
        window.api.auth.respond(requestId, answers);
        setAuthPrompts(prev => prev.filter(p => p.requestId !== requestId));
    }, []);

    /**
     * The question a given pane is being held up by, if any.
     *
     * A host key comes before a keyboard-interactive round for the same pane,
     * because it is asked first and answering the second one would be typing a
     * one-time code into a server that has not been identified yet.
     */
    const hostKeyPromptFor = useCallback(
        (paneId) => hostKeyPrompts.find(prompt => prompt.tabId === paneId) || null,
        [hostKeyPrompts]
    );

    const authPromptFor = useCallback(
        (paneId) => (
            hostKeyPrompts.some(prompt => prompt.tabId === paneId)
                ? null
                : authPrompts.find(prompt => prompt.tabId === paneId) || null
        ),
        [hostKeyPrompts, authPrompts]
    );

    /** Every pane on screen right now, whichever tab it is in. */
    const paneIds = useMemo(() => {
        const ids = new Set();
        for (const tab of tabs) {
            if (tab.type !== 'terminal') continue;
            for (const pane of collectPanes(tab.layout)) ids.add(pane.id);
        }
        return ids;
    }, [tabs]);

    /**
     * A question with no pane left to ask it in.
     *
     * It should not happen: every dial names the pane it is for. But a pane can
     * be closed while its handshake is still mid-flight, and a prompt nobody
     * can answer holds the main process open waiting for a reply. So the same
     * screen is put over the window instead, which is the one case where any of
     * this is not part of a pane.
     */
    const strayHostKeyPrompt = hostKeyPrompts.find(prompt => !paneIds.has(prompt.tabId)) || null;
    const strayAuthPrompt = strayHostKeyPrompt
        ? null
        : authPrompts.find(prompt => !paneIds.has(prompt.tabId)) || null;

    /**
     * Rewrite one tab, leaving every other one untouched.
     *
     * Returning the previous array when `fn` changed nothing makes React drop
     * the update entirely. That matters: focus is claimed on every mousedown,
     * so without it a click inside a terminal would re-render every pane in
     * the window.
     */
    const patchTab = useCallback((tabId, fn) => {
        setTabs((prev) => {
            let changed = false;
            const next = prev.map((tab) => {
                if (tab.id !== tabId || tab.type !== 'terminal') return tab;
                const updated = fn(tab) || tab;
                if (updated !== tab) changed = true;
                return updated;
            });
            return changed ? next : prev;
        });
    }, []);

    // Open an empty launcher tab; picking a host inside it fills this same tab.
    const handleNewTab = useCallback(() => {
        tabCounter.current += 1;
        const tabId = `new-${Date.now()}-${tabCounter.current}`;

        setTabs(prev => [...prev, { id: tabId, type: 'launcher', title: 'New Tab' }]);
        setActiveTabId(tabId);
    }, []);

    // Opening a tab is all the renderer does. TerminalView dials once it has
    // measured itself, so the PTY is created with the real geometry.
    // `intoTabId` turns an existing launcher tab into the session rather than
    // stacking an empty tab next to it. `view` is which view the session should
    // open on, for a "Connect via SFTP" that asked for something other than
    // the shell. `background` opens the tab without bringing it forward: a
    // session the agent opens mid-conversation should not pull the window
    // away from the conversation it is being opened for.
    const handleConnect = useCallback((host, intoTabId, view = null, { background = false } = {}) => {
        if (intoTabId) {
            setTabs(prev => prev.map(tab => tab.id === intoTabId
                ? createTerminalTab(intoTabId, host, view)
                : tab));
            setActiveTabId(intoTabId);
            return { success: true, tabId: intoTabId };
        }

        tabCounter.current += 1;
        const tabId = `term-${Date.now()}-${tabCounter.current}`;

        setTabs(prev => [...prev, createTerminalTab(tabId, host, view)]);
        if (!background) setActiveTabId(tabId);

        // The first pane of a new tab takes the tab's own id, so this doubles
        // as the session id every other part of the app knows it by.
        return { success: true, tabId };
    }, []);

    /**
     * An address typed into a picker rather than a host chosen from one.
     *
     * Main parses it and hands back a host record that lives for this app run
     * only; from there it is an ordinary connection, opened by id like any
     * other, and the pane asks for the login while it dials. Answers null when
     * the address will not do, having said so.
     */
    const openAddress = useCallback(async (address) => {
        const result = await window.api.hosts.quickConnect(address);
        if (result?.success && result.host) return result.host;

        toast.error(result?.message || 'Could not read that address', { style: getToastStyle() });
        return null;
    }, []);

    const handleConnectResult = useCallback((paneId, result, { reconnect = false } = {}) => {
        // Anything the assistant is waiting on is answered first, whichever way
        // it went. A tool blocked on a connection that failed should be told
        // that, not left to time out.
        const waiter = assistantConnects.current.get(paneId);
        if (waiter) {
            assistantConnects.current.delete(paneId);
            waiter(result.success
                ? { success: true, sessionId: paneId }
                : { success: false, message: result.message || 'The connection failed' });
        }

        const found = locatePane(paneId);
        if (!found) return;

        patchTab(found.tab.id, current => ({
            ...current,
            layout: updatePane(current.layout, paneId, pane => (
                pane.connected === result.success ? pane : { ...pane, connected: result.success }
            )),
        }));

        const host = found.pane.host;

        if (!result.success) {
            toast.error(
                reconnect
                    ? `Lost connection to ${host?.name || 'host'}: ${result.message}`
                    : `Failed to connect: ${result.message}`,
                { style: getToastStyle() }
            );
            return;
        }

        toast.success(
            reconnect ? `Reconnected to ${host?.name || 'host'}` : `Connected to ${host?.name || 'host'}`,
            { style: getToastStyle() }
        );

        // An address dialled from a picker is not a saved record and is not
        // going to become one: there is no `lastConnectedAt` to write on it and
        // nowhere to keep the OS it reports, and Recent is a list of the hosts
        // someone chose to keep. Main refuses the save as well; this is so it
        // is never asked for. See store.openQuickConnect.
        if (host?.ephemeral) return;

        // The OS cannot have changed under a reconnect, and re-detecting it
        // would fire an exec on every wake from sleep.
        if (reconnect) {
            if (host) saveHost({ ...host, lastConnectedAt: Date.now() });
            return;
        }

        // Remember when we last reached this host so the launcher can surface
        // it under "Recent".
        if (host) saveHost({ ...host, lastConnectedAt: Date.now() });

        // Detection runs a command over an SSH exec channel, which is a thing
        // only an SSH session has. A serial console would be sent `cat
        // /etc/os-release` at whatever it happens to be showing.
        if ((host?.protocol || 'ssh') !== 'ssh') return;

        // Detect remote OS in the background and remember it on the host
        window.api.ssh.detectOS(paneId).then(({ os, distro }) => {
            if (host && os && os !== 'unknown' && (os !== host.os || distro !== host.distro)) {
                saveHost({ ...host, os, distro });
            }
        }).catch(() => {});
    }, [saveHost, locatePane, patchTab]);

    // The connection hook inside TerminalView owns the session state; this
    // keeps the pane record in step so the tab strip dims a dropped session
    // and the saved-session record stays honest.
    const handleConnectionChange = useCallback((paneId, connected) => {
        setTabs((prev) => {
            let changed = false;
            const next = prev.map((tab) => {
                if (tab.type !== 'terminal') return tab;
                const layout = updatePane(tab.layout, paneId, pane => (
                    pane.connected === connected ? pane : { ...pane, connected }
                ));
                if (layout === tab.layout) return tab;
                changed = true;
                return { ...tab, layout };
            });
            return changed ? next : prev;
        });
    }, []);

    /**
     * Live connection controls, one entry per open terminal pane, registered by
     * the pane itself.
     *
     * A session's state belongs to the hook inside its pane, and only that hook
     * may end it: going straight to the main process from out here would look
     * like a drop from in there, and the pane would dial it back.
     */
    const paneConnections = useRef(new Map());

    const registerPaneConnection = useCallback((paneId, controls) => {
        if (controls) paneConnections.current.set(paneId, controls);
        else paneConnections.current.delete(paneId);
    }, []);

    /** A tab-level action means every session in the tab, split or not. */
    const eachPaneConnection = useCallback((tabId, fn) => {
        const tab = tabsRef.current.find(t => t.id === tabId);
        if (tab?.type !== 'terminal') return;

        for (const pane of collectPanes(tab.layout)) {
            const controls = paneConnections.current.get(pane.id);
            if (controls) fn(controls);
        }
    }, []);

    /* -------------------------------------------------------------- *
     * Broadcast input
     * -------------------------------------------------------------- */

    /**
     * Which sessions a keystroke from `paneId` reaches.
     *
     * The originating pane is always included, even if its own session has
     * dropped: it is where the keys were typed, and swallowing them would look
     * like the keyboard had stopped working. Everything else has to be live:
     * writing to a dead session queues bytes that arrive on the next reconnect,
     * which is exactly the wrong time for half a command to show up.
     */
    const broadcastTargets = useCallback((paneId, scope) => {
        if (scope === 'off') return [paneId];

        const source = scope === 'window'
            ? tabsRef.current.filter(tab => tab.type === 'terminal')
            : tabsRef.current.filter(tab => tab.type === 'terminal' && findPane(tab.layout, paneId));

        const targets = new Set([paneId]);
        for (const tab of source) {
            for (const pane of collectPanes(tab.layout)) {
                if (pane.mode === 'terminal' && pane.connected) targets.add(pane.id);
            }
        }
        return [...targets];
    }, []);

    /**
     * Every keystroke, paste and snippet from a pane comes through here.
     *
     * Panes used to write straight to their own session. Routing it centrally is
     * what makes broadcasting possible at all: the pane cannot know what else is
     * open, and the alternative (each pane subscribing to every other) is the
     * same fan-out with more places to get it wrong.
     */
    const handlePaneInput = useCallback((paneId, data) => {
        const scope = broadcastRef.current;
        if (scope === 'off') {
            window.api.ssh.sendInput(paneId, data);
            return;
        }
        for (const target of broadcastTargets(paneId, scope)) {
            window.api.ssh.sendInput(target, data);
        }
    }, [broadcastTargets]);

    /**
     * How many sessions the keyboard currently reaches, for the warning in the
     * title bar. Counted from the focused tab, which is the one being typed in.
     */
    const broadcastCount = useMemo(() => {
        if (broadcast === 'off') return 0;
        const tab = tabs.find(item => item.id === activeTabId);
        const scope = broadcast === 'window'
            ? tabs.filter(item => item.type === 'terminal')
            : (tab?.type === 'terminal' ? [tab] : []);

        let count = 0;
        for (const item of scope) {
            for (const pane of collectPanes(item.layout)) {
                if (pane.mode === 'terminal' && pane.connected) count += 1;
            }
        }
        return count;
    }, [broadcast, tabs, activeTabId]);

    // Leaving broadcast on with nothing to broadcast to is a trap: the next tab
    // opened would silently join a mode the user has forgotten about.
    useEffect(() => {
        if (broadcast !== 'off' && broadcastCount === 0) setBroadcast('off');
    }, [broadcast, broadcastCount]);

    const handleDisconnectTab = useCallback((tabId) => {
        eachPaneConnection(tabId, controls => controls.disconnect());
    }, [eachPaneConnection]);

    const handleReconnectTab = useCallback((tabId) => {
        eachPaneConnection(tabId, controls => controls.reconnect());
    }, [eachPaneConnection]);

    /**
     * The same tab again, opened next to the one it came from.
     *
     * A split tab is copied whole, same hosts and same geometry, but the copies
     * are new sessions rather than the same ones, which is what duplicating a
     * terminal has always meant.
     */
    const handleDuplicateTab = useCallback((tabId) => {
        const tab = tabsRef.current.find(t => t.id === tabId);
        if (tab?.type !== 'terminal') return;

        tabCounter.current += 1;
        const newTabId = `term-${Date.now()}-${tabCounter.current}`;

        const panes = collectPanes(tab.layout);
        // One pane keeps the convention that a tab's first session is filed
        // under the tab's own id; there is no such id to reuse for the rest.
        const copy = panes.length === 1 && panes[0].host
            ? createTerminalTab(newTabId, panes[0].host)
            : (() => {
                const layout = cloneLayout(tab.layout);
                return {
                    id: newTabId,
                    type: 'terminal',
                    layout,
                    focusedPaneId: collectPanes(layout)[0]?.id || null,
                    zoomedPaneId: null,
                };
            })();

        setTabs((prev) => {
            const at = prev.findIndex(t => t.id === tabId);
            const next = [...prev];
            next.splice(at === -1 ? prev.length : at + 1, 0, copy);
            return next;
        });
        setActiveTabId(newTabId);
    }, []);

    /**
     * Close a batch of tabs at once.
     *
     * Not a loop over the single-tab close: every call in that loop would work
     * from the tab list as it stood before the batch, and which tab was left
     * focused would come down to whichever call happened to run last.
     */
    const closeTabs = useCallback((doomed, keepId) => {
        if (doomed.length === 0) return;

        for (const tab of doomed) {
            // Parked, not closed: the transcript stays on the Conversations
            // page and can be resumed. Only the running query is let go.
            if (tab.type === 'conversation') {
                if (tab.conversationId) window.api.ai.park(tab.conversationId);
                continue;
            }
            if (tab.type !== 'terminal') continue;
            for (const pane of collectPanes(tab.layout)) {
                if (pane.mode === 'terminal') window.api.ssh.disconnect(pane.id);
            }
        }

        const gone = new Set(doomed.map(tab => tab.id));
        setFullscreenTabId(prev => (prev && gone.has(prev) ? null : prev));
        setTabs(prev => prev.filter(tab => !gone.has(tab.id)));
        setActiveTabId(prev => (gone.has(prev) ? keepId : prev));
    }, []);

    const handleCloseOtherTabs = useCallback((tabId) => {
        closeTabs(tabsRef.current.filter(tab => tab.type !== 'home' && tab.id !== tabId), tabId);
    }, [closeTabs]);

    const handleCloseTabsToRight = useCallback((tabId) => {
        const at = tabsRef.current.findIndex(tab => tab.id === tabId);
        if (at === -1) return;
        closeTabs(tabsRef.current.slice(at + 1).filter(tab => tab.type !== 'home'), tabId);
    }, [closeTabs]);

    const handleCloseTab = useCallback((tabId) => {
        if (tabId === 'home') return;

        // Only terminal tabs hold sessions, one per pane. `invoke`, not `send`,
        // because the handler is registered with ipcMain.handle, so a `send`
        // would be dropped and leak the session.
        const closing = tabsRef.current.find(tab => tab.id === tabId);
        if (closing?.type === 'terminal') {
            for (const pane of collectPanes(closing.layout)) {
                if (pane.mode === 'terminal') window.api.ssh.disconnect(pane.id);
            }
        }
        // A conversation is parked rather than closed, as in closeTabs.
        if (closing?.type === 'conversation' && closing.conversationId) {
            window.api.ai.park(closing.conversationId);
        }

        // Otherwise the shell stays in fullscreen with no title bar to leave it.
        setFullscreenTabId(prev => (prev === tabId ? null : prev));

        setTabs(prev => {
            const newTabs = prev.filter(tab => tab.id !== tabId);
            if (activeTabId === tabId) {
                setActiveTabId(newTabs[newTabs.length - 1]?.id || 'home');
            }
            return newTabs;
        });
    }, [activeTabId]);

    /* -------------------------------------------------------------- *
     * Tab identity: name, colour, group
     *
     * None of this touches a session. A tab is a place the user put something,
     * and what they called it and where they filed it is theirs to keep, which
     * is why it survives a reconnect, a restore, and the host being renamed
     * underneath it.
     * -------------------------------------------------------------- */

    /** An empty name clears the override, so the host's name comes back. */
    const handleRenameTab = useCallback((tabId, title) => {
        const trimmed = String(title || '').trim().slice(0, 60);
        setTabs(prev => prev.map(tab => (
            tab.id === tabId ? { ...tab, customTitle: trimmed || null } : tab
        )));
    }, []);

    const handleColorTab = useCallback((tabId, color) => {
        setTabs(prev => prev.map(tab => (
            tab.id === tabId ? { ...tab, color: color || null } : tab
        )));
    }, []);

    /**
     * Put a tab in a group, moving it next to the group's other members so the
     * bracket the strip draws has nothing foreign inside it.
     */
    const handleGroupTab = useCallback((tabId, groupId) => {
        setTabs(prev => joinGroup(prev, tabId, groupId));
    }, []);

    /**
     * The strip, rearranged by hand.
     *
     * Order and group arrive together because the drop decided both: a tab let
     * go of inside an outline is filed there, and one let go of outside every
     * outline is loose, which is exactly what the strip was showing while it
     * was being carried. The new order is what the next launch restores, since
     * the session record is written from the tabs in the order they are held.
     */
    const handleReorderTabs = useCallback((orderedIds, tabId, groupId) => {
        setTabs(prev => reorderTabs(prev, orderedIds, tabId, groupId));
    }, []);

    const handleUngroupTab = useCallback((tabId) => {
        setTabs(prev => prev.map(tab => (
            tab.id === tabId ? { ...tab, groupId: null } : tab
        )));
    }, []);

    const handleNewGroupFromTab = useCallback((tabId) => {
        setTabGroups((groups) => {
            const group = createGroup(suggestGroupName(groups), nextGroupColor(groups));
            // Assigning inside the groups updater keeps the two writes in one
            // commit, so the strip never renders a tab pointing at a group that
            // does not exist yet.
            setTabs(prev => prev.map(tab => (tab.id === tabId ? { ...tab, groupId: group.id } : tab)));
            return [...groups, group];
        });
    }, []);

    const handleRenameGroup = useCallback((groupId, name) => {
        const trimmed = String(name || '').trim().slice(0, 40);
        if (!trimmed) return;
        setTabGroups(groups => groups.map(group => (
            group.id === groupId ? { ...group, name: trimmed } : group
        )));
    }, []);

    const handleColorGroup = useCallback((groupId, color) => {
        setTabGroups(groups => groups.map(group => (
            group.id === groupId ? { ...group, color } : group
        )));
    }, []);

    /** Dissolve the group; its tabs stay open and stay where they are. */
    const handleDeleteGroup = useCallback((groupId) => {
        setTabs(prev => prev.map(tab => (tab.groupId === groupId ? { ...tab, groupId: null } : tab)));
        setTabGroups(groups => groups.filter(group => group.id !== groupId));
    }, []);

    /* -------------------------------------------------------------- *
     * Panes
     * -------------------------------------------------------------- */

    /**
     * Put a second session beside this one.
     *
     * `source` is 'duplicate' to open the same host again, which is what a
     * split usually means, or 'pick' to drop a host chooser into the new pane.
     */
    const handleSplitPane = useCallback((tabId, paneId, direction, source = 'duplicate') => {
        const tab = tabsRef.current.find(t => t.id === tabId);
        if (tab?.type !== 'terminal') return;

        const target = findPane(tab.layout, paneId);
        if (!target) return;

        if (paneCount(tab.layout) >= MAX_PANES) {
            toast.error(`A tab holds at most ${MAX_PANES} panes.`, { style: getToastStyle() });
            return;
        }

        const addition = source === 'duplicate' && target.host
            ? createPane({ host: target.host, title: target.title })
            : createPane({ mode: 'picker' });

        patchTab(tabId, current => ({
            ...current,
            layout: splitPane(current.layout, paneId, direction, addition),
            focusedPaneId: addition.id,
            // A new pane you cannot see is not much use.
            zoomedPaneId: null,
        }));
    }, [patchTab]);

    const handleClosePane = useCallback((tabId, paneId) => {
        const tab = tabsRef.current.find(t => t.id === tabId);
        if (tab?.type !== 'terminal') return;

        const target = findPane(tab.layout, paneId);
        if (!target) return;

        const layout = removePane(tab.layout, paneId);
        if (!layout) {
            // That was the last pane, so the tab goes with it, and closing the
            // tab is what ends the session.
            handleCloseTab(tabId);
            return;
        }

        if (target.mode === 'terminal') window.api.ssh.disconnect(paneId);

        // Focus lands where the closed pane was, or on its neighbour if it was
        // the last one, rather than jumping back to the start of the tab.
        const position = collectPanes(tab.layout).findIndex(pane => pane.id === paneId);
        const remaining = collectPanes(layout);
        const focused = remaining.some(pane => pane.id === tab.focusedPaneId) && tab.focusedPaneId !== paneId
            ? tab.focusedPaneId
            : remaining[Math.min(Math.max(position, 0), remaining.length - 1)].id;

        patchTab(tabId, current => ({
            ...current,
            layout,
            focusedPaneId: focused,
            zoomedPaneId: current.zoomedPaneId === paneId ? null : current.zoomedPaneId,
        }));
    }, [handleCloseTab, patchTab]);

    const handleFocusPane = useCallback((tabId, paneId) => {
        patchTab(tabId, current => (
            current.focusedPaneId === paneId ? current : { ...current, focusedPaneId: paneId }
        ));
    }, [patchTab]);

    /** Fill the tab with one pane, without disturbing the others' geometry. */
    const handleToggleZoom = useCallback((tabId, paneId) => {
        patchTab(tabId, current => ({
            ...current,
            focusedPaneId: paneId,
            zoomedPaneId: current.zoomedPaneId === paneId ? null : paneId,
        }));
    }, [patchTab]);

    const handleResizeSplit = useCallback((tabId, splitId, sizes) => {
        patchTab(tabId, current => ({ ...current, layout: resizeSplit(current.layout, splitId, sizes) }));
    }, [patchTab]);

    const handleEqualizeSplit = useCallback((tabId, splitId) => {
        patchTab(tabId, current => ({ ...current, layout: equalizeSplit(current.layout, splitId) }));
    }, [patchTab]);

    /** A picker pane became a session. Same pane, same id, now with a host. */
    const handlePanePick = useCallback((tabId, paneId, host) => {
        patchTab(tabId, current => ({
            ...current,
            layout: updatePane(current.layout, paneId, {
                mode: 'terminal',
                host,
                title: host.name,
                connected: false,
            }),
            focusedPaneId: paneId,
        }));
    }, [patchTab]);

    /**
     * Move focus to whichever pane sits in that direction.
     *
     * Worked out from the layout's own geometry rather than from the tree: what
     * looks like "the pane below" is a question about the screen, and it is
     * still the right answer while another pane is zoomed over the top of it.
     */
    const handleFocusNeighbor = useCallback((tabId, direction) => {
        const tab = tabsRef.current.find(t => t.id === tabId);
        if (tab?.type !== 'terminal') return;

        const surface = document.querySelector(`[data-tab-panes="${tabId}"]`);
        const bounds = surface?.getBoundingClientRect();
        if (!bounds) return;

        const rects = measureLayout(tab.layout).panes.map(({ id, box }) => {
            const left = box.fracX * bounds.width + box.pxX;
            const top = box.fracY * bounds.height + box.pxY;
            return {
                id,
                left,
                top,
                right: left + box.fracW * bounds.width + box.pxW,
                bottom: top + box.fracH * bounds.height + box.pxH,
            };
        });

        const next = neighborPane(rects, tab.focusedPaneId, direction);
        if (!next) return;

        patchTab(tabId, current => ({
            ...current,
            focusedPaneId: next,
            // Zoomed, the move carries the zoom along with it: the alternative
            // is focusing a pane the user cannot see.
            zoomedPaneId: current.zoomedPaneId ? next : null,
        }));
    }, [patchTab]);

    /**
     * Pane shortcuts, following Windows Terminal so they are already in the
     * fingers of anyone who splits terminals. Taken in the capture phase, since
     * xterm would otherwise forward them to the remote shell.
     */
    useEffect(() => {
        const handler = (event) => {
            const tab = tabsRef.current.find(t => t.id === activeTabIdRef.current);
            if (tab?.type !== 'terminal') return;

            const paneId = tab.focusedPaneId;
            const split = paneCount(tab.layout) > 1;

            const claim = () => {
                event.preventDefault();
                event.stopPropagation();
            };

            // Broadcast is a two-state chord on purpose: it toggles the scope
            // people actually want, this tab, and the window-wide scope is
            // left to the menu, where it can say how many sessions it means.
            if (event.ctrlKey && event.shiftKey && !event.altKey && event.code === 'KeyB') {
                claim();
                setBroadcast(current => (current === 'off' ? 'tab' : 'off'));
                return;
            }

            if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey) {
                if (event.code === 'Equal' || event.code === 'NumpadAdd') {
                    claim();
                    handleSplitPane(tab.id, paneId, 'row');
                    return;
                }
                if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
                    claim();
                    handleSplitPane(tab.id, paneId, 'column');
                    return;
                }
                if (event.code === 'KeyZ' && split) {
                    claim();
                    handleToggleZoom(tab.id, paneId);
                    return;
                }
            }

            // Everything below only means anything once a tab is split, so an
            // unsplit tab keeps handing these to the shell.
            if (!split) return;

            if (event.ctrlKey && event.shiftKey && !event.altKey && event.code === 'KeyW') {
                claim();
                handleClosePane(tab.id, paneId);
                return;
            }

            if (event.altKey && !event.shiftKey && !event.ctrlKey && ARROW_DIRECTIONS[event.key]) {
                claim();
                handleFocusNeighbor(tab.id, ARROW_DIRECTIONS[event.key]);
            }
        };

        document.addEventListener('keydown', handler, true);
        return () => document.removeEventListener('keydown', handler, true);
    }, [handleSplitPane, handleToggleZoom, handleClosePane, handleFocusNeighbor]);

    /**
     * Whether the assistant is switched on, kept in step with its settings page.
     *
     * The page is open beside this rather than instead of it, so the column has
     * to go the moment the toggle moves rather than at the next launch.
     */
    useEffect(() => {
        window.api.ai.status()
            .then(status => setAssistantShown(status?.settings?.enabled !== false))
            .catch(() => {});

        return window.api.ai.onSettings(next => setAssistantShown(next?.enabled !== false));
    }, []);


    /**
     * Jump from the chat, Usage, or Project panel to either Agent Settings or
     * App Settings, depending on what card was requested.
     */
    const handleOpenAssistantSettings = useCallback((focus = '', agentId = '') => {
        const wanted = typeof focus === 'string' ? focus : '';
        if (AGENT_FOCUSES.has(wanted)) {
            if (typeof agentId === 'string' && agentId && agentId !== activeAgentId
                && agents.some(agent => agent.id === agentId)) selectAgent(agentId);
            window.localStorage.setItem('agentSettings.category', agentCategoryForFocus(wanted));
            window.sessionStorage.setItem('settings.focus', wanted);
            window.dispatchEvent(new Event(AGENT_SETTINGS_JUMP));
            setAgentEditor(null);
            setActiveTabId('home');
            setActiveNav('agent-settings');
            setReachedForPage(count => count + 1);
            return;
        }
        window.localStorage.setItem('settings.category', categoryForFocus(wanted));
        if (wanted) window.sessionStorage.setItem('settings.focus', wanted);
        window.dispatchEvent(new Event(SETTINGS_JUMP));
        setAgentEditor(null);
        setActiveTabId('home');
        setActiveNav('settings');
        setReachedForPage(count => count + 1);
    }, [activeAgentId, agents, selectAgent]);

    /**
     * The assistant offering to take the user to the Snippets page, which is
     * where a spec for it is written. Same shape as the settings jump above.
     */
    const handleOpenSnippets = useCallback(() => {
        setActiveTabId('home');
        setActiveNav('snippets');
        setReachedForPage(count => count + 1);
    }, []);

    // A detached assistant window asking for one of those pages. It has no
    // Home of its own, so the request comes here and the window comes forward.
    // From a detached conversation window. `settings:quickPrompts` names the
    // card to land on, the same way a click in this window does, and
    // `settings:quickPrompts:<agent id>` the agent whose card it is.
    // Also from main, for a notification clicked that has no chat to open:
    // a job's run lands on Runs, a job that could not start on Jobs.
    useEffect(() => window.api.ai.onNavigate?.(({ nav }) => {
        const [page, focus = '', agent = ''] = String(nav || '').split(':');
        if (page === 'settings') handleOpenAssistantSettings(focus, agent);
        else if (page === 'snippets') handleOpenSnippets();
        else if (page === 'runs' || page === 'jobs') {
            setActiveTabId('home');
            setActiveNav(page);
            setReachedForPage(count => count + 1);
        }
    }), [handleOpenAssistantSettings, handleOpenSnippets]);


    /**
     * The things the assistant cannot do for itself.
     *
     * Opening a session means creating a tab, and tabs live here. So the main
     * process asks, this answers, and the tool on the other side is held until
     * it does. Connecting is the interesting one: a tab existing is not the
     * same as a connection working, so the reply waits for the pane to report
     * back rather than claiming success the moment the tab appears.
     */
    useEffect(() => {
        return window.api.ai.onAction(async ({ requestId, action, hostId, sessionId, data }) => {
            const respond = (result) => window.api.ai.respondToAction(requestId, result);

            try {
                if (action === 'connect') {
                    const host = hosts.find(entry => entry.id === hostId);
                    if (!host) {
                        respond({ success: false, message: 'That host is no longer saved' });
                        return;
                    }

                    // Behind the conversation asking for it, not in front of it.
                    const opened = handleConnect(host, null, null, { background: true });
                    if (!opened?.tabId) {
                        respond({ success: false, message: 'The session could not be opened' });
                        return;
                    }

                    const result = await new Promise((resolve) => {
                        assistantConnects.current.set(opened.tabId, resolve);
                        setTimeout(() => {
                            if (assistantConnects.current.delete(opened.tabId)) {
                                resolve({ success: false, message: 'The connection did not complete in time' });
                            }
                        }, 60000);
                    });
                    respond(result);
                    return;
                }

                if (action === 'disconnect') {
                    const controls = paneConnections.current.get(sessionId);
                    if (!controls) {
                        respond({ success: false, message: 'That session is not open here' });
                        return;
                    }
                    controls.disconnect();
                    respond({ success: true });
                    return;
                }

                if (action === 'input') {
                    // Straight to the one session, deliberately not through
                    // handlePaneInput: a tool that names a session must not be
                    // multiplied across every pane by whatever broadcast mode
                    // happens to be on.
                    window.api.ssh.sendInput(sessionId, data);
                    respond({ success: true });
                    return;
                }

                respond({ success: false, message: `Unknown action "${action}"` });
            } catch (error) {
                respond({ success: false, message: error.message });
            }
        });
    }, [hosts, handleConnect]);

    /**
     * Clicking the tab you are on is the same gesture. See `reachedForPage`.
     *
     * The Home tab is the way to the Home page, whichever page of Home was up
     * last: Settings and the inventory are a click away in the sidebar. Not
     * with the agent switched off, which has no Home page to go to.
     */
    const handleTabClick = useCallback((tabId) => {
        if (tabId === 'home' && assistantShownRef.current && activeNavRef.current !== 'home') {
            setActiveNav('home');
            if (tabId !== activeTabIdRef.current) setActiveTabId(tabId);
            return;
        }
        if (tabId === activeTabIdRef.current) setReachedForPage(count => count + 1);
        else setActiveTabId(tabId);
    }, []);

    /**
     * A sheet belongs to the page it was opened from. Leaving that page (to
     * another section of Home, or out to a terminal tab) has to take it with
     * you. Home stays mounted behind a terminal tab rather than unmounting, so
     * without this an open editor would sit over the shell you switched to.
     *
     * Nothing is animated here on purpose: the page the sheet was over is no
     * longer the page on screen, and sliding it away over its replacement puts
     * the motion somewhere it does not belong. Being reached for is the case
     * that does animate, and the sheet handles that itself.
     */
    useEffect(() => {
        setHostModalOpen(false);
        setFolderModalOpen(false);
    }, [activeNav, activeTabId]);

    const handleNewHost = useCallback(() => {
        setEditingHost(null);
        setHostModalOpen(true);
    }, []);

    const handleEditHost = useCallback((host) => {
        setEditingHost(host);
        setHostModalOpen(true);
    }, []);

    /**
     * The tags already in use anywhere in the collection, most used first.
     *
     * Resolved here rather than in the editor because the editor only ever sees
     * one host, and the whole point of offering them is that a tag is shared:
     * you should be able to see that "staging" exists before typing "stage".
     */
    const allTags = useMemo(() => tagCounts(agentHosts).map(entry => entry.tag), [agentHosts]);

    const handleSaveHost = useCallback(async (hostData) => {
        const isEditing = !!hostData.id;
        // A new host is filed where you are standing. An edited one keeps the
        // folder it is already in: the editor can be opened from a search
        // result belonging to another one, and saving is not a move.
        await saveHost(isEditing
            ? hostData
            // Filed where you are standing, under the agent you are working as.
            : { ...hostData, folderId: currentFolderId, agentId: activeAgentId });
        // Closing is the sheet's job: it animates out and then unmounts itself
        // through onClose. Clearing the flag here would cut that short.
        toast.success(isEditing ? `Host "${hostData.name}" updated` : `Host "${hostData.name}" created`, { style: getToastStyle() });
    }, [saveHost, currentFolderId, activeAgentId]);

    const handleDeleteHost = useCallback(async (hostId) => {
        await deleteHost(hostId);
    }, [deleteHost]);

    // Copied in the main process, where the credentials are; the renderer has
    // only ever seen the redacted record.
    const handleDuplicateHost = useCallback(async (host) => {
        await duplicateHost(host.id);
    }, [duplicateHost]);

    /** A restore writes straight to the stores, behind our state. */
    const handleDataImported = useCallback(() => {
        loadData();
        loadKeys();
        refreshConversations();
    }, [loadData, loadKeys, refreshConversations]);

    // The agent's inventory tools save hosts, folders and keys without the
    // renderer asking, so the sidebar has to be told rather than left showing
    // whatever it loaded at startup. Snippets and proxies keep themselves
    // current in their hooks.
    useEffect(() => window.api.inventory?.onChange?.((change) => {
        if (change?.kind === 'hosts') loadData();
        if (change?.kind === 'keys') loadKeys();
    }), [loadData, loadKeys]);

    /**
     * Sessions the agent opened with no window up.
     *
     * Main holds them; this window adopts each as a tab behind whatever is
     * in front, so the person sees the shell the agent has been working in.
     * Asked for once the hosts are known (the tab needs the host record), and
     * again whenever main reports a new one.
     */
    const adoptHeadless = useCallback(async () => {
        if (!window.api.ssh?.headless) return;
        let open = [];
        try {
            open = (await window.api.ssh.headless()) || [];
        } catch {
            return;
        }
        if (open.length === 0) return;
        setTabs(prev => {
            const known = new Set(prev.map(tab => tab.id));
            const added = [];
            for (const session of open) {
                if (known.has(session.sessionId)) continue;
                const host = hosts.find(entry => entry.id === session.hostId);
                if (!host) continue;
                added.push(createTerminalTab(session.sessionId, host, null, { attach: true }));
            }
            return added.length ? [...prev, ...added] : prev;
        });
    }, [hosts]);

    useEffect(() => {
        if (hosts.length === 0) return undefined;
        adoptHeadless();
        return window.api.ssh.onHeadless?.(() => adoptHeadless());
    }, [hosts, adoptHeadless]);

    /**
     * Persist a host edited from inside a live session, currently its port
     * forwards. Panes carry a snapshot of the host they opened with, so every
     * pane pointing at it is refreshed too, or the next edit would be made
     * against a stale copy and silently undo this one.
     */
    const handleUpdateHost = useCallback(async (hostData) => {
        const saved = await saveHost(hostData);
        setTabs(prev => prev.map((tab) => {
            if (tab.type !== 'terminal') return tab;
            const layout = updatePanes(tab.layout, pane => (
                pane.host?.id === saved.id ? { ...pane, host: { ...pane.host, ...saved } } : pane
            ));
            return layout === tab.layout ? tab : { ...tab, layout };
        }));
        // A host edit is rare enough that a wasted array is not worth guarding.
        return saved;
    }, [saveHost]);

    // Folder modal handlers
    const handleNewFolder = useCallback(() => {
        setEditingFolder(null);
        setFolderModalOpen(true);
    }, []);

    const handleEditFolder = useCallback((folder) => {
        setEditingFolder(folder);
        setFolderModalOpen(true);
    }, []);

    const handleSaveFolder = useCallback(async (folderData) => {
        // Same rule as a host: only a new folder is filed where you are
        // standing. Renaming one must not also move it.
        await saveFolder(folderData.id ? folderData : { ...folderData, parentId: currentFolderId });
        // The sheet closes itself once it has finished animating out.
    }, [saveFolder, currentFolderId]);

    const handleDeleteFolder = useCallback(async (folderId) => {
        await deleteFolder(folderId);
    }, [deleteFolder]);

    /**
     * Make a folder without opening the editor, and hand it back.
     *
     * The Hosts page gathers a selection into a new folder, which needs the
     * record (its id, specifically) before it can move anything into it. The
     * sheet is a form; this is one step of a larger action.
     */
    const handleCreateFolder = useCallback((folder) => saveFolder(folder), [saveFolder]);

    const handleDeleteMany = useCallback(async (selection) => {
        await deleteMany(selection);
    }, [deleteMany]);

    const handleNavigateFolder = useCallback((folderId) => {
        setCurrentFolderId(folderId);
    }, []);

    // Fullscreen toggle handler
    const handleToggleFullscreen = useCallback((tabId) => {
        setFullscreenTabId(prev => prev === tabId ? null : tabId);
    }, []);

    /**
     * Which session is which, when several of them are on the same host.
     *
     * Computed once here rather than in each of the two places that show a
     * session, because the whole value of the number is that the tab and the
     * assistant's scope menu agree on it. Two lists counting separately would
     * be worse than no numbers at all: they would look authoritative and point
     * at different terminals.
     *
     * Every terminal pane is counted, connected or not, so a session dropping
     * does not silently renumber the ones beside it.
     */
    const sessionOrdinals = useMemo(() => {
        const entries = [];
        for (const tab of tabs) {
            if (tab.type !== 'terminal') continue;
            for (const pane of collectPanes(tab.layout)) {
                if (pane.mode !== 'terminal') continue;
                entries.push({ id: pane.id, key: pane.host?.id || pane.title || '' });
            }
        }
        return numberSessions(entries);
    }, [tabs]);


    // Filter hosts and folders for current view
    const currentHosts = agentHosts.filter(h => (h.folderId || '') === currentFolderId);
    const currentFolders = folders.filter(f => (f.parentId || '') === currentFolderId);

    /**
     * Hosts with a session open somewhere in the window, so the Hosts page can
     * mark them. Derived from the tabs rather than tracked alongside them: a
     * mirrored set would be one more thing to keep in step every time a pane
     * opens, drops or closes.
     */
    const connectedHostIds = useMemo(() => {
        const ids = new Set();
        for (const tab of tabs) {
            if (tab.type !== 'terminal') continue;
            for (const pane of collectPanes(tab.layout)) {
                if (pane.mode === 'terminal' && pane.connected && pane.host?.id) ids.add(pane.host.id);
            }
        }
        return ids;
    }, [tabs]);

    /**
     * The sessions the assistant can be pointed at, and which one is in front.
     *
     * Derived from the tab tree rather than asked for over IPC: the tree is
     * the model of what is open, and a second list that could disagree with it
     * is a bug waiting to happen.
     */
    const assistantSessions = useMemo(() => {
        const sessions = [];
        for (const tab of tabs) {
            if (tab.type !== 'terminal') continue;
            for (const pane of collectPanes(tab.layout)) {
                if (pane.mode !== 'terminal' || !pane.connected) continue;
                sessions.push({
                    sessionId: pane.id,
                    // The saved host this terminal came from, when it came from
                    // one. It is what lets the scope menu say a host already
                    // has sessions open, and what lets pinning that host cover
                    // them without naming each one.
                    hostId: pane.host?.id || '',
                    hostName: pane.host?.name || pane.title || '',
                    address: pane.host?.host || '',
                    // The same pair the tab strip draws this session's icon
                    // from, so a row in the assistant's picker and the tab it
                    // refers to are recognisably the same machine.
                    os: hostOs(pane.host),
                    distro: pane.host?.distro || '',
                    // The same number the tab strip is showing, so "the second
                    // web-01" means one terminal rather than two.
                    ordinal: sessionOrdinals.get(pane.id) || 0,
                });
            }
        }
        return sessions;
    }, [tabs, sessionOrdinals]);

    const activeSessionId = useMemo(() => {
        const tab = tabs.find(entry => entry.id === activeTabId);
        if (tab?.type !== 'terminal') return '';
        const pane = findPane(tab.layout, tab.focusedPaneId);
        return pane?.mode === 'terminal' && pane.connected ? pane.id : '';
    }, [tabs, activeTabId]);

    /* -------------------------------------------------------------- *
     * Conversations
     *
     * The agent's chats are tabs of the window, beside the sessions. What
     * the strip does to a tab (close, reorder, group) is handled above with
     * every other tab; what is particular to a conversation lives in the hook.
     * -------------------------------------------------------------- */

    const {
        openConversationIds,
        statuses: conversationStatuses,
        reportStatus: reportConversationStatus,
        scopePropsFor,
        setConversation,
        addTab: addConversationTab,
        openConversation,
        removeConversation,
        detachTabs: detachConversationTabs,
    } = useConversationTabs({
        tabs,
        setTabs,
        activeTabId,
        setActiveTabId,
        sessions: assistantSessions,
        hosts,
        activeSessionId,
        enabled: assistantShown,
    });

    const handleNewConversation = useCallback(
        () => addConversationTab('', activeAgentId),
        [addConversationTab, activeAgentId],
    );

    /** A chat with a given agent, from the agent menu, without selecting it. */
    const handleNewConversationWith = useCallback(
        (agentId) => addConversationTab('', agentId, { keepAgent: true }),
        [addConversationTab],
    );

    const handleOpenConversation = useCallback(
        (conversationId) => {
            setAgentEditor(null);
            openConversation(conversationId, activeAgentId);
        },
        [openConversation, activeAgentId],
    );

    /**
     * When a conversation tab adopts a conversation id in Bots mode, pin that
     * id onto its agent if it does not have one yet so the bot keeps one
     * ongoing thread indefinitely.
     */
    const handleSetConversation = useCallback((tabId, conversationId) => {
        setConversation(tabId, conversationId);
        if (!conversationId || sidebarModeRef.current !== 'bots') return;
        const tab = tabsRef.current.find(entry => entry.id === tabId);
        if (tab?.groupId) {
            refreshGroupThreads();
            return;
        }
        const agentId = tab?.agentId || activeAgentIdRef.current;
        if (!agentId) return;
        const agent = agentsRef.current.find(entry => entry.id === agentId);
        const existingThread = botThreadsRef.current[agentId];
        if (agent && (!agent.botConversationId || !existingThread)) {
            saveAgent({ id: agentId, botConversationId: conversationId }).catch(() => {});
        }
        refreshBotThreads();
    }, [setConversation, saveAgent, refreshBotThreads]);

    /**
     * Open a bot's single ongoing chat in Bots mode: select the bot, focus or
     * open its pinned/latest thread, or open/reuse one fresh tab if it has no
     * messages yet.
     */
    const handleOpenBot = useCallback((agentId) => {
        if (!agentId) return;
        setAgentEditor(null);
        if (agentId !== activeAgentIdRef.current) selectAgent(agentId);

        const thread = botThreadsRef.current[agentId];
        const agent = agentsRef.current.find(entry => entry.id === agentId);
        const targetId = thread?.conversationId
            || (!botThreadsLoadedRef.current ? (agent?.botConversationId || '') : '');

        if (targetId) {
            openConversation(targetId, agentId);
            if (agent && agent.botConversationId !== targetId) {
                saveAgent({ id: agentId, botConversationId: targetId }).catch(() => {});
            }
            return;
        }

        const existingEmpty = tabsRef.current.find(tab => (
            tab.type === 'conversation' && !tab.conversationId && tab.agentId === agentId
        ));
        if (existingEmpty) {
            setActiveTabId(existingEmpty.id);
            return;
        }
        addConversationTab('', agentId, { keepAgent: true });
    }, [selectAgent, openConversation, saveAgent, addConversationTab]);

    const handleOpenChatGroup = useCallback((groupId) => {
        if (!groupId) return;
        setAgentEditor(null);
        const group = groupsRef.current.find(entry => entry.id === groupId);
        if (!group) return;
        const leadAgentId = group.memberAgentIds?.[0] || activeAgentIdRef.current;
        const thread = groupThreadsRef.current[groupId];
        const targetId = thread?.conversationId || group.conversationId || '';
        if (targetId) {
            openConversation(targetId, leadAgentId, { groupId });
            return;
        }
        const existingTab = tabsRef.current.find(tab => (
            tab.type === 'conversation' && tab.groupId === groupId
        ));
        if (existingTab) {
            setActiveTabId(existingTab.id);
            return;
        }
        addConversationTab('', leadAgentId, { keepAgent: true, groupId });
    }, [openConversation, addConversationTab]);

    const handleNewChatGroup = useCallback(() => {
        setGroupModal({ open: true, group: null });
    }, []);

    const handleEditChatGroup = useCallback((groupId) => {
        const found = groupsRef.current.find(entry => entry.id === groupId) || null;
        if (found) setGroupModal({ open: true, group: found });
    }, []);

    const handleDeleteChatGroup = useCallback(async (groupId) => {
        const found = groupsRef.current.find(entry => entry.id === groupId);
        if (!found) return;
        const res = await removeGroup(groupId);
        if (res?.error) {
            toast.error(res.error, { style: getToastStyle() });
            return;
        }
        // Close any open tab holding this group chat.
        setTabs(current => current.filter(tab => !(
            tab.type === 'conversation'
            && (tab.groupId === groupId || (found.conversationId && tab.conversationId === found.conversationId))
        )));
        refreshGroupThreads();
    }, [removeGroup, refreshGroupThreads]);

    const handleSaveChatGroupModal = useCallback(async (payload) => {
        if (payload?.id) {
            const res = await updateGroup(payload);
            if (!res?.error) refreshGroupThreads();
            return res;
        }
        const res = await createGroup(payload);
        if (!res?.error && res?.group?.id) {
            refreshGroupThreads();
            // Open the newly created group chat right away.
            const created = res.group;
            const leadId = created.memberAgentIds?.[0] || activeAgentIdRef.current;
            if (created.conversationId) {
                openConversation(created.conversationId, leadId, { groupId: created.id });
            } else {
                addConversationTab('', leadId, { keepAgent: true, groupId: created.id });
            }
        }
        return res;
    }, [createGroup, updateGroup, refreshGroupThreads, openConversation, addConversationTab]);

    /**
     * A message sent from Home: a tab for the conversation Home made, which
     * sends the message once it holds it. See `launch` in AssistantConversation.
     * From octopus mode the tab opens behind Home and stays the agent's it
     * was sent to, whoever is selected.
     */
    const handleLaunchConversation = useCallback(
        ({ agentId, background = false, ...message }) => addConversationTab(
            message.conversationId || '',
            agentId || activeAgentId,
            { launch: message, ...(background ? { background: true, keepAgent: true } : {}) },
        ),
        [addConversationTab, activeAgentId],
    );

    /* -------------------------------------------------------------- *
     * Conversation split view
     *
     * Two or more chats side by side, resizable via the same SplitLayout
     * engine the terminals use. The tab strip stays the model: panes point
     * at conversation tabs, and closing a tab parks it while the pane
     * becomes a picker so the arranged geometry survives.
     * -------------------------------------------------------------- */

    const conversationSplit = useConversationSplit({ tabs, activeTabId });

    const handleConversationSplitStart = useCallback((tabId) => {
        if (conversationSplit.panes.length >= MAX_CONVERSATION_PANES) {
            toast.error(t('assistant.splitLimit', { count: MAX_CONVERSATION_PANES }), { style: getToastStyle() });
            return;
        }
        // A fresh split opens side by side; dragging headers rearranges
        // from there, so one button covers every direction.
        conversationSplit.startSplit(tabId, 'row');
    }, [conversationSplit, t]);

    /**
     * The same split, opened from a terminal tab: the session on one side
     * and a picker on the other, which offers the open chats and a new one.
     */
    const handleTerminalSplitWithChat = useCallback((tabId) => {
        const { layout, panes, focusedPaneId } = conversationSplit;
        if (layout) {
            // A split is already arranged: join it rather than replace it,
            // beside the pane last in focus.
            if (panes.length >= MAX_CONVERSATION_PANES) {
                toast.error(t('assistant.splitLimit', { count: MAX_CONVERSATION_PANES }), { style: getToastStyle() });
                return;
            }
            conversationSplit.splitPaneById(focusedPaneId || panes[0]?.id, 'row', tabId);
        } else {
            conversationSplit.startSplit(tabId, 'row');
        }
        setActiveTabId(tabId);
    }, [conversationSplit, t]);

    const handleConversationSplitPane = useCallback((paneId, direction) => {
        if (conversationSplit.panes.length >= MAX_CONVERSATION_PANES) {
            toast.error(t('assistant.splitLimit', { count: MAX_CONVERSATION_PANES }), { style: getToastStyle() });
            return;
        }
        conversationSplit.splitPaneById(paneId, direction);
    }, [conversationSplit, t]);

    const handleConversationClosePane = useCallback((paneId) => {
        const frontTabId = conversationSplit.closePane(paneId);
        if (frontTabId) setActiveTabId(frontTabId);
    }, [conversationSplit]);

    const handleConversationExitSplit = useCallback(() => {
        const focused = conversationSplit.layout
            ? collectPanes(conversationSplit.layout).find((pane) => pane.id === conversationSplit.focusedPaneId)
            : null;
        conversationSplit.exitSplit();
        if (focused?.tabId) setActiveTabId(focused.tabId);
    }, [conversationSplit]);

    const handleConversationFocusPane = useCallback((paneId, tabId) => {
        conversationSplit.focusPane(paneId);
        if (tabId && tabId !== activeTabIdRef.current) setActiveTabId(tabId);
    }, [conversationSplit]);

    const handleConversationPickTab = useCallback((paneId, tabId) => {
        conversationSplit.setPaneTab(paneId, tabId);
        setActiveTabId(tabId);
    }, [conversationSplit]);

    const handleConversationNewIntoPane = useCallback((paneId) => {
        const id = addConversationTab('', activeAgentId);
        conversationSplit.setPaneTab(paneId, id);
    }, [conversationSplit, addConversationTab, activeAgentId]);

    const handleConversationMovePane = useCallback((paneId, drop) => {
        conversationSplit.movePaneTo(paneId, drop);
    }, [conversationSplit]);

    // Clicking the strip while split: a chat already on screen takes focus,
    // one that is not replaces the focused pane. Otherwise the strip would
    // highlight a conversation nobody can see.
    useEffect(() => {
        if (!conversationSplit.active || !conversationSplit.layout) return;
        const front = tabsRef.current.find((tab) => tab.id === activeTabId);
        if (front?.type !== 'conversation' && front?.type !== 'terminal') return;
        const panes = collectPanes(conversationSplit.layout);
        const holder = panes.find((pane) => pane.tabId === activeTabId);
        if (holder) {
            if (holder.id !== conversationSplit.focusedPaneId) conversationSplit.focusPane(holder.id);
            return;
        }
        // A terminal outside the split takes the window as it always has;
        // only chats are pulled into a pane by the strip.
        if (front.type !== 'conversation') return;
        // A fresh chat lands in an empty picker first so it never covers a
        // conversation the user arranged on screen.
        const empty = panes.find((pane) => !pane.tabId);
        const target = empty || panes.find((pane) => pane.id === conversationSplit.focusedPaneId) || panes[0];
        if (target && target.tabId !== activeTabId) conversationSplit.setPaneTab(target.id, activeTabId);
    }, [activeTabId, conversationSplit]);

    /**
     * The conversation last in front, so Ctrl+Shift+A from a terminal goes
     * back to the chat that was being had rather than to whichever one sits
     * last in the strip.
     */
    const lastConversationId = useRef('');
    useEffect(() => {
        if (tabs.find(tab => tab.id === activeTabId)?.type === 'conversation') {
            lastConversationId.current = activeTabId;
        }
    }, [tabs, activeTabId]);

    /**
     * The agent, from anywhere.
     *
     * Ctrl+Shift+A brings the conversation forward, the last one that was if
     * a terminal is in front, opening a fresh one if there is none. Ctrl+N is
     * a new conversation and Ctrl+Shift+N a new session; Ctrl+N is left alone
     * while a terminal is in front, since a shell has its own meaning for it
     * and the menu offers the same thing.
     */
    useEffect(() => {
        const handler = (event) => {
            if (!event.ctrlKey || event.altKey || event.metaKey) return;
            const active = tabsRef.current.find(tab => tab.id === activeTabIdRef.current);
            const claim = () => {
                event.preventDefault();
                event.stopPropagation();
            };

            if (event.shiftKey && event.code === 'KeyN') {
                claim();
                handleNewTab();
                return;
            }

            if (event.shiftKey && event.code === 'KeyA' && assistantShown) {
                claim();
                if (active?.type === 'conversation') return;
                const last = tabsRef.current.find(tab => tab.id === lastConversationId.current);
                const target = last || [...tabsRef.current].reverse().find(tab => tab.type === 'conversation');
                if (target) setActiveTabId(target.id);
                else handleNewConversation();
                return;
            }

            if (!event.shiftKey && event.code === 'KeyN' && active?.type !== 'terminal') {
                claim();
                if (assistantShown) handleNewConversation();
                else handleNewTab();
                return;
            }

            // Ctrl+B is tmux's prefix, so a terminal in front keeps it; the
            // button in the title bar does the same thing there.
            if (!event.shiftKey && event.code === 'KeyB' && active?.type !== 'terminal') {
                claim();
                toggleSidebar();
            }
        };

        document.addEventListener('keydown', handler, true);
        return () => document.removeEventListener('keydown', handler, true);
    }, [assistantShown, handleNewTab, handleNewConversation, toggleSidebar]);

    /**
     * Back / Forward screen history for the top-left arrows in the title bar.
     *
     * Tracks Home pages (including Hosts folders) as well as conversation,
     * terminal and launcher tabs. Closed non-conversation tabs are skipped so
     * Back and Forward never land on a dead screen; closed conversations can
     * still be revisited unless deleted.
     */
    const activeTabForNav = tabs.find(tab => tab.id === activeTabId);
    const activeConversationIdForNav = activeTabForNav?.type === 'conversation'
        ? (activeTabForNav.conversationId || '')
        : '';
    const [navHistory, setNavHistory] = useState(() => createNavHistory({
        tabId: activeTabId,
        nav: activeNav,
        folderId: currentFolderId,
        conversationId: activeConversationIdForNav,
    }));
    const navHistoryRef = useRef(navHistory);
    navHistoryRef.current = navHistory;
    // Set while applying a Back / Forward jump so the watcher below does not
    // treat that transition as a new visit and wipe the forward stack.
    const navSteppingRef = useRef(false);

    useEffect(() => {
        const entry = {
            tabId: activeTabId,
            nav: activeNav,
            folderId: activeNav === 'hosts' ? currentFolderId : '',
            conversationId: activeConversationIdForNav,
        };
        if (navSteppingRef.current) {
            navSteppingRef.current = false;
            setNavHistory(current => {
                const top = current.entries[current.index];
                if (top && navEntryKey(top) === navEntryKey(entry)) {
                    return replaceNavHistory(current, entry);
                }
                return current;
            });
            return;
        }
        if (navReplaceNextRef.current) {
            navReplaceNextRef.current = false;
            setNavHistory(current => replaceNavHistory(current, entry));
            return;
        }
        setNavHistory(current => pushNavHistory(current, entry));
    }, [activeTabId, activeNav, currentFolderId, activeConversationIdForNav]);

    const canVisitNavEntry = useCallback((entry) => {
        if (!entry) return false;
        if (entry.tabId === 'home') {
            if (!assistantShown && (entry.nav === 'home' || entry.nav === 'conversations')) return false;
            if (entry.nav === 'hosts' && entry.folderId && !folders.some(folder => folder.id === entry.folderId)) {
                return false;
            }
            return true;
        }
        if (tabs.some(tab => tab.id === entry.tabId)) return true;
        if (entry.conversationId && assistantShown) return true;
        return false;
    }, [assistantShown, folders, tabs]);

    const canGoBack = useMemo(
        () => canStepNav(navHistory, -1, canVisitNavEntry),
        [navHistory, canVisitNavEntry],
    );
    const canGoForward = useMemo(
        () => canStepNav(navHistory, 1, canVisitNavEntry),
        [navHistory, canVisitNavEntry],
    );

    const stepNavigation = useCallback((direction) => {
        const { state: nextState, entry } = stepNavHistory(navHistoryRef.current, direction, canVisitNavEntry);
        if (!entry) return;
        navSteppingRef.current = true;
        navHistoryRef.current = nextState;
        setNavHistory(nextState);

        if (entry.tabId === 'home') {
            setActiveTabId('home');
            setActiveNav(entry.nav || 'home');
            if (entry.nav === 'hosts') setCurrentFolderId(entry.folderId || '');
            return;
        }
        if (tabsRef.current.some(tab => tab.id === entry.tabId)) {
            setActiveTabId(entry.tabId);
            return;
        }
        if (entry.conversationId) {
            handleOpenConversation(entry.conversationId);
        }
    }, [canVisitNavEntry, handleOpenConversation]);

    const handleGoBack = useCallback(() => stepNavigation(-1), [stepNavigation]);
    const handleGoForward = useCallback(() => stepNavigation(1), [stepNavigation]);

    // Alt+Left / Alt+Right (outside terminals, and outside text fields on Mac
    // where Option+Arrow moves by word) and mouse Back / Forward side buttons.
    useEffect(() => {
        const onKeyDown = (event) => {
            if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            const active = tabsRef.current.find(tab => tab.id === activeTabIdRef.current);
            if (active?.type === 'terminal') return;
            if (IS_MAC && document.activeElement?.matches?.('input, textarea, [contenteditable="true"]')) return;
            event.preventDefault();
            event.stopPropagation();
            stepNavigation(event.key === 'ArrowLeft' ? -1 : 1);
        };
        const onMouseUp = (event) => {
            if (event.button !== 3 && event.button !== 4) return;
            event.preventDefault();
            stepNavigation(event.button === 3 ? -1 : 1);
        };
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('mouseup', onMouseUp);
        return () => {
            document.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('mouseup', onMouseUp);
        };
    }, [stepNavigation]);

    /**
     * The agent switched off in Settings takes its tabs with it, and the
     * Conversations page gives way to Hosts. Nothing is parked or closed:
     * switching it back on reads the same ids back from the last launch's
     * record, which this deliberately stops writing meanwhile.
     */
    useEffect(() => {
        if (assistantShown) return;
        setTabs(prev => (prev.some(tab => tab.type === 'conversation')
            ? prev.filter(tab => tab.type !== 'conversation')
            : prev));
        setActiveTabId(current => (
            tabsRef.current.find(tab => tab.id === current)?.type === 'conversation' ? 'home' : current
        ));
        setActiveNav(nav => (nav === 'conversations' || nav === 'home' ? 'hosts' : nav));
    }, [assistantShown]);

    /** Deleting asks first, from a tab's menu and from the sidebar alike. */
    const [confirming, setConfirming] = useState(null);

    const confirmDeleteConversation = useCallback((conversationId, name) => {
        setConfirming({
            title: t('conversations.deleteTitle'),
            message: t('conversations.deleteMessage', { name: name || t('assistant.newConversation') }),
            confirmLabel: t('common.delete'),
            onConfirm: async () => {
                setConfirming(null);
                setNavHistory(current => pruneNavHistory(current, entry => entry.conversationId !== conversationId));
                await removeConversation(conversationId);
                refreshConversations();
            },
        });
    }, [removeConversation, refreshConversations, t]);

    const handleDeleteConversationTab = useCallback((tabId) => {
        const tab = tabsRef.current.find(entry => entry.id === tabId);
        if (tab?.type !== 'conversation' || !tab.conversationId) return;
        confirmDeleteConversation(
            tab.conversationId,
            tab.customTitle || conversationStatuses[tabId]?.title || '',
        );
    }, [conversationStatuses, confirmDeleteConversation]);

    /* -------------------------------------------------------------- *
     * Agents
     * -------------------------------------------------------------- */

    /** `{ agent }` to edit one, `{ agent: null }` to make one; rendered in the main card. */
    const [agentEditor, setAgentEditor] = useState(null);
    const [agentIntro, setAgentIntro] = useState(null);
    const clearAgentIntro = useCallback(() => setAgentIntro(null), []);
    const navBeforeAgentEditor = useRef(null);

    const openAgentEditor = useCallback((agent) => {
        if (!agentEditor) {
            navBeforeAgentEditor.current = { nav: activeNavRef.current, tabId: activeTabIdRef.current };
        }
        setAgentEditor({ agent });
        if (activeTabIdRef.current !== 'home') setActiveTabId('home');
    }, [agentEditor]);

    const handleNewAgent = useCallback(() => openAgentEditor(null), [openAgentEditor]);
    /** Open Agent Settings on Identity & Look for any agent by id (or the active one). */
    const handleRenameAgent = useCallback((agentId) => {
        const agent = agentId ? agents.find(entry => entry.id === agentId) : activeAgent;
        if (!agent) return;
        if (agent.id !== activeAgentId) selectAgent(agent.id);
        window.localStorage.setItem('agentSettings.category', 'identity');
        window.dispatchEvent(new Event(AGENT_SETTINGS_JUMP));
        setAgentEditor(null);
        setActiveTabId('home');
        setActiveNav('agent-settings');
        setReachedForPage(count => count + 1);
    }, [agents, activeAgent, activeAgentId, selectAgent]);

    const handleCloseAgentEditor = useCallback(() => {
        const before = navBeforeAgentEditor.current;
        navBeforeAgentEditor.current = null;
        setAgentEditor(null);
        if (before) {
            setActiveNav(before.nav || 'home');
            const tabStillOpen = before.tabId && tabsRef.current.some(tab => tab.id === before.tabId);
            setActiveTabId(tabStillOpen ? before.tabId : 'home');
        }
    }, []);

    const handleSaveAgentName = useCallback(async (name, look, sandbox = null, options = {}) => {
        const patch = sandbox ? { sandbox } : {};
        const { color, shape, finish } = look;
        const fields = { name, color, shape, finish, ...patch };
        const editing = agentEditor?.agent;
        if (editing) {
            await saveAgent({ id: editing.id, ...fields });
            handleCloseAgentEditor();
        } else {
            await saveAgent(fields);
            navBeforeAgentEditor.current = null;
            if (options?.handoff) setAgentIntro(options.handoff);
            setAgentEditor(null);
            setActiveNav('home');
            setActiveTabId('home');
        }
    }, [agentEditor, saveAgent, handleCloseAgentEditor]);

    const handleDeleteAgent = useCallback((agentId) => {
        const agent = agents.find(entry => entry.id === agentId);
        if (!agent) return;
        setConfirming({
            title: t('agents.deleteTitle'),
            message: t('agents.deleteMessage', { name: agent.name }),
            confirmLabel: t('common.delete'),
            onConfirm: async () => {
                setConfirming(null);
                const result = await removeAgent(agentId);
                if (result?.error) toast.error(result.error, { style: getToastStyle() });
            },
        });
    }, [agents, removeAgent, t]);

    /**
     * Conversation tabs whose turn ended while they were out of sight, marked
     * on the strip until they are looked at. A turn that ends in front of the
     * user has been seen ending, so only an unseen one counts.
     */
    const [finishedTabIds, setFinishedTabIds] = useState(() => new Set());

    /**
     * What the tab strip needs to know, which is about the tab's focused pane
     * rather than the tab. Derived rather than mirrored into the tab, so a
     * split can never leave the strip describing a pane that is gone.
     *
     * A conversation is named by what it was about, as reported by the tab
     * itself, unless the user renamed it.
     */
    const stripTabs = useMemo(() => tabs.map((tab) => {
        if (tab.type === 'conversation') {
            const status = conversationStatuses[tab.id];
            return {
                ...tab,
                title: tab.customTitle || status?.title || t('assistant.newConversation'),
                renamed: Boolean(tab.customTitle),
                busy: Boolean(status?.busy),
                // Stopped on a question or an approval: marked apart from
                // working, which a turn held on a question also is.
                waiting: Boolean(status?.waiting),
                finished: finishedTabIds.has(tab.id),
                agentLook: lookFor(tab.agentId),
            };
        }

        if (tab.type !== 'terminal') return tab;

        const panes = collectPanes(tab.layout);
        const focused = panes.find(pane => pane.id === tab.focusedPaneId) || panes[0];
        const sessions = panes.filter(pane => pane.mode === 'terminal');

        return {
            ...tab,
            // A name the user typed wins over the pane's, and keeps winning
            // after a split changes which pane is focused.
            title: tab.customTitle || focused?.title || 'Session',
            renamed: Boolean(tab.customTitle),
            // Which `web-01` this one is, when it is not the only one open. A
            // tab the user has named is already telling them apart, so it is
            // left alone: a number on a name somebody chose says nothing.
            ordinal: tab.customTitle ? 0 : (sessionOrdinals.get(focused?.id) || 0),
            host: focused?.host,
            // One pane still dialling, or dropped, is worth showing on the tab.
            connected: sessions.length > 0 && sessions.every(pane => pane.connected),
            paneCount: panes.length,
            // What the strip's own menu offers: there is nothing to disconnect
            // with none of them up, and nothing to reconnect with all of them.
            sessionCount: sessions.length,
            liveCount: sessions.filter(pane => pane.connected).length,
        };
    }), [tabs, sessionOrdinals, conversationStatuses, finishedTabIds, lookFor, t]);

    // The same chats by conversation id, for the sidebar's list to mark them
    // the way the strip does. A chat with no tab has nowhere it was unseen.
    const finishedConversationIds = useMemo(() => new Set(tabs
        .filter(tab => tab.type === 'conversation' && tab.conversationId && finishedTabIds.has(tab.id))
        .map(tab => tab.conversationId)), [tabs, finishedTabIds]);

    const activeTab = tabs.find(tab => tab.id === activeTabId);

    // A terminal sitting in the conversation split is a pane of it, not a
    // tab taking the width: clicking from the chat into it must not swing
    // the sidebar shut and reflow every pane.
    const terminalInSplit = activeTab?.type === 'terminal'
        && Boolean(conversationSplit.layout)
        && collectPanes(conversationSplit.layout).some((pane) => pane.tabId === activeTab.id);
    const sidebarCollapsed = takesTheWidth(activeTab) && !terminalInSplit
        ? sidebarPeekTabId !== activeTabId
        : sidebarHidden;

    /* Split-view inputs, memoized so the split subtree keeps its memo hits:
     * fresh collections here would re-render every pane on each App render,
     * which is exactly the tab-switch jank a split must not add. */
    const splitConversationTabs = useMemo(
        () => stripTabs.filter((tab) => tab.type === 'conversation'),
        [stripTabs],
    );
    const splitTabById = useMemo(
        () => new Map(tabs.filter((tab) => tab.type === 'conversation').map((tab) => [tab.id, tab])),
        [tabs],
    );
    const splitSessionTabs = useMemo(
        () => stripTabs.filter((tab) => tab.type === 'terminal'),
        [stripTabs],
    );
    const splitSessionById = useMemo(
        () => new Map(splitSessionTabs.map((tab) => [tab.id, tab])),
        [splitSessionTabs],
    );
    const splitTabIds = useMemo(
        () => new Set(
            conversationSplit.layout
                ? collectPanes(conversationSplit.layout).map((pane) => pane.tabId).filter(Boolean)
                : [],
        ),
        [conversationSplit.layout],
    );
    splitTabIdsRef.current = splitTabIds;

    // The chats on screen: the tab in front, and with the split up, every
    // chat in it, since a pane beside the focused one is seen finishing too.
    // A terminal in the split being the one in focus still shows the split.
    const splitShown = Boolean(conversationSplit.active && conversationSplit.layout)
        && (activeTab?.type === 'conversation'
            || (activeTab?.type === 'terminal' && splitTabIds.has(activeTab.id)));

    /**
     * Where each terminal tab in the split sits, as CSS for its wrapper.
     *
     * The terminal is never rendered by the split itself: moving it into the
     * split's tree would remount it, and a remounted terminal dials a second
     * shell and loses its scrollback. Its wrapper stays where terminal tabs
     * live and is laid over its pane instead, below the strip the split
     * draws at the pane's head.
     */
    const splitTerminalPlaces = useMemo(() => {
        const places = new Map();
        if (!splitShown) return places;
        const { panes } = measureLayout(conversationSplit.layout);
        for (const pane of panes) {
            if (!pane.node.tabId || !splitSessionById.has(pane.node.tabId)) continue;
            places.set(pane.node.tabId, {
                paneId: pane.id,
                style: insetBoxStyle(pane.box, PANE_INSET, SPLIT_SESSION_HEADER),
            });
        }
        return places;
    }, [splitShown, conversationSplit.layout, splitSessionById]);
    const inView = useCallback(
        (tabId) => tabId === activeTabId || (splitShown && splitTabIds.has(tabId)),
        [activeTabId, splitShown, splitTabIds],
    );
    const inViewRef = useRef(inView);
    inViewRef.current = inView;

    // Main is told which chats are on screen, so a turn ending or a question
    // asked in one that is not comes with a notification. Keyed by the list,
    // so a render that changes nothing sends nothing.
    const inViewKey = tabs
        .filter(tab => tab.type === 'conversation' && tab.conversationId && inView(tab.id))
        .map(tab => tab.conversationId)
        .join('\n');
    useEffect(() => {
        window.api.ai.setInView?.(inViewKey ? inViewKey.split('\n') : []).catch(() => {});
    }, [inViewKey]);

    // A tab going from busy to idle out of sight has finished. Read through
    // the ref so switching tabs alone never looks like a turn ending.
    const wasBusy = useRef({});
    useEffect(() => {
        const ended = [];
        for (const [tabId, status] of Object.entries(conversationStatuses)) {
            const busy = Boolean(status?.busy);
            if (wasBusy.current[tabId] && !busy && !inViewRef.current(tabId)) ended.push(tabId);
            wasBusy.current[tabId] = busy;
        }
        if (ended.length > 0) setFinishedTabIds(current => new Set([...current, ...ended]));
    }, [conversationStatuses]);

    // Looking at a tab is what clears it; closing one lets it go.
    useEffect(() => {
        setFinishedTabIds((current) => {
            if (current.size === 0) return current;
            const kept = [...current].filter(tabId => !inView(tabId) && tabs.some(tab => tab.id === tabId));
            return kept.length === current.size ? current : new Set(kept);
        });
    }, [inView, tabs]);

    // What the assistant's own windows cannot see: the same three things the
    // panel in this window is handed, published to main and relayed on.
    useEffect(() => {
        if (!assistantShown) return;
        window.api.ai.publishContext?.({ sessions: assistantSessions, hosts: agentHosts, activeSessionId })
            .catch(() => {});
    }, [assistantShown, assistantSessions, agentHosts, activeSessionId]);

    return (
        // `app-drag` turns the gutter around the shell into a window frame you
        // can drag; `#app-layout` below opts back out for the content.
        <div
            className="app-ground h-full flex flex-col bg-gray-100 dark:bg-surface-base text-gray-900 dark:text-gray-100 font-inter overflow-hidden app-drag selection:bg-yellow-500/30 selection:text-yellow-600 dark:selection:text-yellow-400"
            style={{
                // A single gutter around the shell, and the same value between
                // the title bar and the content below it. Fullscreen drops it
                // so the terminal reaches the window edges.
                padding: fullscreenTabId ? 0 : APP_GUTTER,
                gap: fullscreenTabId ? 0 : APP_GUTTER,
            }}
        >
            {!fullscreenTabId && (
                <TitleBar
                    tabs={stripTabs}
                    activeTabId={activeTabId}
                    onTabClick={handleTabClick}
                    onTabClose={handleCloseTab}
                    onTabCloseOthers={handleCloseOtherTabs}
                    onTabCloseRight={handleCloseTabsToRight}
                    onTabDuplicate={handleDuplicateTab}
                    onTabDisconnect={handleDisconnectTab}
                    onTabReconnect={handleReconnectTab}
                    onTabRename={handleRenameTab}
                    onTabColor={handleColorTab}
                    onTabGroup={handleGroupTab}
                    onTabUngroup={handleUngroupTab}
                    onTabNewGroup={handleNewGroupFromTab}
                    onTabReorder={handleReorderTabs}
                    onGroupRename={handleRenameGroup}
                    onGroupColor={handleColorGroup}
                    onGroupDelete={handleDeleteGroup}
                    groups={tabGroups}
                    broadcast={broadcast}
                    broadcastCount={broadcastCount}
                    onBroadcastChange={setBroadcast}
                    onTabDetach={(tabId) => detachConversationTabs([tabId])}
                    onConversationDelete={handleDeleteConversationTab}
                    onNewConversationWith={handleNewConversationWith}
                    // What right-clicking the plus offers. None with the
                    // agent off, where the plus opens a session instead.
                    agents={assistantShown ? agents : NO_AGENTS}
                    onNewTab={assistantShown ? handleNewConversation : handleNewTab}
                    newTabLabel={assistantShown ? t('titleBar.newConversation') : t('newTab.title')}
                    onNewSession={handleNewTab}
                    sidebarOpen={!sidebarCollapsed}
                    onToggleSidebar={toggleSidebar}
                    canGoBack={canGoBack}
                    canGoForward={canGoForward}
                    onGoBack={handleGoBack}
                    onGoForward={handleGoForward}
                    projectPanelOpen={projectPanelOpen}
                    onToggleProjectPanel={toggleProjectPanel}
                />
            )}

            <div className="flex flex-1 min-h-0 app-no-drag" id="app-layout">
                <Sidebar
                    mode={sidebarMode}
                    onToggleMode={toggleSidebarMode}
                    agents={agents}
                    activeAgent={activeAgent}
                    activeBotId={activeTab?.type === 'conversation'
                        ? (activeTab.agentId || activeAgentId)
                        : activeAgentId}
                    botThreads={botThreads}
                    onOpenBot={handleOpenBot}
                    groups={groups}
                    activeGroupId={activeTab?.type === 'conversation' ? (groupFor(activeTab)?.id || '') : ''}
                    groupThreads={groupThreads}
                    onOpenGroup={handleOpenChatGroup}
                    onNewGroup={handleNewChatGroup}
                    onEditGroup={handleEditChatGroup}
                    onDeleteGroup={handleDeleteChatGroup}
                    onSelectAgent={(id) => { setAgentEditor(null); selectAgent(id); }}
                    onNewAgent={handleNewAgent}
                    onRenameAgent={handleRenameAgent}
                    onDeleteAgent={handleDeleteAgent}
                    onNewConversationWith={handleNewConversationWith}
                    // A conversation in front lights the list it is in; any
                    // inventory page lights its own icon in the left rail.
                    activeNav={activeTab?.type === 'conversation' ? 'conversations' : activeNav}
                    onNavChange={handleNavChange}
                    onNavBack={handleNavBack}
                    conversationList={sidebarConversations}
                    activeConversationId={activeTab?.type === 'conversation' ? activeTab.conversationId : ''}
                    finishedConversationIds={finishedConversationIds}
                    onOpenConversation={handleOpenConversation}
                    onNewConversation={handleNewConversation}
                    onDeleteConversation={confirmDeleteConversation}
                    onPinConversation={pinConversation}
                    onOpenSettings={handleOpenAssistantSettings}
                    // A terminal takes the width. A conversation leaves the
                    // column where it is: the chat has no use for the room,
                    // and the pages the column leads to are then a click away.
                    collapsed={sidebarCollapsed}
                />

                <main className="flex-1 relative overflow-hidden flex flex-col" id="main-content">
                    {/* Home view - show when home tab is active */}
                    <div style={{
                        visibility: activeTabId === 'home' ? 'visible' : 'hidden',
                        position: activeTabId === 'home' ? 'relative' : 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        zIndex: activeTabId === 'home' ? 10 : 0,
                        display: 'flex',
                        flexDirection: 'column',
                        flex: 1
                    }}>
                        <HomeView
                            activeNav={activeNav}
                            isActive={activeTabId === 'home'}
                            reachedForPage={reachedForPage}
                            hosts={currentHosts}
                            folders={currentFolders}
                            allHosts={agentHosts}
                            chatHosts={hosts}
                            allFolders={folders}
                            currentFolderId={currentFolderId}
                            connectedHostIds={connectedHostIds}
                            theme={theme}
                            appColors={appColors}
                            terminalTheme={terminalTheme}
                            customTerminalTheme={customTerminalTheme}
                            terminalSettings={terminalSettings}
                            terminalFonts={terminalFonts}
                            onThemeChange={setTheme}
                            onAppColorsChange={setAppColors}
                            onTerminalThemeChange={setTerminalTheme}
                            onCustomTerminalThemeChange={setCustomTerminalTheme}
                            onTerminalSettingsChange={setTerminalSettings}
                            onTerminalSettingsReset={resetTerminalSettings}
                            onDataImported={handleDataImported}
                            onNewHost={handleNewHost}
                            onEditHost={handleEditHost}
                            onDuplicateHost={handleDuplicateHost}
                            onDeleteHost={handleDeleteHost}
                            onConnect={handleConnect}
                            onNewFolder={handleNewFolder}
                            onCreateFolder={handleCreateFolder}
                            onEditFolder={handleEditFolder}
                            onDeleteFolder={handleDeleteFolder}
                            onDeleteMany={handleDeleteMany}
                            onNavigateFolder={handleNavigateFolder}
                            onArrange={arrangeItems}
                            onTagHosts={tagHosts}
                            // The selected agent
                            agentId={activeAgentId}
                            agentLook={activeAgent}
                            activeAgent={activeAgent}
                            agents={agents}
                            onSelectAgent={selectAgent}
                            onSaveAgentServers={(servers) => saveAgent({ id: activeAgentId, mcpServers: servers })}
                            onNavChange={handleNavChange}
                            // Conversations props
                            conversations={conversations}
                            onRefreshConversations={refreshConversations}
                            openConversationIds={openConversationIds}
                            onOpenConversation={handleOpenConversation}
                            onNewConversation={handleNewConversation}
                            onDeleteConversation={removeConversation}
                            onPinConversation={pinConversation}
                            // Home props
                            sessions={assistantSessions}
                            activeSessionId={activeSessionId}
                            onLaunchConversation={handleLaunchConversation}
                            onOpenAssistantSettings={handleOpenAssistantSettings}
                            // Keychain props
                            keys={agentKeys}
                            onLoadKeys={loadKeys}
                            onSaveKey={handleSaveKey}
                            onDeleteKey={deleteKey}
                            onGenerateKey={generateKey}
                            // Agent creation / edit view
                            agentEditor={agentEditor}
                            suggestedAgentLook={nextAgentLook(agents)}
                            onCloseAgentEditor={handleCloseAgentEditor}
                            onSaveAgentEditor={handleSaveAgentName}
                            agentIntro={agentIntro}
                            onClearAgentIntro={clearAgentIntro}
                        />
                    </div>

                    {/* Launcher tabs - the host picker lives in the tab itself */}
                    {tabs.filter(t => t.type === 'launcher').map(tab => (
                        <div
                            key={tab.id}
                            style={{
                                visibility: activeTabId === tab.id ? 'visible' : 'hidden',
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                bottom: 0,
                                zIndex: activeTabId === tab.id ? 10 : 0,
                                display: 'flex',
                                flexDirection: 'column',
                            }}
                        >
                            <Suspense fallback={null}>
                                <NewTabView
                                    hosts={agentHosts}
                                    folders={folders}
                                    isActive={activeTabId === tab.id}
                                    onConnect={(host) => handleConnect(host, tab.id)}
                                    onQuickConnect={async (address) => {
                                        const host = await openAddress(address);
                                        if (host) handleConnect(host, tab.id);
                                    }}
                                    onNewHost={handleNewHost}
                                    onClose={() => handleCloseTab(tab.id)}
                                />
                            </Suspense>
                        </div>
                    ))}

                    {/* Conversation tabs. Every one stays mounted and is
                        hidden rather than unmounted: a tab answering behind
                        another goes on receiving its reply, and the message
                        being typed into it is as it was left.
                        With split view on, the panes own the visible chats
                        and tabs outside the split stay mounted hidden. */}
                    {(() => {
                        if (splitShown) {
                            const background = tabs.filter((tab) => tab.type === 'conversation' && !splitTabIds.has(tab.id));
                            return (
                                <>
                                    {background.map((tab) => (
                                        <div
                                            key={tab.id}
                                            style={{ visibility: 'hidden', position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 }}
                                        >
                                            <Suspense fallback={null}>
                                                <ConversationView
                                                    tab={tab}
                                                    active={false}
                                                    botMode={sidebarMode === 'bots'}
                                                    status={conversationStatuses[tab.id]}
                                                    sessions={assistantSessions}
                                                    hosts={hosts}
                                                    activeSessionId={activeSessionId}
                                                    agentId={tab.agentId || activeAgentId}
                                                    agentLook={lookFor(tab.agentId)}
                                                    group={groupFor(tab)}
                                                    onEditGroup={handleEditChatGroup}
                                                    agents={agents}
                                                    onChangeAgent={(id) => changeTabAgent(tab.id, id)}
                                                    scopeProps={scopePropsFor(tab)}
                                                    onConversationChange={(id) => handleSetConversation(tab.id, id)}
                                                    onStatus={reportConversationStatus}
                                                    onOpenSettings={handleOpenAssistantSettings}
                                                    onOpenSnippets={handleOpenSnippets}
                                                    onDetach={() => detachConversationTabs([tab.id])}
                                                    onClose={() => handleCloseTab(tab.id)}
                                                    onNewTab={handleNewConversation}
                                                    onOpenConversation={handleOpenConversation}
                                                    onLaunchConversation={handleLaunchConversation}
                                                />
                                            </Suspense>
                                        </div>
                                    ))}
                                    <div
                                        style={{ visibility: 'visible', position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10 }}
                                    >
                                        <Suspense fallback={null}>
                                            <ConversationSplitView
                                                layout={conversationSplit.layout}
                                                focusedPaneId={conversationSplit.focusedPaneId}
                                                stripTabs={splitConversationTabs}
                                                tabById={splitTabById}
                                                sessionTabs={splitSessionTabs}
                                                sessionById={splitSessionById}
                                                conversationStatuses={conversationStatuses}
                                                sessions={assistantSessions}
                                                hosts={hosts}
                                                activeSessionId={activeSessionId}
                                                activeAgentId={activeAgentId}
                                                lookFor={lookFor}
                                                groupFor={groupFor}
                                                onEditGroup={handleEditChatGroup}
                                                agents={agents}
                                                onChangeTabAgent={changeTabAgent}
                                                scopePropsFor={scopePropsFor}
                                                setConversation={handleSetConversation}
                                                reportConversationStatus={reportConversationStatus}
                                                onOpenSettings={handleOpenAssistantSettings}
                                                onOpenSnippets={handleOpenSnippets}
                                                onDetachTab={(tabId) => detachConversationTabs([tabId])}
                                                onCloseTab={handleCloseTab}
                                                onNewConversation={handleNewConversation}
                                                onOpenConversation={handleOpenConversation}
                                                onLaunchConversation={handleLaunchConversation}
                                                onPickTab={handleConversationPickTab}
                                                onNewIntoPane={handleConversationNewIntoPane}
                                                onFocusPane={handleConversationFocusPane}
                                                onSplitPane={handleConversationSplitPane}
                                                onMovePane={handleConversationMovePane}
                                                onClosePane={handleConversationClosePane}
                                                onExitSplit={handleConversationExitSplit}
                                                canSplit
                                                botMode={sidebarMode === 'bots'}
                                                onResizeSplit={conversationSplit.handleResizeSplit}
                                                onEqualizeSplit={conversationSplit.handleEqualizeSplit}
                                            />
                                        </Suspense>
                                    </div>
                                </>
                            );
                        }
                        return tabs.filter(tab => tab.type === 'conversation').map(tab => (
                            <div
                                key={tab.id}
                                style={{
                                    visibility: activeTabId === tab.id ? 'visible' : 'hidden',
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    zIndex: activeTabId === tab.id ? 10 : 0,
                                }}
                            >
                                <Suspense fallback={null}>
                                    <ConversationView
                                        tab={tab}
                                        active={activeTabId === tab.id}
                                        botMode={sidebarMode === 'bots'}
                                        status={conversationStatuses[tab.id]}
                                        sessions={assistantSessions}
                                        hosts={hosts}
                                        activeSessionId={activeSessionId}
                                        agentId={tab.agentId || activeAgentId}
                                        agentLook={lookFor(tab.agentId)}
                                        group={groupFor(tab)}
                                        onEditGroup={handleEditChatGroup}
                                        agents={agents}
                                        onChangeAgent={(id) => changeTabAgent(tab.id, id)}
                                        scopeProps={scopePropsFor(tab)}
                                        onConversationChange={(id) => handleSetConversation(tab.id, id)}
                                        onStatus={reportConversationStatus}
                                        onOpenSettings={handleOpenAssistantSettings}
                                        onOpenSnippets={handleOpenSnippets}
                                        onDetach={() => detachConversationTabs([tab.id])}
                                        onClose={() => handleCloseTab(tab.id)}
                                        onNewTab={handleNewConversation}
                                        onOpenConversation={handleOpenConversation}
                                        onLaunchConversation={handleLaunchConversation}
                                        canSplit
                                        paneCount={1}
                                        onSplit={() => handleConversationSplitStart(tab.id)}
                                    />
                                </Suspense>
                            </div>
                        ));
                    })()}

                    {/* Render ALL terminal tabs - use visibility to show/hide */}
                    {tabs.filter(t => t.type === 'terminal').map((tab) => {
                        const isActiveTab = activeTabId === tab.id;
                        const split = paneCount(tab.layout) > 1;
                        // Sitting in the conversation split: on screen with
                        // it, laid over its pane, above the split's own layer.
                        const place = splitTerminalPlaces.get(tab.id);

                        return (
                            <div
                                key={tab.id}
                                data-tab-panes={tab.id}
                                className={place ? 'conv-split-terminal overflow-hidden rounded-b-xl' : undefined}
                                onPointerDownCapture={place
                                    ? () => {
                                        if (place.paneId !== conversationSplit.focusedPaneId || !isActiveTab) {
                                            handleConversationFocusPane(place.paneId, tab.id);
                                        }
                                    }
                                    : undefined}
                                style={place
                                    ? {
                                        visibility: 'visible',
                                        position: 'absolute',
                                        ...place.style,
                                        zIndex: 20,
                                    }
                                    : {
                                        visibility: isActiveTab ? 'visible' : 'hidden',
                                        position: 'absolute',
                                        top: 0,
                                        left: 0,
                                        right: 0,
                                        bottom: 0,
                                        zIndex: isActiveTab ? 10 : 0,
                                    }}
                            >
                                {place && (
                                    <span
                                        aria-hidden="true"
                                        className={`pane-ring pointer-events-none absolute inset-0 rounded-b-xl z-40 ${
                                            place.paneId === conversationSplit.focusedPaneId ? 'pane-ring-active' : ''
                                        }`}
                                        // The strip above draws the top edge;
                                        // a second one here would be a seam.
                                        style={{ clipPath: 'inset(2px 0 0 0)' }}
                                    />
                                )}
                                <Suspense fallback={null}>
                                    <SplitLayout
                                        layout={tab.layout}
                                        focusedPaneId={tab.focusedPaneId}
                                        zoomedPaneId={tab.zoomedPaneId}
                                        onResizeSplit={(splitId, sizes) => handleResizeSplit(tab.id, splitId, sizes)}
                                        onEqualizeSplit={(splitId) => handleEqualizeSplit(tab.id, splitId)}
                                        renderPane={(pane, { focused }) => (
                                            pane.mode === 'picker' ? (
                                                <PanePicker
                                                    hosts={agentHosts}
                                                    isActive={isActiveTab && focused}
                                                    onPick={(host) => handlePanePick(tab.id, pane.id, host)}
                                                    onQuickConnect={async (address) => {
                                                        const host = await openAddress(address);
                                                        if (host) handlePanePick(tab.id, pane.id, host);
                                                    }}
                                                    onCancel={() => handleClosePane(tab.id, pane.id)}
                                                />
                                            ) : (
                                                <TerminalView
                                                    pane={pane}
                                                    ordinal={sessionOrdinals.get(pane.id) || 0}
                                                    terminalTheme={terminalTheme}
                                                    customTerminalTheme={customTerminalTheme}
                                                    terminalSettings={terminalSettings}
                                                    broadcast={broadcast}
                                                    // Under 'tab' scope only the tab
                                                    // in front is in range, which is
                                                    // the tab the keys are typed in.
                                                    isBroadcastTarget={
                                                        broadcast === 'window'
                                                        || (broadcast === 'tab' && isActiveTab)
                                                    }
                                                    broadcastCount={broadcastCount}
                                                    onBroadcastChange={setBroadcast}
                                                    onInput={handlePaneInput}
                                                    isActive={isActiveTab}
                                                    isVisible={isActiveTab || Boolean(place)}
                                                    isFocused={focused}
                                                    isSplit={split}
                                                    isZoomed={tab.zoomedPaneId === pane.id}
                                                    canSplit={paneCount(tab.layout) < MAX_PANES}
                                                    isFullscreen={fullscreenTabId === tab.id}
                                                    onToggleFullscreen={() => handleToggleFullscreen(tab.id)}
                                                    onFocus={() => handleFocusPane(tab.id, pane.id)}
                                                    onSplit={(direction, source) => handleSplitPane(tab.id, pane.id, direction, source)}
                                                    onSplitWithChat={assistantShown && !place
                                                        ? () => handleTerminalSplitWithChat(tab.id)
                                                        : undefined}
                                                    onToggleZoom={() => handleToggleZoom(tab.id, pane.id)}
                                                    onClosePane={() => handleClosePane(tab.id, pane.id)}
                                                    onConnectResult={handleConnectResult}
                                                    onConnectionChange={handleConnectionChange}
                                                    onRegisterConnection={registerPaneConnection}
                                                    onUpdateHost={handleUpdateHost}
                                                    hostKeyPrompt={hostKeyPromptFor(pane.id)}
                                                    onHostKeyRespond={handleHostKeyResponse}
                                                    authPrompt={authPromptFor(pane.id)}
                                                    onAuthRespond={handleAuthPromptResponse}
                                                />
                                            )
                                        )}
                                    />
                                </Suspense>
                            </div>
                        );
                    })}
                </main>

                {/* The project's to-do list and Git changes, on the right.
                    The selected project's, so it follows the chat in front. */}
                {projectPanelOpen && activeAgentId && (
                    <Suspense fallback={null}>
                        <ProjectPanel
                            agentId={activeAgentId}
                            projectName={activeAgent?.name || ''}
                            onClose={closeProjectPanel}
                            onOpenSettings={() => handleOpenAssistantSettings('sandbox', activeAgentId)}
                        />
                    </Suspense>
                )}
            </div>

            {/* What the app itself holds, along the bottom edge. Gone in
                fullscreen with the rest of the frame. */}
            {!fullscreenTabId && <StatusBar tabs={tabCounts} />}

            {confirming && <ConfirmDialog {...confirming} onCancel={() => setConfirming(null)} />}

            {/* Mounted only while open. The sheet animates itself out and calls
                onClose when it has finished, so there is no half-open state to
                track here. */}
            {hostModalOpen && (
                <Suspense fallback={null}>
                    <HostModal
                        host={editingHost}
                        dismiss={reachedForPage}
                        onClose={() => { setHostModalOpen(false); setEditingHost(null); }}
                        onSave={handleSaveHost}
                        keys={keys}
                        // For the jump host picker: a host is reached through
                        // another saved host, so the editor has to see the rest.
                        hosts={agentHosts}
                        allTags={allTags}
                    />
                </Suspense>
            )}

            {folderModalOpen && (
                <Suspense fallback={null}>
                    <FolderModal
                        folder={editingFolder}
                        dismiss={reachedForPage}
                        onClose={() => { setFolderModalOpen(false); setEditingFolder(null); }}
                        onSave={handleSaveFolder}
                    />
                </Suspense>
            )}

            <GroupModal
                open={groupModal.open}
                group={groupModal.group}
                agents={agents}
                onClose={() => setGroupModal({ open: false, group: null })}
                onSave={handleSaveChatGroupModal}
                onDelete={handleDeleteChatGroup}
            />

            {/* Host keys and authentication rounds are asked on the screen of
                the pane that is dialling. This is only for the ones that name
                no pane: the same screen, over the window, so a question can
                never end up with nowhere to be asked. */}
            {(strayHostKeyPrompt || strayAuthPrompt) && (
                <div className="fixed inset-0 z-[200] bg-white dark:bg-surface-base text-gray-900 dark:text-white">
                    <Suspense fallback={null}>
                        <SessionScreen
                            state={strayHostKeyPrompt ? 'hostkey' : 'auth'}
                            address={
                                strayHostKeyPrompt
                                    ? `${strayHostKeyPrompt.host}:${strayHostKeyPrompt.port}`
                                    : [strayAuthPrompt.username, strayAuthPrompt.host]
                                        .filter(Boolean).join('@')
                            }
                            hostKeyPrompt={strayHostKeyPrompt}
                            onHostKeyRespond={handleHostKeyResponse}
                            authPrompt={strayAuthPrompt}
                            onAuthRespond={handleAuthPromptResponse}
                        />
                    </Suspense>
                </div>
            )}
        </div>
    );
}

export default App;
