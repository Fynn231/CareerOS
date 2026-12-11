import type { Metadata } from "next";
import { notFound, redirect } from 'next/navigation';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { loadLibrary, loadPreparation } from '@/lib/resume-library-server';
import { isUuid } from '@/lib/resume-library';
import { ResumeLibraryWorkspace } from './ResumeLibraryWorkspace';
export const dynamic='force-dynamic';
export default async function ResumeLibraryPage({searchParams}:{searchParams:Promise<{application?:string|string[]}>}) {
 const {application}=await searchParams;
 if(application!==undefined&&!isUuid(application)) notFound();
 if(!getSupabasePublicConfig()) return <ResumeLibraryWorkspace documents={null} available={false} error="Private Resume Library is unavailable. Supabase is not configured."/>;
 const {user,client,error}=await getVerifiedUser({readOnly:true});
 if(error||!user||!client) redirect('/login');
 const library=await loadLibrary(client,user.id);
 if(application){
  const prep=await loadPreparation(client,user.id);
  if(prep.error)return <ResumeLibraryWorkspace documents={null} available={false} error={prep.error}/>;
  if(!prep.applications.some(row=>row.id===application))notFound();
 }
 return <ResumeLibraryWorkspace {...library} applicationId={application as string|undefined}/>;
}

export const metadata: Metadata = { title: "Résumé library" };
