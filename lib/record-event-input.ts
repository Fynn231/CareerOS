/** Validates the "record an event" form into an application_events insert row. Pure, no I/O. */
import { isValidTimeZoneName, type EventKind } from './application-records';

export const MANUAL_EVENT_KINDS = [
  'employer_receipt', 'portal_confirmation', 'assessment_invite', 'interview_invite', 'recruiter_reply',
  'rejection', 'offer', 'blocker_opened', 'blocker_resolved',
] as const satisfies readonly EventKind[];
export type ManualEventKind = (typeof MANUAL_EVENT_KINDS)[number];

export type EventInsert = {
  application_id: string; owner_id: string; kind: ManualEventKind; source: 'manual';
  dedupe_key: string | null; deadline_at: string | null; deadline_tz: string | null;
  resume_version_label: string | null; detail: Record<string, string>;
};
export type EventInputResult = { ok: true; row: EventInsert } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL = /[\u0000-\u001f\u007f]/;

function single(form: FormData, name: string): string | null | undefined {
  const all = form.getAll(name);
  if (all.length === 0) return null;
  if (all.length > 1 || typeof all[0] !== 'string') return undefined; // duplicates or files are rejected
  return all[0].trim();
}

export function readEventInput(form: FormData, ownerId: string): EventInputResult {
  const bad = (error: string): EventInputResult => ({ ok: false, error });
  const get = (name: string) => single(form, name);
  const id = get('applicationId');
  const kind = get('kind');
  if (!id || !UUID.test(id)) return bad('Choose an application.');
  if (!kind || !(MANUAL_EVENT_KINDS as readonly string[]).includes(kind)) return bad('Choose what happened.');

  const text = (name: string, max: number): string | null | undefined => {
    const v = get(name);
    if (v === undefined || (v !== null && (v.length > max || CONTROL.test(v)))) return undefined;
    return v === '' ? null : v;
  };
  const dedupe = text('dedupeKey', 200);
  const resume = text('resumeVersion', 120);
  if (dedupe === undefined || resume === undefined) return bad('A text field is too long or has invalid characters.');

  let deadlineAt: string | null = null;
  let deadlineTz: string | null = null;
  const when = text('deadlineAt', 40);
  const tz = text('deadlineTz', 64);
  if (when === undefined || tz === undefined) return bad('Deadline fields are invalid.');
  if (kind === 'assessment_invite' || kind === 'interview_invite') {
    if (when) {
      const t = new Date(when);
      if (Number.isNaN(t.getTime())) return bad('Deadline is not a real date and time.');
      if (!tz || !isValidTimeZoneName(tz)) return bad('A deadline needs its own timezone, such as America/Chicago. It is never guessed.');
      deadlineAt = t.toISOString(); deadlineTz = tz;
    }
  } else if (when || tz) {
    return bad('Only assessment and interview invites carry a deadline.');
  }

  const detail: Record<string, string> = {};
  if (kind === 'blocker_opened') {
    for (const [field, key] of [['issue', 'issue'], ['tried', 'tried'], ['saved', 'saved'], ['nextAction', 'nextAction'], ['group', 'group']] as const) {
      const v = text(field, 500);
      if (v === undefined) return bad('A blocker field is too long or has invalid characters.');
      if (v) detail[key] = v;
    }
    if (!detail.issue || !detail.nextAction) return bad('A blocker needs the issue and the exact next action.');
  }
  return { ok: true, row: {
    application_id: id, owner_id: ownerId, kind: kind as ManualEventKind, source: 'manual',
    dedupe_key: dedupe, deadline_at: deadlineAt, deadline_tz: deadlineTz, resume_version_label: resume, detail,
  } };
}
