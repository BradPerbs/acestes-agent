/**
 * Drain gate for follow-up messages queued above the assistant composer.
 *
 * `window.api.ai.send` resolves as soon as the main process hands the message
 * off to the runtime, before the renderer has flushed the matching
 * `user-message` event into `busy = true` (which is delayed to the next
 * animation frame, 100 ms when hidden, or a network round-trip for a remote
 * device). Clearing the lock when `send` resolves lets the very next render
 * see `busy = false` and fire every remaining message in the queue at once.
 *
 * Keeping the gate closed until the conversation actually enters `busy = true`
 * (or finishes the turn within a single batch, advancing `turnEndCount`)
 * guarantees strictly one queued message per turn.
 */

/**
 * Reconcile the current drain gate against the latest conversation state.
 * Returns `null` once it is safe for `busy` alone to guard the queue.
 */
export function syncDrainGate(gate, { conversationId, busy, turnEndCount }) {
    if (!gate) return null;
    if (gate.cid !== conversationId) return null;
    if (gate.status === 'sending') {
        if (busy && !gate.sawBusy) return { ...gate, sawBusy: true };
        return gate;
    }
    if (gate.status === 'awaiting-turn') {
        if (busy) return null;
        if (turnEndCount !== gate.atTurnEndCount) return null;
        return gate;
    }
    if (gate.status === 'paused') {
        if (busy) return null;
        return gate;
    }
    return null;
}

/** True when the queue may pop and dispatch its next message. */
export function canDrain(gate, { conversationId, busy, starting }) {
    return Boolean(conversationId && !busy && !starting && !gate);
}

/** Lock the queue before invoking `assistant.send` for one queued message. */
export function beginDrain({ conversationId, token, turnEndCount }) {
    return {
        cid: conversationId,
        token,
        status: 'sending',
        atTurnEndCount: turnEndCount,
        sawBusy: false,
    };
}

/**
 * Settle the gate once `assistant.send` resolves or rejects.
 *
 * - `ok === true`: keep the gate locked as `awaiting-turn` until `busy`
 *   actually flips to `true` (or `turnEndCount` advances). Only release
 *   immediately if `busy` is already `true` or the turn already ended.
 * - `ok === false`: pause auto-draining so a failing message does not
 *   re-fire in a tight loop. Restore the message to the head of the queue
 *   only when it was never recorded in the transcript.
 */
export function finishDrainSend(gate, { token, ok, busy, turnEndCount }) {
    if (!gate || gate.token !== token) {
        return { gate, restore: false, wake: false };
    }
    if (ok) {
        if (busy) return { gate: null, restore: false, wake: false };
        if (turnEndCount !== gate.atTurnEndCount) {
            return { gate: null, restore: false, wake: true };
        }
        return { gate: { ...gate, status: 'awaiting-turn' }, restore: false, wake: false };
    }
    const recorded = gate.sawBusy || turnEndCount !== gate.atTurnEndCount;
    return {
        gate: { ...gate, status: 'paused' },
        restore: !recorded,
        wake: false,
    };
}

/**
 * True while a queued message is in flight or waiting for its turn to appear
 * as `busy`, so a manual Enter joins the queue instead of colliding with it.
 */
export function isDraining(gate, conversationId) {
    return Boolean(gate && gate.cid === conversationId && gate.status !== 'paused');
}
