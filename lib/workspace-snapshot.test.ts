import { describe, expect, it } from "vitest";
import { buildWorkspaceSnapshot } from "./workspace-snapshot";

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "fiction-row",
  company: "Fictional Aurora",
  role: "Designer",
  stage: "saved",
  notes: "Fictional notes",
  posting_url: null,
  applied_date: null,
  follow_up_date: null,
  follow_up_completed: false,
  ...overrides,
});

describe("workspace snapshot selector", () => {
  it("counts complete current rows by known stage and keeps unknown stages explicit", () => {
    const snapshot = buildWorkspaceSnapshot({
      rows: [
        row({ id: "fiction-1", stage: "saved" }),
        row({ id: "fiction-2", stage: "saved" }),
        row({ id: "fiction-3", stage: "applied" }),
        row({ id: "fiction-4", stage: "legacy-stage" }),
      ],
      totalCount: 4,
      complete: true,
      asOf: new Date("2026-10-21T15:00:00Z"),
      followUpsAvailable: true,
    });

    expect(snapshot).toMatchObject({
      status: "known",
      asOfDate: "2026-10-21",
      totalRecords: 4,
      unknownStageCount: 1,
    });
    expect(snapshot.status === "known" ? snapshot.stageCounts : []).toEqual([
      { stage: "saved", count: 2 },
      { stage: "applied", count: 1 },
      { stage: "screening", count: 0 },
      { stage: "interview", count: 0 },
      { stage: "offer", count: 0 },
      { stage: "rejected", count: 0 },
      { stage: "withdrawn", count: 0 },
    ]);
  });

  it("reports valid applied-date coverage and literal grouping with explicit missing and invalid buckets", () => {
    const snapshot = buildWorkspaceSnapshot({
      rows: [
        row({ id: "fiction-1", applied_date: "2026-10-21" }),
        row({ id: "fiction-2", applied_date: null }),
        row({ id: "fiction-3", applied_date: "2026-10-21" }),
        row({ id: "fiction-4", applied_date: "2026-02-30" }),
      ],
      totalCount: 4,
      complete: true,
      asOf: new Date("2026-10-21T15:00:00Z"),
      followUpsAvailable: true,
    });

    expect(snapshot.status === "known" ? snapshot.appliedDates : null).toEqual({
      recorded: 2,
      notRecorded: 1,
      invalid: 1,
      dates: [{ date: "2026-10-21", count: 2 }],
    });
  });

  it("uses injected New York daylight and standard calendar boundaries for follow-up buckets", () => {
    const daylight = buildWorkspaceSnapshot({
      rows: [
        row({ id: "fiction-overdue", follow_up_date: "2026-10-19" }),
        row({ id: "fiction-today", follow_up_date: "2026-10-20" }),
        row({ id: "fiction-upcoming", follow_up_date: "2026-10-21" }),
        row({ id: "fiction-done", follow_up_date: "2026-10-18", follow_up_completed: true }),
        row({ id: "fiction-unscheduled", follow_up_date: null }),
        row({ id: "fiction-no-date-done", follow_up_date: null, follow_up_completed: true }),
        row({ id: "fiction-bad-date", follow_up_date: "2026-02-30" }),
      ],
      totalCount: 7,
      complete: true,
      asOf: new Date("2026-10-21T03:30:00Z"),
      followUpsAvailable: true,
    });

    expect(daylight).toMatchObject({
      asOfDate: "2026-10-20",
      followUps: {
        available: true,
        overdue: 1,
        today: 1,
        upcoming: 1,
        done: 1,
        unscheduled: 1,
        invalid: 2,
      },
    });

    const standard = buildWorkspaceSnapshot({
      rows: [row({ follow_up_date: "2026-11-30" })],
      totalCount: 1,
      complete: true,
      asOf: new Date("2026-12-01T04:30:00Z"),
      followUpsAvailable: true,
    });
    expect(standard).toMatchObject({
      asOfDate: "2026-11-30",
      followUps: { available: true, today: 1, overdue: 0 },
    });
  });

  it("keeps normalization-invalid follow-ups invalid rather than guessing from form defaults", () => {
    const snapshot = buildWorkspaceSnapshot({
      rows: [row({ follow_up_date: null, follow_up_completed: false, snapshotFollowUpInvalid: true })],
      totalCount: 1, complete: true,
      asOf: new Date("2026-10-21T15:00:00Z"), followUpsAvailable: true,
    });
    expect(snapshot).toMatchObject({ followUps: { available: true, invalid: 1, unscheduled: 0 } });
  });

  it("keeps unknown follow-up completion values in the invalid bucket instead of guessing", () => {
    const snapshot = buildWorkspaceSnapshot({
      rows: [
        row({ id: "fiction-unknown-completed", follow_up_date: "2026-10-21", follow_up_completed: "yes" }),
        row({ id: "fiction-unknown-empty", follow_up_date: null, follow_up_completed: "yes" }),
        row({ id: "fiction-null-completed", follow_up_date: "2026-10-21", follow_up_completed: null }),
        row({ id: "fiction-missing-completed", follow_up_date: null, follow_up_completed: undefined }),
      ],
      totalCount: 4,
      complete: true,
      asOf: new Date("2026-10-21T15:00:00Z"),
      followUpsAvailable: true,
    });

    expect(snapshot).toMatchObject({
      followUps: {
        available: true,
        overdue: 0,
        today: 0,
        upcoming: 0,
        done: 0,
        unscheduled: 0,
        invalid: 4,
      },
    });
  });
});
