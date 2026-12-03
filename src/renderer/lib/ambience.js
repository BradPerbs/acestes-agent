import { useCallback, useEffect, useState } from 'react';

/**
 * Ambience: a layer of atmosphere over the dark themes, on top of whichever
 * palette is in use. Drawn by CSS from `data-ambience` on the root (see
 * `.ambience-*` in input.css), never on Light, where none of these reads.
 *
 *   aurora     slow coloured light drifting across the window's ground
 *   stars      a faint field of stars behind the sidebar and title bar
 *   grain      film grain over the whole window
 *   scanlines  a CRT's lines over the whole window
 *   vignette   the corners pulled into shadow
 *
 * The window's own, so it is kept beside the theme in localStorage rather
 * than in the agent's settings.
 */
export const AMBIENCES = ['none', 'aurora', 'stars', 'grain', 'scanlines', 'vignette'];

const KEY = 'ambience';
const EVENT = 'acestes-ambience';

export function readAmbience() {
    try {
        const saved = localStorage.getItem(KEY);
        return AMBIENCES.includes(saved) ? saved : 'none';
    } catch {
        return 'none';
    }
}

export function applyAmbience(value) {
    const root = document.documentElement;
    if (!value || value === 'none') root.removeAttribute('data-ambience');
    else root.setAttribute('data-ambience', value);
}

/** The ambience in use, and a way to change it that every reader hears. */
export function useAmbience() {
    const [ambience, setState] = useState(readAmbience);

    useEffect(() => {
        const follow = () => setState(readAmbience());
        window.addEventListener(EVENT, follow);
        window.addEventListener('storage', follow);
        return () => {
            window.removeEventListener(EVENT, follow);
            window.removeEventListener('storage', follow);
        };
    }, []);

    const setAmbience = useCallback((value) => {
        const next = AMBIENCES.includes(value) ? value : 'none';
        try {
            localStorage.setItem(KEY, next);
        } catch {
            // Applied for this session all the same.
        }
        applyAmbience(next);
        setState(next);
        window.dispatchEvent(new Event(EVENT));
    }, []);

    return { ambience, setAmbience };
}
