"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSource, validJobId } from '@/lib/job-discovery';
import { fetchSelectedJob } from '@/lib/job-discovery-server';
import { newYorkDate } from '@/lib/followups';
import { persistDiscoveryJob, discoverySaveError } from '@/lib/job-discovery-persistence';
export type DiscoverySaveState = {error?: string; message?: string; id?: string; prepareHref?: string; todayHref?: string; workspaceHref?: string};
export async function saveDiscoveryAction(_prev: DiscoverySaveState, form: FormData): Promise<DiscoverySaveState> {
  const one = (key: string) => form.getAll(key).length === 1 ? form.get(key) : null;
  const source = one('source'), jobId = one('jobId'), intent = one('intent');
  if (!getSource(source) || !validJobId(source, jobId) || !['save','today'].includes(intent as string)) return {error:'Choose a valid job and an explicit Save or Add to Today action.'};
  try {await assertSameOrigin();} catch {return {error:'Invalid request origin.'};}
  let verified: Awaited<ReturnType<typeof getVerifiedUser>>;
  try {verified = await getVerifiedUser();} catch {return {error:'You must be signed in.'};}
  const {user, client, error} = verified;
  if (error || !user || !client) return {error:'You must be signed in.'};
  try {
    const job = await fetchSelectedJob(source, jobId);
    const result = await persistDiscoveryJob(client, user.id, job, intent === 'today' ? newYorkDate(new Date()) : null);
    revalidatePath('/workspace'); revalidatePath('/workspace/today');
    return {id:result.id,message:result.message,prepareHref:`/workspace/prepare?application=${result.id}`,todayHref:'/workspace/today',workspaceHref:'/workspace'};
  } catch (error) {return {error:discoverySaveError(error)};}
}
