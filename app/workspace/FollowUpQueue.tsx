"use client";

import { buildFollowUpQueue, followUpBucket, newYorkDate, type FollowUpBucket } from "@/lib/followups";

type QueueApplication = {
  id: string;
  company: string;
  role: string;
  follow_up_date?: string | null;
  follow_up_completed?: boolean | null;
};

const BUCKET_ORDER: FollowUpBucket[] = ["overdue", "today", "upcoming", "done", "unscheduled"];

const BUCKET_LABELS: Record<FollowUpBucket, string> = {
  overdue: "Overdue",
  today: "Today",
  upcoming: "Upcoming",
  done: "Done",
  unscheduled: "Unscheduled",
};

export function FollowUpQueue({
  applications,
  today,
  available = true,
}: {
  applications: QueueApplication[];
  today?: string;
  available?: boolean;
}) {
  if (!available) return null;

  const dateBasis = today ?? newYorkDate(new Date());
  const queue = buildFollowUpQueue(applications, dateBasis);

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm" aria-labelledby="follow-up-queue-heading">
      <h2 id="follow-up-queue-heading" className="text-lg font-semibold">Follow-up queue</h2>
      <p className="mt-1 text-sm text-slate-600">
        Buckets use the calendar date in America/New_York ({dateBasis}).
      </p>
      {queue.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No applications to follow up on yet.</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {BUCKET_ORDER.map((bucket) => {
            const items = queue.filter((application) => followUpBucket(application, dateBasis) === bucket);
            if (items.length === 0) return null;
            return (
              <div key={bucket}>
                <h3 className="text-sm font-semibold text-slate-700">
                  {BUCKET_LABELS[bucket]} ({items.length})
                </h3>
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {items.map((application) => (
                    <li key={application.id}>
                      {application.company} — {application.role}
                      {application.follow_up_date ? ` (${application.follow_up_date})` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
