const http = require('http');
const fs = require('fs');
const jobs = require('./jobs');
const runs = require('./index');
const tasks = require('./tasks');

/**
 * The scheduler: the loop that turns a job's time into a run.
 *
 * Lives in the main process and never in the model, as both reference
 * harnesses do it. One tick every few seconds reads the jobs whose time has
 * come and fires each through `runJob`, which the assistant core supplies:
 * it opens a conversation for the job, applies the job's policy and sends
 * the prompt. The scheduler never touches a provider itself.
 *
 * What it owns beyond the tick: the overlap rule (a job whose last run is
 * still going is skipped, not stacked), the heartbeat probe (a command run
 * first, so a quiet check costs no tokens), the event and webhook doors,
 * and delivery of a finished run's result to a notification, a webhook, a
 * file or the paired chat apps. The backoff and the ten-strikes rule are the
 * jobs module's.
 */

const TICK_MS = 5000;
const MAX_WEBHOOK_BODY = 64 * 1024;
const MAX_CONTEXT = 20000;
const MAX_CONCURRENT_TASKS = 4;

let timer = null;
let wakeTimer = null;
let dispatching = false;
let server = null;
let serverPort = 0;
let started = false;
let deps = {
    runJob: async () => ({ error: 'No runner' }),
    runTask: null,
    notifyUser: () => {},
    probe: async () => ({ success: false, message: 'No probe runner' }),
    summaryOf: () => '',
};

/* ------------------------------------------------------------------ *
 * Firing
 * ------------------------------------------------------------------ */

/** Whether the job's last run is still going. */
function busy(job) {
    if (runs.list({ status: runs.OPEN_STATUSES, limit: 500 }).some(run => run.jobId === job.id)) return true;
    try {
        return tasks.hasOpenForRoutine(job.id);
    } catch {
        return false;
    }
}

/**
 * Spawn a board task for a routine firing, claim it, and hand it to `runTask`.
 * Falls back to legacy `runJob` when no task runner is registered (e.g. unit tests).
 */
function launchForJob(job, { context = '', source = 'schedule' } = {}) {
    const cleanContext = String(context || '').slice(0, MAX_CONTEXT);
    if (typeof deps.runTask !== 'function') {
        return deps.runJob(job, { context: cleanContext, source });
    }
    return launchTaskForJob(job, cleanContext, source);
}

async function launchTaskForJob(job, cleanContext, source) {
    const brief = cleanContext
        ? `${job.prompt || 'Review the trigger below and act if needed.'}\n\nTrigger context (${source}):\n${cleanContext}`
        : (job.prompt || 'Run the scheduled check.');
    const made = tasks.create({
        agentId: job.agentId,
        routineId: job.id,
        title: job.name,
        brief,
        labels: { source, ...(job.template ? { template: job.template } : {}) },
        provider: job.provider,
        model: job.model,
        effort: job.effort,
        policy: job.policy,
        delivery: { ...job.delivery, reportToFront: true },
        createdBy: 'routine',
        authorName: job.name,
    });
    if (made.error || !made.task) return { error: made.error || 'Could not create task for schedule.' };
    const claimed = tasks.claim(made.task.id, { workerId: 'local' });
    if (!claimed) return { taskId: made.task.id };
    const startedResult = await deps.runTask(claimed, { job, context: cleanContext, source });
    if (startedResult?.error) {
        tasks.fail(claimed.id, { error: startedResult.error });
        return startedResult;
    }
    if (startedResult?.conversationId || startedResult?.runId) {
        tasks.setExecution(claimed.id, {
            conversationId: startedResult.conversationId || '',
            runId: startedResult.runId || '',
        });
    }
    return { ...startedResult, taskId: claimed.id };
}

/**
 * Fire one job.
 *
 * The job is marked fired before the run starts, so a crash in between
 * cannot fire it again on the next launch. `context` is what the door that
 * opened it has to say: the event, the webhook body, the probe's output.
 */
async function fire(job, { context = '', source = 'schedule' } = {}) {
    if (busy(job)) {
        // Skipped, and moved on: the next tick must not find it due again.
        jobs.fired(job.id);
        jobs.completed(job.id, 'skipped');
        return { skipped: true };
    }
    jobs.fired(job.id);
    try {
        const result = await launchForJob(job, { context, source });
        if (result?.error) {
            jobs.completed(job.id, 'failed');
            deps.notifyUser({ title: `${job.name} could not start`, body: result.error, jobId: job.id });
            return result;
        }
        return result;
    } catch (error) {
        jobs.completed(job.id, 'failed');
        deps.notifyUser({ title: `${job.name} could not start`, body: error.message, jobId: job.id });
        return { error: error.message };
    }
}

