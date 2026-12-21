import type { SupabaseClient } from '@supabase/supabase-js';
import { validFact, type FactVersion } from './candidate-facts';

export async function loadFacts(client: SupabaseClient, owner: string): Promise<FactVersion[] | null> {
  try {
    const { data, count, error } = await client.from('candidate_facts')
      .select('key,revision,value,category,provenance', { count: 'exact' })
      .eq('owner_id', owner).order('revision', { ascending: false });
    if (error || !Array.isArray(data) || count !== data.length || !data.every(validFact)) return null;
    return data;
  } catch { return null; }
}
