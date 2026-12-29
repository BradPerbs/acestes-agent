import { useCallback, useEffect, useState } from 'react';
import { Toaster } from 'react-hot-toast';
import App from './App';
import LockScreen from './components/LockScreen';
import { NativeTitleTooltipBridge } from './components/ui/Tooltip';
import { dismissBootSplash } from './lib/boot-splash';
import { TOASTER_OPTIONS } from './lib/toast';
import './lib/mono-fonts';

/**
 * Holds the app behind the lock screen.
 *
 * App is not merely hidden while locked, it is not mounted: mounting it would
 * load hosts and keys and reconnect the previous run's sessions, which is the
 * work the password exists to hold back. Main would refuse those calls anyway,
 * so this keeps the renderer from firing a burst of rejected ones.
 */
export default function AppRoot() {
    const [locked, setLocked] = useState(null); // null while the status is unknown

    useEffect(() => {
        window.api.appLock.status()
            .then(status => setLocked(Boolean(status?.locked)))
            // No status means no lock to satisfy; failing open here matches the
            // module, which treats an unreadable lock file as unset.
            .catch(() => setLocked(false));
    }, []);

    // Re-locking from Settings unmounts App, dropping its tabs with it. The
    // sessions behind them are already torn down in main.
    useEffect(() => window.api.appLock.onLocked?.(() => setLocked(true)), []);

    const unlock = useCallback(() => setLocked(false), []);

    // The boot splash goes once there is something under it: the app, or the
    // lock screen. A child's effects run before this one, so either has
    // rendered by now.
    useEffect(() => {
        if (locked !== null) dismissBootSplash();
    }, [locked]);

    // Nothing until the answer is in, so the lock screen never flashes for
    // someone who has not set a password.
    if (locked === null) return null;
    if (locked) {
        return (
            <>
                <LockScreen onUnlocked={unlock} />
                <NativeTitleTooltipBridge />
            </>
        );
    }

    return (
        <>
            <App />
            <NativeTitleTooltipBridge />
            {/* Errors get the ceiling, everything else the short default. Call
                sites that pass their own duration go through toastOptions,
                which clamps to the same ceiling. */}
            <Toaster
                position="bottom-right"
                toastOptions={TOASTER_OPTIONS}
            />
        </>
    );
}
