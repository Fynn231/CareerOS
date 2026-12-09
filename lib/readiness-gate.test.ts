import { expect, it } from 'vitest';
import { checkReadiness } from './readiness-gate';

const req = [
  { key: 'email', label: 'Email', kind: 'fact' as const },
  { key: 'phone', label: 'Phone', kind: 'fact' as const },
  { key: 'auth', label: 'Authorized to work', kind: 'attestation' as const },
];
it('is not ready while a fact is missing, an attestation is open, or no résumé is chosen', () => {
  const r = checkReadiness(req, { email: 'a@example.com' }, false);
  expect(r.ready).toBe(false);
  expect(r.needsOwner.map(f => f.key)).toEqual(['phone', 'auth', 'resume']);
});
it('never fills an attestation from facts, even if a fact exists under the same key', () => {
  const r = checkReadiness(req, { email: 'a@example.com', phone: '555-0100', auth: 'yes' }, true);
  expect(r.fields.find(f => f.key === 'auth')?.state).toBe('needs_owner');
  expect(r.ready).toBe(false);
});
it('is ready only when all facts are filled and there are no attestations left', () => {
  const r = checkReadiness(req.slice(0, 2), { email: 'a@example.com', phone: ' 555-0100 ' }, true);
  expect(r.ready).toBe(true);
  expect(checkReadiness(req.slice(0, 2), { email: '  ', phone: 'x' }, true).ready).toBe(false);
});
