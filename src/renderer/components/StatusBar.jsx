import AppResources from './usage/AppResources';

/**
 * The strip along the bottom of the window.
 *
 * Shows what the app itself holds in memory, how many tabs are open, and a
 * coffee cup that keeps the computer from sleeping. Model plan limits live in
 * the chat composer for the selected model and in the sidebar's Usage page.
 */
export default function StatusBar({ tabs }) {
    return (
        <footer
            className="h-5 shrink-0 flex items-center justify-end gap-4 app-no-drag select-none"
            // Tucked into the gutter below the content rather than adding a
            // row of its own: the window's frame already has the room.
            style={{ margin: '-6px 0 -8px' }}
        >
            <AppResources tabs={tabs} />
        </footer>
    );
}
