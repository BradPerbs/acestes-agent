const database = require('./db');
const jobs = require('./jobs');

/**
 * Tasks Board: durable, thread-backed work items for agents and subagents.
 *
 * A task is a concrete unit of work on the board: immediate, delayed (runAt),
 * dependent on upstream tasks (needs), or spawned by a repeating routine
 * (routineId). Each task keeps a durable thread of events (brief, progress
 * milestones, human replies/approvals, final outcome) and moves through:
 *
 *   waiting   -> has unmet dependencies or a future runAt
 *   ready     -> available for a worker to claim
 *   running   -> claimed by a worker with an epoch-fenced lease
 *   blocked   -> paused waiting on a person (approval or question)
 *   done      -> completed cleanly
 *   failed    -> stopped on an error (reopenable)
 *   canceled  -> called off (reopenable)
 */

const STATUSES = new Set(['waiting', 'ready', 'running', 'blocked', 'done', 'failed', 'canceled']);
const OPEN_STATUSES = ['waiting', 'ready', 'running', 'blocked'];
const TERMINAL_STATUSES = new Set(['done', 'failed', 'canceled']);
const BLOCKED_KINDS = new Set(['', 'needs_input', 'awaiting_approval']);
const EVENT_KINDS = new Set([
    'created',
    'status',
    'progress',
    'comment',
    'blocked',
    'unblocked',
    'completed',
    'failed',
    'canceled',
]);

const DEFAULT_LEASE_MS = 15 * 60 * 1000;
const MAX_TITLE = 160;
const MAX_BRIEF = 20000;
const MAX_EVENT_TEXT = 12000;
const MAX_PLAN_ITEMS = 50;

let notify = () => {};
let onReadyHook = () => {};
let counter = 0;

function setNotifier(fn) {
    notify = fn || (() => {});
}

function setOnReady(fn) {
    onReadyHook = fn || (() => {});
}

function nextId(prefix = 'task') {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

const json = (value, fallback = {}) => JSON.stringify(value ?? fallback);
const parse = (text, fallback = {}) => {
    try {
        return text ? JSON.parse(text) : fallback;
    } catch {
        return fallback;
    }
};
const clean = (value, max = MAX_TITLE) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function normalizeLabels(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        const key = clean(k, 40).replace(/[^a-zA-Z0-9._-]/g, '');
        if (!key || key.startsWith('board.')) continue;
        const val = clean(v, 80);
        if (val) out[key] = val;
        if (Object.keys(out).length >= 16) break;
    }
    return out;
}

function normalizeNeeds(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    for (const entry of raw) {
        const id = clean(entry, 80);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push(id);
    }
    return out;
}

function normalizeDelivery(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const webhook = clean(source.webhook, 500);
    return {
        reportToFront: source.reportToFront === undefined ? true : Boolean(source.reportToFront),
        notify: source.notify === undefined ? true : Boolean(source.notify),
        webhook: /^https?:\/\//i.test(webhook) ? webhook : '',
        file: clean(source.file, 1000),
        channel: Boolean(source.channel),
    };
}

function normalizePolicy(raw) {
    const runs = require('./index');
    const policy = runs.normalizePolicy(raw);
    if (policy.approvals === 'inherit') policy.approvals = 'park';
    return policy;
}

/**
 * Parse a one-shot runAt time: epoch ms, "in 20m", "at 2026-12-16T09:00",
 * or an ISO date string. Empty/null returns `{ runAt: null }`.
 */
function parseRunAt(input, now = Date.now()) {
    if (input === null || input === undefined || input === '') return { runAt: null };
    if (typeof input === 'number') {
        if (!Number.isFinite(input) || input <= 0) return { error: 'Invalid runAt timestamp.' };
        return { runAt: Math.round(input) };
    }
    const text = String(input).trim();
    if (!text || /^now$/i.test(text)) return { runAt: null };
    const relative = /^in\s+(.+)$/i.exec(text);
    if (relative) {
        const ms = jobs.spanMs(relative[1]);
        if (!ms) return { error: `Could not read "${relative[1]}" as a delay. Try "in 20m" or "in 2h".` };
        return { runAt: now + ms };
    }
    const at = /^at\s+(.+)$/i.exec(text);
    const candidate = at ? at[1].trim() : text;
    const stamp = Date.parse(candidate);
    if (!Number.isFinite(stamp)) {
        return { error: `Could not read "${text}" as a date or delay. Use "in 20m" or an ISO date.` };
    }
    return { runAt: stamp };
}

