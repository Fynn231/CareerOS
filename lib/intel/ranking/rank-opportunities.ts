/**
 * Opportunity ranking (pure, deterministic, explainable). Orders saved and active applications by what to do first.
 * It uses only the fields in OpportunityInput. An unreviewed fit is "unknown", never a pass. Ranking never authorizes
 * an application, a message or any outbound action: it only orders the owner's own list.
 */
import {
  ISO_INSTANT,
  type Confidence, type IntelFinding, type NextAction, type OpportunityInput, type Priority, type RankedOpportunity,
} from '../contract';
import { STAGES } from '../../../domain/types';

const DAY_MS = 86_400_000;
const STALE_APPLIED_DAYS = 14;
const TERMINAL = new Set(['rejected', 'withdrawn']);

const parse = (v: unknown): number | null => {
  if (typeof v !== 'string' || !ISO_INSTANT.test(v)) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === v.slice(0, 19) ? t : null;
};
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const note = (code: string, message: string, ref: string): IntelFinding => ({ code, severity: 'note', message, evidence: [{ ref }] });
const block = (code: string, message: string, ref: string): IntelFinding => ({ code, severity: 'block', message, evidence: [{ ref }] });

const STAGE_SCORE: Record<string, number> = { offer: 60, interview: 50, screening: 35, applied: 15, saved: 10 };

type Scored = { out: RankedOpportunity; score: number; index: number };

function rejected(id: string, index: number, finding: IntelFinding): Scored {
  return {
    index, score: -1_000_000,
    out: { id, rank: 0, priority: 'hold', reasons: [], blockers: [finding], confidence: 'low', nextAction: 'review_fit' },
  };
}

function scoreOne(o: OpportunityInput, now: number, index: number): Scored {
  const ref = `opp:${o.id}`;
  const reasons: IntelFinding[] = [];
  const blockers: IntelFinding[] = [];
  let score = STAGE_SCORE[o.stage] ?? 0;
  let nextAction: NextAction;
  let confidence: Confidence = 'high';

  if (TERMINAL.has(o.stage)) {
    reasons.push(note('closed', 'This application is closed.', ref));
    return { index, score: -1000, out: { id: o.id, rank: 0, priority: 'hold', reasons, blockers, confidence: 'high', nextAction: 'close' } };
  }

  const raw = o.relevance?.recommendation ?? null;
  const rec = raw === null || raw === 'Prioritize' || raw === 'Stretch' || raw === 'Skip' ? raw : 'Unknown';
  if (rec === null) {
    blockers.push(note('fit_unreviewed', 'Fit has not been reviewed, so it is unknown rather than a good match.', ref));
    confidence = 'low';
  } else if (rec === 'Unknown') {
    blockers.push(note('fit_unknown', 'The fit review left open questions.', ref));
    confidence = 'low';
  } else if (rec === 'Skip') {
    reasons.push(note('fit_skip', 'The owner review recommends skipping this role.', ref));
    return { index, score: -500, out: { id: o.id, rank: 0, priority: 'hold', reasons, blockers, confidence: 'high', nextAction: o.stage === 'saved' ? 'close' : 'wait' } };
  } else if (rec === 'Prioritize') { score += 30; reasons.push(note('fit_prioritize', 'The owner review marks this a priority.', ref)); }
  else { score += 10; confidence = 'medium'; reasons.push(note('fit_stretch', 'The owner review marks this a stretch.', ref)); }

  if (o.followUpsDue > 0) { score += Math.min(o.followUpsDue, 3) * 10; reasons.push(note('follow_up_due', `${o.followUpsDue} follow-up(s) are due.`, ref)); }

  const applied = o.appliedAt === null ? null : parse(o.appliedAt);
  const ageDays = applied !== null && applied <= now ? Math.floor((now - applied) / DAY_MS) : null;
  if (o.appliedAt !== null && ageDays === null) blockers.push(note('applied_date_unusable', 'The applied date is missing, invalid or in the future, so age is unknown.', ref));
  if (ageDays !== null && ageDays >= STALE_APPLIED_DAYS && (o.stage === 'applied' || o.stage === 'screening')) {
    score += 10; reasons.push(note('waiting_long', `Applied ${ageDays} days ago with no stage change.`, ref));
  }

  if (o.stage === 'saved' && !o.resumeChosen) blockers.push(note('no_resume', 'No résumé is chosen, so this is not ready to prepare.', ref));

  if (o.stage === 'offer' || o.stage === 'interview') nextAction = 'prepare';
  else if (o.followUpsDue > 0) nextAction = 'follow_up';
  else if (o.stage === 'saved') nextAction = rec === null || rec === 'Unknown' ? 'review_fit' : 'prepare';
  else if (ageDays !== null && ageDays >= STALE_APPLIED_DAYS) nextAction = 'follow_up';
  else if (o.contactCount === 0) { nextAction = 'network'; reasons.push(note('no_contact', 'No contact is linked to this application.', ref)); }
  else nextAction = 'wait';

  const priority: Priority = score >= 50 ? 'now' : score >= 25 ? 'soon' : 'later';
  return { index, score, out: { id: o.id, rank: 0, priority, reasons, blockers, confidence, nextAction } };
}

export function rankOpportunities(inputs: OpportunityInput[], now: string): RankedOpportunity[] {
  const nowMs = parse(now);
  const seen = new Set<string>();
  const scored: Scored[] = (Array.isArray(inputs) ? inputs : []).map((o, index) => {
    const id = typeof o?.id === 'string' && o.id.length > 0 && o.id.length <= 200 ? o.id : `invalid-${index + 1}`;
    if (nowMs === null) return rejected(id, index, block('invalid_now', 'The current time is not a valid ISO 8601 UTC instant.', 'now'));
    if (id.startsWith('invalid-') && id !== o?.id) return rejected(id, index, block('invalid_input', 'The opportunity id is missing or invalid.', `index:${index}`));
    if (seen.has(id)) return rejected(id, index, block('duplicate_id', 'This id appears more than once; only the first is ranked.', `opp:${id}`));
    seen.add(id);
    if (!(STAGES as readonly string[]).includes(o.stage) || !isCount(o.followUpsDue) || !isCount(o.contactCount)
      || typeof o.resumeChosen !== 'boolean' || (o.appliedAt !== null && typeof o.appliedAt !== 'string')) {
      return rejected(id, index, block('invalid_input', 'The opportunity has an unknown stage or an invalid count.', `opp:${id}`));
    }
    return scoreOne(o, nowMs, index);
  });

  scored.sort((a, b) => (b.score - a.score) || (a.out.id < b.out.id ? -1 : a.out.id > b.out.id ? 1 : a.index - b.index));
  return scored.map((s, i) => ({ ...s.out, rank: i + 1 }));
}

