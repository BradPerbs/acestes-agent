/**
 * The arithmetic behind the Usage page, kept free of React and of imports so
 * a node test can load it as it is.
 *
 * The main process keeps one bucket per account per day (see
 * `src/main/ai/limits.js`): the day's turns, tokens and cost, and, for turns
 * recorded since the page existed, the same split by hour and by model plus
 * the conversations that ran. Days from before that have only the totals, so
 * every breakdown here leaves room for a remainder it cannot place: a model
 * row for "not recorded" rather than figures that do not add up.
 */

export const RANGES = ['24h', '7d', '30d', '90d'];
const RANGE_DAYS = { '24h': 1, '7d': 7, '30d': 30, '90d': 90 };

const FIELDS = ['turns', 'input', 'output', 'cached', 'cacheWrite', 'costUsd'];

export const blank = () => ({ turns: 0, input: 0, output: 0, cached: 0, cacheWrite: 0, costUsd: 0 });

const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

function add(into, from, scale = null) {
    for (const field of FIELDS) {
        const share = scale ? scale(field) : 1;
        into[field] += num(from?.[field]) * share;
    }
    return into;
}

/** Every token the model read or wrote: what the page calls processed. */
export const processed = (tally) => num(tally?.input) + num(tally?.output) + num(tally?.cached) + num(tally?.cacheWrite);

/** The figure a view is about: dollars for Cost, processed tokens for Tokens. */
export const metricOf = (tally, metric) => (metric === 'cost' ? num(tally?.costUsd) : processed(tally));

const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (at) => {
    const date = new Date(at);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/**
 * The columns of the chart, oldest first. Hours for the past 24 hours, days
 * otherwise. Days are stepped on the calendar rather than by 86,400,000 ms,
 * so a daylight-saving change cannot skip one or count one twice.
 */
export function slotsFor(range, now = Date.now()) {
    if (range === '24h') {
        const top = new Date(now);
        top.setMinutes(0, 0, 0);
        return Array.from({ length: 24 }, (_, index) => {
            const at = top.getTime() - (23 - index) * 3600000;
            return { id: `${dayOf(at)}T${pad(new Date(at).getHours())}`, day: dayOf(at), hour: pad(new Date(at).getHours()), at };
        });
    }
    const days = RANGE_DAYS[range] || 30;
    return Array.from({ length: days }, (_, index) => {
        const date = new Date(now);
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() - (days - 1 - index));
        return { id: dayOf(date), day: dayOf(date), hour: null, at: date.getTime() };
    });
}

export function splitKey(key) {
    const at = String(key).indexOf(':');
    return at < 0
        ? { provider: String(key), accountId: 'default' }
        : { provider: key.slice(0, at), accountId: key.slice(at + 1) || 'default' };
}

/**
 * A day's model rows, with whatever the day holds beyond them under `''`:
 * turns from before models were recorded, or a field a runtime only reports
 * in its totals.
 */
function modelsOfDay(bucket) {
    const rows = Object.entries(bucket?.models || {}).map(([name, tally]) => [name, add(blank(), tally)]);
    const placed = rows.reduce((sum, [, tally]) => add(sum, tally), blank());
    const rest = blank();
    let any = false;
    for (const field of FIELDS) {
        rest[field] = Math.max(0, num(bucket?.[field]) - placed[field]);
        if (rest[field] > 1e-9) any = true;
    }
    if (any) {
        const known = rows.find(([name]) => name === '');
        if (known) add(known[1], rest);
        else rows.push(['', rest]);
    }
    return rows;
}

/**
 * Everything the page draws for one range and filter.
 *
 * `history` is `{ [runtime:account]: { [day]: bucket } }` as the main process
 * hands it over. The answer has the chart's columns (`slots`), a row per
 * runtime with its own column figures, the totals, the sessions counted, the
 * model rows, and the non-empty columns newest first for the Day table.
 *
 * Within the past 24 hours a model's share of an hour is its share of that
 * day: models are kept per day, not per hour, and the hour's own totals are
 * still exact.
 */
