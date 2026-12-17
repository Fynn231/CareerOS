/**
 * Candidate facts with provenance (pure). Only owner-confirmed facts may be used to fill a form field or
 * to back a cover-letter claim. Inferred or imported facts stay visible as "needs confirmation".
 */
import type { KnownFacts } from './cover-letter-check';

export type Provenance = 'owner_confirmed' | 'document' | 'inferred';
export type Fact = { key: string; value: string; provenance: Provenance; category: 'field' | 'statement' | 'tool' | 'credential' | 'planned' };

export const usable = (f: Fact): boolean => f.category !== 'planned' && f.provenance === 'owner_confirmed' && f.value.trim() !== '';

/** Values that may fill ordinary form fields (email, phone, location...). */
export function fieldFacts(facts: Fact[]): Record<string, string> {
  return Object.fromEntries(facts.filter(f => f.category === 'field' && usable(f)).map(f => [f.key, f.value.trim()]));
}

/** What a cover letter is allowed to claim. */
export function claimFacts(facts: Fact[]): KnownFacts {
  const pick = (c: Fact['category']) => facts.filter(f => f.category === c && usable(f)).map(f => f.value.trim());
  return { statements: pick('statement'), tools: pick('tool'), credentials: pick('credential') };
}

/** Facts the owner should confirm before they can be used. */
export const needsConfirmation = (facts: Fact[]): Fact[] => facts.filter(f => !usable(f) && f.value.trim() !== '');

export type FactVersion = Fact & { revision: number };
export const categories = {
  field: 'Form field', statement: 'Statement', tool: 'Tool',
  credential: 'Earned credential', planned: 'Planned credential (excluded)',
};
export const sources = {
  document: 'From a document', inferred: 'Inferred', owner_confirmed: 'I confirm this is accurate',
};

export function validFact(f: FactVersion): boolean {
  return typeof f.key === 'string' && /^[a-z][a-z0-9_-]{0,39}$/.test(f.key) &&
    typeof f.value === 'string' && !!f.value.trim() && [...f.value].length <= 500 &&
    !/\p{Cc}/u.test(f.value) && Object.hasOwn(categories, f.category) && Object.hasOwn(sources, f.provenance) &&
    Number.isSafeInteger(f.revision) && f.revision > 0 && f.revision <= 2147483647;
}

// A newer unconfirmed correction must suppress the old confirmed value.
export function currentFacts(history: FactVersion[]) {
  const active = new Map<string, FactVersion>();
  for (const row of history) {
    if ((active.get(row.key)?.revision ?? 0) < row.revision) active.set(row.key, row);
  }
  return [...active.values()].sort((a,b) => a.key.localeCompare(b.key));
}
