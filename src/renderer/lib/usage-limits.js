/**
 * How the plan limits and usage kept by the main process are read and named.
 *
 * Shared by the settings card and the status bar, which draw the same
 * figures at two sizes and must never disagree about which window is which
 * or when one counts as close to its limit.
 */

/** Older than this and a figure is worth reading again. */
export const STALE_AFTER = 15 * 60 * 1000;

/**
 * The runtimes whose plan reports its own windows. The rest are counted here
 * (turns, tokens) but have no limit of theirs to show.
 */
export const PLAN_RUNTIMES = new Set(['acestes-cloud', 'claude-code', 'claude-desktop', 'codex', 'muse', 'antigravity', 'grok']);

const WINDOW_ORDER = ['five_hour', 'seven_day', 'plan_usage', 'seven_day_opus', 'seven_day_sonnet', 'seven_day_oauth_apps'];

export const keyOf = (provider, accountId) => `${provider}:${accountId || 'default'}`;

/** A span of time as its two largest units: `2h 10m`, `3d 4h`, `45m`. */
export function span(ms) {
    const minutes = Math.max(1, Math.round(ms / 60000));
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const rest = minutes % 60;
    if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
    if (hours > 0) return rest ? `${hours}h ${rest}m` : `${hours}h`;
    return `${rest}m`;
}

const baseOf = (window) => (window.id.includes(':') && !window.id.startsWith('model:') ? window.id.split(':').pop() : window.id);

export function windowLabel(window, t) {
    const base = baseOf(window);
    let name;
    if (base === 'five_hour') name = t('settings.accounts.window.fiveHour');
    else if (base === 'seven_day' || base === 'seven_day_overage_included') name = t('settings.accounts.window.week');
    else if (base === 'seven_day_opus') name = t('settings.accounts.window.weekModel', { model: 'Opus' });
    else if (base === 'seven_day_sonnet') name = t('settings.accounts.window.weekModel', { model: 'Sonnet' });
    else if (base === 'seven_day_oauth_apps') name = t('settings.accounts.window.weekModel', { model: t('settings.accounts.window.apps') });
    else if (base === 'plan_usage') name = t('settings.accounts.window.planUsage');
    else if (base === 'extra_usage') name = t('settings.accounts.window.extra');
    else if (window.id.startsWith('model:')) name = t('settings.accounts.window.weekModel', { model: window.label });
    else if (window.minutes) name = t('settings.accounts.window.span', { span: span(window.minutes * 60000) });
    else name = window.label || window.id;
    // A second metered bucket keeps its own name in front.
    return window.label && !window.id.startsWith('model:') ? `${window.label} · ${name}` : name;
}

/** The two-letter name the status bar has room for: `5h`, `7d`. */
export function windowShort(window) {
    const base = baseOf(window);
    if (base === 'five_hour') return '5h';
    if (base === 'plan_usage') return 'Plan';
    if (base.startsWith('seven_day') || window.id.startsWith('model:')) return '7d';
    if (window.minutes) return span(window.minutes * 60000).split(' ')[0];
    return '';
}

export function sortWindows(windows) {
    const rank = (window) => {
        const index = WINDOW_ORDER.indexOf(window.id.startsWith('model:') ? 'seven_day_opus' : baseOf(window));
        return index < 0 ? WINDOW_ORDER.length : index;
    };
    const prefixed = (window) => (window.id.includes(':') && !window.id.startsWith('model:') ? 1 : 0);
    return [...(windows || [])].sort((a, b) => prefixed(a) - prefixed(b) || rank(a) - rank(b) || a.id.localeCompare(b.id));
}

/**
 * Secondary windows for the usage panel's two-column table.
 *
 * A secondary bucket that carries both a five-hour and a weekly window (such
 * as Antigravity's `other:five_hour` and `other:seven_day` for Claude & GPT,
 * or a second Codex limit id) pairs onto one row under the shared column
 * heads. Single-window extras (Claude's Opus, Sonnet, or `model:*` weekly
 * limits) stay one row each in the column they belong to.
 */
