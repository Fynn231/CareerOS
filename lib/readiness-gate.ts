/**
 * Readiness gate (pure). Before an application is marked "ready", every required field must be
 * accounted for as filled from a known fact, or flagged for the owner. Nothing is guessed:
 * a field with no known fact is "needs_owner", and legal attestations always need the owner.
 */
import type { PolicyDecision } from './operating-policy';
export type RequiredField = { key: string; label: string; kind: 'fact' | 'attestation' };
export type FieldResult = { key: string; label: string; state: 'filled' | 'needs_owner'; reason: string };
export type Readiness = { ready: boolean; fields: FieldResult[]; needsOwner: FieldResult[] };

export function checkReadiness(required: RequiredField[], facts: Record<string, string | undefined>, resumeChosen: boolean, policy?: PolicyDecision): Readiness {
  const fields: FieldResult[] = required.map(f => {
    if (f.kind === 'attestation') return { key: f.key, label: f.label, state: 'needs_owner', reason: 'Legal attestations are always answered by the owner.' };
    const v = Object.hasOwn(facts, f.key) ? facts[f.key]?.trim() : undefined;
    return v ? { key: f.key, label: f.label, state: 'filled', reason: 'From a known fact.' }
      : { key: f.key, label: f.label, state: 'needs_owner', reason: 'No known fact for this field.' };
  });
  if (!resumeChosen) fields.push({ key: 'resume', label: 'Résumé version', state: 'needs_owner', reason: 'No résumé version has been chosen.' });
  if (policy && !policy.allowed) fields.push({ key:'policy', label:'Standing instruction', state:'needs_owner', reason:policy.reason });
  const needsOwner = fields.filter(f => f.state === 'needs_owner');
  return { ready: needsOwner.length === 0, fields, needsOwner };
}
