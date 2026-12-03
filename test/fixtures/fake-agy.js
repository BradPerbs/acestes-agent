/**
 * A scripted `agy`, for the Antigravity provider's tests. Speaks the
 * documented print-mode stream-json shapes: `init`, `step_update`, `result`.
 */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const flag = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : ''; };
const repeated = (name) => args.flatMap((arg, index) => (arg === name ? [args[index + 1] || ''] : []));
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

const isolated = Boolean(process.env.SSH_CONNECTION);
const isolatedHome = process.env.USERPROFILE || process.env.HOME || '';
const tokenFile = isolated && isolatedHome ? path.join(isolatedHome, '.gemini', 'fake-token.json') : '';
const readToken = () => {
    if (!tokenFile) return null;
    try { return JSON.parse(fs.readFileSync(tokenFile, 'utf8')); } catch { return null; }
};
const promptAuthAndWait = () => {
    process.stderr.write(
        'Authentication required. Please visit the URL to log in:\n'
        + '  https://accounts.google.com/o/oauth2/auth?redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&state=fake\n\n'
        + 'Waiting for authentication (timeout 60s)...\n'
        + 'Or, paste the authorization code here and press Enter:\n',
    );
    setTimeout(() => process.exit(1), 30000);
};

if (args[0] === 'acp' && args[1] === '--login') {
    process.stdout.write(
        'Open this link in a browser to log in with Google:\n\n'
        + '  https://accounts.google.com/o/oauth2/auth?redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&state=fake\n\n'
        + 'Then paste the authorization code, or the full URL of the page you land on, and press Enter:\n',
    );
    let pasted = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
        pasted += chunk;
        if (!pasted.includes('\n')) return;
        const code = pasted.trim();
        if (!code || code === 'bad-code') {
            process.stderr.write('Invalid authorization code\n');
            process.exit(1);
        }
        if (tokenFile) {
            fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
            fs.writeFileSync(tokenFile, JSON.stringify({ email: 'second@example.com', plan: 'ultra', code }));
        }
        process.stdout.write('Successfully logged in.\n');
        process.exit(0);
    });
    return;
}

if (args[0] === 'models') {
    if (isolated && !readToken()) {
        promptAuthAndWait();
        return;
    }
    // The real subcommand takes no `--output-format` flag and prints TSV.
    if (args.includes('--output-format')) {
        process.stderr.write('Error: flags provided but not defined: -output-format\n');
        process.exit(1);
    }
    process.stdout.write('gemini-3.8-flash-low\tGemini 3.8 Flash (Low)\n');
    process.stdout.write('gemini-3.8-flash-medium\tGemini 3.8 Flash (Medium)\n');
    process.stdout.write('gemini-3.8-flash-high\tGemini 3.8 Flash (High)\n');
    process.stdout.write('claude-opus-4.6\tClaude Opus 4.6 (thinking)\n');
    if (isolated) process.stdout.write('gemini-4-neon-high\tGemini 4 Neon (High)\n');
    process.exit(0);
}
if (args[0] === '-p' && args[1] === '/usage') {
    if (isolated) {
        const token = readToken();
        if (!token) {
            promptAuthAndWait();
            return;
        }
        out({ status: 'SUCCESS', response: JSON.stringify({ email: token.email, plan_tier: token.plan, quota: { 'gemini-5h': { remaining_fraction: 0.9, reset_in_seconds: 3600 }, 'gemini-weekly': { remaining_fraction: 0.8, reset_time: '2026-10-01T00:00:00Z' } } }) });
        process.exit(0);
    }
    out({ status: 'SUCCESS', response: JSON.stringify({ email: 'me@example.com', plan_tier: 'pro', quota: { 'gemini-5h': { remaining_fraction: 0.75, reset_in_seconds: 3600 }, 'gemini-weekly': { remaining_fraction: 0.4, reset_time: '2026-10-01T00:00:00Z' } } }) });
    process.exit(0);
}
if (args[0] === '-p' && args[1] === '/logout') {
    if (tokenFile) {
        try { fs.unlinkSync(tokenFile); } catch { /* already gone */ }
    }
    out({ status: 'SUCCESS' });
    process.exit(0);
}