export function groupExtraWindows(windows, labelFor = (window) => window.label || window.id) {
    const rows = [];
    const byPrefix = new Map();
    for (const window of windows || []) {
        const isPrefixed = window.id.includes(':') && !window.id.startsWith('model:');
        const base = baseOf(window);
        if (isPrefixed && (base === 'five_hour' || base === 'seven_day' || base === 'seven_day_overage_included')) {
            const prefix = window.id.slice(0, window.id.lastIndexOf(':'));
            let row = byPrefix.get(prefix);
            if (!row) {
                row = { key: prefix, label: window.label || prefix, short: null, week: null };
                byPrefix.set(prefix, row);
                rows.push(row);
            }
            if (base === 'five_hour' && !row.short) row.short = window;
            else if (!row.week) row.week = window;
            continue;
        }
        const isShort = windowShort(window) === '5h';
        rows.push({
            key: window.id,
            label: labelFor(window),
            short: isShort ? window : null,
            week: isShort ? null : window,
        });
    }
    return rows;
}

/**
 * The two windows the status bar shows: the plan's five-hour and its weekly
 * one, each the plan-wide figure rather than a per-model one. Where a plan
 * has only per-model weeks, the tightest of them stands in.
 */
export function headlineWindows(windows) {
    const list = sortWindows(windows).filter(window => window.used !== null && window.used !== undefined);
    const short = list.find(window => baseOf(window) === 'five_hour');
    const week = list.find(window => baseOf(window) === 'seven_day' || baseOf(window) === 'plan_usage')
        || list.filter(window => windowShort(window) === '7d').sort((a, b) => b.used - a.used)[0];
    return [short, week].filter(Boolean);
}

/**
 * What the status bar itself shows: the five-hour window alone. The week
 * stays in the panel, and joins the bar only once it is close or spent,
 * since that is the one that stops you for days rather than hours. A plan
 * with no five-hour window shows its week so it does not vanish from the bar.
 */
export function barWindows(windows) {
    const headline = headlineWindows(windows);
    const short = headline.find(window => baseOf(window) === 'five_hour');
    if (!short) return headline.slice(0, 1);
    return headline.filter(window => window === short || toneOf(window) !== 'ok');
}

/**
 * The bar's windows for a plan whose models are split into quota groups,
 * each with a five-hour and a weekly window of its own (Antigravity: Gemini
 * as `five_hour`/`seven_day`, Claude & GPT as `other:five_hour` and
 * `other:seven_day`). Each group gets its own `barWindows`, so the group the
 * user is actually spending is on the bar, not just the first one. Returns
 * `[{ key, label, windows }]`, the unprefixed group first with an empty
 * label; with one group it is the same as `barWindows`.
 */
export function barGroups(windows) {
    const groups = new Map();
    for (const window of windows || []) {
        const prefixed = window.id.includes(':') && !window.id.startsWith('model:');
        const key = prefixed ? window.id.slice(0, window.id.lastIndexOf(':')) : '';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(window);
    }
    const out = [];
    for (const [key, members] of groups) {
        const shown = barWindows(members);
        if (!shown.length) continue;
        out.push({ key, label: key ? (members.find(window => window.label)?.label || key) : '', windows: shown });
    }
    return out.sort((a, b) => (a.key ? 1 : 0) - (b.key ? 1 : 0));
}

/**
 * The plan windows that apply to one selected model of one runtime.
 *
 * Antigravity splits its plan into two quota groups (Gemini unprefixed,
 * Claude & GPT under `other:`). Codex can carry a secondary bucket for a
 * model family (such as Spark) alongside the main unprefixed bucket. Claude
 * has plan-wide windows plus optional per-model weekly windows (`seven_day_opus`,
 * `seven_day_sonnet`, `model:*`): the plan-wide windows always apply, along
 * with whichever per-model window matches the chosen model.
 */
