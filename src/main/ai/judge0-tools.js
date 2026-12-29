/**
 * Judge0 tools: run code snippets in 60+ compiled and interpreted languages
 * and list supported language IDs via a self-hosted Judge0 instance or RapidAPI.
 *
 * Offered only while the agent's "Judge0" switch is on (see visibleTools in
 * tools.js). Built by tools.js with its helpers, like spaceyard-tools.js.
 */

function build({ z, ok, fail }) {
    const run = async (ctx, method, input) => {
        const j0 = ctx?.judge0;
        if (!j0 || typeof j0[method] !== 'function') return fail('Judge0 is not available here.');
        const result = await j0[method](input || {});
        if (result.error) return fail(result.error);
        return ok(result);
    };

    const tools = [
        {
            name: 'judge0_run_code',
            title: 'Run code in Judge0',
            readOnly: false,
            description:
                'Compile and execute a code snippet on Judge0 (self-hosted or RapidAPI, using the user\'s own endpoint '
                + 'and key). Pass language_id (from judge0_list_languages) or a language name (e.g. "Python", "C++", '
                + '"Rust"), plus source_code and optional stdin, time, or memory limits. Returns stdout, stderr, '
                + 'compile_output, status, time, and memory.',
            shape: {
                source_code: z.string().min(1).max(200000).describe('Source code to compile and execute.'),
                language_id: z.number().int().min(1).optional().describe('Numeric Judge0 language ID from judge0_list_languages (e.g. 71 for Python 3).'),
                language: z.string().min(1).max(80).optional().describe('Language name to look up if language_id is omitted (e.g. "Python", "JavaScript", "Rust").'),
                stdin: z.string().max(100000).optional().describe('Optional standard input passed to the program.'),
                expected_output: z.string().max(100000).optional().describe('Optional expected stdout for Judge0 comparison.'),
                cpu_time_limit: z.number().min(0.1).max(60).optional().describe('CPU time limit in seconds.'),
                wall_time_limit: z.number().min(0.5).max(120).optional().describe('Wall-clock time limit in seconds.'),
                memory_limit: z.number().int().min(2048).max(2048000).optional().describe('Memory limit in kilobytes (e.g. 128000 for 128 MB).'),
                compiler_options: z.string().max(512).optional().describe('Optional compiler flags.'),
                command_line_arguments: z.string().max(512).optional().describe('Optional command-line arguments passed to the program.'),
                timeout: z.number().int().min(5).max(300).optional().describe('Request/polling timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'runCode', input),
        },

        {
            name: 'judge0_list_languages',
            title: 'List Judge0 languages',
            readOnly: true,
            description:
                'List the programming languages and numeric language_id values supported by the configured Judge0 '
                + 'instance. Pass query to filter by name (e.g. "python", "gcc", "rust").',
            shape: {
                query: z.string().max(80).optional().describe('Optional case-insensitive filter by language name or ID.'),
                timeout: z.number().int().min(5).max(300).optional().describe('Request timeout in seconds.'),
            },
            handler: (input, ctx) => run(ctx, 'listLanguages', input),
        },
    ];

    return tools.map(tool => ({ ...tool, group: 'sandbox' }));
}

const NAMES = [
    'judge0_run_code',
    'judge0_list_languages',
];

module.exports = { build, NAMES };
