import type { Metadata } from "next";
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { withPolicyReasons } from '@/lib/policy-queue';
import { loadOperationsRecords } from '@/lib/operations-query';
import { buildTimeline, STATUS_LABEL } from '@/lib/application-timeline';
import { isStrictUuid } from '@/lib/today-queue';
import { RecordEventForm } from '../RecordEventForm';
import s from '../operations.module.css';

export const dynamic = 'force-dynamic';

export default async function ApplicationTimelinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isStrictUuid(id) || !getSupabasePublicConfig()) notFound();
  const { user, client, error } = await getVerifiedUser({ readOnly: true });
  if (error || !user || !client) redirect('/login');
  const result = await withPolicyReasons(client, user.id, await loadOperationsRecords(client, user.id));
  if (!result.available || !result.apps) {
    return <main id="careeros-operations" className={s.root}><p className={s.eyebrow}>CareerOS · Application</p><h1>Application</h1>
      <p role={result.error ? 'alert' : 'status'}>{result.error ?? result.notice}</p><Link className={s.backLink} href="/workspace/operations">Back to Operations</Link></main>;
  }
  const app = result.apps.find(a => a.id === id);
  // Not found, or not yours: the same answer, so one account cannot learn about another's records.
  if (!app) {
    if (!result.complete) {
      return <main id="careeros-operations" className={s.root}><p className={s.eyebrow}>CareerOS · Application</p><h1>Application</h1>
        <p role="alert">This application was not found in the records that loaded, and the list may be incomplete. Reload to retry.</p><Link className={s.backLink} href="/workspace/operations">Back to Operations</Link></main>;
    }
    notFound();
  }
  const timeline = buildTimeline(app, result.events, new Date(), result.complete);
  return <main id="careeros-operations" className={s.root}>
    <p className={s.eyebrow}>CareerOS · Application</p>
    <h1>{app.employer}</h1>
    <p>{app.title}{app.requisitionId ? ` · Req ${app.requisitionId}` : ''} · {app.track === 'side_income' ? 'Side income' : 'Main track'} · Stage {app.stage}</p>
    {!result.complete && <p role="alert">This list may be incomplete, so the history below may be missing events. Reload to retry.</p>}
    <section className={s.paper} aria-labelledby="app-next">
      <h2 id="app-next">{result.complete ? `Status: ${STATUS_LABEL[timeline.status]}` : 'Status unknown'}</h2>
      <p>{timeline.nextStep}</p>
    </section>
    <section className={s.paper} aria-labelledby="app-history">
      <h2 id="app-history">History ({timeline.entries.length})</h2>
      {timeline.entries.length === 0 ? <p>Nothing recorded yet.</p> : <ol className={s.timeline}>
        {timeline.entries.map(e => <li key={e.key}>
          <strong>{e.label}</strong> <time dateTime={e.iso}>{e.date}</time>{e.done && <span className={s.badge}>Done</span>}
          {e.details.map(d => <p key={d}>{d}</p>)}
        </li>)}
      </ol>}
    </section>
    <RecordEventForm apps={[{ id: app.id, employer: app.employer, title: app.title }]} defaultApplicationId={app.id}
      defaultKind={timeline.status === 'blocked' ? 'blocker_resolved' : undefined} />
    <Link className={s.backLink} href="/workspace/operations">Back to Operations</Link>
  </main>;
}

export const metadata: Metadata = { title: "Application history" };
