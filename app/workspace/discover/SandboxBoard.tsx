'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef } from 'react';
import { planSandboxJob } from './sandbox-action';
import { sandboxJobs } from './sandbox-jobs';
import s from './DiscoverWorkspace.module.css';

function Listing({ job }: { job: typeof sandboxJobs[number] }) {
  const [state, submit, pending] = useActionState(planSandboxJob, {});
  const retry = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLAnchorElement>(null);
  // The button is replaced by the result when saving succeeds; keep keyboard focus on the new next step.
  useEffect(() => { if (state.id) next.current?.focus(); }, [state.id]);
  useEffect(() => {
    if (!pending && state.error && document.activeElement===document.body) retry.current?.focus();
  }, [pending,state]);
  return <article className={s.job}>
    <h2>{job.role}</h2>
    <p className={s.employer}>{job.company} · {job.location}</p>
    <p>{job.description}</p>
    <p className={s.metadata}>{job.requisition} · Posting age unknown</p>
    {state.id ? <div className={s.result}>
      <p role="status">Saved for today. Nothing submitted.</p>
      <Link ref={next} href={`/workspace/prepare?application=${state.id}`}>Prepare saved job</Link>
    </div> : <form action={submit}>
      <input type="hidden" name="requisition" value={job.requisition} />
      <button ref={retry} disabled={pending}>{pending ? 'Saving…' : 'Add to Today'}</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>}
  </article>;
}

export function SandboxBoard() {
  return <main className={s.page}><div className={s.content}>
    <header className={s.intro}>
      <p className={s.eyebrow}>Local sandbox · Fictional listings</p>
      <h1>Choose a role to prepare</h1>
      <p className={s.board}>Quest Board / Discover roles</p>
      <p>Save one for today. Your plan stays in this local account.</p>
      <div className={s.links}><Link href="/workspace/today">Today’s queue</Link><Link href="/workspace/capture">Review a posting</Link><Link href="/workspace">Application tracker</Link></div>
    </header>
    <section className={s.jobs} aria-label="Fictional roles">
      {sandboxJobs.map(job => <Listing key={job.requisition} job={job} />)}
    </section>
  </div></main>;
}
