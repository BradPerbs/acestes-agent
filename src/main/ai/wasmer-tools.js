/**
 * Wasmer tools: create/reuse WebAssembly/WASIX sandboxes powered by Wasmer
 * (`@wasmer/sdk` embedded runtime or local `wasmer` CLI), run commands and
 * code snippets (Python, JavaScript/EdgeJS, PHP, Bash), manage `/workspace`
 * files, list active sandboxes, and stop sessions.
 *
 * Offered only while the agent's "Wasmer" switch is on (see visibleTools in
 * tools.js). Built by tools.js with its helpers, like microsandbox-tools.js.
 */

function build({ z, ok, fail }) {
    const run = async (ctx, method, input) => {
        const w = ctx?.wasmer;
        if (!w || typeof w[method] !== 'function') return fail('Wasmer is not available here.');
        const result = await w[method](input || {});
        if (result.error) return fail(result.error);
        return ok(result);
    };

    const mode = z.enum(['sdk', 'cli']).optional()
        .describe('Override the configured mode ("sdk" embedded WebAssembly runtime or "cli" local wasmer CLI) for this call.');

    const network = z.enum(['disabled', 'host']).optional()
        .describe('Network policy for a new sandbox: "disabled" (isolated, default) or "host" (allow TCP/DNS).');

    const tools = [
        {
            name: 'wasmer_start',
            title: 'Start a Wasmer sandbox',
            readOnly: false,
            description:
                'Create or reuse a named Wasmer WebAssembly/WASIX sandbox with one or more packages from the Wasmer '
                + 'Registry (e.g. "python/python", "wasmer/bash", "wasmer/edgejs", "php/php-32"), optional initial files '
                + 'under /workspace, environment variables, and network isolation policy. Remembers it as this '
                + 'conversation\'s active Wasmer sandbox.',
            shape: {
                sandbox: z.string().min(1).max(64).optional().describe('Sandbox name to create or reuse. Defaults to a per-conversation name.'),
                packages: z.array(z.string().min(1).max(160)).max(16).optional().describe('Wasmer Registry packages to install (e.g. ["python/python", "wasmer/edgejs"]).'),
                files: z.record(z.string(), z.string()).optional().describe('Initial files seeded into /workspace (e.g. {"main.py": "print(1)"}).'),
                env: z.record(z.string(), z.string()).optional().describe('Environment variables exposed inside the sandbox.'),
                network,
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'start', input),
        },

        {
            name: 'wasmer_exec',
            title: 'Run a command in Wasmer',
            readOnly: false,
            description:
                'Execute a command or bash script inside an isolated Wasmer WebAssembly/WASIX sandbox and return '
                + 'stdout, stderr, exitCode, and durationMs. Reuses this conversation\'s active sandbox or creates one '
                + 'automatically.',
            shape: {
                command: z.string().min(1).max(4000).optional().describe('Command name exported by an installed package (e.g. "python", "node", "php", "bash", "ls").'),
                args: z.array(z.string()).max(100).optional().describe('Arguments passed to the command.'),
                script: z.string().min(1).max(100000).optional().describe('Shell script to run via bash -c (alternative to command + args).'),
                package: z.string().min(1).max(160).optional().describe('Optional package qualifier when multiple installed packages export the same command.'),
                packages: z.array(z.string().min(1).max(160)).max(16).optional().describe('Additional Wasmer packages to install into the sandbox before running.'),
                cwd: z.string().max(500).optional().describe('Working directory inside the sandbox (default "/workspace").'),
                env: z.record(z.string(), z.string()).optional().describe('Per-command environment variables.'),
                stdin: z.string().max(100000).optional().describe('Optional standard input piped to the command.'),
                sandbox: z.string().min(1).max(64).optional().describe('Target sandbox name. Defaults to the active conversation session.'),
                network,
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Execution timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'exec', input),
        },

        {
            name: 'wasmer_run_code',
            title: 'Run code in Wasmer',
            readOnly: false,
            description:
                'Run a Python, JavaScript/Node (EdgeJS), PHP, or Bash code snippet inside an isolated Wasmer '
                + 'WebAssembly/WASIX sandbox. Automatically installs the needed Wasmer package if not yet loaded, writes '
                + 'the snippet into /workspace, and returns stdout, stderr, exitCode, and durationMs.',
            shape: {
                language: z.string().min(1).max(32).default('python').describe('Language to run: "python", "javascript"/"node", "php", or "bash"/"sh".'),
                code: z.string().min(1).max(100000).describe('Source code to execute.'),
                args: z.array(z.string()).max(100).optional().describe('Optional command-line arguments passed to the script.'),
                stdin: z.string().max(100000).optional().describe('Optional standard input passed to the script.'),
                env: z.record(z.string(), z.string()).optional().describe('Optional environment variables.'),
                sandbox: z.string().min(1).max(64).optional().describe('Target sandbox name. Defaults to the active conversation session.'),
                packages: z.array(z.string().min(1).max(160)).max(16).optional().describe('Optional extra Wasmer packages to install.'),
                network,
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Execution timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'runCode', input),
        },

        {
            name: 'wasmer_fs',
            title: 'Manage files in Wasmer sandbox',
            readOnly: false,
            description:
                'Read, write, list, create directories, inspect, rename, or remove files inside a Wasmer sandbox\'s '
                + 'isolated virtual filesystem (relative paths resolve under /workspace).',
            shape: {
                action: z.enum(['read', 'write', 'list', 'mkdir', 'remove', 'stat', 'rename']).describe('Filesystem operation to perform.'),
                path: z.string().min(1).max(500).describe('File or directory path inside the sandbox (e.g. "/workspace/app.py" or "app.py").'),
                content: z.string().max(500000).optional().describe('UTF-8 text content for action "write".'),
                target: z.string().min(1).max(500).optional().describe('Destination path for action "rename".'),
                recursive: z.boolean().optional().describe('Recursive flag for "mkdir" or "remove".'),
                sandbox: z.string().min(1).max(64).optional().describe('Target sandbox name. Defaults to the active conversation session.'),
                mode,
            },
            handler: (input, ctx) => run(ctx, 'fs', input),
        },

        {
            name: 'wasmer_list',
            title: 'List Wasmer sandboxes',
            readOnly: true,
            description:
                'List active Wasmer sandboxes in this conversation, their installed packages, network mode, and which '
                + 'one is currently active.',
            shape: {
                mode,
            },
            handler: (input, ctx) => run(ctx, 'list', input),
        },

        {
            name: 'wasmer_stop',
            title: 'Stop a Wasmer sandbox',
            readOnly: false,
            description:
                'Close a Wasmer sandbox (or all sandboxes in this conversation when all=true) and release its '
                + 'WebAssembly runtime and workspace memory.',
            shape: {
                sandbox: z.string().min(1).max(64).optional().describe('Sandbox name to close. Defaults to the active conversation session.'),
                all: z.boolean().optional().describe('Close every active Wasmer sandbox in this conversation.'),
                mode,
            },
            handler: (input, ctx) => run(ctx, 'stop', input),
        },
    ];

    return tools.map(tool => ({ ...tool, group: 'sandbox' }));
}

const NAMES = [
    'wasmer_start',
    'wasmer_exec',
    'wasmer_run_code',
    'wasmer_fs',
    'wasmer_list',
    'wasmer_stop',
];

module.exports = { build, NAMES };
