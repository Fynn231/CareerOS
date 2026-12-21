"use client";
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { PrepareApplication, ResumeDocument, ResumeSelection } from '@/lib/resume-library';
import { safePostingUrl } from '@/lib/today-queue';
import { saveResumeSelection } from '../resume-library/actions';
import s from './PrepareWorkspace.module.css';
import { SubmissionConfirmation } from './SubmissionConfirmation';
import { currentFacts, type FactVersion } from '@/lib/candidate-facts';
import { Instructions } from './Instructions';
import { evaluatePolicy, type Rule } from '@/lib/operating-policy';
import { FactEditor } from './FactEditor';
import type { Review } from '@/lib/resume-reviews';
import { PdfReview } from './PdfReview';
import { ResumeEvidence } from "./ResumeEvidence";
import { LetterReview } from './LetterReview';
import { MarkPrepared } from './MarkPrepared';
import { saveJobDescription } from './description-action';
import { selectResume } from '@/lib/resume-selection';
function Description({job}:{job:PrepareApplication}) {
 const router=useRouter();const [text,setText]=useState(job.description??''),[pending,setPending]=useState(false),[state,setState]=useState<{error?:string;message?:string}>({});
 const stored=job.description??'';const [synced,setSynced]=useState(stored);
 if(synced!==stored){setSynced(stored);setText(stored);}
 useEffect(()=>{if(state.message)router.refresh();},[state,router]);
 async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending)return;setPending(true);setState({});const form=new FormData();form.set('applicationId',job.id);form.set('description',text);try{setState(await saveJobDescription(form));}catch{setState({error:'Description was not confirmed. Reload before retrying.'});}finally{setPending(false);}}
 return <form onSubmit={save}><label>Job description (paste it from the posting)<textarea className={s.textarea} rows={6} maxLength={20000} value={text} disabled={pending} onChange={e=>setText(e.target.value)}/></label><button disabled={pending}>Save description</button>
  {pending&&<p role="status">Saving description…</p>}{state.error&&<p role="alert">{state.error}</p>}{state.message&&<p role="status">{state.message}</p>}</form>;
}
function Suggestion({job,documents,onUse}:{job:PrepareApplication;documents:ResumeDocument[];onUse:(id:string)=>void}) {
 if(!job.description) return <p>Save the job description to get a résumé suggestion based on your skill tags.</p>;
 const d=selectResume({title:job.role,description:job.description},documents.map(row=>({id:row.id,label:row.friendly_name,version:row.version_label,tags:row.skill_tags})));
 return <div className={s.suggestion} aria-label="Résumé suggestion"><h4>Suggested résumé</h4><p>{d.reason}</p>
  {d.missing.length>0&&<p>Posting terms missing from the suggested tags · {d.missing.join(', ')}. Check the file before drawing conclusions.</p>}
  {d.outcome==='selected'&&d.chosen&&<button type="button" onClick={()=>onUse(d.chosen!.id)}>Use {d.chosen.label} — {d.chosen.version}</button>}
  <p>This is a suggestion from your own tags. Nothing is saved until you press Save selection.</p></div>;
}
function JobPreparation({reviews,job,documents,current,preparedDoc,recheck,unavailable,employers,facts,rules,at,complete}:{reviews:Review[]|null;rules:Rule[];at:string;complete:boolean;facts:FactVersion[];employers:string[];job:PrepareApplication;documents:ResumeDocument[];current:string;preparedDoc?:string|null;recheck?:string[];unavailable:boolean}) {
 const router=useRouter();const [draft,setDraft]=useState(current),[synced,setSynced]=useState(current),[pending,setPending]=useState(false),[state,setState]=useState<{error?:string;message?:string}>({});
 if(synced!==current){setSynced(current);setDraft(current);}
 useEffect(()=>{if(state.message&&!state.error)router.refresh();},[state,router]);
 const policy=evaluatePolicy(complete?{rules,facts}:null,job.id,current,new Date(at));
 const canReview=policy.allowed&&job.stage==='saved'&&!unavailable;
 const posting=safePostingUrl(job.posting_url);const selected=documents.find(row=>row.id===current);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending)return;setPending(true);setState({});const form=new FormData();form.set('applicationId',job.id);form.set('documentId',draft);try{setState(await saveResumeSelection(form));}catch{setState({error:'Selection was not confirmed. Reload before retrying.'});}finally{setPending(false);}}
 return <><section className={s.paper}><p className={s.eyebrow}>02 / Prepare with confidence</p><h2>{job.company}</h2><p>{job.role} · Current status: {job.stage}</p>
  <p>{posting?<a href={posting} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Open saved posting</a>:'Posting unavailable. Update it in the workspace.'}</p>
  <h3 className={s.step}>1. Check the fit</h3>
  <p><Link href={`/workspace/qualification?application=${job.id}`}>Review qualification and relevance</Link></p>
  <p>Check requirements, career direction, experience, geography, authorization and guaranteed pay. The review is local and unsaved; it does not approve a resume or change this application.</p>
  <h3 className={s.step}>2. Match a résumé</h3>
  <Description job={job}/>
  <ResumeEvidence job={job} employers={employers} facts={facts}/>
  <Suggestion job={job} documents={documents} onUse={setDraft}/>
  <h3 className={s.step}>3. Save your choice</h3>
  <p>Current preparation selection: {selected?`${selected.friendly_name} — ${selected.version_label}`:'None'}</p>
  {selected&&<p><a href={`/api/resume-library/${selected.id}/file`} target="_blank" rel="noopener noreferrer">{selected.mime_type==='application/pdf'?'PDF preview':'DOCX text preview'}</a><a href={`/api/resume-library/${selected.id}/file?download=1`}>Download selected original</a></p>}
  <form onSubmit={submit}><label>Preparation resume<select value={draft} disabled={pending} onChange={e=>setDraft(e.target.value)}><option value="">No selection (clear current)</option>{documents.map(row=><option key={row.id} value={row.id}>{row.friendly_name} — {row.version_label} ({row.mime_type==='application/pdf'?'PDF':'DOCX'})</option>)}</select></label><button disabled={pending||(!current&&!draft)}>Save selection</button></form>
  <p>Saving replaces or explicitly clears only this job’s current preparation selection. It is not proof of the file actually submitted. Opening this page or a posting does not mark Applied or attach anything to an employer.</p>
  <p><Link href={`/workspace/resume-library?application=${job.id}`}>Upload a resume</Link><Link href="/workspace">Explicitly update application status in workspace</Link></p>
  {current===draft&&<PdfReview key={current+':'+(reviews?.[0]?.revision??0)} application={job.id}
    selected={selected} documents={documents} history={reviews} choose={setDraft}/>}
  <LetterReview role={job.role} posting={job.description??""} facts={facts} employer={job.company} employers={employers}/>
  {complete&&<Instructions app={job.id} documentId={current} rules={rules} at={at}/>}
  {job.stage==='saved'&&!policy.allowed&&<p role="alert">{policy.reason}</p>}
  {unavailable&&<p role="status">A blocker or confirmation is on file. <Link href={`/workspace/operations/${job.id}`}>Check the timeline</Link></p>}
  {canReview&&recheck&&<p role="status">A required fact changed after your last review. Check the employer’s form again before marking this job ready.</p>}
  {canReview&&!recheck&&preparedDoc!==undefined&&<p role="status">{preparedDoc===current?'Marked ready with this résumé.':`Marked ready with ${documents.find(row=>row.id===preparedDoc)?`${documents.find(row=>row.id===preparedDoc)!.friendly_name} — ${documents.find(row=>row.id===preparedDoc)!.version_label}`:'a different or unknown résumé'}, not the one saved now.`}</p>}
  {canReview&&(recheck||!selected||preparedDoc!==current)&&<MarkPrepared previousKeys={recheck} facts={facts} key={current+':'+draft+':'+recheck?.join(',')+':'+facts.map(f=>f.key+':'+f.revision).join(',')} documentId={selected&&current===draft?current:''} applicationId={job.id} again={preparedDoc!==undefined}/>}
  {pending&&<p role="status">Saving selection…</p>}{state.error&&<p role="alert">{state.error}</p>}{state.message&&<p role="status">{state.message}</p>}
 </section><SubmissionConfirmation applicationId={job.id} stage={job.stage}/></>;
}
export function PrepareWorkspace({reviews=null,simulation,rules=[],at='1970-01-01T00:00:00Z',history=[],applications,documents,selections,initialApplication='',prepared={},recheck={},unavailable=[],available,error}:{reviews?:Review[]|null;simulation?:React.ReactNode;rules?:Rule[];at?:string;history?:FactVersion[]|null;prepared?:Record<string,string|null>;recheck?:Record<string,string[]>;unavailable?:string[];applications:PrepareApplication[];documents:ResumeDocument[]|null;selections:ResumeSelection[];initialApplication?:string;available:boolean;error:string|null}) {
 const [application,setApplication]=useState(initialApplication);const job=applications.find(row=>row.id===application);const usable=available&&documents!==null&&!error;
 return <main className={s.page}><div className={s.content}><header><p className={s.eyebrow}>Loadout / Application preparation</p><h1>Prepare your application.</h1><p>Review the role, choose the right file and check your claims before you apply. Nothing is sent to an employer.</p></header>
 {!usable?<p role="alert">{error??'Preparation is unavailable. Reload to retry.'}</p>:<>
  {applications.length?<section className={s.paper}><p className={s.eyebrow}>01 / Choose your opportunity</p><label>Saved job<select value={application} onChange={e=>setApplication(e.target.value)}><option value="">Choose an existing job</option>{applications.map(row=><option key={row.id} value={row.id}>{row.company} — {row.role}</option>)}</select></label></section>:<section className={s.paper}><h2>No jobs saved yet</h2><Link href="/workspace/discover">Discover jobs to prepare</Link></section>}
  {history ? <FactEditor history={history}/> : <p role="alert">Saved facts or instructions are unavailable. Reload before checking readiness.</p>}
  {job&&<JobPreparation reviews={reviews?.filter(r=>r.application_id===job.id)??null} at={at} rules={rules} complete={history!==null} facts={currentFacts(history??[])} employers={applications.map(a=>a.company)} key={job.id} job={job} documents={documents} current={selections.find(row=>row.application_id===job.id)?.resume_document_id??''} recheck={recheck[job.id]} unavailable={unavailable.includes(job.id)} preparedDoc={prepared[job.id]}/>}
 </>}
 <div className={s.links}><Link href="/workspace/resume-library">Resume Library</Link><Link href="/workspace/today">Today</Link><Link href="/prepare">Advanced local import</Link>{simulation}</div></div></main>;
}
