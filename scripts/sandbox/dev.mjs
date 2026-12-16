import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { validateConfig } from '../backend-check.mjs';
import { appOrigin, sandboxOrigin } from '../../lib/supabase/sandbox.mjs';

// Ignore inherited public settings. Never forward seed account passwords.
const settings = parseEnv(readFileSync('.env.sandbox', 'utf8'));
if (settings.NEXT_PUBLIC_CAREEROS_SANDBOX !== '1' || settings.APP_ORIGIN !== appOrigin ||
    settings.NEXT_PUBLIC_SUPABASE_URL !== sandboxOrigin || validateConfig(settings).invalid.length) {
  throw new Error('Invalid sandbox settings. Refusing to start.');
}
const result = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'dev',
  '--hostname', '127.0.0.1', '--port', new URL(appOrigin).port], {
  stdio: 'inherit',
  env: {
    ...process.env, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_CAREEROS_SANDBOX: '1',
    NEXT_PUBLIC_SUPABASE_URL: sandboxOrigin, APP_ORIGIN: appOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
});
process.exitCode = result.status ?? 1;