function rowToTask(row) {
    if (!row) return null;
    return {
        id: row.id,
        agentId: row.agent_id,
        planId: row.plan_id || '',
        routineId: row.routine_id || '',
        originConversationId: row.origin_conversation_id || '',
        conversationId: row.conversation_id || '',
        runId: row.run_id || '',
        title: row.title,
        brief: row.brief,
        labels: parse(row.labels, {}),
        status: row.status,
        blockedKind: row.blocked_kind || '',
        blockedReason: row.blocked_reason || '',
        needs: parse(row.needs, []),
        runAt: row.run_at ?? null,
        claimEpoch: row.claim_epoch || 0,
        claimedBy: row.claimed_by || '',
        leaseExpiresAt: row.lease_expires_at ?? null,
        provider: row.provider || '',
        model: row.model || '',
        effort: row.effort || '',
        policy: parse(row.policy, {}),
        delivery: parse(row.delivery, {}),
        result: parse(row.result, {}),
        createdBy: row.created_by || 'user',
        depth: row.depth || 0,
        createdAt: row.created_at,
        startedAt: row.started_at ?? null,
        endedAt: row.ended_at ?? null,
        updatedAt: row.updated_at,
    };
}

function rowToEvent(row) {
    return {
        taskId: row.task_id,
        seq: row.seq,
        kind: row.kind,
        author: row.author,
        authorName: row.author_name || '',
        text: row.text || '',
        meta: parse(row.meta, {}),
        at: row.at,
    };
}

function get(taskId) {
    if (!taskId) return null;
    const db = database.open();
    return rowToTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId));
}

function events(taskId, { limit = 200 } = {}) {
    if (!taskId) return [];
    const db = database.open();
    return db.prepare('SELECT * FROM task_events WHERE task_id = ? ORDER BY seq ASC LIMIT ?')
        .all(taskId, Math.max(1, Math.min(limit, 500)))
        .map(rowToEvent);
}

function getWithEvents(taskId) {
    const task = get(taskId);
    if (!task) return null;
    return { task, events: events(taskId) };
}

function byConversation(conversationId) {
    if (!conversationId) return null;
    const db = database.open();
    return rowToTask(db.prepare('SELECT * FROM tasks WHERE conversation_id = ? ORDER BY updated_at DESC LIMIT 1').get(conversationId));
}

function byRun(runId) {
    if (!runId) return null;
    const db = database.open();
    return rowToTask(db.prepare('SELECT * FROM tasks WHERE run_id = ? ORDER BY updated_at DESC LIMIT 1').get(runId));
}

function byPlan(planId) {
    if (!planId) return [];
    const db = database.open();
    return db.prepare('SELECT * FROM tasks WHERE plan_id = ? ORDER BY created_at ASC').all(planId).map(rowToTask);
}

function hasOpenForRoutine(routineId) {
    if (!routineId) return false;
    const db = database.open();
    const placeholders = OPEN_STATUSES.map(() => '?').join(', ');
    const row = db.prepare(`SELECT id FROM tasks WHERE routine_id = ? AND status IN (${placeholders}) LIMIT 1`)
        .get(routineId, ...OPEN_STATUSES);
    return Boolean(row);
}

