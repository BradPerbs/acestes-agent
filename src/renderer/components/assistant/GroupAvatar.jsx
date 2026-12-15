import { memo } from 'react';
import AgentMark from './AgentMark';

/**
 * Stacked avatar for a multi-bot group chat, showing up to 4 member marks
 * cleanly arranged inside a square frame.
 */
function GroupAvatar({ members = [], size = 34, className = '' }) {
    const shown = (members || []).filter(Boolean).slice(0, 4);
    if (shown.length === 0) {
        return (
            <span
                style={{ width: size, height: size }}
                className={`inline-flex items-center justify-center rounded-xl bg-gray-200 dark:bg-white/10 ${className}`}
            />
        );
    }
    if (shown.length === 1) {
        return <AgentMark size={size} look={shown[0]} className={className} />;
    }

    if (shown.length === 2) {
        const markSize = Math.round(size * 0.64);
        return (
            <span
                style={{ width: size, height: size }}
                className={`relative inline-block shrink-0 ${className}`}
            >
                <span className="absolute top-0 left-0 drop-shadow-sm">
                    <AgentMark size={markSize} look={shown[0]} />
                </span>
                <span className="absolute bottom-0 right-0 drop-shadow-sm">
                    <AgentMark size={markSize} look={shown[1]} />
                </span>
            </span>
        );
    }

    const cell = Math.max(12, Math.round(size * 0.5));
    const shownGrid = shown.slice(0, 4);
    return (
        <span
            style={{ width: size, height: size }}
            className={`relative inline-grid grid-cols-2 place-items-center shrink-0 ${className}`}
        >
            {shownGrid.map((member, index) => (
                <span
                    key={member.id || index}
                    className={shownGrid.length === 3 && index === 2 ? 'col-span-2 -mt-1' : ''}
                >
                    <AgentMark size={cell} look={member} />
                </span>
            ))}
        </span>
    );
}

export default memo(GroupAvatar);
