// COS-ANALYTICS-001 current application record snapshot selector.

import { STAGES } from "@/domain/types";
import { isValidFollowUpDate, newYorkDate } from "./followups";

export type SnapshotRow = {
  stage?: unknown;
  applied_date?: unknown;
  follow_up_date?: unknown;
  follow_up_completed?: unknown;
  snapshotFollowUpInvalid?: unknown;
};

export type FollowUpSnapshot =
  | {
      available: true;
      overdue: number;
      today: number;
      upcoming: number;
      done: number;
      unscheduled: number;
      invalid: number;
    }
  | { available: false };

export type KnownWorkspaceSnapshot = {
  status: "known";
  asOfDate: string;
  totalRecords: number;
  stageCounts: Array<{ stage: string; count: number }>;
  unknownStageCount: number;
  appliedDates: {
    recorded: number;
    notRecorded: number;
    invalid: number;
    dates: Array<{ date: string; count: number }>;
  };
  followUps: FollowUpSnapshot;
};

export type UnavailableWorkspaceSnapshot = {
  status: "unavailable";
  asOfDate: string;
};

export type WorkspaceSnapshot = KnownWorkspaceSnapshot | UnavailableWorkspaceSnapshot;

export const buildWorkspaceSnapshot = ({
  rows,
  totalCount,
  complete,
  asOf,
  followUpsAvailable,
}: {
  rows: SnapshotRow[];
  totalCount: number | null;
  complete: boolean;
  asOf: Date;
  followUpsAvailable: boolean;
}): WorkspaceSnapshot => {
  const asOfDate = newYorkDate(asOf);
  const exactTotal =
    typeof totalCount === "number" &&
    Number.isInteger(totalCount) &&
    totalCount >= 0 &&
    totalCount === rows.length &&
    complete;

  if (!exactTotal) return { status: "unavailable", asOfDate };

  const stageCounts = STAGES.map((stage) => ({
    stage,
    count: rows.filter((row) => row.stage === stage).length,
  }));
  const unknownStageCount = rows.filter(
    (row) => !(STAGES as readonly unknown[]).includes(row.stage),
  ).length;

  const appliedByDate = new Map<string, number>();
  let notRecorded = 0;
  let invalid = 0;
  for (const row of rows) {
    const date = row.applied_date;
    if (date === null || date === undefined) {
      notRecorded += 1;
    } else if (typeof date === "string" && isValidFollowUpDate(date)) {
      appliedByDate.set(date, (appliedByDate.get(date) ?? 0) + 1);
    } else {
      invalid += 1;
    }
  }
  const dates = [...appliedByDate.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([date, count]) => ({ date, count }));

  const followUps = followUpsAvailable
    ? rows.reduce<Extract<FollowUpSnapshot, { available: true }>>(
        (counts, row) => {
          const completed = row.follow_up_completed;
          if (row.snapshotFollowUpInvalid === true || typeof completed !== "boolean") {
            counts.invalid += 1;
            return counts;
          }
          const date = row.follow_up_date;
          if (typeof date !== "string" || !isValidFollowUpDate(date)) {
            if (date === null || date === undefined) {
              if (completed === true) counts.invalid += 1;
              else counts.unscheduled += 1;
            } else {
              counts.invalid += 1;
            }
            return counts;
          }
          if (completed === true) counts.done += 1;
          else if (date < asOfDate) counts.overdue += 1;
          else if (date === asOfDate) counts.today += 1;
          else counts.upcoming += 1;
          return counts;
        },
        {
          available: true,
          overdue: 0,
          today: 0,
          upcoming: 0,
          done: 0,
          unscheduled: 0,
          invalid: 0,
        },
      )
    : ({ available: false } as const);

  return {
    status: "known",
    asOfDate,
    totalRecords: totalCount,
    stageCounts,
    unknownStageCount,
    appliedDates: {
      recorded: rows.length - notRecorded - invalid,
      notRecorded,
      invalid,
      dates,
    },
    followUps,
  };
};
