/**
 * A scripted `kimi` CLI, for the Kimi Code provider's naming tests.
 *
 * Reads the ephemeral KIMI_CODE_HOME prepared by `title()` and records its
 * config, mcp.json, credentials link state, cwd and argv into FAKE_KIMI_LOG,
 * then replies in Kimi's `stream-json` format.
 */

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const home = process.env.KIMI_CODE_HOME || '';
const logPath = process.env.FAKE_KIMI_LOG || '';

const flag = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] || '' : '';
};

const prompt = flag('-p');
const model = flag('-m');
const readOr = (file) => {
    try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
};

let credentialsLinked = false;
try {
    credentialsLinked = fs.lstatSync(path.join(home, 'credentials')).isSymbolicLink();
} catch {
    credentialsLinked = false;
}

if (logPath) {
    fs.writeFileSync(logPath, JSON.stringify({
        args,
        cwd: process.cwd(),
        home,
        model,
        credentialsLinked,
        configToml: readOr(path.join(home, 'config.toml')),
        mcpJson: readOr(path.join(home, 'mcp.json')),
        tuiToml: readOr(path.join(home, 'tui.toml')),
        prompt,
    }), 'utf8');
}

if (prompt.includes('HANG_FOREVER')) {
    setInterval(() => {}, 10000);
    return;
}

process.stdout.write(`${JSON.stringify({ role: 'meta', type: 'system.version', version: '0.36.1' })}\n`);
process.stdout.write(`${JSON.stringify({ role: 'assistant', content: 'Title: "Set up nightly Postgres backups."' })}\n`);
process.stdout.write(`${JSON.stringify({ role: 'meta', type: 'session.resume_hint', session_id: 'ses_title_1' })}\n`);
