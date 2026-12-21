/**
 * Loads the signed-in owner's applications and receipt events for the Operations view and Today.
 * Fails closed: a malformed row, a missing column/table, or a partial load is reported, never
 * presented as an empty or complete result.
 */
import { isEventKind, type ApplicationRecord, type BlockerDetail, type RecordEvent } from './application-records';

export type OperationsQueryResult = {
  apps: ApplicationRecord[] | null;
  events: RecordEvent[];
  available: boolean;
  complete: boolean;
  error?: string;
  notice?: string;
};

type Response = { data?: unknown; count?: number | null; error?: { code?: string; message?: string } | null };
type Builder = {
  select: (columns: string, options: { count: 'exact' }) => Builder;
  eq: (column: string, value: string) => Builder;
  order: (column: string, options: { ascending: boolean }) => Builder;
  limit: (n: number) => PromiseLike<Response>;
};
type Client = { from: (table: string) => unknown };

export const OPERATIONS_ROW_LIMIT = 5000;
const APP_COLUMNS = 'id, company, role, stage, posting_url, requisition_id, canonical_url, track, discovery_source, discovery_job_id';
const EVENT_COLUMNS = 'id, application_id, kind, occurred_at, dedupe_key, deadline_at, deadline_tz, completed_at, resume_document_id, resume_version_label, detail';
const STAGES = ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn'];

const failure = (): OperationsQueryResult => ({ apps: null, events: [], available: false, complete: false, error: 'Unable to load operations records. Reload to retry.' });
const unavailable = (): OperationsQueryResult => ({
  apps: null, events: [], available: false, complete: false,
  notice: 'Operations records are unavailable until the receipt-aware database migration is applied. Your application tracker is unchanged.',
});

const isMissingSchema = (error: { code?: string; message?: string }): boolean =>
  ['42703', '42P01', 'PGRST204', 'PGRST205'].includes(error.code ?? '');

const str = (v: unknown): v is string => typeof v === 'string';
const nullableStr = (v: unknown): v is string | null => v === null || typeof v === 'string';
const isTimestamp = (v: unknown): v is string => str(v) && !Number.isNaN(new Date(v).getTime());

function detailOf(value: unknown): Partial<BlockerDetail> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Partial<BlockerDetail> = {};
  for (const key of ['issue', 'tried', 'saved', 'nextAction', 'group'] as const) {
    const v = (value as Record<string, unknown>)[key];
    if (str(v)) out[key] = v;
  }
  return out;
}

function toApp(value: unknown): ApplicationRecord | null {
  if (!value || typeof value !== 'object') return null;
  const r = value as Record<string, unknown>;
  if (!str(r.id) || !str(r.company) || !r.company.trim() || !str(r.role) || !r.role.trim()) return null;
  if (!str(r.stage) || !STAGES.includes(r.stage)) return null;
  if (r.track !== 'main' && r.track !== 'side_income') return null;
  if (!nullableStr(r.requisition_id) || !nullableStr(r.canonical_url) || !nullableStr(r.discovery_source) || !nullableStr(r.discovery_job_id)) return null;
  return {
    id: r.id, employer: r.company, title: r.role, requisitionId: r.requisition_id, canonicalUrl: r.canonical_url,
    location: null, track: r.track, stage: r.stage, discoverySource: r.discovery_source, discoveryJobId: r.discovery_job_id,
  };
}

function toEvent(value: unknown, known: Set<string>): RecordEvent | null | 'skip' {
  if (!value || typeof value !== 'object') return null;
  const r = value as Record<string, unknown>;
  if (!str(r.application_id) || !isEventKind(r.kind) || !isTimestamp(r.occurred_at)) return null;
  if (!nullableStr(r.dedupe_key) || !nullableStr(r.deadline_at) || !nullableStr(r.deadline_tz) || !nullableStr(r.completed_at) || !nullableStr(r.resume_version_label)) return null;
  if (r.deadline_at !== null && !isTimestamp(r.deadline_at)) return null;
  if (!known.has(r.application_id)) return 'skip';
  let reviewedFields: Record<string,number> | undefined;
  if (r.kind === 'prepared' && r.detail && typeof r.detail === 'object' && 'fields' in r.detail) {
    const fields = r.detail.fields;
    if (!fields || typeof fields !== 'object' || Array.isArray(fields) ||
        !Object.entries(fields).every(([key,n]) => /^[a-z][a-z0-9_-]{0,39}$/.test(key) &&
          typeof n === 'number' && Number.isSafeInteger(n) && n > 0)) return null;
    reviewedFields = fields as Record<string,number>;
  }
  return {
    id: str(r.id) ? r.id : undefined, applicationId: r.application_id, kind: r.kind, occurredAt: r.occurred_at, dedupeKey: r.dedupe_key,
    deadlineAt: r.deadline_at, deadlineTz: r.deadline_tz, completedAt: r.completed_at,
    resumeDocumentId: str(r.resume_document_id) ? r.resume_document_id : null,
    ...(reviewedFields && {reviewedFields}),
    detail: detailOf(r.detail), resumeVersion: r.resume_version_label,
  };
}

export async function loadOperationsRecords(client: Client, ownerId: string): Promise<OperationsQueryResult> {
  try {
    const appRes = await (client.from('applications') as Builder)
      .select(APP_COLUMNS, { count: 'exact' }).eq('owner_id', ownerId).order('updated_at', { ascending: false }).limit(OPERATIONS_ROW_LIMIT);
    if (appRes.error) return isMissingSchema(appRes.error) ? unavailable() : failure();
    const eventRes = await (client.from('application_events') as Builder)
      .select(EVENT_COLUMNS, { count: 'exact' }).eq('owner_id', ownerId).order('occurred_at', { ascending: true }).order('id', { ascending: true }).limit(OPERATIONS_ROW_LIMIT);
    if (eventRes.error) return isMissingSchema(eventRes.error) ? unavailable() : failure();
    if (!Array.isArray(appRes.data) || !Array.isArray(eventRes.data)) return failure();

    const apps: ApplicationRecord[] = [];
    for (const row of appRes.data) {
      const app = toApp(row);
      if (!app) return failure();
      apps.push(app);
    }
    if (new Set(apps.map(a => a.id)).size !== apps.length) return failure();

    const known = new Set(apps.map(a => a.id));
    const events: RecordEvent[] = [];
    for (const row of eventRes.data) {
      const ev = toEvent(row, known);
      if (ev === null) return failure();
      if (ev !== 'skip') events.push(ev);
    }
    const complete = appRes.count === apps.length && eventRes.count === eventRes.data.length;
    // The composite FK guarantees this selection still points to the owner's document.
    // With partial event history the latest preparation may be missing. Never publish Ready then.
    if (complete && apps.some(a => a.stage === 'saved')) {
      const selections = await (client.from('application_resume_selections') as Builder)
        .select('application_id,resume_document_id', { count: 'exact' }).eq('owner_id', ownerId)
        .order('application_id', { ascending: true }).limit(OPERATIONS_ROW_LIMIT);
      if (selections.error || !Array.isArray(selections.data) || selections.count !== selections.data.length) return failure();
      const byApp = new Map<string, string>();
      for (const row of selections.data) {
        if (!row || !str(row.application_id) || !str(row.resume_document_id) || byApp.has(row.application_id)) return failure();
        byApp.set(row.application_id, row.resume_document_id);
      }
      for (const app of apps) app.selectedResumeId = byApp.get(app.id) ?? null;
    }
    return { apps, events, available: true, complete };
  } catch {
    return failure();
  }
}
