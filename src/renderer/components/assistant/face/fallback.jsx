import { useId } from 'react';

/**
 * Lightweight procedural SVG fallback for when WebGL2 is unavailable.
 * Draws each of the 10 abstract shapes with a soft studio gradient and
 * minimal friendly eyes.
 */
export default function FallbackFace({
    shape = 'squircle',
    finish = 'satin',
    from = '#307AF0',
    to = '#38D2F2',
    eye = '#FFFFFF',
    mono = false,
}) {
    const rawId = useId();
    const uid = `af${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
    const fill = mono ? 'currentColor' : `url(#${uid}-grad)`;
    const fillOpacity = !mono && finish === 'glass' ? 0.68 : 1;
    const stroke = !mono && finish === 'glass' ? to : 'none';
    const strokeWidth = !mono && finish === 'glass' ? 2.2 : 0;
    const eyeFill = mono ? 'var(--bg, #ffffff)' : eye;
    const eyeScale = shape === 'halo' ? 0.78 : shape === 'triangle' ? 0.86 : 1;
    const eyeOffsetY = shape === 'triangle' ? 8 : 0;

    const body = () => {
        switch (shape) {
            case 'orb':
                return <circle cx="50" cy="50" r="38" fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={strokeWidth} />;
            case 'triangle':
                return (
                    <path
                        d="M42.5 17 C46 11 54 11 57.5 17 L85 68 C88.5 74.5 84 82 76.5 82 L23.5 82 C16 82 11.5 74.5 15 68 Z"
                        fill={fill}
                        fillOpacity={fillOpacity}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                    />
                );
            case 'pebble':
                return <rect x="8" y="19" width="84" height="62" rx="31" fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={strokeWidth} />;
            case 'arch':
                return <path d="M16 54 A34 34 0 0 1 84 54 L84 74 Q84 86 72 86 L28 86 Q16 86 16 74 Z" fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={strokeWidth} />;
            case 'hex':
                return <polygon points="30,15 70,15 90,50 70,85 30,85 10,50" strokeLinejoin="round" fill={fill} fillOpacity={fillOpacity} stroke={stroke || fill} strokeWidth={strokeWidth || 8} />;
            case 'diamond':
                return <rect x="23" y="23" width="54" height="54" rx="14" transform="rotate(45 50 50)" fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={strokeWidth} />;
            case 'clover':
                return (
                    <g fill={fill} fillOpacity={fillOpacity}>
                        <circle cx="36" cy="36" r="21" />
                        <circle cx="64" cy="36" r="21" />
                        <circle cx="36" cy="64" r="21" />
                        <circle cx="64" cy="64" r="21" />
                        <circle cx="50" cy="50" r="26" />
                    </g>
                );
            case 'spark':
                return (
                    <path
                        d="M50 8 C58 28 72 42 92 50 C72 58 58 72 50 92 C42 72 28 58 8 50 C28 42 42 28 50 8 Z"
                        fill={fill}
                        fillOpacity={fillOpacity}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                    />
                );
            case 'halo':
                return (
                    <>
                        <circle cx="50" cy="50" r="28" fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={strokeWidth} />
                        <ellipse
                            cx="50"
                            cy="52"
                            rx="42"
                            ry="13"
                            fill="none"
                            stroke={mono ? 'currentColor' : to}
                            strokeWidth="4.5"
                            transform="rotate(-18 50 52)"
                        />
                    </>
                );
            case 'squircle':
            default:
                return <rect x="13" y="13" width="74" height="74" rx="26" fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={strokeWidth} />;
        }
    };

    return (
        <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">
            {!mono && (
                <defs>
                    <radialGradient id={`${uid}-grad`} cx="32%" cy="26%" r="78%">
                        <stop offset="0%" stopColor={to} />
                        <stop offset="100%" stopColor={from} />
                    </radialGradient>
                </defs>
            )}
            {body()}
            <g transform={`translate(50 ${50 + eyeOffsetY}) scale(${eyeScale}) translate(-50 -50)`}>
                <rect x="35" y="40.5" width="8" height="15.5" rx="4" fill={eyeFill} />
                <rect x="57" y="40.5" width="8" height="15.5" rx="4" fill={eyeFill} />
            </g>
        </svg>
    );
}
