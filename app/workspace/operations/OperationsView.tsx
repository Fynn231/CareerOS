'use client';

import Link from 'next/link';
import { Outcomes } from './Outcomes';
import { useMemo, useState, type ReactNode } from 'react';
import {
  countApplications, deadlineLabel, deriveStatus, isLiveEvent, rankToday, type ApplicationRecord, type RecordEvent, type RecordStatus,
} from '@/lib/application-records';
import s from './operations.module.css';

const STATUS_LABEL: Record<RecordStatus, string> = {
  confirmed: 'Confirmed', blocked: 'Blocked', pending_confirmation: 'Pending confirmation',
  policy_hold: 'Policy hold', review_fields: 'Review facts', review_resume: 'Review résumé', authorized: 'Authorized', ready: 'Ready', not_started: 'Not started', closed: 'Closed',
};
type SortKey = 'employer' | 'status' | 'deadline';

export function OperationsView({ apps, events, sample = false, incomplete = false, progress, children }: { progress?:ReactNode; apps: ApplicationRecord[]; events: RecordEvent[]; sample?: boolean; incomplete?: boolean; children?: ReactNode }) {
  const [goal, setGoal] = useState(70);
  const [sort, setSort] = useState<SortKey>('deadline');
  const counts = useMemo(() => countApplications(apps, events), [apps, events]);
  const blocked = useMemo(() => rankToday({ apps, events, leads: [], now: new Date() }).blocked, [apps, events]);

  const rows = useMemo(() => apps.map(app => {
    const mine = events.filter(ev => ev.applicationId === app.id);
    const invite = mine.find(ev => (ev.kind === 'assessment_invite' || ev.kind === 'interview_invite') && !ev.completedAt && isLiveEvent(app, ev, events));
    const evidence = mine.filter(ev => ev.kind === 'employer_receipt' || ev.kind === 'portal_confirmation').map(ev => ev.kind === 'employer_receipt' ? 'Employer receipt' : 'Portal confirmation');
    const resume = [...mine].reverse().find(ev => ev.resumeVersion)?.resumeVersion ?? null;
    const block = blocked.find(b => b.applicationId === app.id);
    return {
      app, status: deriveStatus(app, events), evidence: [...new Set(evidence)].join(', ') || 'None',
      resume, blocker: block ? `${block.issue}. Next: ${block.nextAction}` : '',
      deadline: invite ? deadlineLabel(invite.deadlineAt, invite.deadlineTz) : '',
      deadlineAt: invite?.deadlineAt ? new Date(invite.deadlineAt).getTime() : Number.MAX_SAFE_INTEGER,
    };
  }), [apps, events, blocked]);

  const sorted = useMemo(() => [...rows].sort((x, y) =>
    sort === 'employer' ? x.app.employer.localeCompare(y.app.employer)
      : sort === 'status' ? STATUS_LABEL[x.status].localeCompare(STATUS_LABEL[y.status])
        : x.deadlineAt - y.deadlineAt), [rows, sort]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof blocked>();
    for (const b of blocked) map.set(b.group, [...(map.get(b.group) ?? []), b]);
    return [...map.entries()];
  }, [blocked]);

  const header = (key: SortKey, label: string) => <th scope="col" aria-sort={sort === key ? 'ascending' : 'none'}>
    <button type="button" className={s.sort} onClick={() => setSort(key)}>{label}</button></th>;

  return <main id="careeros-operations" className={s.root}>
    <p className={s.eyebrow}>Quest Log / Application tracking</p>
    <h1>Operations view {sample && <span className={s.badge}>Fictional sample data</span>}</h1>
    <p>The same application records as Today, in one table. Only receipts and portal confirmations count as confirmed.
      Side-income roles are kept out of these counts. The table is read-only.</p>
    {incomplete && <p role="alert">This list may be incomplete. Only loaded records are shown, so counts may be low. Reload to retry.</p>}
    <section className={s.paper} aria-labelledby="ops-counts">
      <h2 id="ops-counts">Sprint counts (main track)</h2>
      <ul className={s.counts} aria-label="Main track counts">
        <li><strong>{counts.confirmed}</strong>Confirmed</li>
        <li><strong>{counts.ready}</strong>Ready</li>
        <li><strong>{counts.blocked}</strong>Blocked</li>
        <li><strong>{counts.pendingConfirmation}</strong>Pending confirmation</li>
      </ul>
      <div className={s.goal}>
        <label htmlFor="ops-goal">Daily goal</label>
        <input id="ops-goal" type="number" min={1} max={500} value={goal} onChange={e => setGoal(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
        <span role="status">{counts.confirmed} of {goal} confirmed</span>
      </div>
    </section>
    {progress}
    <section className={s.paper} aria-labelledby="ops-queue">
      <h2 id="ops-queue">Queue</h2>
      <div className={s.tableWrap} role="region" aria-label="Applications table, scrolls sideways" tabIndex={0}>
        <table className={s.table}>
          <caption>Applications, sortable</caption>
          <thead><tr>
            {header('employer', 'Employer')}<th scope="col">Title</th><th scope="col">Req ID</th><th scope="col">Track</th>
            {header('status', 'Status')}<th scope="col">Evidence</th><th scope="col">Résumé version</th>
            <th scope="col">Blocker and next action</th>{header('deadline', 'Deadline')}
          </tr></thead>
          <tbody>{sorted.map(r => <tr key={r.app.id}>
            <td>{sample ? r.app.employer : <Link href={`/workspace/operations/${r.app.id}`}>{r.app.employer}</Link>}</td><td>{r.app.title}</td><td>{r.app.requisitionId ?? 'Not stated'}</td>
            <td>{r.app.track === 'side_income' ? 'Side income' : 'Main'}</td>
            <td className={r.status === 'blocked' ? s.blocked : undefined}>{(r.status === 'review_fields' || r.status === 'review_resume' || r.status === 'policy_hold') && !sample
              ? <Link href={`/workspace/prepare?application=${r.app.id}`}>{STATUS_LABEL[r.status]}</Link> : STATUS_LABEL[r.status]}</td>
            <td>{r.evidence}</td><td>{r.resume ?? 'Not recorded'}</td><td>{r.blocker}</td><td>{r.deadline || 'None'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <section className={s.paper} aria-labelledby="ops-handoff">
      <h2 id="ops-handoff">Needs you ({blocked.length})</h2>
      {blocked.length === 0 ? <p>Nothing is waiting on you.</p> : groups.map(([group, items]) => <div key={group} className={s.group}>
        <h3>{group}</h3>
        <ul>{items.map(b => <li key={b.applicationId}><strong>{b.employer}, {b.title}.</strong> {b.issue}. Tried: {b.tried || 'not recorded'}. Saved: {b.saved || 'not recorded'}. Next: {b.nextAction}.</li>)}</ul>
      </div>)}
      <p>Other applications stay available while these wait.</p>
    </section>
    <Outcomes apps={apps} events={events} incomplete={incomplete}/>
    {children}
  </main>;
}
