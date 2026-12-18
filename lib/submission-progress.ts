import type { SupabaseClient } from '@supabase/supabase-js';

export function progressFor(count:number) {
  if (!Number.isSafeInteger(count) || count<0 || !Number.isSafeInteger(count*20)) return null;
  const total=count*20;
  return {total,level:1+Math.floor(total/100),within:total%100};
}
export async function loadProgress(client:SupabaseClient,owner:string) {
  try {
    const {count,error}=await client.from('submission_progress')
      .select('application_id',{count:'exact',head:true}).eq('owner_id',owner);
    return error || count===null ? null : progressFor(count);
  } catch {return null;}
}
