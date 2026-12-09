import { describe, it, expect } from "vitest";
import { loadWorkspaceApplications } from "./followups-query";
import { buildWorkspaceSnapshot } from "./workspace-snapshot";

const legacyRow = {
  id: "row-1",
  company: "Fictional Aurora",
  role: "Designer",
  stage: "saved",
  notes: "Moon team",
  posting_url: null,
  applied_date: null,
};

function clientWith(results: Array<{ data?: unknown[] | null; error?: unknown; count?: number | null }>) {
  const order = vi.fn();
  results.forEach((result) => order.mockResolvedValueOnce(result));
  const select = vi.fn((columns: string) => {
    void columns;
    return { order };
  });
  const from = vi.fn(() => ({ select }));
  return { from, select, order };
}

import { vi } from "vitest";

describe("workspace follow-up capability query", () => {
  it("uses the explicit old+new field query first", async () => {
    const client = clientWith([{ data: [{ ...legacyRow, follow_up_date: "2026-10-21", follow_up_completed: false }] }]);
    const result = await loadWorkspaceApplications(client);
    expect(result.error).toBeNull();
    expect(result.followUpsAvailable).toBe(true);
    expect(client.select).toHaveBeenCalledTimes(1);
    expect(client.select.mock.calls[0][0]).toContain("follow_up_date");
    expect(client.select.mock.calls[0][0]).toContain("follow_up_completed");
  });

  it("falls back to the old query only for a missing-column error naming new columns", async () => {
    const client = clientWith([
      { error: { code: "42703", message: 'column "follow_up_date" does not exist' } },
      { data: [legacyRow] },
    ]);
    const result = await loadWorkspaceApplications(client);
    expect(result.error).toBeNull();
    expect(result.followUpsAvailable).toBe(false);
    expect(result.applications).toEqual([
      { ...legacyRow, follow_up_date: null, follow_up_completed: false },
    ]);
    expect(result.notice).toContain("unavailable");
    expect(client.select.mock.calls[1][0]).not.toContain("follow_up_date");
  });

  it("falls back for a schema-cache error naming a new column", async () => {
    const client = clientWith([
      { error: { code: "PGRST204", message: "Could not find the 'follow_up_completed' column in the schema cache" } },
      { data: [legacyRow] },
    ]);
    const result = await loadWorkspaceApplications(client);
    expect(result.followUpsAvailable).toBe(false);
    expect(result.applications?.[0].follow_up_completed).toBe(false);
  });

  it("does not fall back for unrelated 42703 or bare provider codes", async () => {
    for (const error of [
      { code: "42703", message: 'column "company" does not exist' },
      { code: "42703" },
      { code: "PGRST204" },
    ]) {
      const client = clientWith([{ error }]);
      const result = await loadWorkspaceApplications(client);
      expect(result.error).toBe("Unable to load applications right now.");
      expect(result.applications).toBeNull();
      expect(client.select).toHaveBeenCalledTimes(1);
    }
  });

  it("renders a real error instead of empty success when fallback also fails", async () => {
    const client = clientWith([
      { error: { code: "42703", message: 'column "follow_up_date" does not exist' } },
      { error: { code: "42501", message: "permission denied" } },
    ]);
    const result = await loadWorkspaceApplications(client);
    expect(result.error).toBe("Unable to load applications right now.");
    expect(result.applications).toBeNull();
  });

  it("keeps thrown query failures as a fixed error without legacy retry", async () => {
    const client = clientWith([]);
    client.order.mockRejectedValueOnce(new Error("private provider details"));
    await expect(loadWorkspaceApplications(client)).resolves.toMatchObject({ applications: null, error: "Unable to load applications right now." });
    expect(client.select).toHaveBeenCalledTimes(1);
  });

  it("never turns null primary or fallback data into an empty success", async () => {
    for (const results of [
      [{ data: null }],
      [{ error: { code: "42703", message: 'column "follow_up_date" does not exist' } }, { data: null }],
    ]) {
      const result = await loadWorkspaceApplications(clientWith(results));
      expect(result).toMatchObject({ applications: null, error: "Unable to load applications right now." });
    }
  });

  it("treats an empty primary result as success, not an error", async () => {
    const client = clientWith([{ data: [] }]);
    const result = await loadWorkspaceApplications(client);
    expect(result).toMatchObject({ applications: [], followUpsAvailable: true, error: null });
  });

  it("requests an exact count and marks a matching owner-visible result complete", async () => {
    const row = { ...legacyRow, follow_up_date: null, follow_up_completed: false };
    const order = vi.fn().mockResolvedValue({ data: [row], error: null, count: 1 });
    const select = vi.fn(() => ({ order }));
    const client = { from: vi.fn(() => ({ select })) };
    const result = await loadWorkspaceApplications(client);
    expect(select).toHaveBeenCalledWith(expect.any(String), { count: "exact" });
    expect(result).toMatchObject({ totalCount: 1, complete: true, applications: [row], error: null });
  });

  it("keeps rows usable but marks missing, invalid, or mismatched exact counts incomplete", async () => {
    const row = { ...legacyRow, follow_up_date: null, follow_up_completed: false };
    for (const count of [undefined, null, -1, 1.5, 5]) {
      const result = await loadWorkspaceApplications(clientWith([{ data: [row], error: null, count }]));
      expect(result).toMatchObject({
        applications: [row],
        error: null,
        totalCount: count === 5 ? 5 : null,
        complete: false,
      });
    }
  });

  it("preserves invalid follow-up metadata for the snapshot while retaining existing form defaults", async () => {
    for (const invalid of [
      { follow_up_date: "2026-10-21", follow_up_completed: null },
      { follow_up_date: "2026-10-21", follow_up_completed: undefined },
      { follow_up_date: null, follow_up_completed: "yes" },
      { follow_up_date: 123, follow_up_completed: false },
    ]) {
      const result = await loadWorkspaceApplications(clientWith([{ data: [{ ...legacyRow, ...invalid }], count: 1 }]));
      expect(result.error).toBeNull();
      expect(result.applications?.[0]).toMatchObject({ follow_up_completed: false, snapshotFollowUpInvalid: true });
      const snapshot = buildWorkspaceSnapshot({
        rows: result.applications ?? [], totalCount: result.totalCount, complete: result.complete,
        asOf: new Date("2026-10-21T15:00:00Z"), followUpsAvailable: result.followUpsAvailable,
      });
      expect(snapshot).toMatchObject({ followUps: { available: true, invalid: 1, unscheduled: 0, overdue: 0, today: 0 } });
    }
  });

  it("requires the legacy fallback result to carry its own exact count", async () => {
    const result = await loadWorkspaceApplications(clientWith([
      { error: { code: "42703", message: 'column "follow_up_date" does not exist' } },
      { data: [legacyRow], count: 1 },
    ]));
    expect(result).toMatchObject({
      error: null,
      followUpsAvailable: false,
      totalCount: 1,
      complete: true,
    });
    expect(result.applications).toEqual([
      { ...legacyRow, follow_up_date: null, follow_up_completed: false },
    ]);
  });
});
