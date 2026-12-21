#!/usr/bin/env node
// Builds the memory-only public demo (/, /quest, /tracker) as a static site for GitHub Pages (output: ./out).
//
// Static export cannot include the backend routes (proxy, server actions, auth callback),
// so they are moved out of the route tree for the duration of the build and always
// restored afterwards. App Router ignores folders that start with "_".
import { verifyPages } from './verify-pages.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, renameSync, writeFileSync } from 'node:fs';

const hidden = [
  ['app/login', 'app/_static-hidden-login'],
  ['app/workspace', 'app/_static-hidden-workspace'],
  ['app/auth', 'app/_static-hidden-auth'],
  // Route handlers (application export, résumé library) need a server.
  ['app/api', 'app/_static-hidden-api'],
  // Local resume-bundle tool: works statically, but is an empty screen for public visitors.
  ['app/prepare', 'app/_static-hidden-prepare'],
  ['proxy.ts', 'proxy.static-hidden.ts.txt'],
  ['proxy.test.ts', 'proxy.test.static-hidden.ts.txt'],
];

const restore = () => {
  for (const [original, stash] of hidden) {
    if (existsSync(stash) && !existsSync(original)) renameSync(stash, original);
  }
};

// Recover from an interrupted earlier run before doing anything else.
restore();
for (const [original, stash] of hidden) {
  if (existsSync(stash)) throw new Error(`Refusing to build: both ${original} and ${stash} exist.`);
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { restore(); process.exit(130); });

let status = 1;
try {
  for (const [original, stash] of hidden) if (existsSync(original)) renameSync(original, stash);
  const result = spawnSync('npx', ['next', 'build', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, CAREEROS_STATIC_EXPORT: '1', NEXT_TELEMETRY_DISABLED: '1' },
  });
  status = result.status ?? 1;
} finally {
  restore();
}

if (status === 0) {
  // Not strictly needed with the Actions-based Pages deploy, but keeps `_next/` served
  // if the folder is ever published from a branch (Jekyll skips underscore folders).
  verifyPages('out', process.env.PAGES_BASE_PATH);
  writeFileSync('out/.nojekyll', '');
  console.log('\nStatic demo written to ./out (base path: %s)', process.env.PAGES_BASE_PATH ?? '/CareerOS');
}
process.exit(status);
