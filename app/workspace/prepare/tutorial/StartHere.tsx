"use client";

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { EncounterArt, guideFor, guideName } from '@/components/quest/EncounterArt';
import { planSandboxJob } from '../../discover/sandbox-action';
import { sandboxJobs } from '../../discover/sandbox-jobs';
import { TutorialPanel } from './tutorial-panel';
import s from './tutorial.module.css';

const paths = [
  {name:'Analytics', keyword:'analyst', requisition:'CK-41'},
  {name:'Infrastructure', keyword:'infrastructure', requisition:'PC-27'},
];

export function StartHere({sandbox}:{sandbox:boolean}) {
  const [guide,setGuide]=useState(false);
  const [track,setTrack]=useState('');
  const [role,setRole]=useState('');
  const [state,submit,pending]=useActionState(planSandboxJob,{});
  const [dismissed,setDismissed]=useState(false);
  const next=useRef<HTMLAnchorElement>(null);
  const path=paths.find(t=>t.name===track);
  const mentor=path?guideName(guideFor(path.name,'Main quests')):'';
  const stage=state.id?3:role?3:path?2:1;
  const job=sandboxJobs.find(j=>j.requisition===path?.requisition);

  useEffect(()=>{if (state.id) next.current?.focus();},[state.id]);
  if (guide) return <TutorialPanel/>;
  return <main className={s.root}>
    <p className={s.eyebrow}>{sandbox?'Local sandbox · Fictional roles':'Quick start'}</p>
    <h1 className={s.heading}>One role for today.</h1>
    <p className={s.intro}>Choose a career track. Pick a role you’d like to explore. Adding it to Today makes a plan and sends nothing to an employer.</p>
    <ol className={s.stepper} aria-label="Quick start progress">
      {['Choose a track','Pick a role','Plan your day'].map((label,i)=><li key={label} aria-current={stage===i+1?'step':undefined} data-done={stage>i+1||(!!state.id)}>
        <span aria-hidden="true">{i+1}</span>{label}</li>)}
    </ol>
    {state.id ? <section className={s.start}>
      <h2 className={s.saved}>Plan saved</h2>
      <p role="status">{job?.role} at {job?.company} is on your list for today.</p>
      <Link ref={next} href="/workspace/today">Open my plan</Link>
      <Link href={'/workspace/prepare?application='+state.id}>Prepare this role</Link>
    </section> : <form className={s.start} action={submit} onSubmit={e=>{
        if (pending || !sandbox || role!==job?.requisition) e.preventDefault();
        else setDismissed(false);
      }}>
      <fieldset disabled={pending}>
        <legend>1 / Choose a track</legend>
        <div className={s.paths}>
          {paths.map(t=><label key={t.name} className={s.trackCard}>
            <span className={s.trackArt} aria-hidden="true"><EncounterArt category="Main quests" track={t.name}/></span>
            <span className={s.trackName}>
              <input type="radio" name="track" value={t.name} checked={track===t.name} required
                onChange={()=>{setTrack(t.name);setRole('');setDismissed(true);}}/>
              {t.name}
            </span>
          </label>)}
        </div>
      </fieldset>
      {path && <p className={s.mentor}><span aria-hidden="true">✦</span> Your mentor for this track: <strong>{mentor}</strong></p>}
      {path && (sandbox && job ? <>
        <fieldset disabled={pending}>
          <legend>2 / Pick a fictional role</legend>
          <label>
            <input type="radio" name="requisition" checked={role===job.requisition} value={job.requisition}
              required onChange={()=>setRole(job.requisition)}/>
            {job.role} · {job.company}
          </label>
          <p>{job.location} · {job.requisition} · Posting age unknown</p>
          <p>{job.description}</p>
        </fieldset>
        <button type="submit" aria-disabled={pending||!role} aria-busy={pending}>
          {pending?'Saving your plan…':'Add to Today'}
        </button>
        {state.error && !dismissed && !pending && <p role="alert">{state.error} <Link href="/workspace/today">Check Today</Link></p>}
      </> : <>
        <h2>2 / Pick a role in Discover</h2>
        <p>Review the employer’s requirements, then choose Add to Today on a role you like.</p>
        <Link prefetch={false} href={'/workspace/discover?keywords='+encodeURIComponent(path.keyword)}>Browse {path.name} roles</Link>
      </>)}
    </form>}
    <footer className={s.foot}>
      <Link href="/workspace/today">Skip to Today</Link>
      <button type="button" disabled={pending} onClick={()=>setGuide(true)}>Walk through all tools</button>
      <Link href="/workspace/help">Help</Link>
    </footer>
  </main>;
}
