import { canonicalPostingUrl, isExcludedTitle, type SourceKey } from './job-discovery';
import { classifyRecommendation, type JobRequirement, type Recommendation } from './qualification-evidence';
import { isStrictUuid } from './today-queue';

export const RELEVANCE_DIMENSIONS = ['career_track', 'experience', 'location', 'work_authorization', 'salary', 'employment_terms', 'skills'] as const;
export type RelevanceDimension = typeof RELEVANCE_DIMENSIONS[number];
export const DIMENSION_LABELS: Record<RelevanceDimension,string> = {career_track:'Career track',experience:'Professional experience',location:'Location',work_authorization:'Work authorization',salary:'Guaranteed pay',employment_terms:'Employment terms',skills:'Skills'};
export type QualificationJob = {source: SourceKey | null; jobId: string | null; url: string | null; title: string};
export type JobSourceText = {status:'available';source:SourceKey;jobId:string;url:string;retrievedAt:string;text:string} | {status:'unsupported'|'unavailable';reason:string};
export type ReviewItem = {
 id:string;dimension:RelevanceDimension;category:'mandatory'|'preferred';label:string;quote:string;
 claim:string;approved:boolean;claimProvenance:'user_provided'|'ai_inference';outcome:'unknown'|'met'|'not_demonstrated';
 requiredYears?:number;candidateYears?:number;
 guaranteedPay?:number;expectedPay?:number;payKind?:'guaranteed'|'maximum'|'ote'|'commission'|'unknown';
 payPeriod?:'annual'|'hourly';expectedPeriod?:'annual'|'hourly';currency?:string;expectedCurrency?:string;
 employment?:'salaried'|'guaranteed_hourly'|'commission'|'sales_dependent'|'driving'|'unknown';
};
export type RelevanceInput = {applicationId:string;now:string;job:QualificationJob;source:JobSourceText;items:ReviewItem[]};
export type ItemResult = {id:string;dimension:RelevanceDimension;label:string;status:'met'|'unknown'|'not_demonstrated';sourceSupported:boolean;quote:string;claim:string;provenance:string;reason:string;nextAction:string};
export type RelevanceResult = {recommendation:Recommendation;reason:string;items:ItemResult[];blockers:string[];unknowns:string[];scope:'owner_review_not_independent_verification'};
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const bounded=(value:unknown,max:number):value is string=>typeof value==='string'&&value.length<=max;
function validInput(value:unknown):value is RelevanceInput {
 if(!record(value)||!isStrictUuid(value.applicationId)||!bounded(value.now,40)||!Number.isFinite(Date.parse(value.now))||!record(value.job)||!bounded(value.job.title,300)||!record(value.source)||!Array.isArray(value.items)||value.items.length>200)return false;
 const source=value.source;
 if(source.status==='available'){
  if(!bounded(source.source,80)||!bounded(source.jobId,64)||!bounded(source.url,2048)||!bounded(source.retrievedAt,40)||!bounded(source.text,120_000)||!source.text.trim())return false;
 }else if(!['unsupported','unavailable'].includes(source.status as string)||!bounded(source.reason,2000))return false;
 return value.items.every(item=>record(item)&&bounded(item.id,64)&&/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(item.id)&&RELEVANCE_DIMENSIONS.includes(item.dimension as RelevanceDimension)&&['mandatory','preferred'].includes(item.category as string)&&bounded(item.label,240)&&bounded(item.quote,2000)&&bounded(item.claim,1200)&&typeof item.approved==='boolean'&&['user_provided','ai_inference'].includes(item.claimProvenance as string)&&['unknown','met','not_demonstrated'].includes(item.outcome as string));
}
export function evaluateJobRelevance(input:RelevanceInput):RelevanceResult {
 if(!validInput(input))return {recommendation:'Unknown',reason:'Invalid or oversized review input. No facts have been established.',items:[],blockers:[],unknowns:['Correct the review inputs and evaluate again.'],scope:'owner_review_not_independent_verification'};
 const source=input.source;
 const sourceSupported=source.status==='available' && source.source===input.job.source && source.jobId===input.job.jobId
  && canonicalPostingUrl(source.source,source.jobId,source.url)!==null && canonicalPostingUrl(source.source,source.jobId,source.url)===canonicalPostingUrl(input.job.source,input.job.jobId,input.job.url)
  && Number.isFinite(Date.parse(source.retrievedAt)) && Date.parse(input.now)>=Date.parse(source.retrievedAt) && Date.parse(input.now)-Date.parse(source.retrievedAt)<=86_400_000 && source.text.length<=120_000;
 const items:ItemResult[]=input.items.map(item=>{
  const supported=sourceSupported && source.status==='available' && item.quote.trim().length>0 && source.text.includes(item.quote);
  const approved=item.approved && item.claimProvenance==='user_provided' && item.claim.trim().length>0;
  let status:ItemResult['status']=supported&&approved?item.outcome:'unknown';
  let reason=!supported?'Job quote is missing, stale, unsupported or not found in this job’s fetched text.':!approved?'A specific user-provided claim needs explicit owner approval.':'Owner-reviewed comparison; not independently verified.';
  let nextAction=!supported?'Open the official posting; reload supported source text and copy an exact relevant quote.':!approved?'Enter a specific factual claim and explicitly approve it after reviewing.':'Review the cited requirement against your claim before proceeding.';
  if(status!=='unknown' && item.dimension==='experience') {
   if(!Number.isFinite(item.requiredYears)||!Number.isFinite(item.candidateYears)||item.requiredYears!<0||item.candidateYears!<0){status='unknown';reason='Required and candidate professional years must both be explicit.';}
   else {status=item.candidateYears!>=item.requiredYears!?'met':'not_demonstrated';reason=`Owner reports ${item.candidateYears} professional years; job requires ${item.requiredYears}. Years are not inferred or summed from files.`;}
   nextAction='Confirm required professional years from the quote; count only non-overlapping professional work, not school projects or duplicated resumes.';
  }
  if(status!=='unknown' && item.dimension==='salary') {
   if(item.payKind!=='guaranteed' || !Number.isFinite(item.guaranteedPay) || !Number.isFinite(item.expectedPay) || item.guaranteedPay!<=0 || item.expectedPay!<=0 || !['annual','hourly'].includes(item.payPeriod??'') || item.payPeriod!==item.expectedPeriod || !/^[A-Z]{3}$/.test(item.currency??'') || item.currency!==item.expectedCurrency) {
    status='unknown';reason='A guaranteed base-pay floor and your expectation in the same currency and period are required. Maximum, OTE and commission are not guaranteed pay.';
   } else {status=item.guaranteedPay!>=item.expectedPay!?'met':'not_demonstrated';reason=`Cited guaranteed floor ${item.currency} ${item.guaranteedPay}/${item.payPeriod}; owner expects ${item.expectedPay}/${item.expectedPeriod}. No currency or annual/hourly conversion is inferred.`;}
   nextAction='Verify the guaranteed base-pay minimum, currency and pay period in the quote; ask the employer if absent. Do not use maximum or OTE.';
  }
  if(status!=='unknown' && item.dimension==='employment_terms') {
   if(['commission','sales_dependent','driving'].includes(item.employment??'')){status='not_demonstrated';reason='Commission, sales-dependent and driving roles are excluded from recommendations.';}
   else if(!['salaried','guaranteed_hourly'].includes(item.employment??'')){status='unknown';reason='Salaried or guaranteed-hourly terms have not been established.';}
   nextAction='Confirm salaried employment or a guaranteed hourly rate and guaranteed paid hours; exclude commission/sales-dependent or driving work.';
  }
  return {id:item.id,dimension:item.dimension,label:item.label||DIMENSION_LABELS[item.dimension],status,sourceSupported:supported,quote:item.quote,claim:item.claim,provenance:item.claimProvenance,reason,nextAction};
 });
 const requirements:JobRequirement[]=input.items.map((item,index)=>({id:item.id,label:item.label||DIMENSION_LABELS[item.dimension],category:item.category,minStage:'screening',evidence:items[index].sourceSupported&&source.status==='available'?[{source:source.source,jobId:source.jobId,url:source.url,field:item.dimension,excerpt:item.quote}]:[],provenance:items[index].sourceSupported?'employer':'user_provided',satisfied:items[index].status==='met',unknown:items[index].status==='unknown',whySatisfied:item.claim,whyUnsatisfied:items[index].status==='not_demonstrated'?items[index].reason:undefined}));
 const references=input.items.filter((_,i)=>items[i].status!=='unknown').map(item=>({applicationId:input.applicationId,versionKey:`review-${item.id}`,sourceSha256:null,rationale:item.claim,evidenceIds:[item.id],approval:'approved' as const,claimProvenance:'user_provided' as const}));
 const core=classifyRecommendation(requirements,references,{applicationId:input.applicationId,approvedReferenceCount:0});
 const missing=RELEVANCE_DIMENSIONS.filter(d=>!input.items.some(item=>item.dimension===d&&item.category==='mandatory'&&item.label.trim())).map(d=>`${DIMENSION_LABELS[d]}: establish a mandatory requirement and owner-reviewed evidence.`);
 const conflicts=RELEVANCE_DIMENSIONS.filter(d=>d!=='skills'&&input.items.filter(item=>item.dimension===d).length>1);
 const skillConflicts=input.items.some((item,index)=>item.dimension==='skills'&&item.approved&&item.claimProvenance==='user_provided'&&item.outcome!=='unknown'&&input.items.some((other,j)=>j!==index&&other.dimension==='skills'&&other.approved&&other.claimProvenance==='user_provided'&&other.label.trim().toLowerCase()===item.label.trim().toLowerCase()&&other.quote===item.quote&&other.outcome!=='unknown'&&other.outcome!==item.outcome));
 const invalid=!isStrictUuid(input.applicationId)||new Set(input.items.map(item=>item.id)).size!==input.items.length||conflicts.length>0||skillConflicts||input.items.some(item=>item.dimension!=='skills'&&item.category!=='mandatory');
 const unknowns=[...core.unknowns,...missing,...(invalid?['Resolve invalid identifiers, conflicting dimension facts or incorrectly preferred hard gates.']:[])];
 const criticalUnknown=items.some((item,i)=>input.items[i].category==='mandatory'&&item.status==='unknown')||missing.length>0||invalid;
 const excluded=isExcludedTitle(input.job.title);
 if(excluded&&!invalid)return {recommendation:'Skip',reason:'The saved role title is excluded by the no-sales/commission/driving discovery policy. This is a conservative policy exclusion, not independent verification of the posting.',items,blockers:[`Excluded saved title: ${input.job.title}`,...core.blockers],unknowns,scope:'owner_review_not_independent_verification'};
 return {recommendation:invalid?'Unknown':core.recommendation==='Skip'?'Skip':criticalUnknown?'Unknown':core.recommendation,reason:invalid?'Invalid or conflicting review inputs.':core.recommendation==='Skip'?core.reason:criticalUnknown?'Hold: critical relevance facts are not established.':core.reason,items,blockers:invalid?[]:core.blockers,unknowns,scope:'owner_review_not_independent_verification'};
}
