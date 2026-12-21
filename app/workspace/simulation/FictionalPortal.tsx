"use client";
import { useActionState,useState } from 'react';
import Link from 'next/link';
import { submitFictional,captureFictional } from './portal-actions';
import s from '../prepare/PrepareWorkspace.module.css';

export type Listing = {job:string; document:string; digest:string; label:string; approved:boolean; grants:string[]};
type Receipt={id:string;application_id:string;version_label:string;captured_at:string|null};
function ReceiptRow({receipt}:{receipt:Receipt}) {
  const [result,submit,pending]=useActionState(captureFictional,{});
  return <form className={s.fact} action={submit}>
    <input type="hidden" name="receipt" value={receipt.id}/>
    <p>Fictional receipt · {receipt.id} · {receipt.version_label}</p>
    {receipt.captured_at?<p>Captured · {receipt.captured_at}</p>:<>
      <p>Pending confirmation. This receipt can be recorded without repeating the submission.</p>
      <button disabled={pending}>Record local receipt</button>
    </>}
    {result.message && <p role="status">{result.message}</p>}
    {result.error && <p role="alert">{result.error}</p>}
  </form>;
}

export function FictionalPortal({listings,city,receipts}:{
  listings:Listing[]; city?:{value:string;revision:number}; receipts:Receipt[]|null;
}) {
  const [open,setOpen]=useState(false);
  const [grant,setGrant]=useState('');
  const [result,action,pending]=useActionState(submitFictional,{});
  const grants=[...new Set(listings.flatMap(row=>row.grants))];
  return <section className={s.paper} aria-labelledby="local-portal">
    <h2 id="local-portal">Fictional application portal</h2>
    <p>Assisted mode fills a local preview and stops. Only a separate, permitted simulation can create a fictional receipt.</p>
    {receipts===null ? <p role="alert">Receipt history unavailable. Reload before attempting a simulation.</p> :
    <>
      {!listings.length ? <p>Prepare a fictional listing from Discover to preview it here.</p> :
        <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close preview':'Preview filled form'}</button>}
      {open && !!listings.length && <form action={action} className={s.fact}>
        <h3>Review before submitting</h3>
        {city ? <label>City from My facts<input value={city.value} readOnly/></label> : <p>Confirm a field called city in My facts.</p>}
        <label>Local permission<select name="grant" required value={grant} onChange={e=>setGrant(e.target.value)}>
          <option value="">Choose an active permission</option>
          {grants.map(id=><option key={id} value={id}>{id}</option>)}
        </select></label>
        <fieldset key={grant+':'+city?.revision+':'+listings.map(l=>l.document).join(',')} disabled={pending}>
          <legend>Choose the jobs you reviewed</legend>
          {listings.map(row=><div key={row.job}>
            <label className={s.confirm}><input type="checkbox" name="item"
              value={[row.job,row.document,row.digest,city?.revision].join('/')}
              disabled={!row.approved || !city || !row.grants.includes(grant)}/>{row.label}</label>
            {!row.approved && <p>Approve this PDF in Prepare.</p>}
            <Link href={'/workspace/prepare?application='+row.job}>Review job and file</Link>
          </div>)}
          <label className={s.confirm}><input type="checkbox" name="review" value="checked" required/>
            I reviewed these fictional entries and want to submit the selected ones locally.</label>
        </fieldset>
        <button disabled={pending || !city || !listings.some(row=>row.approved&&row.grants.includes(grant))}>
          {pending?'Checking scope…':'Submit to fictional portal'}</button>
      </form>}
      {result.error && <p role="alert">{result.error}</p>}
      {result.outcomes?.map((item,index)=><p role="status" key={index}>{item.applicationId} · {
        item.outcome==='receipt_ready'?'Pending. Record the local receipt below.':
        item.outcome==='blocked'?item.issue:item.outcome==='skipped'?item.reason:
        item.outcome==='pending_confirmation'?item.note:'Review the activity log.'}</p>)}
      {receipts.map(receipt=><ReceiptRow key={receipt.id} receipt={receipt}/>)}
      <Link href="/workspace/operations">Review Operations</Link>
    </>}
  </section>;
}
