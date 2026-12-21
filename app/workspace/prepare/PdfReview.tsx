"use client";
import { useActionState, useState } from 'react';
import type { ResumeDocument } from '@/lib/resume-library';
import type { Review } from '@/lib/resume-reviews';
import { reviewPdf } from './review-action';
import s from './PrepareWorkspace.module.css';

const dimensions = [
  ['Role relevance',20,'Move the most relevant example above unrelated work.'],
  ['Accomplishments and impact',20,'Explain who benefited and what changed.'],
  ['Technical specificity',15,'Name a tool you actually used and the problem it solved.'],
  ['Information density',15,'Remove repeated duties and filler.'],
  ['Meaningful quantification',10,'Verify any baseline, unit and time period.'],
  ['Formatting and parsing',10,'Check the rendered page against its copied text.'],
  ['Professional narrative',5,'Connect the strongest examples to this role.'],
  ['Factual integrity and provenance',5,'Verify every statement against current records.'],
] as const;

function Scorecard() {
  const [ratings, setRatings]=useState<Record<number,string>>({});
  const complete=dimensions.every((_,i)=>ratings[i]);
  const total=dimensions.reduce((sum,[,weight],i)=>sum+weight*Number(ratings[i]||0),0);
  return <details>
    <summary>Optional résumé self-review</summary>
    <p>Advisory only. Your assessment stays in this tab. Each dimension earns none, half or all its points. This is not a hiring prediction.</p>
    {dimensions.map(([label,weight,hint],i)=><div key={label}>
      <label>{label} · {weight} points
        <select value={ratings[i]??''} onChange={e=>setRatings({...ratings,[i]:e.target.value})}>
          <option value="">Review</option><option value="0">Missing</option>
          <option value="0.5">Needs work</option><option value="1">Strong</option>
        </select>
      </label>
      {ratings[i]!=='1' && <p>{hint}</p>}
    </div>)}
    {complete && <p role="status">{ratings[7]!=='1' ? 'Resolve factual or sourcing concerns before scoring.' :
      'Advisory résumé self-review · '+total+' / 100'}</p>}
  </details>;
}

export function PdfReview({application, selected, documents, history, choose}:{
  application:string; selected?:ResumeDocument; documents:ResumeDocument[]; history:Review[]|null; choose:(id:string)=>void;
}) {
  const [state,action,pending]=useActionState(reviewPdf,{});
  if (!history) return <p>PDF approval history unavailable. Reload before relying on a prior review.</p>;
  const latest=history[0];
  const matches=!!selected && latest?.document_id===selected.id && latest?.digest===selected.sha256;
  if (!selected && !latest) return null;
  return <details className={s.review}>
    <summary>Review the PDF and approved versions</summary>
    <p>Approval records your review of this exact file for this job. It does not grant permission to submit.</p>
    {matches ? <><p role="status">The saved selection matches your latest approved version.</p><Scorecard/></> :
      selected?.mime_type==='application/pdf' ? <form action={action}>
        <input type="hidden" name="application" value={application}/>
        <input type="hidden" name="document" value={selected.id}/>
        <input type="hidden" name="digest" value={selected.sha256}/>
        <input type="hidden" name="revision" value={(latest?.revision??0)+1}/>
        <a href={'/api/resume-library/'+selected.id+'/file'} target="_blank" rel="noopener noreferrer">
          Open {selected.friendly_name} · {selected.version_label} in a new tab</a>
        <p>Compare the rendered PDF and the text you can copy from it. The server checks the file fingerprint. You check the content.</p>
        <label className={s.confirm}><input name="layout" type="checkbox" value="checked" required/>
          I checked every page, including links, margins, clipping and page breaks.</label>
        <label className={s.confirm}><input name="text" type="checkbox" value="checked" required/>
          The extracted text matches the visible content and reading order.</label>
        <label className={s.confirm}><input name="facts" type="checkbox" value="checked" required/>
          I verified dates, credentials, team credit, results and changes from the last approved version.</label>
        <button disabled={pending}>{pending?'Checking file…':'Approve selected PDF'}</button>
        {state.error && <p role="alert">{state.error}</p>}
        {state.message && <p role="status">{state.message}</p>}
      </form> : <p>Save a PDF selection to review its rendered pages.</p>}
    {latest && <><h4>Version history</h4>
      <p>Restore an available version by choosing it, saving the selection and reviewing it again. Deleting the original removes the file permanently.</p>
      {history.map(entry=>{
        const doc=documents.find(d=>d.id===entry.document_id && d.sha256===entry.digest);
        return <div key={entry.revision}>
          <p>Review {entry.revision} · {entry.reviewed_at.slice(0,10)} · {entry.digest.slice(0,12)}</p>
          {doc ? <p>{doc.friendly_name} · {doc.version_label} {doc.id!==selected?.id &&
            <button type="button" onClick={()=>choose(doc.id)}>Choose review {entry.revision}</button>}</p>
            : <p>Original unavailable</p>}
        </div>;
      })}
    </>}
  </details>;
}
