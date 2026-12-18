import { isConfirmingKind, normalizeTitle, type ApplicationRecord, type RecordEvent } from './application-records';

export const MINIMUM_COHORT=10;
export type Grouping='family'|'version';
const families:[RegExp,string][]=[
  [/\b(cybersecurity|cyber|security|soc|grc)\b/,'Security'],
  [/\b(product|solutions|consultant)\b/,'Product and solutions'],
  [/\b(data|analytics|bi|business intelligence|business analyst)\b/,'Analytics'],
  [/\b(cloud|infrastructure|support|help desk|systems|it|network)\b/,'Infrastructure and support'],
  [/\b(analyst|operations)\b/,'Operations and analysis'],
  [/\b(engineer|developer|software|programmer)\b/,'Software engineering'],
  [/\b(research|science|laboratory|clinical)\b/,'Science and research'],
];
function version(receipts:RecordEvent[]) {
  const ids=new Set(receipts.flatMap(r=>r.resumeDocumentId?[r.resumeDocumentId]:[]));
  const labels=new Set(receipts.flatMap(r=>r.resumeVersion?.trim()?[r.resumeVersion.trim()]:[]));
  if (ids.size>1 || labels.size>1) return {id:'conflict',name:'Conflicting evidence'};
  const id=[...ids][0], label=[...labels][0];
  if (id) return {id:'file:'+id,name:(label||'File')+' · '+id.slice(0,8)};
  if (label) return {id:'label:'+label,name:label+' · Label only'};
  return {id:'unknown',name:'Version unknown'};
}

export function outcomes(apps:ApplicationRecord[],events:RecordEvent[],group:Grouping) {
  const rows=new Map<string,{name:string; confirmed:number; assessment:number; interview:number; offer:number}>();
  const seen=new Set<string>();
  const byJob=new Map<string,RecordEvent[]>();
  for (const event of events) {
    const list=byJob.get(event.applicationId)??[];
    list.push(event);
    byJob.set(event.applicationId,list);
  }
  for (const job of apps) {
    if (job.track!=='main' || seen.has(job.id)) continue;
    seen.add(job.id);
    const mine=byJob.get(job.id)??[];
    const receipts=mine.filter(event=>isConfirmingKind(event.kind));
    if (!receipts.length) continue;
    const family=families.find(([rule])=>rule.test(normalizeTitle(job.title)))?.[1]??'Other or unclear';
    const {id,name}=group==='family'?{id:family,name:family}:version(receipts);
    const row=rows.get(id)??{name,confirmed:0,assessment:0,interview:0,offer:0};
    row.confirmed++;
    const kinds=new Set(mine.map(event=>event.kind));
    if (kinds.has('assessment_invite')) row.assessment++;
    if (kinds.has('interview_invite')) row.interview++;
    if (kinds.has('offer')) row.offer++;
    rows.set(id,row);
  }
  return [...rows].map(([id,row])=>({...row,id,
    rate:row.confirmed>=MINIMUM_COHORT?Math.round(row.interview*100/row.confirmed):null,
  })).sort((a,b)=>b.confirmed-a.confirmed||a.name.localeCompare(b.name));
}
