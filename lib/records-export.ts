/**
 * Turns the owner's records into a CSV in the Import page's own columns, so a backup can be previewed
 * and re-imported. Pure. A backup of what the Import page can restore, not of everything: not exported are
 * "authorized", resolved blockers, blocker details beyond the issue and next step, whether an item was
 * marked done, the time of day of an event, and discovery links.
 */
import { IMPORT_FIELDS } from './application-import';
import { deriveStatus, isValidTimeZoneName, type ApplicationRecord, type RecordEvent } from './application-records';

type Row = Record<(typeof IMPORT_FIELDS)[number], string>;
const EXPORTABLE = ['prepared', 'employer_receipt', 'portal_confirmation', 'assessment_invite', 'interview_invite', 'recruiter_reply', 'rejection', 'offer'];

/** Spreadsheets run a cell that starts with these as a formula, so such text gets a leading apostrophe. */
const FORMULA_START = /^[=+\-@\t\r]/;
export const csvCell = (value: string): string => {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const blank = (): Row => Object.fromEntries(IMPORT_FIELDS.map(f => [f, ''])) as Row;

export function exportRecordsCsv(apps: ApplicationRecord[], events: RecordEvent[]): string {
  const lines: string[] = [IMPORT_FIELDS.join(',')];
  for (const app of [...apps].sort((a, b) => a.employer.localeCompare(b.employer) || a.title.localeCompare(b.title))) {
    const mine = events.filter(e => e.applicationId === app.id).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const base = blank();
    Object.assign(base, {
      employer: app.employer, title: app.title, requisition_id: app.requisitionId ?? '', canonical_url: app.canonicalUrl ?? '',
      track: app.track, status: app.stage, record_ref: app.id,
    });
    const rows: Row[] = mine.filter(e => EXPORTABLE.includes(e.kind)).map(e => ({
      ...base, evidence_kind: e.kind, evidence_date: e.occurredAt.slice(0, 10), evidence_id: e.dedupeKey ?? '', // empty: the importer derives the same reference again
      resume_version: e.resumeVersion ?? '',
      // An explicit offset, so it reads back as the same instant; the timezone name travels with it.
      ...(e.deadlineAt && (e.kind === 'assessment_invite' || e.kind === 'interview_invite') && e.deadlineTz && isValidTimeZoneName(e.deadlineTz)
        ? { deadline: new Date(e.deadlineAt).toISOString(), deadline_tz: e.deadlineTz } : { deadline: '', deadline_tz: '' }),
    }));
    if (deriveStatus(app, events) === 'blocked') {
      const open = [...mine].reverse().find(e => e.kind === 'blocker_opened');
      const row = rows[0] ?? { ...base };
      row.blocker = open?.detail?.issue ?? 'Blocker recorded without details';
      row.next_action = open?.detail?.nextAction ?? '';
      if (!rows.length) rows.push(row);
    }
    if (!rows.length) rows.push(base);
    for (const row of rows) lines.push(IMPORT_FIELDS.map(f => csvCell(row[f])).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
