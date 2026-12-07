import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import ErrorBoundary from './components/ErrorBoundary';
import { INITIAL_THEME, applyAppColors, readAppColors } from './lib/app-colors';

// Self-hosted UI font, no CDN, so every window works offline and the CSP can stay closed.
import '@fontsource/inter/300.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';

import './input.css';

// Resolve the theme before React's first render. useTheme applies it from an
// effect, which lands *after* the first paint. Anything reading the class
// during render would otherwise see light mode and bake in the wrong colours.
(() => {
    const stored = localStorage.getItem('theme') || INITIAL_THEME;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle(
        'dark',
        stored === 'dark' || stored === 'custom' || (stored === 'system' && prefersDark)
    );

    // The custom theme's colours too, and for the same reason: they are what
    // that theme *is*, so the first paint has to already be in them.
    if (stored !== 'custom') return;
    try {
        applyAppColors(readAppColors(localStorage.getItem('appColors')));
    } catch {
        // An unreadable palette leaves the variables at the app's own colours,
        // which is a working app rather than a half-painted one.
    }
})();

// Screenshot viewers, the buddy overlay and detached assistant windows are
// separate BrowserWindows loading this entry point; lazy-loading each route
// keeps secondary windows (especially the always-on Buddy overlay) from
// loading App, xterm, hugeicons, gsap or monospace fonts.
const hashParams = new URLSearchParams(window.location.hash.slice(1));
const screenshotId = hashParams.get('screenshot');
const assistantWindowId = hashParams.get('assistant');
const buddyOverlay = hashParams.has('buddy');

// The sound of the assistant's notifications, played by whichever window
// main picks, so it is heard once however many are open.
if (!buddyOverlay) {
    window.api?.ai?.onChime?.((chime) => {
        import('./lib/sounds').then(({ playSound }) => playSound(chime?.sound, chime?.volume)).catch(() => {});
    });
}

const ScreenshotView = screenshotId ? lazy(() => import('./components/ScreenshotView')) : null;
const AssistantWindow = assistantWindowId ? lazy(() => import('./components/assistant/AssistantWindow')) : null;
const BuddyOverlay = buddyOverlay ? lazy(() => import('./components/assistant/BuddyOverlay')) : null;
const AppRoot = (!screenshotId && !assistantWindowId && !buddyOverlay) ? lazy(() => import('./AppRoot')) : null;

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        {/* Outside Root, so a throw in the lock screen is caught too. Without
            this a render error takes the whole window down to the body colour
            and says nothing about why. */}
        <ErrorBoundary>
            <Suspense fallback={null}>
                {ScreenshotView
                    ? <ScreenshotView id={screenshotId} />
                    : AssistantWindow
                        ? <AssistantWindow />
                        : BuddyOverlay
                            ? <BuddyOverlay />
                            : <AppRoot />}
            </Suspense>
        </ErrorBoundary>
    </React.StrictMode>
);
