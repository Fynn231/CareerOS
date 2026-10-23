import type { WorkspaceSnapshot as Snapshot } from "@/lib/workspace-snapshot";

export function WorkspaceSnapshot({ snapshot }: { snapshot: Snapshot }) {
  return (
    <section
      aria-labelledby="workspace-snapshot-heading"
      className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm"
    >
      <h2 id="workspace-snapshot-heading" className="text-lg font-semibold">
        Current application record snapshot
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Snapshot as of {snapshot.asOfDate} (America/New_York).
      </p>

      {snapshot.status === "unavailable" ? (
        <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          Snapshot unavailable — counts unavailable.
        </p>
      ) : (
        <KnownSnapshotBody snapshot={snapshot} />
      )}
    </section>
  );
}

function KnownSnapshotBody({
  snapshot,
}: {
  snapshot: Extract<Snapshot, { status: "known" }>;
}) {
  const { followUps } = snapshot;

  return (
    <>
      <p className="mt-4 text-sm font-medium text-slate-800">
        Records currently stored: {snapshot.totalRecords}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        Current records only. Not cumulative; no conversion calculated. Duplicate opportunities are not merged.
      </p>
      {snapshot.totalRecords === 0 && (
        <p className="mt-2 text-sm text-slate-500">No current application records yet.</p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">By current stage</h3>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {snapshot.stageCounts.map(({ stage, count }) => (
              <li key={stage}>
                {stage} ({count})
              </li>
            ))}
            {snapshot.unknownStageCount > 0 && (
              <li>Unknown stage ({snapshot.unknownStageCount})</li>
            )}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-700">Applied date</h3>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            <li>
              Applied date recorded: {snapshot.appliedDates.recorded} of {snapshot.totalRecords}
            </li>
            <li>Not recorded: {snapshot.appliedDates.notRecorded}</li>
            {snapshot.appliedDates.invalid > 0 && (
              <li>Invalid date: {snapshot.appliedDates.invalid}</li>
            )}
            {snapshot.appliedDates.dates.map(({ date, count }) => (
              <li key={date}>
                {date} ({count})
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-700">Follow-ups</h3>
          {followUps.available ? (
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              <li>Overdue ({followUps.overdue})</li>
              <li>Today ({followUps.today})</li>
              <li>Upcoming ({followUps.upcoming})</li>
              <li>Done ({followUps.done})</li>
              <li>Unscheduled ({followUps.unscheduled})</li>
              {followUps.invalid > 0 && (
                <li>Invalid follow-up data ({followUps.invalid})</li>
              )}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-amber-900">
              Follow-ups are unavailable until the database migration is applied.
            </p>
          )}
        </div>
      </div>

      <p className="mt-4 text-sm text-slate-600">
        These are user-recorded current rows, not submission, preparation, employer-receipt, or verification evidence.
        Prepared, submitted, and verified milestones are not tracked here.
      </p>
    </>
  );
}
