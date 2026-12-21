import type { PolicyDecision } from './operating-policy';
import { fieldFacts, type FactVersion } from './candidate-facts';
import { checkReadiness, type RequiredField } from './readiness-gate';

// A manual review of the actual form. No portal is read and no legal answer is collected.
// A completed attestation is no longer outstanding. A saved fact can never resolve one.
export function reviewPreparation(fields: string, legal: string, saved: boolean, policy?: PolicyDecision) {
  const required: RequiredField[] = [{ key: 'questions', label: 'Required questions', kind: 'fact' }];
  if (legal !== 'none' && legal !== 'personally-completed') {
    required.push({ key: 'legal', label: 'Legal attestations', kind: 'attestation' });
  }
  return checkReadiness(required, { questions: fields === 'reviewed' ? fields : undefined }, saved, policy);
}

export function singleValue(form: FormData, name: string) {
  const entries = form.getAll(name);
  return entries.length === 1 && typeof entries[0] === 'string' ? entries[0] : '';
}

// Only keys and revisions cross the action boundary. Re-read the owner's values there.
export function reviewFields(keys: string, active: FactVersion[]) {
  const requested = [...new Set(keys.toLowerCase().split(/[,\s]+/).filter(Boolean))];
  const required = requested.map(key => ({ key, label: key, kind: 'fact' as const }));
  const revisions = new Map(active.map(f => [f.key, f.revision]));
  return {
    check: checkReadiness(required, fieldFacts(active), true),
    fields: Object.fromEntries(requested.map(key => [key, revisions.get(key) ?? 0])),
    versions: requested.map(key => revisions.get(key) ?? 0).join(','),
  };
}
