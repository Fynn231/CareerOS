import type { TodayApplication } from '@/lib/today-queue-query';
import type { TodayAttention } from './TodayQueue';
import { selectTodayQueue } from '@/lib/today-queue';

export type NextAction = { label:string; line:string; href:string };

export function nextAction(apps:TodayApplication[],today:string,attention:TodayAttention|null):NextAction|null {
  if (attention && (!attention.complete || attention.error)) return null;
  const first=attention?.queue.find(c=>c.kind!=='lead');
  if (first) {
    const label = { interview:'Review interview',assessment:'Review assessment',recruiter_reply:'Review recruiter reply',
      ready:'Check prepared application',lead:'Review job' }[first.kind];
    return { label, line:[first.title, first.employer, first.deadlineLabel].filter(Boolean).join(' · '),
      href:first.kind==='ready'?'/workspace/prepare?application='+first.applicationId:'/workspace/operations/'+first.applicationId };
  }
  const blocked=new Set(attention?.blocked.map(b=>b.applicationId));
  const queue=selectTodayQueue(apps,today);
  const planned=[...queue.today,...queue.overdue].find(a=>!blocked.has(a.id));
  if (planned) return {label:'Prepare this job',line:planned.role+' · '+planned.company,href:'/workspace/prepare?application='+planned.id};
  const hold=attention?.blocked[0];
  if (hold) return {label:'Review a blocker',line:hold.title+' · '+hold.employer,
    href:hold.group==='policy'||hold.group==='facts'?'/workspace/prepare?application='+hold.applicationId:'/workspace/operations/'+hold.applicationId};
  if (queue.other.length) return {label:'Review saved jobs',line:'Choose a role to work on today.',href:'#today-group-2'};
  return {label:'Start with one job',line:'Choose a track and make your first plan.',href:'/workspace/prepare/tutorial'};
}
