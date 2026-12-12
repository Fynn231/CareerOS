"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { safePostingUrl, selectTodayQueue } from "@/lib/today-queue";
import type { TodayApplication, TodayQueryResult } from "@/lib/today-queue-query";
import type { BlockedItem, TodayCard } from "@/lib/application-records";
import { updateTodayIntentAction, type TodayFormState } from "./actions";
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
      <h3>{row.company}</h3>
      <p>{row.role}</p>
      <p>Saved job · {row.planned_application_date
        ? `Planned for ${row.planned_application_date}`
        : "No planned date"}</p>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">Open saved posting</a>
      ) : (
        <p>Posting unavailable. <Link href="/workspace">Edit posting in workspace</Link></p>
      )}
      <Link href={`/workspace/prepare?application=${row.id}`}>Prepare</Link>
      <div className={s.controls}>
        <form action={action}>
          {identity}
          <input type="hidden" name="intent" value="schedule" readOnly />
          <input type="hidden" name="date" value={today} readOnly />
          <button disabled={pending}>Plan for today</button>
        </form>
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
          <button disabled={pending}>Clear plan</button>
        </form>
      </div>
    </article>
  );
}

export type TodayAttention = { queue: TodayCard[]; blocked: BlockedItem[]; complete: boolean; error?: string };
const CARD_LABEL: Record<TodayCard["kind"], string> = {
  assessment: "Assessment", interview: "Interview", recruiter_reply: "Recruiter reply", ready: "Ready to submit", lead: "Lead",
};

function Attention({ attention }: { attention: TodayAttention }) {
  const cards = attention.queue.filter(card => card.kind !== "ready" && card.kind !== "lead");
  if (attention.error) {
    return (
      <section className={s.section} aria-labelledby="today-attention">
        <h2 id="today-attention">Needs your attention</h2>
        <p className={s.notice} role="alert">{attention.error}</p>
      </section>
    );
  }
  if (!cards.length && !attention.blocked.length && attention.complete) return null;
  return (
    <section className={s.section} aria-labelledby="today-attention">
      <h2 id="today-attention">Needs your attention</h2>
      {!attention.complete && <p className={s.notice} role="alert">Receipt records may be incomplete, so this list may be missing items.</p>}
      {cards.map((card, i) => (
        <article className={s.job} key={`${card.applicationId}-${card.kind}-${i}`}>
          <h3>{card.employer}</h3>
          <p>{card.title}</p>
          <p>{CARD_LABEL[card.kind]}{card.deadlineLabel ? ` · ${card.deadlineLabel}` : ""}</p>
        </article>
      ))}
      {attention.blocked.map(item => (
        <article className={s.job} key={item.applicationId}>
          <h3>{item.employer}</h3>
          <p>{item.title}</p>
          <p>Blocked: {item.issue}. Next: {item.nextAction}.</p>
        </article>
      ))}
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

  const queue = selectTodayQueue(applications ?? [], today);
  const usable = available && applications !== null && !error;
  const groups = [
    ["Today", queue.today],
    ["Past planned dates", queue.overdue],
    ["Other saved jobs", queue.other],
  ] as const;

  return (
    <main className={s.page}>
      <div className={s.content}>
        <header className={s.intro}>
          <p className={s.eyebrow}>Private application planning</p>
          <h1>Today</h1>
          <p><time dateTime={today}>{today}</time> · America/New_York</p>
          <p>A planned date is your intention, not an application status. Opening a posting does not submit an application or confirm employer receipt.</p>
          <p>Clear plan removes only the planned date, not the saved job. Past plans are not proof that you applied.</p>
          <Link href="/workspace/discover">Discover real jobs</Link>
          <Link href="/workspace">Update application status</Link>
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
            {groups.map(([heading, rows], index) => (
              <section className={s.section} key={heading} aria-labelledby={`today-group-${index}`}>
                <h2 id={`today-group-${index}`}>{heading}</h2>
                {rows.length ? rows.map(row => (
                  <Job key={row.id} row={row} today={today} action={action} pending={pending} />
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