/**
 * A heartbeat runs its probe first and wakes the agent only if the probe
 * had something to say: a non-zero exit, or output that is not empty and
 * not the word SKIP. That is what keeps a fifteen-minute check from
 * costing tokens four times an hour.
 */
async function heartbeat(job) {
    jobs.fired(job.id);
    const probe = job.schedule.probe || {};
    let result;
    try {
        result = await deps.probe(job, probe);
    } catch (error) {
        result = { success: false, message: error.message };
    }
    const output = `${result.stdout || ''}${result.stderr ? `\n${result.stderr}` : ''}`.trim();
    const quiet = result.success && (result.exitCode === 0 || result.exitCode === undefined) && (!output || output === 'SKIP');
    if (quiet) {
        jobs.completed(job.id, 'done');
        return { skipped: true, quiet: true };
    }
    if (busy(job)) {
        jobs.completed(job.id, 'skipped');
        return { skipped: true };
    }
    const context = result.success
        ? `The probe \`${probe.command}\` exited with ${result.exitCode ?? '?'} and printed:\n\n${output.slice(0, MAX_CONTEXT)}`
        : `The probe \`${probe.command}\` could not run: ${result.message || 'unknown error'}`;
    try {
        const started = await launchForJob(job, { context, source: 'heartbeat' });
        if (started?.error) jobs.completed(job.id, 'failed');
        return started;
    } catch (error) {
        jobs.completed(job.id, 'failed');
        return { error: error.message };
    }
}

/**
 * Jobs waiting on the gate: whether this computer, of the user's several,
 * is the one to run them this time (see src/main/fleet). Held here so the
 * next tick does not ask again while the answer is coming.
 */
const gating = new Set();

async function runDue(job) {
    try {
        if (job.schedule.kind === 'heartbeat') await heartbeat(job);
        else await fire(job);
    } catch (error) {
        console.error(`Job ${job.name} failed to fire:`, error.message);
    }
}

/**
 * Dispatch ready board tasks up to MAX_CONCURRENT_TASKS.
 * Expires stale leases and promotes waiting tasks whose runAt or dependencies are met.
 */
async function dispatchTasks() {
    if (typeof deps.runTask !== 'function' || dispatching) return;
    dispatching = true;
    try {
        tasks.expireStaleLeases();
        tasks.promoteReady();
        const slots = Math.max(0, MAX_CONCURRENT_TASKS - tasks.countRunning());
        if (slots <= 0) return;
        const claimed = tasks.claimNext({ workerId: 'local', limit: slots });
        for (const task of claimed) {
            Promise.resolve()
                .then(() => deps.runTask(task, { source: task.routineId ? 'schedule' : 'board' }))
                .then((startedResult) => {
                    if (startedResult?.error) {
                        tasks.fail(task.id, { error: startedResult.error });
                        if (task.delivery?.notify !== false) {
                            deps.notifyUser({ title: `${task.title} could not start`, body: startedResult.error });
                        }
                        return;
                    }
                    if (startedResult?.conversationId || startedResult?.runId) {
                        tasks.setExecution(task.id, {
                            conversationId: startedResult.conversationId || '',
                            runId: startedResult.runId || '',
                        });
                    }
                })
                .catch((error) => {
                    tasks.fail(task.id, { error: error.message });
                });
        }
    } catch (error) {
        console.error('Task dispatcher error:', error.message);
    } finally {
        dispatching = false;
    }
}

/** Wake the task dispatcher right away when a task becomes ready or unblocked. */
function wake() {
    if (!started || typeof deps.runTask !== 'function') return;
    if (wakeTimer) return;
    wakeTimer = setTimeout(() => {
        wakeTimer = null;
        dispatchTasks().catch(() => {});
    }, 25);
}

