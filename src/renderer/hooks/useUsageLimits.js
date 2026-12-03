import { useCallback, useEffect, useMemo, useState } from 'react';
import { PROVIDER_ORDER } from '../lib/ai-catalog';
import { PLAN_RUNTIMES, STALE_AFTER, chosenAccount, keyOf, tickedAccounts } from '../lib/usage-limits';

const EMPTY = { accounts: {}, limits: {}, logins: [] };
const SWEEP_TICK = 60 * 1000;
const RETRY_AFTER = 3 * 60 * 1000;

/** A window only a turn has named, with no figure yet. */
const unread = (entry) => (entry?.windows || []).some(window => window.source === 'event'
    && (window.used === null || window.used === undefined));

// One shared store per window so every open conversation tab, the model menu,
// settings, and the usage page share one IPC subscription and see live check
// state together.
let state = { overview: EMPTY, checking: new Set(), loginNotice: '' };
const listeners = new Set();
let teardown = null;

function emit(patch) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener(state);
}

function setOverview(next) {
    const value = typeof next === 'function' ? next(state.overview) : next;
    if (value) emit({ overview: value });
}

function setLoginNotice(next) {
    const value = typeof next === 'function' ? next(state.loginNotice) : next;
    emit({ loginNotice: value });
}

function startStore() {
    let cancelled = false;
    window.api.ai.accounts.overview()
        .then((next) => { if (!cancelled && next) setOverview(next); })
        .catch(() => {});
    const offChanged = window.api.ai.accounts.onChanged((accounts) => setOverview(current => ({ ...current, accounts })));
    const offLimits = window.api.ai.accounts.onLimits((limits) => setOverview(current => ({ ...current, limits })));
    const offLogin = window.api.ai.accounts.onLogin((event) => {
        setOverview((current) => {
            const same = (entry) => entry.provider === event.provider && entry.accountId === event.accountId;
            const others = (current.logins || []).filter(entry => !same(entry));
            if (event.phase === 'done' || event.phase === 'failed') return { ...current, logins: others };
            const before = (current.logins || []).find(same);
            return {
                ...current,
                logins: [...others, {
                    provider: event.provider,
                    accountId: event.accountId,
                    url: event.url || before?.url || '',
                    code: event.code || before?.code || '',
                    asking: Boolean(event.asking ?? before?.asking),
                }],
            };
        });
        if (event.phase === 'failed' && event.message && event.message !== 'Cancelled.') setLoginNotice(event.message);
        if (event.phase === 'done') setLoginNotice('');
    });
    return () => {
        cancelled = true;
        offChanged?.();
        offLimits?.();
        offLogin?.();
    };
}

async function checkAccount(provider, accountId) {
    const key = keyOf(provider, accountId);
    const adding = new Set(state.checking);
    adding.add(key);
    emit({ checking: adding });
    try {
        const next = await window.api.ai.accounts.check({ provider, accountId });
        if (next) setOverview(next);
    } catch {
        // What was held stays; the account's error line says what went wrong.
    } finally {
        const removing = new Set(state.checking);
        removing.delete(key);
        emit({ checking: removing });
    }
}

/**
 * The accounts, their plan limits and their usage, kept current.
 *
 * Read once and then followed: the main process pushes the accounts when one
 * is added or removed, the limits whenever a check or a turn moves them, and
 * each step of a sign-in. `check` asks one account again; `checking` is the
 * set of `runtime:account` keys with a check in flight, so a button can spin.
 */
export default function useUsageLimits() {
    const [snapshot, setSnapshot] = useState(state);

    useEffect(() => {
        if (listeners.size === 0) teardown = startStore();
        listeners.add(setSnapshot);
        setSnapshot(state);
        return () => {
            listeners.delete(setSnapshot);
            if (listeners.size === 0 && teardown) {
                teardown();
                teardown = null;
            }
        };
    }, []);

    const check = useCallback((provider, accountId) => checkAccount(provider, accountId), []);

    return {
        overview: snapshot.overview,
        setOverview,
        checking: snapshot.checking,
        check,
        loginNotice: snapshot.loginNotice,
        setLoginNotice,
    };
}

/**
 * The assistant settings of one agent, followed as they change. The usage
 * views need to know which runtimes are on and which account each one uses,
 * and both belong to the agent that is selected.
 */
export function useAgentSettings(agentId) {
    const [settings, setSettings] = useState(null);

    useEffect(() => {
        let cancelled = false;
        window.api.ai.status()
            .then((status) => { if (!cancelled && status?.settings) setSettings(status.settings); })
            .catch(() => {});
        const off = window.api.ai.onSettings((next) => {
            if (!next || (agentId && next.agentId && next.agentId !== agentId)) return;
            setSettings(next);
        });
        return () => {
            cancelled = true;
            off?.();
        };
    }, [agentId]);

    return settings;
}

/**
 * The runtimes the usage view speaks for, each with the account it runs under,
 * its figures, and every account ticked for it (`ticked`, the one in use among
 * them), each with its own figures.
 */
export function useUsageRows(overview, settings) {
    return useMemo(() => {
        const on = new Set(settings?.providers || []);
        return PROVIDER_ORDER.filter(provider => on.has(provider)).map((provider) => {
            const account = chosenAccount(overview, settings, provider);
            const entry = overview.limits?.[keyOf(provider, account?.id)];
            const others = (overview.accounts?.[provider] || []).filter(other => other.id !== account?.id);
            const ticked = tickedAccounts(overview, settings, provider)
                .map(each => ({ account: each, entry: overview.limits?.[keyOf(provider, each.id)] }));
            return { provider, account, entry, others, ticked, multi: Boolean(account) };
        });
    }, [overview, settings]);
}

/**
 * Keeps the active agent's plan limits fresh in the background: reads on
 * startup and again whenever a figure is older than STALE_AFTER (or sooner
 * after a failed read or figureless turn event).
 */
export function useKeepLimitsFresh(agentId) {
    const settings = useAgentSettings(agentId);
    const { overview, check } = useUsageLimits();
    const rows = useUsageRows(overview, settings);

    useEffect(() => {
        if (!settings || settings.enabled === false) return undefined;
        const sweep = () => {
            for (const row of rows) {
                if (!row.multi || !PLAN_RUNTIMES.has(row.provider)) continue;
                for (const { account, entry } of row.ticked) {
                    const at = entry?.checkedAt || 0;
                    const after = entry?.error || unread(entry) ? RETRY_AFTER : STALE_AFTER;
                    if (Date.now() - at > after && !state.checking.has(keyOf(row.provider, account.id))) {
                        check(row.provider, account.id);
                    }
                }
            }
        };
        sweep();
        const timer = setInterval(sweep, SWEEP_TICK);
        return () => clearInterval(timer);
    }, [rows, settings?.enabled, check]);
}
