import { loadOperationsRecords } from '@/lib/operations-query';
import { assessPreparation } from '@/lib/policy-queue';
import { deriveStatus } from '@/lib/application-records';
import Link from 'next/link';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';
import { loadPolicies } from '@/lib/operating-policy-server';
import type { Metadata } from "next";
import { notFound, redirect } from 'next/navigation';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { loadLibrary, loadPreparation } from '@/lib/resume-library-server';
import { isUuid } from '@/lib/resume-library';
import { PrepareWorkspace } from './PrepareWorkspace';
import { loadReviews } from '@/lib/resume-reviews';
export const dynamic='force-dynamic';
export default async function PreparePage({searchParams}:{searchParams:Promise<{application?:string|string[]}>}) {
 const {application}=await searchParams;
 if(application!==undefined&&!isUuid(application)) notFound();
 if(!getSupabasePublicConfig()) return <PrepareWorkspace applications={[]} documents={null} selections={[]} available={false} error="Private preparation is unavailable. Supabase is not configured."/>;
 const {user,client,error}=await getVerifiedUser({readOnly:true});
 if(error||!user||!client) redirect('/login');
 const [library,preparation,policies,reviews,records]=await Promise.all([loadLibrary(client,user.id),loadPreparation(client,user.id),loadPolicies(client,user.id),loadReviews(client,user.id),loadOperationsRecords(client,user.id)]);
 if(application&&!preparation.error&&!preparation.applications.some(row=>row.id===application)) notFound();
 const now=new Date();
 const prepared:Record<string,string|null>={};
 const recheck:Record<string,string[]>={};
 const unavailable:string[]=[];
 if(records.complete) {
  const marks=new Map(records.events.filter(e=>e.kind==='prepared').map(e=>[e.applicationId,e]));
  for (const app of assessPreparation(records,policies,now).apps??[]) {
   if (app.stage!=='saved') continue;
   const mark=marks.get(app.id);
   const status=deriveStatus(app,records.events);
   if (status==='blocked'||status==='confirmed') unavailable.push(app.id);
   if (!mark) continue;
   prepared[app.id]=mark.resumeDocumentId??null;
   if (app.fieldsChanged) recheck[app.id]=Object.keys(mark.reviewedFields??{});
  }
 }
 return <PrepareWorkspace reviews={reviews} simulation={sandboxEnabled()&&!user.is_anonymous?<Link href="/workspace/simulation">Simulation permissions</Link>:null} at={now.toISOString()} recheck={recheck} unavailable={unavailable} rules={policies?.rules??[]} history={policies?.facts??null} prepared={prepared} applications={preparation.applications} documents={library.documents} selections={preparation.selections} initialApplication={application as string|undefined} available={library.available&&!preparation.error} error={library.error??preparation.error}/>;
}

export const metadata: Metadata = { title: "Application prep" };
