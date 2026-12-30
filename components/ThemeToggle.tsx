'use client';
import { useSyncExternalStore } from 'react';
import { THEME_KEY } from './ThemeScript';
import s from './ThemeToggle.module.css';

type Theme = 'light' | 'dark';

function subscribe(onChange: () => void) {
  // The inline script (and this toggle) set data-theme on <html>; follow it as the single source of truth.
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export function ThemeToggle() {
  // null on the server and during hydration, so the control is inert until the real theme is known.
  const theme = useSyncExternalStore<Theme | null>(subscribe, current, () => null);
  function choose(next: Theme) {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage may be blocked; the choice still applies this visit */ }
  }
  const dark = theme === 'dark';
  return <button type="button" className={s.toggle} aria-pressed={dark} disabled={theme === null}
    aria-label="Dark theme" title={dark ? 'Switch to the light theme' : 'Switch to the dark theme'}
    onClick={() => choose(dark ? 'light' : 'dark')}>
    <span className={s.track} aria-hidden="true"><span className={s.knob}>{dark ? '☾' : '☀'}</span></span>
    <span className={s.label}>{dark ? 'Dark' : 'Light'}</span>
  </button>;
}
