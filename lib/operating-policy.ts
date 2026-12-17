import { currentFacts, usable, type FactVersion } from './candidate-facts';

export const ruleNames = {
  hold: 'Pause preparation and submission',
  field: 'Require a confirmed form field',
  credential: 'Require a confirmed earned credential',
  resume: 'Require the current saved résumé version',
  disabled: 'Retire this instruction',
};
export type Rule = {
  rule_id: string; version: number; supersedes: number | null; effective_at: string;
  application_id: string | null; instruction: string; kind: keyof typeof ruleNames; subject: string;
};
export type Policies = { rules: Rule[]; facts: FactVersion[] };
export type PolicyDecision = {
  allowed: boolean; ruleId: string; version: number; reason: string;
  checked: {ruleId: string; version: number}[];
};

export function currentRules(history: Rule[], now: Date): Rule[] {
  const latest = new Map<string, Rule>();
  for (const rule of history) {
    if (Date.parse(rule.effective_at) <= now.getTime() && rule.version > (latest.get(rule.rule_id)?.version ?? 0)) {
      latest.set(rule.rule_id, rule);
    }
  }
  return [...latest.values()].sort((a,b) => a.rule_id < b.rule_id ? -1 : a.rule_id > b.rule_id ? 1 : 0);
}

// Owner instructions can only add constraints. Passing this check never grants authority.
export function evaluatePolicy(snapshot: Policies | null, applicationId: string, resumeId: string | null, now: Date): PolicyDecision {
  const checked: PolicyDecision['checked'] = [];
  const base = {ruleId:'core', version:1, checked};
  if (!snapshot || !Number.isFinite(now.getTime()) || snapshot.rules.some(r =>
    !Number.isFinite(Date.parse(r.effective_at)) || !Object.hasOwn(ruleNames,r.kind) ||
    !Number.isSafeInteger(r.version) || r.version < 1 || r.supersedes !== (r.version === 1 ? null : r.version - 1))) {
    return { ...base, allowed:false, reason:'Instructions could not be verified. Reload before continuing.' };
  }
  const facts = new Map(currentFacts(snapshot.facts).map(f => [f.key, f]));
  for (const r of currentRules(snapshot.rules, now)) {
    if (r.application_id !== null && r.application_id !== applicationId) continue;
    const ref = {ruleId:r.rule_id, version:r.version};
    checked.push(ref);
    let problem = '';
    if (r.kind === 'hold') problem = 'Paused by your instruction.';
    if (r.kind === 'resume' && (!resumeId || resumeId !== r.subject)) problem = 'Choose the required résumé version.';
    if (r.kind === 'field' || r.kind === 'credential') {
      const fact = facts.get(r.subject);
      if (!fact || !usable(fact) || fact.category !== r.kind) {
        problem = 'Confirm the ' + (r.kind === 'field' ? 'field' : 'earned credential') + ' “' + r.subject + '” in My facts.';
      }
    }
    if (problem) return {...ref, checked, allowed:false, reason:problem + ' ' + r.instruction + ' (v' + r.version + ')'};
  }
  return {...base, ...checked.at(-1), allowed:true, reason:'All applicable instructions passed.'};
}
