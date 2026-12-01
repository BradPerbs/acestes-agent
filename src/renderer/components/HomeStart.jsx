import { memo, useMemo } from 'react';
import AssistantConversation from './assistant/AssistantConversation';
import OctopusBar from './home/OctopusBar';
import useOctopusMode from '../hooks/useOctopusMode';
import { followScope } from '../lib/assistant-scope';

/**
 * Home: a greeting, quick prompts when configured, and one box to type in.
 *
 * The conversations are in the sidebar already, so Home no longer lists
 * them; it is where a new one begins. The box is the conversation composer
 * itself, with the model, the mode, `@`, `/` and attachments, drawn in the
 * unified start layout. Sending opens a tab for the conversation and the
 * message is said there; Home then comes back empty, with a fresh composer
 * under a new key so nothing of the last message lingers in it.
 *
 * Octopus mode sends to any agent, not only the selected one, and stays on
 * Home: each prompt opens its tab behind the page, so the next can go to
 * another agent straight away.
 */
function HomeStart({
    isActive = true,
    agentId,
    agentLook,
    agents = [],
    sessions = [],
    hosts = [],
    activeSessionId,
    onLaunch,
    onOpenSettings,
}) {
    // Home is about whatever is in front, like a fresh tab.
    const scope = useMemo(() => followScope(), []);
    const octopus = useOctopusMode({
        active: isActive,
        persist: true,
        agentId,
        agentLook,
        agents,
        onLaunch,
    });

    const aside = (
        <OctopusBar
            on={octopus.on}
            agents={agents}
            target={octopus.target}
            sentTo={octopus.sentTo}
            onToggle={octopus.toggle}
            onPick={octopus.retarget}
            onStep={octopus.step}
        />
    );

    return (
        <div className="absolute inset-0 flex flex-col" id="home-start">
            <AssistantConversation
                key={octopus.composerKey}
                home
                active={isActive}
                scope={scope}
                sessions={sessions}
                hosts={hosts}
                activeSessionId={activeSessionId}
                agentId={octopus.agentId}
                agentLook={octopus.agentLook}
                onOpenSettings={onOpenSettings}
                onLaunch={octopus.launch}
                homeAside={aside}
                homePlaceholder={octopus.placeholder}
                initialDraft={octopus.initialDraft}
                draftRef={octopus.draftRef}
            />
        </div>
    );
}

export default memo(HomeStart);
