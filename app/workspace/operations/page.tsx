import type { Metadata } from "next";
import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { withPolicyReasons } from '@/lib/policy-queue';
import { loadOperationsRecords } from '@/lib/operations-query';
import { SAMPLE_APPLICATIONS, SAMPLE_EVENTS } from '@/lib/operations-sample';
import { RecordEventForm } from './RecordEventForm';
import { loadProgress } from '@/lib/submission-progress';
import { Progress } from './Progress';
import { OperationsView } from './OperationsView';
import s from './operations.module.css';
import {sandboxEnabled} from '@/lib/supabase/sandbox.mjs';
import {compareFixtures} from '@/lib/fixture-reconciliation';
import {FixtureComparison} from './FixtureComparison';

export const dynamic = 'force-dynamic';

// The table is read-only; events are added only through the explicit form. Real records for the signed-in owner; fictional sample data only when Supabase is not configured.
export default async function OperationsPage() {
  if (!getSupabasePublicConfig()) return <OperationsView apps={SAMPLE_APPLICATIONS} events={SAMPLE_EVENTS} sample />;
  const { user, client, error } = await getVerifiedUser({ readOnly: true });
  if (error || !user || !client) redirect('/login');
  const result = await withPolicyReasons(client, user.id, await loadOperationsRecords(client, user.id));
  if (!result.available || !result.apps) {
    return <main id="careeros-operations" className={s.root}><p className={s.eyebrow}>CareerOS · Operations</p><h1>Operations view</h1>
      <p role={result.error ? 'alert' : 'status'}>{result.error ?? result.notice}</p></main>;
  }
  return <OperationsView apps={result.apps} events={result.events} progress={<Progress value={await loadProgress(client,user.id)}/>} incomplete={!result.complete}>
    <p><a href="/api/export/applications" download>Download my records (CSV)</a> · the same columns as <a href="/workspace/import">Import</a>. It backs up what Import can restore: receipts, invites, blockers and résumé versions, not done marks.</p>
    {sandboxEnabled() && <FixtureComparison items={result.complete ? await compareFixtures(result.apps,result.events) : null}/>}
    <RecordEventForm apps={result.apps.map(a => ({ id: a.id, employer: a.employer, title: a.title }))} />
  </OperationsView>;
}

export const metadata: Metadata = { title: "Operations" };
