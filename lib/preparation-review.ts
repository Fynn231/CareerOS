import { checkReadiness, type RequiredField } from './readiness-gate';

// A manual review of the actual form. No portal is read and no legal answer is collected.
// A completed attestation is no longer outstanding. A saved fact can never resolve one.
export function reviewPreparation(fields: string, legal: string, saved: boolean) {
  const required: RequiredField[] = [{ key: 'questions', label: 'Required questions', kind: 'fact' }];
  if (legal !== 'none' && legal !== 'personally-completed') {
    required.push({ key: 'legal', label: 'Legal attestations', kind: 'attestation' });
  }
  return checkReadiness(required, { questions: fields === 'reviewed' ? fields : undefined }, saved);
}

export function singleValue(form: FormData, name: string) {
  const entries = form.getAll(name);
  return entries.length === 1 && typeof entries[0] === 'string' ? entries[0] : '';
}
