/**
 * Authorization policy (pure). Models the owner's per-batch approval to act on specific applications.
 * Nothing here submits anything: it only answers "is this action currently allowed, and if not, why".
 * Preparing, authorizing and a verified submission are separate states; authorization is never implied.
 */
import { evaluatePolicy, type Policies } from './operating-policy';
export type Authorization = {
  id: string;
  applicationIds: string[];
  actions: Array<'submit'>;
  grantedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  maxActions: number;
};
export type Decision = { allowed: true } | { allowed: false; reason:'policy_block'; detail:string; ruleId:string; version:number } | { allowed: false; reason: 'no_authorization' | 'not_in_batch' | 'action_not_granted' | 'expired' | 'revoked' | 'limit_reached' | 'not_ready' };

export function canAct(
  auth: Authorization | null, applicationId: string, action: 'submit', now: Date,
  usedCount: number, ready: boolean, snapshot: Policies | null = null, resumeId: string | null = null,
): Decision {
  if (!auth) return { allowed: false, reason: 'no_authorization' };
  if (!Number.isFinite(now.getTime()) || !Number.isFinite(Date.parse(auth.grantedAt)) || Date.parse(auth.grantedAt) > now.getTime() ||
      !Number.isFinite(Date.parse(auth.expiresAt)) || !Number.isSafeInteger(usedCount) || usedCount < 0 ||
      !Number.isSafeInteger(auth.maxActions) || auth.maxActions < 1) return { allowed:false, reason:'no_authorization' };
  if (auth.revokedAt !== null && !Number.isFinite(Date.parse(auth.revokedAt))) return {allowed:false,reason:'revoked'};
  if (auth.revokedAt && new Date(auth.revokedAt) <= now) return { allowed: false, reason: 'revoked' };
  if (new Date(auth.expiresAt) <= now) return { allowed: false, reason: 'expired' };
  if (!auth.applicationIds.includes(applicationId)) return { allowed: false, reason: 'not_in_batch' };
  if (!auth.actions.includes(action)) return { allowed: false, reason: 'action_not_granted' };
  if (usedCount >= auth.maxActions) return { allowed: false, reason: 'limit_reached' };
  if (!ready) return { allowed: false, reason: 'not_ready' };
  const policy = evaluatePolicy(snapshot,applicationId,resumeId,now);
  if (!policy.allowed) return {allowed:false,reason:'policy_block',detail:policy.reason,ruleId:policy.ruleId,version:policy.version};
  return { allowed: true };
}

export const revoke = (auth: Authorization, now: Date): Authorization => ({ ...auth, revokedAt: auth.revokedAt ?? now.toISOString() });
