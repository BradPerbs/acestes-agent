/**
 * Cloud sandboxes: a computer of the agent's own, on Spaceyard, for work that
 * should not happen on the user's desktop. These start, stop and pick one;
 * once one is picked, the computer tools (computer-tools.js) act on it rather
 * than on this computer. See spaceyard.js for how, and index.js for where the
 * choice is kept.
 *
 * Starting one costs money, and so does a command run on it, so both ask like
 * any change; listing and choosing which computer the tools aim at change
 * nothing, and do not. Offered only while the agent's "Cloud sandboxes"
 * switch is on (see visibleTools in tools.js).
 *
 * Built by tools.js with its helpers, like the computer tools.
 */

function build({ z, ok, fail }) {
    const run = async (ctx, method, input) => {
        const spaceyard = ctx?.spaceyard;
        if (!spaceyard || typeof spaceyard[method] !== 'function') return fail('Cloud sandboxes are not available here.');
        const result = await spaceyard[method](input || {});
        if (result.error) return fail(result.error);
        return ok(result);
    };

    const sandbox = z.string().min(1).max(64);

    const tools = [
        {
            name: 'list_sandboxes',
            title: 'List the cloud sandboxes',
            readOnly: true,
            description:
                'The user\'s Spaceyard sandboxes (cloud computers with a Linux or Windows desktop) with their status and '
                + 'price, which one this conversation\'s computer tools act on, and the images a new one can start from.',
            shape: {},
            handler: (input, ctx) => run(ctx, 'list', input),
        },

        {
            name: 'start_sandbox',
            title: 'Start a cloud sandbox',
            readOnly: false,
            description:
                'Start a Spaceyard sandbox, a cloud computer with a desktop, and point this conversation\'s computer tools '
                + '(read_screen, screenshot, click, type_text, press_keys, scroll, drag, do_steps, open_app...) at it '
                + 'instead of this computer. With sandbox, starts one that exists again (its disk as it was); without, '
                + 'makes a new one: Linux unless os or image says otherwise. Waits until its desktop answers, usually '
                + 'well under a minute. Use it when the user asks for a sandbox or a cloud computer, or for work that '
                + 'should not touch their own desktop. It is billed by the minute while it runs: stop_sandbox it when '
                + 'the work is done. To type a password there, give its keychain name in secrets, then type_text its '
                + '{{secret:name}} reference on its own.',
            shape: {
                sandbox: sandbox.optional().describe('An existing sandbox\'s id from list_sandboxes, to start again and use.'),
                os: z.enum(['linux', 'windows']).optional().describe('For a new one: its system. Defaults to linux.'),
                image: z.string().max(120).optional().describe('For a new one: an image by id, slug or name from list_sandboxes.'),
                name: z.string().max(60).optional().describe('For a new one: a name to know it by.'),
                secrets: z.array(z.string().min(1).max(60)).max(20).optional()
                    .describe('For a new one: keychain secret names to give it, encrypted, as its environment variables, '
                        + 'so type_text can type them there without the value passing through a request or a log.'),
                idleMinutes: z.number().int().min(5).max(43200).optional()
                    .describe('For a new one: stop it after this many minutes without use. Defaults to the agent\'s setting.'),
            },
            handler: (input, ctx) => run(ctx, 'start', input),
        },

        {
            name: 'stop_sandbox',
            title: 'Stop a cloud sandbox',
            readOnly: false,
            description:
                'Stop a Spaceyard sandbox, keeping its disk (billed at a small rate while stopped, and start_sandbox '
                + 'brings it back), or with destroy, remove it, disk and all, which cannot be undone. Without sandbox, '
                + 'the one this conversation is using; the computer tools then act on this computer again. Destroy '
                + 'one you made for a task once the task is done, unless the user wants to keep it.',
            shape: {
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
                destroy: z.boolean().optional().describe('Remove it for good, rather than stop it.'),
            },
            handler: (input, ctx) => run(ctx, 'stop', input),
        },

        {
            name: 'sandbox_command',
            title: 'Run a command in a cloud sandbox',
            readOnly: false,
            description:
                'Run a shell command on a Spaceyard sandbox and get its exit code and output: /bin/sh as root on Linux, '
                + 'PowerShell on Windows. Waits up to 60 seconds; a longer job keeps running there, so start one in the '
                + 'background with its output in a file (e.g. nohup npm run dev -- --host 0.0.0.0 --port 5173 > /tmp/dev.log 2>&1 &) '
                + 'and expose its port with expose_sandbox_port. Never touches this computer.',
            shape: {
                command: z.string().min(1).max(8000).describe('The command line.'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'command', input),
        },

        {
            name: 'list_sandbox_files',
            title: 'List files in a cloud sandbox',
            readOnly: true,
            description:
                'List files and directories inside a running Spaceyard sandbox via the native Files API (up to 1,000 entries). '
                + 'Omit path to list the root directory.',
            shape: {
                path: z.string().max(1024).optional().describe('Directory path inside the sandbox (e.g. "/workspace").'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'listFiles', input),
        },

        {
            name: 'read_sandbox_file',
            title: 'Read a file in a cloud sandbox',
            readOnly: true,
            description:
                'Read a file from a running Spaceyard sandbox via the native Files API (up to 10 MB). Returns UTF-8 text '
                + '(optionally sliced by start_line/end_line) or base64 for binary files.',
            shape: {
                path: z.string().min(1).max(1024).describe('Absolute file path inside the sandbox.'),
                start_line: z.number().int().min(1).optional().describe('Optional 1-based start line for reading a text slice.'),
                end_line: z.number().int().min(1).optional().describe('Optional 1-based end line (inclusive) for reading a text slice.'),
                encoding: z.enum(['auto', 'base64']).optional().describe('Return format: auto (UTF-8 when valid, else base64) or base64.'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'readFile', input),
        },

        {
            name: 'write_sandbox_file',
            title: 'Write a file in a cloud sandbox',
            readOnly: false,
            description:
                'Create or overwrite a file in a running Spaceyard sandbox via the native Files API (creates missing parent '
                + 'directories automatically, up to 10 MB). Supports UTF-8 text or base64 binary content.',
            shape: {
                path: z.string().min(1).max(1024).describe('Destination file path inside the sandbox.'),
                content: z.string().describe('Full file content (UTF-8 text or base64 string).'),
                encoding: z.enum(['utf8', 'base64']).optional().describe('Content encoding (defaults to "utf8").'),
                mode: z.string().max(8).optional().describe('Optional octal POSIX file mode on Linux (e.g. "0755").'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'writeFile', input),
        },

        {
            name: 'edit_sandbox_file',
            title: 'Edit a file in a cloud sandbox',
            readOnly: false,
            description:
                'Make a targeted search-and-replace edit to a text/code file inside a running Spaceyard sandbox via the native '
                + 'Files API. Prefer this over rewriting entire files.',
            shape: {
                path: z.string().min(1).max(1024).describe('Absolute file path inside the sandbox.'),
                old_text: z.string().min(1).describe('Exact existing text to replace, including whitespace.'),
                new_text: z.string().describe('Replacement text.'),
                replace_all: z.boolean().optional().describe('Replace every occurrence instead of requiring a single match.'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'editFile', input),
        },

        {
            name: 'create_sandbox_directory',
            title: 'Create a directory in a cloud sandbox',
            readOnly: false,
            description: 'Create a directory (and any missing parent directories) inside a running Spaceyard sandbox.',
            shape: {
                path: z.string().min(1).max(1024).describe('Directory path to create.'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'mkdir', input),
        },

        {
            name: 'delete_sandbox_file',
            title: 'Delete a file or directory in a cloud sandbox',
            readOnly: false,
            description:
                'Delete a file or directory inside a running Spaceyard sandbox. Set recursive: true to remove a non-empty directory.',
            shape: {
                path: z.string().min(1).max(1024).describe('Path to delete.'),
                recursive: z.boolean().optional().describe('Required to delete a non-empty directory (default false).'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'deleteFile', input),
        },

        {
            name: 'expose_sandbox_port',
            title: 'Expose a cloud sandbox port',
            readOnly: false,
            description:
                'Expose a TCP port inside a running Spaceyard sandbox over HTTPS and WebSocket reverse proxy '
                + '(returns https://<port>-<token>.spaceyard.dev). Supports Vite HMR, Next.js, Astro, Jupyter, Streamlit, etc. '
                + 'Up to 10 ports per sandbox; revoked automatically when the sandbox stops or is destroyed.',
            shape: {
                port: z.number().int().min(1).max(65535).describe('TCP port listening inside the sandbox (e.g. 3000, 5173, 8000).'),
                ttl: z.number().int().min(60).max(43200).optional().describe('Preview URL lifetime in seconds (60 to 43200, default 3600).'),
                rotate: z.boolean().optional().describe('Issue a new token and invalidate the previous URL if already exposed.'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'exposePort', input),
        },

        {
            name: 'list_sandbox_ports',
            title: 'List exposed cloud sandbox ports',
            readOnly: true,
            description: 'List all currently active exposed ports and live preview URLs for a running Spaceyard sandbox.',
            shape: {
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'listPorts', input),
        },

        {
            name: 'revoke_sandbox_port',
            title: 'Revoke an exposed cloud sandbox port',
            readOnly: false,
            description: 'Revoke an exposed port preview URL on a Spaceyard sandbox immediately.',
            shape: {
                port: z.number().int().min(1).max(65535).describe('TCP port number to revoke.'),
                sandbox: sandbox.optional().describe('Its id from list_sandboxes. Defaults to the one in use.'),
            },
            handler: (input, ctx) => run(ctx, 'revokePort', input),
        },

        {
            name: 'use_computer',
            title: 'Choose which computer to use',
            readOnly: true,
            description:
                'Point this conversation\'s computer tools at this computer ("this") or at a running Spaceyard sandbox '
                + '(its id from list_sandboxes). Changes nothing on either: it only says where the next read_screen, '
                + 'click or type_text goes. The choice is kept with the conversation until it is changed.',
            shape: {
                target: z.string().min(1).max(64).describe('"this" for this computer, or a sandbox\'s id.'),
            },
            handler: (input, ctx) => run(ctx, 'use', input),
        },
    ];

    return tools.map(tool => ({ ...tool, group: 'computer' }));
}

const NAMES = [
    'list_sandboxes',
    'start_sandbox',
    'stop_sandbox',
    'sandbox_command',
    'list_sandbox_files',
    'read_sandbox_file',
    'write_sandbox_file',
    'edit_sandbox_file',
    'create_sandbox_directory',
    'delete_sandbox_file',
    'expose_sandbox_port',
    'list_sandbox_ports',
    'revoke_sandbox_port',
    'use_computer',
];

module.exports = { build, NAMES };