export function selectModelWindows(windows, { provider = '', model = '' } = {}) {
    const list = sortWindows(windows).filter(window => window.used !== null && window.used !== undefined);
    if (list.length === 0) return [];

    const name = String(model || '').toLowerCase();
    const prefixOf = (window) => (window.id.includes(':') && !window.id.startsWith('model:')
        ? window.id.slice(0, window.id.lastIndexOf(':'))
        : '');

    if (provider === 'antigravity') {
        const wantsOther = Boolean(name) && !name.includes('gemini');
        const main = list.filter(window => !prefixOf(window));
        const other = list.filter(window => prefixOf(window) === 'other');
        if (wantsOther && other.length > 0) return other;
        if (main.length > 0) return main;
        return other.length > 0 ? other : list;
    }

    if (provider === 'codex') {
        const groups = new Map();
        for (const window of list) {
            const key = prefixOf(window);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(window);
        }
        if (name) {
            for (const [key, members] of groups) {
                if (!key) continue;
                const label = (members.find(window => window.label)?.label || '').toLowerCase();
                const tokens = `${key} ${label}`.toLowerCase()
                    .split(/[^a-z0-9]+/)
                    .filter(token => token.length >= 4 && !['codex', 'model', 'models', 'limit', 'openai'].includes(token));
                if (name.includes(key.toLowerCase()) || (label && name.includes(label)) || tokens.some(token => name.includes(token))) {
                    return members;
                }
            }
        }
        return groups.get('') || list;
    }

    if (provider === 'claude-code' || provider === 'claude-desktop') {
        return list.filter((window) => {
            if (window.id === 'seven_day_opus') return !name || name.includes('opus');
            if (window.id === 'seven_day_sonnet') return !name || name.includes('sonnet');
            if (window.id.startsWith('model:')) {
                const target = (window.label || window.id.slice('model:'.length)).toLowerCase();
                return Boolean(name) && Boolean(target) && name.includes(target);
            }
            return true;
        });
    }

    const main = list.filter(window => !prefixOf(window));
    return main.length > 0 ? main : list;
}

/**
 * The compact windows to show inline in the chat composer for the currently
 * selected model: the five-hour window, plus the weekly window (or a matching
 * per-model weekly window) once it is close or spent, or the weekly window
 * alone on plans that have no five-hour window.
 */
export function modelBarWindows(windows, target = {}) {
    const relevant = selectModelWindows(windows, target);
    const bar = barWindows(relevant);
    if (!bar.length) return [];

    if (target?.provider === 'claude-code' || target?.provider === 'claude-desktop') {
        const modelScoped = relevant.find(window => (
            window.id === 'seven_day_opus'
            || window.id === 'seven_day_sonnet'
            || window.id.startsWith('model:')
        ) && toneOf(window) !== 'ok');
        if (modelScoped && !bar.includes(modelScoped)) return [...bar, modelScoped];
    }
    return bar;
}

/** How loud a window is: over, close, or fine. */
export function toneOf(window) {
    if (!window) return 'ok';
    if (window.status === 'rejected' || (window.used ?? 0) >= 100) return 'over';
    if (window.status === 'allowed_warning' || (window.used ?? 0) >= 80) return 'warn';
    return 'ok';
}

/** The loudest tone of several windows, for a row that speaks for all of them. */
export function worstTone(windows) {
    const tones = (windows || []).map(toneOf);
    if (tones.includes('over')) return 'over';
    if (tones.includes('warn')) return 'warn';
    return 'ok';
}

