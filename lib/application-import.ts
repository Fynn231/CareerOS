/**
 * CSV/JSON import preview for application records. Parses and classifies rows; saves nothing.
 */
import { isHttpUrl } from '@/domain/validation';
import { countApplications } from './application-records';
import { zonedWallTimeToUtc } from './zoned-time';
import {
  isConfirmingKind, isEventKind, isValidTimeZoneName, matchApplication, normalizeEmployer, normalizeRequisition,
  normalizeTitle, type ApplicationRecord, type RecordEvent, type Track,
} from './application-records';

export const IMPORT_FIELDS = [
  'employer', 'title', 'requisition_id', 'canonical_url', 'track', 'status', 'evidence_kind', 'evidence_date',
  'evidence_id', 'resume_version', 'blocker', 'next_action', 'owner', 'deadline', 'deadline_tz', 'record_ref',
] as const;
export type RawRow = Partial<Record<(typeof IMPORT_FIELDS)[number], string>>;

/** Undoes the export's spreadsheet-formula guard: a leading apostrophe before = + - @ is dropped. */
export const unguard = (value: string): string => value.replace(/^'(?=[=+\-@\t\r])/, '');

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some(v => v !== '')) rows.push(row);
  return rows;
}

// Bytes of UTF-8. Kept under Next's 1 MB server action body limit, so a previewable list can also be saved.
export const MAX_IMPORT_CHARS = 900_000;
export const MAX_IMPORT_ROWS = 5000;

export function parseImport(text: string, format: 'csv' | 'json'): { rows: RawRow[]; errors: { row: number; message: string }[] } {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_CHARS) return { rows: [], errors: [{ row: 0, message: 'Import is too large (limit 900 KB).' }] };
  const result = parseImportUnbounded(text, format);
  if (result.rows.length > MAX_IMPORT_ROWS) return { rows: [], errors: [{ row: 0, message: `Import has more than ${MAX_IMPORT_ROWS} rows.` }] };
  return result;
}

function parseImportUnbounded(text: string, format: 'csv' | 'json'): { rows: RawRow[]; errors: { row: number; message: string }[] } {
  if (format === 'json') {
    try {
      const data: unknown = JSON.parse(text);
      if (!Array.isArray(data)) return { rows: [], errors: [{ row: 0, message: 'JSON import must be an array of records.' }] };
      return { rows: data.map(item => Object.fromEntries(Object.entries(item ?? {}).map(([k, v]) => [k.trim(), v == null ? '' : String(v).trim()])) as RawRow), errors: [] };
    } catch {
      return { rows: [], errors: [{ row: 0, message: 'File is not valid JSON.' }] };
    }
  }
  const [header, ...body] = parseCsv(text);
  if (!header) return { rows: [], errors: [{ row: 0, message: 'File is empty.' }] };
  const keys = header.map(h => h.trim());
  return { rows: body.map(cells => Object.fromEntries(keys.map((k, i) => [k, unguard((cells[i] ?? '').trim())])) as RawRow), errors: [] };
}

export type PreviewLabel = 'new' | 'exact' | 'needs_review' | 'duplicate_receipt' | 'invalid';
export type PreviewRow = { row: number; label: PreviewLabel; reason: string; matchId: string | null; raw: RawRow; blockerAlreadyOpen?: true };
export type Preview = {
  rows: PreviewRow[];
  summary: {
    confirmedMain: number; pendingConfirmation: number; blocked: number; ready: number; reviewResume: number;
    sideIncomeConfirmed: number; invalid: number; needsReview: number; notApplied: number; canCommit: boolean;
  };
};

const STAGES = ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn'];

const IMPORTABLE_KINDS = [
  'prepared', 'employer_receipt', 'portal_confirmation', 'assessment_invite', 'interview_invite', 'recruiter_reply', 'rejection', 'offer',
];
const HAS_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const CONTROL = /\p{Cc}/u;