async function tick() {
    let due;
    try {
        due = jobs.due();
    } catch (error) {
        console.error('The scheduler could not read its jobs:', error.message);
        due = [];
    }
    for (const job of due) {
        if (gating.has(job.id)) continue;
        if (typeof deps.gate !== 'function') {
            try {
                if (job.schedule.kind === 'heartbeat') await heartbeat(job);
                else await fire(job);
            } catch (error) {
                console.error(`Job ${job.name} failed to fire:`, error.message);
            }
            continue;
        }
        // Asked beside the loop: the answer can take a little while (the
        // preferred computer gets the first go), and other jobs are due too.
        gating.add(job.id);
        Promise.resolve()
            .then(() => deps.gate(job, { source: 'schedule' }))
            .then((verdict) => {
                if (verdict === false) jobs.passed(job.id);
                else return runDue(job);
                return undefined;
            })
            .catch((error) => {
                console.error(`Job ${job.name} could not be placed:`, error.message);
                return runDue(job);
            })
            .finally(() => gating.delete(job.id));
    }
    await dispatchTasks();
    syncWebhookServer();
}

/* ------------------------------------------------------------------ *
 * Doors: events and webhooks
 * ------------------------------------------------------------------ */

/** Something happened in the app that a job may be waiting for. */
function event(name, { hostId = '', detail = '' } = {}) {
    if (!started) return;
    for (const job of jobs.listeners(name, hostId)) {
        const go = () => fire(job, { context: detail, source: `event:${name}` });
        if (typeof deps.gate !== 'function') {
            go().catch(() => {});
            continue;
        }
        // Several computers can see the same host go down: one of them acts.
        Promise.resolve(deps.gate(job, { source: 'event', event: name, hostId }))
            .then(verdict => (verdict === false ? undefined : go()))
            .catch(() => go().catch(() => {}));
    }
}

function webhookUrl(job) {
    if (!server || !serverPort || job.schedule.kind !== 'webhook') return '';
    return `http://127.0.0.1:${serverPort}/jobs/${job.id}`;
}

function readBody(request) {
    return new Promise((resolve) => {
        let body = '';
        let over = false;
        request.on('data', (chunk) => {
            if (over) return;
            body += chunk.toString('utf8');
            if (body.length > MAX_WEBHOOK_BODY) {
                over = true;
                body = body.slice(0, MAX_WEBHOOK_BODY);
            }
        });
        request.on('end', () => resolve(body));
        request.on('error', () => resolve(body));
    });
}

function handleRequest(request, response) {
    const found = /^\/jobs\/([A-Za-z0-9_-]+)$/.exec(request.url || '');
    if (!found || request.method !== 'POST') {
        response.writeHead(404).end();
        return;
    }
    const auth = String(request.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : String(request.headers['x-token'] || '');
    const job = jobs.byToken(found[1], token);
    if (!job) {
        response.writeHead(401).end();
        return;
    }
    readBody(request).then((body) => {
        fire(job, { context: body, source: 'webhook' }).then((result) => {
            response.setHeader('Content-Type', 'application/json');
            response.writeHead(result?.error ? 500 : 202);
            response.end(JSON.stringify(result?.error ? { error: result.error } : { accepted: true, runId: result?.runId || '' }));
        });
    });
}

/** Up while any enabled webhook job exists, and only then. */
function syncWebhookServer() {
    let wanted = false;
    try {
        wanted = jobs.list({ enabled: true }).some(job => job.schedule.kind === 'webhook');
    } catch {
        wanted = false;
    }
    if (wanted && !server) {
        server = http.createServer(handleRequest);
        server.on('error', (error) => console.error('Webhook server:', error.message));
        server.listen(0, '127.0.0.1', () => {
            serverPort = server.address().port;
            // The URL just came into existence; the Jobs page shows it.
            deps.jobsNotifier?.('jobs-changed', { webhook: true });
        });
    } else if (!wanted && server) {
        try { server.close(); } catch { /* already closed */ }
        server = null;
        serverPort = 0;
    }
}

/* ------------------------------------------------------------------ *
 * Delivery
 * ------------------------------------------------------------------ */

function deliver(job, run) {
    const status = run.status;
    const summary = run.result?.summary || run.result?.reason || '';
    const delivery = job.delivery || {};

    if (delivery.notify !== false) {
        const title = status === 'done' ? `${job.name} finished` : `${job.name} ${status}`;
        deps.notifyUser({ title, body: summary.slice(0, 300) || 'See the Runs page.', jobId: job.id, runId: run.id });
    }

    if (delivery.webhook) {
        const payload = JSON.stringify({
            job: { id: job.id, name: job.name, agentId: job.agentId },
            run: { id: run.id, status, startedAt: run.startedAt, endedAt: run.endedAt, costUsd: run.costUsd, toolCalls: run.toolCalls },
            summary,
        });
        fetch(delivery.webhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            signal: AbortSignal.timeout(15000),
        }).catch((error) => {
            console.error(`Delivery to ${delivery.webhook} failed:`, error.message);
            runs.beginStep(run.id, { kind: 'delivery', name: 'webhook', input: delivery.webhook });
            const step = runs.openStep(run.id, 'delivery', 'webhook');
            if (step) runs.endStep(run.id, step.seq, { status: 'failed', output: error.message });
        });
    }

    if (delivery.channel) {
        try {
            deps.deliverToChannel?.(job, run);
        } catch (error) {
            console.error(`Delivery of ${job.name} to the chat apps failed:`, error.message);
        }
    }

    if (delivery.file) {
        const line = [
            `## ${job.name} · ${new Date(run.endedAt || Date.now()).toISOString()} · ${status}`,
            '',
            summary || '(no summary)',
            '',
        ].join('\n');
        try {
            fs.appendFileSync(delivery.file, `${line}\n`, 'utf8');
        } catch (error) {
            console.error(`Delivery to ${delivery.file} failed:`, error.message);
        }
    }
}

