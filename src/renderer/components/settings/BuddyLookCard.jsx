import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SettingCard from './ui/SettingCard';
import SettingRow, { DIVIDED } from './ui/SettingRow';
import Button from '../ui/Button';
import Reveal from '../ui/Reveal';
import BuddyMarkFace from '../assistant/BuddyMarkFace';
import { useAgents } from '../../hooks/useAgents';
import {
    DEFAULT_EMOJI,
    DEFAULT_LOOK,
    MARK_COLORS,
    MARK_EMOJIS,
    MARK_GLOWS,
    MARK_SHAPES,
    MARK_SIZES,
    MARK_TRAILS,
    colorOf,
    isHex,
    lookAttributes,
    lookFromSettings,
    scaleOf,
} from '../../lib/buddy-look';
import { createTrail } from '../../lib/buddy-trail';
import { useT } from '../../i18n';

const GLYPH = 22;
const PULL = 0.24;
const KEEP = 0.58;

/** How a colour tile is painted: a gradient, a rainbow wheel, or a solid. */
function swatchBackground(option, agentColorId) {
    if (option.id === 'rainbow') {
        return 'conic-gradient(from 0deg, #fb7185, #fbbf24, #4ade80, #38bdf8, #a78bfa, #f472b6, #fb7185)';
    }
    const resolved = option.id === 'agent' ? colorOf('agent', agentColorId) : option;
    if (resolved.from !== resolved.to) {
        return `linear-gradient(135deg, ${resolved.from}, ${resolved.to})`;
    }
    return resolved.from;
}

/**
 * Interactive stage: moving the pointer inside makes the buddy's mark follow
 * with the same spring and trail as on the desktop, so shapes, colours, glow
 * and trails can be tried before closing Settings.
 */
