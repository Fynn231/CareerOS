"use client";
import { useState } from 'react';
import type { ReviewItem } from '@/lib/job-relevance';
import s from './QualificationReview.module.css';

export function excerpts(text:string) {
  return text.split(/\r?\n|(?<=[.!?])\s+/).map(sentence=>sentence.trim()).filter(Boolean);
}

export function CitationPicker({text, fresh, items, choose}:{
  text:string; fresh:boolean; items:ReviewItem[]; choose:(id:string,quote:string)=>void;
}) {
  const [target,setTarget]=useState('skills');
  const [query,setQuery]=useState('');
  const [limit,setLimit]=useState(8);
  const rows=excerpts(text).map((quote,i)=>({quote,number:i+1}))
    .filter(r=>r.quote.toLowerCase().includes(query.toLowerCase().trim()));
  const item=items.find(i=>i.id===target);
  return <section className={s.panel} aria-labelledby="citations">
    <h2 id="citations">{fresh?'Cite the employer text':'Cite your saved description'}</h2>
    <p>Choose a requirement and a passage. Check the context yourself. A saved description cannot establish a verified employer requirement.</p>
    <div className={s.grid}>
      <label>Requirement to cite<select value={item?target:''} onChange={e=>setTarget(e.target.value)}>
        <option value="" disabled>Choose a requirement</option>
        {items.map((row,i)=><option key={row.id} value={row.id}>{i+1}. {row.label||'Additional skill'}</option>)}
      </select></label>
      <label>Filter passages<input type="search" maxLength={100} value={query}
        onChange={e=>{setQuery(e.target.value);setLimit(8);}}/></label>
    </div>
    {item?.quote && <p role="status">Quote added for {item.label}. Clear its quote before choosing another passage.</p>}
    {!rows.length && <p>No matching passages. Leave this requirement unknown if it is missing.</p>}
    {rows.slice(0,limit).map(({quote,number})=><div key={number} className={s.resultItem}>
      <blockquote>{quote}</blockquote>
      {quote.length<=2000 ? <button type="button" disabled={!item||!!item.quote}
        onClick={()=>choose(target,quote)}>Use passage {number}</button> : <p>Copy a shorter exact excerpt below.</p>}
    </div>)}
    {rows.length>limit && <button type="button" onClick={()=>setLimit(limit+8)}>More passages</button>}
  </section>;
}
