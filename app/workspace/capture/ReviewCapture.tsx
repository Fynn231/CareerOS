'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { readDraft } from '@/extension/job.mjs';
import { saveCapture, type CaptureResult } from './action';
import s from '../discover/DiscoverWorkspace.module.css';
import c from './capture.module.css';

export function ReviewCapture({account}:{account:string}) {
  const form = useRef<HTMLFormElement>(null);
  const success = useRef<HTMLAnchorElement>(null);
  const [pending,setPending] = useState(false);
  const [result,setResult] = useState<CaptureResult>({});
  useEffect(()=>{
    if (!location.hash || !form.current) return;
    const fragment = location.hash.slice(1);
    history.replaceState(history.state,'',location.pathname);
    if (fragment.length>10000) return;
    const draft = readDraft(new URLSearchParams(fragment));
    for (const [key,value] of Object.entries(draft)) {
      const input = form.current.elements.namedItem(key);
      if (input instanceof HTMLInputElement) input.value = value;
    }
  },[]);
  useEffect(()=>{ if (result.id) success.current?.focus(); },[result.id]);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || result.id) return;
    const data = new FormData(e.currentTarget);
    data.set('intent','save');
    setPending(true);
    try { setResult(await saveCapture(account,{},data)); }
    catch { setResult({error:'Save unconfirmed. Check the tracker before trying again.'}); }
    finally { setPending(false); }
  }
  return <main className={s.page}><div className={c.sheet}>
    <header className={s.intro}>
      <p className={s.board}>Quest board / Local sandbox</p>
      <h1>Review this lead</h1>
      <p>Check the original posting. CareerOS hasn’t verified the employer or whether the role is open.</p>
      <div className={s.links}><Link href="/workspace/discover">Discover roles</Link><Link href="/workspace">Check tracker</Link></div>
    </header>
    <section className={s.job} aria-labelledby="capture-title">
      <h2 id="capture-title">{result.id ? 'In your tracker' : 'Check the details'}</h2>
      {result.id ? <>
        <p role="status">{result.existing ? 'Already tracked. Your original record is unchanged.' : 'Saved to this account. Nothing was submitted.'}</p>
        <Link ref={success} href={'/workspace/prepare?application='+result.id}>Review in Prepare</Link>
        <Link href={'/workspace/operations/'+result.id}>Open timeline</Link>
      </> : <form method="post" ref={form} onSubmit={submit} autoComplete="off" className={c.form}
        onChange={e=>{if (e.target instanceof HTMLInputElement && e.target.name!=='distinct') setResult({});}}>
        <label>Company<input name="company" required maxLength={120} readOnly={pending}/></label>
        <label>Job title<input name="role" required maxLength={120} readOnly={pending}/></label>
        <label>Public posting link<input name="url" required type="url" maxLength={2048} readOnly={pending} aria-describedby="link-note"/></label>
        <p id="link-note">Use a public HTTPS link without personal details. The sandbox uses fictional jobs only.</p>
        {result.error && <p role="alert">{result.error}</p>}
        {result.similar && <label className={c.confirm}><input name="distinct" type="checkbox" required value="yes" disabled={pending}/>I checked the tracker. This is a different opening.</label>}
        <div className={s.actions}><button disabled={pending} type="submit">{pending?'Saving…':'Save job'}</button>
          <Link href="/workspace/discover">Discard draft</Link></div>
      </form>}
    </section>
  </div></main>;
}
