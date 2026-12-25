import type { Metadata } from "next";
import { notFound, redirect } from 'next/navigation';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';
import { ReviewCapture } from './ReviewCapture';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: "Review a job" };

export default async function CapturePage() {
  if (!sandboxEnabled() || !getSupabasePublicConfig()) notFound();
  const {user,client,error}=await getVerifiedUser({readOnly:true});
  if (!client || !user || error) redirect('/login');
  return <ReviewCapture key={user.id} account={user.id}/>;
}
