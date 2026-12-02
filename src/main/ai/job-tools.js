/**
 * The tools that let the agent schedule its own work.
 *
 * A job is a prompt on a schedule, run with nobody watching. The agent may
 * make one from a conversation with a person, within limits the jobs API
 * enforces: it lands in this agent's inventory, it gets the parking policy
 * unless the user chose otherwise, and a run that a job started cannot
 * make more jobs. Everything else about a job (its model, its delivery,
 * switching it off) is the user's, on the Jobs page.
 *
 * Built by tools.js with its helpers, like the inventory tools.
 */

function build({ z, ok, fail }) {
    const api = (ctx) => (ctx?.jobs && typeof ctx.jobs.create === 'function'
        ? {
            resolveModel: async () => ({ error: 'Model lookup is not available here.' }),
            listModels: async () => [],
            startTask: async () => ({ error: 'Background tasks are not available here.' }),
            ...ctx.jobs,
        }
        : null);

    /**
     * The runtime, model and effort a task is pinned to.
     *
     * The agent is meant to have read list_models and to pass the runtime
     * and the model value exactly as reported, in which case nothing here
     * guesses: the value is looked up in the live list and refused if it is
     * not there. The user's own words are the fallback, matched across the
     * runtimes, for an agent that skipped the list.
     */
    const pinFrom = async (jobs, input) => {
        if (!input.provider && !input.model && !input.effort) return { pinned: {} };

        if (input.provider) {
            const catalogs = await jobs.listModels();
            const catalog = catalogs.find(entry => entry.provider === input.provider);
            if (!catalog) {
                const on = catalogs.map(entry => entry.provider).join(', ') || 'none';
                return { error: `The runtime "${input.provider}" is not switched on for this agent. On: ${on}.` };
            }
            const rows = catalog.rows || [];
            let row = null;
            if (input.model) {
                row = rows.find(entry => entry.value === input.model || entry.resolved === input.model) || null;
                if (!row && rows.length > 0) {
                    return { error: `"${input.model}" is not a model list_models reports for ${input.provider}. Pass the value exactly as listed.` };
                }
            }
            const offered = Array.isArray(row?.effort) ? row.effort : [];
            let effort = input.effort || '';
            let note = '';
            if (effort && offered.length > 0 && !offered.includes(effort)) {
                note = `${row.label} does not offer "${effort}" effort; it offers ${offered.join(', ')}. The run uses the default.`;
                effort = '';
            }
            return {
                pinned: {
                    provider: input.provider,
                    // A runtime that reports no list takes the name as given.
                    ...(row ? { model: row.value } : (input.model ? { model: input.model } : {})),
                    ...(effort ? { effort } : {}),
                },
                note,
            };
        }

        const found = await jobs.resolveModel([input.model, input.effort].filter(Boolean).join(' '));
        if (found.error) {
            return { error: found.candidates?.length
                ? `${found.error} Closest: ${found.candidates.map(entry => `${entry.label} (${entry.provider})`).join(', ')}. Read list_models and pass provider and model exactly.`
                : `${found.error} Read list_models and pass provider and model exactly.` };
        }
        return {
            pinned: { provider: found.provider, model: found.model, ...(found.effort ? { effort: found.effort } : {}) },
            note: found.effortDropped
                ? `${found.label} does not offer "${found.effortDropped}" effort${found.effortOffered.length ? `; it offers ${found.effortOffered.join(', ')}` : ''}. The run uses the default.`
                : '',
        };
    };

    /** Map chat permission vocabulary to job policy approvals. */
    const APPROVAL_TO_POLICY = {
        'read-only': 'read-only',
        always: 'always',
        writes: 'park',
        park: 'park',
        never: 'never',
        full: 'unrestricted',
        unrestricted: 'unrestricted',
    };

    /** The policy an agent-made job gets: parked unless the user asked for more. */
    const policyFor = (input) => {
        if (input.approval && APPROVAL_TO_POLICY[input.approval]) return APPROVAL_TO_POLICY[input.approval];
        if (input.approvals === 'read-only') return 'read-only';
        if (input.approvals && ['always', 'writes', 'park', 'never', 'full', 'unrestricted'].includes(input.approvals)) {
            return input.approvals === 'writes' ? 'park' : input.approvals;
        }
        if (input.autonomous === true) return 'full';
        return 'park';
    };

    return [
        {
            name: 'list_models',
            title: 'List the models',
            readOnly: true,
            description:
                'The runtimes this agent has switched on and the models each one reports right now, with the '
                + 'effort levels each model takes. Read this before pinning a task or a job to a model, then pass '
                + 'the runtime as `provider` and the model `value` exactly as listed. The list is what the '
                + 'runtimes say on this machine today; never write a model name from memory.',
            shape: {},
            handler: async (input, ctx) => {
                const jobs = api(ctx);
                if (!jobs) return fail('The model list is not available here.');
                const catalogs = await jobs.listModels();
                return ok({
                    runtimes: catalogs.map(catalog => ({
                        provider: catalog.provider,
                        models: (catalog.rows || []).map(row => ({
                            value: row.value,
                            label: row.label,
                            ...(row.description ? { description: row.description } : {}),
                            efforts: Array.isArray(row.effort) ? row.effort : [],
                            ...(row.preferred ? { default: true } : {}),
                        })),
                    })),
                });
            },
        },

        {
            name: 'start_task',
            title: 'Start a background task',
            readOnly: false,
            description:
                'Start a task now, in the background, in a run of its own that keeps going after this '
                + 'conversation moves on. Use it when the user says "work on X in the background", or names '
                + 'a model or runtime to do it on ("using grok 4.6 xhigh", "with codex", "on fable"). To pin '
                + 'a model, read list_models first and pass `provider` and the model `value` exactly as it '
                + 'lists them. Write the task as a complete brief, with the goal and what a good result looks like. '
                + 'Choose the permission level with `approval` ("read-only", "always", "writes", "never", or "full"); '
                + 'without it, the run waits for the user before changing anything unless autonomous: true is passed. '
                + 'The user can change the conversation\'s permissions afterwards in its tab. The result is delivered '
                + 'to the user and is on the Runs page.',
            shape: {
                task: z.string().min(1).max(20000).describe('The brief, complete in itself.'),
                title: z.string().max(120).optional().describe('A short name for the run. Defaults to the first line of the task.'),
                provider: z.string().max(40).optional().describe('The runtime, as list_models names it, e.g. "claude-code", "grok", "codex".'),
                model: z.string().max(120).optional().describe('With provider: the model value exactly as list_models lists it. Alone: the user\'s words, matched across runtimes as a fallback. Omit for the agent\'s default.'),
                effort: z.string().max(20).optional().describe('An effort level the model offers, from list_models.'),
                approval: z.enum(['read-only', 'always', 'writes', 'never', 'full']).optional().describe(
                    'Permission level for the task conversation: "read-only" (reads only, writes refused), '
                    + '"always" (ask before every tool call), "writes" (Workspace only: reads and workspace tools run free, external writes ask), '
                    + '"never" (Yolo Mode: nothing asks, workspace fence stays on), or "full" (Full Access: nothing asks, no folder fence).',
                ),
                autonomous: z.boolean().optional().describe('Shorthand for Yolo Mode when the user said to do it without asking: nothing waits for approval. The blocked list still applies.'),
                approvals: z.enum(['read-only', 'always', 'writes', 'park', 'never', 'full', 'unrestricted']).optional().describe('Legacy policy alias; prefer `approval`.'),
                notify: z.boolean().optional().describe('Notify the user when it ends. Defaults to true.'),
                channels: z.boolean().optional().describe('Also send the result, and any approval it waits on, to the chat apps the user paired (Telegram, Discord, Slack, Matrix). When they asked to hear about it there.'),
                open: z.boolean().optional().describe('Show the run\'s conversation in a tab, so the user can watch it work.'),
                budget: z.object({
                    maxToolCalls: z.number().int().min(1).max(500).optional(),
                    maxCostUsd: z.number().min(0.01).max(100).optional(),
                    maxMinutes: z.number().int().min(1).max(600).optional(),
                }).optional().describe('Ceilings for the run.'),
            },
            handler: async (input, ctx) => {
                const jobs = api(ctx);
                if (!jobs) return fail('Background tasks are not available here.');

                const pin = await pinFrom(jobs, input);
                if (pin.error) return fail(pin.error);
                const { pinned, note = '' } = pin;

                const title = input.title || input.task.split('\n')[0].slice(0, 80);
                const result = await jobs.startTask({
                    name: title,
                    prompt: input.task,
                    ...pinned,
                    policy: { approvals: policyFor(input), budget: input.budget || {} },
                    delivery: { notify: input.notify !== false, channel: input.channels === true },
                });
                if (result.error) return fail(result.error);
                const shown = input.open && result.conversationId && typeof ctx.conversations?.open === 'function'
                    ? ctx.conversations.open({ conversationIds: [result.conversationId], focus: false })
                    : null;
                return ok({
                    started: true,
                    runId: result.runId,
                    conversationId: result.conversationId,
                    ...(shown ? { opened: Boolean(shown.opened) } : {}),
                    title,
                    runtime: pinned.provider || 'the agent\'s default',
                    model: pinned.model || 'the agent\'s default',
                    effort: pinned.effort || 'default',
                    approvals: policyFor(input),
                    ...(note ? { note } : {}),
                    hint: 'It is running in its own conversation; the user will be told when it ends, and can watch it on the Runs page.',
                });
            },
        },

        {
            name: 'list_job_templates',
            title: 'List the job templates',
            readOnly: true,
            description:
                'The ready-made jobs in the app\'s library: a daily digest of a GitHub repository\'s open issues, '
                + 'pull requests waiting on review, failed CI runs, security alerts, disk space, failed services, '
                + 'pending updates, certificate expiry, failed logins, a website-down alert, backup freshness and '
                + 'more. Each has a tested brief, a schedule and the fields it needs. When the user asks for '
                + 'something one of these covers, schedule it with schedule_job and `template` rather than '
                + 'writing the brief yourself.',
            shape: {
                query: z.string().max(80).optional().describe('Words to narrow the list, e.g. "github" or "disk".'),
            },
            handler: async (input) => {
                const library = require('../runs/job-templates');
                return ok({
                    templates: library.list({ query: input.query || '' }).map(template => ({
                        id: template.id,
                        name: template.name,
                        description: template.description,
                        schedule: template.scheduleText,
                        approvals: template.approvals,
                        needs: template.needs || '',
                        fields: template.fields.map(field => ({
                            key: field.key,
                            label: field.label,
                            type: field.type,
                            required: Boolean(field.required),
                            ...(field.default ? { default: field.default } : {}),
                            ...(field.type === 'host' ? { note: 'A host name from list_hosts, empty for every host, or "@local" for this computer.' } : {}),
                            ...(field.type === 'time' ? { note: 'HH:MM, in the timezone you pass to schedule_job.' } : {}),
                        })),
                    })),
                });
            },
        },

        {
            name: 'schedule_job',
            title: 'Schedule a job',
            readOnly: false,
            description:
                'Create a job: a task you will run on a schedule without the user present. Give it a name, '
                + 'a schedule and the prompt you should follow when it fires. Schedules: "in 20m" (once), '
                + '"every 2h", a cron expression like "0 9 * * 1" with an optional timezone, or a heartbeat '
                + '(an interval with a local probe command that runs first; you are only woken if it prints '
                + 'something or fails). The run gets the parking policy by default: anything that changes a '
                + 'system waits for the user. Say "read-only" for a job that only reports. Only schedule what '
                + 'the user asked to have done on a schedule. To use a template from list_job_templates, pass '
                + '`template` and its `values`; the schedule and prompt then come from the template unless you '
                + 'give your own.',
            shape: {
                name: z.string().min(1).max(120).optional().describe('A short name the user will see. Defaults to the template\'s name.'),
                schedule: z.string().min(1).max(200).optional().describe('"in 20m", "every 2h", a cron expression, or an ISO date. Needed unless a template is given.'),
                prompt: z.string().min(1).max(20000).optional().describe('What to do when the job fires, written as instructions to yourself. Needed unless a template is given.'),
                template: z.string().max(80).optional().describe('A template id from list_job_templates.'),
                values: z.record(z.string(), z.string()).optional().describe('With template: the answers to its fields, by key.'),
                timezone: z.string().max(80).optional().describe('IANA timezone for a cron expression, e.g. Europe/Rome.'),
                approvals: z.enum(['read-only', 'park']).optional().describe('read-only reports only; park (default) waits for the user on a change.'),
                autonomous: z.boolean().optional().describe('Only when the user said the job should act without asking: nothing waits for approval. The blocked list still applies.'),
                provider: z.string().max(40).optional().describe('The runtime, as list_models names it.'),
                model: z.string().max(120).optional().describe('With provider: the model value exactly as list_models lists it. Alone: the user\'s words, matched across runtimes as a fallback. Omit for the agent\'s default.'),
                effort: z.string().max(20).optional().describe('An effort level the model offers, from list_models.'),
                probe: z.string().max(2000).optional().describe('For a heartbeat: a local command run first. Wakes you only if it prints something or exits non-zero. Print SKIP to stay quiet.'),
                notify: z.boolean().optional().describe('Whether the user gets a notification when a run ends. Defaults to true.'),
                channels: z.boolean().optional().describe('Also send each result, and any approval a run waits on, to the chat apps the user paired (Telegram, Discord, Slack, Matrix). When they asked to hear about it there.'),
                device: z.string().max(120).optional().describe('With Acestes on several computers (list_devices): the one this job must run on, by name, or "this" for this computer. Leave it out to run on whichever is on, this one first: the job reaches every computer and runs once. Pin it only when it needs that machine (its desktop, files or network).'),
                budget: z.object({
                    maxToolCalls: z.number().int().min(1).max(500).optional(),
                    maxCostUsd: z.number().min(0.01).max(100).optional(),
                    maxMinutes: z.number().int().min(1).max(600).optional(),
                }).optional().describe('Ceilings for each run.'),
            },
            handler: async (input, ctx) => {
                const jobs = api(ctx);
                if (!jobs) return fail('Jobs are not available here.');

                // A template fills in whatever the call leaves out.
                let base = null;
                if (input.template) {
                    const library = require('../runs/job-templates');
                    const made = library.instantiate(input.template, input.values || {}, { tz: input.timezone || '', name: input.name || '' });
                    if (made.error) return fail(`${made.error} Read list_job_templates for the fields it takes.`);
                    base = made.spec;
                } else if (!input.name || !input.schedule || !input.prompt) {
                    return fail('A job needs a name, a schedule and a prompt, or a template from list_job_templates.');
                }

                let schedule = input.schedule || base?.schedule;
                if (input.schedule && input.probe) {
                    const every = /^every\s+(.+)$/i.exec(String(schedule).trim());
                    if (!every) return fail('A heartbeat needs an "every ..." schedule.');
                    schedule = { kind: 'heartbeat', every: every[1], probe: { command: input.probe } };
                } else if (input.schedule && input.timezone && !/^(in|every|at)\s/i.test(String(schedule))) {
                    schedule = { kind: 'cron', expr: schedule, tz: input.timezone };
                }
                const pin = await pinFrom(jobs, input);
                if (pin.error) return fail(pin.error);
                const { pinned } = pin;
                // A template's own approvals (most are read-only) stand unless
                // the call asks for something else.
                const approvals = base && !input.approvals && input.autonomous !== true
                    ? base.policy.approvals
                    : policyFor(input);
                const result = jobs.create({
                    name: input.name || base?.name,
                    schedule,
                    prompt: input.prompt || base?.prompt,
                    ...pinned,
                    policy: { approvals, budget: input.budget || base?.policy.budget || {} },
                    delivery: { notify: input.notify !== false, channel: input.channels === true },
                    ...(base ? { missed: base.missed, template: base.template } : {}),
                });
                if (result.error) return fail(result.error);
                let runsOn = null;
                if (input.device) {
                    runsOn = await require('../fleet').setPlacement(result.job.id, input.device);
                    if (runsOn.error) return fail(`The job was made, but ${runsOn.error} It runs on any computer; change it with update_job.`);
                }
                return ok({
                    created: true,
                    id: result.job.id,
                    name: result.job.name,
                    schedule: result.job.scheduleText,
                    nextRunAt: result.job.nextRunAt ? new Date(result.job.nextRunAt).toISOString() : null,
                    approvals: result.job.policy.approvals,
                    ...(pinned.model ? { runtime: pinned.provider, model: pinned.model, effort: pinned.effort || 'default' } : {}),
                    ...(runsOn ? { runsOn: runsOn.device } : {}),
                });
            },
        },

        {
            name: 'list_jobs',
            title: 'List jobs',
            readOnly: true,
            description: 'List the jobs in your inventory: their schedules, whether they are on, when they next run and how the last run went.',
            shape: {},
            handler: async (input, ctx) => {
                const jobs = api(ctx);
                if (!jobs) return fail('Jobs are not available here.');
                return ok({
                    jobs: jobs.list().map(job => ({
                        id: job.id,
                        name: job.name,
                        enabled: job.enabled,
                        schedule: job.scheduleText,
                        approvals: job.policy?.approvals,
                        nextRunAt: job.nextRunAt ? new Date(job.nextRunAt).toISOString() : null,
                        lastRunAt: job.lastRunAt ? new Date(job.lastRunAt).toISOString() : null,
                        lastStatus: job.lastStatus || null,
                        failures: job.failures,
                        runs: job.runCount,
                        createdBy: job.createdBy,
                        ...(() => {
                            const place = require('../fleet').placementOf(job.id);
                            return place.device ? { runsOn: place.device } : {};
                        })(),
                    })),
                });
            },
        },

        {
            name: 'update_job',
            title: 'Change a job',
            readOnly: false,
            description: 'Change a job in your inventory: switch it on or off, change its schedule or prompt, run it now, or delete it. Only on the user\'s say-so.',
            shape: {
                id: z.string().describe('The job id from list_jobs.'),
                action: z.enum(['enable', 'disable', 'run_now', 'delete', 'edit']).describe('What to do.'),
                schedule: z.string().max(200).optional().describe('For edit: a new schedule.'),
                prompt: z.string().max(20000).optional().describe('For edit: a new prompt.'),
                name: z.string().max(120).optional().describe('For edit: a new name.'),
                device: z.string().max(120).optional().describe('For edit: the computer it must run on (list_devices), "this", or "any" for whichever is on.'),
            },
            handler: async (input, ctx) => {
                const jobs = api(ctx);
                if (!jobs) return fail('Jobs are not available here.');
                let result;
                if (input.action === 'edit' && input.device !== undefined) {
                    const placed = await require('../fleet').setPlacement(input.id, input.device);
                    if (placed.error) return fail(placed.error);
                    if (input.schedule === undefined && input.prompt === undefined && input.name === undefined) {
                        return ok({ action: 'edit', id: input.id, runsOn: placed.device });
                    }
                }
                switch (input.action) {
                    case 'enable': result = jobs.update(input.id, { enabled: true }); break;
                    case 'disable': result = jobs.update(input.id, { enabled: false }); break;
                    case 'delete': result = jobs.remove(input.id); break;
                    case 'run_now': result = await jobs.runNow(input.id); break;
                    case 'edit': {
                        const patch = {};
                        if (input.schedule !== undefined) patch.schedule = input.schedule;
                        if (input.prompt !== undefined) patch.prompt = input.prompt;
                        if (input.name !== undefined) patch.name = input.name;
                        result = jobs.update(input.id, patch);
                        break;
                    }
                    default: return fail(`Unknown action "${input.action}".`);
                }
                if (result?.error) return fail(result.error);
                return ok({ action: input.action, ...(result?.job ? { job: { id: result.job.id, name: result.job.name, enabled: result.job.enabled, schedule: result.job.scheduleText } } : result) });
            },
        },
    ];
}

module.exports = { build };
