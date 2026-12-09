import { expect, it } from 'vitest';
import { claimFacts, fieldFacts, needsConfirmation, type Fact } from './candidate-facts';
import { checkCoverLetter } from './cover-letter-check';
import { checkReadiness } from './readiness-gate';

const facts: Fact[] = [
  { key: 'email', value: 'a@example.com', provenance: 'owner_confirmed', category: 'field' },
  { key: 'phone', value: '555-0100', provenance: 'inferred', category: 'field' },
  { key: 'sql', value: 'SQL', provenance: 'owner_confirmed', category: 'tool' },
  { key: 'k8s', value: 'Kubernetes', provenance: 'document', category: 'tool' },
  { key: 'sec', value: 'Security+', provenance: 'owner_confirmed', category: 'credential' },
];
it('uses only owner-confirmed facts for form fields and claims', () => {
  expect(fieldFacts(facts)).toEqual({ email: 'a@example.com' });
  const c = claimFacts(facts);
  expect(c.tools).toEqual(['SQL']);
  expect(c.credentials).toEqual(['Security+']);
});
it('lists unconfirmed facts for the owner to confirm', () => {
  expect(needsConfirmation(facts).map(f => f.key)).toEqual(['phone', 'k8s']);
});
it('flows into the readiness gate and the claim checker', () => {
  const r = checkReadiness([{ key: 'email', label: 'Email', kind: 'fact' }, { key: 'phone', label: 'Phone', kind: 'fact' }], fieldFacts(facts), true);
  expect(r.needsOwner.map(f => f.key)).toEqual(['phone']);
  const flagged = checkCoverLetter('I am an expert in Kubernetes.', 'Acme', claimFacts(facts));
  expect(flagged[0].problem).toBe('unsupported_claim');
});
