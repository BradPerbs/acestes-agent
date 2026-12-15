/**
 * Tasks Board & Dispatcher tests:
 * - Immediate, delayed (runAt), and dependency (needs) tasks
 * - Multi-step plans with symbolic keys and cycle rejection
 * - Atomic epoch-fenced claiming and stale lease expiration
 * - Blocking, unblocking, reopening, canceling, and thread events
 * - Routine firing spawning board tasks via scheduler
 */
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'src', 'main');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-test-tasks-'));

const electronStub = {
    app: { getPath: () => userData, getVersion: () => '1.0.0', on: () => {}, whenReady: () => new Promise(() => {}) },
    safeStorage: { isEncryptionAvailable: () => false },
    ipcMain: { handle: () => {}, on: () => {} },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return realLoad.call(this, request, parent, isMain);
};

const tasks = require(path.join(ROOT, 'runs', 'tasks'));
const jobs = require(path.join(ROOT, 'runs', 'jobs'));
const scheduler = require(path.join(ROOT, 'runs', 'scheduler'));
const db = require(path.join(ROOT, 'runs', 'db'));

let passed = 0;
let failed = 0;
const check = async (label, fn) => {
    try {
        await fn();
        console.log(`  ok   ${label}`);
        passed++;
    } catch (error) {
        console.log(`  FAIL ${label}`);
        console.log(`       ${error.message}`);
        failed++;
    }
};

const NOW = Date.parse('2026-12-15T12:00:00Z');

(async () => {
    console.log('\ntasks');

    await check('immediate, delayed, and dependent tasks compute initial status properly', () => {
        const a = tasks.create({ agentId: 'a1', title: 'Audit logs', brief: 'Inspect nginx errors' }, NOW);
        assert.ok(!a.error, a.error);
        assert.strictEqual(a.task.status, 'ready');
        assert.strictEqual(tasks.events(a.task.id).length, 1);

        const delayed = tasks.create({ agentId: 'a1', title: 'Check deploy', brief: 'Verify health', runAt: 'in 20m' }, NOW);
        assert.ok(!delayed.error, delayed.error);
        assert.strictEqual(delayed.task.status, 'waiting');
        assert.strictEqual(delayed.task.runAt, NOW + 20 * 60000);

        const promotedEarly = tasks.promoteReady(NOW + 5 * 60000);
        assert.strictEqual(promotedEarly.length, 0);

        const promotedOnTime = tasks.promoteReady(NOW + 20 * 60000);
        assert.strictEqual(promotedOnTime.length, 1);
        assert.strictEqual(promotedOnTime[0].id, delayed.task.id);
        assert.strictEqual(tasks.get(delayed.task.id).status, 'ready');
    });

    await check('multi-step plan resolves symbolic keys, rejects cycles, and unlocks downstream on completion', () => {
        const cycle = tasks.createPlan([
            { key: 'a', title: 'A', brief: 'a', needs: ['b'] },
            { key: 'b', title: 'B', brief: 'b', needs: ['a'] },
        ], { agentId: 'a1' }, NOW);
        assert.ok(/cycle/i.test(cycle.error || ''));

        const plan = tasks.createPlan([
            { key: 'fix', title: 'Fix bug', brief: 'Patch CVE', labels: { step: 'fix' } },
            { key: 'review', title: 'Review fix', brief: 'Review patch', needs: ['fix'], labels: { step: 'review' } },
            { key: 'ship', title: 'Ship it', brief: 'Deploy', needs: ['review'] },
        ], { agentId: 'a1' }, NOW);
        assert.ok(!plan.error, plan.error);
        assert.strictEqual(plan.tasks.length, 3);
        const [fix, review, ship] = plan.tasks;
        assert.strictEqual(fix.status, 'ready');
        assert.strictEqual(review.status, 'waiting');
        assert.deepStrictEqual(review.needs, [fix.id]);
        assert.strictEqual(ship.status, 'waiting');

        const claimed = tasks.claim(fix.id, { workerId: 'w1', now: NOW });
        assert.strictEqual(claimed.status, 'running');
        assert.strictEqual(claimed.claimEpoch, 1);
        assert.strictEqual(tasks.claim(fix.id, { workerId: 'w2', now: NOW }), null, 'second claim loses race');

        const completed = tasks.complete(fix.id, { summary: 'Fixed in abc123', epoch: 1, now: NOW + 1000 });
        assert.ok(!completed.error, completed.error);
        assert.strictEqual(tasks.get(review.id).status, 'ready', 'review unlocked automatically');
        assert.strictEqual(tasks.get(ship.id).status, 'waiting', 'ship still waits on review');
    });

    await check('block, unblock, fail, reopen, and stale lease expiry', () => {
        const t = tasks.create({ agentId: 'a1', title: 'Deploy prod', brief: 'Roll out v2' }, NOW).task;
        const c = tasks.claim(t.id, { workerId: 'w1', leaseMs: 60000, now: NOW });
        assert.strictEqual(c.status, 'running');

        const b = tasks.block(t.id, { kind: 'awaiting_approval', reason: 'Approve prod deploy?', now: NOW + 1000 });
        assert.strictEqual(b.task.status, 'blocked');
        assert.strictEqual(b.task.blockedKind, 'awaiting_approval');

        const u = tasks.unblock(t.id, { answer: 'Approved, go ahead', now: NOW + 2000 });
        assert.strictEqual(u.task.status, 'ready');
        const evs = tasks.events(t.id);
        assert.ok(evs.some(e => e.kind === 'unblocked' && /Approved/.test(e.text)));

        const c2 = tasks.claim(t.id, { workerId: 'w2', leaseMs: 30000, now: NOW + 3000 });
        assert.strictEqual(c2.claimEpoch, 2);
        const expired = tasks.expireStaleLeases(NOW + 40000);
        assert.ok(expired.some(entry => entry.id === t.id));
        assert.strictEqual(tasks.get(t.id).status, 'failed');

        const reopened = tasks.reopen(t.id, { note: 'Retry after crash', now: NOW + 41000 });
        assert.strictEqual(reopened.task.status, 'ready');
    });

    await check('scheduler spawns board tasks when runTask is wired', async () => {
        const launched = [];
        scheduler.start({
            runTask: async (task) => {
                launched.push(task);
                return { runId: 'run-x', conversationId: 'conv-x' };
            },
        });
        const job = jobs.create({ agentId: 'a1', name: 'Hourly check', schedule: 'every 1h', prompt: 'Check API' }, NOW).job;
        const res = await scheduler.runNow(job.id);
        assert.ok(res.taskId, 'expected routine firing to spawn a board task');
        const spawned = tasks.get(res.taskId);
        assert.strictEqual(spawned.routineId, job.id);
        assert.strictEqual(spawned.status, 'running');
        assert.ok(launched.some(entry => entry.id === res.taskId), 'runTask received the spawned board task');
        scheduler.stop();
    });

    db.close();
    fs.rmSync(userData, { recursive: true, force: true });
    console.log(`\n${passed} passed, ${failed} failed\n`);
    if (failed > 0) process.exit(1);
})();
