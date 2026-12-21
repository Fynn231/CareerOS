import { expect, it } from 'vitest';
import { resumeEvidence, revisionReview } from './resume-evidence';
import type { FactVersion } from './candidate-facts';

const job = {id:'a', role:'SQL analyst', description:'Validate SQL reports and automate handoffs.',
  company:'Paper Comet', posting_url:null, stage:'saved'};
function statement(value:string, key='story'): FactVersion {
  return {key,value,revision:1,category:'statement',provenance:'owner_confirmed'};
}
const source = statement('Our team reduced SQL reports from 15 minutes to 5 minutes in May 2025.');

it('prefers specific matched impact while keeping ownership, dates and measurements intact',()=>{
  const result=resumeEvidence(job, [statement('I read reports.', 'read'),source,
    statement('I plan to automate SQL reports and handoffs.', 'future'),
    {...statement('I automate SQL reports.', 'inferred'),provenance:'document'},
    statement(source.value,'repeat')],[]);
  expect(result.ranked.map(item=>item.fact.value)).toEqual([source.value,'I read reports.']);
  expect(result.ranked[0]).toMatchObject({hits:['sql','reports'],impact:true,measured:true});
  expect(result.draft).toMatchObject({ok:true,text:source.value+'\nI read reports.'});
});

it('declines drafting from a missing posting or a superseded fact',()=>{
  expect(resumeEvidence({...job,description:null},[source],[]).draft.ok).toBe(false);
  expect(resumeEvidence(job,[source,{...source,revision:2,provenance:'document'}],[]).draft.ok).toBe(false);
});

it.each(['May 2026','I reduced SQL reports.', 'I earned a certificate.', 'I know Rust.', 'I saved 30 minutes.',
  'I deployed the planned feature.'])('flags unsupported changes and preserves the removed evidence for review: %s', changed=>{
  const review=revisionReview(source.value,changed,[source]);
  expect(review).toMatchObject({unsupported:[changed],removed:[source.value],added:[changed]});
});

it('catches duplicate bullets regardless of casing and punctuation',()=>{
  const copy=source.value.toUpperCase();
  expect(revisionReview('',source.value+'\n• '+copy,[source]).duplicates).toEqual([copy]);
});
