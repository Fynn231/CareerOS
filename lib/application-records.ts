/**
 * Receipt-aware application records (pure core, no I/O).
 *
 * Rules enforced here:
 *  - A submission counts only after an employer receipt or a clear portal confirmation.
 *    `applied` with no such evidence is "pending confirmation": unverified, not failed.
 *  - Identity: same employer + requisition (or same discovery identity) is one record;
 *    different requisitions are always distinct; uncertain matches go to review.
 *  - A blocker affects one application only.
 *  - Deadlines are shown in their own timezone; a missing deadline or timezone is said, never guessed.
 */
export type Track = 'main' | 'side_income';

export const EVENT_KINDS = [
  'prepared', 'authorized', 'employer_receipt', 'portal_confirmation', 'assessment_invite',
  'interview_invite', 'recruiter_reply', 'rejection', 'offer', 'blocker_opened', 'blocker_resolved',
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const CONFIRMING_KINDS: readonly EventKind[] = ['employer_receipt', 'portal_confirmation'];
export const isConfirmingKind = (kind: string): boolean => (CONFIRMING_KINDS as readonly string[]).includes(kind);
export const isEventKind = (value: unknown): value is EventKind =>
  typeof value === 'string' && (EVENT_KINDS as readonly string[]).includes(value);

export type ApplicationRecord = {
  id: string;
  employer: string;
  title: string;
  requisitionId: string | null;
  canonicalUrl: string | null;
  location: string | null;
  track: Track;
  stage: string;
  discoverySource: string | null;
  discoveryJobId: string | null;
  policyReason?: string;
  fieldsChanged?: boolean;
  selectedResumeId?: string | null;
};

export type BlockerDetail = { issue: string; tried: string; saved: string; nextAction: string; group: string };

export type RecordEvent = {
  id?: string;
  applicationId: string;
  kind: EventKind;
  occurredAt: string;
  dedupeKey: string | null;
  deadlineAt: string | null;
  deadlineTz: string | null;
  completedAt: string | null;
  detail: Partial<BlockerDetail> | null;
  reviewedFields?: Record<string, number>;
  /** Exact résumé version used, recorded on prepared/receipt events. */
  resumeDocumentId?: string | null;
  resumeVersion?: string | null;
};

export type RecordStatus =
  | 'confirmed' | 'blocked' | 'pending_confirmation' | 'authorized' | 'ready' | 'policy_hold' | 'review_fields' | 'review_resume' | 'not_started' | 'closed';

const LEGAL_SUFFIX = /\b(inc|incorporated|llc|ltd|limited|corp|corporation|co|company|plc|gmbh)\b/g;
// Letters and digits of any script. A name that normalizes to nothing keeps its own text, so two
// unrelated names (for example "&" and "Co.") can never match each other by being empty.
const fold = (value: string): string => value.normalize('NFKC').toLowerCase().trim();
const words = (value: string): string => value.replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
export const normalizeEmployer = (value: string): string =>
  words(fold(value).replace(/[.,]/g, ' ').replace(LEGAL_SUFFIX, ' ')) || fold(value);
export const normalizeTitle = (value: string): string => words(fold(value)) || fold(value);
export const normalizeRequisition = (value: string | null | undefined): string | null => {
  const v = (value ?? '').trim().toUpperCase();
  return v === '' ? null : v;
};

export type MatchCandidate = {
  employer: string; title: string; requisitionId?: string | null; location?: string | null;
  discoverySource?: string | null; discoveryJobId?: string | null;
};
export type MatchResult =
  | { kind: 'exact'; id: string; reason: string }
  | { kind: 'review'; ids: string[]; reason: string }
  | { kind: 'new' };

export function matchApplication(candidate: MatchCandidate, existing: ApplicationRecord[]): MatchResult {
  if (candidate.discoverySource && candidate.discoveryJobId) {
    const hit = existing.find(e => e.discoverySource === candidate.discoverySource && e.discoveryJobId === candidate.discoveryJobId);
    if (hit) return { kind: 'exact', id: hit.id, reason: 'Same discovery source and job ID.' };
  }
  const employer = normalizeEmployer(candidate.employer);
  const req = normalizeRequisition(candidate.requisitionId);
  const sameEmployer = existing.filter(e => normalizeEmployer(e.employer) === employer);
  if (req) {
    const hit = sameEmployer.find(e => normalizeRequisition(e.requisitionId) === req);
    if (hit) return { kind: 'exact', id: hit.id, reason: 'Same employer and requisition ID.' };
  }
  const title = normalizeTitle(candidate.title);
  const uncertain = sameEmployer.filter(e => {
    if (normalizeTitle(e.title) !== title) return false;
    const other = normalizeRequisition(e.requisitionId);
    return !req || !other; // two different requisition IDs are always distinct roles
  });
  if (uncertain.length > 0) {
    return { kind: 'review', ids: uncertain.map(e => e.id), reason: 'Same employer and title, but a requisition ID is missing on one side. Review before merging.' };
  }
  return { kind: 'new' };
}

const byTime = (a: RecordEvent, b: RecordEvent) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt);
const eventsFor = (id: string, events: RecordEvent[]) => events.filter(e => e.applicationId === id).sort(byTime);

