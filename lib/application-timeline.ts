/** One application's history and next step, from its receipt events. Pure. Never guesses a deadline or a confirmation. */
import {
  deadlineLabel, deriveStatus, isLiveEvent, type ApplicationRecord, type EventKind, type RecordEvent, type RecordStatus,
} from './application-records';

export const KIND_LABEL: Record<EventKind, string> = {
  prepared: 'Prepared', authorized: 'Authorized', employer_receipt: 'Employer receipt', portal_confirmation: 'Portal confirmation',
  assessment_invite: 'Assessment invite', interview_invite: 'Interview invite', recruiter_reply: 'Recruiter reply',
  rejection: 'Rejection', offer: 'Offer', blocker_opened: 'Blocker opened', blocker_resolved: 'Blocker resolved',
};
export const STATUS_LABEL: Record<RecordStatus, string> = {
  confirmed: 'Confirmed', blocked: 'Blocked', pending_confirmation: 'Pending confirmation',
  policy_hold: 'Policy hold', review_fields: 'Review facts', review_resume: 'Review résumé', authorized: 'Authorized', ready: 'Ready', not_started: 'Not started', closed: 'Closed',
};

export type TimelineEntry = {
  key: string; kind: EventKind; label: string; date: string; iso: string; details: string[]; done: boolean;
};
export type Timeline = { status: RecordStatus; nextStep: string; entries: TimelineEntry[] };

const ms = (iso: string): number => { const n = new Date(iso).getTime(); return Number.isNaN(n) ? 0 : n; };
const dateOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Unknown date' : new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }).format(d);
};

export function buildTimeline(app: ApplicationRecord, all: RecordEvent[], now: Date = new Date(), complete = true): Timeline {
  const mine = all.filter(e => e.applicationId === app.id);
  const entries = [...mine].sort((a, b) => ms(b.occurredAt) - ms(a.occurredAt)).map((e, i): TimelineEntry => {
    const details: string[] = [];
    if (e.deadlineAt) details.push(`Deadline: ${deadlineLabel(e.deadlineAt, e.deadlineTz)}`);
    if (e.resumeVersion) details.push(`Résumé version: ${e.resumeVersion}`);
    if (e.kind === 'blocker_opened' && e.detail) {
      if (e.detail.issue) details.push(`Issue: ${e.detail.issue}`);
      if (e.detail.tried) details.push(`Tried: ${e.detail.tried}`);
      if (e.detail.saved) details.push(`Saved: ${e.detail.saved}`);
      if (e.detail.nextAction) details.push(`Next: ${e.detail.nextAction}`);
    }
    if (e.dedupeKey && !e.dedupeKey.startsWith('import:')) details.push(`Reference: ${e.dedupeKey}`);
    return { key: `${e.occurredAt}-${e.kind}-${i}`, kind: e.kind, label: KIND_LABEL[e.kind], date: dateOf(e.occurredAt), iso: e.occurredAt, details, done: !!e.completedAt };
  });

  const rejected = mine.some(e => e.kind === 'rejection') || app.stage === 'rejected';
  const closed = rejected || app.stage === 'withdrawn';
  const status: RecordStatus = closed ? 'closed' : deriveStatus(app, all);
  // A truncated load may be missing the receipt, so no status is stated as fact.
  if (!complete) return { status, nextStep: 'The full list did not load, so this status may be wrong. Reload to retry.', entries };

  const open = mine.filter(e => !e.completedAt && (e.kind === 'assessment_invite' || e.kind === 'interview_invite' || e.kind === 'recruiter_reply') && isLiveEvent(app, e, all))
    .sort((a, b) => (a.deadlineAt ? ms(a.deadlineAt) : Infinity) - (b.deadlineAt ? ms(b.deadlineAt) : Infinity))[0];
  let nextStep: string;
  if (closed) {
    const receipt = mine.some(e => e.kind === 'employer_receipt' || e.kind === 'portal_confirmation') ? ' A receipt was confirmed earlier.' : '';
    nextStep = `${rejected ? 'The employer rejected this application.' : 'This application was withdrawn.'}${receipt} Nothing more to do here.`;
  } else if (status === 'blocked') {
    const blocker = [...mine].reverse().find(e => e.kind === 'blocker_opened');
    nextStep = `Blocked: ${blocker?.detail?.issue || 'no details recorded'}. Next: ${blocker?.detail?.nextAction || 'add the exact next step'}.`;
  } else if (open) {
    const what = open.kind === 'recruiter_reply' ? 'Reply to the recruiter' : `${KIND_LABEL[open.kind]}`;
    const when = open.deadlineAt ? `${deadlineLabel(open.deadlineAt, open.deadlineTz)}${ms(open.deadlineAt) < now.getTime() ? ' (this has passed)' : ''}` : 'No deadline stated';
    nextStep = open.kind === 'recruiter_reply' ? `${what}. Mark it done on Today once you have.` : `${what}: ${when}.`;
  } else if (mine.some(e => e.kind === 'offer')) nextStep = 'An offer is recorded. Decide, and reply to the employer.';
  else if (status === 'confirmed') nextStep = 'Confirmed by an employer receipt or portal confirmation.';
  else if (status === 'pending_confirmation') nextStep = 'Marked applied, but no receipt yet. Record the employer receipt or portal confirmation when it arrives.';
  else if (status === 'review_resume') nextStep = 'Open Prepare and review the current résumé. The last preparation does not match a saved document.';
  else if (status === 'ready' || status === 'authorized') nextStep = 'Prepared and ready to submit.';
  else nextStep = 'Not started. Prepare a résumé version when you are ready.';
  if (status === 'review_fields') nextStep = (open ? nextStep + ' ' : '') + 'A required fact changed. Review the form again in Prepare.';
  if (status === 'policy_hold') nextStep = (open ? nextStep + ' ' : '') + app.policyReason + ' Review instructions in Prepare.';
  return { status, nextStep, entries };
}
