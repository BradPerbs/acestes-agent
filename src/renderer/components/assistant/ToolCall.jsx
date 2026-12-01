import { useMemo, useState } from 'react';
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
import { translate, useT } from '../../i18n';
import { channelLabel } from '../../lib/channels';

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

/** Where a computer action was aimed: an element from the last read, or a point. */
function aimedAt(element, x, y) {
    if (element) return `element ${element}`;
    if (x !== undefined && y !== undefined) return `${x}, ${y}`;
    return '';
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

/** Format an arbitrary tool parameter value without ever producing "[object Object]". */
function formatValue(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) {
        if (value.length === 0) return '';
        if (value.every(item => item === null || typeof item !== 'object')) return value.join(', ');
        return `${value.length} item${value.length === 1 ? '' : 's'}`;
    }
    if (typeof value === 'object') {
        const picked = value.name || value.title || value.path || value.Path || value.id || value.label || value.query || value.command;
        if (typeof picked === 'string' && picked.trim()) return picked.trim();
        const keys = Object.keys(value);
        return keys.length ? `{${keys.slice(0, 3).join(', ')}${keys.length > 3 ? ', ...' : ''}}` : '';
    }
    return '';
}

/** The one line that says what this call actually was. */
export function describeCall(name, input = {}) {
    switch (name) {
        case 'run_command':
        case 'run_local_command':
        case 'Bash':
        case 'bash':
        case 'shell':
        case 'run_terminal_command':
            // The verb row already says Run, so the row carries the bare
            // command rather than a "command: …" dump.
            return { mono: true, text: input.command || input.cmd || input.CommandLine || input.toolSummary || '' };
        case 'send_input':
        case 'send_command_input':
            return { mono: true, text: input.text || input.Input || '' };
        case 'watch_metric':
            // The command on the row; on the approval card, under it, the
            // pattern and how long and how often it will run.
            return {
                mono: true,
                text: input.command || '',
                detail: [
                    input.pattern ? `pattern: ${input.pattern}` : '',
                    input.local ? 'on this computer' : '',
                    input.every ? `every ${input.every}s` : 'read as it prints',
                    `for ${input.durationMinutes || 10} min`,
                ].filter(Boolean).join(' · '),
            };
        case 'read_metric':
        case 'stop_metric':
            return { mono: true, text: input.watchId || '' };
        case 'read_file':
        case 'view_file':
        case 'write_file':
        case 'write_to_file':
        case 'list_directory':
        case 'list_dir':
        case 'sed_file':
            return { mono: true, text: input.path || input.Path || input.AbsolutePath || input.TargetFile || input.DirectoryPath || '' };
        case 'edit_file':
        case 'edit_local_file':
        case 'replace_file_content':
        case 'multi_replace_file_content': {
            // The path on the row; the change itself is what the approval
            // card shows in full, old above new.
            const before = input.old ?? input.Target ?? input.TargetContent;
            const after = input.new ?? input.Replacement ?? input.ReplacementContent;
            return {
                mono: true,
                text: input.path || input.Path || input.TargetFile || '',
                detail: before !== undefined
                    ? `- ${String(before)}\n+ ${String(after ?? '')}`
                    : '',
            };
        }
        case 'grep_search':
        case 'find_by_name':
        case 'search_web':
            return {
                mono: Boolean(input.Pattern || input.pattern),
                text: input.Query || input.query || input.Pattern || input.pattern || input.SearchPath || input.SearchDirectory || '',
            };
        case 'read_url_content':
            return { mono: true, text: input.Url || input.url || '' };
        case 'invoke_subagent':
            return { mono: false, text: [input.Role || input.TypeName, input.Prompt].filter(Boolean).join(': ') };
        case 'ask_question': {
            const first = Array.isArray(input.questions) ? input.questions[0]?.question : '';
            return { mono: false, text: first || '' };
        }
        case 'run_workflow':
            return { mono: false, text: input.Description || '' };
        case 'manage_task':
        case 'manage_subagents':
            return { mono: false, text: [input.Action, input.TaskId].filter(Boolean).join(' ') };
        case 'call_mcp_tool':
            return { mono: false, text: [input.ServerName, input.ToolName].filter(Boolean).join(' / ') };
        case 'search_local_files':
        case 'search_conversations':
            return { mono: false, text: input.query || '' };
        case 'read_conversation':
            return { mono: true, text: input.conversationId || '' };
        case 'ask_user':
            return { mono: false, text: input.question || '' };
        case 'message_user':
            return { mono: false, text: input.text || '' };
        case 'send_file_to_user':
            return input.path
                ? { mono: true, text: input.path, detail: input.caption || '' }
                : { mono: false, text: input.caption || '' };
        case 'Agent':
        case 'Task':
            return { mono: false, text: input.description || input.prompt || '' };
        case 'delegate':
            return { mono: false, text: [input.agent, input.title || input.brief].filter(Boolean).join(': ') };
        case 'fan_out':
            return { mono: false, text: input.title || input.brief || '' };
        case 'run_on_device':
            return { mono: false, text: [input.device, input.title || input.brief].filter(Boolean).join(': ') };
        case 'start_task':
            return { mono: false, text: input.title || input.task || '' };
        case 'new_conversation':
            return { mono: false, text: [input.agent, input.title || input.message].filter(Boolean).join(': ') };
        case 'branch_conversation':
            return { mono: false, text: input.title || input.message || '' };
        case 'message_conversation':
            return { mono: false, text: input.message || '' };
        case 'open_conversation':
            return { mono: true, text: (input.conversationIds || []).join(', ') };
        case 'check_conversations':
            return { mono: true, text: input.waitFor || '' };
        case 'open_app':
            return { mono: false, text: [input.app, input.args].filter(Boolean).join(' ') };
        case 'read_screen':
            return { mono: false, text: input.under ? `element ${input.under}` : (input.window || '') };
        case 'click':
            return {
                mono: false,
                text: [input.button && input.button !== 'left' ? input.button : '', input.count > 1 ? `×${input.count}` : '',
                    aimedAt(input.element, input.x, input.y)].filter(Boolean).join(' '),
            };
        case 'type_text':
            return { mono: false, text: input.text || '' };
        case 'press_keys':
            return { mono: true, text: `${input.keys || ''}${input.repeat > 1 ? ` ×${input.repeat}` : ''}` };
        case 'scroll':
            return { mono: false, text: [input.direction, aimedAt(input.element, input.x, input.y)].filter(Boolean).join(' · ') };
        case 'drag':
            if (Array.isArray(input.path) && input.path.length) {
                return { mono: false, text: `${input.path.length} points` };
            }
            return {
                mono: false,
                text: `${aimedAt(input.fromElement, input.fromX, input.fromY)} → ${aimedAt(input.toElement, input.toX, input.toY)}`,
            };
        case 'hover':
            return { mono: false, text: aimedAt(input.element, input.x, input.y) };
        case 'mouse_button':
            return {
                mono: false,
                text: [input.button && input.button !== 'left' ? input.button : '', input.action === 'up' ? 'up' : 'down',
                    aimedAt(input.element, input.x, input.y)].filter(Boolean).join(' '),
            };
        case 'hold_key':
            return { mono: true, text: `${input.keys || ''}${input.seconds ? ` · ${input.seconds}s` : ''}` };
        case 'read_clipboard':
            return { mono: false, text: '' };
        case 'wait_for':
            return { mono: false, text: input.gone ? `${input.text || ''} to go` : (input.text || '') };
        case 'read_text':
            return { mono: false, text: input.element ? `element ${input.element}` : (input.window || '') };
        case 'screenshot':
            return { mono: false, text: [input.window, input.screen ? 'whole screen' : ''].filter(Boolean).join(' · ') };
        case 'zoom':
            return { mono: true, text: `${input.x0},${input.y0} → ${input.x1},${input.y1}` };
        case 'start_sandbox':
            return { mono: false, text: input.sandbox || [input.name, input.image || input.os].filter(Boolean).join(' · ') };
        case 'stop_sandbox':
            return { mono: false, text: [input.sandbox, input.destroy ? 'destroy' : ''].filter(Boolean).join(' · ') };
        case 'sandbox_command':
            return { mono: true, text: input.command || '' };
        case 'use_computer':
            return { mono: false, text: input.target || '' };
        case 'solve_captcha':
            return {
                mono: false,
                text: [
                    input.window,
                    input.into ? `answer into element ${input.into}` : '',
                    input.x0 !== undefined ? `${input.x0},${input.y0} → ${input.x1},${input.y1}` : '',
                    input.instruction || '',
                ].filter(Boolean).join(' · '),
            };
        case 'do_steps':
            return {
                mono: false,
                text: (input.steps || []).map(step => (step.do === 'type' ? `type "${step.text || ''}"`
                    : step.do === 'keys' ? step.keys
                        : [step.do, aimedAt(step.element, step.x, step.y)].filter(Boolean).join(' '))).join(' → '),
            };
        case 'arrange_windows':
            return { mono: false, text: (input.windows || []).map(entry => `${entry.window} ${entry.place}`).join(', ') };
        case 'read_terminal':
            return {
                mono: false,
                text: input.lines
                    ? translate('assistant.lastLines', { count: input.lines })
                    : translate('assistant.recentOutput'),
            };
        case 'list_hosts':
            return {
                mono: false,
                text: input.query ? translate('assistant.matching', { query: input.query }) : '',
            };
        case 'connect_host':
            return { mono: false, text: input.hostId || '' };
        case 'list_snippets':
        case 'list_inventory':
            return {
                mono: false,
                text: [input.kind, input.query ? translate('assistant.matching', { query: input.query }) : '']
                    .filter(Boolean).join(' '),
            };
        case 'read_snippet':
            return { mono: false, text: input.id || '' };
        case 'save_snippet':
        case 'save_host':
        case 'save_proxy':
        case 'save_key':
        case 'save_mcp_server':
        case 'save_folder':
            // The name and nothing else. A password or a key in the input
            // must not be drawn on the row, in the tooltip, or in the log.
            return { mono: false, text: input.name || input.id || '' };
        case 'delete_inventory_item':
            return { mono: false, text: [input.kind, input.id].filter(Boolean).join(' ') };
        case 'list_files':
            return { mono: false, text: input.query ? translate('assistant.matching', { query: input.query }) : '' };
        case 'read_inventory_file':
        case 'delete_inventory_file':
            return { mono: false, text: input.file || '' };
        case 'save_inventory_file':
        case 'update_inventory_file': {
            // Never the contents: a whole file, or its base64, on one row.
            const from = input.localPath || input.remotePath || input.url || '';
            const name = input.name || input.file || '';
            return { mono: false, text: [name, from && from !== name ? `← ${from}` : ''].filter(Boolean).join(' ') };
        }
        case 'send_inventory_file':
            return {
                mono: false,
                text: `${input.file || ''} → ${input.to === 'agent' ? (input.agent || '') : (input.path || input.to || '')}`,
            };
        default: {
            const entries = Object.entries(input)
                .filter(([key]) => key !== 'session')
                .map(([key, value]) => [key, formatValue(value)])
                .filter(([, text]) => text);
            if (entries.length === 0) return { mono: false, text: '' };
            return { mono: false, text: entries.map(([key, value]) => `${key}: ${value}`).join(', ') };
        }
    }
}

