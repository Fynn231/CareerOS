"use client";
import { useState } from 'react';
import { resumeEvidence, revisionReview } from '@/lib/resume-evidence';
import type { FactVersion } from '@/lib/candidate-facts';
import type { PrepareApplication } from '@/lib/resume-library';
import s from './PrepareWorkspace.module.css';

export function ResumeEvidence({job, facts, employers}:{job:PrepareApplication; facts:FactVersion[]; employers:string[]}) {
  const {ranked,draft}=resumeEvidence(job,facts,employers);
  const [previous,setPrevious]=useState('');
  const [revision,setRevision]=useState('');
  const changes=revisionReview(previous,revision,facts);
  return <details className={s.review}>
    <summary>Tailor the evidence for this role</summary>
    <p>Your files stay unchanged. Start with specific work you can explain, including your own part in team results.</p>
    {draft.ok ? <>
      <h4>Suggested order · Draft by {draft.provider}</h4>
      <ol>{ranked.slice(0,3).map(({fact,hits,impact,measured})=><li key={fact.key}>
        <strong>{fact.value}</strong>
        <p>{fact.key} · v{fact.revision} · Posting terms matched · {hits.join(', ')}</p>
        <p>{impact && measured ? 'Includes a measurable result. Confirm the baseline and your contribution.' :
          impact ? 'Check whether you can document the scale of the result.' : 'Explain what changed for the people doing this work.'}</p>
      </li>)}</ol>
      <p>Other relevant statements · {Math.max(0,ranked.length-3)}. Keep any stronger specialist evidence when editing.</p>
    </> : <p>{ranked.length ? 'Review flagged statements in My facts before drafting.' :
      'Save a posting and confirm a relevant accomplishment as a statement in My facts. Planned work stays out.'}</p>}
    <label>Previous approved bullets, one per line
      <textarea rows={3} className={s.textarea} value={previous} maxLength={12000} onChange={e=>setPrevious(e.target.value)} /></label>
    <label>Proposed bullets, one per line
      <textarea rows={3} className={s.textarea} value={revision} maxLength={12000} onChange={e=>setRevision(e.target.value)} /></label>
    {draft.ok && !revision && <button type="button" onClick={()=>setRevision(draft.text)}>Try suggested order</button>}
    <p>Local comparison only. Exact wording is checked against confirmed statements. Keep the original dates, ownership and project status.</p>
    {revision.trim() && <div aria-live="polite">
      {([['Check against My facts',changes.unsupported],['Repeated lines',changes.duplicates],
        ['Removed · review before dropping',changes.removed],['Added',changes.added]] as const)
        .map(([title,lines])=>lines.length ? <div key={title}><strong>{title}</strong>
          <ul>{lines.map((line,i)=><li key={i}>{line}</li>)}</ul></div>:null)}
      {!changes.unsupported.length && !changes.duplicates.length && <p>All proposed lines match confirmed statements. Review the rendered document separately.</p>}
    </div>}
  </details>;
}
