import type { ItemOutcome } from './execution-engine';
import { isUuid } from './resume-library';

export type LocalItem = {job:string; document:string; digest:string; cityRevision:number};
export type LocalOutcome = ItemOutcome | {applicationId:string; outcome:'receipt_ready'; receipt:string};
export const parseLocalItem=(value:FormDataEntryValue):LocalItem|null=>{
  if (typeof value!=='string') return null;
  const pair=value.split('/');
  const [job,document,digest,revision]=pair;
  if (pair.length!==4 || !isUuid(job) || !isUuid(document) || !/^[a-f0-9]{64}$/.test(digest) ||
      !/^[1-9]\d{0,9}$/.test(revision) || Number(revision)>2147483647) return null;
  return {job,document,digest,cityRevision:Number(revision)};
};

// A local permission can never be passed to an outbound PortalAdapter. The SQL
// fixture checks and consumes the specific grant within each attempt transaction.
export async function runFictionalBatch(items:LocalItem[], attempt:(item:LocalItem)=>Promise<unknown>) {
  const outcomes:LocalOutcome[]=[];
  const seen=new Set<string>();
  for (const item of items) {
    const applicationId=item.job;
    if (seen.has(applicationId)) {
      outcomes.push({applicationId,outcome:'skipped',reason:'Duplicate in batch.'});
      continue;
    }
    seen.add(applicationId);
    try {
      const result=await attempt(item);
      if (!result || typeof result!=='object' || !('decision' in result) || typeof result.decision!=='string') throw Error();
      if (result.decision==='pending') {
        if (!('receipt' in result) || !isUuid(result.receipt)) throw Error();
        outcomes.push({applicationId,outcome:'receipt_ready',receipt:result.receipt});
        continue;
      }
      const reason:Record<string,string>={
        review_fields:'A required fact changed. Review the form again in Prepare.',
        review_city:'Confirm your current city in My facts.', review_pdf:'Approve the selected PDF in Prepare.',
        wrong_resume:'Review the résumé in the permission.', not_ready:'Review readiness and open blockers in Prepare.',
        expired:'Permission expired.', revoked:'Permission revoked.', limit_reached:'Attempt limit reached.',
        no_authorization:'No matching permission.',not_in_batch:'This job is outside the permission.',
        already_processed:'Already processed. Review Operations.', already_attempted:'Check the previous attempt before proceeding.',
        unknown_fixture:'Only the two fictional listings are supported.',
      };
      const issue=result.decision.startsWith('policy_block:')?'A standing instruction blocked this job.':
        Object.hasOwn(reason,result.decision)?reason[result.decision]:null;
      if (!issue) throw Error();
      outcomes.push({applicationId,outcome:'blocked',group:'other',issue,nextAction:'Review the activity log.'});
    } catch {
      outcomes.push({applicationId,outcome:'pending_confirmation',note:'Result uncertain. Check receipts before retrying.'});
    }
  }
  return outcomes;
}
