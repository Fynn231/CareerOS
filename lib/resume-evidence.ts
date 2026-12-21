import { currentFacts, usable, type FactVersion } from './candidate-facts';
import { makeDraft } from './draft-providers';
import type { PrepareApplication } from './resume-library';

const ignored = new Set('the and that our for with experience support must have strong work can your are from you will this their about role team using ability'.split(' '));
const terms = (text:string) => [...new Set(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu))]
  .filter(word=>word.length>=2 && !ignored.has(word) && !/^\d+$/.test(word));
const normalized = (text:string) => text.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu,'');
const tentative = /\b(hope|plan|wish|intend|want|propose|aim|would|planning|proposed|studying|working toward|in progress)\b|[’']d love/i;

// Return references, not a rewritten claim. Only selected evidence is sent to the offline planner.
export function resumeEvidence(job: PrepareApplication, history: FactVersion[], employers: string[]) {
  const posting = new Set(terms(job.description ?? ''));
  const title = new Set(terms(job.role));
  const seen = new Set<string>();
  const ranked = currentFacts(history).flatMap(fact => {
    if (!usable(fact) || fact.category !== 'statement' || tentative.test(fact.value)) return [];
    const hits = terms(fact.value).filter(word=>posting.has(word));
    if (!hits.length || seen.has(normalized(fact.value))) return [];
    const titleHits = hits.filter(word=>title.has(word));
    const impact = /\b(reduced|saved|cut|improved|prevented|resolved|increased|restored)\b/i.test(fact.value);
    const measured = /\b\d+(?:[.,]\d+)?(?:%|\s+(?:hours?|days?|minutes?|tickets?|requests?|users?))(?=\W|$)/i.test(fact.value);
    const score = hits.length * 3 + titleHits.length * 2 + Number(impact) + Number(impact && measured);
    seen.add(normalized(fact.value));
    return [{fact, hits, score, impact, measured}];
  }).sort((a,b)=>b.score-a.score || a.fact.key.localeCompare(b.fact.key));
  const selected = ranked.slice(0,3);
  const draft = makeDraft('mock-outline', {kind:'resume',employer:job.company,otherEmployers:employers,facts:history,
    sources:selected.map(({fact})=>({key:fact.key,revision:fact.revision}))});
  return {ranked, draft};
}

// A comparison is a review aid. Removed lines are never presumed unimportant.
export function revisionReview(previous:string, revised:string, facts:FactVersion[]) {
  const split = (text:string) => text.split(/\r?\n/).map(line=>line.trim().replace(/^[•*-]\s+/, '')).filter(Boolean);
  const before = split(previous), after = split(revised);
  const confirmed = new Set(currentFacts(facts).filter(f=>usable(f) && f.category==='statement').map(f=>f.value.trim()));
  const added = after.filter(line=>!before.includes(line));
  const removed = before.filter(line=>!after.includes(line));
  const unsupported = after.filter(line=>!confirmed.has(line));
  const duplicates = after.filter((line,i)=>after.findIndex(other=>normalized(other)===normalized(line))!==i);
  return { added, removed, unsupported, duplicates };
}
