/**
 * Conversion funnel and résumé-version outcomes (pure). Cohort = distinct CONFIRMED main-track applications, where
 * confirmed means an employer receipt or portal confirmation (the existing receipt-aware rule). Every figure is a count
 * with its denominator. Rates under MIN_COHORT are suppressed. Unknown and conflicting résumé attribution are separate
 * rows that are never rated. A version comparison is allowed only when the evidence clearly separates the versions;
 * a small difference never ranks one version above another.
 *
 * Stage evidence: screening = assessment_invite, interview = interview_invite, offer = offer. A recruiter reply is not
 * progress and is not counted. Events dated after `now` or with an unusable date are ignored and reported.
 */
import { isConfirmingKind, type ApplicationRecord, type RecordEvent } from '../../application-records';
import { ISO_INSTANT, MIN_COHORT, type ConversionSummary, type FunnelStep, type IntelFinding, type VersionOutcome } from '../contract';

const parse = (v: unknown): number | null => {
  if (typeof v !== 'string' || !ISO_INSTANT.test(v)) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === v.slice(0, 19) ? t : null;
};
const note = (code: string, message: string, ref: string): IntelFinding => ({ code, severity: 'note', message, evidence: [{ ref }] });
const percent = (n: number, d: number): number => Math.round((n * 100) / d);

/** Wilson score interval at 95%. Used only to decide whether two versions are clearly different. */
function wilson(successes: number, n: number): [number, number] {
  const z = 1.96;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [centre - half, centre + half];
}

type Attribution = { kind: 'attributed'; key: string } | { kind: 'unknown' } | { kind: 'conflicting' };
function attribute(receipts: RecordEvent[]): Attribution {
  const ids = new Set(receipts.flatMap(r => (r.resumeDocumentId ? [r.resumeDocumentId] : [])));
  const labels = new Set(receipts.flatMap(r => (r.resumeVersion?.trim() ? [r.resumeVersion.trim()] : [])));
  if (ids.size > 1 || labels.size > 1) return { kind: 'conflicting' };
  if (ids.size === 1) return { kind: 'attributed', key: `file:${[...ids][0]}` };
  if (labels.size === 1) return { kind: 'attributed', key: `label:${[...labels][0]}` };
  return { kind: 'unknown' };
}

const EMPTY = (findings: IntelFinding[]): ConversionSummary => ({
  steps: [], versions: [], versionComparisonAllowed: false, cohort: 0, findings,
});

export function conversionFunnel(events: RecordEvent[], apps: ApplicationRecord[], now: string): ConversionSummary {
  const nowMs = parse(now);
  if (nowMs === null) return EMPTY([{ code: 'invalid_now', severity: 'block', message: 'The current time is not a valid ISO 8601 UTC instant.', evidence: [{ ref: 'now' }] }]);
  const findings: IntelFinding[] = [];

  let ignored = 0;
  const byApp = new Map<string, RecordEvent[]>();
  for (const e of Array.isArray(events) ? events : []) {
    const t = parse(e?.occurredAt);
    if (t === null || t > nowMs || typeof e.applicationId !== 'string') { ignored++; continue; }
    const list = byApp.get(e.applicationId) ?? [];
    list.push(e);
    byApp.set(e.applicationId, list);
  }
  if (ignored > 0) findings.push(note('events_ignored', `${ignored} event(s) were ignored because their date is missing, invalid or in the future.`, 'events'));

  const seen = new Set<string>();
  let duplicates = 0;
  const cohortApps: { id: string; kinds: Set<string>; attribution: Attribution }[] = [];
  for (const app of Array.isArray(apps) ? apps : []) {
    if (typeof app?.id !== 'string') continue;
    if (seen.has(app.id)) { duplicates++; continue; }
    seen.add(app.id);
    if (app.track !== 'main') continue;
    const mine = byApp.get(app.id) ?? [];
    const receipts = mine.filter(e => isConfirmingKind(e.kind));
    if (receipts.length === 0) continue;
    cohortApps.push({ id: app.id, kinds: new Set(mine.map(e => e.kind)), attribution: attribute(receipts) });
  }
  if (duplicates > 0) findings.push(note('duplicate_applications', `${duplicates} duplicate application record(s) were ignored.`, 'apps'));

  const cohort = cohortApps.length;
  const count = (kind: string, list = cohortApps) => list.filter(a => a.kinds.has(kind)).length;
  const step = (to: FunnelStep['to'], kind: string): FunnelStep => {
    const advanced = count(kind);
    const suppressed = cohort < MIN_COHORT;
    return { from: 'applied', to, entered: cohort, advanced, rate: suppressed ? null : percent(advanced, cohort), suppressed };
  };
  const steps = cohort === 0 ? [] : [step('screening', 'assessment_invite'), step('interview', 'interview_invite'), step('offer', 'offer')];

  const groups = new Map<string, typeof cohortApps>();
  for (const a of cohortApps) {
    const key = a.attribution.kind === 'attributed' ? a.attribution.key : a.attribution.kind;
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const versions: VersionOutcome[] = [];
  for (const [key, list] of groups) {
    const advanced = count('interview_invite', list);
    const attributed = key !== 'unknown' && key !== 'conflicting';
    const suppressed = !attributed || list.length < MIN_COHORT;
    versions.push({
      versionId: attributed ? key : null,
      attribution: attributed ? 'attributed' : (key as 'unknown' | 'conflicting'),
      confirmed: list.length, advanced, rate: suppressed ? null : percent(advanced, list.length), suppressed,
    });
  }
  versions.sort((a, b) => b.confirmed - a.confirmed || String(a.versionId ?? a.attribution).localeCompare(String(b.versionId ?? b.attribution)));

  // A comparison is allowed only when the best version's lower bound clears every other rated version's upper bound.
  const rated = versions.filter(v => !v.suppressed);
  let versionComparisonAllowed = false;
  if (rated.length >= 2) {
    const ranked = rated.map(v => ({ v, ci: wilson(v.advanced, v.confirmed) })).sort((a, b) => b.v.advanced / b.v.confirmed - a.v.advanced / a.v.confirmed);
    const [best, ...rest] = ranked;
    versionComparisonAllowed = rest.every(o => best.ci[0] > o.ci[1]);
  }

  return {
    steps,
    versions,
    versionComparisonAllowed,
    cohort,
    findings,
  };
}
