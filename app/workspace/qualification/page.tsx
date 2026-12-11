import type { Metadata } from "next";
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { isStrictUuid } from '@/lib/today-queue';
import { identifyQualificationSource, loadQualificationJob } from '@/lib/qualification-job-source-server';
import { fetchQualificationJobText } from '@/lib/job-discovery-server';
import { QualificationReview } from './QualificationReview';
import s from './QualificationReview.module.css';
export const dynamic='force-dynamic';
function Unavailable(){return <main className={s.page}><div className={s.content}><h1>Qualification review</h1><p role="alert">Private qualification review is unavailable. Reload to retry; no empty or example job has been substituted.</p><Link href="/workspace/prepare">Return to Prepare</Link></div></main>;}
export default async function QualificationPage({searchParams}:{searchParams:Promise<{application?:string|string[]}>}) {
 const {application}=await searchParams;
 if(application!==undefined&&!isStrictUuid(application))notFound();
 if(!getSupabasePublicConfig())return <Unavailable/>;
 const {user,client,error}=await getVerifiedUser({readOnly:true});
 if(error||!user||!client)redirect('/login');
 if(!application)return <main className={s.page}><div className={s.content}><h1>Qualification review</h1><p>Choose an existing saved job before reviewing its requirements. No job or candidate profile has been invented.</p><Link href="/workspace/prepare">Choose a saved job in Prepare</Link></div></main>;
 const loaded=await loadQualificationJob(client,user.id,application);
 if(loaded.status==='missing'||loaded.status==='invalid')notFound();
 if(loaded.status!=='available')return <Unavailable/>;
 const identity=identifyQualificationSource(loaded.application.posting_url);
 // Only public source/job identity leaves the server. Never pass the application
 // ID, owner, private role notes, candidate claims or files to a public provider.
 const source=identity?await fetchQualificationJobText(identity.source,identity.jobId):{status:'unsupported' as const,reason:'Unsupported or manual posting: no employer text was fetched. You can review locally, but unverified mandatory facts remain Unknown.'};
 return <QualificationReview key={application} application={loaded.application} source={source}/>;
}

export const metadata: Metadata = { title: "Qualification" };
