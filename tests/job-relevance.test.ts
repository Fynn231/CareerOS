import { expect, it } from 'vitest';
import { RELEVANCE_DIMENSIONS, evaluateJobRelevance, type ReviewItem, type RelevanceInput } from '@/lib/job-relevance';
const applicationId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const now='2026-10-23T12:00:00.000Z';
function review(): RelevanceInput {
 return {applicationId, now, job:{source:'greenhouse:figma',jobId:'123',url:'https://boards.greenhouse.io/figma/jobs/123',title:'Engineer'}, source:{status:'available',source:'greenhouse:figma',jobId:'123',url:'https://boards.greenhouse.io/figma/jobs/123',retrievedAt:now,text:'Engineering. 3 years professional experience. US remote. US authorization required. Guaranteed annual base USD 80000. Salaried employment. TypeScript.'}, items:[{id:'experience',dimension:'experience',category:'mandatory',label:'Professional experience',quote:'3 years professional experience.',claim:'I have one year of professional work, excluding school projects.',approved:true,claimProvenance:'user_provided',outcome:'met',requiredYears:3,candidateYears:1}]};
}
it('cannot offset required professional experience failure with a claimed match',()=>{
 const result=evaluateJobRelevance(review());
 expect(result.recommendation).toBe('Skip');
 expect(result.items[0]).toMatchObject({status:'not_demonstrated',sourceSupported:true});
 expect(result.blockers.join(' ')).toMatch(/Professional experience/);
 expect(result.items[0].nextAction).toMatch(/professional/i);
});
function complete(): RelevanceInput {
 const input=review();
 input.items=RELEVANCE_DIMENSIONS.map(d=>({id:d,dimension:d,category:'mandatory',label:d,quote:'Engineering.',claim:'Synthetic explicitly reviewed fact for '+d,approved:true,claimProvenance:'user_provided',outcome:'met',requiredYears:3,candidateYears:4,guaranteedPay:80000,expectedPay:70000,payKind:'guaranteed',payPeriod:'annual',expectedPeriod:'annual',currency:'USD',expectedCurrency:'USD',employment:'salaried'}));
 return input;
}
it('prioritizes only after every hard dimension is supported and preserves input deterministically',()=>{
 const input=complete(), before=JSON.stringify(input);const first=evaluateJobRelevance(input);
 expect(first.recommendation).toBe('Prioritize');expect(first).toEqual(evaluateJobRelevance(input));expect(JSON.stringify(input)).toBe(before);
 input.items.push({...input.items[6],id:'preferred',category:'preferred',outcome:'unknown'});
 expect(evaluateJobRelevance(input).recommendation).toBe('Stretch');
});
it.each(['maximum','ote','commission','unknown'] as const)('holds ambiguous %s pay rather than treating it as guaranteed',payKind=>{
 const input=complete(); input.items[4].payKind=payKind;
 expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');
});
it('holds missing pay floors and mismatched periods/currencies, skips below expectations',()=>{
 for(const patch of [{guaranteedPay:undefined},{expectedPay:undefined},{currency:'EUR'},{payPeriod:'hourly'}] as Partial<ReviewItem>[]){const input=complete();Object.assign(input.items[4],patch);expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');}
 const input=complete();input.items[4].expectedPay=90000;expect(evaluateJobRelevance(input).recommendation).toBe('Skip');
});
it.each(['commission','sales_dependent','driving'] as const)('excludes %s employment even with strong skills',employment=>{
 const input=complete();input.items[5].employment=employment;expect(evaluateJobRelevance(input).recommendation).toBe('Skip');
});
it('holds unknown employment and required years without making up tenure',()=>{
 for(const index of [1,5]){const input=complete();if(index===1)input.items[index].requiredYears=undefined;else input.items[index].employment='unknown';expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');}
});
it('holds unapproved and inferred claims, including claimed negative findings',()=>{
 for(const patch of [{approved:false},{claimProvenance:'ai_inference'},{claim:''}] as Partial<ReviewItem>[]){const input=complete();Object.assign(input.items[0],patch,{outcome:'not_demonstrated'});expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');}
});
it('does not promote missing, cross-job, stale, unsupported or unfetched citations',()=>{
 const variants: RelevanceInput[]=[];
 for(const patch of [{quote:''},{quote:'Not in fetched text'}]){const input=complete();Object.assign(input.items[0],patch);variants.push(input);}
 for(const patch of [{jobId:'456'},{retrievedAt:'2026-10-20T12:00:00.000Z'},{retrievedAt:'invalid'},{retrievedAt:'2026-10-24T12:00:00.000Z'}]){const input=complete();Object.assign(input.source,patch);variants.push(input);}
 for(const status of ['unsupported','unavailable'] as const){const input=complete();input.source={status,reason:'No fetched source'};variants.push(input);}
 for(const input of variants) expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');
});
it('holds missing critical geo, authorization and career facts and absent mandatory requirements',()=>{
 for(const dimension of ['location','work_authorization','career_track']){const input=complete();input.items=input.items.filter(item=>item.dimension!==dimension);expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');}
 const input=complete();input.items.forEach(item=>item.category='preferred');expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');input.items=[];expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');
});
it('holds conflicting hard facts, duplicate IDs and attempts to mark hard dimensions preferred',()=>{
 const input=complete();input.items.push({...input.items[0],id:'conflict',outcome:'not_demonstrated',claim:'Contradictory owner assertion'});
 expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');
 const duplicate=complete();duplicate.items.push({...duplicate.items[0]});expect(evaluateJobRelevance(duplicate).recommendation).toBe('Unknown');
 const preferred=complete();preferred.items[1].category='preferred';preferred.items[1].candidateYears=0;expect(evaluateJobRelevance(preferred).recommendation).toBe('Unknown');
});
it('strong skills cannot offset junior professional experience against the actual required years',()=>{
 const input=complete();input.items[1].candidateYears=1;expect(evaluateJobRelevance(input).recommendation).toBe('Skip');expect(evaluateJobRelevance(input).items[6].status).toBe('met');
});
it('fails closed for malformed, oversized and unrecognized runtime input',()=>{
 for(const value of [null,{}, {items:[]}, {...complete(),items:Array.from({length:201},(_,i)=>({...complete().items[0],id:`row-${i}`}))}, {...complete(),items:[{...complete().items[0],dimension:'made_up'}]}, {...complete(),source:{status:'available'}}])expect(evaluateJobRelevance(value as never).recommendation).toBe('Unknown');
});
it('does not recommend saved titles explicitly excluded by the discovery policy',()=>{
 for(const title of ['Delivery Driver','Commission sales associate','Account Executive']){const input=complete();input.job.title=title;expect(evaluateJobRelevance(input).recommendation).toBe('Skip');}
});
it('fails closed for conflicting skill claims about the same listed requirement',()=>{
 const input=complete();input.items.push({...input.items[6],id:'contradiction',outcome:'not_demonstrated',claim:'Conflicting negative claim'});expect(evaluateJobRelevance(input).recommendation).toBe('Unknown');
});
