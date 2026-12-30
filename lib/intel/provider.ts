/**
 * Provider-neutral registry (offline only in this sprint). Mirrors lib/draft-providers.ts: fail closed, no remote clients, no
 * credentials, no network. Only providers with `offline: true` and an `offline-` id can be registered; anything else throws at
 * registration, so a model-backed provider cannot be added by accident. A later, owner-approved step would change that rule.
 *
 * Results are copied through JSON so a provider cannot hand back functions, class instances or shared references, and are
 * size-limited. Nothing here authorizes anything.
 */
import { buildInterviewPrep } from './interview/build-interview-prep';
import { scoreWriting } from './writing/score-writing';
import type { InterviewPrepInput, IntelProvider, IntelRequest, IntelRequestKind, IntelResult, WritingInput } from './contract';

const KINDS: readonly IntelRequestKind[] = ['writing_review', 'fit_review', 'interview_prep'];
const MAX_CHARS = 200_000;
const MAX_OUTPUT_CHARS = 500_000;

export const offlineDeterministicProvider: IntelProvider = {
  id: 'offline-deterministic',
  offline: true,
  async run(req: IntelRequest): Promise<IntelResult> {
    const id = 'offline-deterministic';
    switch (req.kind) {
      case 'writing_review': return { ok: true, providerId: id, output: scoreWriting(req.input as WritingInput) };
      case 'interview_prep': return { ok: true, providerId: id, output: buildInterviewPrep(req.input as InterviewPrepInput) };
      default: return { ok: false, code: 'unavailable', message: 'Fit review is the owner review in the qualification flow. No offline provider replaces it.' };
    }
  },
};

export const offlineIntelProviders: readonly IntelProvider[] = [offlineDeterministicProvider];

export function intelRegistry(providers: readonly IntelProvider[]) {
  const registry = new Map<string, IntelProvider>();
  for (const p of providers) {
    if (!p || p.offline !== true || typeof p.id !== 'string' || !/^offline-[a-z0-9-]+$/.test(p.id) || typeof p.run !== 'function' || registry.has(p.id)) {
      throw Error('Expected unique offline provider ids that start with "offline-".');
    }
    registry.set(p.id, p);
  }
  return async (id: string, req: IntelRequest): Promise<IntelResult> => {
    const provider = registry.get(id);
    if (!provider) return { ok: false, code: 'unavailable', message: 'Unknown provider.' };
    if (!req || !KINDS.includes(req.kind) || !Number.isSafeInteger(req.maxChars) || req.maxChars <= 0 || req.maxChars > MAX_CHARS) {
      return { ok: false, code: 'invalid_input', message: 'The request kind or size limit is invalid.' };
    }
    let size: number;
    try { size = JSON.stringify(req.input ?? null).length; } catch { return { ok: false, code: 'invalid_input', message: 'The input is not plain data.' }; }
    if (size > req.maxChars) return { ok: false, code: 'invalid_input', message: 'The input is larger than the request limit.' };

    let result: IntelResult;
    try { result = await provider.run(req); } catch { return { ok: false, code: 'unavailable', message: 'The provider failed.' }; }
    if (!result || typeof result !== 'object') return { ok: false, code: 'invalid_output', message: 'The provider returned nothing usable.' };
    if (!result.ok) {
      const code = result.code === 'invalid_input' || result.code === 'invalid_output' ? result.code : 'unavailable';
      return { ok: false, code, message: typeof result.message === 'string' ? result.message.slice(0, 500) : 'The provider declined.' };
    }
    let copy: unknown;
    try {
      const text = JSON.stringify(result.output);
      if (typeof text !== 'string' || text.length > MAX_OUTPUT_CHARS) throw Error('size');
      copy = JSON.parse(text);
    } catch { return { ok: false, code: 'invalid_output', message: 'The provider output is not plain data within the size limit.' }; }
    if (typeof copy !== 'object' || copy === null || Array.isArray(copy)) return { ok: false, code: 'invalid_output', message: 'The provider output must be an object.' };
    return { ok: true, providerId: id, output: copy };
  };
}

export const runIntel = intelRegistry(offlineIntelProviders);
