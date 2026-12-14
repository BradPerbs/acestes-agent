import { useMemo, useRef, useState } from 'react';
import {
    ArrowDown01Icon,
    ArrowUpRight01Icon,
    CheckListIcon,
    CommandLineIcon,
    Edit02Icon,
    EyeIcon,
    File01Icon,
    Search01Icon,
} from 'hugeicons-react';
import CopyButton from '../ui/CopyButton';
import DiffView from './DiffView';
import { chipFor, todoProgress, verbFor } from '../../lib/tool-bucket';
import { describeCall } from '../../lib/describe-call';
import { useT } from '../../i18n';
import { useEnterOn } from '../../hooks/useEnter';
import { channelLabel } from '../../lib/channels';

export { describeCall };

/** The verb's icon, by the name tool-bucket gives it. Kept here so that file stays free of JSX. */
const VERB_ICONS = {
    todo: CheckListIcon,
    read: EyeIcon,
    edit: Edit02Icon,
    search: Search01Icon,
    run: CommandLineIcon,
};

/**
 * One tool call, as a row in the transcript.
 *
 * This is the honest record of what happened on the server, as opposed to the
 * assistant's account of it in prose above. That is why the output is here at
 * all and why it opens: when the summary says a service came back up, this is
 * where you check.
 *
 * Collapsed by default and kept to a single line, because a working answer is
 * usually several calls and nobody wants to scroll past a full `systemctl
 * status` to reach the conclusion. A failure opens itself, since that is the
 * one people always go looking for.
 */

const TITLES = {
    list_hosts: 'assistant.didListHosts',
    list_devices: 'assistant.didListDevices',
    run_on_device: 'assistant.didRunOnDevice',
    list_sessions: 'assistant.didListSessions',
    read_terminal: 'assistant.didReadTerminal',
    run_command: 'assistant.didRun',
    send_input: 'assistant.didType',
    list_directory: 'assistant.didList',
    read_file: 'assistant.didRead',
    write_file: 'assistant.didWrite',
    connect_host: 'assistant.didConnect',
    disconnect_session: 'assistant.didDisconnect',
    remember: 'assistant.didRemember',
    recall: 'assistant.didRecall',
    forget: 'assistant.didForget',
    list_snippets: 'assistant.didListSnippets',
    read_snippet: 'assistant.didReadSnippet',
    list_inventory: 'assistant.didListInventory',
    save_snippet: 'assistant.didSaveSnippet',
    save_host: 'assistant.didSaveHost',
    save_proxy: 'assistant.didSaveProxy',
    save_key: 'assistant.didSaveKey',
    save_mcp_server: 'assistant.didSaveServer',
    save_folder: 'assistant.didSaveFolder',
    delete_inventory_item: 'assistant.didDeleteItem',
    edit_file: 'assistant.didEdit',
    edit_local_file: 'assistant.didEdit',
    search_local_files: 'assistant.didSearchFiles',
    search_conversations: 'assistant.didSearchConversations',
    read_conversation: 'assistant.didReadConversation',
    ask_user: 'assistant.didAsk',
    message_user: 'assistant.didMessageUser',
    send_file_to_user: 'assistant.didSendFileToUser',
    delegate: 'assistant.didDelegate',
    fan_out: 'assistant.didFanOut',
    start_task: 'assistant.didStartTask',
    new_conversation: 'assistant.didNewConversation',
    branch_conversation: 'assistant.didBranchConversation',
    open_conversation: 'assistant.didOpenConversation',
    message_conversation: 'assistant.didMessageConversation',
    check_conversations: 'assistant.didCheckConversations',
    list_windows: 'assistant.didListWindows',
    open_app: 'assistant.didOpenApp',
    read_screen: 'assistant.didReadScreen',
    click: 'assistant.didClick',
    type_text: 'assistant.didType',
    press_keys: 'assistant.didPressKeys',
    scroll: 'assistant.didScroll',
    drag: 'assistant.didDrag',
    wait_for: 'assistant.didWaitFor',
    read_text: 'assistant.didReadText',
    do_steps: 'assistant.didSteps',
    arrange_windows: 'assistant.didArrange',
    screenshot: 'assistant.didScreenshot',
    zoom: 'assistant.didZoom',
    hover: 'assistant.didHover',
    mouse_button: 'assistant.didMouseButton',
    hold_key: 'assistant.didHoldKey',
    read_clipboard: 'assistant.didReadClipboard',
    solve_captcha: 'assistant.didSolveCaptcha',
    list_sandboxes: 'assistant.didListSandboxes',
    start_sandbox: 'assistant.didStartSandbox',
    stop_sandbox: 'assistant.didStopSandbox',
    sandbox_command: 'assistant.didSandboxCommand',
    list_sandbox_files: 'assistant.didListSandboxFiles',
    read_sandbox_file: 'assistant.didReadSandboxFile',
    write_sandbox_file: 'assistant.didWriteSandboxFile',
    edit_sandbox_file: 'assistant.didEditSandboxFile',
    create_sandbox_directory: 'assistant.didCreateSandboxDirectory',
    delete_sandbox_file: 'assistant.didDeleteSandboxFile',
    expose_sandbox_port: 'assistant.didExposeSandboxPort',
    list_sandbox_ports: 'assistant.didListSandboxPorts',
    revoke_sandbox_port: 'assistant.didRevokeSandboxPort',
    use_computer: 'assistant.didUseComputer',
    watch_metric: 'assistant.didWatchMetric',
    read_metric: 'assistant.didReadMetric',
    stop_metric: 'assistant.didStopMetric',
    // Claude Code's subagents, under the name each version gives the tool.
    Agent: 'assistant.didSubagent',
    Task: 'assistant.didSubagent',
};