if (args[0] === 'conversations' && args[1] === 'clean') {
    // Which naming runs were cleaned up, for the title test to read back.
    if (process.env.FAKE_AGY_LOG) fs.appendFileSync(process.env.FAKE_AGY_LOG, `clean ${args.slice(2).join(' ')}\n`);
    process.stdout.write('Deleted 1 conversation(s).\n');
    process.exit(0);
}

// A naming run (slash commands off): a model with no tiers refuses --effort
// before any turn, the way the real CLI does for the Orchestrators.
if (args.includes('--disable-slash-commands')) {
    if (flag('--model').includes('orchestrator') && args.includes('--effort')) {
        process.stderr.write(`error: invalid model selection: --effort is not supported for model "${flag('--model')}"\n`);
        out({ event: 'result', result: { conversation_id: '', status: 'ERROR', error: `--effort is not supported for model "${flag('--model')}"` } });
        process.exit(1);
    }
    let asked = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { asked += chunk; });
    process.stdin.on('end', () => {
        const text = JSON.parse(asked.trim()).message.content;
        if (process.env.FAKE_AGY_LOG) fs.appendFileSync(process.env.FAKE_AGY_LOG, `title model=${flag('--model')} effort=${flag('--effort') || 'none'} cwd=${process.cwd()}\n`);
        const response = text.includes('disk on db-02') ? '"Disk space on db-02."\n' : 'Untitled';
        out({ event: 'init', conversation_id: 'title-conv-1', init: { cwd: process.cwd() } });
        out({ event: 'result', result: { conversation_id: 'title-conv-1', status: 'SUCCESS', response } });
        process.exit(0);
    });
    return;
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
    if (isolated && !readToken()) {
        promptAuthAndWait();
        return;
    }
    const message = JSON.parse(input.trim().split('\n')[0]);
    const text = message.message.content;
    const conversation = flag('--conversation') || 'conv-1';
    let config = {};
    try { config = JSON.parse(fs.readFileSync(path.join(process.cwd(), '.agents', 'mcp_config.json'), 'utf8')); } catch { /* none */ }
    const servers = Object.keys(config.mcpServers || {});

    out({ event: 'init', conversation_id: conversation, init: { cwd: process.cwd(), tools: servers.includes('remote') ? ['run_command', 'mcp_remote_list_hosts'] : ['run_command'], permission_mode: 'request-review' } });
    out({ event: 'step_update', step_update: { step_index: 0, state: 'ACTIVE', step_type: 'agent_response', text_delta: 'Looking. ' } });
    out({ event: 'step_update', step_update: { step_index: 1, state: 'ACTIVE', step_type: 'tool', tool_info: { name: 'mcp_remote_list_hosts', parameters: {} } } });
    out({ event: 'step_update', step_update: { step_index: 1, state: 'DONE', step_type: 'tool', tool_info: { name: 'mcp_remote_list_hosts', parameters: {}, output: 'two hosts' } } });
    const reply = `Found them. conversation=${conversation} model=${flag('--model')} effort=${flag('--effort')} skip=${args.includes('--dangerously-skip-permissions')} servers=${servers.join(',')} prompt=${text.startsWith('SYSTEM') ? 'with-system' : 'plain'} cwd=${process.cwd()} dirs=${repeated('--add-dir').join('|')}`;
    out({ event: 'step_update', step_update: { step_index: 2, state: 'ACTIVE', step_type: 'agent_response', text_delta: reply } });
    out({ event: 'step_update', step_update: { step_index: 2, state: 'DONE', step_type: 'agent_response' } });
    out({ event: 'result', result: {
        conversation_id: conversation,
        status: text.includes('fail') ? 'ERROR' : 'SUCCESS',
        error: text.includes('fail') ? { message: 'model unavailable' } : undefined,
        response: reply,
        usage: { input_tokens: 500, output_tokens: 50, thinking_tokens: 25, cache_read_tokens: 100, total_tokens: 575 },
        denied_actions: text.includes('write') ? [{ tool: 'write_file', target: 'notes.txt' }] : [],
    } });
    process.exit(0);
});