function LookPreview({ look, agentColorId }) {
    const t = useT();
    const stageRef = useRef(null);
    const layerRef = useRef(null);
    const markRef = useRef(null);
    const faceRef = useRef(null);
    const trailRef = useRef(null);
    const [active, setActive] = useState(false);

    const scale = scaleOf(look.size);
    const rainbow = look.color === 'rainbow';
    const looks = useMemo(() => lookAttributes(look, agentColorId), [look, agentColorId]);

    const sim = useRef({
        x: 0, y: 0, vx: 0, vy: 0,
        tx: 0, ty: 0,
        raf: 0, last: 0, ready: false,
        hue: 0, lastAt: null,
        scale, rainbow,
    });
    sim.current.scale = scale;
    sim.current.rainbow = rainbow;

    const centreOf = (x, y, s) => {
        const size = GLYPH * s;
        return { x: x + size / 2, y: y + Math.max(size, GLYPH) / 2 };
    };

    const draw = useCallback(() => {
        const s = sim.current;
        const el = markRef.current;
        if (!el) return;
        el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
        const centre = centreOf(s.x, s.y, s.scale);
        trailRef.current?.move(centre.x, centre.y, true);
        if (s.rainbow) {
            if (s.lastAt) {
                s.hue = (s.hue + Math.hypot(centre.x - s.lastAt.x, centre.y - s.lastAt.y) * 0.55) % 360;
            }
            s.lastAt = centre;
            const hue = `${s.hue.toFixed(0)}deg`;
            el.style.setProperty('--buddy-hue', hue);
            layerRef.current?.style.setProperty('--buddy-hue', hue);
        }
    }, []);

    const tick = useCallback((now) => {
        const s = sim.current;
        const dt = Math.min(3, Math.max(0.1, (now - (s.last || now - 16)) / 16.67));
        s.last = now;
        const ax = (s.tx - s.x) * PULL;
        const ay = (s.ty - s.y) * PULL;
        const keep = KEEP ** dt;
        s.vx = (s.vx + ax * dt) * keep;
        s.vy = (s.vy + ay * dt) * keep;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        let moving = Math.abs(s.tx - s.x) > 0.15 || Math.abs(s.ty - s.y) > 0.15
            || Math.abs(s.vx) > 0.05 || Math.abs(s.vy) > 0.05;
        if (!moving) {
            s.x = s.tx;
            s.y = s.ty;
        }
        draw();
        if (!moving && trailRef.current?.busy()) moving = true;
        s.raf = moving ? requestAnimationFrame(tick) : 0;
    }, [draw]);

    const kick = useCallback(() => {
        const s = sim.current;
        if (!s.raf) {
            s.last = 0;
            s.raf = requestAnimationFrame(tick);
        }
    }, [tick]);

    const placeCenter = useCallback(() => {
        const box = stageRef.current;
        if (!box) return;
        const size = GLYPH * sim.current.scale;
        const x = (box.clientWidth - size) / 2;
        const y = (box.clientHeight - Math.max(size, GLYPH)) / 2;
        sim.current.tx = x;
        sim.current.ty = y;
        if (!sim.current.ready) {
            sim.current.x = x;
            sim.current.y = y;
            sim.current.ready = true;
            draw();
        } else {
            kick();
        }
    }, [draw, kick]);

    useEffect(() => {
        placeCenter();
        const box = stageRef.current;
        if (!box || typeof ResizeObserver !== 'function') return undefined;
        const observer = new ResizeObserver(placeCenter);
        observer.observe(box);
        return () => observer.disconnect();
    }, [placeCenter, scale]);

    useEffect(() => {
        const host = layerRef.current;
        if (!host || look.trail === 'none') {
            trailRef.current = null;
            return undefined;
        }
        const made = createTrail(host, look.trail, { source: faceRef.current, scale });
        const centre = centreOf(sim.current.x, sim.current.y, scale);
        made.reset(centre.x, centre.y);
        trailRef.current = made;
        return () => {
            made.destroy();
            if (trailRef.current === made) trailRef.current = null;
        };
    }, [look.trail, look.shape, look.emoji, look.color, scale]);

    useEffect(() => () => {
        cancelAnimationFrame(sim.current.raf);
        sim.current.raf = 0;
    }, []);

    const onPointerMove = (event) => {
        const box = stageRef.current;
        if (!box) return;
        const rect = box.getBoundingClientRect();
        const size = GLYPH * sim.current.scale;
        const x = Math.max(8, Math.min(rect.width - size - 8, event.clientX - rect.left + 12));
        const y = Math.max(8, Math.min(rect.height - Math.max(size, GLYPH) - 8, event.clientY - rect.top + 12));
        sim.current.tx = x;
        sim.current.ty = y;
        setActive(true);
        kick();
    };

    const onPointerLeave = () => {
        setActive(false);
        placeCenter();
    };

    return (
        <div
            ref={stageRef}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            style={looks.style}
            data-glow={looks['data-glow']}
            data-rainbow={looks['data-rainbow']}
            className="relative h-32 w-full rounded-xl overflow-hidden select-none
                bg-[#0d0e14] border border-gray-200 dark:border-neutral-700/80 cursor-crosshair"
        >
            <div
                className="absolute inset-0 opacity-25 pointer-events-none"
                style={{
                    backgroundImage: 'radial-gradient(rgb(255 255 255 / 0.28) 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                }}
            />
            <div ref={layerRef} className="buddy-trail-layer" aria-hidden="true" />
            <div ref={markRef} className="buddy-mark pointer-events-none">
                <div className="buddy-glyph buddy-glyph-arrow">
                    <span ref={faceRef} className="buddy-face buddy-face-arrow">
                        <BuddyMarkFace shape={look.shape} emoji={look.emoji} />
                    </span>
                </div>
            </div>
            <span
                className={`absolute bottom-2 right-3 text-[11px] text-white/40 pointer-events-none transition-opacity duration-200 ${active ? 'opacity-0' : 'opacity-100'}`}
            >
                {t('settings.buddyLook.previewHint')}
            </span>
        </div>
    );
}

const TILE_BASE = 'group flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border transition-all cursor-pointer';
const tileClass = (selected) => `${TILE_BASE} ${selected
    ? 'border-gray-900 dark:border-white bg-gray-100/80 dark:bg-neutral-800 ring-1 ring-gray-900 dark:ring-white'
    : 'border-gray-200 dark:border-neutral-700/80 hover:border-gray-300 dark:hover:border-neutral-600'}`;

const pillClass = (selected) => `px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${selected
    ? 'border-gray-900 dark:border-white bg-gray-900 text-white dark:bg-white dark:text-neutral-900'
    : 'border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-neutral-600'}`;

const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Appearance settings for the Buddy cursor (the second pointer that follows
 * the real cursor): shape, colour (solids, gradients, rainbow, agent colour,
 * or any hex), trail, size and glow, with a live spring preview.
 */
export default function BuddyLookCard({ settings, update }) {
    const t = useT();
    const { agents, selectedAgentId } = useAgents();
    const look = useMemo(() => lookFromSettings(settings), [settings]);
    const [emojiInput, setEmojiInput] = useState(look.emoji);

    useEffect(() => setEmojiInput(look.emoji), [look.emoji]);

    const buddyAgentId = settings?.buddyAgent || selectedAgentId;
    const agentColorId = useMemo(
        () => (agents || []).find(agent => agent.id === buddyAgentId)?.color || '',
        [agents, buddyAgentId],
    );

    const previewAttrs = useMemo(() => lookAttributes(look, agentColorId), [look, agentColorId]);
    const customHex = isHex(look.color) ? look.color : '#a78bfa';
    const isCustomColor = isHex(look.color);
    const isDefault = look.color === DEFAULT_LOOK.color
        && look.shape === DEFAULT_LOOK.shape
        && look.trail === DEFAULT_LOOK.trail
        && look.size === DEFAULT_LOOK.size
        && look.glow === DEFAULT_LOOK.glow;

    const saveEmoji = (raw) => {
        const clean = String(raw || '').replace(/[\s<>&"'`]/g, '');
        const kept = Array.from(clean).slice(0, 8).join('') || DEFAULT_EMOJI;
        setEmojiInput(kept);
        if (kept !== look.emoji) update({ buddyMarkEmoji: kept });
    };

    const randomize = () => {
        const shape = pickRandom(MARK_SHAPES).id;
        const color = pickRandom(MARK_COLORS).id;
        const trail = pickRandom(MARK_TRAILS.filter(id => id !== 'none'));
        const glow = pickRandom(['soft', 'neon']);
        const emoji = shape === 'emoji' ? pickRandom(MARK_EMOJIS) : look.emoji;
        update({
            buddyMarkShape: shape,
            buddyMarkColor: color,
            buddyMarkTrail: trail,
            buddyMarkGlow: glow,
            ...(shape === 'emoji' ? { buddyMarkEmoji: emoji } : {}),
        });
    };

    const reset = () => {
        update({
            buddyMarkColor: DEFAULT_LOOK.color,
            buddyMarkShape: DEFAULT_LOOK.shape,
            buddyMarkEmoji: DEFAULT_LOOK.emoji,
            buddyMarkTrail: DEFAULT_LOOK.trail,
            buddyMarkSize: DEFAULT_LOOK.size,
            buddyMarkGlow: DEFAULT_LOOK.glow,
        });
    };

    return (
        <SettingCard>
            <SettingRow
                align="center"
                title={t('settings.buddyLook.title')}
                description={t('settings.buddyLook.desc')}
                control={(
                    <div className="flex items-center gap-2">
                        {!isDefault && (
                            <Button size="sm" variant="ghost" onClick={reset}>
                                {t('settings.buddyLook.reset')}
                            </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={randomize}>
                            {t('settings.buddyLook.randomize')}
                        </Button>
                    </div>
                )}
            >
                <div className="mt-3">
                    <LookPreview look={look} agentColorId={agentColorId} />
                </div>
            </SettingRow>

            <SettingRow
                className={DIVIDED}
                title={t('settings.buddyLook.shape')}
                description={t('settings.buddyLook.shapeDesc')}
            >
                <div
                    className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(88px,1fr))]"
                    style={previewAttrs.style}
                    data-glow={previewAttrs['data-glow']}
                    id="buddy-shape-selector"
                >
                    {MARK_SHAPES.map(({ id }) => {
                        const selected = look.shape === id;
                        return (
                            <button
                                key={id}
                                type="button"
                                className={tileClass(selected)}
                                data-buddy-shape={id}
                                onClick={() => update({ buddyMarkShape: id })}
                            >
                                <span
                                    className="h-8 w-8 flex items-center justify-center rounded-lg bg-[#0d0e14]"
                                    style={{ '--mark-size': '1.05' }}
                                >
                                    <span className="buddy-face-arrow inline-flex items-center justify-center">
                                        <BuddyMarkFace shape={id} emoji={look.emoji} />
                                    </span>
                                </span>
                                <span className={`text-xs leading-tight ${selected ? 'font-bold text-gray-900 dark:text-white' : 'font-medium text-gray-600 dark:text-gray-400'}`}>
                                    {t(`settings.buddyLook.shape.${id}`)}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <Reveal open={look.shape === 'emoji'}>
                    <div className="mt-3 pt-3 border-t border-gray-200/70 dark:border-neutral-800 flex flex-wrap items-center gap-2">
                        <div className="flex flex-wrap gap-1.5">
                            {MARK_EMOJIS.map((glyph) => (
                                <button
                                    key={glyph}
                                    type="button"
                                    onClick={() => update({ buddyMarkEmoji: glyph })}
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-base border transition-all cursor-pointer ${look.emoji === glyph
                                        ? 'border-gray-900 dark:border-white bg-gray-100 dark:bg-neutral-800 scale-105'
                                        : 'border-gray-200 dark:border-neutral-700 hover:border-gray-400 dark:hover:border-neutral-500'
                                    }`}
                                >
                                    {glyph}
                                </button>
                            ))}
                        </div>
                        <input
                            type="text"
                            value={emojiInput}
                            maxLength={12}
                            onChange={event => setEmojiInput(event.target.value)}
                            onBlur={() => saveEmoji(emojiInput)}
                            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                            placeholder={t('settings.buddyLook.emojiPlaceholder')}
                            aria-label={t('settings.buddyLook.emojiInput')}
                            className="w-24 px-2.5 py-1.5 rounded-lg text-sm text-center bg-white dark:bg-neutral-800
                                border border-gray-300 dark:border-neutral-700 text-gray-900 dark:text-gray-100 outline-none"
                        />
                    </div>
                </Reveal>
            </SettingRow>

            <SettingRow
                className={DIVIDED}
                title={t('settings.buddyLook.color')}
                description={t('settings.buddyLook.colorDesc')}
            >
                <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(84px,1fr))]" id="buddy-color-selector">
                    {MARK_COLORS.map((option) => {
                        const selected = look.color === option.id;
                        return (
                            <button
                                key={option.id}
                                type="button"
                                className={tileClass(selected)}
                                data-buddy-color={option.id}
                                onClick={() => update({ buddyMarkColor: option.id })}
                            >
                                <span
                                    className="w-7 h-7 rounded-full ring-1 ring-black/15 dark:ring-white/20 shadow-sm"
                                    style={{ background: swatchBackground(option, agentColorId) }}
                                />
                                <span className={`text-xs leading-tight text-center ${selected ? 'font-bold text-gray-900 dark:text-white' : 'font-medium text-gray-600 dark:text-gray-400'}`}>
                                    {t(`settings.buddyLook.color.${option.id}`)}
                                </span>
                            </button>
                        );
                    })}

                    <label
                        className={tileClass(isCustomColor)}
                        data-buddy-color="custom"
                    >
                        <span
                            className="relative w-7 h-7 rounded-full ring-1 ring-black/15 dark:ring-white/20 shadow-sm overflow-hidden flex items-center justify-center"
                            style={{ background: isCustomColor ? customHex : 'conic-gradient(from 90deg, #ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ef4444)' }}
                        >
                            <input
                                type="color"
                                value={customHex}
                                onChange={event => update({ buddyMarkColor: event.target.value.toLowerCase() })}
                                aria-label={t('settings.buddyLook.color.custom')}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                            />
                        </span>
                        <span className={`text-xs leading-tight text-center ${isCustomColor ? 'font-bold text-gray-900 dark:text-white' : 'font-medium text-gray-600 dark:text-gray-400'}`}>
                            {t('settings.buddyLook.color.custom')}
                        </span>
                    </label>
                </div>
            </SettingRow>

            <SettingRow
                className={DIVIDED}
                title={t('settings.buddyLook.trail')}
                description={t('settings.buddyLook.trailDesc')}
            >
                <div className="flex flex-wrap gap-2" id="buddy-trail-selector">
                    {MARK_TRAILS.map((id) => (
                        <button
                            key={id}
                            type="button"
                            className={pillClass(look.trail === id)}
                            data-buddy-trail={id}
                            onClick={() => update({ buddyMarkTrail: id })}
                        >
                            {t(`settings.buddyLook.trail.${id}`)}
                        </button>
                    ))}
                </div>
            </SettingRow>

            <SettingRow
                className={DIVIDED}
                title={t('settings.buddyLook.finish')}
                description={t('settings.buddyLook.finishDesc')}
            >
                <div className="flex flex-wrap items-center gap-6">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            {t('settings.buddyLook.size')}
                        </span>
                        <div className="flex gap-1.5" id="buddy-size-selector">
                            {MARK_SIZES.map(({ id }) => (
                                <button
                                    key={id}
                                    type="button"
                                    className={pillClass(look.size === id)}
                                    data-buddy-size={id}
                                    onClick={() => update({ buddyMarkSize: id })}
                                >
                                    {t(`settings.buddyLook.size.${id}`)}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            {t('settings.buddyLook.glow')}
                        </span>
                        <div className="flex gap-1.5" id="buddy-glow-selector">
                            {MARK_GLOWS.map((id) => (
                                <button
                                    key={id}
                                    type="button"
                                    className={pillClass(look.glow === id)}
                                    data-buddy-glow={id}
                                    onClick={() => update({ buddyMarkGlow: id })}
                                >
                                    {t(`settings.buddyLook.glow.${id}`)}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </SettingRow>
        </SettingCard>
    );
}
