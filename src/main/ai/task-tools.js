/**
 * Board & task tools: handing work to the shared Tasks board so front
 * conversations stay fast and unblocked while subagents and specialist
 * agents execute isolated, trackable tasks.
 *
 * A task can run immediately, at a later time (`runAt`), or after upstream
 * prerequisites complete (`needs`). Workers can post concise progress updates
 * with `comment_task`, and either the user or the front agent can inspect,
 * unblock, reopen, or cancel tasks on the board.
 */

function build({ z, ok, fail }) {
    const api = (ctx) => (ctx?.tasks && typeof ctx.tasks.create === 'function' ? ctx.tasks : null);

    const APPROVAL_TO_POLICY = {
        'read-only': 'read-only',
        always: 'always',
        writes: 'park',
        park: 'park',
        never: 'never',
        full: 'unrestricted',
        unrestricted: 'unrestricted',
    };

    const approvalEnum = z.enum(['read-only', 'always', 'writes', 'never', 'full']).optional()
        .describe(
            'Permission level for the worker session: "read-only", "always", "writes" (Workspace only), '
            + '"never" (Yolo Mode), or "full" (Full Access). Defaults to parking on external writes unless autonomous is set.',
        );

    const summaryOf = (task) => ({
        id: task.id,
        title: task.title,
        status: task.status,
        agentId: task.agentId,
        ...(task.planId ? { planId: task.planId } : {}),
        ...(task.routineId ? { routineId: task.routineId } : {}),
        ...(task.needs?.length ? { needs: task.needs } : {}),
        ...(task.runAt ? { runAt: new Date(task.runAt).toISOString() } : {}),
        ...(task.blockedKind ? { blockedKind: task.blockedKind, blockedReason: task.blockedReason } : {}),
        ...(task.labels && Object.keys(task.labels).length ? { labels: task.labels } : {}),
        ...(task.conversationId ? { conversationId: task.conversationId } : {}),
        ...(task.result?.summary ? { summary: task.result.summary.slice(0, 600) } : {}),
        ...(task.result?.error ? { error: task.result.error.slice(0, 400) } : {}),
        updatedAt: new Date(task.updatedAt).toISOString(),
    });

    const policyFor = (input) => {
        if (input.approval && APPROVAL_TO_POLICY[input.approval]) return APPROVAL_TO_POLICY[input.approval];
        if (input.autonomous === true) return 'never';
        return 'park';
    };

    return [
        {
            name: 'create_task',
            title: 'Create a board task',
            readOnly: false,
            description:
                'Post a self-contained task to the Tasks board for a background worker or specialist agent '
                + 'to execute in an isolated session. Use this instead of blocking the front conversation '
                + 'for multi-step work, parallel research, specialist handoffs, or one-shot delayed work '
                + '(`runAt`: "in 20m" or ISO timestamp). Pass `needs` to make the task wait for other tasks '
                + 'to complete first. Returns immediately so you can keep talking with the user while it runs.',
            shape: {
                title: z.string().min(1).max(160).describe('Short clear title shown on the board card.'),
                brief: z.string().min(1).max(20000).describe('Complete self-contained instructions, goal, context, and what done looks like.'),
                agent: z.string().max(80).optional().describe('Agent name or id to assign this task to (from list_agents). Omit for yourself.'),
                runAt: z.string().max(120).optional().describe('Optional delayed start time: "in 20m", "in 2h", or an ISO timestamp. Omit to run now.'),
                needs: z.array(z.string().max(80)).max(20).optional().describe('Task ids that must complete before this task becomes ready.'),
                labels: z.record(z.string(), z.string()).optional().describe('Short key/value tags for routing or grouping, e.g. {"step":"review"}.'),
                provider: z.string().max(40).optional().describe('Optional runtime from list_models.'),
                model: z.string().max(160).optional().describe('Optional model value from list_models.'),
                effort: z.string().max(20).optional().describe('Optional effort level from list_models.'),
                approval: approvalEnum,
                autonomous: z.boolean().optional().describe('Set true when the user asked to run without pausing for approval.'),
                notify: z.boolean().optional().describe('Notify the user when done. Defaults to true.'),
                channels: z.boolean().optional().describe('Also deliver updates to paired chat apps (Telegram, etc.).'),
            },
            handler: async (input, ctx) => {
                const board = api(ctx);
                if (!board) return fail('The Tasks board is not available here.');
                const res = await board.create({
                    title: input.title,
                    brief: input.brief,
                    agent: input.agent || '',
                    runAt: input.runAt || null,
                    needs: input.needs || [],
                    labels: input.labels || {},
                    provider: input.provider || '',
                    model: input.model || '',
                    effort: input.effort || '',
                    policy: { approvals: policyFor(input) },
                    delivery: {
                        reportToFront: true,
                        notify: input.notify !== false,
                        channel: input.channels === true,
                    },
                });
                if (res.error) return fail(res.error);
                return ok({ created: true, task: summaryOf(res.task) });
            },
        },

        {
            name: 'create_plan',
            title: 'Create a linked task plan',
            readOnly: false,
            description:
                'Post a multi-step plan (DAG) of tasks to the Tasks board in one atomic write. '
                + 'Each task can declare a symbolic `key` and list other keys or existing task ids in `needs`. '
                + 'Independent tasks run in parallel; dependent tasks stay `waiting` until all prerequisites finish, '
                + 'then receive the prerequisite summaries automatically. Great for fan-out + synthesis or fix -> review -> deploy workflows.',
            shape: {
                tasks: z.array(z.object({
                    key: z.string().max(60).optional().describe('Symbolic key for other tasks in this plan to reference in `needs`.'),
                    title: z.string().min(1).max(160),
                    brief: z.string().min(1).max(20000),
                    agent: z.string().max(80).optional().describe('Agent name or id. Omit for yourself.'),
                    needs: z.array(z.string().max(80)).max(20).optional().describe('Keys of earlier tasks in this plan, or existing task ids.'),
                    runAt: z.string().max(120).optional(),
                    labels: z.record(z.string(), z.string()).optional(),
                    approval: approvalEnum,
                    autonomous: z.boolean().optional(),
                })).min(1).max(30),
                approval: approvalEnum,
                autonomous: z.boolean().optional(),
                notify: z.boolean().optional(),
                channels: z.boolean().optional(),
            },
            handler: async (input, ctx) => {
                const board = api(ctx);
                if (!board) return fail('The Tasks board is not available here.');
                const items = input.tasks.map(item => ({
                    key: item.key || '',
                    title: item.title,
                    brief: item.brief,
                    agent: item.agent || '',
                    needs: item.needs || [],
                    runAt: item.runAt || null,
                    labels: item.labels || {},
                    policy: { approvals: policyFor({ approval: item.approval ?? input.approval, autonomous: item.autonomous ?? input.autonomous }) },
                }));
                const res = await board.createPlan(items, {
                    policy: { approvals: policyFor(input) },
                    delivery: {
                        reportToFront: true,
                        notify: input.notify !== false,
                        channel: input.channels === true,
                    },
                });
                if (res.error) return fail(res.error);
                return ok({
                    created: true,
                    planId: res.planId,
                    count: res.tasks.length,
                    tasks: res.tasks.map(summaryOf),
                });
            },
        },

        {
            name: 'list_tasks',
            title: 'List board tasks',
            readOnly: true,
            description: 'List tasks on the Tasks board, optionally filtered by status, planId, or all agents.',
            shape: {
                status: z.enum(['waiting', 'ready', 'running', 'blocked', 'done', 'failed', 'canceled']).optional(),
                planId: z.string().max(80).optional(),
                allAgents: z.boolean().optional().describe('Include tasks across all agents. Defaults to false (this agent only).'),
                limit: z.number().int().min(1).max(100).optional(),
            },
            handler: async (input, ctx) => {
                const board = api(ctx);
                if (!board) return fail('The Tasks board is not available here.');
                const list = board.list({
                    status: input.status || null,
                    planId: input.planId || '',
                    allAgents: input.allAgents === true,
                    limit: input.limit || 50,
                });
                return ok({ count: list.length, tasks: list.map(summaryOf) });
            },
        },

        {
            name: 'read_task',
            title: 'Read a task thread',
            readOnly: true,
            description: 'Read a task\'s full brief, state, dependencies, result, and thread of progress updates and replies.',
            shape: {
                taskId: z.string().min(1).max(80).describe('The task id from create_task or list_tasks.'),
            },
            handler: async (input, ctx) => {
                const board = api(ctx);
                if (!board) return fail('The Tasks board is not available here.');
                const found = board.get(input.taskId);
                if (!found) return fail('Task not found.');
                return ok({
                    task: summaryOf(found.task),
                    brief: found.task.brief,
                    events: found.events.map(ev => ({
                        seq: ev.seq,
                        kind: ev.kind,
                        author: ev.author,
                        ...(ev.authorName ? { authorName: ev.authorName } : {}),
                        text: ev.text,
                        at: new Date(ev.at).toISOString(),
                    })),
                });
            },
        },

        {
            name: 'comment_task',
            title: 'Post update to a task',
            readOnly: false,
            description:
                'Append a concise progress milestone or reply to a task thread. '
                + 'When you are a worker executing a board task, omit `taskId` to post to your current task.',
            shape: {
                taskId: z.string().max(80).optional().describe('Task id. Omit inside a worker task to update your own task.'),
                text: z.string().min(1).max(8000).describe('Progress update or reply.'),
                kind: z.enum(['progress', 'comment']).optional(),
            },
            handler: async (input, ctx) => {
                const board = api(ctx);
                if (!board) return fail('The Tasks board is not available here.');
                const res = board.comment(input.taskId || '', input.text, { kind: input.kind || 'progress' });
                if (res.error) return fail(res.error);
                return ok({ posted: true, taskId: res.task.id, seq: res.event.seq });
            },
        },

        {
            name: 'update_task',
            title: 'Update a board task',
            readOnly: false,
            description: 'Manage a task on the board: unblock with an answer, reopen a failed/canceled task, run a waiting task now, reassign it, or cancel it.',
            shape: {
                taskId: z.string().min(1).max(80),
                action: z.enum(['unblock', 'reopen', 'run_now', 'cancel', 'reassign']),
                note: z.string().max(4000).optional().describe('Answer for unblock, reason for cancel, or note for reopen.'),
                agent: z.string().max(80).optional().describe('For reassign: target agent name or id.'),
            },
            handler: async (input, ctx) => {
                const board = api(ctx);
                if (!board) return fail('The Tasks board is not available here.');
                const res = await board.act(input.taskId, input.action, {
                    note: input.note || '',
                    agent: input.agent || '',
                });
                if (res.error) return fail(res.error);
                return ok({ action: input.action, task: summaryOf(res.task) });
            },
        },
    ];
}

module.exports = { build };