/** Claude Code's subagent tool, under either of its names. */
export const SUBAGENT_TOOLS = new Set(['Agent', 'Task']);

/** The id a subagent's own transcript opens under: see the main process. */
export const subagentConversationId = (conversationId, callId) => `${conversationId}/${callId}`;

/**
 * What a subagent's row says about it: what it is doing while it runs, how
 * many calls it made once it is done, and that it was stopped if it was.
 */
export function taskStatus(task, t, { background = true } = {}) {
    if (!task) return '';
    const parts = [];
    if (background && task.background) parts.push(t('assistant.subagentBackground'));
    if (task.status === 'running' && task.activity) parts.push(task.activity);
    else if (task.status === 'stopped' || task.status === 'killed') parts.push(t('assistant.subagentStopped'));
    else if (task.status === 'failed') parts.push(t('assistant.subagentFailed'));
    if (task.toolUses > 0) parts.push(t('assistant.subagentSteps', { count: task.toolUses }));
    return parts.join(' · ');
}

/** A subagent's state, as the row's dot. */
const TASK_DOTS = {
    running: 'running',
    completed: 'done',
    failed: 'error',
};

/**
 * Where a call stands, as its dot. A subagent's own state wins over its
 * call's: a background one's call is answered the moment it is sent, long
 * before the work is done.
 */
export function callStatus(item) {
    return (item.task && !item.isError && TASK_DOTS[item.task.status]) || item.status;
}

/**
 * The calls whose result names a conversation they started, which the row
 * can open. A delegated run is out of sight by design; this is the way in.
 */
const STARTS = new Set([
    'delegate', 'fan_out', 'start_task', 'new_conversation', 'branch_conversation', 'message_conversation',
    'run_on_device',
]);

/** The conversations a finished call started, from its result. */
function startedConversations(item) {
    if (!STARTS.has(item.name) || !item.result || item.isError) return [];
    const ids = new Set();
    for (const match of item.result.matchAll(/"conversationId":\s*"([^"]+)"/g)) ids.add(match[1]);
    return [...ids];
}

/** The dot carries the status, so the row height never changes with it. */
export const DOTS = {
    running: 'bg-blue-500 animate-pulse',
    waiting: 'bg-amber-500',
    error: 'bg-red-500',
    done: 'bg-emerald-500',
};

/**
 * A call that was put to the user and turned down.
 *
 * It never ran, so the row does not get to say "Ran". This is also the state
 * the approval card collapses into once it is answered, which is why the shape
 * is identical: the same row, still naming the same command.
 */
const REFUSED = {
    denied: 'assistant.declined',
    expired: 'assistant.timedOut',
};

