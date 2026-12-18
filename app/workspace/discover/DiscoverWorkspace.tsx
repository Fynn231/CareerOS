"use client";
import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DiscoveryJob } from '@/lib/job-discovery';
import type { DiscoveryFeed } from '@/lib/job-discovery-server';
import { saveDiscoveryAction, type DiscoverySaveState } from './actions';
import s from './DiscoverWorkspace.module.css';
type SourceOption = {key:string;company:string;provider:string};
export type DiscoverProps = {source:string; sources:readonly SourceOption[]; keywords:string; location:string; available:boolean; notice?:string; feed:DiscoveryFeed};
function JobCard({job, available, onSaved}:{job:DiscoveryJob;available:boolean;onSaved:(state:DiscoverySaveState)=>void}) {
  const [state,action,pending] = useActionState<DiscoverySaveState,FormData>(saveDiscoveryAction,{});
  const router = useRouter();
  const retry = useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{
    if(!pending && state.error && document.activeElement===document.body) retry.current?.focus();
  },[pending,state]);
  useEffect(()=>{if(state.id && !state.error) {onSaved(state); router.refresh();}},[state,router,onSaved]);
  return <article className={s.job}>
    <p className={s.employer}>{job.company}</p>
    <h2>{job.title}</h2>
    <p>{job.location}</p>
    <p className={s.metadata}>Compensation unverified · Eligibility not assessed</p>
    <p className={s.metadata}>{job.publishedAt ? <>Provider first published: <time dateTime={job.publishedAt}>{job.publishedAt}</time>. This is not proof of continuous hiring.</> : 'Posting age unknown'}</p>
    {job.updatedAt && <p className={s.metadata}>Provider updated: <time dateTime={job.updatedAt}>{job.updatedAt}</time> (not the posting date)</p>}
    <a href={job.url} target="_blank" rel="noopener noreferrer">Open official posting</a>
    <form action={action} className={s.actions}>
      <input type="hidden" name="source" value={job.source} readOnly/>
      <input type="hidden" name="jobId" value={job.id} readOnly/>
      <button onClick={e=>{retry.current=e.currentTarget;}} name="intent" value="save" disabled={pending || !available}>Save for later</button>
      <button onClick={e=>{retry.current=e.currentTarget;}} name="intent" value="today" disabled={pending || !available}>Add to Today</button>
    </form>
    {pending ? <p role="status">Verifying and saving…</p> : state.error ? <p role="alert">{state.error}</p> : null}
  </article>;
}
export function DiscoverWorkspace({source,sources,keywords,location,available,notice,feed}:DiscoverProps) {
  // Keep acknowledged links outside the collection: a fresh provider response
  // can remove a listing after it has already been saved.
  const [saved,setSaved] = useState<DiscoverySaveState>({});
  const receipt=useRef<HTMLAnchorElement>(null);
  useEffect(()=>{
    if(saved.id && document.activeElement===document.body) receipt.current?.focus();
  },[saved]);
  const [searching,setSearching] = useState(false);
  return <main className={s.page}><div className={s.content}>
    <header className={s.intro}>
      <p className={s.eyebrow}>Private workspace · Live public job boards</p>
      <h1>Discover real jobs</h1>
      <p className={s.board}>Quest Board / Discover roles</p>
      <p>Discover → Save or Add to Today → Prepare → explicitly Apply → Track.</p>
      <p>Saving, planning, preparing, or opening a posting never submits an application. Add to Today uses the current America/New_York date.</p>
      <div className={s.links}><Link href="/workspace/today">Today’s queue</Link><Link href="/workspace">Application tracker</Link></div>
    </header>
    <section className={s.panel} aria-label="Find jobs">
      <form action="/workspace/discover" method="get" className={s.filters} onSubmit={()=>setSearching(true)}>
        <label>Employer / provider<select name="source" defaultValue={source}>{sources.map(option=><option key={option.key} value={option.key}>{option.company} · {option.provider}</option>)}</select></label>
        <label>Keywords<input name="keywords" type="search" maxLength={120} defaultValue={keywords} placeholder="Role title or employer"/></label>
        <label>Location<input name="location" type="search" maxLength={120} defaultValue={location} placeholder="Location text on the board"/></label>
        <button disabled={searching}>Find jobs</button>
      </form>
      <p>Initial coverage: these three employer boards, not the whole market. Career tracks remain equal priorities. Filters match listed title/employer and location text; “remote” does not establish where you may work.</p>
      <p>Obvious sales-dependent, commission and driving titles are excluded. Other compensation and eligibility still require review on the official posting; no qualification or salary is inferred.</p>
    </section>
    {searching && <p className={s.notice} role="status">Loading public job listings…</p>}
    {saved.id && <div className={`${s.notice} ${s.result}`}>
      <p role="status">{saved.message}</p>
      {saved.prepareHref && <Link ref={receipt} href={saved.prepareHref}>Prepare saved job</Link>}
      {saved.todayHref && <Link href={saved.todayHref}>View Today</Link>}
      {saved.workspaceHref && <Link href={saved.workspaceHref}>View tracker</Link>}
    </div>}
    {notice && <p className={s.notice} role="status">{notice}</p>}
    {feed.error ? <p className={s.notice} role="alert">{feed.error}</p> : <>
      {feed.checkedAt && <p>Provider list checked: <time dateTime={feed.checkedAt}>{feed.checkedAt}</time>. Listed on a board does not guarantee the employer is hiring.</p>}
      {feed.partial && <p className={s.notice} role="alert">This provider result is incomplete: a job limit, missing records, or malformed listings prevented a complete list. Only loaded, valid listings are shown. Retry or check the official employer board.</p>}
      <p>{feed.jobs.length} matching loaded listings · {feed.excluded} excluded titles · {feed.invalid} invalid listings omitted</p>
      {!feed.jobs.length && <p className={s.notice}>No matching listings in the loaded results. Try broader keywords or another employer; this is not a claim that no jobs exist.</p>}
      <section aria-label="Job listings" className={s.jobs}>{feed.jobs.map(job=><JobCard key={`${job.source}:${job.id}`} job={job} available={available} onSaved={setSaved}/>)}</section>
    </>}
  </div></main>;
}
