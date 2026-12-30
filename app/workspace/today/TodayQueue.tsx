"use client";

import { nextAction } from './next-action';
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { safePostingUrl, selectTodayQueue } from "@/lib/today-queue";
import type { TodayApplication, TodayQueryResult } from "@/lib/today-queue-query";
import type { BlockedItem, TodayCard } from "@/lib/application-records";
import { setEventDoneAction, updateTodayIntentAction, type EventDoneState, type TodayFormState } from "./actions";
import s from "./TodayQueue.module.css";

function Job({ row, today, action, pending }: {
  row: TodayApplication;
  today: string;
  action: (form: FormData) => void;
  pending: boolean;
}) {
  const [date, setDate] = useState(row.planned_application_date ?? "");
  const [syncedDate, setSyncedDate] = useState(row.planned_application_date);
  if (syncedDate !== row.planned_application_date) {
    setSyncedDate(row.planned_application_date);
    setDate(row.planned_application_date ?? "");
  }
  const draft = useRef(date);
  useEffect(() => { draft.current = date; }, [date]);
  const url = safePostingUrl(row.posting_url);
  const identity = <input type="hidden" name="id" value={row.id} readOnly />;

  // React resets action forms even after a failed mutation. Keep the user's
  // draft through that native reset; never cancel the reset itself.
  const restoreDateDraft = (form: HTMLFormElement) => {
    queueMicrotask(() => {
      const control = form.elements.namedItem("date");
      if (control instanceof HTMLInputElement) control.value = draft.current;
    });
  };

  return (
    <article className={s.job}>
      <div className={s.jobHead}>
        <h3>{row.company}</h3>
        <p className={s.meta}>Saved job · {row.planned_application_date
          ? `Planned for ${row.planned_application_date}`
          : "No planned date"}</p>
      </div>
      <p>{row.role}</p>
      {!url && <p>Posting unavailable. <Link href="/workspace">Edit posting in workspace</Link></p>}
      <div className={s.actions}>
        <Link className={s.primary} href={`/workspace/prepare?application=${row.id}`}>Prepare</Link>
        {url && <a href={url} target="_blank" rel="noopener noreferrer">Open saved posting</a>}
        {row.planned_application_date !== today && (
          <form action={action}>
            {identity}
            <input type="hidden" name="intent" value="schedule" readOnly />
            <input type="hidden" name="date" value={today} readOnly />
            <button className={s.secondary} disabled={pending}>Plan for today</button>
          </form>
        )}
      </div>
      <details className={s.plan}>
        <summary>{row.planned_application_date ? "Change or clear date" : "Set a date"}</summary>
        <div className={s.controls}>
          <form action={action} onReset={event => restoreDateDraft(event.currentTarget)}>
            {identity}
            <input type="hidden" name="intent" value="schedule" readOnly />
            <label>
              Planned application date
              <input
                type="date" name="date" required value={date} disabled={pending}
                onChange={event => {
                  draft.current = event.target.value;
                  setDate(event.target.value);
                }}
              />
            </label>
            <button disabled={pending}>Save date</button>
          </form>
          <form action={action}>
            {identity}
            <input type="hidden" name="intent" value="clear" readOnly />
            <button className={s.secondary} disabled={pending}>Clear plan</button>
          </form>
        </div>
      </details>
    </article>
  );
}

const longDate = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" })
  .format(new Date(`${iso}T12:00:00Z`));

export type TodayAttention = { queue: TodayCard[]; blocked: BlockedItem[]; done?: TodayCard[]; complete: boolean; error?: string };
const CARD_LABEL: Record<TodayCard["kind"], string> = {
  assessment: "Assessment", interview: "Interview", recruiter_reply: "Recruiter reply", ready: "Ready to submit", lead: "Lead",
};

function DoneButton({ card, done, action, pending }: { card: TodayCard; done: boolean; action: (form: FormData) => void; pending: boolean }) {
  if (!card.eventId) return null;
  return (
    <form action={action}>
      <input type="hidden" name="eventId" value={card.eventId} readOnly />
      <input type="hidden" name="done" value={done ? "yes" : "no"} readOnly />
      <button className={s.done} disabled={pending} aria-label={`${done ? "Mark done" : "Reopen"}: ${CARD_LABEL[card.kind]} at ${card.employer}, ${card.title}`}>
        {done ? "Mark done" : "Reopen"}
      </button>
    </form>
  );
}

