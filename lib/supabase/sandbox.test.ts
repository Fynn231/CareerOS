import { afterEach, expect, it, vi } from 'vitest';
import { sandboxFetch, sandboxOrigin, transportOptions } from './sandbox.mjs';
import { getSupabasePublicConfig } from './config';
import { checkBackend } from '../../scripts/backend-check.mjs';
import { loadDiscoveryFeed, fetchSelectedJob, fetchQualificationJobText } from '../job-discovery-server';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function enable(url: string) {
  vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX', '1');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', url);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture');
}

it.each(['https://example.supabase.co', 'http://127.0.0.1:54321', 'http://127.0.0.1.test:55421',
  'http://127.0.0.1:55421@example.test', 'http://user@127.0.0.1:55421', 'http://2130706433:55421',
  sandboxOrigin + '/x/..', sandboxOrigin + '?', sandboxOrigin + '#', ' ' + sandboxOrigin,
])('refuses %s before creating a client or sending a diagnostic', async url => {
  enable(url);
  const fetcher = vi.fn();
  expect(getSupabasePublicConfig()).toBeNull();
  expect((await checkBackend(process.env, fetcher)).code).toBe(1);
  expect(fetcher).not.toHaveBeenCalled();
});

it('pins the sandbox transport, rejects redirects and refuses malformed mode flags', async () => {
  enable(sandboxOrigin);
  expect(getSupabasePublicConfig()?.url).toBe(sandboxOrigin);
  expect(transportOptions().global?.fetch).toBe(sandboxFetch);
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  await sandboxFetch(sandboxOrigin + '/auth/v1/user', { redirect: 'follow' });
  expect(fetcher).toHaveBeenCalledWith(sandboxOrigin + '/auth/v1/user', { redirect: 'error' });
  await expect(sandboxFetch(new Request('https://example.test'))).rejects.toThrow('refused');
  expect(fetcher).toHaveBeenCalledTimes(1);
  vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX', 'false');
  expect(getSupabasePublicConfig()).toBeNull();
});

it('prevents live feed, detail and qualification requests even on a direct action call', async () => {
  enable(sandboxOrigin);
  const fetcher = vi.fn();
  const source = 'greenhouse:figma';
  expect((await loadDiscoveryFeed(source, { fetcher })).error).toBeTruthy();
  await expect(fetchSelectedJob(source, '42', { fetcher })).rejects.toThrow();
  expect((await fetchQualificationJobText(source, '42', { fetcher })).status).toBe('unavailable');
  expect(fetcher).not.toHaveBeenCalled();
});
