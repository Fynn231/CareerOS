import { expect, it } from 'vitest';
import { canAct, revoke, type Authorization } from './authorization-policy';

const now = new Date('2026-12-10T12:00:00Z');
const auth: Authorization = { id: 'a1', applicationIds: ['x', 'y'], actions: ['submit'], grantedAt: '2026-12-10T10:00:00Z', expiresAt: '2026-12-10T18:00:00Z', revokedAt: null, maxActions: 2 };
const why = (a: Authorization | null, id = 'x', used = 0, ready = true, at = now) => {
  const d = canAct(a, id, 'submit', at, used, ready, {rules:[],facts:[]}); return d.allowed ? 'allowed' : d.reason;
};

it('allows only a ready application inside an unexpired, unrevoked batch under its limit', () => {
  expect(why(auth)).toBe('allowed');
});
it('denies with a specific reason in every other case', () => {
  expect(why(null)).toBe('no_authorization');
  expect(why(auth, 'z')).toBe('not_in_batch');
  expect(why(auth, 'x', 0, false)).toBe('not_ready');
  expect(why(auth, 'x', 2)).toBe('limit_reached');
  expect(why(auth, 'x', 0, true, new Date('2026-12-10T18:00:00Z'))).toBe('expired');
  expect(why({ ...auth, actions: [] })).toBe('action_not_granted');
});
it('revocation takes effect immediately and is not reversible by calling it twice', () => {
  const r = revoke(auth, now);
  expect(why(r)).toBe('revoked');
  expect(revoke(r, new Date('2026-12-11T00:00:00Z')).revokedAt).toBe(now.toISOString());
});
