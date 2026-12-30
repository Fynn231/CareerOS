'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import s from './PageFinder.module.css';

const terms: Record<string,string> = {
  '/workspace/today':'plan command center',
  '/workspace/discover':'opportunities listings quest board',
  '/workspace/prepare':'loadout cover letter facts qualifications',
  '/workspace':'jobs tracker history follow ups',
  '/workspace/resume-library':'résumé resume cv documents pdf',
  '/workspace/contacts':'networking recruiters',
  '/workspace/operations':'outcomes analytics rates receipts confirmation quest log',
  '/workspace/import':'csv restore',
  '/login':'sign in password',
  '/quest':'fictional demo practice challenge shortlist',
  '/tracker':'fictional demo',
  '/workspace/help#review-practice':'gates writing review training',
};

function normalize(value:string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
}

export function PageFinder({pages}:{pages:{href:string;label:string}[]}) {
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState('');
  const trigger=useRef<HTMLButtonElement>(null);
  const field=useRef<HTMLInputElement>(null);
  const results=useRef<HTMLDivElement>(null);
  const filter=normalize(query).split(/\s+/);
  const matches=pages.filter(({label,href})=>{
    const text=normalize(label+' '+(terms[href]??''));
    return filter.every(word=>text.includes(word));
  });

  useEffect(()=>{
    function shortcut(event:KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase()!=='k') return;
      if (event.target instanceof Element && event.target.closest('textarea,input,select,[contenteditable],[role="textbox"],[role="dialog"],dialog')) return;
      event.preventDefault();
      setOpen(true);
      field.current?.focus();
    }
    document.addEventListener('keydown',shortcut);
    return ()=>document.removeEventListener('keydown',shortcut);
  },[]);

  useEffect(()=>{ if (open) field.current?.focus(); },[open]);
  function close() { setOpen(false); setQuery(''); }

  return <div className={s.finder} onBlur={event=>{
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }} onKeyDown={event=>{
    if (event.key==='Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
      trigger.current?.focus();
    }
  }}>
    <button type="button" ref={trigger} aria-expanded={open} aria-controls="page-finder"
      aria-label="Find a page" aria-keyshortcuts="Control+k Meta+k" onClick={()=>open?close():setOpen(true)}>
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="8" cy="8" r="6"/><path d="m12 12 6 6"/>
      </svg><span>Find a page</span>
    </button>
    <div className={s.panel} id="page-finder" hidden={!open}
      // Safari and Firefox on macOS do not focus a link on click, so the input blur would close the list before the click lands.
      // Keeping focus on the input during a press inside the panel lets the link receive its click.
      onMouseDown={event=>{ if (event.target!==field.current) event.preventDefault(); }}>
      {open && <>
        <label htmlFor="find-destination">Where do you want to go?</label>
        <input id="find-destination" type="search" autoComplete="off" placeholder="Try résumé or outcomes"
          maxLength={80} value={query} onChange={e=>setQuery(e.target.value)} ref={field}
          onKeyDown={event=>{
            if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const first=results.current?.querySelector('a');
            if (event.key==='ArrowDown' && first) {event.preventDefault(); first.focus();}
            if (event.key==='Enter' && matches.length===1) {event.preventDefault(); first?.click();}
          }}/>
        <p role="status">{matches.length===0?'No matching pages. Try a shorter search.':
          matches.length===1?'One match. Press Enter to open it.':matches.length+' pages. Tab to choose.'}</p>
        <div className={s.results} ref={results}>
          {matches.map(({href,label})=><Link href={href} prefetch={false} key={href} onClick={close}>
            {label}{(href==='/quest'||href==='/tracker') && <small>Demo</small>}
          </Link>)}
        </div>
      </>}
    </div>
  </div>;
}
