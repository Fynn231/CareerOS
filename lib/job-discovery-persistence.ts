import type { SupabaseClient } from '@supabase/supabase-js';
import { canonicalPostingUrl, type DiscoveryJob } from './job-discovery';
import { isStrictUuid } from './today-queue';
const FAILURE = 'Unable to save this job. Retry later.';
export const DISCOVERY_MIGRATION_NOTICE = 'Saving is unavailable until the local discovery identity migration is applied to this database.';
const BOARD_NOTICE = 'This listing could not be validated by the database. Check the board registration and job ID.';
const AMBIGUOUS = 'Multiple saved records match this posting. Review them in the workspace before saving.';
const COLUMNS = 'id,owner_id,stage,applied_date,planned_application_date,posting_url,discovery_source,discovery_job_id';
type Row = {id:string; owner_id:string; stage:string; applied_date:string|null; planned_application_date:string|null; posting_url:string|null; discovery_source:string|null; discovery_job_id:string|null};
function checkError(error: {code?: string} | null) {
  if (!error) return;
  if (error.code==='23503' || error.code==='23514') throw new Error(BOARD_NOTICE);
  throw new Error(['42703','PGRST204'].includes(error.code ?? '') ? DISCOVERY_MIGRATION_NOTICE : FAILURE);
}
function readRow(value: unknown, owner: string): Row {
  const row = value as Row | null;
  if (!row || !isStrictUuid(row.id) || row.owner_id !== owner || !['saved','applied','screening','interview','offer','rejected','withdrawn'].includes(row.stage)) throw new Error(FAILURE);
  return row;
}
export async function persistDiscoveryJob(client: SupabaseClient, owner: string, job: DiscoveryJob, today: string | null = null): Promise<{id:string; message:string}> {
  async function byIdentity() {
    const result = await client.from('applications').select(COLUMNS).eq('owner_id',owner).eq('discovery_source',job.source).eq('discovery_job_id',job.id).limit(2);
    checkError(result.error);
    if (!Array.isArray(result.data) || result.data.length > 1) throw new Error(FAILURE);
    return result.data.length ? readRow(result.data[0], owner) : null;
  }
  async function acknowledge(row: Row, created = false) {
    if (today && row.stage === 'saved' && row.planned_application_date !== today) {
      const update = await client.from('applications').update({planned_application_date:today}).eq('owner_id',owner).eq('id',row.id).eq('stage','saved').select('id');
      checkError(update.error);
      if (!Array.isArray(update.data) || update.data.length > 1) throw new Error(FAILURE);
    }
    // Read exact target even after an insert or a uniqueness race. Never trust
    // client fields or an insert acknowledgement as proof of durable ownership.
    const result = await client.from('applications').select(COLUMNS).eq('owner_id',owner).eq('id',row.id).limit(2);
    checkError(result.error);
    if (result.data?.length !== 1) throw new Error(FAILURE);
    const current = readRow(result.data[0],owner);
    if (current.id !== row.id) throw new Error(FAILURE);
    if (today && current.stage === 'saved' && current.planned_application_date !== today) throw new Error(FAILURE);
    return {id:current.id,message:current.stage !== 'saved' ? 'Already tracked. Existing status and dates are unchanged.' : today ? `Added to Today for ${today} (America/New_York). No application was submitted.` : created ? 'Job saved. No application was submitted.' : 'Already saved. No application was submitted.'};
  }
  const existing = await byIdentity();
  if (existing) return acknowledge(existing);
  // Conservative manual-URL reuse only. Bounded complete scan, not a claim of
  // perfect dedupe of arbitrary user URLs. Ambiguity requires explicit review.
  const manual = await client.from('applications').select(COLUMNS, { count: 'exact' }).eq('owner_id', owner).is('discovery_source', null).not('posting_url', 'is', null).limit(1001);
  checkError(manual.error);
  if (!Array.isArray(manual.data) || (manual.count !== null && typeof manual.count === 'number' && manual.count > 1000) || manual.data.length > 1000) throw new Error('Too many manual records to safely check for duplicates. Review this posting in the workspace.');
  if (typeof manual.count !== 'number' || manual.count < 0) throw new Error(FAILURE);
  if (manual.count !== null && typeof manual.count === 'number' && manual.count > manual.data.length) throw new Error(FAILURE);
  const matches = manual.data.filter(row => canonicalPostingUrl(job.source,job.id,row.posting_url) === job.url);
  if (matches.length > 1) throw new Error(AMBIGUOUS);
  if (matches.length === 1) return acknowledge(readRow(matches[0],owner));
  const result = await client.from('applications').insert({owner_id:owner,company:job.company,role:job.title,posting_url:job.url,stage:'saved',applied_date:null,planned_application_date:null,discovery_source:job.source,discovery_job_id:job.id}).select(COLUMNS);
  if (result.error?.code === '23505') {
    const winner = await byIdentity();
    if (!winner) throw new Error(FAILURE);
    return acknowledge(winner);
  }
  checkError(result.error);
  if (result.data?.length !== 1) throw new Error(FAILURE);
  return acknowledge(readRow(result.data[0],owner),true);
}

export function discoverySaveError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return [FAILURE,BOARD_NOTICE,DISCOVERY_MIGRATION_NOTICE,AMBIGUOUS,'Too many manual records to safely check for duplicates. Review this posting in the workspace.','This job is no longer listed or cannot be verified.'].includes(message) ? message : FAILURE;
}
