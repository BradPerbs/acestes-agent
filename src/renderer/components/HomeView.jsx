import { Suspense, lazy, memo, useLayoutEffect, useRef } from 'react';
import HomeStart from './HomeStart';
import InventoryTabs, { INVENTORY_PAGES } from './InventoryTabs';
import AgentMark from './assistant/AgentMark';

// Non-Home panels load on demand so 0-tab startup only parses HomeStart.
const ConversationsPanel = lazy(() => import('./ConversationsPanel'));
const InventoryOverview = lazy(() => import('./InventoryOverview'));
const McpPanel = lazy(() => import('./McpPanel'));
const MemoryPanel = lazy(() => import('./MemoryPanel'));
const FilesPanel = lazy(() => import('./FilesPanel'));
const HostsPanel = lazy(() => import('./HostsPanel'));
const KeychainPanel = lazy(() => import('./KeychainPanel'));
const ProxiesPanel = lazy(() => import('./ProxiesPanel'));
const SnippetsPanel = lazy(() => import('./SnippetsPanel'));
const LogsPanel = lazy(() => import('./LogsPanel'));
const RunsPanel = lazy(() => import('./RunsPanel'));
const JobsPanel = lazy(() => import('./JobsPanel'));
const SettingsPanel = lazy(() => import('./settings/SettingsPanel'));
const AgentSettingsPanel = lazy(() => import('./settings/AgentSettingsPanel'));
const UsagePage = lazy(() => import('./usage/UsagePage'));
const AgentEditorView = lazy(() => import('./AgentEditorView'));

/**
 * Shared-element cinematic glide: carries a newly created agent's live 3D face
 * smoothly from its greeting position right into its resting spot on Home.
 */