function Attention({ attention }: { attention: TodayAttention }) {
  const [state, action, pending] = useActionState<EventDoneState, FormData>(setEventDoneAction, {});
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  // The pressed button leaves with its card, so move focus somewhere that still exists.
  useEffect(() => {
    if (!state.message) return;
    heading.current?.focus();
    router.refresh();
  }, [state, router]);
  const done = attention.done ?? [];
  const cards = attention.queue.filter(card => card.kind !== "lead" && (attention.complete || card.kind !== "ready"));
  if (attention.error) {
    return (
      <section className={s.section} aria-labelledby="today-attention">
        <h2 id="today-attention">Needs your attention</h2>
        <p className={s.notice} role="alert">{attention.error}</p>
      </section>
    );
  }
  if (!cards.length && !attention.blocked.length && !done.length && attention.complete) return null;
  return (
    <section className={s.section} aria-labelledby="today-attention">
      <h2 id="today-attention" ref={heading} tabIndex={-1}>Needs your attention</h2>
      {!attention.complete && <p className={s.notice} role="alert">Receipt records may be incomplete, so this list may be missing items.</p>}
      {!pending && state.error && <p className={s.notice} role="alert">{state.error}</p>}
      {/* Always mounted, so screen readers announce the new text. */}
      <p role="status" className={!pending && state.message ? s.notice : undefined}>{pending ? "" : state.message}</p>
      {!cards.length && !attention.blocked.length && attention.complete && <p>Nothing open right now.</p>}
      <ul className={s.attention}>
        {cards.map((card, i) => (
          <li key={`${card.applicationId}-${card.kind}-${i}`}>
            <span className={s.tag}>{CARD_LABEL[card.kind]}</span>
            <div>
              <h3>{card.employer}</h3>
              <p>{card.title}</p>
              {card.deadlineLabel && <p className={s.due}>{card.deadlineLabel}</p>}
              {card.kind === "ready" && <Link href={`/workspace/prepare?application=${card.applicationId}`}>Review preparation</Link>}
              <DoneButton card={card} done action={action} pending={pending} />
            </div>
          </li>
        ))}
        {attention.blocked.map(item => (
          <li key={item.applicationId}>
            <span className={`${s.tag} ${s.tagBlocked}`}>Blocked</span>
            <div>
              <h3>{item.employer}</h3>
              <p>{item.title}</p>
              <p className={s.due}>Blocked: {item.issue}. Next: {item.nextAction}.</p>
              {item.group === 'facts' && <Link href={`/workspace/prepare?application=${item.applicationId}`}>Review facts</Link>}
              {item.group === 'policy' && <Link href={`/workspace/prepare?application=${item.applicationId}`}>Review instructions</Link>}
            </div>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <details className={s.plan}>
          <summary>Recently done ({done.length})</summary>
          <ul className={s.attention}>
            {done.map(card => (
              <li key={card.eventId}>
                <span className={s.tag}>{CARD_LABEL[card.kind]}</span>
                <div>
                  <h3>{card.employer}</h3>
                  <p>{card.title}</p>
                  <DoneButton card={card} done={false} action={action} pending={pending} />
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Link href="/workspace/operations">Record what happened</Link>
    </section>
  );
}

export function TodayQueue({ applications, available, complete, error, notice, today, attention = null }: {
  today: string;
  attention?: TodayAttention | null;
} & TodayQueryResult) {
  const router = useRouter();
  const [state, action, pending] = useActionState<TodayFormState, FormData>(
    updateTodayIntentAction, {},
  );
  // Acknowledge success in rendered action state before refreshing server data.
  // Keep acknowledgement above the groups, so moving a job cannot remove it.
  useEffect(() => {
    if (state.message && !state.error) router.refresh();
  }, [state, router]);

  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const queue = selectTodayQueue(applications ?? [], today);
  const usable = available && applications !== null && !error;
  const first = usable && complete ? nextAction(applications,today,attention) : null;
  const groups = [
    ["Today", queue.today],
    ["Past planned dates", queue.overdue],
    ["Other saved jobs", queue.other],
  ] as const;

  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = (row: TodayApplication) => {
    const text = (row.company + ' ' + row.role).toLowerCase();
    return terms.every(term=>text.includes(term));
  };
  const count = groups.reduce((total,[,rows])=>total+rows.length,0);
  const hits = groups.reduce((total,[,rows])=>total+rows.filter(matches).length,0);
  const filtering = complete && count>0 && Boolean(search.trim());

  return (
    <main className={s.page}>
      <div className={s.content}>
        <header className={s.intro}>
          <div className={s.mast}>
          <div><p className={s.kicker}>Command Center</p>
          <h1>Today</h1>
          </div>
          <p className={s.date}><time dateTime={today}>{longDate(today)}</time> · America/New_York</p>
          </div>
          {first && <section className={s.priority} aria-label="Next action">
            <div><h2>Up next</h2><p>{first.line}</p></div>
            <Link href={first.href} prefetch={false} onClick={()=>{if(first.href.startsWith('#'))setSearch('');}}>{first.label}<span aria-hidden="true"> ↗</span></Link>
          </section>}
          {usable && complete && (
            <nav aria-label="Jump to saved jobs" className={s.summary}>
              {groups.map(([heading,rows],index)=><a key={heading} href={'#today-group-'+index}
                onClick={()=>setSearch('')}>
                <span>{rows.length}</span> {heading}
                <span aria-hidden="true">↘</span>
              </a>)}
            </nav>
          )}
          <nav className={s.links} aria-label="Today shortcuts">
            <Link href="/workspace/discover">Discover real jobs</Link>
            <Link href="/workspace">Update application status</Link>
          </nav>
          <p className={s.meta}>Opening a posting does not submit an application or confirm employer receipt.</p>
          <details className={s.help}>
            <summary>How planning works</summary>
            <p>A planned date is your intention, not an application status.</p>
            <p>Clear plan removes only the planned date, not the saved job. Past plans are not proof that you applied.</p>
          </details>
        </header>
        {attention && <Attention attention={attention} />}
        {error ? (
          <p className={s.notice} role="alert">{error}</p>
        ) : !usable ? (
          <p className={s.notice} role="status">{notice ?? "Today scheduling is unavailable. Reload to retry."}</p>
        ) : (
          <>
            {!complete && (
              <p className={s.notice} role="alert">This list may be incomplete. Only loaded saved jobs are shown; missing jobs or plans cannot be ruled out. Reload to retry or use the application tracker.</p>
            )}
            {pending && <p className={s.notice} role="status">Saving application plan…</p>}
            {!pending && state.error && <p className={s.notice} role="alert">{state.error}</p>}
            {!pending && state.message && <p className={s.notice} role="status">{state.message}</p>}
            {complete && !queue.today.length && !queue.other.length && !queue.overdue.length && (
              <p className={s.notice}>No saved jobs yet. <Link href="/workspace/discover">Discover real jobs</Link> or <Link href="/workspace">Add an application</Link> with stage Saved to plan it here. Existing records at other stages remain in your tracker.</p>
            )}
            {complete && count>0 && <div className={s.search} role="search" aria-label="Saved jobs">
              <label htmlFor="today-filter">Filter saved jobs</label>
              <input type="search" id="today-filter" ref={searchInput} value={search} autoComplete="off"
                placeholder="Company or role" maxLength={120} onChange={e=>setSearch(e.target.value)}/>
              {search && <button type="button" onClick={()=>{ setSearch(''); searchInput.current?.focus(); }}>Clear filter</button>}
              <p aria-live="polite" aria-atomic="true">{filtering && (hits
                ? hits+' of '+count+' saved jobs shown. Your plans are unchanged.'
                : 'No matching saved jobs. Try another company or role.')}</p>
            </div>}
            {groups.map(([heading, rows], index) => (
              <section className={s.section} key={heading} aria-labelledby={`today-group-${index}`}
                  hidden={filtering && !rows.some(matches)}>
                {index === 2 && <p className={s.kicker}>Active Party / Shortlisted roles</p>}
                <h2 id={`today-group-${index}`} tabIndex={-1}>{heading}</h2>
                {rows.length ? rows.map(row => (
                  <div key={row.id} hidden={filtering && !matches(row)}>
                    <Job row={row} today={today} action={action} pending={pending} />
                  </div>
                )) : (
                  <p>{complete
                    ? `No saved jobs ${heading === "Today" ? "planned for today" : heading === "Past planned dates" ? "with past planned dates" : "awaiting scheduling or planned for later"}.`
                    : "No matching jobs in the loaded records."}</p>
                )}
              </section>
            ))}
          </>
        )}
      </div>
    </main>
  );
}
