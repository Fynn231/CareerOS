"use client";
import { useMemo,useState } from 'react';
import type { ApplicationRecord, RecordEvent } from '@/lib/application-records';
import { MINIMUM_COHORT,outcomes,type Grouping } from '@/lib/outcomes';
import s from './operations.module.css';

export function Outcomes({apps,events,incomplete}:{apps:ApplicationRecord[];events:RecordEvent[];incomplete:boolean}) {
  const [group,setGroup]=useState<Grouping>('family');
  const rows=useMemo(()=>outcomes(apps,events,group),[apps,events,group]);
  return <section className={s.paper} aria-labelledby="outcome-heading">
    <h2 id="outcome-heading">Outcomes after confirmation</h2>
    {incomplete ? <p>Load the complete record before comparing outcomes.</p> : <>
      <p>Each confirmed main-track application counts once per recorded milestone. An offer does not imply an interview event was recorded.</p>
      <div className={s.switches} role="group" aria-label="Group outcomes">
        <button type="button" aria-pressed={group==='family'} onClick={()=>setGroup('family')}>By role family</button>
        <button type="button" aria-pressed={group==='version'} onClick={()=>setGroup('version')}>By résumé version</button>
      </div>
      <p>{group==='family'?'Families are estimates from job titles.':'Version comes from confirmation evidence. Labels alone cannot identify the file.'}</p>
      <p>Interview invitation rates appear from {MINIMUM_COHORT} confirmations per group. Differences can reflect timing and job mix. No ranking or hiring prediction.</p>
      {!rows.length && <p>No confirmed main-track records to compare yet.</p>}
      <div className={s.cohorts}>{rows.map(row=><article key={row.id}>
        <h3>{row.name}</h3>
        {([['Confirmed',row.confirmed],['Assessment invites',row.assessment],['Interview invites',row.interview],['Offers',row.offer]] as const)
          .map(([label,value])=><div key={label}>
            <p>{label} · {value}</p><meter aria-label={label} value={value} min={0} max={row.confirmed}/>
          </div>)}
        <p>{row.rate===null?'Small sample · Counts only':row.rate+'% received an interview invitation'}</p>
      </article>)}</div>
    </>}
  </section>;
}
