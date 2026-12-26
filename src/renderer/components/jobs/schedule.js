import { Activity01Icon, Calendar03Icon, Clock01Icon, WebhookIcon, ZapIcon } from 'hugeicons-react';

/**
 * Shared time and schedule helpers for the Schedules page, editor, and template library.
 */

/** "in 12m", "in 3h 5m", or a short date and time. */
export function when(stamp, now = Date.now()) {
    if (!stamp) return '';
    const delta = stamp - now;
    if (delta > 0 && delta < 86400000) {
        const minutes = Math.max(1, Math.round(delta / 60000));
        if (minutes < 60) return `in ${minutes}m`;
        const hours = Math.floor(minutes / 60);
        const rem = minutes % 60;
        return rem ? `in ${hours}h ${rem}m` : `in ${hours}h`;
    }
    if (delta <= 0 && delta > -86400000) {
        const minutes = Math.round(-delta / 60000);
        if (minutes < 1) return 'just now';
        if (minutes < 60) return `${minutes}m ago`;
        return `${Math.floor(minutes / 60)}h ago`;
    }
    return new Date(stamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** A moment in full, for the schedule preview: "Tue, Dec 2, 09:00". */
export function moment(stamp) {
    return new Date(stamp).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function duration(run) {
    if (!run?.startedAt) return '';
    const end = run.endedAt || Date.now();
    const seconds = Math.max(0, Math.round((end - run.startedAt) / 1000));
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export function describeEvery(ms) {
    if (ms % 86400000 === 0) return `${ms / 86400000}d`;
    if (ms % 3600000 === 0) return `${ms / 3600000}h`;
    return `${Math.round(ms / 60000)}m`;
}

/** Split a millisecond interval or shorthand ("30m", "2h", "1d") into { value, unit }. */
export function parseEveryParts(input) {
    if (typeof input === 'number' && Number.isFinite(input) && input > 0) {
        if (input % 86400000 === 0) return { value: String(input / 86400000), unit: 'd' };
        if (input % 3600000 === 0) return { value: String(input / 3600000), unit: 'h' };
        return { value: String(Math.max(1, Math.round(input / 60000))), unit: 'm' };
    }
    const found = /^(\d+)\s*(m|h|d)$/i.exec(String(input || '').trim());
    if (found) return { value: found[1], unit: found[2].toLowerCase() };
    return { value: '1', unit: 'h' };
}

/** Format a timestamp as a local datetime-local input value (YYYY-MM-DDTHH:MM). */
export function localDateTime(stamp) {
    const date = new Date(stamp);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Tomorrow at a given local hour and minute, formatted for datetime-local. */
export function tomorrowAt(hour = 9, minute = 0, now = Date.now()) {
    const date = new Date(now);
    date.setDate(date.getDate() + 1);
    date.setHours(hour, minute, 0, 0);
    return localDateTime(date.getTime());
}

/** Weekdays in display order (Mon through Sun), using cron's 0=Sun..6=Sat numbers. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WORK_DAYS = [1, 2, 3, 4, 5];
export const WEEKEND_DAYS = [0, 6];

const DOW_NAMES = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

function parseDowToken(token) {
    const upper = token.trim().toUpperCase();
    if (/^[0-7]$/.test(upper)) return Number(upper) % 7;
    if (Object.prototype.hasOwnProperty.call(DOW_NAMES, upper)) return DOW_NAMES[upper];
    return null;
}

function parseDowField(field) {
    if (field === '*') return [...ALL_DAYS];
    const picked = new Set();
    for (const part of field.split(',')) {
        const range = part.split('-');
        if (range.length === 1) {
            const day = parseDowToken(range[0]);
            if (day === null) return null;
            picked.add(day);
        } else if (range.length === 2) {
            const start = parseDowToken(range[0]);
            const end = parseDowToken(range[1]);
            if (start === null || end === null || start > end) return null;
            for (let d = start; d <= end; d += 1) picked.add(d);
        } else {
            return null;
        }
    }
    return picked.size > 0 ? [...picked].sort((a, b) => a - b) : null;
}

function sameDaySet(a, b) {
    if (a.length !== b.length) return false;
    const set = new Set(a);
    return b.every(day => set.has(day));
}

function pad2(value) {
    return String(value).padStart(2, '0');
}

/**
 * Turn a standard 5-field cron expression into visual picker state when possible:
 *   "0 9 * * *"     -> { mode: 'daily', time: '09:00', days: [0..6] }
 *   "30 8 * * 1-5"  -> { mode: 'daily', time: '08:30', days: [1..5] }
 *   "0 9 1 * *"     -> { mode: 'monthly', time: '09:00', monthDay: 1 }
 * Returns null for complex cron expressions (handled by Custom cron).
 */
export function parseCronToVisual(expr) {
    const fields = String(expr || '').trim().split(/\s+/);
    if (fields.length !== 5) return null;
    const [minStr, hourStr, dom, month, dow] = fields;
    if (month !== '*') return null;
    if (!/^\d{1,2}$/.test(minStr) || !/^\d{1,2}$/.test(hourStr)) return null;
    const minute = Number(minStr);
    const hour = Number(hourStr);
    if (minute < 0 || minute > 59 || hour < 0 || hour > 23) return null;
    const time = `${pad2(hour)}:${pad2(minute)}`;

    if (dom === '*') {
        const days = parseDowField(dow);
        if (!days) return null;
        return { mode: 'daily', time, days };
    }
    if (dow === '*' && /^\d{1,2}$/.test(dom)) {
        const day = Number(dom);
        if (day >= 1 && day <= 31) return { mode: 'monthly', time, monthDay: day };
    }
    return null;
}

/** Build a 5-field cron expression from time ("HH:MM") and selected day numbers (0..6). */
export function buildCronFromDaily(time, days) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || '').trim());
    const hour = match ? Math.min(23, Math.max(0, Number(match[1]))) : 9;
    const minute = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
    const clean = [...new Set((days || []).map(d => Number(d) % 7))].sort((a, b) => a - b);
    if (clean.length === 0 || sameDaySet(clean, ALL_DAYS)) return `${minute} ${hour} * * *`;
    if (sameDaySet(clean, WORK_DAYS)) return `${minute} ${hour} * * 1-5`;
    if (sameDaySet(clean, WEEKEND_DAYS)) return `${minute} ${hour} * * 0,6`;
    return `${minute} ${hour} * * ${clean.join(',')}`;
}

/** Build a 5-field monthly cron expression from day of month (1..31) and time ("HH:MM"). */
export function buildCronFromMonthly(monthDay, time) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || '').trim());
    const hour = match ? Math.min(23, Math.max(0, Number(match[1]))) : 9;
    const minute = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
    const day = Math.min(31, Math.max(1, Number(monthDay) || 1));
    return `${minute} ${hour} ${day} * *`;
}

