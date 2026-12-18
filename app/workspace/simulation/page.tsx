import type { Metadata } from "next";
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
import { deriveStatus } from '@/lib/application-records';
import { loadPolicies } from '@/lib/operating-policy-server';
import { evaluatePolicy } from '@/lib/operating-policy';
import { loadLibrary } from '@/lib/resume-library-server';
import { currentFacts, usable } from '@/lib/candidate-facts';
import { loadReviews } from '@/lib/resume-reviews';
import { sandboxJobs } from '../discover/sandbox-jobs';
import { FictionalPortal } from './FictionalPortal';
import { GrantForm } from './GrantForm';
import s from '../prepare/PrepareWorkspace.module.css';

export const dynamic='force-dynamic';
export const metadata: Metadata = { title: "Simulation permissions" };

export default async function Simulation() {
  if (!sandboxEnabled() || !getSupabasePublicConfig()) notFound();
  const {client,user,error}=await getVerifiedUser({readOnly:true});
  if (!client || error || !user) redirect('/login');
  if (user.is_anonymous) notFound();
  const [records,policies,library,grants,audit,reviews,receipts]=await Promise.all([
    loadOperationsRecords(client,user.id),loadPolicies(client,user.id),loadLibrary(client,user.id),
    client.from('simulation_grants').select('id,scope,max_actions,granted_at,expires_at,revoked_at',{count:'exact'})
      .eq('owner_id',user.id).order('granted_at',{ascending:false}),
    client.from('simulation_audit').select('id,authorization_id,application_id,action,decision,policy_versions,occurred_at')
      .eq('owner_id',user.id).order('occurred_at',{ascending:false}).limit(20),
    loadReviews(client,user.id),
    client.from('sandbox_receipts').select('id,application_id,version_label,captured_at',{count:'exact'})
      .eq('owner_id',user.id).order('submitted_at',{ascending:false}),
  ]);
  const now=new Date();
  const complete=records.complete && policies && library.available && !grants.error &&
    grants.data?.length===grants.count && !audit.error;
  const options=(records.apps??[]).flatMap(a=>{
    const doc=library.documents?.find(d=>d.id===a.selectedResumeId);
    if (!doc || deriveStatus(a,records.events)!=='ready' || !evaluatePolicy(policies,a.id,doc.id,now).allowed) return [];
    return [{key:a.id+'/'+doc.id,label:a.employer+' · '+a.title+' · '+doc.friendly_name+' — '+doc.version_label}];
  });
  const city=currentFacts(policies?.facts??[]).find(f=>f.key==='city' && f.category==='field' && usable(f));
  const listings=options.flatMap(option=>{
    const [job,document]=option.key.split('/');
    const app=records.apps?.find(a=>a.id===job);
    const doc=library.documents?.find(d=>d.id===document);
    const approved=reviews?.find(r=>r.application_id===job);
    if (!app || !doc || app.track!=='main' || !sandboxJobs.some(row=>
      row.company===app.employer && row.role===app.title && row.requisition===app.requisitionId)) return [];
    const valid=grants.data?.filter(g=>!g.revoked_at && Date.parse(g.expires_at)>now.getTime() &&
      g.scope[job]===document).map(g=>String(g.id))??[];
    return [{job,document,digest:doc.sha256,label:option.label,grants:valid,
      approved:approved?.document_id===document && approved?.digest===doc.sha256}];
  });
  return <main className={s.page}><div className={s.content}>
    <header><p className={s.eyebrow}>Local sandbox / fictional portal</p><h1>Simulation permissions</h1>
      <p>These permissions cannot send an application to an employer. Each attempt is checked again and recorded. Expiry times are in UTC.</p>
      <Link href="/workspace/prepare">Back to Prepare</Link>
    </header>
    <section className={s.paper}><h2>New permission</h2>
      {!complete ? <p role="alert">Could not load all permission data. Reload before continuing.</p> :
        options.length ? <GrantForm options={options}/> : <p>Mark a job ready in Prepare to select it here.</p>}
    </section>
    <section className={s.paper}><h2>Current permissions</h2>
      {!grants.error && grants.data?.length===0 && <p>No permissions recorded.</p>}
      {grants.data?.map(g=>{
        const active=!g.revoked_at && Date.parse(g.expires_at)>now.getTime();
        return <article key={g.id}><h3>{g.revoked_at?'Revoked':active?'Active':'Expired'} · {g.id}</h3>
          <p>Up to {g.max_actions} attempts · Expires {new Date(g.expires_at).toISOString()}</p>
          {Object.entries(g.scope).map(([job,id])=>{
            const app=records.apps?.find(a=>a.id===job),doc=library.documents?.find(d=>d.id===id);
            return <p key={job}>{app?app.employer+' · '+app.title:job} — {doc?doc.friendly_name+' · '+doc.version_label:'Document unavailable'}</p>;
          })}
          {active && <GrantForm grant={g.id}/>}
        </article>;
      })}
    </section>
    <FictionalPortal listings={complete && reviews ? listings : []}
      city={city?{value:city.value,revision:city.revision}:undefined}
      receipts={!receipts.error && receipts.data?.length===receipts.count ? receipts.data : null}/>
    <section className={s.paper}><h2>Activity · last 20 decisions</h2>
      {audit.data?.map(a=><details key={a.id}>
        <summary>{a.occurred_at} · {a.action} · {a.decision}</summary>
        <p>Permission {a.authorization_id ?? 'none'} · Job {a.application_id ?? 'none'}</p>
        {Object.entries(a.policy_versions).map(([id,v])=><p key={id}>Rule {id} · v{String(v)}</p>)}
      </details>)}
    </section>
  </div></main>;
}
