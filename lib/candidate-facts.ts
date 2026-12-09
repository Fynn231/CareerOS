/**
 * Candidate facts with provenance (pure). Only owner-confirmed facts may be used to fill a form field or
 * to back a cover-letter claim. Inferred or imported facts stay visible as "needs confirmation".
 */
import type { KnownFacts } from './cover-letter-check';

export type Provenance = 'owner_confirmed' | 'document' | 'inferred';
export type Fact = { key: string; value: string; provenance: Provenance; category: 'field' | 'statement' | 'tool' | 'credential' };

export const usable = (f: Fact): boolean => f.provenance === 'owner_confirmed' && f.value.trim() !== '';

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