export function aggregate(history, { range = '30d', provider = 'all', account = 'all', now = Date.now() } = {}) {
    const slots = slotsFor(range, now);
    const hourly = range === '24h';
    const providers = new Map();
    const models = new Map();
    const columns = slots.map(() => blank());
    const totals = blank();
    const sessions = new Set();

    for (const [key, days] of Object.entries(history || {})) {
        const { provider: runtime, accountId } = splitKey(key);
        if (provider !== 'all' && runtime !== provider) continue;
        if (account !== 'all' && accountId !== account) continue;

        let row = providers.get(runtime);
        if (!row) {
            row = { provider: runtime, totals: blank(), sessions: new Set(), columns: slots.map(() => blank()) };
            providers.set(runtime, row);
        }

        const dayModels = new Map();
        slots.forEach((slot, index) => {
            const bucket = days?.[slot.day];
            if (!bucket) return;
            const tally = hourly ? bucket.hours?.[slot.hour] : bucket;
            if (!tally) return;

            add(row.columns[index], tally);
            add(row.totals, tally);
            add(columns[index], tally);
            add(totals, tally);
            for (const id of bucket.convs || []) {
                row.sessions.add(`${key}|${id}`);
                sessions.add(`${key}|${id}`);
            }

            if (!dayModels.has(slot.day)) dayModels.set(slot.day, modelsOfDay(bucket));
            const scale = hourly
                ? (field) => (num(bucket[field]) > 0 ? num(tally[field]) / num(bucket[field]) : 0)
                : null;
            for (const [name, part] of dayModels.get(slot.day)) {
                const id = `${runtime}|${name}`;
                const entry = models.get(id) || { provider: runtime, model: name, totals: blank() };
                add(entry.totals, part, scale);
                models.set(id, entry);
            }
        });
    }

    const rows = [...providers.values()]
        .filter(row => row.totals.turns > 0)
        .map(row => ({ ...row, sessions: row.sessions.size }));

    return {
        slots,
        hourly,
        providers: rows,
        totals,
        sessions: sessions.size,
        models: [...models.values()].filter(entry => entry.totals.turns > 1e-9 || processed(entry.totals) > 0),
        columns: slots.map((slot, index) => ({ slot, totals: columns[index] }))
            .filter(column => column.totals.turns > 0)
            .reverse(),
    };
}

/** The runtimes and accounts that appear anywhere in the history, for the menus. */
export function sourcesOf(history) {
    const out = new Map();
    for (const key of Object.keys(history || {})) {
        const { provider, accountId } = splitKey(key);
        if (!out.has(provider)) out.set(provider, new Set());
        out.get(provider).add(accountId);
    }
    return out;
}

/** `4.01B`, `288M`, `13.3M`, `11M`, `950`: three figures at most, no trailing zeros. */
export function formatTokens(n) {
    const value = num(n);
    const abs = Math.abs(value);
    const scaled = (div, unit) => {
        const x = value / div;
        const digits = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2;
        return `${Number(x.toFixed(digits))}${unit}`;
    };
    if (abs >= 1e9) return scaled(1e9, 'B');
    if (abs >= 1e6) return scaled(1e6, 'M');
    if (abs >= 1e3) return scaled(1e3, 'k');
    return String(Math.round(value));
}

/** Dollars to the cent, and a tiny figure said as under a cent rather than $0.00. */
export function formatUsd(n, { short = false } = {}) {
    const value = num(n);
    if (value > 0 && value < 0.01) return '<$0.01';
    if (short && value >= 1000) return `$${formatTokens(value)}`;
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export const formatShare = (part, whole) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '0%');

/**
 * The value axis: a round step, four of them reaching past the top value,
 * so the gridlines land on figures a person would write down.
 */
export function niceTicks(max, count = 4) {
    if (!(max > 0)) return [0, 1, 2, 3, 4].slice(0, count + 1).map(n => n * 0.25);
    const raw = max / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s * count >= max) || 10 * power;
    return Array.from({ length: count + 1 }, (_, index) => Math.round(index * step * 1e6) / 1e6);
}

/**
 * A smooth line through the points that never overshoots them: monotone
 * cubic interpolation (Fritsch and Carlson), so a run of zeros between two
 * busy days stays on the floor instead of dipping under it.
 */
export function monotonePath(points) {
    const n = points.length;
    if (n === 0) return '';
    if (n === 1) return `M${points[0][0]},${points[0][1]}`;
    const dx = [];
    const slope = [];
    for (let i = 0; i < n - 1; i += 1) {
        dx[i] = points[i + 1][0] - points[i][0];
        slope[i] = dx[i] === 0 ? 0 : (points[i + 1][1] - points[i][1]) / dx[i];
    }
    const tangent = [slope[0]];
    for (let i = 1; i < n - 1; i += 1) {
        if (slope[i - 1] * slope[i] <= 0) {
            tangent[i] = 0;
        } else {
            tangent[i] = (3 * (dx[i - 1] + dx[i]))
                / ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i]);
        }
    }
    tangent[n - 1] = slope[n - 2];
    const f = (v) => Math.round(v * 100) / 100;
    let d = `M${f(points[0][0])},${f(points[0][1])}`;
    for (let i = 0; i < n - 1; i += 1) {
        const third = dx[i] / 3;
        d += `C${f(points[i][0] + third)},${f(points[i][1] + tangent[i] * third)}`
            + ` ${f(points[i + 1][0] - third)},${f(points[i + 1][1] - tangent[i + 1] * third)}`
            + ` ${f(points[i + 1][0])},${f(points[i + 1][1])}`;
    }
    return d;
}
