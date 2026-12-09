import { describe, it, expect, vi, beforeEach } from "vitest";
import { getVerifiedUser } from "@/lib/supabase/server";
import { assertSameOrigin } from "@/lib/security/same-origin";

vi.mock("@/lib/security/same-origin", () => ({ assertSameOrigin: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ getVerifiedUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateFollowUpAction } from "./followup-actions";

const mockedAssert = vi.mocked(assertSameOrigin);
const mockedGetUser = vi.mocked(getVerifiedUser);

function formData(entries: Record<string, string>): FormData {
  const fd = new FormData();
  Object.entries(entries).forEach(([key, value]) => fd.set(key, value));
  return fd;
}

describe("updateFollowUpAction (provider mocks, not live integration)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let client: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let updateBuilder: any;

  beforeEach(() => {
    vi.clearAllMocks();
    updateBuilder = {
      eq: vi.fn(() => updateBuilder),
      select: vi.fn().mockResolvedValue({ data: [{ id: "row-1" }], error: null }),
    };
    client = {
      from: vi.fn(() => ({ update: vi.fn(() => updateBuilder) })),
    };
    mockedAssert.mockResolvedValue(undefined);
    mockedGetUser.mockResolvedValue({
      user: { id: "verified-user" } as never,
      client: client as never,
      error: null,
    });
  });

  const payload = () => client.from.mock.results[0].value.update.mock.calls[0][0];

  it("schedules and edits a date while filtering by id and verified owner", async () => {
    const result = await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }),
    );
    expect(result.error).toBeUndefined();
    expect(payload()).toEqual({ follow_up_date: "2026-10-21", follow_up_completed: false });
    expect(updateBuilder.eq.mock.calls[0]).toEqual(["id", "row-1"]);
    expect(updateBuilder.eq.mock.calls[1]).toEqual(["owner_id", "verified-user"]);
  });

  it("clears a date with a false completion", async () => {
    const result = await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "", followUpCompleted: "false" }),
    );
    expect(result.error).toBeUndefined();
    expect(payload()).toEqual({ follow_up_date: null, follow_up_completed: false });
  });

  it("marks done and reopens using strict completion values and date", async () => {
    await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "true" }),
    );
    expect(payload()).toEqual({ follow_up_date: "2026-10-21", follow_up_completed: true });
    vi.clearAllMocks();
    mockedAssert.mockResolvedValue(undefined);
    mockedGetUser.mockResolvedValue({
      user: { id: "verified-user" } as never,
      client: client as never,
      error: null,
    });
    updateBuilder.eq.mockReturnValue(updateBuilder);
    updateBuilder.select.mockResolvedValue({ data: [{ id: "row-1" }], error: null });
    await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }),
    );
    expect(payload()).toEqual({ follow_up_date: "2026-10-21", follow_up_completed: false });
  });

  it("rejects impossible leap dates before touching the provider", async () => {
    for (const date of ["2026-02-29", "2024-02-30", "2026-04-31", "21-10-2026", " 2026-10-21", "2026-10-21 "]) {
      const result = await updateFollowUpAction(
        {},
        formData({ id: "row-1", followUpDate: date, followUpCompleted: "false" }),
      );
      expect(result.error).toBe("Follow-up date must be a real YYYY-MM-DD date.");
    }
    expect(mockedGetUser).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });

  it("rejects file-valued and duplicate date inputs", async () => {
    const fileDate = formData({ id: "row-1", followUpCompleted: "false" });
    fileDate.set("followUpDate", new File(["2026-10-21"], "date.txt"));
    const duplicate = formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" });
    duplicate.append("followUpDate", "2026-10-22");
    for (const input of [fileDate, duplicate]) expect((await updateFollowUpAction({}, input)).error).toBe("Follow-up date must be a real YYYY-MM-DD date.");
    expect(client.from).not.toHaveBeenCalled();
  });

  it("accepts a real leap date", async () => {
    const result = await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "2024-02-29", followUpCompleted: "false" }),
    );
    expect(result.error).toBeUndefined();
    expect(payload().follow_up_date).toBe("2024-02-29");
  });

  it("rejects malformed or missing completion values and completion without a date", async () => {
    for (const value of ["yes", "1", "TRUE", ""]) {
      const result = await updateFollowUpAction(
        {},
        formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: value }),
      );
      expect(result.error).toBe("Completion must be true or false.");
    }
    const missing = await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "2026-10-21" }),
    );
    expect(missing.error).toBe("Completion must be true or false.");
    const completedWithoutDate = await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "", followUpCompleted: "true" }),
    );
    expect(completedWithoutDate.error).toBe("A completed follow-up requires a date.");
    expect(mockedGetUser).not.toHaveBeenCalled();
  });

  it("requires an id", async () => {
    const result = await updateFollowUpAction({}, formData({ followUpDate: "2026-10-21", followUpCompleted: "false" }));
    expect(result.error).toBe("Application id is required.");
  });

  it("blocks origin mismatches before identity verification", async () => {
    mockedAssert.mockRejectedValueOnce(new Error("origin"));
    const result = await updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }));
    expect(result.error).toBe("Invalid request origin.");
    expect(mockedGetUser).not.toHaveBeenCalled();
  });

  it("fails closed when identity verification fails", async () => {
    mockedGetUser.mockResolvedValue({ user: null, client, error: new Error("bad") });
    const result = await updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }));
    expect(result.error).toBe("You must be signed in.");
    expect(client.from).not.toHaveBeenCalled();
  });

  it("never accepts a caller-supplied owner and surfaces generic provider errors", async () => {
    updateBuilder.select.mockResolvedValueOnce({ data: null, error: { message: "raw provider detail" } });
    const result = await updateFollowUpAction(
      {},
      formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false", owner_id: "attacker" }),
    );
    expect(result.error).toBe("Unable to update follow-up.");
    expect(JSON.stringify(result)).not.toContain("raw provider detail");
    expect(payload()).not.toHaveProperty("owner_id");
    expect(updateBuilder.eq.mock.calls[1]).toEqual(["owner_id", "verified-user"]);
  });

  it("treats zero affected rows as a denial", async () => {
    updateBuilder.select.mockResolvedValueOnce({ data: [], error: null });
    const result = await updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }));
    expect(result.error).toBe("Unable to update follow-up.");
  });

  it("maps thrown identity verification to a fixed error", async () => {
    mockedGetUser.mockRejectedValueOnce(new Error("private auth failure"));
    await expect(updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }))).resolves.toEqual({ error: "You must be signed in." });
    expect(client.from).not.toHaveBeenCalled();
  });

  it("rejects padded or duplicate completion values instead of silently normalizing them", async () => {
    for (const value of [" true ", "false "]) {
      const result = await updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: value }));
      expect(result.error).toBe("Completion must be true or false.");
    }
    const duplicate = formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" });
    duplicate.append("followUpCompleted", "true");
    expect((await updateFollowUpAction({}, duplicate)).error).toBe("Completion must be true or false.");
    expect(client.from).not.toHaveBeenCalled();
  });

  it("requires exactly the requested returned affected row", async () => {
    updateBuilder.select.mockResolvedValueOnce({ data: [{ id: "wrong-row" }], error: null });
    expect((await updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }))).error).toBe("Unable to update follow-up.");
  });

  it("maps thrown provider failures to the fixed generic error", async () => {
    client.from.mockImplementationOnce(() => {
      throw new Error("network secret");
    });
    const result = await updateFollowUpAction({}, formData({ id: "row-1", followUpDate: "2026-10-21", followUpCompleted: "false" }));
    expect(result.error).toBe("Unable to update follow-up.");
    expect(JSON.stringify(result)).not.toContain("network secret");
  });
});
