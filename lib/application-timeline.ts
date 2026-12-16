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
  authorized: 'Authorized', ready: 'Ready', not_started: 'Not started', closed: 'Closed',
};

export type TimelineEntry = {
  key: string; kind: EventKind; label: string; date: string; details: string[]; done: boolean;
};
export type Timeline = { status: RecordStatus; nextStep: string; entries: TimelineEntry[] };

const dateOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Unknown date' : new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }).format(d);
};

export function buildTimeline(app: ApplicationRecord, all: RecordEvent[]): Timeline {
  const mine = all.filter(e => e.applicationId === app.id);
  const status = deriveStatus(app, all);
  const entries = [...mine].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).map((e, i): TimelineEntry => {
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
    return { key: `${e.occurredAt}-${e.kind}-${i}`, kind: e.kind, label: KIND_LABEL[e.kind], date: dateOf(e.occurredAt), details, done: !!e.completedAt };
  });

  const open = mine.filter(e => !e.completedAt && (e.kind === 'assessment_invite' || e.kind === 'interview_invite') && isLiveEvent(app, e, all))
    .sort((a, b) => (a.deadlineAt ?? '9').localeCompare(b.deadlineAt ?? '9'))[0];
  let nextStep: string;
  if (status === 'blocked') {
    const blocker = [...mine].reverse().find(e => e.kind === 'blocker_opened');
    nextStep = `Blocked: ${blocker?.detail?.issue ?? 'no details recorded'}. Next: ${blocker?.detail?.nextAction || 'add the exact next step'}.`;
  } else if (open) {
    nextStep = `${KIND_LABEL[open.kind]}: ${deadlineLabel(open.deadlineAt, open.deadlineTz)}.`;
  } else if (status === 'confirmed') nextStep = 'Confirmed by an employer receipt or portal confirmation.';
  else if (status === 'pending_confirmation') nextStep = 'Marked applied, but no receipt yet. Record the employer receipt or portal confirmation when it arrives.';
  else if (status === 'ready' || status === 'authorized') nextStep = 'Prepared and ready to submit.';
  else if (status === 'closed') nextStep = 'Closed. Nothing more to do here.';
  else nextStep = 'Not started. Prepare a résumé version when you are ready.';
  return { status, nextStep, entries };
}
