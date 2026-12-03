import { useId } from 'react';
import { shapeOf } from '../../lib/buddy-look';

/**
 * The buddy's mark as one of its shapes (lib/buddy-look.js), filled with the
 * colour the element around it sets as `--buddy-from` and `--buddy-to`. Drawn
 * in the overlay beside the cursor, and in the settings' preview and picker.
 *
 * The 'heading' shapes are drawn pointing up and turned by `--turn` like the
 * arrow always was; the 'still' ones stay upright. None of them moves on its
 * own at rest: the overlay is up all day, and a shape that wiggled would have
 * the window repainted for as long as it was there.
 */
export default function BuddyMarkFace({ shape = 'arrow', emoji = '', className = 'buddy-arrow' }) {
    const raw = useId();
    // useId's colons are not allowed in a url(#…) reference.
    const id = `bm${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
    const fill = `url(#${id}-fill)`;
    const meta = shapeOf(shape);
    const turn = {
        'data-turn': meta.turn,
        style: meta.offset ? { '--turn-offset': `${meta.offset}deg` } : undefined,
    };

    if (shape === 'emoji') {
        return (
            <span className={`${className} buddy-emoji`} aria-hidden="true" {...turn}>
                {emoji || '\u{1F47E}'}
            </span>
        );
    }

    const defs = (
        <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" style={{ stopColor: 'var(--buddy-from)' }} />
                <stop offset="1" style={{ stopColor: 'var(--buddy-to)' }} />
            </linearGradient>
            {shape === 'orb' && (
                <>
                    <radialGradient id={`${id}-core`} cx="0.38" cy="0.34" r="0.72">
                        <stop offset="0" stopColor="#ffffff" />
                        <stop offset="0.35" style={{ stopColor: 'var(--buddy-from)' }} />
                        <stop offset="1" style={{ stopColor: 'var(--buddy-to)' }} />
                    </radialGradient>
                    <radialGradient id={`${id}-halo`}>
                        <stop offset="0.45" style={{ stopColor: 'var(--buddy-glow)', stopOpacity: 0.55 }} />
                        <stop offset="1" style={{ stopColor: 'var(--buddy-glow)', stopOpacity: 0 }} />
                    </radialGradient>
                </>
            )}
            {shape === 'rocket' && (
                <linearGradient id={`${id}-flame`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fef08a" />
                    <stop offset="0.5" stopColor="#fb923c" />
                    <stop offset="1" stopColor="#ef4444" stopOpacity="0" />
                </linearGradient>
            )}
            {shape === 'ufo' && (
                <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" style={{ stopColor: 'var(--buddy-glow)', stopOpacity: 0.6 }} />
                    <stop offset="1" style={{ stopColor: 'var(--buddy-glow)', stopOpacity: 0 }} />
                </linearGradient>
            )}
        </defs>
    );

    const svg = (viewBox, children) => (
        <svg viewBox={viewBox} className={className} aria-hidden="true" {...turn}>
            {defs}
            {children}
        </svg>
    );

    switch (shape) {
        case 'pointer':
            // The classic cursor, leaning as it always has; outlined so it
            // stands off whatever it is over.
            return svg('0 0 20 20', (
                <path
                    d="M4 1.8 L4 16.6 L7.7 13.2 L10.3 18.6 L12.9 17.4 L10.4 12.1 L15.4 12.1 Z"
                    fill={fill}
                    stroke="rgb(255 255 255 / 0.9)"
                    strokeWidth="1.1"
                    strokeLinejoin="round"
                />
            ));
        case 'plane':
            return svg('0 0 24 24', (
                <>
                    <path d="M12 1.5 L3 20.5 L12 16 Z" fill={fill} />
                    <path d="M12 1.5 L21 20.5 L12 16 Z" fill={fill} />
                    <path d="M12 1.5 L21 20.5 L12 16 Z" fill="rgb(0 0 0 / 0.28)" />
                    <path d="M12 16 L12 22.5 L14.6 18.4 Z" fill="var(--buddy-deep)" />
                    <path d="M12 2.5 L12 16" stroke="rgb(255 255 255 / 0.55)" strokeWidth="0.8" strokeLinecap="round" />
                </>
            ));
        case 'rocket':
            return svg('0 0 24 24', (
                <>
                    <path className="buddy-flame" d="M9.4 17.6 Q12 26 14.6 17.6 Z" fill={`url(#${id}-flame)`} />
                    <path d="M8.2 12.4 L4.6 16.4 L5 19.2 L8.9 17.3 Z" fill="var(--buddy-deep)" />
                    <path d="M15.8 12.4 L19.4 16.4 L19 19.2 L15.1 17.3 Z" fill="var(--buddy-deep)" />
                    <path d="M12 1.4 C15.6 4 16.6 8.6 16.1 13.6 L15.1 18 L8.9 18 L7.9 13.6 C7.4 8.6 8.4 4 12 1.4 Z" fill={fill} />
                    <path d="M12 1.4 C13.2 2.3 14.1 3.4 14.7 4.6 L9.3 4.6 C9.9 3.4 10.8 2.3 12 1.4 Z" fill="rgb(255 255 255 / 0.45)" />
                    <circle cx="12" cy="9.2" r="2.3" fill="#0f172a" stroke="#ffffff" strokeWidth="1.2" />
                    <circle cx="11.3" cy="8.5" r="0.7" fill="rgb(255 255 255 / 0.8)" />
                </>
            ));
        case 'orb':
            return svg('0 0 24 24', (
                <>
                    <circle cx="12" cy="12" r="11.5" fill={`url(#${id}-halo)`} />
                    <circle cx="12" cy="12" r="6.6" fill={`url(#${id}-core)`} />
                    <ellipse cx="9.8" cy="9.4" rx="2" ry="1.3" fill="rgb(255 255 255 / 0.85)" transform="rotate(-30 9.8 9.4)" />
                </>
            ));
        case 'ghost':
            return svg('0 0 24 24', (
                <>
                    <path
                        d="M12 2.5 C7.3 2.5 4.5 6 4.5 10.5 L4.5 20.5 L7 18.6 L9.5 20.5 L12 18.6 L14.5 20.5 L17 18.6 L19.5 20.5 L19.5 10.5 C19.5 6 16.7 2.5 12 2.5 Z"
                        fill={fill}
                    />
                    <ellipse cx="9.3" cy="10.6" rx="1.45" ry="1.95" fill="#111827" />
                    <ellipse cx="14.7" cy="10.6" rx="1.45" ry="1.95" fill="#111827" />
                    <circle cx="9.8" cy="9.9" r="0.5" fill="#ffffff" />
                    <circle cx="15.2" cy="9.9" r="0.5" fill="#ffffff" />
                    <ellipse cx="7.6" cy="13.6" rx="1.2" ry="0.7" fill="rgb(244 114 182 / 0.55)" />
                    <ellipse cx="16.4" cy="13.6" rx="1.2" ry="0.7" fill="rgb(244 114 182 / 0.55)" />
                </>
            ));
        case 'cat':
            return svg('0 0 24 24', (
                <>
                    <path
                        d="M4 9 L4.5 2.8 L9 6.2 C10 5.9 11 5.8 12 5.8 C13 5.8 14 5.9 15 6.2 L19.5 2.8 L20 9 C21 10.5 21.3 12 21.3 13.5 C21.3 18.4 17.2 21.5 12 21.5 C6.8 21.5 2.7 18.4 2.7 13.5 C2.7 12 3 10.5 4 9 Z"
                        fill={fill}
                    />
                    <path d="M5.4 5 L8 7 L5.9 8.7 Z" fill="rgb(244 114 182 / 0.6)" />
                    <path d="M18.6 5 L16 7 L18.1 8.7 Z" fill="rgb(244 114 182 / 0.6)" />
                    <ellipse cx="8.8" cy="12.8" rx="1.3" ry="1.8" fill="#111827" />
                    <ellipse cx="15.2" cy="12.8" rx="1.3" ry="1.8" fill="#111827" />
                    <circle cx="9.2" cy="12.2" r="0.45" fill="#ffffff" />
                    <circle cx="15.6" cy="12.2" r="0.45" fill="#ffffff" />
                    <path d="M11 15.6 L13 15.6 L12 16.8 Z" fill="#f472b6" />
                    <g stroke="rgb(255 255 255 / 0.7)" strokeWidth="0.6" strokeLinecap="round">
                        <path d="M1.6 14.8 L6.4 15.5" />
                        <path d="M2 17.6 L6.5 16.7" />
                        <path d="M22.4 14.8 L17.6 15.5" />
                        <path d="M22 17.6 L17.5 16.7" />
                    </g>
                </>
            ));
        case 'ufo':
            return svg('0 0 24 24', (
                <>
                    <path d="M8.5 14 L5 23.5 L19 23.5 L15.5 14 Z" fill={`url(#${id}-beam)`} />
                    <path d="M7.6 11 C7.6 7.2 9.6 4.6 12 4.6 C14.4 4.6 16.4 7.2 16.4 11 Z" fill="rgb(186 230 253 / 0.85)" stroke="rgb(255 255 255 / 0.6)" strokeWidth="0.5" />
                    <ellipse cx="10.6" cy="7.6" rx="1.1" ry="0.7" fill="rgb(255 255 255 / 0.9)" />
                    <ellipse cx="12" cy="12" rx="10.2" ry="3.7" fill={fill} />
                    <ellipse cx="12" cy="11" rx="7" ry="1.3" fill="rgb(255 255 255 / 0.35)" />
                    <circle cx="6.4" cy="12.6" r="0.95" fill="#fde047" />
                    <circle cx="12" cy="13.5" r="0.95" fill="#fde047" />
                    <circle cx="17.6" cy="12.6" r="0.95" fill="#fde047" />
                </>
            ));
        case 'star':
            return svg('0 0 24 24', (
                <>
                    <path
                        d="M12 1.8 L14.9 8.5 L22.1 9.2 L16.7 14 L18.3 21.1 L12 17.4 L5.7 21.1 L7.3 14 L1.9 9.2 L9.1 8.5 Z"
                        fill={fill}
                        stroke="rgb(255 255 255 / 0.55)"
                        strokeWidth="0.7"
                        strokeLinejoin="round"
                    />
                    <path d="M12 5 L13.3 9.6 L12 9 L10.7 9.6 Z" fill="rgb(255 255 255 / 0.55)" />
                </>
            ));
        case 'heart':
            return svg('0 0 24 24', (
                <>
                    <path
                        d="M12 21 C12 21 3 15.2 3 8.9 C3 5.9 5.3 3.6 8.1 3.6 C9.8 3.6 11.2 4.5 12 5.8 C12.8 4.5 14.2 3.6 15.9 3.6 C18.7 3.6 21 5.9 21 8.9 C21 15.2 12 21 12 21 Z"
                        fill={fill}
                    />
                    <ellipse cx="7.8" cy="8" rx="1.9" ry="1.2" fill="rgb(255 255 255 / 0.6)" transform="rotate(-35 7.8 8)" />
                </>
            ));
        case 'crystal':
            return svg('0 0 24 24', (
                <>
                    <path d="M7 3 L17 3 L21.5 9 L12 22 L2.5 9 Z" fill={fill} />
                    <path d="M7 3 L12 9 L17 3 Z" fill="rgb(255 255 255 / 0.35)" />
                    <path d="M2.5 9 L12 9 L12 22 Z" fill="rgb(255 255 255 / 0.18)" />
                    <path d="M21.5 9 L12 9 L12 22 Z" fill="rgb(0 0 0 / 0.18)" />
                    <path d="M2.5 9 L21.5 9 M7 3 L9.3 9 L12 22 L14.7 9 L17 3" fill="none" stroke="rgb(255 255 255 / 0.5)" strokeWidth="0.6" strokeLinejoin="round" />
                </>
            ));
        case 'arrow':
        default:
            // Slim and notched, so turned like a cursor it reads as pointing, not as a play button.
            return svg('0 0 20 20', (
                <path d="M10 1.4 L16 18 L10 14 L4 18 Z" fill={fill} strokeLinejoin="round" stroke={fill} strokeWidth="1.4" />
            ));
    }
}