export default function ToolCall({ item, conversationId = '', onOpenConversation, bare = false }) {
    const t = useT();
    // An edit opens on its own: the change is the point of the row, and
    // having to click to see what was done to a file is one click too many.
    const [open, setOpen] = useState(item.status === 'error' || Boolean(item.diff));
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
    // A verb row when the tool names its kind: an icon and a verb instead
    // of the status dot and the raw tool name. Unknown tools keep the row
    // they always had.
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
                    : 'text-gray-400 dark:text-gray-500';

    return (
        <div className={bare ? 'overflow-hidden' : 'rounded-lg bg-gray-50 dark:bg-white/[0.035] overflow-hidden'}>
            <div className="flex items-center">
                {/* Not selectable, unlike the output it opens: this row is a
                    control, and dragging across a transcript should pick up what
                    the server said rather than the label on the toggle. */}
                <button
                    type="button"
                    onClick={() => setOpen(value => !value)}
                    disabled={!expandable}
                    className="flex-1 min-w-0 h-8 px-2.5 flex items-center gap-2 text-left select-none
                        transition-colors
                        hover:bg-gray-100 dark:hover:bg-white/[0.06] disabled:hover:bg-transparent
                        disabled:cursor-default"
                >
                    {VerbIcon ? (
                        <VerbIcon size={14} strokeWidth={2} className={`shrink-0 ${tint}`} aria-hidden="true" />
                    ) : (
                        <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${refused
                                ? 'bg-gray-400 dark:bg-gray-600'
                                : DOTS[status] || DOTS.done}`}
                        />
                    )}

                    <span className="text-[11px] font-medium text-gray-600 dark:text-gray-400 shrink-0">
                        {verb ? (refused ? t(refused) : t(verb.key)) : title}
                    </span>

                    {chip ? (
                        <span
                            className="min-w-0 max-w-[60%] flex items-center gap-1.5 truncate rounded-md
                                bg-black/[0.05] dark:bg-white/[0.07] px-1.5 py-0.5
                                text-[11px] text-gray-600 dark:text-gray-300"
                            title={chip.full}
                        >
                            <File01Icon size={12} strokeWidth={2} className="shrink-0 text-gray-400 dark:text-gray-500" />
                            <span className="truncate font-jetbrains">{chip.base}</span>
                        </span>
                    ) : detail ? (
                        <span
                            className={`min-w-0 flex-1 truncate text-[11px] text-gray-500 dark:text-gray-500 ${
                                summary.mono ? 'font-jetbrains' : ''
                            }`}
                            title={summary.text}
                        >
                            {detail}
                        </span>
                    ) : null}

                    {meta && (
                        <span
                            className={`shrink-0 max-w-[45%] truncate text-[11px] text-gray-400 dark:text-gray-600
                                ${summary.text ? '' : 'flex-1'}`}
                            title={meta}
                        >
                            {meta}
                        </span>
                    )}

                    {expandable && (
                        <ArrowDown01Icon
                            size={13}
                            strokeWidth={2}
                            className={`shrink-0 ml-auto text-gray-400 dark:text-gray-600 transition-transform
                                ${open ? 'rotate-180' : ''}`}
                        />
                    )}
                </button>

                {/* Beside the toggle rather than in it: a button inside a button
                    is no button at all. */}
                {started.length > 0 && (
                    <button
                        type="button"
                        onClick={() => started.forEach(id => onOpenConversation(id))}
                        title={t(subagent ? 'assistant.openSubagentHint' : 'assistant.openConversationHint')}
                        className="shrink-0 h-8 px-2.5 flex items-center gap-1 select-none
                            text-[11px] font-medium transition-colors
                            text-gray-500 dark:text-gray-400
                            hover:bg-gray-100 dark:hover:bg-white/[0.06]
                            hover:text-gray-900 dark:hover:text-gray-100"
                    >
                        {started.length === 1
                            ? t('assistant.openConversation')
                            : t('assistant.openConversations', { count: started.length })}
                        <ArrowUpRight01Icon size={12} strokeWidth={2} />
                    </button>
                )}
            </div>

            {open && item.diff && (
                <DiffView
                    diff={item.diff}
                    path={item.input?.path || item.input?.Path || item.input?.file_path || item.input?.filePath || item.input?.TargetFile || item.input?.AbsolutePath || ''}
                    className="border-t border-black/[0.06] dark:border-white/[0.06]"
                />
            )}

            {open && item.result && (
                // The button is a sibling of the scroller rather than a child
                // of it: inside, it would scroll away with the first screen of
                // output, which is the one place it must not be.
                <div className="group relative border-t border-black/[0.06] dark:border-white/[0.06]">
                    {/* Scrolls in both directions on its own: a wide log line must
                        not stretch the panel, and a long one must not bury the
                        reply under it. */}
                    <pre className="px-2.5 py-2 max-h-64 overflow-auto
                        font-jetbrains text-[11px] leading-[1.6] whitespace-pre
                        text-gray-600 dark:text-gray-400">
                        {item.result}
                    </pre>
                    <CopyButton text={item.result} label="Copy output" className="absolute right-1 top-1" />
                </div>
            )}
        </div>
    );
}