function AgentIntroGlide({ intro, onDone }) {
    const flyerRef = useRef(null);

    useLayoutEffect(() => {
        const flyer = flyerRef.current;
        if (!intro || !flyer) return undefined;

        let cancelled = false;
        let anim = null;
        let homeAnim = null;
        let rafId = 0;
        let hiddenTarget = null;

        const run = (attempt = 0) => {
            if (cancelled) return;
            const target = document.querySelector('#home-start [data-home-agent-mark]');
            const homeRoot = document.getElementById('home-start');
            if (!target || target.getBoundingClientRect().width === 0) {
                if (attempt < 8) {
                    rafId = requestAnimationFrame(() => run(attempt + 1));
                } else {
                    onDone?.();
                }
                return;
            }

            const to = target.getBoundingClientRect();
            const from = intro.rect;

            // Hide Home's static-mounted mark until the flying face lands directly on it
            hiddenTarget = target;
            target.style.opacity = '0';

            // Softly rise Home's greeting text & composer into view underneath
            if (homeRoot) {
                homeAnim = homeRoot.animate(
                    [
                        { opacity: 0, transform: 'translateY(12px)' },
                        { opacity: 1, transform: 'translateY(0)' },
                    ],
                    { duration: 540, delay: 90, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
                );
            }

            const fromCx = from.left + from.width / 2;
            const fromCy = from.top + from.height / 2;
            const toCx = to.left + to.width / 2;
            const toCy = to.top + to.height / 2;
            const dx = toCx - fromCx;
            const dy = toCy - fromCy;
            const endScale = to.width / from.width;

            anim = flyer.animate(
                [
                    { transform: 'translate3d(0, 0, 0) scale(1)' },
                    { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${endScale})` },
                ],
                { duration: 640, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
            );

            anim.finished.then(() => {
                if (cancelled) return;
                if (hiddenTarget) hiddenTarget.style.opacity = '';
                onDone?.();
            }, () => {
                if (hiddenTarget) hiddenTarget.style.opacity = '';
            });
        };

        run();

        return () => {
            cancelled = true;
            if (rafId) cancelAnimationFrame(rafId);
            anim?.cancel();
            homeAnim?.cancel();
            if (hiddenTarget) hiddenTarget.style.opacity = '';
        };
    }, [intro, onDone]);

    if (!intro) return null;

    return (
        <div
            ref={flyerRef}
            aria-hidden="true"
            className="fixed z-40 pointer-events-none flex items-center justify-center"
            style={{
                left: intro.rect.left,
                top: intro.rect.top,
                width: intro.rect.width,
                height: intro.rect.height,
            }}
        >
            <AgentMark size={Math.round(intro.rect.width)} look={intro.look} animated active />
        </div>
    );
}

function HomeView({
    activeNav,
    // Home stays mounted behind a terminal tab. Panels that can open a sheet
    // need to know when they are no longer the thing on screen.
    isActive = true,
    // Bumped when the chrome asks for the page that is already up, which is a
    // way of asking for whatever is over it to go. See App.
    reachedForPage = 0,
    hosts,
    folders,
    allHosts,
    // Every host, whoever's: the Home composer can be pointed at an agent
    // other than the selected one (octopus mode) and filters by that agent.
    chatHosts,
    allFolders,
    currentFolderId,
    connectedHostIds,
    theme,
    appColors,
    terminalTheme,
    customTerminalTheme,
    terminalSettings,
    terminalFonts,
    onThemeChange,
    onAppColorsChange,
    onTerminalThemeChange,
    onCustomTerminalThemeChange,
    onTerminalSettingsChange,
    onTerminalSettingsReset,
    onDataImported,
    onNewHost,
    onEditHost,
    onDuplicateHost,
    onDeleteHost,
    onConnect,
    onNewFolder,
    onCreateFolder,
    onEditFolder,
    onDeleteFolder,
    onDeleteMany,
    onNavigateFolder,
    onArrange,
    onTagHosts,
    // The selected agent, whose inventory and conversations these are
    agentId,
    agentLook,
    activeAgent,
    // Every agent, for octopus mode on Home, which sends to any of them.
    agents,
    onSelectAgent,
    onSaveAgentServers,
    onNavChange,
    // Conversations props
    conversations,
    onRefreshConversations,
    openConversationIds,
    onOpenConversation,
    onNewConversation,
    onDeleteConversation,
    onPinConversation,
    // Home props: the composer is about the sessions, and a message sent
    // from it opens a tab of its own.
    sessions,
    activeSessionId,
    onLaunchConversation,
    onOpenAssistantSettings,
    // Keychain props
    keys,
    onLoadKeys,
    onSaveKey,
    onDeleteKey,
    onGenerateKey,
    // Agent creation / edit view rendered directly in the main card
    agentEditor = null,
    suggestedAgentLook = null,
    onCloseAgentEditor,
    onSaveAgentEditor,
    agentIntro = null,
    onClearAgentIntro,
}) {
    if (agentEditor) {
        return (
            <Suspense fallback={null}>
                <AgentEditorView
                    key={agentEditor.agent?.id || 'new'}
                    agent={agentEditor.agent}
                    suggestedLook={suggestedAgentLook}
                    isActive={isActive}
                    onClose={onCloseAgentEditor}
                    onSave={onSaveAgentEditor}
                />
            </Suspense>
        );
    }

    // Usage takes the whole of the main area, header and all, and scrolls
    // its own body, so it skips the padded scroller the other pages share.
    if (activeNav === 'usage') {
        return (
            <Suspense fallback={null}>
                <UsagePage
                    agentId={agentId}
                    agentName={activeAgent?.name || ''}
                    onOpenSettings={onOpenAssistantSettings}
                />
            </Suspense>
        );
    }

    return (
        <div className="absolute inset-0 flex flex-col p-6 overflow-y-auto" id="home-view">
            {/* The inventory is one sidebar entry and several pages; the row
                of tabs is what moves between them. */}
            {INVENTORY_PAGES.includes(activeNav) && (
                <InventoryTabs active={activeNav} onChange={onNavChange} />
            )}

            <Suspense fallback={null}>
            {activeNav === 'overview' && (
                <InventoryOverview
                    isActive={isActive}
                    hosts={allHosts}
                    keys={keys}
                    agentId={agentId}
                    activeAgent={activeAgent}
                    onOpen={onNavChange}
                />
            )}

            {activeNav === 'mcp' && (
                <McpPanel agent={activeAgent} onSave={onSaveAgentServers} reachedForPage={reachedForPage} />
            )}

            {activeNav === 'memory' && (
                <MemoryPanel agentId={agentId} />
            )}

            {/* Home: where a conversation begins. The list of them is the
                sidebar's; the page that searches them is the next one. */}
            {activeNav === 'home' && (
                <>
                    <HomeStart
                        isActive={isActive}
                        agentId={agentId}
                        agentLook={agentLook}
                        agents={agents}
                        sessions={sessions}
                        hosts={chatHosts || allHosts}
                        activeSessionId={activeSessionId}
                        onLaunch={onLaunchConversation}
                        onOpenSettings={onOpenAssistantSettings}
                    />
                    {agentIntro && <AgentIntroGlide intro={agentIntro} onDone={onClearAgentIntro} />}
                </>
            )}

            {activeNav === 'conversations' && (
                <ConversationsPanel
                    conversations={conversations}
                    agentId={agentId}
                    agentLook={agentLook}
                    onRefresh={onRefreshConversations}
                    openIds={openConversationIds}
                    onOpen={onOpenConversation}
                    onNew={onNewConversation}
                    onDelete={onDeleteConversation}
                    onPin={onPinConversation}
                />
            )}

            {activeNav === 'hosts' && (
                <HostsPanel
                    isActive={isActive}
                    reachedForPage={reachedForPage}
                    hosts={hosts}
                    folders={folders}
                    allHosts={allHosts}
                    allFolders={allFolders}
                    currentFolderId={currentFolderId}
                    connectedHostIds={connectedHostIds}
                    onNewHost={onNewHost}
                    onEditHost={onEditHost}
                    onDuplicateHost={onDuplicateHost}
                    onDeleteHost={onDeleteHost}
                    onConnect={onConnect}
                    onNewFolder={onNewFolder}
                    onCreateFolder={onCreateFolder}
                    onEditFolder={onEditFolder}
                    onDeleteFolder={onDeleteFolder}
                    onDeleteMany={onDeleteMany}
                    onNavigateFolder={onNavigateFolder}
                    onArrange={onArrange}
                    onTagHosts={onTagHosts}
                />
            )}

            {activeNav === 'keychain' && (
                <KeychainPanel
                    isActive={isActive}
                    reachedForPage={reachedForPage}
                    agentId={agentId}
                    keys={keys}
                    // So a key can say how many hosts are relying on it, and so
                    // deleting one can name them rather than breaking them
                    // quietly at the next connection attempt.
                    allHosts={allHosts}
                    onLoadKeys={onLoadKeys}
                    onSaveKey={onSaveKey}
                    onDeleteKey={onDeleteKey}
                    onGenerateKey={onGenerateKey}
                />
            )}

            {activeNav === 'proxies' && (
                // `allHosts` so a proxy can say how many hosts are dialling
                // through it, and so deleting one can name them rather than
                // quietly putting their traffic back on the local network.
                <ProxiesPanel isActive={isActive} reachedForPage={reachedForPage} allHosts={allHosts} agentId={agentId} />
            )}

            {activeNav === 'snippets' && (
                <SnippetsPanel isActive={isActive} reachedForPage={reachedForPage} allHosts={allHosts} agentId={agentId} />
            )}

            {activeNav === 'files' && (
                <FilesPanel agentId={agentId} />
            )}

            {activeNav === 'jobs' && (
                <JobsPanel
                    agentId={agentId}
                    agents={agents}
                    hosts={allHosts}
                    reachedForPage={reachedForPage}
                    onOpenConversation={onOpenConversation}
                />
            )}

            {activeNav === 'runs' && (
                <RunsPanel agentId={agentId} />
            )}

            {activeNav === 'logs' && (
                <LogsPanel isActive={isActive} reachedForPage={reachedForPage} />
            )}

            {activeNav === 'agent-settings' && (
                <AgentSettingsPanel
                    agentId={agentId}
                    agents={agents}
                    onSelectAgent={onSelectAgent}
                    onOpenAppSettings={onOpenAssistantSettings}
                />
            )}

            {activeNav === 'settings' && (
                <SettingsPanel
                    theme={theme}
                    appColors={appColors}
                    terminalTheme={terminalTheme}
                    customTerminalTheme={customTerminalTheme}
                    terminalSettings={terminalSettings}
                    terminalFonts={terminalFonts}
                    onThemeChange={onThemeChange}
                    onAppColorsChange={onAppColorsChange}
                    onTerminalThemeChange={onTerminalThemeChange}
                    onCustomTerminalThemeChange={onCustomTerminalThemeChange}
                    onTerminalSettingsChange={onTerminalSettingsChange}
                    onTerminalSettingsReset={onTerminalSettingsReset}
                    onDataImported={onDataImported}
                />
            )}
            </Suspense>
        </div>
    );
}

export default memo(HomeView);
