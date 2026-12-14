export const TOAST_CLASS = 'acestes-toast';

/**
 * Toast chrome that follows the app theme via CSS variables (see `.acestes-toast`
 * in input.css). Using variables rather than snapshotting computed RGB at call
 * time means a toast raised on the same click that switches themes or palettes
 * always paints in the new palette, and any visible toast adapts live.
 */
export function toastStyle() {
    return {
        borderRadius: '12px',
        padding: '12px 16px',
        // Inherited rather than restated, so the toasts keep whatever stack the
        // shell is set to instead of drifting out of step with it.
        fontFamily: 'inherit',
        fontSize: '13.5px',
        lineHeight: '1.4',
        maxWidth: '32rem',
        background: 'var(--toast-bg)',
        color: 'var(--toast-fg)',
        border: '1px solid var(--toast-border)',
        boxShadow: 'var(--toast-shadow)',
    };
}

/**
 * How long a toast stays up, in milliseconds.
 *
 * DEFAULT is what a call gets when it does not ask for anything: long enough to
 * read "Key saved" and no longer. MAX is the ceiling every explicit duration is
 * clamped to, because call sites had drifted up to eight seconds, which parks a
 * bubble over the bottom-right corner of the app well after the thing it
 * reports is finished with. Tune the two numbers here rather than at the sixty
 * or so call sites.
 */
export const DEFAULT_TOAST_MS = 1000;
export const MAX_TOAST_MS = 1500;

/**
 * How long a dismissed toast stays mounted while it fades out. The library's
 * own default is a second, which holds the corner (and the position of any
 * toast stacked above it) long after the bubble has finished animating away.
 * The exit animation runs for 0.4s, so this is the whole of it and no more.
 */
export const TOAST_EXIT_MS = 400;

/** Default options passed to `<Toaster>` so every toast matches the active theme. */
export const TOASTER_OPTIONS = {
    className: TOAST_CLASS,
    duration: DEFAULT_TOAST_MS,
    removeDelay: TOAST_EXIT_MS,
    style: toastStyle(),
    success: {
        iconTheme: {
            primary: '#10b981',
            secondary: '#ffffff',
        },
    },
    error: {
        duration: MAX_TOAST_MS,
        iconTheme: {
            primary: '#ef4444',
            secondary: '#ffffff',
        },
    },
};

export const toastOptions = (extra = {}) => {
    const { duration = DEFAULT_TOAST_MS, className, style, ...rest } = extra;
    return {
        className: className ? `${TOAST_CLASS} ${className}` : TOAST_CLASS,
        style: style ? { ...toastStyle(), ...style } : toastStyle(),
        ...rest,
        duration: typeof duration === 'number' ? Math.min(duration, MAX_TOAST_MS) : duration,
    };
};
