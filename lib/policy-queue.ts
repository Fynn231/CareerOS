import type { SupabaseClient } from '@supabase/supabase-js';
import { loadPolicies } from './operating-policy-server';
import { currentFacts, usable } from './candidate-facts';
import { evaluatePolicy, type Policies } from './operating-policy';
import type { OperationsQueryResult } from './operations-query';

// Attach only the decision needed by each view. Neither facts nor private instructions
// are serialized into the raw records used by the import, export or activity history.
export async function withPolicyReasons(client: SupabaseClient, owner: string, records: OperationsQueryResult): Promise<OperationsQueryResult> {
  if (!records.apps?.some(a=>a.stage==='saved')) return records;
  return assessPreparation(records,await loadPolicies(client,owner),new Date());
}

// Operations reads the events in ascending database order, including microseconds and ties.
export function assessPreparation(records: OperationsQueryResult, snapshot: Policies|null, now: Date) {
  if (!records.apps) return records;
  const current = new Map(currentFacts(snapshot?.facts ?? []).filter(f=>f.category==='field' && usable(f)).map(f=>[f.key,f.revision]));
  const marks = new Map(records.events.filter(e=>e.kind==='prepared').map(e=>[e.applicationId,e]));
  const apps = records.apps.map(app=>{
    if (app.stage !== 'saved') return app;
    const decision = evaluatePolicy(snapshot,app.id,app.selectedResumeId ?? null,now);
    if (decision.allowed) {
      const fields = marks.get(app.id)?.reviewedFields ?? {};
      if (Object.entries(fields).some(([key,revision])=>current.get(key)!==revision)) return {...app,fieldsChanged:true};
      return app;
    }
    return {...app, policyReason:decision.reason};
  });
  return {...records,apps};
}
