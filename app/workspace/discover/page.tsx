import { sandboxEnabled } from "@/lib/supabase/sandbox.mjs";
import { SandboxBoard } from "./SandboxBoard";
import type { Metadata } from "next";
import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { SOURCES, builtInBoards, getSource } from '@/lib/job-discovery';
import { searchBoards } from './search-boards';
import type { DiscoveryFeed } from '@/lib/job-discovery-server';
import { DISCOVERY_MIGRATION_NOTICE } from '@/lib/job-discovery-persistence';
import { DiscoverWorkspace } from './DiscoverWorkspace';
export const dynamic = 'force-dynamic';
type Params = Record<string, string | string[] | undefined>;
const empty: DiscoveryFeed = {jobs:[],checkedAt:null,partial:false,excluded:0,invalid:0};
export default async function DiscoverPage({searchParams}:{searchParams:Promise<Params>}) {
  const params = await searchParams;
  const source = params.source === undefined ? SOURCES[0].key : params.source;
  const keywords = params.keywords ?? '', location = params.location ?? '';
  const hideSenior = params.level === 'hide-senior';
  const options = SOURCES.map(({key,company,provider})=>({key,company,provider}));
  const base = {hideSenior,source:typeof source === 'string' ? source : SOURCES[0].key,sources:options,keywords:typeof keywords === 'string' ? keywords : '',location:typeof location === 'string' ? location : ''};
  if (!getSupabasePublicConfig()) return <DiscoverWorkspace {...base} available={false} feed={{...empty,error:'Private discovery is unavailable. Supabase is not configured.'}}/>;
  let verified: Awaited<ReturnType<typeof getVerifiedUser>>;
  try {verified = await getVerifiedUser({readOnly:true});} catch {redirect('/login');}
  const {user,client,error} = verified;
  if (error || !user || !client) redirect('/login');
  if (sandboxEnabled()) return <SandboxBoard/>;
  if ((source !== 'built-in' && !getSource(source)) || (params.level !== undefined && params.level !== '' && !hideSenior) || typeof keywords !== 'string' || keywords.length > 120 || typeof location !== 'string' || location.length > 120) return <DiscoverWorkspace {...base} available={false} feed={{...empty,error:'Choose a configured employer and single filters of at most 120 characters.'}}/>;
  const capability = async () => {
    try {
      const result = await client.from('applications').select('discovery_source,discovery_job_id,planned_application_date').limit(0);
      if (result.error) return {available:false,notice:['42703','PGRST204'].includes(result.error.code) ? DISCOVERY_MIGRATION_NOTICE : 'Saving is currently unavailable. Unable to check database readiness.'};
      return Array.isArray(result.data) ? {available:true} : {available:false,notice:'Saving is currently unavailable. Unable to check database readiness.'};
    } catch {return {available:false,notice:'Saving is currently unavailable. Unable to check database readiness.'};}
  };
  const boards = source === 'built-in' ? builtInBoards : [getSource(source)!];
  const [results, readiness] = await Promise.all([searchBoards(boards,keywords,location,hideSenior),capability()]);
  return <DiscoverWorkspace {...base} {...readiness} {...results}/>;
}

export const metadata: Metadata = { title: "Discover jobs" };
