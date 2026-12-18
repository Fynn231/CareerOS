import { expect, it, vi } from 'vitest';
import { draftRegistry, makeDraft, offlineProviders, type DraftRequest } from './draft-providers';

const request = (): DraftRequest => {
  const facts = [
    'Copper Kite caught my attention because the night crew publishes open telescope logs.',
    'I wrote a SQL check that caught missing readings before our morning handoff.',
    'I’d love to help the support team make instrument alerts easier to interpret.',
  ].map((value, i) => ({ key:'line'+i, value, revision:1, category:'statement' as const, provenance:'owner_confirmed' as const }));
  return { kind:'letter', employer:'Copper Kite', otherEmployers:['Paper Comet'], facts,
    sources:facts.map(({key,revision}) => ({key,revision})) };
};

it.each(['letter','resume','preparation'] as const)('returns a labelled zero-cost %s with traceable verbatim text', kind => {
  const input = {...request(),kind};
  for (const {id} of offlineProviders) {
    const result = makeDraft(id,input);
    expect(result).toMatchObject({ok:true,draft:true,provider:id,costUsd:0,inputTokens:0,outputTokens:0});
    if (!result.ok) throw Error();
    expect(result.text).toBe((kind==='letter' ? 'Dear Copper Kite team,\n\n' : '') +
      input.facts.slice(0,kind==='letter'||id==='mock-outline'?3:1).map(f=>f.value).join(kind==='letter'?'\n\n':'\n'));
    expect(result.sources).toEqual(input.sources.slice(0,result.sources.length));
  }
});

it('never supplies contact details, stale statements or unconfirmed material to the provider', () => {
  const plan = vi.fn(offlineProviders[0].plan);
  const generate = draftRegistry([{...offlineProviders[0],plan}]);
  const input = request();
  input.facts.push({...input.facts[1], key:'contact', category:'field', value:'river@example.test'});
  generate('mock-outline',input);
  expect(JSON.stringify(plan.mock.calls)).not.toContain('example.test');
  input.facts.push({...input.facts[1], revision:2, provenance:'document'});
  expect(generate('mock-outline',input)).toEqual({ok:false,error:'missing_evidence'});
  input.sources[1].revision=2;
  for (const category of ['planned','field','statement'] as const) {
    input.facts[4].category=category;
    input.facts[4].provenance=category==='statement'?'inferred':'owner_confirmed';
    expect(generate('mock-outline',input).ok).toBe(false);
  }
  expect(plan).toHaveBeenCalledOnce();
});

it('refuses malformed, billable and failed plans without leaking exceptions', () => {
  expect(makeDraft('missing',request())).toEqual({ok:false,error:'unavailable'});
  expect(()=>draftRegistry([offlineProviders[0],offlineProviders[0]])).toThrow();
  for (const indices of [[0,1,8],[0,1,1],[0,1],[1,0,2],[0,0.5,2],[0,1,2]]) {
    const plan = () => ({ indices, costUsd:indices[1]===1&&indices[2]===2?1:0, inputTokens:0, outputTokens:0 });
    expect(draftRegistry([{...offlineProviders[0],plan}])('mock-outline',request())).toEqual({ok:false,error:'unsafe_output'});
  }
  const generate=draftRegistry([{...offlineProviders[0],plan:()=>{throw Error('private');}}]);
  expect(generate('mock-outline',request())).toEqual({ok:false,error:'provider_failure'});
});

it.each(['Dear [team]', 'I worked for Paper Comet.', 'TBD', 'I led the team — alone.'])('checks assembled text for %s', value => {
  const input = request();
  input.facts[1].value=value;
  expect(makeDraft('mock-outline',input).ok).toBe(false);
});