export function isSameDaySet(a, b) {
    return sameDaySet(a, b);
}

export const KIND_ICON = {
    every: Clock01Icon,
    cron: Calendar03Icon,
    at: Calendar03Icon,
    heartbeat: Activity01Icon,
    event: ZapIcon,
    webhook: WebhookIcon,
};

/** One click to the repeating intervals people ask for most. */
export const EVERY_PRESETS = ['15m', '30m', '1h', '6h', '1d'];

/** One click to common cron schedules in Custom cron mode. */
export const CRON_PRESETS = [
    { id: 'hourly', expr: '0 * * * *' },
    { id: 'daily', expr: '0 9 * * *' },
    { id: 'weekdays', expr: '0 9 * * 1-5' },
    { id: 'weekly', expr: '0 9 * * 1' },
    { id: 'monthly', expr: '0 9 1 * *' },
];

/** Run statuses to a dot colour, the same ones the Runs page uses. */
export const STATUS_DOT = {
    queued: 'bg-gray-400',
    running: 'bg-blue-500 animate-pulse',
    parked: 'bg-amber-500',
    done: 'bg-emerald-500',
    failed: 'bg-red-500',
    cancelled: 'bg-gray-400 dark:bg-gray-600',
    skipped: 'bg-gray-300 dark:bg-neutral-600',
};

export const LIVE_STATUSES = new Set(['queued', 'running', 'parked']);

/** Selectable chip styling shared across Schedules views. */
export const CHIP = `h-7 px-3 rounded-full text-[11px] font-medium transition-colors outline-none shrink-0
    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25`;
export const CHIP_ON = 'bg-gray-900 text-white dark:bg-white dark:text-gray-900';
export const CHIP_OFF = `bg-black/[0.045] dark:bg-surface-control/85 text-gray-600 dark:text-gray-300
    hover:bg-black/[0.085] dark:hover:bg-surface-hover hover:text-gray-900 dark:hover:text-white`;
