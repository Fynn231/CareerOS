import type { SupabaseClient } from '@supabase/supabase-js';
import { loadPolicies } from './operating-policy-server';
import { evaluatePolicy } from './operating-policy';
import type { OperationsQueryResult } from './operations-query';

// Attach only the decision needed by each view. Neither facts nor private instructions
// are serialized into the raw records used by the import, export or activity history.
export async function withPolicyReasons(client: SupabaseClient, owner: string, records: OperationsQueryResult): Promise<OperationsQueryResult> {
  if (!records.apps?.some(a=>a.stage==='saved')) return records;
  const snapshot = await loadPolicies(client,owner);
  const now = new Date();
  const apps = records.apps.map(app=>{
    if (app.stage !== 'saved') return app;
    const decision = evaluatePolicy(snapshot,app.id,app.selectedResumeId ?? null,now);
    if (decision.allowed) return app;
    return {...app, policyReason:decision.reason};
  });
  return {...records,apps};
}
