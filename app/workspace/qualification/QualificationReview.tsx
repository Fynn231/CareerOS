"use client";
import { CitationPicker, excerpts } from './CitationPicker';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { DIMENSION_LABELS, RELEVANCE_DIMENSIONS, evaluateJobRelevance, type JobSourceText, type RelevanceResult, type ReviewItem } from '@/lib/job-relevance';
import { safePostingUrl } from '@/lib/today-queue';
import type { QualificationApplication } from '@/lib/qualification-job-source-server';
import s from './QualificationReview.module.css';

const emptyItems=():ReviewItem[]=>RELEVANCE_DIMENSIONS.map(dimension=>({id:dimension,dimension,category:'mandatory',label:DIMENSION_LABELS[dimension],quote:'',claim:'',approved:false,claimProvenance:'user_provided',outcome:'unknown'}));
const guidance:Record<ReviewItem['dimension'],string>={
 career_track:'Compare the actual work and career track with your intended direction; a title alone is not proof.',
 experience:'Use the required professional years, not academic projects. Do not add overlapping jobs or duplicate resume versions.',
 location:'Check remote geography, on-site/hybrid attendance and relocation requirements against your actual availability.',
 work_authorization:'Check the role’s work-authorization and sponsorship terms. Silence is Unknown, not permission.',
 salary:'Use a guaranteed base-pay minimum, not the range maximum, OTE, commission or a hoped-for offer. Do not guess missing currency or period.',
 employment_terms:'Only salaried or guaranteed-hourly work qualifies. For hourly roles, confirm guaranteed paid hours as well as rate. Commission/sales-dependent and driving roles are excluded.',
 skills:'Review each required skill separately. Add additional mandatory skills if the posting lists more; preferred gaps cannot offset hard failures.',
};
function ReviewFields({item,index,onChange,onRemove}:{item:ReviewItem;index?:number;onChange:(patch:Partial<ReviewItem>)=>void;onRemove?:()=>void}) {
 const title=index===undefined?DIMENSION_LABELS[item.dimension]:`${item.category==='preferred'?'Preferred':'Required'} skill ${index}`;
 const number=(key:'requiredYears'|'candidateYears'|'guaranteedPay'|'expectedPay',label:string)=><label>{label}<input type="number" min="0" max={key.includes('Years')?'100':'1000000000'} step="any" value={item[key]??''} onChange={event=>onChange({[key]:event.target.value===''?undefined:Number(event.target.value)})}/></label>;
 return <fieldset className={s.panel}><legend>{title}</legend><p>{guidance[item.dimension]}</p>
  <label>Requirement<input maxLength={240} value={item.label} onChange={event=>onChange({label:event.target.value})}/></label>
  <p className={s.meta}>{item.category==='mandatory'?'Hard gate — cannot be offset by preferred skills':'Preferred — assessed only after hard gates clear'}</p>
  <label>Exact job quote<textarea maxLength={2000} rows={3} value={item.quote} onChange={event=>onChange({quote:event.target.value})}/></label>
  <p className={s.meta}>Only an exact excerpt found in this job’s fresh fetched text is source-backed. Typed or unfetched text stays unverified. Check that the quote actually establishes this requirement.</p>
  <label>Your supporting claim<textarea maxLength={1200} rows={3} value={item.claim} onChange={event=>onChange({claim:event.target.value})}/></label>
  <label>Claim provenance<select value={item.claimProvenance} onChange={event=>onChange({claimProvenance:event.target.value as ReviewItem['claimProvenance']})}><option value="user_provided">User-provided, personally reviewed fact</option><option value="ai_inference">AI / inferred suggestion — cannot satisfy a hard gate</option></select></label>
  {item.dimension==='experience'&&<div className={s.grid}>{number('requiredYears','Required professional years')}{number('candidateYears','Your non-overlapping professional years')}</div>}
  {item.dimension==='salary'&&<>
   <label>Job pay basis<select value={item.payKind??'unknown'} onChange={event=>onChange({payKind:event.target.value as ReviewItem['payKind']})}><option value="unknown">Unknown</option><option value="guaranteed">Guaranteed base-pay floor</option><option value="maximum">Maximum only</option><option value="ote">OTE / target earnings</option><option value="commission">Commission / variable pay only</option></select></label>
   <div className={s.grid}>{number('guaranteedPay','Cited guaranteed minimum')}{number('expectedPay','Your minimum pay expectation')}</div>
   <div className={s.grid}><label>Job pay currency (3-letter code)<input maxLength={3} value={item.currency??''} onChange={event=>onChange({currency:event.target.value})}/></label><label>Your expectation currency (3-letter code)<input maxLength={3} value={item.expectedCurrency??''} onChange={event=>onChange({expectedCurrency:event.target.value})}/></label>
   <label>Job pay period<select value={item.payPeriod??''} onChange={event=>onChange({payPeriod:event.target.value as ReviewItem['payPeriod']})}><option value="">Unknown</option><option value="annual">Annual</option><option value="hourly">Hourly</option></select></label><label>Your expectation period<select value={item.expectedPeriod??''} onChange={event=>onChange({expectedPeriod:event.target.value as ReviewItem['expectedPeriod']})}><option value="">Unknown</option><option value="annual">Annual</option><option value="hourly">Hourly</option></select></label></div>
  </>}
  {item.dimension==='employment_terms'&&<label>Cited employment arrangement<select value={item.employment??'unknown'} onChange={event=>onChange({employment:event.target.value as ReviewItem['employment']})}><option value="unknown">Unknown</option><option value="salaried">Salaried</option><option value="guaranteed_hourly">Guaranteed hourly rate and paid hours</option><option value="commission">Commission-based</option><option value="sales_dependent">Sales-dependent</option><option value="driving">Driving work</option></select></label>}
  <label>Your comparison<select value={item.outcome} onChange={event=>onChange({outcome:event.target.value as ReviewItem['outcome']})}><option value="unknown">Unknown — more information needed</option><option value="met">Met according to my review</option><option value="not_demonstrated">Not demonstrated / requirement not met</option></select></label>
  <p className={s.meta}>Years and guaranteed pay are compared numerically; selecting “met” cannot override a shortfall.</p>
  <label className={s.approval}><input type="checkbox" checked={item.approved} onChange={event=>onChange({approved:event.target.checked})}/>I reviewed this quote, comparison and claim for this job and approve this user-provided fact. This is not independent verification.</label>
  {onRemove&&<button type="button" onClick={onRemove}>Remove {item.category==='preferred'?'preferred':'required'} skill</button>}
 </fieldset>;
}
export function QualificationReview({application,source}:{application:QualificationApplication;source:JobSourceText}) {
 const [items,setItems]=useState(emptyItems),[result,setResult]=useState<RelevanceResult|null>(null),[extra,setExtra]=useState(0);
 const text=source.status==='available'?source.text:application.description??'';
 const passages=excerpts(text);
 const posting=safePostingUrl(application.posting_url);
 function update(id:string,patch:Partial<ReviewItem>){setItems(rows=>rows.map(row=>row.id===id?{...row,approved:false,...patch}:row));setResult(null);}
 function evaluate(event:FormEvent){event.preventDefault();setResult(evaluateJobRelevance({applicationId:application.id,now:new Date().toISOString(),job:{source:source.status==='available'?source.source:null,jobId:source.status==='available'?source.jobId:null,url:posting,title:application.role},source,items}));}
 function add(category:ReviewItem['category']){const next=extra+1;setExtra(next);setItems(rows=>[...rows,{id:`skill-${next}`,dimension:'skills',category,label:'',quote:'',claim:'',approved:false,claimProvenance:'user_provided',outcome:'unknown'}]);setResult(null);}
 return <main className={s.page}><div className={s.content}>
  <header><p className={s.eyebrow}>Private account / decide before preparing</p><h1>Qualification review</h1><p>{application.company}</p><h2>{application.role}</h2><p>Posting age unknown</p><p>Saved status: {application.stage}. Review requirements and overall relevance without changing this job.</p></header>
  <aside className={s.notice}><strong>NOT SAVED — browser memory only. Persistence pending.</strong><p>Edits, approvals and results disappear on reload or navigation. No resume bytes are read or approved automatically. No AI, candidate-data requests, file attachments, submissions, contact or status/Today changes occur here.</p></aside>
  <nav className={s.actions} aria-label="Review navigation"><Link href={`/workspace/prepare?application=${application.id}`}>Back to this job’s Prepare</Link><Link href="/workspace">Application tracker</Link>{posting&&<a href={posting} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Open official / saved posting</a>}</nav>
  <section className={s.panel} aria-labelledby="source-heading"><h2 id="source-heading">Job source boundary</h2>
   {source.status==='available'?<><p>Public employer text: {source.source} / job {source.jobId}. Retrieved <time dateTime={source.retrievedAt}>{source.retrievedAt}</time>. Source expires for this review after 24 hours; reload to refresh (local edits will be lost).</p><p>Retrieval confirms only what this public endpoint returned. It does not independently verify your interpretation, facts, posting date, continuing availability or hiring guarantees.</p><details><summary>Read fetched job text</summary><p className={s.sourceText}>{source.text}</p></details></>:<p role="alert">{source.reason}</p>}
   <p>Manual review is available even without supported text, but mandatory facts cannot become employer-backed from a typed quote. Missing critical facts mean Unknown / hold; a known hard failure means Skip.</p>
  </section>
  {!!text.trim()&&<CitationPicker text={text} fresh={source.status==='available'} items={items}
    choose={(id,quote)=>update(id,{quote})}/>}
  <form onSubmit={evaluate} aria-label="Local qualification review"><h2>Compare requirements with your facts</h2><p>Start with the posting, then enter only facts you can stand behind. Add every listed mandatory skill. All career, experience, geography, authorization, guaranteed-pay and employment gates must be established. There is no fit score or probability.</p>
   {items.map((item,index)=><ReviewFields key={item.id} item={item} index={index>=RELEVANCE_DIMENSIONS.length?index-RELEVANCE_DIMENSIONS.length+1:undefined} onChange={patch=>update(item.id,patch)} onRemove={index>=RELEVANCE_DIMENSIONS.length?()=>{setItems(rows=>rows.filter(row=>row.id!==item.id));setResult(null);}:undefined}/>)}
   <div className={s.actions}><button type="button" disabled={items.length>=50} onClick={()=>add('mandatory')}>Add required skill</button><button type="button" disabled={items.length>=50} onClick={()=>add('preferred')}>Add preferred skill</button></div>
   <div className={s.actions}><button type="submit">Evaluate review</button><button type="button" onClick={()=>{setItems(emptyItems());setExtra(0);setResult(null);}}>Clear local review</button><Link href={`/workspace/prepare?application=${application.id}`}>Cancel and return to Prepare</Link></div>
  </form>
  {result&&<section className={s.panel} aria-labelledby="result-heading"><div role="status"><h2 id="result-heading">Overall: {result.recommendation}</h2><p>{result.reason}</p></div><p>Scope: supplied listed requirements plus seven relevance dimensions. Owner review, not independent verification or a hiring prediction. No action has been taken on your application.</p>
   {!!result.blockers.length&&<><h3>Hard blockers</h3><ul>{result.blockers.map((blocker,i)=><li key={i}>{blocker}</li>)}</ul></>}
   {!!result.unknowns.length&&<><h3>Missing information / next review</h3><ul>{result.unknowns.map((unknown,i)=><li key={i}>{unknown}</li>)}</ul></>}
   <h3>Requirement evidence and next actions</h3>{result.items.map(item=><article className={s.resultItem} key={item.id}><h4>{item.label}: {item.status==='not_demonstrated'?'Not demonstrated':item.status==='met'?'Met':'Unknown'}</h4><p>{item.reason}</p><p>Source: {item.sourceSupported?'Exact quote found in this job’s fresh public text':'Unverified / missing job source'}</p>{item.quote.trim() && passages.includes(item.quote) && <p>{source.status==='available'?'Employer text':'Saved description · unverified'} · Passage {passages.indexOf(item.quote)+1}</p>}<blockquote>{item.quote||'No quote supplied.'}</blockquote>{item.sourceSupported&&source.status==='available'&&<a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Cited job {source.jobId}</a>}<p>Supporting claim ({item.provenance==='user_provided'?'user-provided; not independently verified':'AI / inferred; not approved evidence'}):</p><p>{item.claim||'No supporting claim supplied.'}</p><p><strong>Next action:</strong> {item.nextAction}</p></article>)}
   <p>Edit the comparison above and evaluate again. Changes revoke that item’s approval; reload loses the entire unsaved review.</p>
  </section>}
 </div></main>;
}
