/**
 * Execution engine (pure orchestration, no network). Runs a batch of applications through a
 * PortalAdapter, one at a time, under the owner's authorization. Proven only against a fake adapter.
 *
 * Guarantees:
 *  - nothing is attempted unless canAct() allows it for that application right now (re-checked per item,
 *    so a revocation or expiry mid-batch stops the remaining items);
 *  - an application counts as confirmed only when the adapter returns a receipt/confirmation;
 *    an unclear result is "pending_confirmation", never assumed success and never retried blindly;
 *  - human-only steps (email codes, CAPTCHAs, attestations) become a blocker on that one application
 *    and the batch continues with the others;
 *  - an application that already has a confirmation, or an attempt in flight, is never submitted twice.
 */
import type { Policies } from './operating-policy';
import { canAct, type Authorization, type Decision } from './authorization-policy';

export type PortalResult =
  | { kind: 'confirmed'; evidence: 'employer_receipt' | 'portal_confirmation'; evidenceId: string }
  | { kind: 'needs_human'; issue: string; nextAction: string; group: 'verification' | 'captcha' | 'attestation' | 'account' | 'other' }
  | { kind: 'unclear'; note: string }
  | { kind: 'failed'; note: string };

export interface PortalAdapter { submit(applicationId: string, resumeVersion: string): Promise<PortalResult> }

export type BatchItem = { applicationId: string; ready: boolean; resumeDocumentId?: string; resumeVersion: string | null; alreadyConfirmed: boolean };

export type ItemOutcome =
  | { applicationId: string; outcome: 'confirmed'; evidence: string; evidenceId: string }
  | { applicationId: string; outcome: 'blocked'; issue: string; nextAction: string; group: string }
  | { applicationId: string; outcome: 'pending_confirmation'; note: string }
  | { applicationId: string; outcome: 'failed'; note: string }
  | { applicationId: string; outcome: 'skipped'; reason: string };

export async function runBatch(opts: {
  policies: () => Promise<Policies | null>; auth: Authorization | null; items: BatchItem[]; adapter: PortalAdapter; now: () => Date; alreadyUsed?: number;
}): Promise<ItemOutcome[]> {
  const results: ItemOutcome[] = [];
  const inFlight = new Set<string>();
  let used = opts.alreadyUsed ?? 0;
  for (const item of opts.items) {
    const id = item.applicationId;
    if (item.alreadyConfirmed) { results.push({ applicationId: id, outcome: 'skipped', reason: 'already_confirmed' }); continue; }
    if (inFlight.has(id)) { results.push({ applicationId: id, outcome: 'skipped', reason: 'duplicate_in_batch' }); continue; }
    if (!item.resumeVersion) { results.push({ applicationId: id, outcome: 'skipped', reason: 'no_resume_version' }); continue; }
    let snapshot: Policies | null = null;
    try { snapshot = await opts.policies(); } catch { /* fail closed for this item */ }
    const decision: Decision = canAct(opts.auth, id, 'submit', opts.now(), used, item.ready, snapshot, item.resumeDocumentId ?? null);
    if (!decision.allowed && decision.reason === 'policy_block') {
      results.push({ applicationId:id, outcome:'blocked', issue:decision.detail, nextAction:'Review the instruction in Prepare.', group:'policy' });
      continue;
    }
    if (!decision.allowed) { results.push({ applicationId: id, outcome: 'skipped', reason: decision.reason }); continue; }
    inFlight.add(id);
    used += 1; // counted when attempted, so a crash or unclear result can never cause a second attempt in the same grant
    let res: PortalResult;
    try { res = await opts.adapter.submit(id, item.resumeVersion); }
    catch { res = { kind: 'unclear', note: 'The portal did not respond clearly. Check for a confirmation before retrying.' }; }
    if (res.kind === 'confirmed' && (!res.evidenceId?.trim() || !['employer_receipt','portal_confirmation'].includes(res.evidence))) {
      results.push({applicationId:id,outcome:'pending_confirmation',note:'Missing receipt evidence. Check before retrying.'});
    } else if (res.kind === 'confirmed') results.push({ applicationId: id, outcome: 'confirmed', evidence: res.evidence, evidenceId: res.evidenceId });
    else if (res.kind === 'needs_human') results.push({ applicationId: id, outcome: 'blocked', issue: res.issue, nextAction: res.nextAction, group: res.group });
    else if (res.kind === 'unclear') results.push({ applicationId: id, outcome: 'pending_confirmation', note: res.note });
    else results.push({ applicationId: id, outcome: 'failed', note: res.note });
  }
  return results;
}
