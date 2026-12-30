"use client";
import { useMemo, useState } from 'react';
import type { ApplicationRecord, RecordEvent } from '@/lib/application-records';
import { minimumConfirmations, outcomeCards, type Grouping } from '../_intel/outcomes';
import s from './operations.module.css';
import c from './outcomes.module.css';

export function Outcomes({apps,events,incomplete}:{apps:ApplicationRecord[];events:RecordEvent[];incomplete:boolean}) {
  const [group,setGroup]=useState<Grouping>('family');
  const rows=useMemo(()=>incomplete ? [] : outcomeCards(apps,events,group),[apps,events,group,incomplete]);
  return <section className={s.paper} aria-labelledby="outcome-heading">
    <h2 id="outcome-heading">Outcomes after confirmation</h2>
    {incomplete ? <p aria-live="polite" aria-atomic="true">Load the complete record before comparing outcomes.</p> : <>
      <p>Each confirmed main-track application counts once per recorded milestone. An offer does not imply an interview event was recorded.</p>
      <div className={s.switches} role="group" aria-label="Group outcomes">
        <button type="button" aria-pressed={group==='family'} onClick={()=>setGroup('family')}>By role family</button>
        <button type="button" aria-pressed={group==='version'} onClick={()=>setGroup('version')}>By résumé version</button>
      </div>
      <p aria-live="polite" aria-atomic="true">{group==='family'?'Families are estimates from job titles.':'Version comes from confirmation evidence. Labels alone cannot identify the file.'}</p>
      {!rows.length ? <p>No confirmed main-track records to compare yet.</p> :
        <div className={c.grid}>{rows.map(row=><article key={row.id} className={c.card}>
          <h3>{row.name}</h3>
          <p className={c.summary}>
            <strong>{row.interview} of {row.confirmed}</strong> received an interview invitation
          </p>
          {row.rate === null ? <div className={c.note}>
            <p>{row.remaining > 0 ? 'Small sample · Counts only' : 'Counts only'}</p>
            <p>{row.note}</p>
          </div> : <div className={c.rate}>
            <meter aria-label={'Interview invitations for '+row.name} value={row.interview}
              min={0} max={row.confirmed} aria-valuetext={row.interview+' of '+row.confirmed}/>
            <strong>{row.rate}%</strong>
          </div>}
          <dl className={c.details}>
            {([['Confirmed',row.confirmed],['Assessment invites',row.assessment],
              ['Interview invites',row.interview],['Offers',row.offer]] as const).map(([label,value])=>
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </article>)}</div>}
      <p>Rates require at least {minimumConfirmations} confirmations per group. Timing and job mix can affect the results. A higher rate alone doesn’t tell you which résumé to use.</p>
    </>}
  </section>;
}
