import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Notification03Icon } from 'hugeicons-react';
import { useEnterOn } from '../hooks/useEnter';
import Tooltip from './ui/Tooltip';

/**
 * The bell in the title bar and the panel that hangs off it.
 *
 * Updates live in the sidebar footer now, so this bell is solely for general
 * notifications. Anchored by its right edge so the panel never overflows off
 * the window's corner.
 */

const PANEL_WIDTH = 288;
const EDGE = 8;

/** Placeholder shape, so the panel below reads as the thing it will be. */
// items: { id, title, body, time, unread }

function NotificationItem({ item }) {
    return (
        <button className="w-full flex items-start gap-2 px-2.5 py-2 rounded-xl text-left transition-colors hover:bg-gray-100 dark:hover:bg-surface-hover">
            <span
                aria-hidden="true"
                className={`mt-[7px] w-1.5 h-1.5 rounded-full shrink-0 ${
                    item.unread ? 'bg-blue-500' : 'bg-transparent'
                }`}
            />
            <span className="flex-1 min-w-0">
                <span className="flex items-baseline gap-2">
                    <span className={`flex-1 min-w-0 truncate text-xs ${
                        item.unread
                            ? 'font-medium text-gray-900 dark:text-white'
                            : 'font-medium text-gray-500 dark:text-gray-400'
                    }`}>
                        {item.title}
                    </span>
                    {item.time && (
                        <span className="shrink-0 text-[10px] tabular-nums text-gray-400 dark:text-neutral-500">
                            {item.time}
                        </span>
                    )}
                </span>
                {item.body && (
                    <span className="block mt-0.5 text-[11px] leading-snug text-gray-400 dark:text-neutral-500 truncate">
                        {item.body}
                    </span>
                )}
            </span>
        </button>
    );
}

export default function NotificationsMenu({ items = [], onMarkAllRead }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const btnRef = useRef(null);
    const panelRef = useRef(null);

    // Rendered on a condition rather than mounted, so the entrance is asked
    // for each time it opens. See lib/enterMotion.
    useEnterOn(panelRef, open && 'fade');

    const unread = items.filter(item => item.unread).length;
    const close = useCallback(() => setOpen(false), []);

    // Measured before paint, or the panel shows up at the top-left of the
    // window for a frame on its way to the corner.
    useLayoutEffect(() => {
        if (!open || !btnRef.current) return;
        const rect = btnRef.current.getBoundingClientRect();
        setPos({
            top: rect.bottom + 6,
            right: Math.max(EDGE, window.innerWidth - rect.right),
        });
    }, [open]);

    useEffect(() => {
        if (!open) return;

        const handlePointer = (event) => {
            if (panelRef.current?.contains(event.target)) return;
            if (btnRef.current?.contains(event.target)) return;
            close();
        };
        const handleKey = (event) => { if (event.key === 'Escape') close(); };

        document.addEventListener('mousedown', handlePointer);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('resize', close);
        window.addEventListener('blur', close);
        return () => {
            document.removeEventListener('mousedown', handlePointer);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('resize', close);
            window.removeEventListener('blur', close);
        };
    }, [open, close]);

    return (
        <div className="shrink-0 app-no-drag">
            <Tooltip label="Notifications" enabled={!open}>
                <button
                    ref={btnRef}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label={unread ? `Notifications (${unread} unread)` : 'Notifications'}
                    className={`relative w-8 h-8 flex items-center justify-center rounded-xl transition-colors ${
                        open
                            ? 'bg-gray-200 dark:bg-white/10'
                            : 'bg-transparent hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                    onClick={() => setOpen(prev => !prev)}
                >
                    <Notification03Icon
                        className={`w-4 h-4 ${
                            open
                                ? 'text-gray-900 dark:text-white'
                                : 'text-gray-500 dark:text-gray-400'
                        }`}
                        size={16}
                        strokeWidth={2}
                    />

                    {unread > 0 && (
                        <span
                            aria-hidden="true"
                            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full
                                ring-2 ring-white dark:ring-surface-base bg-blue-500"
                        />
                    )}
                </button>
            </Tooltip>

            {open && createPortal(
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label="Notifications"
                    className="fixed p-1.5 rounded-2xl bg-white dark:bg-surface-control shadow-[0_14px_38px_-8px_rgba(0,0,0,0.16)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.75)] z-[9999] app-no-drag"
                    style={{
                        top: pos?.top ?? -9999,
                        right: pos?.right ?? EDGE,
                        width: PANEL_WIDTH,
                        visibility: pos ? 'visible' : 'hidden',
                    }}
                >
                    {unread > 0 && (
                        <div className="flex justify-end px-1 pt-0.5 pb-1">
                            <button
                                className="text-[10px] font-medium text-gray-400 dark:text-neutral-500
                                    hover:text-gray-900 dark:hover:text-white transition-colors"
                                onClick={() => onMarkAllRead?.()}
                            >
                                Mark all read
                            </button>
                        </div>
                    )}

                    {items.length > 0 ? (
                        <div className="max-h-[280px] overflow-y-auto">
                            {items.map(item => (
                                <NotificationItem key={item.id} item={item} />
                            ))}
                        </div>
                    ) : (
                        <div className="px-2 py-5 text-center text-[11px] text-gray-400 dark:text-neutral-500">
                            No notifications
                        </div>
                    )}
                </div>,
                document.body
            )}
        </div>
    );
}
