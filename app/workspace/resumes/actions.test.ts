import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { getVerifiedUser } from "@/lib/supabase/server";
import { RESUME_REFERENCE_INVALID_INPUT } from "@/lib/resume-references";

vi.mock("@/lib/security/same-origin", () => ({ assertSameOrigin: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ getVerifiedUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  createResumeReferenceAction,
  deleteResumeReferenceAction,
} from "./actions";

const mockedAssert = vi.mocked(assertSameOrigin);
const mockedGetUser = vi.mocked(getVerifiedUser);
const mockedRevalidate = vi.mocked(revalidatePath);

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const REFERENCE_ID = "22222222-2222-4222-8222-222222222222";
const CREATED_ID = "33333333-3333-4333-8333-333333333333";
const APPLICATION_ID = "44444444-4444-4444-8444-444444444444";
const FOREIGN_APPLICATION_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_ID = "77777777-7777-4777-8777-777777777777";
const MIXED_HASH = "aB".repeat(32);

type QueryResult = { data?: unknown; error?: unknown };

function formData(entries: Record<string, string>): FormData {
  const fd = new FormData();
  Object.entries(entries).forEach(([key, value]) => fd.set(key, value));
  return fd;
}

function withDuplicate(
  entries: Record<string, string>,
  key: string,
  value: string,
): FormData {
  const fd = formData(entries);
  fd.append(key, value);
  return fd;
}

function withFile(entries: Record<string, string>, key: string): FormData {
  const fd = formData(entries);
  fd.set(key, new File(["fictional"], "value.txt"));
  return fd;
}

const baseEntries: Record<string, string> = {
  applicationId: APPLICATION_ID,
  versionKey: "Release-2026.v1:Final",
  sourceSha256: MIXED_HASH,
  rationale: "  Reviewed packaging  ",
};

function resumeReferenceClient(
  options: {
    insert?: QueryResult;
    remove?: QueryResult;
    application?: QueryResult;
  } = {},
) {
  const insertSelect = vi
    .fn()
    .mockResolvedValue(
      options.insert ?? { data: [{ id: CREATED_ID }], error: null },
    );
  const insert = vi.fn((payload: Record<string, unknown>) => {
    void payload;
    return { select: insertSelect };
  });

  const deleteSelect = vi
    .fn()
    .mockResolvedValue(
      options.remove ?? { data: [{ id: REFERENCE_ID }], error: null },
    );
  const deleteOwner = vi.fn((column: string, value: unknown) => {
    void column;
    void value;
    return { select: deleteSelect };
  });
  const deleteId = vi.fn((column: string, value: unknown) => {
    void column;
    void value;
    return { eq: deleteOwner };
  });
  const remove = vi.fn(() => ({ eq: deleteId }));

  const applicationMaybeSingle = vi
    .fn()
    .mockResolvedValue(
      options.application ?? { data: { id: APPLICATION_ID }, error: null },
    );
  const applicationOwner = vi.fn((column: string, value: unknown) => {
    void column;
    void value;
    return { maybeSingle: applicationMaybeSingle };
  });
  const applicationId = vi.fn((column: string, value: unknown) => {
    void column;
    void value;
    return { eq: applicationOwner };
  });
  const applicationSelect = vi.fn((columns: string) => {
    void columns;
    return { eq: applicationId };
  });

  const resumeReferences = { insert, delete: remove };
  const from = vi.fn((table: string) => {
    if (table === "applications") return { select: applicationSelect };
    if (table === "resume_references") return resumeReferences;
    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    from,
    insert,
    insertSelect,
    remove,
    deleteId,
    deleteOwner,
    deleteSelect,
    applicationSelect,
    applicationId,
    applicationOwner,
    applicationMaybeSingle,
  };
}

let client: ReturnType<typeof resumeReferenceClient>;

function activateClient(
  options: Parameters<typeof resumeReferenceClient>[0] = {},
): ReturnType<typeof resumeReferenceClient> {
  const next = resumeReferenceClient(options);
  client = next;
  mockedGetUser.mockResolvedValue({
    user: { id: OWNER_ID } as never,
    client: next as never,
    error: null,
  });
  return next;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedAssert.mockResolvedValue(undefined);
  activateClient();
});

describe("resume reference server actions (provider mocks, not live integration)", () => {
  it("creates a reference owned by the verified user and preserves literal metadata", async () => {
    const result = await createResumeReferenceAction(
      {},
      formData({ ...baseEntries, owner_id: "attacker" }),
    );

    expect(result.error).toBeUndefined();
    expect(typeof result.message).toBe("string");
    expect(result.message?.length).toBeGreaterThan(0);
    expect(client.applicationId).toHaveBeenCalledWith("id", APPLICATION_ID);
    expect(client.applicationOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
    expect(client.applicationMaybeSingle).toHaveBeenCalledTimes(1);
    expect(client.insert).toHaveBeenCalledWith({
      owner_id: OWNER_ID,
      application_id: APPLICATION_ID,
      version_key: "Release-2026.v1:Final",
      source_sha256: MIXED_HASH,
      rationale: "Reviewed packaging",
    });
    const payload = client.insert.mock.calls[0][0];
    expect(payload.owner_id).toBe(OWNER_ID);
    expect(payload).not.toHaveProperty("applied_date");
    expect(payload).not.toHaveProperty("stage");
    expect(Object.keys(payload).sort()).toEqual([
      "application_id",
      "owner_id",
      "rationale",
      "source_sha256",
      "version_key",
    ]);
    expect(client.insertSelect).toHaveBeenCalledWith("id");
    expect(mockedRevalidate).toHaveBeenCalledWith("/workspace/resumes");
  });

  it("normalizes blank optional hash and rationale without inventing metadata", async () => {
    const omitted = await createResumeReferenceAction(
      {},
      formData({ applicationId: APPLICATION_ID, versionKey: "v1" }),
    );
    expect(omitted.error).toBeUndefined();
    expect(client.insert).toHaveBeenCalledWith({
      owner_id: OWNER_ID,
      application_id: APPLICATION_ID,
      version_key: "v1",
      source_sha256: null,
      rationale: "",
    });

    const blankProbe = activateClient();
    const blank = await createResumeReferenceAction(
      {},
      formData({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        sourceSha256: "   ",
        rationale: "   ",
      }),
    );
    expect(blank.error).toBeUndefined();
    expect(blankProbe.insert).toHaveBeenCalledWith({
      owner_id: OWNER_ID,
      application_id: APPLICATION_ID,
      version_key: "v1",
      source_sha256: null,
      rationale: "",
    });
  });

  it("accepts every documented limit exactly at its boundary", async () => {
    const versionKey = "a".repeat(120);
    const sourceSha256 = MIXED_HASH;
    const rationale = "r".repeat(2000);
    const result = await createResumeReferenceAction(
      {},
      formData({
        applicationId: APPLICATION_ID,
        versionKey,
        sourceSha256,
        rationale,
      }),
    );

    expect(result.error).toBeUndefined();
    const payload = client.insert.mock.calls[0][0];
    expect(payload.version_key).toBe(versionKey);
    expect(String(payload.source_sha256)).toHaveLength(64);
    expect(payload.rationale).toBe(rationale);
  });

  it("rejects invalid application, key, hash, and rationale values before any provider access", async () => {
    const cases: Array<[string, Record<string, string>]> = [
      ["missing application", { applicationId: "", versionKey: "v1" }],
      ["malformed application", { applicationId: "not-a-uuid", versionKey: "v1" }],
      ["missing key", { applicationId: APPLICATION_ID, versionKey: "" }],
      ["blank key", { applicationId: APPLICATION_ID, versionKey: "   " }],
      ["padded key", { applicationId: APPLICATION_ID, versionKey: " v1 " }],
      ["long key", { applicationId: APPLICATION_ID, versionKey: "a".repeat(121) }],
      [
        "path key",
        { applicationId: APPLICATION_ID, versionKey: "../resume.pdf" },
      ],
      [
        "absolute path key",
        { applicationId: APPLICATION_ID, versionKey: "/tmp/resume.pdf" },
      ],
      [
        "url key",
        {
          applicationId: APPLICATION_ID,
          versionKey: "https://example.com/resume",
        },
      ],
      [
        "short hash",
        {
          applicationId: APPLICATION_ID,
          versionKey: "v1",
          sourceSha256: "a".repeat(63),
        },
      ],
      [
        "non-hex hash",
        {
          applicationId: APPLICATION_ID,
          versionKey: "v1",
          sourceSha256: "g".repeat(64),
        },
      ],
      [
        "long rationale",
        {
          applicationId: APPLICATION_ID,
          versionKey: "v1",
          rationale: "r".repeat(2001),
        },
      ],
    ];

    for (const [label, entries] of cases) {
      const probe = activateClient();
      const result = await createResumeReferenceAction({}, formData(entries));
      expect(result.error, label).toBeTruthy();
      expect(probe.applicationSelect, label).not.toHaveBeenCalled();
      expect(probe.insert, label).not.toHaveBeenCalled();
    }
  });

  it("rejects duplicate and File-backed form values before any write", async () => {
    for (const key of [
      "applicationId",
      "versionKey",
      "sourceSha256",
      "rationale",
    ]) {
      const duplicateProbe = activateClient();
      const duplicate = await createResumeReferenceAction(
        {},
        withDuplicate(baseEntries, key, baseEntries[key] ?? "value"),
      );
      expect(duplicate.error, `duplicate ${key}`).toBe(
        RESUME_REFERENCE_INVALID_INPUT,
      );
      expect(duplicateProbe.applicationSelect, `duplicate ${key}`).not.toHaveBeenCalled();
      expect(duplicateProbe.insert, `duplicate ${key}`).not.toHaveBeenCalled();

      const fileProbe = activateClient();
      const file = await createResumeReferenceAction(
        {},
        withFile(baseEntries, key),
      );
      expect(file.error, `file ${key}`).toBe(RESUME_REFERENCE_INVALID_INPUT);
      expect(fileProbe.applicationSelect, `file ${key}`).not.toHaveBeenCalled();
      expect(fileProbe.insert, `file ${key}`).not.toHaveBeenCalled();
    }

    expect(mockedRevalidate).not.toHaveBeenCalled();
  });

  it("requires an exact owned application and treats foreign and missing links equally", async () => {
    const messages: Array<string | undefined> = [];

    for (const applicationResult of [
      { data: null, error: null },
      { data: { id: OTHER_ID }, error: null },
      { data: null, error: { message: "raw provider detail" } },
    ]) {
      const probe = activateClient({ application: applicationResult });
      const result = await createResumeReferenceAction(
        {},
        formData({ ...baseEntries, applicationId: FOREIGN_APPLICATION_ID }),
      );
      expect(result.error).toBeTruthy();
      expect(JSON.stringify(result)).not.toContain("raw provider detail");
      expect(probe.insert).not.toHaveBeenCalled();
      expect(probe.applicationId).toHaveBeenCalledWith(
        "id",
        FOREIGN_APPLICATION_ID,
      );
      expect(probe.applicationOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
      messages.push(result.error);
    }

    expect(new Set(messages).size).toBe(1);
    expect(messages[0]).toBeTruthy();
  });

  it("blocks origin mismatches before identity verification or provider access", async () => {
    mockedAssert.mockRejectedValueOnce(new Error("origin"));

    const result = await createResumeReferenceAction({}, formData(baseEntries));

    expect(result.error).toBe("Invalid request origin.");
    expect(mockedGetUser).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });

  it("fails closed when verified identity is unavailable or throws", async () => {
    mockedGetUser.mockResolvedValueOnce({
      user: null,
      client: client as never,
      error: new Error("bad session"),
    });
    expect(
      (await createResumeReferenceAction({}, formData(baseEntries))).error,
    ).toBe("You must be signed in.");
    expect(client.from).not.toHaveBeenCalled();

    mockedGetUser.mockRejectedValueOnce(new Error("private auth failure"));
    await expect(
      createResumeReferenceAction({}, formData(baseEntries)),
    ).resolves.toEqual({ error: "You must be signed in." });
    expect(client.from).not.toHaveBeenCalled();
  });

  it("requires exactly one valid created UUID and hides provider details", async () => {
    const failures: QueryResult[] = [
      { data: [] },
      { data: [{ id: CREATED_ID }, { id: CREATED_ID }] },
      { data: [{ id: "not-a-uuid" }] },
      { data: [{ id: null }] },
      { data: null },
      { data: [{ id: CREATED_ID }], error: { message: "raw provider detail" } },
    ];
    const messages = new Set<string>();

    for (const failure of failures) {
      const probe = activateClient({ insert: failure });
      const result = await createResumeReferenceAction(
        {},
        formData(baseEntries),
      );
      expect(result.error).toBeTruthy();
      expect(JSON.stringify(result)).not.toContain("raw provider detail");
      expect(probe.insert).toHaveBeenCalledTimes(1);
      messages.add(String(result.error));
    }

    expect(messages.size).toBe(1);

    const thrownProbe = activateClient();
    thrownProbe.insert.mockImplementationOnce(() => {
      throw new Error("network secret");
    });
    const thrown = await createResumeReferenceAction({}, formData(baseEntries));
    expect(thrown.error).toBeTruthy();
    expect(JSON.stringify(thrown)).not.toContain("network secret");
    expect(mockedRevalidate).not.toHaveBeenCalled();
  });

  it("deletes only the exact owned reference and ignores a supplied owner_id", async () => {
    const result = await deleteResumeReferenceAction(
      formData({ id: REFERENCE_ID, owner_id: "attacker" }),
    );

    expect(result.error).toBeUndefined();
    expect(typeof result.message).toBe("string");
    expect(result.message?.length).toBeGreaterThan(0);
    expect(client.deleteId).toHaveBeenCalledWith("id", REFERENCE_ID);
    expect(client.deleteOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
    expect(client.deleteSelect).toHaveBeenCalledWith("id");
    expect(mockedRevalidate).toHaveBeenCalledWith("/workspace/resumes");
  });

  it("rejects missing, malformed, duplicate, or File-backed delete ids before any write", async () => {
    const missing = await deleteResumeReferenceAction(formData({}));
    expect(missing.error).toBeTruthy();
    expect(client.remove).not.toHaveBeenCalled();

    for (const id of ["not-a-uuid", `${REFERENCE_ID}x`, ` ${REFERENCE_ID}`, `${REFERENCE_ID} `, `${REFERENCE_ID}\n`]) {
      const probe = activateClient();
      const result = await deleteResumeReferenceAction(formData({ id }));
      expect(result.error, id).toBe(RESUME_REFERENCE_INVALID_INPUT);
      expect(probe.remove, id).not.toHaveBeenCalled();
    }

    const duplicateProbe = activateClient();
    const duplicate = await deleteResumeReferenceAction(
      withDuplicate({ id: REFERENCE_ID }, "id", REFERENCE_ID),
    );
    expect(duplicate.error).toBe(RESUME_REFERENCE_INVALID_INPUT);
    expect(duplicateProbe.remove).not.toHaveBeenCalled();

    const fileProbe = activateClient();
    const file = await deleteResumeReferenceAction(
      withFile({ id: REFERENCE_ID }, "id"),
    );
    expect(file.error).toBe(RESUME_REFERENCE_INVALID_INPUT);
    expect(fileProbe.remove).not.toHaveBeenCalled();
    expect(mockedRevalidate).not.toHaveBeenCalled();
  });

  it("treats zero, multiple, invalid, or failed delete rows as denial", async () => {
    const failures: QueryResult[] = [
      { data: [] },
      { data: [{ id: OTHER_ID }] },
      { data: [{ id: REFERENCE_ID }, { id: REFERENCE_ID }] },
      { data: [{ id: null }] },
      { data: null },
      { data: [{ id: REFERENCE_ID }], error: { message: "raw provider detail" } },
    ];
    const messages = new Set<string>();

    for (const failure of failures) {
      const probe = activateClient({ remove: failure });
      const result = await deleteResumeReferenceAction(
        formData({ id: REFERENCE_ID }),
      );
      expect(result.error).toBeTruthy();
      expect(JSON.stringify(result)).not.toContain("raw provider detail");
      expect(probe.remove).toHaveBeenCalledTimes(1);
      messages.add(String(result.error));
    }

    expect(messages.size).toBe(1);

    const thrownProbe = activateClient();
    thrownProbe.remove.mockImplementationOnce(() => {
      throw new Error("network secret");
    });
    const thrown = await deleteResumeReferenceAction(
      formData({ id: REFERENCE_ID }),
    );
    expect(thrown.error).toBeTruthy();
    expect(JSON.stringify(thrown)).not.toContain("network secret");
    expect(mockedRevalidate).not.toHaveBeenCalled();
  });

  it.each([
    [
      "create",
      () => createResumeReferenceAction({}, formData(baseEntries)),
    ],
    [
      "delete",
      () => deleteResumeReferenceAction(formData({ id: REFERENCE_ID })),
    ],
  ])(
    "blocks %s on an origin mismatch before auth or provider access",
    async (_label, invoke) => {
      mockedAssert.mockRejectedValueOnce(new Error("origin"));

      const result = await invoke();

      expect(result.error).toBe("Invalid request origin.");
      expect(mockedGetUser).not.toHaveBeenCalled();
      expect(client.from).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "create",
      () => createResumeReferenceAction({}, formData(baseEntries)),
    ],
    [
      "delete",
      () => deleteResumeReferenceAction(formData({ id: REFERENCE_ID })),
    ],
  ])(
    "fails %s closed when identity verification is unavailable",
    async (_label, invoke) => {
      mockedGetUser.mockResolvedValueOnce({
        user: null,
        client: client as never,
        error: new Error("bad session"),
      });

      const result = await invoke();

      expect(result.error).toBe("You must be signed in.");
      expect(client.from).not.toHaveBeenCalled();
    },
  );

  it("revalidates only the resumes workspace after successful mutations", async () => {
    await createResumeReferenceAction({}, formData(baseEntries));
    await deleteResumeReferenceAction(formData({ id: REFERENCE_ID }));

    expect(mockedRevalidate).toHaveBeenCalledTimes(2);
    expect(mockedRevalidate).toHaveBeenNthCalledWith(1, "/workspace/resumes");
    expect(mockedRevalidate).toHaveBeenNthCalledWith(2, "/workspace/resumes");
    expect(mockedRevalidate).not.toHaveBeenCalledWith("/workspace/contacts");
    expect(mockedRevalidate).not.toHaveBeenCalledWith("/workspace");
  });
});
