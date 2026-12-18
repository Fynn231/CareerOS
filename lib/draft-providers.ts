import { claimFacts, currentFacts, usable, validFact, type FactVersion } from './candidate-facts';
import { checkCoverLetter } from './cover-letter-check';

export type DraftKind = 'resume' | 'letter' | 'preparation';
export type DraftRequest = {
  kind: DraftKind;
  employer: string;
  otherEmployers: string[];
  facts: FactVersion[];
  // Ordered by the owner. A letter uses reason, story and intended contribution.
  sources: { key: string; revision: number }[];
};
type Usage = { costUsd: number; inputTokens: number; outputTokens: number };
type Outline = Usage & { indices: number[] };
type Failure = 'unavailable' | 'missing_evidence' | 'provider_failure' | 'unsafe_output' | 'claim_review' | 'quality_review';
export type DraftResult = { ok: false; error: Failure } | ({
  ok: true; provider: string; draft: true; text: string; sources: DraftRequest['sources'];
} & Usage);

// An adapter can select evidence, never supply the prose, target or an action.
// The registry deliberately contains no remote clients or credential lookups.
export type DraftProvider = {
  id: string;
  mode: 'offline';
  plan(input: { kind: DraftKind; statements: readonly string[] }): Outline;
};
const zero = { costUsd: 0, inputTokens: 0, outputTokens: 0 };
export const offlineProviders: readonly DraftProvider[] = [
  { id: 'mock-outline', mode: 'offline', plan: ({statements}) => ({ ...zero, indices: statements.map((_,i)=>i) }) },
  { id: 'mock-first', mode: 'offline', plan: ({kind, statements}) => ({
    ...zero, indices: kind === 'letter' ? statements.map((_,i)=>i) : [0],
  }) },
];

export function draftRegistry(providers: readonly DraftProvider[]) {
  const registry = new Map<string, DraftProvider>();
  for (const provider of providers) {
    if (provider.mode !== 'offline' || !/^mock-[a-z0-9-]+$/.test(provider.id) || registry.has(provider.id)) {
      throw Error('Expected unique offline provider IDs.');
    }
    registry.set(provider.id, provider);
  }
  return (id: string, request: DraftRequest): DraftResult => {
    const provider = registry.get(id);
    if (!provider) return { ok:false, error:'unavailable' };
    const { kind, sources, facts, employer } = request;
    if (!facts.every(validFact) || !employer.trim() || /\p{Cc}/u.test(employer) ||
        !sources.length || sources.length > 12 || (kind === 'letter' && sources.length !== 3) ||
        new Set(sources.map(s => s.key)).size !== sources.length ||
        new Set(facts.map(f=>f.key+':'+f.revision)).size !== facts.length) {
      return { ok:false, error:'missing_evidence' };
    }
    const current = currentFacts(facts);
    const statements: string[] = [];
    for (const source of sources) {
      const fact = current.find(f => f.key === source.key && f.revision === source.revision);
      if (!fact || fact.category !== 'statement' || !usable(fact)) return { ok:false, error:'missing_evidence' };
      statements.push(fact.value.trim());
    }

    try {
      const plan = provider.plan({ kind, statements: Object.freeze([...statements]) });
      const indices = [...plan.indices];
      if (plan.costUsd !== 0 || ![plan.inputTokens, plan.outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)
          || !indices.length || indices.some((i,n) => !Number.isInteger(i) || i < 0 || i >= statements.length ||
            (n > 0 && i <= indices[n-1])) || (kind === 'letter' && indices.length !== 3)) {
        return { ok:false, error:'unsafe_output' };
      }
      const lines = indices.map(i => statements[i]);
      const text = kind === 'letter' ? ['Dear ' + employer.trim() + ' team,', ...lines].join('\n\n') : lines.join('\n');
      const known = claimFacts(current);
      if (checkCoverLetter(text, employer, known, request.otherEmployers).length) return {ok:false,error:'claim_review'};
      const normalized = lines.map(line=>line.toLowerCase().replace(/[^\p{L}\p{N}]/gu,''));
      if (new Set(normalized).size !== lines.length || normalized.includes('') ||
          /—|\{\{|\b(?:TBD|insert here|your company)\b/i.test(text) ||
          (kind === 'letter' && (text.split(/\s+/).length > 500 || !lines[0].toLowerCase().includes(employer.trim().toLowerCase())))) {
        return {ok:false,error:'quality_review'};
      }
      return { ok:true, draft:true, provider:id, text, sources:indices.map(i=>({...sources[i]})),
        costUsd:0, inputTokens:plan.inputTokens, outputTokens:plan.outputTokens };
    } catch { return { ok:false, error:'provider_failure' }; }
  };
}

export const makeDraft = draftRegistry(offlineProviders);
