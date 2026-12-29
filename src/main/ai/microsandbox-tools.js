/**
 * Microsandbox tools: create/reuse microVM sessions, execute commands and code
 * snippets in hardware-isolated local or Microsandbox Cloud microVMs, list
 * active sandboxes, and stop/clean up sessions.
 *
 * Offered only while the agent's "Microsandbox" switch is on (see visibleTools
 * in tools.js). Built by tools.js with its helpers, like spaceyard-tools.js.
 */

function build({ z, ok, fail }) {
    const run = async (ctx, method, input) => {
        const msb = ctx?.microsandbox;
        if (!msb || typeof msb[method] !== 'function') return fail('Microsandbox is not available here.');
        const result = await msb[method](input || {});
        if (result.error) return fail(result.error);
        return ok(result);
    };

    const mode = z.enum(['local', 'cloud']).optional()
        .describe('Override the configured mode ("local" or "cloud") for this call.');

    const tools = [
        {
            name: 'microsandbox_start',
            title: 'Start a Microsandbox microVM',
            readOnly: false,
            description:
                'Create or reuse a Microsandbox microVM session (local microVM or Microsandbox Cloud depending on '
                + 'settings) and remember it as this conversation\'s active microVM. Subsequent microsandbox_exec and '
                + 'microsandbox_run_code calls reuse it automatically.',
            shape: {
                sandbox: z.string().min(1).max(64).optional().describe('Sandbox name to create or reuse. Defaults to a per-conversation name.'),
                image: z.string().min(1).max(200).optional().describe('OCI image reference (e.g. "microsandbox/python", "microsandbox/node", "python:3.12").'),
                memory: z.number().int().min(128).max(65536).optional().describe('Memory allocation in MiB (e.g. 512, 1024).'),
                cpus: z.number().min(1).max(32).optional().describe('vCPU count (e.g. 1, 2).'),
                env: z.record(z.string(), z.string()).optional().describe('Environment variables to expose inside the microVM.'),
                namespace: z.string().max(64).optional().describe('Optional namespace (local mode, defaults to "default").'),
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Request timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'start', input),
        },

        {
            name: 'microsandbox_exec',
            title: 'Run a command in Microsandbox',
            readOnly: false,
            description:
                'Execute a command inside an isolated Microsandbox microVM and return stdout, stderr, exitCode, and '
                + 'durationMs. Automatically reuses this conversation\'s active microVM (or starts one if none is running).',
            shape: {
                command: z.string().min(1).max(4000).describe('Executable or command name (e.g. "sh", "python3", "ls").'),
                args: z.array(z.string()).max(100).optional().describe('Command arguments (e.g. ["-c", "uname -a"]).'),
                sandbox: z.string().min(1).max(64).optional().describe('Target sandbox name. Defaults to the active conversation session.'),
                image: z.string().min(1).max(200).optional().describe('Image to use if a new microVM must be started.'),
                namespace: z.string().max(64).optional().describe('Optional namespace (local mode).'),
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Execution timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'exec', input),
        },

        {
            name: 'microsandbox_run_code',
            title: 'Run code in Microsandbox',
            readOnly: false,
            description:
                'Run a code snippet (Python, Node.js/JavaScript, Bash, or sh) inside an isolated Microsandbox microVM '
                + 'and return stdout, stderr, exitCode, and durationMs. Reuses the conversation\'s active microVM or '
                + 'starts one automatically.',
            shape: {
                language: z.string().min(1).max(32).default('python').describe('Language to run: "python", "node"/"javascript", "bash", or "sh".'),
                code: z.string().min(1).max(100000).describe('Source code to execute.'),
                sandbox: z.string().min(1).max(64).optional().describe('Target sandbox name. Defaults to the active conversation session.'),
                image: z.string().min(1).max(200).optional().describe('Image to use if a new microVM must be started.'),
                namespace: z.string().max(64).optional().describe('Optional namespace (local mode).'),
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Execution timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'runCode', input),
        },

        {
            name: 'microsandbox_list',
            title: 'List Microsandbox microVMs',
            readOnly: true,
            description:
                'List active Microsandbox microVMs (local or cloud depending on settings) and show which session this '
                + 'conversation is currently using.',
            shape: {
                namespace: z.string().max(64).optional().describe('Optional namespace filter (local mode).'),
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Request timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'list', input),
        },

        {
            name: 'microsandbox_stop',
            title: 'Stop a Microsandbox microVM',
            readOnly: false,
            description:
                'Stop (or destroy in cloud mode) a Microsandbox microVM and clean up this conversation\'s session state. '
                + 'Call this when done so microVM resources are freed.',
            shape: {
                sandbox: z.string().min(1).max(64).optional().describe('Sandbox name to stop. Defaults to the active conversation session.'),
                destroy: z.boolean().optional().describe('In cloud mode, permanently delete the sandbox instead of only stopping it.'),
                namespace: z.string().max(64).optional().describe('Optional namespace (local mode).'),
                mode,
                timeout: z.number().int().min(5).max(600).optional().describe('Request timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'stop', input),
        },
    ];

    return tools.map(tool => ({ ...tool, group: 'sandbox' }));
}

const NAMES = [
    'microsandbox_start',
    'microsandbox_exec',
    'microsandbox_run_code',
    'microsandbox_list',
    'microsandbox_stop',
];

module.exports = { build, NAMES };
