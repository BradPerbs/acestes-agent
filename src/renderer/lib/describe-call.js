import { translate } from '../i18n';

/** Where a computer action was aimed: an element from the last read, or a point. */
function aimedAt(element, x, y) {
    if (element) return `element ${element}`;
    if (x !== undefined && y !== undefined) return `${x}, ${y}`;
    return '';
}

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
            // command rather than a "command: ..." dump.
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
        case 'preview_app':
            return { mono: true, text: input.label || input.title || input.url || (input.port ? `localhost:${input.port}` : '') };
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
        case 'list_sandbox_files':
        case 'read_sandbox_file':
        case 'write_sandbox_file':
        case 'create_sandbox_directory':
        case 'delete_sandbox_file':
            return { mono: true, text: input.path || '' };
        case 'edit_sandbox_file':
            return {
                mono: true,
                text: input.path || '',
                detail: input.old_text !== undefined
                    ? `- ${String(input.old_text)}\n+ ${String(input.new_text ?? '')}`
                    : '',
            };
        case 'expose_sandbox_port':
        case 'revoke_sandbox_port':
            return { mono: true, text: input.port ? `:${input.port}` : '' };
        case 'list_sandbox_ports':
            return { mono: false, text: input.sandbox || '' };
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
