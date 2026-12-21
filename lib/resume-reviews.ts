import type { SupabaseClient } from '@supabase/supabase-js';
import { isUuid } from './resume-library';

export type Review = {application_id:string; revision:number; document_id:string; digest:string; reviewed_at:string};

export async function loadReviews(client:SupabaseClient, owner:string): Promise<Review[]|null> {
  try {
    const {data, count, error} = await client.from('resume_reviews')
      .select('application_id,revision,document_id,digest,reviewed_at',{count:'exact'})
      .eq('owner_id',owner).order('revision',{ascending:false});
    if (error || !data || data.length!==count || data.some(row=>
      !isUuid(row.application_id) || !isUuid(row.document_id) || !/^[a-f0-9]{64}$/.test(row.digest) ||
      !Number.isSafeInteger(row.revision) || row.revision < 1 || !Number.isFinite(Date.parse(row.reviewed_at)))) return null;
    return data;
  } catch { return null; }
}