function openBlocker(events: RecordEvent[]): RecordEvent | null {
  let open: RecordEvent | null = null;
  for (const e of events) {
    if (e.kind === 'blocker_opened') open = e;
    else if (e.kind === 'blocker_resolved') open = null;
  }
  return open;
}

const SUBMITTED_STAGES = ['applied', 'screening', 'interview', 'offer'];

export function deriveStatus(app: ApplicationRecord, allEvents: RecordEvent[]): RecordStatus {
  const events = eventsFor(app.id, allEvents);
  if (events.some(e => isConfirmingKind(e.kind))) return 'confirmed';
  if (openBlocker(events)) return 'blocked';
  if (SUBMITTED_STAGES.includes(app.stage)) return 'pending_confirmation';
  if (app.stage === 'rejected' || app.stage === 'withdrawn') return 'closed';
  if (app.policyReason) return 'policy_hold';
  if (app.fieldsChanged) return 'review_fields';
  const authorizedAt = events.filter(e => e.kind === 'authorized').at(-1);
  const preparedAt = events.filter(e => e.kind === 'prepared').at(-1);
  if (preparedAt && (!app.selectedResumeId || preparedAt.resumeDocumentId !== app.selectedResumeId)) return 'review_resume';
  if (authorizedAt && preparedAt && byTime(authorizedAt, preparedAt) >= 0) return 'authorized';
  if (preparedAt) return 'ready';
  return 'not_started';
}

export type Counts = {
  confirmed: number; ready: number; reviewResume: number; blocked: number; pendingConfirmation: number; sideIncomeConfirmed: number;
};
export function countApplications(apps: ApplicationRecord[], events: RecordEvent[]): Counts {
  const c: Counts = { confirmed: 0, ready: 0, reviewResume: 0, blocked: 0, pendingConfirmation: 0, sideIncomeConfirmed: 0 };
  for (const app of apps) {
    const status = deriveStatus(app, events);
    if (app.track === 'side_income') { if (status === 'confirmed') c.sideIncomeConfirmed += 1; continue; }
    if (status === 'confirmed') c.confirmed += 1;
    else if (status === 'review_resume') c.reviewResume += 1;
    else if (status === 'blocked' || status === 'policy_hold' || status === 'review_fields') c.blocked += 1;
    else if (status === 'pending_confirmation') c.pendingConfirmation += 1;
    else if (status === 'ready' || status === 'authorized') c.ready += 1;
  }
  return c;
}

const isValidTimeZone = (tz: string | null): tz is string => {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
};
export const isValidTimeZoneName = isValidTimeZone;

export function deadlineLabel(deadlineAt: string | null, tz: string | null): string {
  if (!deadlineAt) return 'No deadline stated';
  const date = new Date(deadlineAt);
  if (Number.isNaN(date.getTime())) return 'No deadline stated';
  if (!isValidTimeZone(tz)) return 'Deadline timezone missing';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(date);
}

export type Lead = { id: string; employer: string; title: string };
export type TodayCard = {
  kind: 'assessment' | 'interview' | 'recruiter_reply' | 'ready' | 'lead';
  applicationId: string; employer: string; title: string; deadlineLabel: string | null;
  /** The receipt event behind the card, when it is one that can be marked done. */
  eventId?: string;
};
/** Events a person finishes by hand: they stay on Today until marked done. */
export const COMPLETABLE_KINDS = ['assessment_invite', 'interview_invite', 'recruiter_reply'] as const;
const DONE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** False once the application is closed, or the employer rejected it after this event. */
export function isLiveEvent(app: ApplicationRecord, event: RecordEvent, events: RecordEvent[]): boolean {
  if (app.stage === 'rejected' || app.stage === 'withdrawn') return false;
  return !events.some(e => e.applicationId === app.id && e.kind === 'rejection' && event.occurredAt <= e.occurredAt);
}
export type BlockedItem = {
  applicationId: string; employer: string; title: string;
  issue: string; tried: string; saved: string; nextAction: string; group: string;
};

