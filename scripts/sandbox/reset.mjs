// A private workdir keeps linked projects, default CLI ports and hosted
// configuration out of scope. Never forward arbitrary flags or print CLI output.
import { sandboxFailure } from './diagnostics.mjs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '@supabase/supabase-js';
import { accounts, fixture } from './fixtures.mjs';
import { validateConfig } from '../backend-check.mjs';

import { appOrigin as origin, sandboxOrigin as url, sandboxFetch } from '../../lib/supabase/sandbox.mjs';
const envFile = '.env.sandbox';
const cwd = mkdtempSync(join(tmpdir(), 'careeros-local-'));

function run(program, args) {
  const result = spawnSync(program, args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, SUPABASE_TELEMETRY_DISABLED: 'true' },
  });
  if (result.status !== 0) throw new Error(sandboxFailure(program, args[0], result));
  return result.stdout.trim();
}

async function seed(key, email, password) {
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: sandboxFetch },
  });
  const { data, error } = await client.auth.signUp({ email, password });
  const verified = await client.auth.getUser();
  if (error || !data.user || !data.session || verified.error || verified.data.user?.id !== data.user.id) throw new Error();
  const { rows, bytes } = fixture(data.user.id);
  const doc = rows.resume_documents[0];
  const bucket = client.storage.from('careeros-resumes');
  if ((await bucket.upload(doc.object_path, bytes, { contentType: doc.mime_type })).error) throw new Error();
  const download = await bucket.download(doc.object_path);
  if (!download.data || !bytes.equals(Buffer.from(await download.data.arrayBuffer()))) throw new Error();
  for (const [table, entries] of Object.entries(rows)) {
    const result = await client.from(table).insert(entries).select('owner_id');
    if (result.error || result.data.length !== entries.length || result.data.some(row => row.owner_id !== data.user.id)) throw new Error();
  }
  if ((await client.auth.signOut()).error) throw new Error();
}

async function reset() {
  if (existsSync(envFile)) throw new Error('Move the previous .env.sandbox aside before resetting this disposable project.');
  const endpoint = run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
  if (!endpoint.startsWith('unix:///')) throw new Error('A local Docker socket is required.');
  const running = run('docker', ['ps', '-a', '--filter', 'label=com.supabase.cli.project=careeros-astra-fictional', '--format', '{{.ID}}']);
  if (running) throw new Error('Local sandbox containers already exist. Stop the earlier disposable project using its own workdir before resetting.');
  const destination = join(cwd, 'supabase', 'migrations');
  mkdirSync(destination, { recursive: true });
  copyFileSync('scripts/sandbox/config.toml', join(cwd, 'supabase/config.toml'));
  copyFileSync('scripts/sandbox/prerequisite.sql', join(destination, '20261014000000_local_prerequisite.sql'));
  for (const file of readdirSync('supabase/migrations').sort()) {
    if (!/^\d{14}_\w+\.sql$/.test(file)) throw new Error('Unexpected migration filename.');
    copyFileSync(join('supabase/migrations', file), join(destination, file));
  }
  copyFileSync('scripts/sandbox/capture.sql', join(destination, '20990101000001_local_capture.sql'));
  copyFileSync('scripts/sandbox/portal.sql', join(destination, '20990101000000_local_portal.sql'));
  run('supabase', ['start']);
  run('supabase', ['db', 'reset', '--local', '--no-seed']);
  const status = JSON.parse(run('supabase', ['status', '-o', 'json']));
  const key = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
  if (status.API_URL !== url || validateConfig({ NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key }).invalid.length) {
    throw new Error('Unexpected local project configuration.');
  }
  const lines = ['NEXT_PUBLIC_CAREEROS_SANDBOX=1', `APP_ORIGIN=${origin}`,
    `NEXT_PUBLIC_SUPABASE_URL=${url}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}`];
  for (const [i, email] of accounts.entries()) {
    const password = randomBytes(24).toString('hex');
    await seed(key, email, password);
    lines.push(`SANDBOX_PASSWORD_${i + 1}=${password}`);
  }
  for (const label of ['GUEST', 'SIGNUP']) {
    lines.push(`SANDBOX_PASSWORD_${label}=${randomBytes(24).toString('hex')}`);
  }
  writeFileSync(envFile, lines.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  console.log('Two fictional owners seeded. Local settings saved privately in .env.sandbox.');
  console.log('Disposable Supabase project directory for stop --workdir:', cwd);
}

reset().catch(error => {
  console.error(error.message?.startsWith('Local ') ? error.message : 'Sandbox reset stopped. Check .env.sandbox, Docker, local migrations and Auth. Do not use a partial seed.');
  console.error('Disposable project directory:', cwd);
  process.exitCode = 1;
});
