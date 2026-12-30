import { useState } from 'react';
import type { Encounter } from './model';
import { GuidePortrait } from './GuidePortrait';
import s from './QuestDeck.module.css';

export function Party({jobs,visit,browse}:{jobs:Encounter[];visit:(id:string)=>void;browse:()=>void}) {
  const [pair,setPair]=useState(()=>jobs.slice(0,2).map(job=>job.id));
  const [compare,setCompare]=useState(false);
  const comparing=compare && jobs.length>=2;
  return <section className={s.roster} aria-label="Party roster">
    <p className={s.eyebrow}>Active Party / Shortlisted roles</p>
    <h2>Your party</h2>
    <p>Saved for this session. Recruiting a role never submits an application.</p>
    <div className={s.tools}>
      {jobs.length>=2 && <button type="button" aria-pressed={comparing} onClick={()=>setCompare(!compare)}>
        {comparing?'Show shortlist':'Compare two roles'}
      </button>}
      <button type="button" onClick={browse}>Browse encounters</button>
    </div>
    {!jobs.length ? <p>Your party is waiting for its first encounter.</p> :
      comparing ? <div className={s.pair}>
        {pair.map((id,i)=>{
          const job=jobs.find(j=>j.id===id);
          if (!job) return null;
          return <article key={i} className={s.option}>
            <label>Role {i+1}
              <select value={id} onChange={event=>{
                const selected=event.target.value;
                setPair(prev=>prev.map((value,index)=>index===i?selected:value===selected?id:value));
              }}>
                {jobs.map(j=><option key={j.id} value={j.id}>{j.title}</option>)}
              </select>
            </label>
            <div className={s.strip}><GuidePortrait job={job}/></div>
            <h3>{job.title}</h3>
            <p>{job.employer} · {job.location}</p>
            <h4>What you’d do</h4><p>{job.mission}</p>
            <h4>Where to start</h4><p>{job.gaps[0]??'No preparation idea recorded.'}</p>
            <button type="button" onClick={()=>visit(id)}>View {job.title}</button>
          </article>;
        })}
      </div> :
      <ul>{jobs.map(job=><li key={job.id}>
        <div className={s.thumbnail}><GuidePortrait job={job}/></div>
        <div>
          <button type="button" aria-label={'View '+job.title} onClick={()=>visit(job.id)}>{job.title} <span aria-hidden="true">↗</span></button>
          <p>{job.employer} · {job.location}</p>
        </div>
      </li>)}</ul>}
  </section>;
}