/** A deadline with an explicit offset is used as written; otherwise it is wall-clock time in deadline_tz. */
export function importDeadline(raw: RawRow): string | null {
  const value = raw.deadline ?? '';
  if (!value) return null;
  if (HAS_OFFSET.test(value)) {
    if (!isRealDate(value.slice(0, 10))) return null; // Date() would roll 30 February into March.
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const converted = zonedWallTimeToUtc(value, raw.deadline_tz ?? '');
  return converted.ok ? converted.iso : null;
}

const isRealDate = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

// Limits match the database constraints, so a clean preview does not fail when saved.
const LIMITS: Partial<Record<keyof RawRow, number>> = {
  employer: 120, title: 120, requisition_id: 120, canonical_url: 2048, evidence_id: 200, resume_version: 120, blocker: 500, next_action: 500, record_ref: 64,
};

function validate(raw: RawRow): string | null {
  if (!raw.employer?.trim()) return 'Employer is required.';
  if (!raw.title?.trim()) return 'Title is required.';
  for (const [field, max] of Object.entries(LIMITS)) {
    const value = raw[field as keyof RawRow] ?? '';
    if ([...value.trim()].length > (max as number)) return `${field} is longer than ${max} characters.`;
    if (CONTROL.test(value.trim())) return `${field} has line breaks or control characters.`;
  }
  if (raw.track && raw.track !== 'main' && raw.track !== 'side_income') return 'Track must be main or side_income.';
  if (raw.status && !STAGES.includes(raw.status)) return 'Status is not a known stage.';
  if (raw.evidence_kind && !isEventKind(raw.evidence_kind)) return 'Evidence kind is not recognised.';
  if (raw.evidence_kind && !IMPORTABLE_KINDS.includes(raw.evidence_kind)) return 'This evidence kind cannot be imported. Use the blocker column for blockers.';
  if (raw.evidence_date && !isRealDate(raw.evidence_date)) return 'Evidence date must be a real YYYY-MM-DD date.';
  if (raw.canonical_url && (!isHttpUrl(raw.canonical_url) || !/^https?:\/\/[^\s/?#]+/.test(raw.canonical_url))) return 'URL must be http or https.';
  if (raw.deadline) {
    if (raw.evidence_kind !== 'assessment_invite' && raw.evidence_kind !== 'interview_invite') return 'A deadline needs an assessment or interview invite in evidence_kind.';
    if (!isValidTimeZoneName(raw.deadline_tz ?? null)) return 'A deadline needs a valid timezone name.';
    if (!importDeadline(raw)) return 'Deadline must be a real time such as 2026-12-10T17:00 that happens once in that timezone.';
  }
  return null;
}

type Pending = { id: string; record: ApplicationRecord; confirming: Set<string> };

export function previewImport(rawRows: RawRow[], existing: ApplicationRecord[], existingEvents: RecordEvent[]): Preview {
  const records: ApplicationRecord[] = [...existing];
  const pending = new Map<string, Pending>();
  const keysByApp = new Map<string, Set<string>>();
  for (const ev of existingEvents) {
    if (!isConfirmingKind(ev.kind)) continue;
    const set = keysByApp.get(ev.applicationId) ?? new Set<string>();
    set.add(ev.dedupeKey ?? `${ev.kind}|${ev.occurredAt.slice(0, 10)}`);
    keysByApp.set(ev.applicationId, set);
  }
  const out: PreviewRow[] = [];
  const synthetic: RecordEvent[] = [...existingEvents];
  let nextId = 1;
  let notApplied = 0;
  const refs = new Map<string, string>(); // record_ref -> application id, for rows of one new application

  rawRows.forEach((raw, index) => {
    const row = index + 1;
    const problem = validate(raw);
    if (problem) { out.push({ row, label: 'invalid', reason: problem, matchId: null, raw }); return; }
    // A record reference from this tool's own export identifies the same application, even with no requisition ID.
    const ref = raw.record_ref || '';
    const byRef = ref ? (existing.find(r => r.id === ref)?.id ?? refs.get(ref)) : undefined;
    const match = byRef ? { kind: 'exact' as const, id: byRef, reason: 'Same record reference.' }
      : matchApplication({ employer: raw.employer!, title: raw.title!, requisitionId: raw.requisition_id }, records);
    if (match.kind === 'review') {
      out.push({ row, label: 'needs_review', reason: match.reason, matchId: match.ids[0], raw });
      return;
    }
    let id: string; let label: PreviewLabel; let reason: string;
    if (match.kind === 'exact') {
      id = match.id; label = 'exact'; reason = match.reason;
      const record = records.find(r => r.id === id)!;
      const differs = [
        raw.status && raw.status !== record.stage ? 'status' : '',
        raw.track && raw.track !== record.track ? 'track' : '',
        raw.canonical_url && raw.canonical_url !== record.canonicalUrl ? 'URL' : '',
      ].filter(Boolean);
      if (differs.length) { reason += ` Not applied to the existing record: ${differs.join(', ')}.`; notApplied += 1; }
    }
    else {
      id = `import-${nextId++}`;
      const record: ApplicationRecord = {
        id, employer: raw.employer!.trim(), title: raw.title!.trim(), requisitionId: normalizeRequisition(raw.requisition_id),
        canonicalUrl: raw.canonical_url || null, location: null, track: (raw.track || 'main') as Track,
        stage: raw.status || 'saved', discoverySource: null, discoveryJobId: null,
      };
      records.push(record); pending.set(id, { id, record, confirming: new Set() });
      if (ref) refs.set(ref, id);
      label = 'new'; reason = 'No existing record matches.';
    }
    // CSV projects the current blocker onto an evidence row without its own
    // reference. Compare the visible fields before adding another history entry.
    let blockerAlreadyOpen = false;
    if (raw.blocker) {
      const history = synthetic.filter(e => e.applicationId === id &&
        (e.kind === 'blocker_opened' || e.kind === 'blocker_resolved'));
      const latest = history.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).at(-1);
      if (latest) {
        blockerAlreadyOpen = latest.kind === 'blocker_opened' &&
          (latest.detail?.issue ?? 'Blocker recorded without details') === raw.blocker &&
          (latest.detail?.nextAction ?? '') === (raw.next_action ?? '');
        if (!blockerAlreadyOpen) {
          out.push({ row, raw, matchId: id, label: 'needs_review',
            reason: 'Blocker history differs. Check the current issue and next action before restoring this row.' });
          return;
        }
      }
    }
    const kind = isEventKind(raw.evidence_kind) ? raw.evidence_kind : null;
    if (kind && isConfirmingKind(kind)) {
      const key = raw.evidence_id || `${normalizeEmployer(raw.employer!)}|${normalizeRequisition(raw.requisition_id) ?? normalizeTitle(raw.title!)}|${kind}|${raw.evidence_date ?? ''}`;
      const set = keysByApp.get(id) ?? new Set<string>();
      const alreadyConfirmed = (synthetic.some(e => e.applicationId === id && isConfirmingKind(e.kind)));
      if (set.has(key)) { label = 'duplicate_receipt'; reason = 'This receipt is already recorded. The count does not change.'; }
      else if (alreadyConfirmed) { label = 'duplicate_receipt'; reason = 'This application already has a confirmation. A second receipt does not add to the count.'; set.add(key); }
      else set.add(key);
      keysByApp.set(id, set);
      if (!alreadyConfirmed) {
        synthetic.push({ applicationId: id, kind, occurredAt: `${raw.evidence_date || '1970-01-01'}T00:00:00Z`, dedupeKey: key, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null });
      }
    } else if (kind) {
      synthetic.push({ applicationId: id, kind, occurredAt: `${raw.evidence_date || '1970-01-01'}T00:00:00Z`, dedupeKey: raw.evidence_id || null,
        deadlineAt: importDeadline(raw), deadlineTz: raw.deadline ? raw.deadline_tz! : null, completedAt: null, detail: null });
    }
    if (blockerAlreadyOpen) {
      reason += ' The blocker is already open.';
    } else if (raw.blocker) {
      synthetic.push({ applicationId: id, kind: 'blocker_opened', occurredAt: '9999-01-01T00:00:00Z', dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null,
        detail: { issue: raw.blocker, nextAction: raw.next_action ?? '', tried: '', saved: '', group: 'other' } });
    } else if (raw.resume_version && (raw.status || 'saved') === 'saved') {
      synthetic.push({ applicationId: id, kind: 'prepared', occurredAt: '1970-01-01T00:00:00Z', dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null });
    }
    out.push({ row, label, reason, matchId: id, raw, ...(blockerAlreadyOpen ? { blockerAlreadyOpen: true } : {}) });
  });

  const counts = countApplications(records, synthetic);
  const invalid = out.filter(r => r.label === 'invalid').length;
  return {
    rows: out,
    summary: {
      confirmedMain: counts.confirmed, pendingConfirmation: counts.pendingConfirmation, blocked: counts.blocked,
      ready: counts.ready, reviewResume: counts.reviewResume, sideIncomeConfirmed: counts.sideIncomeConfirmed, invalid,
      notApplied, needsReview: out.filter(r => r.label === 'needs_review').length, canCommit: invalid === 0 && out.every(r => r.label !== 'needs_review'),
    },
  };
}
