"use client";

import { useState } from 'react';
import { claimFacts, usable, type FactVersion } from '@/lib/candidate-facts';
import { makeDraft, type DraftResult } from '@/lib/draft-providers';
import { letterQuality } from '@/lib/letter-quality';
import s from './PrepareWorkspace.module.css';

type Props = { employer:string; employers:string[]; facts:FactVersion[]; role:string; posting:string };
const choices=['Why this employer and role','One true story','What you would contribute'];

export function LetterReview({ employer, employers, facts, role, posting }: Props) {
  const [text,setText]=useState('');
  const [resume,setResume]=useState('');
  const [checked,setChecked]=useState(false);
  const [draft,setDraft]=useState<DraftResult|null>(null);
  const statements=facts.filter(f=>usable(f)&&f.category==='statement');
  const known=claimFacts(facts);
  const review=checked ? letterQuality({text,employer,role,posting,resume,known,otherEmployers:employers}) : null;
  const stale=draft?.ok && draft.sources.some(source=>!statements.some(f=>f.key===source.key && f.revision===source.revision));

  return <section aria-labelledby="letter-heading">
    <h3 className={s.step} id="letter-heading">Check a cover letter for {employer}</h3>
    <p id="letter-help">Optional. Your text stays in this tab and clears when you switch jobs. Checking never changes your words.</p>
    <details className={s.review}>
      <summary>Build a draft from My facts</summary>
      <p>Choose three confirmed statements in your own voice. Name {employer} in the first and include a specific reason for choosing this team.</p>
      {statements.length<3 ? <p>Add {3-statements.length} more confirmed {statements.length===2?'statement':'statements'} in My facts first.</p> :
      <form onSubmit={event=>{
        event.preventDefault();
        if (text) return;
        const form=new FormData(event.currentTarget);
        const sources=choices.map((_,index)=>{
          const [key,revision]=String(form.get('line'+index)).split(':');
          return {key,revision:Number(revision)};
        });
        const result=makeDraft('mock-outline',{kind:'letter',employer,otherEmployers:employers,facts,sources});
        setDraft(result);
        if (result.ok) { setText(result.text); setChecked(true); }
      }}>
        {choices.map((label,index)=><label key={label}>{label}
          <select name={'line'+index} required defaultValue="">
            <option value="" disabled>Choose a confirmed statement</option>
            {statements.map(f=><option key={f.key} value={f.key+':'+f.revision}>{f.key} · {f.value}</option>)}
          </select>
        </label>)}
        <button disabled={!!text}>Build draft</button>
        {text && <p>Clear the draft first to avoid overwriting your work.</p>}
      </form>}
      {draft && !draft.ok && <p role="alert">Could not build a draft. Check for repeated statements, employer names, placeholders and unsupported claims.</p>}
    </details>
    {draft?.ok && <p>Owner draft · {draft.provider} · {draft.sources.map(f=>f.key+' v'+f.revision).join(', ')}
      {text!==draft.text && ' · Edited locally'}</p>}
    {stale && <p role="alert">A source changed. Review each sentence against the latest facts.</p>}
    <label>Cover letter draft
      <textarea rows={7} className={s.textarea} aria-describedby="letter-help" autoComplete="off" spellCheck={false}
        value={text} onChange={e=>{setText(e.target.value);setChecked(false);if (!e.target.value) setDraft(null);}}/>
    </label>
    <label>Résumé text for comparison (optional)
      <textarea rows={3} maxLength={20000} className={s.textarea} spellCheck={false} autoComplete="off"
        value={resume} onChange={e=>{setResume(e.target.value);setChecked(false);}}/>
    </label>
    {text.length>20000 && <p role="alert">Check up to 20,000 characters at a time. Split the letter into sections.</p>}
    <button type="button" disabled={!text.trim()||text.length>20000} onClick={()=>setChecked(true)}>Check claims</button>
    {review && <>
      <p role="status">{review.claims.length ? review.claims.length+(review.claims.length===1?' item to review.':' items to review.') : 'No patterns flagged.'} This check can miss claims. Verify each sentence yourself.</p>
      {!known.statements.length && !known.credentials.length && !known.tools.length &&
        <p>No confirmed statements, credentials or tools are available for comparison.</p>}
      <ol className={s.flags}>{review.claims.map((item,index)=>
        <li key={index}><strong>{item.detail}</strong><p>{item.sentence}</p></li>)}</ol>
      <h4>Writing review · {review.count} words</h4>
      {!resume.trim() && <p>Résumé overlap unchecked. Paste the text above to compare sentences.</p>}
      {review.flags.map(flag=><p key={flag}>{flag}</p>)}
      {review.swap==='detail' && <p>Posting terms found · {review.matched.slice(0,6).join(', ')}. Would your reason still work for another team?</p>}
      {review.score===null || stale ? <p>Resolve claim and source issues before scoring.</p> :
        <details><summary>Advisory writing score · {review.score} / 100</summary>
          <p>These are language patterns. Read your draft aloud and judge the voice, story and fit yourself.</p>
          {review.rubric.map(row=><p key={row.label}>{row.label} · {row.points}/{row.weight} · {row.hint}</p>)}
        </details>}
    </>}
  </section>;
}
