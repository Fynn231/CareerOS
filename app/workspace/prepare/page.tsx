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
 const [library,preparation,policies,reviews]=await Promise.all([loadLibrary(client,user.id),loadPreparation(client,user.id),loadPolicies(client,user.id),loadReviews(client,user.id)]);
 if(application&&!preparation.error&&!preparation.applications.some(row=>row.id===application)) notFound();
 // Which résumé each job was last marked ready with. Unreadable means "unknown": no ready claim is made.
 const prepared:Record<string,string|null>={};
 try {
  const events=await client.from('application_events').select('application_id,resume_document_id,occurred_at').eq('owner_id',user.id).eq('kind','prepared').order('occurred_at',{ascending:false});
  if(!events.error&&Array.isArray(events.data)) for(const row of events.data) if(!(row.application_id in prepared)) prepared[row.application_id]=row.resume_document_id??null;
 } catch {/* leave empty: the button still works and the server decides */}
 return <PrepareWorkspace reviews={reviews} simulation={sandboxEnabled()&&!user.is_anonymous?<Link href="/workspace/simulation">Simulation permissions</Link>:null} at={new Date().toISOString()} rules={policies?.rules??[]} history={policies?.facts??null} prepared={prepared} applications={preparation.applications} documents={library.documents} selections={preparation.selections} initialApplication={application as string|undefined} available={library.available&&!preparation.error} error={library.error??preparation.error}/>;
}

export const metadata: Metadata = { title: "Application prep" };
