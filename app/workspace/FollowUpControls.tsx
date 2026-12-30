"use client";

import { useActionState, useId, useRef, useState } from "react";
import { updateFollowUpAction, type FollowUpFormState } from "./followup-actions";

export type FollowUpApplication = {
  id: string;
  follow_up_date: string | null;
  follow_up_completed?: boolean | null;
};

const emptyState: FollowUpFormState = {};

export function FollowUpControls({
  application,
  available = true,
}: {
  application: FollowUpApplication;
  available?: boolean;
}) {
  const dateInputId = useId();
  const propDate = application.follow_up_date ?? "";
  const completed = application.follow_up_completed === true;
  const [date, setDate] = useState(propDate);
  const [syncedDate, setSyncedDate] = useState(propDate);
  const [state, action, pending] = useActionState(updateFollowUpAction, emptyState);
  const dateInput = useRef<HTMLInputElement>(null);

  if (syncedDate !== propDate) {
    setSyncedDate(propDate);
    setDate(propDate);
  }

  if (!available) {
    return (
      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <p role="status">
          Follow-ups are unavailable until the database migration is applied.
        </p>
      </div>
    );
  }

  const restoreDateAfterReset = () => {
    // Let native reset run, then repair only the controlled date, as for Stage.
    queueMicrotask(() => {
      if (dateInput.current) dateInput.current.value = date;
    });
  };

  return (
    <div className="mt-3 grid gap-2 rounded-md border border-stone-200 bg-stone-50 p-3">
      <form action={action} onReset={restoreDateAfterReset} className="grid gap-2">
        <input type="hidden" name="id" value={application.id} readOnly />
        <input type="hidden" name="followUpCompleted" value="false" readOnly />
        <label htmlFor={dateInputId} className="grid gap-1 text-sm">
          <span className="font-medium text-slate-700">Follow-up date</span>
          <input
            ref={dateInput}
            id={dateInputId}
            name="followUpDate"
            type="text"
            inputMode="numeric"
            placeholder="YYYY-MM-DD"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-transparent bg-accent px-3 py-1.5 text-sm font-medium text-on-accent"
          >
            Save follow-up
          </button>
        </div>
      </form>

      <form action={action} className="flex gap-2">
        <input type="hidden" name="id" value={application.id} readOnly />
        <input type="hidden" name="followUpDate" value="" readOnly />
        <input type="hidden" name="followUpCompleted" value="false" readOnly />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
        >
          Clear follow-up
        </button>
      </form>

      {completed ? (
        <form action={action} onReset={restoreDateAfterReset} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={application.id} readOnly />
          <input type="hidden" name="followUpDate" value={date} readOnly />
          <input type="hidden" name="followUpCompleted" value="false" readOnly />
          <p className="text-sm text-slate-600">Completed</p>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-teal-300 px-3 py-1.5 text-sm font-medium text-teal-800"
          >
            Reopen follow-up
          </button>
        </form>
      ) : (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={application.id} readOnly />
          <input type="hidden" name="followUpDate" value={date} readOnly />
          <input type="hidden" name="followUpCompleted" value="true" readOnly />
          <p className="text-sm text-slate-600">{date ? "Scheduled" : "Not scheduled"}</p>
          <button
            type="submit"
            disabled={pending || !date}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            Mark follow-up done
          </button>
        </form>
      )}

      {state.error && <p role="alert" className="text-sm text-rose-600">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-teal-700">{state.message}</p>}
    </div>
  );
}
