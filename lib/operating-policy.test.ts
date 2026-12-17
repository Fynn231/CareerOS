import { expect, it, vi } from 'vitest';
import { evaluatePolicy, type Rule } from './operating-policy';
import { checkReadiness } from './readiness-gate';
import { runBatch } from './execution-engine';
import { canAct } from './authorization-policy';
import { countApplications, type ApplicationRecord, type RecordEvent } from './application-records';

const now = new Date('2026-12-17T11:00:00Z');
const auth = { id:'grant', applicationIds:['a','b'], actions:['submit' as const], maxActions:2,
  grantedAt:'2026-12-17T10:00:00Z', expiresAt:'2026-12-17T12:00:00Z', revokedAt:null };
const rule: Rule = { rule_id:'r1', version:1, supersedes:null, application_id:'a',
  instruction:'Double-check the training date.', effective_at:auth.grantedAt, kind:'field', subject:'training' };
const item = {applicationId:'a',ready:true,resumeDocumentId:'1',resumeVersion:'Résumé',alreadyConfirmed:false};

it('blocks the wrong résumé even if the display label matches', () => {
  const snapshot = {rules:[{...rule,kind:'resume' as const,subject:'2'}],facts:[]};
  expect(canAct(auth,'a','submit',now,0,true,snapshot,'1')).toMatchObject({allowed:false,ruleId:'r1',version:1});
  expect(canAct(auth,'a','submit',now,0,true,snapshot,'2')).toEqual({allowed:true});
});
it('stops using an old date as soon as a correction awaits confirmation', () => {
  const snapshot = {rules:[rule],facts:[{key:'training',category:'field' as const,provenance:'owner_confirmed' as const,revision:1,value:'2024-12-01'}]};
  expect(evaluatePolicy(snapshot,'a',null,now).allowed).toBe(true);
  expect(evaluatePolicy({...snapshot,facts:[...snapshot.facts,{...snapshot.facts[0],revision:2,value:'2025-01-01',provenance:'document'}]},'a',null,now).allowed).toBe(false);
});
it('rejects unanswered required questions and owner attestations regardless of facts', () => {
  expect(checkReadiness([{kind:'fact',key:'date',label:'Date'}, {kind:'attestation',key:'agree',label:'Terms'}],
    {agree:'yes'},true).needsOwner.map(r=>r.key)).toEqual(['date','agree']);
});
it('keeps a standing instruction until its replacement takes effect, independent of load order', () => {
  const next:Rule = {...rule,kind:'disabled',version:2,supersedes:1,effective_at:auth.expiresAt};
  const snapshot = {rules:[next,rule],facts:[]};
  const denied = evaluatePolicy(snapshot,'a',null,now);
  expect(denied).toMatchObject({allowed:false,ruleId:'r1',version:1});
  expect(checkReadiness([],{},true,denied).ready).toBe(false);
  expect(evaluatePolicy(snapshot,'a',null,new Date(auth.expiresAt))).toMatchObject({allowed:true,ruleId:'r1',version:2});
  expect(canAct(auth,'a','submit',now,0,true,null)).toMatchObject({reason:'policy_block'});
});
it('requires a real evidence reference, skips duplicates, and continues after a policy block', async () => {
  const submit = vi.fn(async()=>({kind:'confirmed' as const,evidence:'employer_receipt' as const,evidenceId:' '}));
  const b = {...item,applicationId:'b'};
  const results = await runBatch({auth,policies:async()=>({rules:[rule],facts:[]}),items:[item,b,b],now:()=>now,adapter:{submit}});
  expect(results[0]).toMatchObject({outcome:'blocked',issue:expect.stringContaining('training')});
  expect(results[1].outcome).toBe('pending_confirmation');
  expect(results[2]).toMatchObject({reason:'duplicate_in_batch'});
  expect(submit).toHaveBeenCalledExactlyOnceWith('b','Résumé');
});
it('never treats a planned credential as earned', () => {
  expect(evaluatePolicy({rules:[{...rule,kind:'credential'}],facts:[{key:'training',value:'Cloud pilot',category:'planned',
    revision:1,provenance:'owner_confirmed'}]},'a',null,now).allowed).toBe(false);
});
it('keeps side income and unverified submissions out of confirmed main counts', () => {
  const job:ApplicationRecord = {id:'a',track:'main',stage:'applied',title:'Tech',employer:'Blue',
    location:null,requisitionId:null,canonicalUrl:null,discoveryJobId:null,discoverySource:null};
  const receipt:RecordEvent = {applicationId:'b',kind:'employer_receipt',occurredAt:auth.grantedAt,
    dedupeKey:'ref',completedAt:null,deadlineAt:null,deadlineTz:null,detail:null};
  expect(countApplications([job,{...job,id:'b',track:'side_income'}],[receipt])).toMatchObject({
    pendingConfirmation:1,confirmed:0,sideIncomeConfirmed:1});
});
it('fails closed on malformed, future or revoked grants and bad counts', () => {
  for (const change of [{grantedAt:auth.expiresAt},{expiresAt:'invalid'},{revokedAt:'bad'},{maxActions:NaN}]) {
    expect(canAct({...auth,...change},'a','submit',now,0,true,{rules:[],facts:[]}).allowed).toBe(false);
  }
  expect(canAct(auth,'a','submit',now,-1,true,{rules:[],facts:[]}).allowed).toBe(false);
});
