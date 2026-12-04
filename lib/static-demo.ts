/**
 * True only in the GitHub Pages build (`npm run build:pages`). That build ships the
 * memory-only public demo, so links to backend-only routes (/login, /workspace) are
 * replaced with a plain label instead of pointing at pages that do not exist there.
 */
export const STATIC_DEMO = process.env.NEXT_PUBLIC_CAREEROS_STATIC_DEMO === '1';
