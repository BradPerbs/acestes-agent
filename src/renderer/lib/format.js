import { localeTag, translate } from '../i18n';

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

export function formatSize(bytes) {
    const value = Number(bytes) || 0;
    if (value <= 0) return '0 B';

    const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), SIZE_UNITS.length - 1);
    const scaled = value / 1024 ** exponent;
    // Bytes are always whole; larger units read better with one decimal.
    const decimals = exponent === 0 ? 0 : scaled < 10 ? 1 : scaled < 100 ? 1 : 0;

    return `${scaled.toFixed(decimals)} ${SIZE_UNITS[exponent]}`;
}

export function formatSpeed(bytesPerSecond) {
    if (!bytesPerSecond || bytesPerSecond < 1) return '';
    return `${formatSize(bytesPerSecond)}/s`;
}

export function formatEta(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '';
    if (seconds < 1) return 'a moment';
    if (seconds < 60) return `${Math.round(seconds)}s`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ${Math.round(seconds % 60)}s`;

    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
}

const DAY = 24 * 60 * 60 * 1000;

/** Recent files show a time; older ones a date, the same trick `ls -l` uses. */
export function formatDate(timestamp) {
    if (!timestamp) return '-';

    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '-';

    const age = Date.now() - timestamp;
    if (age >= 0 && age < 180 * DAY) {
        return date.toLocaleDateString(localeTag(), {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    }

    return date.toLocaleDateString(localeTag(), { year: 'numeric', month: 'short', day: '2-digit' });
}

export function formatDateTime(timestamp) {
    if (!timestamp) return '-';
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString(localeTag());
}

const relativeFormatters = new Map();

function relativeFormatter(tag) {
    if (!relativeFormatters.has(tag)) {
        relativeFormatters.set(tag, new Intl.RelativeTimeFormat(tag, { numeric: 'auto' }));
    }
    return relativeFormatters.get(tag);
}

/**
 * Short relative timestamp ("just now", "5 minutes ago", "yesterday", "3 days ago").
 * Uses calendar-day boundaries once an event is from an earlier day and more than a
 * few hours old so "yesterday" reads naturally instead of a full date and clock time.
 */
export function formatRelativeTime(timestamp, now = Date.now()) {
    if (!timestamp) return '-';
    const ms = new Date(timestamp).getTime();
    if (Number.isNaN(ms)) return '-';

    const age = now - ms;
    if (age < 60_000) return translate('monitor.justNow');

    const rtf = relativeFormatter(localeTag());
    const minutes = Math.floor(age / 60_000);
    if (minutes < 60) return rtf.format(-minutes, 'minute');

    const startOfDay = (t) => {
        const d = new Date(t);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    };
    const dayDiff = Math.round((startOfDay(now) - startOfDay(ms)) / DAY);
    const hours = Math.floor(minutes / 60);

    if (dayDiff <= 0 || (dayDiff === 1 && hours < 6)) {
        return rtf.format(-hours, 'hour');
    }

    if (dayDiff < 30) return rtf.format(-dayDiff, 'day');

    const months = Math.floor(dayDiff / 30);
    if (months < 12) return rtf.format(-months, 'month');

    return rtf.format(-Math.floor(dayDiff / 365), 'year');
}

/**
 * Compact messenger-style timestamp for Bots mode rows: clock time today
 * ("9:41 AM"), "Yesterday", short weekday within the week ("Mon"), or a short
 * month/day for older activity.
 */
export function formatBotTime(timestamp, now = Date.now()) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const ms = date.getTime();
    if (Number.isNaN(ms)) return '';

    const tag = localeTag();
    const nowDate = new Date(now);
    const startOfDay = (value) => {
        const d = new Date(value);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    };
    const dayDiff = Math.round((startOfDay(now) - startOfDay(ms)) / DAY);

    if (dayDiff <= 0) {
        return date.toLocaleTimeString(tag, { hour: 'numeric', minute: '2-digit' });
    }
    if (dayDiff === 1) {
        const label = relativeFormatter(tag).format(-1, 'day');
        return label ? label[0].toUpperCase() + label.slice(1) : 'Yesterday';
    }
    if (dayDiff < 7) {
        return date.toLocaleDateString(tag, { weekday: 'short' });
    }
    if (date.getFullYear() === nowDate.getFullYear()) {
        return date.toLocaleDateString(tag, { month: 'short', day: 'numeric' });
    }
    return date.toLocaleDateString(tag, { month: 'short', day: 'numeric', year: '2-digit' });
}

const RWX = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];

/** Render the permission bits the way `ls -l` does, setuid/sticky included. */
export function formatMode(mode, { isDirectory = false, isSymlink = false } = {}) {
    const bits = (mode || 0) & 0o7777;
    const owner = RWX[(bits >> 6) & 7].split('');
    const group = RWX[(bits >> 3) & 7].split('');
    const other = RWX[bits & 7].split('');

    if (bits & 0o4000) owner[2] = owner[2] === 'x' ? 's' : 'S';
    if (bits & 0o2000) group[2] = group[2] === 'x' ? 's' : 'S';
    if (bits & 0o1000) other[2] = other[2] === 'x' ? 't' : 'T';

    const type = isSymlink ? 'l' : isDirectory ? 'd' : '-';
    return type + owner.join('') + group.join('') + other.join('');
}

export const formatOctal = (mode) => ((mode || 0) & 0o7777).toString(8).padStart(4, '0');
