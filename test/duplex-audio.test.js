/**
 * The arithmetic of live voice (src/renderer/lib/duplex-audio.js): when each
 * piece of the agent's speech starts playing, how loud the speakers were, and
 * whether what the microphone hears over them is the user or the agent itself.
 */
const path = require('path');
const assert = require('assert');
const { pathToFileURL } = require('url');

let passed = 0;
let failed = 0;
function check(name, fn) {
    try {
        fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.message}`);
    }
}

const near = (a, b, slack = 1e-6) => Math.abs(a - b) <= slack;
const tone = (length, level) => Float32Array.from({ length }, (_, i) => (i % 2 ? level : -level));

async function main() {
    const audio = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'duplex-audio.js')).href);
    const { createPlayout, createLevelTrack, createEchoGuard, createPreRoll } = audio;

    console.log('\nduplex audio');

    check('speech starts a moment late and its pieces then play back to back', () => {
        const playout = createPlayout();
        const first = playout.schedule(10, 0.5);
        assert.ok(first.fresh);
        assert.ok(near(first.at, 10.2), 'the first piece waits for the lead');
        // The next piece arrives 0.45 s later, as live speech does, and joins the first with no gap.
        const second = playout.schedule(10.45, 0.5);
        assert.strictEqual(second.fresh, false);
        assert.ok(near(second.at, 10.7));
        assert.ok(near(playout.queued(10.45), 0.75));
        assert.strictEqual(playout.holes(), 0);
    });

    check('a piece that arrives late restarts close by, and the next reply waits longer', () => {
        const playout = createPlayout();
        playout.schedule(10, 0.5);
        // Its queue ended at 10.7; this one only turns up at 10.9: a hole in the middle of a reply.
        const late = playout.schedule(10.9, 0.5);
        assert.strictEqual(late.fresh, false, 'still the same reply');
        assert.ok(near(late.at, 10.99), 'it resumes after a short gap, not after the full lead');
        assert.strictEqual(playout.holes(), 1);
        assert.strictEqual(playout.leadMs(), 260);
        // A new reply, seconds later, starts with the longer lead.
        const next = playout.schedule(20, 0.5);
        assert.ok(next.fresh);
        assert.ok(near(next.at, 20.26));
    });

    check('the lead never grows past its ceiling, and shrinks again after replies with room to spare', () => {
        const playout = createPlayout({ startLeadMs: 400, maxLeadMs: 420 });
        playout.schedule(1, 0.2);
        playout.schedule(1.9, 0.2);
        assert.strictEqual(playout.leadMs(), 420);
        // A comfortable reply: every piece arrives with more than a quarter of a second in hand.
        let now = 10;
        playout.schedule(now, 1);
        for (let i = 0; i < 4; i += 1) {
            now += 0.9;
            playout.schedule(now, 1);
        }
        playout.schedule(30, 1);
        assert.strictEqual(playout.leadMs(), 400);
        const small = createPlayout({ startLeadMs: 140, minLeadMs: 140 });
        small.schedule(1, 1);
        small.schedule(1.5, 1);
        small.schedule(9, 1);
        assert.strictEqual(small.leadMs(), 140, 'nor below its floor');
    });

    check('cutting speech short starts the next reply afresh', () => {
        const playout = createPlayout();
        playout.schedule(5, 2);
        playout.reset();
        assert.strictEqual(playout.queued(5.1), 0);
        const next = playout.schedule(5.1, 0.5);
        assert.ok(next.fresh);
        assert.strictEqual(playout.holes(), 0, 'an interruption is not a hole');
    });

    check('the level track knows how loud the speakers were just now', () => {
        const track = createLevelTrack();
        // Half a second at 0.2, starting at t = 1000 ms.
        track.add(1000, tone(12000, 0.2), 24000);
        assert.strictEqual(track.peak(900), 0, 'nothing has played yet');
        assert.ok(near(track.peak(1200), 0.2, 1e-3));
        assert.ok(near(track.peak(1700), 0.2, 1e-3), 'the room still holds it a moment after');
        assert.strictEqual(track.peak(2000), 0, 'and then it is gone');
        assert.strictEqual(track.active(1200), true);
        assert.strictEqual(track.active(2000), false);
    });

    check('what was cut before it played does not count as played', () => {
        const track = createLevelTrack();
        track.add(1000, tone(24000, 0.3), 24000);
        track.cut(1200);
        assert.strictEqual(track.peak(1900), 0);
        assert.ok(track.peak(1300) > 0.29, 'what had played before the cut still echoes');
        track.clear();
        assert.strictEqual(track.peak(1300), 0);
    });

    check("the agent's own voice coming back is never taken for the user", () => {
        const guard = createEchoGuard();
        // The speakers play at 0.1 and a tenth of that reaches the microphone, for ten seconds.
        let barged = 0;
        for (let i = 0; i < 480; i += 1) {
            const wobble = 0.008 + (i % 5) * 0.001;
            if (guard.frame(wobble, 0.1, 0.002).barge) barged += 1;
        }
        assert.strictEqual(barged, 0);
        assert.ok(guard.settled());
        assert.ok(guard.coupling() > 0.07 && guard.coupling() < 0.13, `it learns the share that comes back (${guard.coupling()})`);
    });

    check('the user talking over the agent is heard within a few frames', () => {
        const guard = createEchoGuard();
        for (let i = 0; i < 200; i += 1) guard.frame(0.01, 0.1, 0.002);
        const before = guard.coupling();
        let frames = 0;
        let barge = false;
        while (!barge && frames < 20) {
            frames += 1;
            barge = guard.frame(0.09, 0.1, 0.002).barge;
        }
        assert.ok(barge);
        assert.strictEqual(frames, 5);
        assert.strictEqual(guard.coupling(), before, 'and their voice does not teach it what echo is');
    });

    check('a click or a single loud frame is not the user', () => {
        const guard = createEchoGuard();
        for (let i = 0; i < 200; i += 1) guard.frame(0.01, 0.1, 0.002);
        let barged = false;
        for (let i = 0; i < 60; i += 1) {
            // One loud frame in four.
            if (guard.frame(i % 4 === 0 ? 0.2 : 0.01, 0.1, 0.002).barge) barged = true;
        }
        assert.strictEqual(barged, false);
    });

    check('before it has learned anything it errs towards not interrupting', () => {
        const guard = createEchoGuard();
        // Loud speakers, no echo cancelling to speak of: half of it comes straight back.
        let barged = false;
        for (let i = 0; i < 12; i += 1) {
            if (guard.frame(0.05, 0.1, 0.002).barge) barged = true;
        }
        assert.strictEqual(barged, false);
        // The first moment of a reply is allowed twice as much.
        const settled = createEchoGuard({ coupling: 0.1, calibrated: true });
        assert.ok(near(settled.frame(0.01, 0.1, 0, true).limit, 2 * settled.frame(0.01, 0.1, 0, false).limit, 1e-3));
    });

    check('quiet speakers still let the user in, and loud ones do not let the agent interrupt itself', () => {
        const quiet = createEchoGuard({ coupling: 0.1, calibrated: true });
        let frames = 0;
        while (frames < 10 && !quiet.frame(0.02, 0.01, 0.001).barge) frames += 1;
        assert.ok(frames < 10, 'a soft voice gets through when little is coming back');
        const loud = createEchoGuard({ coupling: 0.1, calibrated: true });
        let barged = false;
        for (let i = 0; i < 100; i += 1) {
            if (loud.frame(0.03, 0.3, 0.001).barge) barged = true;
        }
        assert.strictEqual(barged, false, 'the same loudness is only echo when the speakers are loud');
    });

    check('an interruption that falls silent with the speakers was the agent itself, and is remembered', () => {
        const guard = createEchoGuard({ coupling: 0.05, calibrated: true });
        // A burst the echo canceller let through: 0.06 in the microphone for 0.1 on the speakers.
        let barge = false;
        for (let i = 0; i < 6 && !barge; i += 1) barge = guard.frame(0.06, 0.1, 0.002).barge;
        assert.ok(barge, 'it gets through once');
        let verdict = false;
        for (let i = 0; i < 20; i += 1) verdict = guard.after(0.001, 0.002) || verdict;
        assert.strictEqual(verdict, true);
        assert.ok(guard.coupling() >= 0.6 * 1.3 - 1e-9, 'the bar is raised above what came back');
        barge = false;
        for (let i = 0; i < 12; i += 1) barge = guard.frame(0.06, 0.1, 0.002).barge || barge;
        assert.strictEqual(barge, false, 'and the same burst does not get through twice');
    });

    check('an interruption the user carries on with stays an interruption', () => {
        const guard = createEchoGuard({ coupling: 0.05, calibrated: true });
        let barge = false;
        for (let i = 0; i < 6 && !barge; i += 1) barge = guard.frame(0.06, 0.1, 0.002).barge;
        assert.ok(barge);
        let verdict = false;
        for (let i = 0; i < 20; i += 1) verdict = guard.after(0.05, 0.002) || verdict;
        assert.strictEqual(verdict, false);
        assert.strictEqual(guard.coupling(), 0.05);
        assert.strictEqual(guard.after(0.001, 0.002), false, 'and there is nothing left to decide');
    });

    check('the pre-roll keeps the last half second and hands it over once', () => {
        const roll = createPreRoll(8000);
        for (let i = 0; i < 40; i += 1) roll.push(new Float32Array(512).fill(i));
        assert.ok(roll.size() >= 8000 && roll.size() < 8000 + 512);
        const chunks = roll.take();
        assert.strictEqual(chunks[chunks.length - 1][0], 39, 'newest last');
        assert.ok(chunks[0][0] > 20, 'the oldest have gone');
        assert.strictEqual(roll.size(), 0);
        assert.deepStrictEqual(roll.take(), []);
        const source = new Float32Array([1, 2, 3]);
        roll.push(source);
        source[0] = 9;
        assert.strictEqual(roll.take()[0][0], 1, 'it keeps its own copy: the audio buffer it was given is reused');
    });

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failed) process.exit(1);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
