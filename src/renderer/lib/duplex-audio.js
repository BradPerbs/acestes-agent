/**
 * The parts of live voice that are arithmetic, kept apart from the Web Audio
 * objects so they can be tested: when a piece of the agent's speech starts
 * playing, how loud the speakers were a moment ago, and whether what the
 * microphone hears over them is the user or the agent's own voice coming back.
 */

/**
 * When to start each piece of speech.
 *
 * A live voice model makes about a second of audio a second, so a piece that
 * arrives a little late leaves a hole in the middle of a word. A short lead
 * before the first piece covers that. It grows when holes still happen and
 * shrinks back when a whole reply played with room to spare.
 */
export function createPlayout({ startLeadMs = 200, minLeadMs = 140, maxLeadMs = 420, recoverLeadMs = 90 } = {}) {
    let lead = startLeadMs;
    let nextAt = 0;
    let tightest = Infinity;
    let holes = 0;

    return {
        /** Where a piece `duration` seconds long starts, on the clock `now` is read from (seconds). */
        schedule(now, duration) {
            const margin = nextAt - now;
            let fresh = false;
            if (nextAt === 0 || margin < 0.006) {
                const midReply = nextAt !== 0 && margin > -1.2;
                if (midReply) {
                    // The queue ran dry inside a reply. Start again close by, and wait longer next time.
                    holes += 1;
                    lead = Math.min(maxLeadMs, lead + 60);
                    nextAt = now + recoverLeadMs / 1000;
                } else {
                    if (tightest !== Infinity && tightest > 0.24) lead = Math.max(minLeadMs, lead - 20);
                    nextAt = now + lead / 1000;
                    fresh = true;
                }
                tightest = Infinity;
            } else if (margin < tightest) {
                tightest = margin;
            }
            const at = nextAt;
            nextAt += duration;
            return { at, fresh };
        },
        /** Seconds of speech still queued at `now`. */
        queued(now) {
            return Math.max(0, nextAt - now);
        },
        reset() {
            nextAt = 0;
            tightest = Infinity;
        },
        leadMs: () => lead,
        holes: () => holes,
    };
}

/**
 * How loud the speakers are, block by block, on the wall clock: what the echo
 * in the microphone is measured against.
 */
export function createLevelTrack({ blockMs = 20, keepMs = 2500 } = {}) {
    let blocks = [];

    return {
        /** Samples that start playing at `startMs`. */
        add(startMs, samples, rate) {
            const size = Math.max(1, Math.round((rate * blockMs) / 1000));
            for (let offset = 0; offset < samples.length; offset += size) {
                const end = Math.min(samples.length, offset + size);
                let sum = 0;
                for (let i = offset; i < end; i += 1) sum += samples[i] * samples[i];
                blocks.push({ at: startMs + (offset / rate) * 1000, level: Math.sqrt(sum / (end - offset)) });
            }
            const cutoff = startMs - keepMs;
            if (blocks.length > 400 && blocks[0].at < cutoff) blocks = blocks.filter(block => block.at >= cutoff);
        },
        /** The loudest block that played within `backMs` before `nowMs`: sound takes that long to come round. */
        peak(nowMs, backMs = 340) {
            let top = 0;
            for (let i = blocks.length - 1; i >= 0; i -= 1) {
                const block = blocks[i];
                if (block.at > nowMs + blockMs) continue;
                if (block.at < nowMs - backMs) break;
                if (block.level > top) top = block.level;
            }
            return top;
        },
        /** Whether anything is playing, or was within `tailMs`. */
        active(nowMs, tailMs = 340) {
            for (let i = blocks.length - 1; i >= 0; i -= 1) {
                const block = blocks[i];
                if (block.at > nowMs + blockMs) return true;
                return block.at >= nowMs - tailMs;
            }
            return false;
        },
        /** Drop what has not played yet: the speech was cut short. */
        cut(nowMs) {
            blocks = blocks.filter(block => block.at <= nowMs);
        },
        clear() {
            blocks = [];
        },
    };
}