const RANK: Record<TodayCard['kind'], number> = { assessment: 0, interview: 0, recruiter_reply: 1, ready: 2, lead: 3 };

export function rankToday(input: { apps: ApplicationRecord[]; events: RecordEvent[]; leads: Lead[]; now: Date }): {
  next: TodayCard | null; queue: TodayCard[]; blocked: BlockedItem[]; done: TodayCard[];
} {
  const done: Array<TodayCard & { at: number }> = [];
  const cards: Array<TodayCard & { sort: number }> = [];
  const blocked: BlockedItem[] = [];
  for (const app of input.apps) {
    const status = deriveStatus(app, input.events);
    const events = eventsFor(app.id, input.events);
    const base = { applicationId: app.id, employer: app.employer, title: app.title };
    for (const e of events) {
      const at = e.completedAt ? new Date(e.completedAt).getTime() : NaN;
      const kind = e.kind === 'assessment_invite' ? 'assessment' : e.kind === 'interview_invite' ? 'interview' : e.kind === 'recruiter_reply' ? 'recruiter_reply' : null;
      // Reopen is only offered when the item would actually come back to the list.
      if (kind && e.id && status !== 'blocked' && isLiveEvent(app, e, events) && input.now.getTime() - at < DONE_WINDOW_MS) done.push({ ...base, kind, deadlineLabel: null, eventId: e.id, at });
    }
    if (status === 'review_fields') {
      blocked.push({...base,issue:'A required fact changed after review',group:'facts',tried:'',saved:'',nextAction:'Check the form again in Prepare'});
    }
    if (status === 'policy_hold' && app.policyReason) {
      blocked.push({...base,issue:app.policyReason,group:'policy',tried:'',saved:'',nextAction:'Review instructions in Prepare'});
      // A preparation hold does not cancel recruiter replies or deadlines.
    }
    if (status === 'blocked') {
      const d = openBlocker(events)?.detail ?? {};
      blocked.push({ applicationId: app.id, employer: app.employer, title: app.title,
        issue: d.issue ?? 'Blocker recorded without details', tried: d.tried ?? '', saved: d.saved ?? '',
        nextAction: d.nextAction ?? 'Add the exact next step', group: d.group ?? 'other' });
      continue;
    }
    for (const e of events) {
      // Nothing to prepare for once the employer has said no.
      if (e.completedAt || !isLiveEvent(app, e, events)) continue;
      if (e.kind === 'assessment_invite' || e.kind === 'interview_invite') {
        const t = e.deadlineAt ? new Date(e.deadlineAt).getTime() : NaN;
        cards.push({ ...base, kind: e.kind === 'assessment_invite' ? 'assessment' : 'interview',
          eventId: e.id, deadlineLabel: deadlineLabel(e.deadlineAt, e.deadlineTz), sort: Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t });
      } else if (e.kind === 'recruiter_reply') {
        cards.push({ ...base, kind: 'recruiter_reply', eventId: e.id, deadlineLabel: null, sort: new Date(e.occurredAt).getTime() });
      }
    }
    if (app.track === 'main' && (status === 'ready' || status === 'authorized')) cards.push({ ...base, kind: 'ready', deadlineLabel: null, sort: 0 });
  }
  for (const lead of input.leads) {
    cards.push({ kind: 'lead', applicationId: lead.id, employer: lead.employer, title: lead.title, deadlineLabel: null, sort: 0 });
  }
  cards.sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.sort - b.sort);
  const queue: TodayCard[] = cards.map(card => ({ kind: card.kind, applicationId: card.applicationId, employer: card.employer, title: card.title, deadlineLabel: card.deadlineLabel, eventId: card.eventId }));
  done.sort((a, b) => b.at - a.at);
  return { next: queue[0] ?? null, queue, blocked, done: done.map(({ applicationId, employer, title, kind, deadlineLabel, eventId }) => ({ applicationId, employer, title, kind, deadlineLabel, eventId })) };
}