export const compact = (n) => {
    if (!n) return '0';
    if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k`;
    return String(n);
};

/**
 * The account a runtime runs under for these settings: the one chosen, if
 * it still exists, and the machine's own otherwise. Mirrors the main
 * process's resolution so the bar names the account that will answer.
 */
export function chosenAccount(overview, settings, provider) {
    const list = overview?.accounts?.[provider];
    if (!Array.isArray(list)) return null;
    const wanted = settings?.accounts?.[provider];
    return list.find(account => account.id === wanted) || list.find(account => account.builtIn) || list[0] || null;
}

/**
 * The accounts ticked for one runtime, in the order they are listed: the one
 * in use (`accounts`, which a conversation that has not picked runs on) and
 * the others ticked beside it (`menuAccounts`). Never empty where the
 * runtime has accounts at all.
 */
export function tickedAccounts(overview, settings, provider) {
    const list = overview?.accounts?.[provider];
    if (!Array.isArray(list)) return [];
    const inUse = chosenAccount(overview, settings, provider);
    const others = new Set(settings?.menuAccounts?.[provider] || []);
    return list.filter(account => account.id === inUse?.id || others.has(account.id));
}

/**
 * The settings patch one click on an account's box makes, or null when it
 * would change nothing. Ticking adds it beside the others. Clearing one that
 * is not the one in use takes it away; clearing the one in use hands that to
 * the next ticked account. The last ticked account stays: an agent with no
 * account has nothing to run on.
 */
export function toggleAccountPatch(overview, settings, provider, id) {
    const ticked = tickedAccounts(overview, settings, provider).map(account => account.id);
    const inUse = chosenAccount(overview, settings, provider)?.id || 'default';
    const others = ticked.filter(other => other !== inUse);
    if (!ticked.includes(id)) return { menuAccounts: { [provider]: [...others, id] } };
    if (ticked.length === 1) return null;
    if (id !== inUse) return { menuAccounts: { [provider]: others.filter(other => other !== id) } };
    const [next, ...rest] = others;
    return { accounts: { [provider]: next }, menuAccounts: { [provider]: rest } };
}

/**
 * The accounts whose models the composer's menu lists separately for one
 * runtime: the ticked ones, when there are two or more. Fewer is the menu as
 * it always was, one row per model.
 */
export function offeredAccounts(overview, settings, provider) {
    const ticked = tickedAccounts(overview, settings, provider);
    return ticked.length > 1 ? ticked : [];
}

/**
 * The account a conversation's runtime answers on: the one it is pinned to,
 * while that is still ticked, and the agent's choice otherwise. Mirrors
 * `resolvedFor` in the main process.
 */
export function answeringAccount(overview, settings, provider) {
    const pinned = settings?.provider === provider && settings?.account
        && tickedAccounts(overview, settings, provider).find(account => account.id === settings.account);
    return pinned || chosenAccount(overview, settings, provider);
}

/**
 * What to call an account in a menu: `{ full, short }`. The address it signs
 * in as when it has been read, the name it was given otherwise, and for the
 * machine's own login with nothing read, that it is this computer's.
 */
export function accountName(account, entry, t) {
    const email = entry?.identity?.email || '';
    if (account?.builtIn) {
        const machine = t('statusBar.machine');
        return { full: email || t('settings.accounts.machineLogin'), short: email ? email.split('@')[0] : machine };
    }
    const label = account?.label || '';
    return {
        full: email && label && label !== email ? `${label} · ${email}` : (email || label),
        short: label || (email ? email.split('@')[0] : ''),
    };
}

/** When one account's figures were last read, from a check or a turn. */
export function lastRead(entry) {
    return Math.max(entry?.checkedAt || 0, ...((entry?.windows || []).map(window => window.at || 0)));
}

/** Who an account is, in one line: its email, plan and organisation. */
export function identityLine(entry, t) {
    const identity = entry?.identity;
    if (!identity) return entry?.error || t('settings.accounts.notChecked');
    if (!identity.signedIn) return t('settings.accounts.signedOut');
    const plan = identity.plan ? identity.plan.charAt(0).toUpperCase() + identity.plan.slice(1) : '';
    return [identity.email, plan && t('settings.accounts.plan', { plan }), identity.organization]
        .filter(Boolean)
        .join(' · ') || t('settings.accounts.signedIn');
}