/**
 * Tells the user talking over the agent from the agent's own voice in the
 * microphone.
 *
 * It learns how much of the speakers reaches the microphone (after the
 * browser's echo cancelling), as a share of how loud they were. Speech well
 * above that, for long enough, is the user. A fixed loudness to beat cannot
 * work: with quiet speakers it shuts the user out, with loud ones the agent
 * interrupts itself.
 */
export function createEchoGuard({
    floor = 0.012,
    over = 2.4,
    holdFrames = 5,
    coupling: startCoupling = 1,
    calibrated = false,
    minRef = 0.008,
} = {}) {
    // Frames it takes to trust the estimate: until then it falls fast from its cautious start.
    const SETTLED = 120;
    let coupling = startCoupling;
    let streak = 0;
    let learned = calibrated ? SETTLED : 0;
    let pending = null;

    return {
        /**
         * One microphone frame while speech is playing. `mic` is its loudness,
         * `ref` the loudest the speakers were just before, `noise` the room.
         * `settling` is the first moment of a reply, before the echo canceller
         * has caught up with it: more is let through then, so more is allowed.
         */
        frame(mic, ref, noise = 0, settling = false) {
            const limit = Math.max(floor, noise * 4, coupling * ref * over) * (settling ? 2 : 1);
            const loud = mic >= limit;
            // Speech dips between syllables, so a quiet frame takes one step back and not all of them.
            streak = loud ? streak + 1 : Math.max(0, streak - 1);
            if (!loud && ref >= minRef) {
                // Only frames taken for echo teach what echo is. Learning from loud
                // ones would raise the bar each time the user got through, until they could not.
                const share = mic / ref;
                const rate = share > coupling ? 0.05 : (learned < SETTLED ? 0.04 : 0.003);
                coupling += (share - coupling) * rate;
                learned += 1;
            }
            const barge = streak >= holdFrames;
            if (barge) {
                pending = { share: ref >= minRef ? mic / ref : 0, quiet: 0, seen: 0 };
                streak = 0;
            }
            return { barge, limit, expected: coupling * ref };
        },
        /**
         * One frame after speech was cut for the user. If the "user" falls silent
         * the moment the speakers do, it was the agent's own voice: remember that
         * this much echo happens, so it is not taken for the user twice.
         */
        after(mic, noise = 0) {
            if (!pending) return false;
            pending.seen += 1;
            // The speakers take a moment to actually stop: those frames say nothing.
            if (pending.seen <= 5) return false;
            if (mic < Math.max(floor * 0.5, noise * 3)) pending.quiet += 1;
            if (pending.seen < 17) return false;
            const wasEcho = pending.quiet >= 10;
            if (wasEcho && pending.share > 0) coupling = Math.max(coupling, Math.min(4, pending.share * 1.3));
            pending = null;
            return wasEcho;
        },
        /** Not playing: nothing to compare against. */
        idle() {
            streak = 0;
        },
        coupling: () => coupling,
        settled: () => learned >= SETTLED,
    };
}

/**
 * The last moment of microphone audio, kept while it is being held back, so
 * that when the user turns out to be talking their first word is not lost.
 */
export function createPreRoll(maxSamples = 8000) {
    let chunks = [];
    let held = 0;

    return {
        push(samples) {
            if (!samples?.length) return;
            chunks.push(samples.slice ? samples.slice(0) : Float32Array.from(samples));
            held += samples.length;
            while (chunks.length > 1 && held - chunks[0].length >= maxSamples) {
                held -= chunks.shift().length;
            }
        },
        /** Everything kept, oldest first; the ring is then empty. */
        take() {
            const out = chunks;
            chunks = [];
            held = 0;
            return out;
        },
        clear() {
            chunks = [];
            held = 0;
        },
        size: () => held,
    };
}
