import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ThemeToggle } from './ThemeToggle';
import { THEME_KEY, ThemeScript } from './ThemeScript';

beforeEach(() => { delete document.documentElement.dataset.theme; localStorage.clear(); });
afterEach(() => { delete document.documentElement.dataset.theme; localStorage.clear(); });

it('mirrors the theme chosen before paint and switches it with a pressed state', async () => {
  document.documentElement.dataset.theme = 'light';
  render(<ThemeToggle />);
  const button = await screen.findByRole('button', { name: 'Dark theme' });
  expect(button).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  await userEvent.click(button);
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(localStorage.getItem(THEME_KEY)).toBe('light');
});

it('the pre-paint script applies a saved choice, ignores junk, and falls back to the system preference', () => {
  const run = () => { const { container } = render(<ThemeScript />); new Function(container.querySelector('script')!.innerHTML)(); };
  localStorage.setItem(THEME_KEY, 'dark');
  run();
  expect(document.documentElement.dataset.theme).toBe('dark');
  localStorage.setItem(THEME_KEY, '<img onerror=x>');
  window.matchMedia = ((query: string) => ({ matches: query.includes('dark'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  run();
  expect(document.documentElement.dataset.theme).toBe('dark');
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  run();
  expect(document.documentElement.dataset.theme).toBe('light');
});
