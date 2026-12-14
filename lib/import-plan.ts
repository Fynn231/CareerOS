/**
 * Turns a previewed import into the rows to insert. Pure apart from hashing.
 * Existing applications are never edited: a matching row only adds events.
 * Every event gets a stable reference, so saving the same list again adds nothing twice.
 */
import { createHash, randomUUID } from 'node:crypto';
import { importDeadline, previewImport, type Preview, type RawRow } from './application-import';
import {
  isConfirmingKind, normalizeEmployer, normalizeRequisition, normalizeTitle,
  type ApplicationRecord, type EventKind, type RecordEvent,
} from './application-records';

export type AppInsert = {
  id: string; owner_id: string; company: string; role: string; stage: string; track: string;
  requisition_id: string | null; canonical_url: string | null;
};
export type EventRowInsert = {
  owner_id: string; application_id: string; kind: EventKind; source: 'import'; occurred_at: string; dedupe_key: string;
  deadline_at: string | null; deadline_tz: string | null; resume_version_label: string | null; detail: Record<string, string>;
};
export type ImportPlan =
  | { ok: true; preview: Preview; applications: AppInsert[]; events: EventRowInsert[] }
  | { ok: false; preview: Preview; error: string };

export function planImport(
  rows: RawRow[], existing: ApplicationRecord[], existingEvents: RecordEvent[], ownerId: string,
  now = new Date(), newId: () => string = randomUUID,
): ImportPlan {
  const preview = previewImport(rows, existing, existingEvents);
  if (!preview.summary.canCommit) {
    return { ok: false, preview, error: `${preview.summary.invalid} invalid and ${preview.summary.needsReview} needing review. Nothing was saved.` };
  }
  const ids = new Map<string, string>(existing.map(a => [a.id, a.id]));
  // reference -> which application and event it stands for
  const signature = (kind: string, deadline: string | null) => `${kind}|${deadline ? new Date(deadline).toISOString() : ''}`;
  const known = new Map<string, { app: string; what: string }>();
  for (const ev of existingEvents) if (ev.dedupeKey) known.set(ev.dedupeKey, { app: ev.applicationId, what: signature(ev.kind, ev.deadlineAt) });
  const applications: AppInsert[] = [];
  const events: EventRowInsert[] = [];

  for (const item of preview.rows) {
    const raw = item.raw;
    const key = item.matchId!;
    let applicationId = ids.get(key);
    if (!applicationId) {
      applicationId = newId();
      ids.set(key, applicationId);
      applications.push({
        id: applicationId, owner_id: ownerId, company: raw.employer!.trim(), role: raw.title!.trim(),
        stage: raw.status || 'saved', track: raw.track || 'main',
        requisition_id: normalizeRequisition(raw.requisition_id), canonical_url: raw.canonical_url || null,
      });
    }
    const identity = [normalizeEmployer(raw.employer!), normalizeRequisition(raw.requisition_id) ?? normalizeTitle(raw.title!)].join('|');
    const reference = (parts: string[]) => `import:${createHash('sha256').update([identity, ...parts].join('|')).digest('hex')}`;
    const add = (kind: EventKind, dedupe: string, extra: Partial<EventRowInsert> = {}): string | null => {
      const what = signature(kind, extra.deadline_at ?? null);
      const seen = known.get(dedupe);
      // Skipping is only safe for the very same event; anything else would silently lose data.
      if (seen) return seen.app === applicationId && seen.what === what ? null : 'collision';
      known.set(dedupe, { app: applicationId!, what });
      events.push({
        owner_id: ownerId, application_id: applicationId!, kind, source: 'import', dedupe_key: dedupe,
        occurred_at: raw.evidence_date ? `${raw.evidence_date}T12:00:00.000Z` : now.toISOString(),
        deadline_at: null, deadline_tz: null, resume_version_label: raw.resume_version || null, detail: {}, ...extra,
      });
      return null;
    };
    let problem: string | null = null;
    const kind = (raw.evidence_kind || null) as EventKind | null;
    if (kind && !(isConfirmingKind(kind) && item.label === 'duplicate_receipt')) {
      const deadline = importDeadline(raw);
      problem = add(kind, raw.evidence_id || reference([kind, raw.evidence_date ?? '', deadline ?? '']),
        deadline ? { deadline_at: deadline, deadline_tz: raw.deadline_tz! } : {});
    }
    if (!problem && raw.blocker) {
      problem = add('blocker_opened', reference(['blocker', raw.blocker]),
        { occurred_at: now.toISOString(), detail: { issue: raw.blocker, nextAction: raw.next_action ?? '', group: 'other' } });
    } else if (!problem && kind !== 'prepared' && raw.resume_version && (raw.status || 'saved') === 'saved') {
      problem = add('prepared', reference(['prepared', raw.resume_version]));
    }
    if (problem) return { ok: false, preview, error: `Row ${item.row}: evidence_id "${raw.evidence_id}" already stands for a different event or application. Give each event its own evidence_id. Nothing was saved.` };
  }
  return { ok: true, preview, applications, events };
}