/** A run that belongs to a job has ended; the job hears about it. */
function runEnded(run) {
    if (!run?.jobId) return;
    const job = jobs.get(run.jobId);
    if (!job) return;
    const outcome = jobs.completed(job.id, run.status === 'cancelled' ? 'cancelled' : run.status);
    deliver(job, run);
    if (outcome.disabled && job.schedule.kind !== 'at') {
        deps.notifyUser({
            title: `${job.name} was switched off`,
            body: `It failed ${jobs.MAX_FAILURES} times in a row. Fix it and switch it back on from the Schedules page.`,
            jobId: job.id,
        });
    }
    syncWebhookServer();
}

/* ------------------------------------------------------------------ *
 * Lifecycle
 * ------------------------------------------------------------------ */

/**
 * Start the loop.
 *
 *   runJob      (job, { context, source }) => { runId } | { error }
 *   probe       (job, probe) => { success, exitCode, stdout, stderr }
 *   notifyUser  ({ title, body, jobId, runId }) => void
 *   resumeRun   (run) => void, for runs re-queued on launch
 *   deliverToChannel (job, run) => void, for a job sent to the paired chat apps
 */
function start(options = {}) {
    deps = { ...deps, ...options };
    if (started) return;
    started = true;

    runs.onEnded(runEnded);
    tasks.setOnReady(() => wake());

    // Runs a job left open when the app last closed: re-queued by the run
    // log's recovery, and handed back to the runner here, one by one.
    if (typeof deps.resumeRun === 'function') {
        for (const run of runs.list({ status: 'queued', limit: 100 })) {
            if (!run.jobId) continue;
            Promise.resolve(deps.resumeRun(run)).catch((error) => {
                console.error(`Could not resume run ${run.id}:`, error.message);
            });
        }
    }

    const caught = jobs.reconcile();
    if (caught.length) console.log(`Scheduler: ${caught.length} job(s) will catch up on a missed run.`);

    syncWebhookServer();
    timer = setInterval(() => { tick().catch(() => {}); }, TICK_MS);
    tick().catch(() => {});
}

function stop() {
    if (timer) clearInterval(timer);
    if (wakeTimer) clearTimeout(wakeTimer);
    timer = null;
    wakeTimer = null;
    started = false;
    tasks.setOnReady(null);
    if (server) {
        try { server.close(); } catch { /* already closed */ }
        server = null;
        serverPort = 0;
    }
}

/** Whether the app has a reason to stay up with no window: an enabled job or open task. */
function keepAlive() {
    try {
        if (jobs.list({ enabled: true }).length > 0) return true;
        return tasks.list({ status: tasks.OPEN_STATUSES, limit: 1 }).length > 0;
    } catch {
        return false;
    }
}

/** Fire a job now, from the page or the agent. */
function runNow(jobId) {
    const job = jobs.get(jobId);
    if (!job) return Promise.resolve({ error: 'No such job.' });
    return job.schedule.kind === 'heartbeat' ? heartbeat(job) : fire(job, { source: 'manual' });
}

module.exports = { start, stop, tick, wake, dispatchTasks, event, runNow, keepAlive, webhookUrl, _test: { fire, heartbeat, deliver, runEnded, busy } };
