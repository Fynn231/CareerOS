"use client";
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { MAX_FILE_BYTES, type LibraryResult, type ResumeDocument } from '@/lib/resume-library';
import { saveSkillTags } from './actions';
import s from './ResumeLibrary.module.css';
function SkillTags({row}:{row:ResumeDocument}) {
 const router=useRouter();const [text,setText]=useState(row.skill_tags.join(', ')),[pending,setPending]=useState(false),[state,setState]=useState<{error?:string;message?:string}>({});
 const stored=row.skill_tags.join(', ');const [synced,setSynced]=useState(stored);
 if(synced!==stored){setSynced(stored);setText(stored);}
 useEffect(()=>{if(state.message)router.refresh();},[state,router]);
 async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending)return;setPending(true);setState({});const form=new FormData();form.set('documentId',row.id);form.set('tags',text);try{setState(await saveSkillTags(form));}catch{setState({error:'Tags were not confirmed. Reload before retrying.'});}finally{setPending(false);}}
 return <form onSubmit={save}><label>Skill tags (comma-separated, used to suggest this version)<input value={text} maxLength={4000} disabled={pending} onChange={e=>setText(e.target.value)} placeholder="e.g. SQL, help desk, Python"/></label><button disabled={pending}>Save tags</button>
  <p>Tags describe what this version already shows. They never change the file or add claims.</p>
  {pending&&<p role="status">Saving tags…</p>}{state.error&&<p role="alert">{state.error}</p>}{state.message&&<p role="status">{state.message}</p>}</form>;
}
function Document({row}:{row:ResumeDocument}) {
 const router=useRouter(); const [preview,setPreview]=useState(false),[text,setText]=useState<string|null>(null),[confirm,setConfirm]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const trigger=useRef<HTMLButtonElement>(null);const cancel=useRef<HTMLButtonElement>(null);const status=useRef<HTMLParagraphElement>(null);
 const url=`/api/resume-library/${row.id}/file`;const pdf=row.mime_type==='application/pdf';
 useEffect(()=>{if(confirm)cancel.current?.focus();},[confirm]);
 useEffect(()=>{if(message){status.current?.focus();router.refresh();}},[message,router]);
 async function showPreview(){
  setError('');setPreview(!preview);
  if(!pdf&&!preview){setPending(true);try{const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error();setText(await response.text());}catch{setError('Text preview unavailable. Reload to retry.');setPreview(false);}finally{setPending(false);}}
 }
 async function remove(){setPending(true);setError('');try{const response=await fetch(`/api/resume-library/${row.id}`,{method:'DELETE',headers:{'X-Confirm-Delete':row.id}});const result=await response.json();if(!response.ok)throw Error(result.error||'Deletion was not confirmed. Reload before retrying.');setConfirm(false);setMessage(result.message);}catch(e){setError(e instanceof Error?e.message:'Deletion was not confirmed.');}finally{setPending(false);}}
 return <article className={s.paper}>
  <h2>{row.friendly_name}</h2><p>Version: {row.version_label}</p><p>{row.original_filename} · {pdf?'PDF':'DOCX'} · {row.size_bytes.toLocaleString()} bytes · Uploaded {row.created_at.slice(0,10)}</p>
  <SkillTags row={row}/>
  <div className={s.controls}><button disabled={pending} onClick={showPreview}>{pdf?'PDF preview':'DOCX text preview'}</button><a href={`${url}?download=1`} referrerPolicy="no-referrer">Download original</a><button ref={trigger} disabled={pending} onClick={()=>setConfirm(true)}>Delete version</button></div>
  {preview&&pdf&&<><p>Isolated native PDF preview. If your browser cannot display it, download the original. Validation is not a malware scan.</p><iframe className={s.preview} title={`PDF preview: ${row.friendly_name}`} src={url} sandbox="" referrerPolicy="no-referrer" /></>}
  {preview&&!pdf&&<><p>Plain body-text preview, not Word layout. Headers, footers and images are not shown; download the original for the complete document. Text is escaped and no document HTML is rendered.</p>{text!==null&&<pre className={s.text}>{text}</pre>}</>}
  {confirm&&<div className={s.confirm} role="alertdialog" aria-modal="false" aria-label={`Delete ${row.friendly_name}?`} onKeyDown={event=>{if(event.key==='Escape'&&!pending){event.preventDefault();setConfirm(false);trigger.current?.focus();}}}><p>Delete this immutable version and its current preparation selection links? Applications are retained. This cannot be undone.</p><button ref={cancel} disabled={pending} onClick={()=>{setConfirm(false);trigger.current?.focus();}}>Cancel</button><button disabled={pending} onClick={remove}>Confirm delete</button></div>}
  {pending&&<p role="status">Working…</p>}{error&&<p role="alert">{error}</p>}{message&&<p ref={status} tabIndex={-1} role="status">{message}</p>}
 </article>;
}
export function ResumeLibraryWorkspace({documents,available,error,applicationId}:{applicationId?:string}&LibraryResult) {
 const router=useRouter();const [name,setName]=useState(''),[version,setVersion]=useState(''),[pending,setPending]=useState(false),[failure,setFailure]=useState(''),[message,setMessage]=useState('');
 const fileInput=useRef<HTMLInputElement>(null);const usable=available&&documents!==null&&!error;
 useEffect(()=>{if(message)router.refresh();},[message,router]);
 async function upload(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(pending)return;setFailure('');setMessage('');const file=fileInput.current?.files?.[0];
  if(!file||file.size>MAX_FILE_BYTES){setFailure('Choose one PDF or DOCX up to 5 MiB.');return;}
  const form=new FormData();form.set('friendlyName',name);form.set('versionLabel',version);form.set('file',file);setPending(true);
  try{const response=await fetch('/api/resume-library',{method:'POST',body:form});const result=await response.json();if(!response.ok)throw Error(result.error||'Upload was not confirmed. Reload before retrying.');setMessage(result.message);setName('');setVersion('');if(fileInput.current)fileInput.current.value='';}catch(e){setFailure(e instanceof Error?e.message:'Upload was not confirmed.');}finally{setPending(false);}
 }
 return <main className={s.page}><div className={s.content}>
  <header><p className={s.eyebrow}>Private account / documents</p><h1>Resume Library</h1><p>Upload a file you explicitly choose. Every upload creates a new immutable version; previous versions are never overwritten.</p><p>Uploading or selecting is not source approval, document approval, eligibility verification, employer attachment, or evidence of submission. Nothing scans your filesystem or sends your files to AI or third-party viewers.</p></header>
  {!usable?<p role="alert">{error??'Private Resume Library is unavailable. Reload to retry.'}</p>:<>
   <form onSubmit={upload} className={s.paper}>
    <h2>Upload a new version</h2><label>Friendly name<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} disabled={pending}/></label><label>Version label<input required maxLength={120} value={version} onChange={e=>setVersion(e.target.value)} disabled={pending}/></label><label>Resume file<input ref={fileInput} type="file" required accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={pending}/></label><p>PDF or DOCX only. Maximum 5 MiB. DOCX must be unencrypted, without macros or external resources. Ordinary web, email and telephone hyperlinks are shown as text only. File checks are not a malware scan.</p><button disabled={pending}>Upload new version</button>
    {pending&&<div role="status"><p>Uploading and validating… Please keep this page open.</p><progress aria-label="Upload in progress"/></div>}
    {failure&&<p role="alert">{failure}</p>}{message&&<p role="status">{message}</p>}
   </form>
   {documents.length===0?<section className={s.paper}><h2>No uploaded resumes yet</h2><p>Choose a PDF or DOCX above to create your first private version.</p></section>:documents.map(row=><Document key={row.id} row={row}/>)}
  </>}
  <div className={s.links}><Link href={applicationId?`/workspace/prepare?application=${applicationId}`:'/workspace/prepare'}>Return to preparation</Link><Link href="/workspace/resumes">Advanced manual reference history</Link><Link href="/prepare">Advanced local import</Link></div>
 </div></main>;
}
