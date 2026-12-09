import { describe, it, expect } from "vitest";
import {
  buildFollowUpQueue,
  followUpBucket,
  isMissingFollowUpColumnsError,
  isValidFollowUpDate,
  newYorkDate,
  validateFollowUpValues,
} from "./followups";

describe("follow-up date-only helpers", () => {
  it("accepts real dates including leap days and rejects impossible/malformed dates", () => {
    expect(isValidFollowUpDate("2024-02-29")).toBe(true);
    expect(isValidFollowUpDate("2026-02-29")).toBe(false);
    expect(isValidFollowUpDate("2100-02-29")).toBe(false);
    expect(isValidFollowUpDate("2000-02-29")).toBe(true);
    expect(isValidFollowUpDate("2026-04-31")).toBe(false);
    expect(isValidFollowUpDate("2026-13-01")).toBe(false);
    expect(isValidFollowUpDate("2026-00-10")).toBe(false);
    expect(isValidFollowUpDate("2026-2-01")).toBe(false);
    expect(isValidFollowUpDate("2026-02-28T00:00:00Z")).toBe(false);
    expect(isValidFollowUpDate("not-a-date")).toBe(false);
    expect(isValidFollowUpDate(null)).toBe(false);
    expect(isValidFollowUpDate("0000-01-01")).toBe(false);
    expect(isValidFollowUpDate("0001-01-01")).toBe(true);
    expect(isValidFollowUpDate("9999-12-31")).toBe(true);
  });

  it("derives the date in America/New_York instead of UTC midnight", () => {
    // 03:30 UTC is still 23:30 the previous day in New York (EDT).
    expect(newYorkDate(new Date("2026-10-21T03:30:00Z"))).toBe("2026-10-20");
    // 05:00 UTC is 01:00 in New York (EDT).
    expect(newYorkDate(new Date("2026-10-21T05:00:00Z"))).toBe("2026-10-21");
    // Spring forward: 06:59 UTC is 01:59 EST; 07:00 UTC is 03:00 EDT, same date.
    expect(newYorkDate(new Date("2026-03-08T06:59:00Z"))).toBe("2026-03-08");
    expect(newYorkDate(new Date("2026-03-08T07:00:00Z"))).toBe("2026-03-08");
    // Fall back: 04:30 UTC and 06:30 UTC both remain 2026-11-01 in New York.
    expect(newYorkDate(new Date("2026-11-01T04:30:00Z"))).toBe("2026-11-01");
    expect(newYorkDate(new Date("2026-11-01T06:30:00Z"))).toBe("2026-11-01");
  });

  it("buckets completed, overdue, today, upcoming, and unscheduled safely", () => {
    const today = "2026-10-21";
    expect(followUpBucket({ follow_up_date: "2026-10-20" }, today)).toBe("overdue");
    expect(followUpBucket({ follow_up_date: "2026-10-21" }, today)).toBe("today");
    expect(followUpBucket({ follow_up_date: "2026-10-22" }, today)).toBe("upcoming");
    expect(followUpBucket({ follow_up_date: "2026-10-01", follow_up_completed: true }, today)).toBe("done");
    expect(followUpBucket({ follow_up_date: null }, today)).toBe("unscheduled");
    expect(followUpBucket({ follow_up_date: "2026-02-30" }, today)).toBe("unscheduled");
  });

  it("sorts buckets overdue, today, upcoming, done and keeps invalid dates unscheduled", () => {
    const queue = buildFollowUpQueue(
      [
        { id: "done", follow_up_date: "2026-10-01", follow_up_completed: true },
        { id: "upcoming-later", follow_up_date: "2026-10-25" },
        { id: "overdue-old", follow_up_date: "2026-10-10" },
        { id: "today", follow_up_date: "2026-10-21" },
        { id: "unscheduled", follow_up_date: null },
        { id: "overdue-recent", follow_up_date: "2026-10-20" },
        { id: "unknown", follow_up_date: "2026-51-01" },
        { id: "upcoming-soon", follow_up_date: "2026-10-22" },
      ],
      "2026-10-21",
    );
    expect(queue.map((item) => item.id)).toEqual([
      "overdue-old",
      "overdue-recent",
      "today",
      "upcoming-soon",
      "upcoming-later",
      "done",
      "unscheduled",
      "unknown",
    ]);
  });

  it("recognises only missing-new-column/schema-cache errors that name new columns", () => {
    expect(
      isMissingFollowUpColumnsError({
        code: "42703",
        message: 'column "follow_up_date" does not exist',
      }),
    ).toBe(true);
    expect(
      isMissingFollowUpColumnsError({
        code: "PGRST204",
        message: "Could not find the 'follow_up_completed' column in the schema cache",
      }),
    ).toBe(true);
    expect(
      isMissingFollowUpColumnsError({
        code: "42703",
        message: 'column "company" does not exist',
      }),
    ).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "42703" })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "PGRST204" })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "XX000", message: "follow_up_date boom" })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "42703", message: 'column "company" does not exist while loading follow_up_date' })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "42703", message: 'column "follow_up_date_extra" does not exist' })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "PGRST204", message: "Could not find the 'company' column in the schema cache; follow_up_completed requested" })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "42703", message: "applications.follow_up_date unavailable for unrelated reason" })).toBe(false);
    expect(isMissingFollowUpColumnsError({ code: "42703", message: "column applications.follow_up_date does not exist" })).toBe(true);
  });

  it("validates strict completion and completed-requires-date invariants", () => {
    expect(validateFollowUpValues({ date: "2026-10-21", completed: false })).toBeNull();
    expect(validateFollowUpValues({ date: null, completed: false })).toBeNull();
    expect(validateFollowUpValues({ date: "2026-02-29", completed: false })).toBe(
      "Follow-up date must be a real YYYY-MM-DD date.",
    );
    expect(validateFollowUpValues({ date: null, completed: true })).toBe(
      "A completed follow-up requires a date.",
    );
  });
});
