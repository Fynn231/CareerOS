// @vitest-environment node
import { randomBytes, randomUUID } from 'node:crypto';
import { AuthSessionMissingError } from '@supabase/supabase-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { appOrigin, sandboxOrigin } from '@/lib/supabase/sandbox.mjs';
import { attachGuestEmail, finishGuest, startGuest } from './guest-actions';

const deps = vi.hoisted(() => ({ client: vi.fn(), verify: vi.fn(), headers: vi.fn() }));
vi.mock('next/headers', () => ({ headers: deps.headers }));
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error('redirect ' + path); } }));
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: deps.client, getVerifiedUser: deps.verify }));

const guest = { id: randomUUID(), is_anonymous: true, user_metadata: { sandbox_setup: true } };
const linked = { ...guest, email: 'rover@example.test', email_confirmed_at: '2026-12-16T01:00:00Z', is_anonymous: false };
const auth = { getUser: vi.fn(), signInAnonymously: vi.fn(), signOut: vi.fn(), updateUser: vi.fn() };
const session = (user: object) => ({ user, client: { auth }, error: null });
const response = (user: object) => ({ data: { user }, error: null });
function input() {
  const form = new FormData();
  form.set('guest', guest.id);
  form.set('email', linked.email);
  const secret = randomBytes(16).toString('hex');
  form.set('password', secret);
  form.set('confirmPassword', secret);
  return form;
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX', '1');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', sandboxOrigin);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture');
  vi.stubEnv('APP_ORIGIN', appOrigin);
  deps.headers.mockResolvedValue(new Headers({ origin: appOrigin, host: new URL(appOrigin).host }));
  deps.client.mockResolvedValue({ auth });
  auth.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
  auth.signInAnonymously.mockResolvedValue({ data: { user: guest, session: {} }, error: null });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

it.each(['hosted', 'off', 'origin'])('denies all guest mutations before Auth for %s', async mode => {
  if (mode === 'hosted') vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  if (mode === 'off') vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX', undefined);
  if (mode === 'origin') deps.headers.mockResolvedValue(new Headers({ origin: 'https://example.test' }));
  expect(await startGuest()).toHaveProperty('error');
  expect(await attachGuestEmail({}, input())).toHaveProperty('error');
  expect(await finishGuest({}, input())).toHaveProperty('error');
  expect(deps.client).not.toHaveBeenCalled();
  expect(deps.verify).not.toHaveBeenCalled();
});

it('never replaces a signed-in account or starts a guest after an uncertain read', async () => {
  auth.getUser.mockResolvedValueOnce(response(linked)).mockResolvedValueOnce({ data: { user: null }, error: new Error() });
  expect(await startGuest()).toHaveProperty('error');
  expect(await startGuest()).toHaveProperty('error');
  expect(auth.signInAnonymously).not.toHaveBeenCalled();
});

it('clears an unexpected guest identity after sign-in', async () => {
  deps.verify.mockResolvedValue(session({ ...guest, id: randomUUID() }));
  expect(await startGuest()).toHaveProperty('error');
  expect(auth.signOut).toHaveBeenCalledWith({scope:'local'});
});

it('upgrades a verified guest in place without a second signup or data transfer', async () => {
  deps.verify.mockResolvedValueOnce(session(guest)).mockResolvedValueOnce(session(guest))
    .mockResolvedValueOnce(session(linked)).mockResolvedValueOnce(session(linked))
    .mockResolvedValueOnce(session({ ...linked, user_metadata: { sandbox_setup: false } }));
  auth.updateUser.mockResolvedValue(response(linked));
  await expect(startGuest()).rejects.toThrow('redirect /workspace');
  await expect(attachGuestEmail({}, input())).rejects.toThrow('redirect /workspace');
  expect(auth.updateUser).toHaveBeenCalledWith({ email: linked.email });
  expect(await finishGuest({}, input())).toHaveProperty('message');
  expect(auth.updateUser).toHaveBeenCalledTimes(2);
  expect(auth.signInAnonymously).toHaveBeenCalledOnce();
});

it('requires a fresh verified address before allowing the password step', async () => {
  deps.verify.mockResolvedValue(session(guest));
  auth.updateUser.mockResolvedValue(response(guest));
  expect((await attachGuestEmail({}, input())).message).toMatch(/pending/);
  expect(await finishGuest({}, input())).toHaveProperty('error');
  deps.verify.mockResolvedValue(session({ ...linked, email_confirmed_at: null }));
  expect(await finishGuest({}, input())).toHaveProperty('error');
  expect(auth.updateUser).toHaveBeenCalledOnce();
});

it('rejects real domains, duplicate inputs, password mismatch, non-guests and stale tabs', async () => {
  const form = input();
  form.set('email', 'fictional@example.org');
  expect(await attachGuestEmail({}, form)).toHaveProperty('error');
  form.append('email', linked.email);
  expect(await attachGuestEmail({}, form)).toHaveProperty('error');
  form.delete('confirmPassword');
  expect(await finishGuest({}, form)).toHaveProperty('error');
  deps.verify.mockResolvedValue(session({ ...linked, user_metadata: {} }));
  expect(await attachGuestEmail({}, input())).toHaveProperty('error');
  expect(await finishGuest({}, input())).toHaveProperty('error');
  deps.verify.mockResolvedValue(session({ ...guest, id: randomUUID() }));
  expect(await attachGuestEmail({}, input())).toHaveProperty('error');
  deps.verify.mockResolvedValue(session({ ...linked, id: randomUUID() }));
  expect(await finishGuest({}, input())).toHaveProperty('error');
  expect(auth.updateUser).not.toHaveBeenCalled();
});

it('never reports success after an unverified response or account change', async () => {
  deps.verify.mockResolvedValueOnce(session(guest)).mockResolvedValueOnce(session({ ...linked, id: randomUUID() }));
  auth.updateUser.mockResolvedValue(response(linked));
  expect(await attachGuestEmail({}, input())).toHaveProperty('error');
  deps.verify.mockResolvedValueOnce(session(linked)).mockRejectedValueOnce(new Error('private provider detail'));
  const result = await finishGuest({}, input());
  expect(result.error).toMatch(/refresh/);
  expect(result.error).not.toMatch(/provider/);
});
