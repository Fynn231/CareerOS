import type { SupabaseClient } from '@supabase/supabase-js';
import { loadFacts } from './candidate-facts-server';
import { ruleNames, type Policies } from './operating-policy';
import { isUuid } from './resume-library';

export async function loadPolicies(client: SupabaseClient, owner: string): Promise<Policies | null> {
  try {
    const [facts, result] = await Promise.all([loadFacts(client, owner),
      client.from('operating_policy').select('rule_id,version,supersedes,effective_at,application_id,instruction,kind,subject',
        {count:'exact'}).eq('owner_id', owner).order('version',{ascending:false})]);
    const { data, count, error } = result;
    if (!facts || error || !Array.isArray(data) || data.length !== count || !data.every(r =>
      isUuid(r.rule_id) && (r.application_id === null || isUuid(r.application_id)) &&
      typeof r.instruction === 'string' && typeof r.subject === 'string' &&
      Number.isFinite(Date.parse(r.effective_at)) && Object.hasOwn(ruleNames,r.kind))) return null;
    return { rules:data, facts };
  } catch { return null; }
}
