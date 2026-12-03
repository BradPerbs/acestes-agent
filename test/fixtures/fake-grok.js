/**
 * A scripted `grok` CLI, for the Grok Build provider's naming tests.
 *
 * Handles both headless `-p ... --output-format streaming-json` runs and
 * `sessions delete <id>` cleanup calls, appending every invocation to the
 * newline-delimited JSON file named by FAKE_GROK_LOG.
 */

const fs = require('fs');

const args = process.argv.slice(2);
const logPath = process.env.FAKE_GROK_LOG || '';

const record = (entry) => {
    if (!logPath) return;
    fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, 'utf8');
};

const flag = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] || '' : '';
};

if (args[0] === 'sessions' && args[1] === 'delete') {
    record({ kind: 'delete', id: args[2] || '' });
    process.exit(0);
}

const model = flag('--model');
const effort = flag('--effort');
const sessionId = flag('--session-id');
const cwd = flag('--cwd');
const maxTurns = flag('--max-turns');
const disallowed = flag('--disallowed-tools');
const prompt = flag('-p');

record({
    kind: 'prompt',
    cwd: process.cwd(),
    cwdFlag: cwd,
    model,
    effort,
    sessionId,
    maxTurns,
    disallowed,
    alwaysApprove: args.includes('--always-approve'),
    accountMarker: process.env.FAKE_ACCOUNT_MARKER || '',
    prompt,
});

if (prompt.includes('HANG_FOREVER')) {
    setInterval(() => {}, 10000);
    return;
}

if (model === 'grok-no-effort' && effort) {
    process.stderr.write(`error: unexpected argument '--effort' for model ${model}\n`);
    process.exit(2);
}

process.stdout.write(`${JSON.stringify({ type: 'thought', data: 'summarising in a few words' })}\n`);
process.stdout.write(`${JSON.stringify({ type: 'text', data: 'Title: "Rotate SSH ' })}\n`);
process.stdout.write(`${JSON.stringify({ type: 'text', data: 'keys on staging."' })}\n`);
process.stdout.write(`${JSON.stringify({ type: 'end', stopReason: 'end_turn', sessionId })}\n`);
