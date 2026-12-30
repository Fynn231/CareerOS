"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import s from "./tutorial.module.css";

const steps = [
  { title: "Discover real openings", body: "Browse live employer listings and use the filters. Save for later keeps an opening separate from Add to Today. Saving may be unavailable while the local identity migration remains unapproved and unapplied to the hosted database; an unavailable save is not success.", links: [{ href: "/workspace/discover", label: "Open Discover" }] },
  { title: "Review the requirements yourself", body: "Qualification is in development. Read the actual posting and compare its requirements with your experience using manual review. This guide does not evaluate qualifications, extract your resume, or automatically match jobs.", links: [{ href: "/workspace/discover", label: "Review openings in Discover" }] },
  { title: "Plan today’s applications", body: "Add to Today explicitly plans a saved job for the America/New_York calendar date. Today is a persistent application queue, not a follow-up list. Use the direct posting link to visit the employer, or the separate Prepare action. Opening either does not mark the job Applied.", links: [{ href: "/workspace/today", label: "Open Today" }] },
  { title: "Choose your resume and prepare", body: "Upload a PDF or DOCX you choose to your owner-private Resume Library (up to 5 MiB). Give it a friendly name and version; those are immutable. Preview or download the original before choosing the saved job and uploaded document in Prepare. Advanced manual reference history is separate from uploaded files.", detail: "A saved preparation selection is not an attachment to an employer form and not an application submission. Prepare does not mark the job Applied.", links: [{ href: "/workspace/resume-library", label: "Open Resume Library" }, { href: "/workspace/prepare", label: "Open Prepare" }, { href: "/workspace/resumes", label: "Advanced manual references" }] },
  { title: "Record what actually happened", body: "Apply yourself on the employer’s site when you are ready. Then explicitly record the application and update its stage in the private workspace. Set a follow-up date separately if needed. Saving, planning, opening, and preparing are not evidence of a submission or employer response.", links: [{ href: "/workspace", label: "Open application tracking" }, { href: "/workspace/contacts", label: "Open recruiter contacts" }] },
];

export function TutorialPanel() {
  const [index, setIndex] = useState(0);
  const [outcome, setOutcome] = useState<"skipped" | "finished" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnLink = useRef<HTMLAnchorElement>(null);
  // Focus follows explicit guide actions, never a timer or a forced overlay.
  useEffect(() => {
    if (outcome) returnLink.current?.focus();
    else heading.current?.focus();
  }, [index, outcome]);
  const step = steps[index];
  return <main id="careeros-tutorial" className={s.root} onKeyDown={event => {
    if (event.key === "Escape" && !outcome) { event.preventDefault(); setOutcome("skipped"); }
  }}>
    <p className={s.eyebrow}>CareerOS · Optional guide</p>
    <h1 className={s.heading}>Workflow quick start</h1>
    <p className={s.intro}>Learn the workflow without changing your account. This guide does not upload files, save jobs, contact employers, or submit applications. Progress stays in temporary memory only; refresh starts over. You can reopen it from Help or Quick start.</p>
    {outcome ? <section className={s.paper} aria-labelledby="tutorial-result">
      <h2 id="tutorial-result">{outcome === "skipped" ? "Tutorial skipped" : "You’re ready to choose your next action"}</h2>
      <p>No account records were changed. The workspace is available whether you finish the guide or not.</p>
      <div className={s.actions}>
        <Link ref={returnLink} href="/workspace" prefetch={false}>Return to workspace</Link>
        <button type="button" onClick={() => { setIndex(0); setOutcome(null); }}>Reopen quick start</button>
      </div>
    </section> : <>
      <p className={s.progress} aria-live="polite">Step {index + 1} of {steps.length}</p>
      <div className={s.rail} aria-hidden="true">{steps.map((_, i) => <span key={i} data-state={i < index ? 'done' : i === index ? 'now' : 'next'} />)}</div>
      <section className={s.paper} aria-labelledby="tutorial-step">
        <span className={s.bigNumber} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <h2 id="tutorial-step" ref={heading} tabIndex={-1}>{step.title}</h2>
        <p>{step.body}</p>{step.detail && <p>{step.detail}</p>}
        <div className={s.links}>{step.links.map(link => <Link key={link.href} href={link.href} prefetch={false}>{link.label}</Link>)}</div>
      </section>
      <nav className={s.actions} aria-label="Tutorial controls">
        <button type="button" disabled={index === 0} onClick={() => setIndex(value => value - 1)}>Back</button>
        {index === steps.length - 1
          ? <button type="button" className={s.primary} onClick={() => setOutcome("finished")}>Finish</button>
          : <button type="button" className={s.primary} onClick={() => setIndex(value => value + 1)}>Next</button>}
        <button type="button" onClick={() => setOutcome("skipped")}>Skip tutorial</button>
      </nav>
      <p>Escape skips the tutorial. No tools or actions are locked behind it.</p>
    </>}
    <footer className={s.foot}><Link href="/workspace/help" prefetch={false}>Help</Link></footer>
  </main>;
}
