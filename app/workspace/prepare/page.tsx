import type { Metadata } from "next";
import { notFound, redirect } from 'next/navigation';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { loadLibrary, loadPreparation } from '@/lib/resume-library-server';
import { isUuid } from '@/lib/resume-library';
import { PrepareWorkspace } from './PrepareWorkspace';
export const dynamic='force-dynamic';
export default async function PreparePage({searchParams}:{searchParams:Promise<{application?:string|string[]}>}) {
 const {application}=await searchParams;
 if(application!==undefined&&!isUuid(application)) notFound();
 if(!getSupabasePublicConfig()) return <PrepareWorkspace applications={[]} documents={null} selections={[]} available={false} error="Private preparation is unavailable. Supabase is not configured."/>;
 const {user,client,error}=await getVerifiedUser({readOnly:true});
 if(error||!user||!client) redirect('/login');
 const [library,preparation]=await Promise.all([loadLibrary(client,user.id),loadPreparation(client,user.id)]);
 if(application&&!preparation.error&&!preparation.applications.some(row=>row.id===application)) notFound();
 return <PrepareWorkspace applications={preparation.applications} documents={library.documents} selections={preparation.selections} initialApplication={application as string|undefined} available={library.available&&!preparation.error} error={library.error??preparation.error}/>;
}

export const metadata: Metadata = { title: "Application prep" };