function list({ agentId = '', status = null, planId = '', routineId = '', limit = 200 } = {}) {
    const db = database.open();
    const where = [];
    const values = [];
    if (agentId) {
        where.push('agent_id = ?');
        values.push(agentId);
    }
    if (planId) {
        where.push('plan_id = ?');
        values.push(planId);
    }
    if (routineId) {
        where.push('routine_id = ?');
        values.push(routineId);
    }
    if (Array.isArray(status) && status.length > 0) {
        const cleanStatuses = status.filter(s => STATUSES.has(s));
        if (cleanStatuses.length > 0) {
            where.push(`status IN (${cleanStatuses.map(() => '?').join(', ')})`);
            values.push(...cleanStatuses);
        }
    } else if (typeof status === 'string' && STATUSES.has(status)) {
        where.push('status = ?');
        values.push(status);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const cap = Math.max(1, Math.min(Number(limit) || 200, 500));
    values.push(cap);
    return db.prepare(`SELECT * FROM tasks ${clause} ORDER BY updated_at DESC LIMIT ?`).all(...values).map(rowToTask);
}

function appendEvent(db, taskId, { kind = 'comment', author = 'system', authorName = '', text = '', meta = {}, at = Date.now() }) {
    const last = db.prepare('SELECT MAX(seq) AS seq FROM task_events WHERE task_id = ?').get(taskId);
    const seq = (last?.seq || 0) + 1;
    const safeKind = EVENT_KINDS.has(kind) ? kind : 'comment';
    const safeAuthor = ['user', 'agent', 'system'].includes(author) ? author : 'system';
    const safeText = String(text || '').slice(0, MAX_EVENT_TEXT);
    db.prepare(`
        INSERT INTO task_events (task_id, seq, kind, author, author_name, text, meta, at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(taskId, seq, safeKind, safeAuthor, clean(authorName, 80), safeText, json(meta), at);
    return {
        taskId,
        seq,
        kind: safeKind,
        author: safeAuthor,
        authorName: clean(authorName, 80),
        text: safeText,
        meta: meta || {},
        at,
    };
}

function postEvent(taskId, payload = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    const db = database.open();
    const now = payload.at || Date.now();
    const event = appendEvent(db, taskId, { ...payload, at: now });
    db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(now, taskId);
    const updated = get(taskId);
    notify('tasks-changed', { taskId, agentId: updated.agentId, kind: event.kind });
    return { task: updated, event };
}

function unmetNeeds(db, needs) {
    if (!needs || needs.length === 0) return [];
    const missing = [];
    const stmt = db.prepare('SELECT status FROM tasks WHERE id = ?');
    for (const depId of needs) {
        const row = stmt.get(depId);
        if (!row || row.status !== 'done') missing.push(depId);
    }
    return missing;
}

function initialStatus(db, needs, runAt, now) {
    if (runAt && runAt > now) return 'waiting';
    if (unmetNeeds(db, needs).length > 0) return 'waiting';
    return 'ready';
}

function emitReadyIfNeeded(task) {
    if (task && task.status === 'ready') {
        try { onReadyHook(task); } catch { /* dispatcher will catch on tick */ }
    }
}

function create(raw = {}, now = Date.now()) {
    const agentId = clean(raw.agentId, 80);
    if (!agentId) return { error: 'A task belongs to an agent.' };
    const brief = String(raw.brief ?? raw.prompt ?? '').trim().slice(0, MAX_BRIEF);
    const fallbackTitle = brief ? brief.split('\n')[0].slice(0, 90) : '';
    const title = clean(raw.title || raw.name || fallbackTitle, MAX_TITLE);
    if (!title) return { error: 'A task needs a title or brief.' };

    const parsedRunAt = parseRunAt(raw.runAt, now);
    if (parsedRunAt.error) return { error: parsedRunAt.error };

    const needs = normalizeNeeds(raw.needs);
    const db = database.open();
    for (const depId of needs) {
        if (!db.prepare('SELECT id FROM tasks WHERE id = ?').get(depId)) {
            return { error: `Prerequisite task "${depId}" does not exist.` };
        }
    }

    const id = nextId('task');
    const status = initialStatus(db, needs, parsedRunAt.runAt, now);
    const task = {
        id,
        agentId,
        planId: clean(raw.planId, 80),
        routineId: clean(raw.routineId, 80),
        originConversationId: clean(raw.originConversationId, 80),
        title,
        brief: brief || title,
        labels: normalizeLabels(raw.labels),
        status,
        needs,
        runAt: parsedRunAt.runAt,
        provider: clean(raw.provider, 40),
        model: clean(raw.model, 160),
        effort: clean(raw.effort, 20),
        policy: normalizePolicy(raw.policy),
        delivery: normalizeDelivery(raw.delivery),
        createdBy: ['user', 'agent', 'routine'].includes(raw.createdBy) ? raw.createdBy : 'user',
        depth: Math.max(0, Math.min(2, Number(raw.depth) || 0)),
    };

    db.prepare(`
        INSERT INTO tasks (
            id, agent_id, plan_id, routine_id, origin_conversation_id, title, brief, labels,
            status, needs, run_at, provider, model, effort, policy, delivery, created_by, depth,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        task.id, task.agentId, task.planId, task.routineId, task.originConversationId,
        task.title, task.brief, json(task.labels), task.status, json(task.needs, []),
        task.runAt, task.provider, task.model, task.effort, json(task.policy), json(task.delivery),
        task.createdBy, task.depth, now, now,
    );

    appendEvent(db, task.id, {
        kind: 'created',
        author: task.createdBy === 'routine' ? 'system' : task.createdBy,
        authorName: clean(raw.authorName || (task.createdBy === 'routine' ? 'Schedule' : ''), 80),
        text: task.brief,
        meta: {
            ...(task.runAt ? { runAt: task.runAt } : {}),
            ...(task.needs.length ? { needs: task.needs } : {}),
            ...(task.routineId ? { routineId: task.routineId } : {}),
        },
        at: now,
    });

    const saved = get(task.id);
    notify('tasks-changed', { taskId: saved.id, agentId: saved.agentId, status: saved.status });
    emitReadyIfNeeded(saved);
    return { task: saved };
}

/**
 * Create a linked plan of tasks with symbolic `key` references in `needs`.
 * Validates every key and checks for cycles before writing anything.
 */
function createPlan(items = [], common = {}, now = Date.now()) {
    if (!Array.isArray(items) || items.length === 0) return { error: 'A plan needs at least one task.' };
    if (items.length > MAX_PLAN_ITEMS) return { error: `A plan can have at most ${MAX_PLAN_ITEMS} tasks.` };

    const planId = clean(common.planId, 80) || nextId('plan');
    const keyToId = new Map();
    const prepared = [];

    for (let index = 0; index < items.length; index += 1) {
        const raw = items[index] || {};
        const key = clean(raw.key, 60);
        if (key && keyToId.has(key)) return { error: `Duplicate plan key "${key}".` };
        const id = nextId('task');
        if (key) keyToId.set(key, id);

        const agentId = clean(raw.agentId || common.agentId, 80);
        if (!agentId) return { error: `Task #${index + 1} needs an agent.` };
        const brief = String(raw.brief ?? raw.prompt ?? '').trim().slice(0, MAX_BRIEF);
        const title = clean(raw.title || raw.name || brief.split('\n')[0].slice(0, 90), MAX_TITLE);
        if (!title) return { error: `Task #${index + 1} needs a title or brief.` };

        const parsedRunAt = parseRunAt(raw.runAt ?? common.runAt, now);
        if (parsedRunAt.error) return { error: `Task "${title}": ${parsedRunAt.error}` };

        prepared.push({
            id,
            key,
            rawNeeds: Array.isArray(raw.needs) ? raw.needs : [],
            agentId,
            title,
            brief: brief || title,
            labels: normalizeLabels({ ...(common.labels || {}), ...(raw.labels || {}) }),
            runAt: parsedRunAt.runAt,
            provider: clean(raw.provider ?? common.provider, 40),
            model: clean(raw.model ?? common.model, 160),
            effort: clean(raw.effort ?? common.effort, 20),
            policy: normalizePolicy(raw.policy || common.policy),
            delivery: normalizeDelivery(raw.delivery || common.delivery),
        });
    }

    const db = database.open();
    const idSet = new Set(prepared.map(entry => entry.id));

    for (const item of prepared) {
        const resolved = [];
        for (const dep of item.rawNeeds) {
            const ref = typeof dep === 'object' && dep ? (dep.key || dep.id || '') : dep;
            const refText = clean(ref, 80);
            if (!refText) continue;
            if (keyToId.has(refText)) {
                resolved.push(keyToId.get(refText));
            } else if (idSet.has(refText) || db.prepare('SELECT id FROM tasks WHERE id = ?').get(refText)) {
                resolved.push(refText);
            } else {
                return { error: `Task "${item.title}" references unknown prerequisite "${refText}".` };
            }
        }
        item.needs = [...new Set(resolved)];
        if (item.needs.includes(item.id)) return { error: `Task "${item.title}" cannot depend on itself.` };
    }

    // Cycle detection across tasks inside this plan.
    const byId = new Map(prepared.map(entry => [entry.id, entry]));
    const visitState = new Map();
    const hasCycle = (id) => {
        const state = visitState.get(id);
        if (state === 1) return true;
        if (state === 2) return false;
        visitState.set(id, 1);
        const node = byId.get(id);
        if (node) {
            for (const dep of node.needs) {
                if (byId.has(dep) && hasCycle(dep)) return true;
            }
        }
        visitState.set(id, 2);
        return false;
    };
    for (const item of prepared) {
        if (hasCycle(item.id)) return { error: 'The task plan contains a dependency cycle.' };
    }

    const createdBy = ['user', 'agent', 'routine'].includes(common.createdBy) ? common.createdBy : 'agent';
    const originConversationId = clean(common.originConversationId, 80);
    const depth = Math.max(0, Math.min(2, Number(common.depth) || 0));

    db.exec('BEGIN');
    try {
        for (const item of prepared) {
            const status = initialStatus(db, item.needs, item.runAt, now);
            db.prepare(`
                INSERT INTO tasks (
                    id, agent_id, plan_id, routine_id, origin_conversation_id, title, brief, labels,
                    status, needs, run_at, provider, model, effort, policy, delivery, created_by, depth,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                item.id, item.agentId, planId, '', originConversationId,
                item.title, item.brief, json(item.labels), status, json(item.needs, []),
                item.runAt, item.provider, item.model, item.effort, json(item.policy), json(item.delivery),
                createdBy, depth, now, now,
            );
            appendEvent(db, item.id, {
                kind: 'created',
                author: createdBy === 'routine' ? 'system' : createdBy,
                authorName: clean(common.authorName || '', 80),
                text: item.brief,
                meta: {
                    planId,
                    ...(item.key ? { key: item.key } : {}),
                    ...(item.needs.length ? { needs: item.needs } : {}),
                    ...(item.runAt ? { runAt: item.runAt } : {}),
                },
                at: now,
            });
        }
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        return { error: error.message };
    }

    const saved = prepared.map(entry => get(entry.id));
    notify('tasks-changed', { planId, agentId: common.agentId || '', count: saved.length });
    for (const entry of saved) emitReadyIfNeeded(entry);
    return { planId, tasks: saved };
}

function update(taskId, patch = {}, now = Date.now()) {
    const existing = get(taskId);
    if (!existing) return { error: 'No such task.' };
    const next = { ...existing };
    if (patch.agentId !== undefined) {
        const agentId = clean(patch.agentId, 80);
        if (!agentId) return { error: 'A task belongs to an agent.' };
        next.agentId = agentId;
    }
    if (patch.title !== undefined) {
        const title = clean(patch.title, MAX_TITLE);
        if (!title) return { error: 'A task needs a title.' };
        next.title = title;
    }
    if (patch.brief !== undefined) next.brief = String(patch.brief || '').trim().slice(0, MAX_BRIEF);
    if (patch.labels !== undefined) next.labels = normalizeLabels(patch.labels);
    if (patch.provider !== undefined) next.provider = clean(patch.provider, 40);
    if (patch.model !== undefined) next.model = clean(patch.model, 160);
    if (patch.effort !== undefined) next.effort = clean(patch.effort, 20);
    if (patch.policy !== undefined) next.policy = normalizePolicy(patch.policy);
    if (patch.delivery !== undefined) next.delivery = normalizeDelivery({ ...existing.delivery, ...patch.delivery });
    if (patch.runAt !== undefined) {
        const parsed = parseRunAt(patch.runAt, now);
        if (parsed.error) return { error: parsed.error };
        next.runAt = parsed.runAt;
    }
    const db = database.open();
    if (patch.needs !== undefined) {
        const needs = normalizeNeeds(patch.needs).filter(id => id !== taskId);
        for (const depId of needs) {
            if (!db.prepare('SELECT id FROM tasks WHERE id = ?').get(depId)) {
                return { error: `Prerequisite task "${depId}" does not exist.` };
            }
        }
        next.needs = needs;
    }
    if (next.status === 'waiting' || next.status === 'ready') {
        next.status = initialStatus(db, next.needs, next.runAt, now);
    }

    db.prepare(`
        UPDATE tasks SET
            agent_id = ?, title = ?, brief = ?, labels = ?, needs = ?, run_at = ?, status = ?,
            provider = ?, model = ?, effort = ?, policy = ?, delivery = ?, updated_at = ?
        WHERE id = ?
    `).run(
        next.agentId, next.title, next.brief, json(next.labels), json(next.needs, []), next.runAt,
        next.status, next.provider, next.model, next.effort, json(next.policy), json(next.delivery),
        now, taskId,
    );
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: saved.status });
    emitReadyIfNeeded(saved);
    return { task: saved };
}

/** Promote waiting tasks whose runAt has arrived and all dependencies are done. */
function promoteReady(now = Date.now()) {
    const db = database.open();
    const waiting = db.prepare("SELECT * FROM tasks WHERE status = 'waiting'").all().map(rowToTask);
    const promoted = [];
    for (const task of waiting) {
        if (task.runAt && task.runAt > now) continue;
        if (unmetNeeds(db, task.needs).length > 0) continue;
        db.prepare("UPDATE tasks SET status = 'ready', updated_at = ? WHERE id = ? AND status = 'waiting'")
            .run(now, task.id);
        const saved = get(task.id);
        if (saved && saved.status === 'ready') {
            promoted.push(saved);
            notify('tasks-changed', { taskId: saved.id, agentId: saved.agentId, status: 'ready' });
        }
    }
    return promoted;
}

/** Run a waiting task immediately, clearing its future runAt (unless blocked by unmet deps). */
function runNow(taskId, { force = false, now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    if (task.status === 'running') return { task };
    const db = database.open();
    if (!force && unmetNeeds(db, task.needs).length > 0) {
        return { error: 'This task is still waiting on prerequisite tasks to complete.' };
    }
    db.prepare(`
        UPDATE tasks SET status = 'ready', run_at = NULL, blocked_kind = '', blocked_reason = '',
                         ended_at = NULL, updated_at = ?
        WHERE id = ?
    `).run(now, taskId);
    appendEvent(db, taskId, { kind: 'status', author: 'user', text: 'Queued to run now.', at: now });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'ready' });
    emitReadyIfNeeded(saved);
    return { task: saved };
}

/** Atomically claim one ready task with an epoch-fenced lease. */
function claim(taskId, { workerId = 'local', leaseMs = DEFAULT_LEASE_MS, now = Date.now() } = {}) {
    const db = database.open();
    const leaseUntil = now + Math.max(30000, leaseMs);
    const res = db.prepare(`
        UPDATE tasks
        SET status = 'running',
            claim_epoch = claim_epoch + 1,
            claimed_by = ?,
            lease_expires_at = ?,
            started_at = COALESCE(started_at, ?),
            blocked_kind = '',
            blocked_reason = '',
            updated_at = ?
        WHERE id = ? AND status = 'ready'
    `).run(clean(workerId, 80), leaseUntil, now, now, taskId);
    if (!res.changes) return null;
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'running' });
    return saved;
}

/** Claim up to `limit` oldest ready tasks. */
function claimNext({ workerId = 'local', leaseMs = DEFAULT_LEASE_MS, limit = 1, now = Date.now() } = {}) {
    const db = database.open();
    const candidates = db.prepare("SELECT id FROM tasks WHERE status = 'ready' ORDER BY created_at ASC LIMIT ?")
        .all(Math.max(1, limit * 2));
    const claimed = [];
    for (const row of candidates) {
        if (claimed.length >= limit) break;
        const got = claim(row.id, { workerId, leaseMs, now });
        if (got) claimed.push(got);
    }
    return claimed;
}

function renewLease(taskId, epoch, leaseMs = DEFAULT_LEASE_MS, now = Date.now()) {
    const db = database.open();
    const res = db.prepare(`
        UPDATE tasks SET lease_expires_at = ?, updated_at = ?
        WHERE id = ? AND status = 'running' AND claim_epoch = ?
    `).run(now + Math.max(30000, leaseMs), now, taskId, epoch);
    return Boolean(res.changes);
}

/** Release expired running leases back to failed/ready so crashes never leave zombie tasks. */
function expireStaleLeases(now = Date.now()) {
    const db = database.open();
    const stale = db.prepare(
        "SELECT * FROM tasks WHERE status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?",
    ).all(now).map(rowToTask);
    const released = [];
    for (const task of stale) {
        db.prepare(`
            UPDATE tasks SET status = 'failed', claimed_by = '', lease_expires_at = NULL,
                             result = ?, ended_at = ?, updated_at = ?
            WHERE id = ? AND status = 'running' AND claim_epoch = ?
        `).run(json({ error: 'Worker lease expired before completion.' }), now, now, task.id, task.claimEpoch);
        appendEvent(db, task.id, {
            kind: 'failed',
            author: 'system',
            text: 'Worker lease expired before the task finished. Reopen to retry.',
            at: now,
        });
        const saved = get(task.id);
        released.push(saved);
        notify('tasks-changed', { taskId: task.id, agentId: task.agentId, status: 'failed' });
    }
    return released;
}

function setExecution(taskId, { conversationId = '', runId = '' }, now = Date.now()) {
    const db = database.open();
    db.prepare(`
        UPDATE tasks
        SET conversation_id = CASE WHEN ? <> '' THEN ? ELSE conversation_id END,
            run_id = CASE WHEN ? <> '' THEN ? ELSE run_id END,
            updated_at = ?
        WHERE id = ?
    `).run(conversationId, conversationId, runId, runId, now, taskId);
    const saved = get(taskId);
    if (saved) notify('tasks-changed', { taskId, agentId: saved.agentId, status: saved.status });
    return saved;
}

function block(taskId, { kind = 'needs_input', reason = '', authorName = '', now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    if (TERMINAL_STATUSES.has(task.status)) return { error: 'Cannot block a finished task.' };
    const safeKind = BLOCKED_KINDS.has(kind) && kind ? kind : 'needs_input';
    const cleanReason = String(reason || 'Waiting for your input.').trim().slice(0, 2000);
    const db = database.open();
    db.prepare(`
        UPDATE tasks SET status = 'blocked', blocked_kind = ?, blocked_reason = ?,
                         claimed_by = '', lease_expires_at = NULL, updated_at = ?
        WHERE id = ?
    `).run(safeKind, cleanReason, now, taskId);
    appendEvent(db, taskId, {
        kind: 'blocked',
        author: 'agent',
        authorName,
        text: cleanReason,
        meta: { blockedKind: safeKind },
        at: now,
    });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'blocked' });
    return { task: saved };
}

function resumeRunning(taskId, { note = '', now = Date.now(), leaseMs = DEFAULT_LEASE_MS } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    const db = database.open();
    db.prepare(`
        UPDATE tasks SET status = 'running', blocked_kind = '', blocked_reason = '',
                         lease_expires_at = ?, updated_at = ?
        WHERE id = ?
    `).run(now + Math.max(30000, leaseMs), now, taskId);
    if (note) {
        appendEvent(db, taskId, { kind: 'unblocked', author: 'user', text: String(note).slice(0, MAX_EVENT_TEXT), at: now });
    }
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'running' });
    return { task: saved };
}

function unblock(taskId, { answer = '', authorName = '', now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    if (task.status !== 'blocked') return { task };
    const db = database.open();
    const nextStatus = initialStatus(db, task.needs, task.runAt, now);
    db.prepare(`
        UPDATE tasks SET status = ?, blocked_kind = '', blocked_reason = '', updated_at = ?
        WHERE id = ?
    `).run(nextStatus, now, taskId);
    appendEvent(db, taskId, {
        kind: 'unblocked',
        author: 'user',
        authorName,
        text: String(answer || 'Unblocked by user.').trim().slice(0, MAX_EVENT_TEXT),
        at: now,
    });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: saved.status });
    emitReadyIfNeeded(saved);
    return { task: saved };
}

function complete(taskId, { summary = '', authorName = '', epoch = null, now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    if (epoch !== null && task.claimEpoch !== epoch) return { error: 'Task claim was lost.' };
    const text = String(summary || '').trim().slice(0, MAX_EVENT_TEXT);
    const db = database.open();
    db.prepare(`
        UPDATE tasks SET status = 'done', blocked_kind = '', blocked_reason = '',
                         claimed_by = '', lease_expires_at = NULL,
                         result = ?, ended_at = ?, updated_at = ?
        WHERE id = ?
    `).run(json({ summary: text }), now, now, taskId);
    appendEvent(db, taskId, {
        kind: 'completed',
        author: 'agent',
        authorName,
        text: text || 'Completed.',
        at: now,
    });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'done' });
    const unlocked = promoteReady(now);
    for (const next of unlocked) emitReadyIfNeeded(next);
    return { task: saved, unlocked };
}

function fail(taskId, { error = '', summary = '', authorName = '', now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    const reason = String(error || summary || 'Task failed.').trim().slice(0, 4000);
    const db = database.open();
    db.prepare(`
        UPDATE tasks SET status = 'failed', blocked_kind = '', blocked_reason = '',
                         claimed_by = '', lease_expires_at = NULL,
                         result = ?, ended_at = ?, updated_at = ?
        WHERE id = ?
    `).run(json({ error: reason, ...(summary ? { summary: String(summary).slice(0, 4000) } : {}) }), now, now, taskId);
    appendEvent(db, taskId, {
        kind: 'failed',
        author: 'system',
        authorName,
        text: reason,
        at: now,
    });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'failed' });
    return { task: saved };
}

function cancel(taskId, { reason = '', authorName = '', now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    if (task.status === 'done') return { error: 'Cannot cancel a completed task.' };
    const note = String(reason || 'Canceled.').trim().slice(0, 2000);
    const db = database.open();
    db.prepare(`
        UPDATE tasks SET status = 'canceled', blocked_kind = '', blocked_reason = '',
                         claimed_by = '', lease_expires_at = NULL,
                         result = ?, ended_at = ?, updated_at = ?
        WHERE id = ?
    `).run(json({ error: note }), now, now, taskId);
    appendEvent(db, taskId, {
        kind: 'canceled',
        author: 'user',
        authorName,
        text: note,
        at: now,
    });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: 'canceled' });
    return { task: saved };
}

function reopen(taskId, { note = '', authorName = '', now = Date.now() } = {}) {
    const task = get(taskId);
    if (!task) return { error: 'No such task.' };
    if (task.status === 'running' || task.status === 'ready') return { task };
    const db = database.open();
    const nextStatus = initialStatus(db, task.needs, null, now);
    db.prepare(`
        UPDATE tasks SET status = ?, run_at = NULL, blocked_kind = '', blocked_reason = '',
                         claimed_by = '', lease_expires_at = NULL, ended_at = NULL, updated_at = ?
        WHERE id = ?
    `).run(nextStatus, now, taskId);
    appendEvent(db, taskId, {
        kind: 'status',
        author: 'user',
        authorName,
        text: String(note || 'Reopened.').trim().slice(0, MAX_EVENT_TEXT),
        at: now,
    });
    const saved = get(taskId);
    notify('tasks-changed', { taskId, agentId: saved.agentId, status: saved.status });
    emitReadyIfNeeded(saved);
    return { task: saved };
}

function remove(taskId) {
    const db = database.open();
    const task = get(taskId);
    if (!task) return false;
    db.prepare('DELETE FROM task_events WHERE task_id = ?').run(taskId);
    const res = db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
    if (res.changes) notify('tasks-changed', { taskId, agentId: task.agentId, removed: true });
    return Boolean(res.changes);
}

function countRunning() {
    const db = database.open();
    const row = db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE status = 'running'").get();
    return row?.n || 0;
}

module.exports = {
    STATUSES,
    OPEN_STATUSES,
    TERMINAL_STATUSES,
    DEFAULT_LEASE_MS,
    setNotifier,
    setOnReady,
    parseRunAt,
    get,
    events,
    getWithEvents,
    byConversation,
    byRun,
    byPlan,
    hasOpenForRoutine,
    list,
    create,
    createPlan,
    update,
    postEvent,
    promoteReady,
    runNow,
    claim,
    claimNext,
    renewLease,
    expireStaleLeases,
    setExecution,
    block,
    resumeRunning,
    unblock,
    complete,
    fail,
    cancel,
    reopen,
    remove,
    countRunning,
};
