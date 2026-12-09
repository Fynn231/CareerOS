/**
 * Résumé selection with a decision record (pure, no I/O, no model calls).
 *
 * Scores each résumé version by how many of the posting's terms appear in the version's own
 * skill/focus tags. It never edits a résumé or adds claims: it only picks an existing version and
 * records why. A close call goes to the owner ("needs_review") instead of being guessed.
 */
export type ResumeCandidate = { id: string; label: string; version: string; tags: string[] };
export type SelectionDecision = {
  outcome: 'selected' | 'needs_review' | 'no_match';
  chosen: { id: string; label: string; version: string } | null;
  runnerUp: { id: string; label: string; version: string } | null;
  matched: string[];
  missing: string[];
  reason: string;
};

const STOP = new Set(['and', 'the', 'for', 'with', 'you', 'our', 'will', 'are', 'to', 'of', 'in', 'a', 'an', 'or', 'on', 'as', 'be']);
const terms = (text: string): string[] => [...new Set(
  text.toLowerCase().split(/[^a-z0-9+#.]+/).map(t => t.replace(/^\.+|\.+$/g, '')).filter(t => t.length > 1 && !STOP.has(t)))];

/** Minimum score lead for an automatic choice. A smaller lead is a judgment call for the owner. */
export const REVIEW_MARGIN = 1;

export function selectResume(posting: { title: string; description: string }, library: ResumeCandidate[]): SelectionDecision {
  const wanted = terms(`${posting.title} ${posting.description}`);
  const scored = library.map(r => {
    const tags = new Set(r.tags.flatMap(terms));
    return { r, hits: wanted.filter(t => tags.has(t)) };
  }).sort((a, b) => b.hits.length - a.hits.length || a.r.label.localeCompare(b.r.label) || a.r.version.localeCompare(b.r.version));
  const pick = (x?: (typeof scored)[number]) => x ? { id: x.r.id, label: x.r.label, version: x.r.version } : null;
  const [best, second] = scored;
  if (!best || best.hits.length === 0) {
    return { outcome: 'no_match', chosen: null, runnerUp: null, matched: [], missing: wanted.slice(0, 12),
      reason: library.length === 0 ? 'The résumé library is empty.' : 'No résumé version shares any term with this posting. Choose one yourself.' };
  }
  const lead = best.hits.length - (second?.hits.length ?? 0);
  const tags = new Set(best.r.tags.flatMap(terms));
  const missing = wanted.filter(t => !tags.has(t) && !best.hits.includes(t)).slice(0, 12);
  const close = second !== undefined && lead < REVIEW_MARGIN;
  return {
    outcome: close ? 'needs_review' : 'selected',
    chosen: pick(best), runnerUp: pick(second), matched: best.hits, missing,
    reason: close
      ? `${best.r.label} ${best.r.version} and ${second!.r.label} ${second!.r.version} match equally well. Choose one.`
      : `${best.r.label} ${best.r.version} matched ${best.hits.length} posting term(s): ${best.hits.slice(0, 8).join(', ')}.`,
  };
}