export default function ToolCall({ item, conversationId = '', onOpenConversation, bare = false }) {
    const t = useT();
    // Collapsed by default so tool steps stay minimal under the message and
    // expand cleanly when clicked.
    const [open, setOpen] = useState(false);
    const bodyRef = useRef(null);
    useEnterOn(bodyRef, open && 'stepExpand');
    const summary = describeCall(item.name, item.input);
    // A refusal given in a chat app says so: nobody at the desk said no.
    const refusedIn = item.approval?.status === 'denied' ? channelLabel(item.approval?.by) : '';
    const refused = REFUSED[item.approval?.status];
    const known = refused || TITLES[item.name];
    const title = refusedIn
        ? t('assistant.declinedOn', { channel: refusedIn })
        : known
            ? t(known)
            : (item.local ? item.name : item.name.replace(/_/g, ' '));
    // A subagent's work opens as a transcript of its own, which is where its
    // report is too. The call's result is the runtime's note to the model
    // ("launched", "here is the hand-back"), and not worth a fold here.
    const subagent = SUBAGENT_TOOLS.has(item.name) && Boolean(conversationId);
    const expandable = !subagent && (Boolean(item.result) || Boolean(item.diff));
    const started = useMemo(() => {
        if (!onOpenConversation) return [];
        return subagent ? [subagentConversationId(conversationId, item.id)] : startedConversations(item);
    }, [item, subagent, conversationId, onOpenConversation]);
    const status = callStatus(item);
    const meta = taskStatus(item.task, t);
    const verb = verbFor(item.name);
    const VerbIcon = verb ? VERB_ICONS[verb.icon] : null;
    const chip = verb ? chipFor(item.name, item.input) : null;
    const progress = verb?.icon === 'todo' ? todoProgress(item.input) : null;
    const detail = progress
        ? t('assistant.todoProgress', { done: progress.done, total: progress.total })
        : (chip ? '' : summary.text);
    const tint = refused
        ? 'text-gray-400 dark:text-gray-600'
        : status === 'running'
            ? 'text-blue-500 animate-pulse'
            : status === 'waiting'
                ? 'text-amber-500'
                : status === 'error'
                    ? 'text-red-500'
                    : 'text-gray-400 dark:text-neutral-500';

    return (
        <div className="overflow-hidden">
            <div className="flex items-center">
                <button
                    type="button"
                    onClick={() => setOpen(value => !value)}
                    disabled={!expandable}
                    aria-expanded={expandable ? open : undefined}
                    className={`group/step max-w-full min-w-0 h-7 ${bare ? 'px-1.5' : 'pl-2 pr-1.5'}
                        inline-flex items-center gap-1.5 rounded-md text-left select-none
                        transition-colors text-gray-500 dark:text-neutral-400
                        enabled:hover:text-gray-900 dark:enabled:hover:text-gray-200
                        disabled:cursor-default`}
                >
                    {VerbIcon ? (
                        <VerbIcon size={13} strokeWidth={1.85} className={`shrink-0 ${tint}`} aria-hidden="true" />
                    ) : (
                        <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${refused
                                ? 'bg-gray-400 dark:bg-gray-600'
                                : DOTS[status] || DOTS.done}`}
                        />
                    )}

                    <span className="text-[11.5px] font-medium shrink-0">
                        {verb ? (refused ? t(refused) : t(verb.key)) : title}
                    </span>

                    {chip ? (
                        <span
                            className="min-w-0 max-w-[18rem] inline-flex items-center gap-1 truncate
                                text-[11px] font-jetbrains text-gray-400 dark:text-neutral-500
                                group-hover/step:text-gray-600 dark:group-hover/step:text-neutral-300 transition-colors"
                            title={chip.full}
                        >
                            <File01Icon size={11} strokeWidth={1.8} className="shrink-0 opacity-75" />
                            <span className="truncate">{chip.base}</span>
                        </span>
                    ) : detail ? (
                        <span
                            className={`min-w-0 max-w-[26rem] truncate text-[11px] text-gray-400 dark:text-neutral-500
                                group-hover/step:text-gray-600 dark:group-hover/step:text-neutral-300 transition-colors ${
                                summary.mono ? 'font-jetbrains' : ''
                            }`}
                            title={summary.text}
                        >
                            {detail}
                        </span>
                    ) : null}

                    {meta && (
                        <span
                            className="shrink-0 max-w-[14rem] truncate text-[11px] text-gray-400 dark:text-neutral-600"
                            title={meta}
                        >
                            {meta}
                        </span>
                    )}

                    {expandable && (
                        <ArrowDown01Icon
                            size={12}
                            strokeWidth={2}
                            className={`shrink-0 text-gray-400/80 dark:text-neutral-600
                                group-hover/step:text-gray-700 dark:group-hover/step:text-neutral-300
                                transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                    )}
                </button>

                {started.length > 0 && (
                    <button
                        type="button"
                        onClick={() => started.forEach(id => onOpenConversation(id))}
                        title={t(subagent ? 'assistant.openSubagentHint' : 'assistant.openConversationHint')}
                        className="shrink-0 h-7 px-2 inline-flex items-center gap-1 rounded-md select-none
                            text-[11px] font-medium transition-colors
                            text-gray-400 dark:text-neutral-500
                            hover:text-gray-900 dark:hover:text-gray-100"
                    >
                        {started.length === 1
                            ? t('assistant.openConversation')
                            : t('assistant.openConversations', { count: started.length })}
                        <ArrowUpRight01Icon size={11} strokeWidth={2} />
                    </button>
                )}
            </div>

            {open && (item.diff || item.result) && (
                <div ref={bodyRef} className={`${bare ? 'pl-4' : 'pl-5'} mt-0.5 mb-1.5 space-y-1.5`}>
                    {item.diff && (
                        <DiffView
                            diff={item.diff}
                            path={item.input?.path || item.input?.Path || item.input?.file_path || item.input?.filePath || item.input?.TargetFile || item.input?.AbsolutePath || ''}
                        />
                    )}

                    {item.result && (
                        <div className="group relative">
                            <pre className="py-1 pr-7 max-h-64 overflow-auto
                                font-jetbrains text-[11px] leading-[1.6] whitespace-pre
                                text-gray-500 dark:text-neutral-400">
                                {item.result}
                            </pre>
                            <CopyButton text={item.result} label="Copy output" className="absolute right-0 top-0" />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
