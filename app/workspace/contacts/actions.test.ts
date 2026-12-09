import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { getVerifiedUser } from "@/lib/supabase/server";
import { CONTACT_INVALID_INPUT } from "@/lib/contacts";

vi.mock("@/lib/security/same-origin", () => ({ assertSameOrigin: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ getVerifiedUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  createContactAction,
  deleteContactAction,
  updateContactAction,
} from "./actions";

const mockedAssert = vi.mocked(assertSameOrigin);
const mockedGetUser = vi.mocked(getVerifiedUser);
const mockedRevalidate = vi.mocked(revalidatePath);

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const CONTACT_ID = "22222222-2222-4222-8222-222222222222";
const CREATED_ID = "33333333-3333-4333-8333-333333333333";
const APPLICATION_ID = "44444444-4444-4444-8444-444444444444";
const FOREIGN_APPLICATION_ID = "55555555-5555-4555-8555-555555555555";
const MISSING_APPLICATION_ID = "66666666-6666-4666-8666-666666666666";
const OTHER_ID = "77777777-7777-4777-8777-777777777777";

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
  name: "  Ada Lovelace  ",
  company: "  Analytical Engines  ",
  email: " ada@example.com ",
  notes: "  Met at conference  ",
  applicationId: APPLICATION_ID,
};

function contactClient(
  options: {
    insert?: QueryResult;
    update?: QueryResult;
    remove?: QueryResult;
    application?: QueryResult;
  } = {},
) {
  const insertSelect = vi
    .fn()
    .mockResolvedValue(options.insert ?? { data: [{ id: CREATED_ID }], error: null });
  const insert = vi.fn((payload: Record<string, unknown>) => {
    void payload;
    return { select: insertSelect };
  });

  const updateSelect = vi
    .fn()
    .mockResolvedValue(options.update ?? { data: [{ id: CONTACT_ID }], error: null });
  const updateOwner = vi.fn((column: string, value: unknown) => {
    void column;
    void value;
    return { select: updateSelect };
  });
  const updateId = vi.fn((column: string, value: unknown) => {
    void column;
    void value;
    return { eq: updateOwner };
  });
  const update = vi.fn((payload: Record<string, unknown>) => {
    void payload;
    return { eq: updateId };
  });

  const deleteSelect = vi
    .fn()
    .mockResolvedValue(options.remove ?? { data: [{ id: CONTACT_ID }], error: null });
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

  const contacts = { insert, update, delete: remove };
  const from = vi.fn((table: string) => {
    if (table === "applications") return { select: applicationSelect };
    if (table === "contacts") return contacts;
    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    from,
    insert,
    insertSelect,
    update,
    updateId,
    updateOwner,
    updateSelect,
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

let client: ReturnType<typeof contactClient>;

function activateClient(
  options: Parameters<typeof contactClient>[0] = {},
): ReturnType<typeof contactClient> {
  const next = contactClient(options);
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

describe("contact server actions (provider mocks, not live integration)", () => {
  it("rejects malformed contact UUIDs before update, delete, or link lookup", async () => {
    for (const id of ["not-a-uuid", "22222222-2222-4222-8222-22222222222z", "1".repeat(2000)]) {
      const updateProbe = activateClient();
      expect(await updateContactAction({}, formData({ ...baseEntries, id }))).toEqual({ error: CONTACT_INVALID_INPUT });
      expect(updateProbe.from).not.toHaveBeenCalled();
      const deleteProbe = activateClient();
      expect(await deleteContactAction(formData({ id }))).toEqual({ error: CONTACT_INVALID_INPUT });
      expect(deleteProbe.from).not.toHaveBeenCalled();
    }
  });
  it("creates a trimmed contact owned by the verified user and ignores a supplied owner_id", async () => {
    const result = await createContactAction(
      {},
      formData({ ...baseEntries, owner_id: "attacker" }),
    );

    expect(result).toEqual({ message: "Contact created." });
    expect(client.insert).toHaveBeenCalledWith({
      owner_id: OWNER_ID,
      name: "Ada Lovelace",
      company: "Analytical Engines",
      email: "ada@example.com",
      notes: "Met at conference",
      application_id: APPLICATION_ID,
    });
    expect(client.insert.mock.calls[0][0]).not.toHaveProperty("owner_id", "attacker");
    expect(client.insertSelect).toHaveBeenCalledWith("id");
    expect(client.applicationId).toHaveBeenCalledWith("id", APPLICATION_ID);
    expect(client.applicationOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
    expect(client.applicationMaybeSingle).toHaveBeenCalledTimes(1);
    expect(mockedRevalidate).toHaveBeenCalledWith("/workspace/contacts");
  });

  it("creates a contact with optional fields as nulls and empty notes", async () => {
    const result = await createContactAction({}, formData({ name: "Ada" }));

    expect(result).toEqual({ message: "Contact created." });
    expect(client.applicationSelect).not.toHaveBeenCalled();
    expect(client.insert).toHaveBeenCalledWith({
      owner_id: OWNER_ID,
      name: "Ada",
      company: null,
      email: null,
      notes: "",
      application_id: null,
    });
  });

  it("accepts every documented limit exactly at its boundary", async () => {
    const result = await createContactAction(
      {},
      formData({
        name: "a".repeat(200),
        company: "c".repeat(200),
        email: `${"a".repeat(308)}@example.com`,
        notes: "n".repeat(5000),
        applicationId: APPLICATION_ID,
      }),
    );

    expect(result).toEqual({ message: "Contact created." });
    const payload = client.insert.mock.calls[0][0];
    expect(String(payload.name)).toHaveLength(200);
    expect(String(payload.company)).toHaveLength(200);
    expect(String(payload.email)).toHaveLength(320);
    expect(String(payload.notes)).toHaveLength(5000);
  });

  it("rejects invalid name, lengths, email, and UUID before touching the provider", async () => {
    const cases: Array<[string, Record<string, string>, string]> = [
      ["empty name", { name: "   " }, "Name is required."],
      ["long name", { name: "a".repeat(201) }, "Name must be 200 characters or fewer."],
      [
        "long company",
        { name: "Ada", company: "c".repeat(201) },
        "Company must be 200 characters or fewer.",
      ],
      [
        "invalid email",
        { name: "Ada", email: "not-an-email" },
        "Email must be a valid email address.",
      ],
      [
        "long email",
        { name: "Ada", email: `${"a".repeat(309)}@example.com` },
        "Email must be 320 characters or fewer.",
      ],
      [
        "long notes",
        { name: "Ada", notes: "n".repeat(5001) },
        "Notes must be 5000 characters or fewer.",
      ],
      [
        "invalid application id",
        { name: "Ada", applicationId: "not-a-uuid" },
        "Application must be a valid UUID.",
      ],
    ];

    for (const [label, entries, expected] of cases) {
      const probe = activateClient();
      const result = await createContactAction({}, formData(entries));
      expect(result.error, label).toBe(expected);
      expect(probe.insert, label).not.toHaveBeenCalled();
      expect(probe.applicationSelect, label).not.toHaveBeenCalled();
    }
  });

  it("rejects duplicate and File-backed form values before any write", async () => {
    for (const key of ["name", "company", "email", "notes", "applicationId"]) {
      const duplicateProbe = activateClient();
      const duplicate = await createContactAction(
        {},
        withDuplicate(baseEntries, key, baseEntries[key] ?? "value"),
      );
      expect(duplicate.error, `duplicate ${key}`).toBe(CONTACT_INVALID_INPUT);
      expect(duplicateProbe.insert, `duplicate ${key}`).not.toHaveBeenCalled();
      expect(duplicateProbe.applicationSelect, `duplicate ${key}`).not.toHaveBeenCalled();

      const fileProbe = activateClient();
      const file = await createContactAction({}, withFile(baseEntries, key));
      expect(file.error, `file ${key}`).toBe(CONTACT_INVALID_INPUT);
      expect(fileProbe.insert, `file ${key}`).not.toHaveBeenCalled();
      expect(fileProbe.applicationSelect, `file ${key}`).not.toHaveBeenCalled();
    }
  });

  it("blocks origin mismatches before identity verification or provider access", async () => {
    mockedAssert.mockRejectedValueOnce(new Error("origin"));

    const result = await createContactAction({}, formData(baseEntries));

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
    expect((await createContactAction({}, formData(baseEntries))).error).toBe(
      "You must be signed in.",
    );
    expect(client.from).not.toHaveBeenCalled();

    mockedGetUser.mockRejectedValueOnce(new Error("private auth failure"));
    await expect(createContactAction({}, formData(baseEntries))).resolves.toEqual({
      error: "You must be signed in.",
    });
    expect(client.from).not.toHaveBeenCalled();
  });

  it("requires exactly one valid created id and hides provider details", async () => {
    const failures: QueryResult[] = [
      { data: [] },
      { data: [{ id: CREATED_ID }, { id: CREATED_ID }] },
      { data: [{ id: "not-a-uuid" }] },
      { data: null },
      { data: [{ id: CREATED_ID }], error: { message: "raw provider detail" } },
    ];

    for (const failure of failures) {
      const probe = activateClient({ insert: failure });
      const result = await createContactAction({}, formData(baseEntries));
      expect(result.error).toBe("Unable to save contact.");
      expect(JSON.stringify(result)).not.toContain("raw provider detail");
      expect(probe.insert).toHaveBeenCalledTimes(1);
    }

    const thrownProbe = activateClient();
    thrownProbe.insert.mockImplementationOnce(() => {
      throw new Error("network secret");
    });
    const thrown = await createContactAction({}, formData(baseEntries));
    expect(thrown.error).toBe("Unable to save contact.");
    expect(JSON.stringify(thrown)).not.toContain("network secret");
  });

  it("requires an owned application and treats foreign and nonexistent links equally", async () => {
    const messages: Array<string | undefined> = [];
    for (const applicationId of [FOREIGN_APPLICATION_ID, MISSING_APPLICATION_ID]) {
      const probe = activateClient({ application: { data: null, error: null } });
      const result = await createContactAction(
        {},
        formData({ ...baseEntries, applicationId }),
      );
      expect(result.error).toBe("Selected application was not found.");
      expect(probe.insert).not.toHaveBeenCalled();
      expect(probe.applicationId).toHaveBeenCalledWith("id", applicationId);
      messages.push(result.error);
    }
    expect(new Set(messages).size).toBe(1);
  });

  it("updates the exact owned contact and can clear or set an owned application link", async () => {
    const result = await updateContactAction(
      {},
      formData({ ...baseEntries, id: ` ${CONTACT_ID} `, owner_id: "attacker" }),
    );

    expect(result).toEqual({ message: "Contact updated." });
    expect(client.update).toHaveBeenCalledWith({
      name: "Ada Lovelace",
      company: "Analytical Engines",
      email: "ada@example.com",
      notes: "Met at conference",
      application_id: APPLICATION_ID,
    });
    expect(client.update.mock.calls[0][0]).not.toHaveProperty("owner_id");
    expect(client.updateId).toHaveBeenCalledWith("id", CONTACT_ID);
    expect(client.updateOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
    expect(client.updateSelect).toHaveBeenCalledWith("id");
    expect(client.applicationId).toHaveBeenCalledWith("id", APPLICATION_ID);
    expect(client.applicationOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
    expect(mockedRevalidate).toHaveBeenCalledWith("/workspace/contacts");

    const clearProbe = activateClient();
    const cleared = await updateContactAction(
      {},
      formData({ id: CONTACT_ID, name: "Ada", applicationId: "" }),
    );
    expect(cleared).toEqual({ message: "Contact updated." });
    expect(clearProbe.applicationSelect).not.toHaveBeenCalled();
    expect(clearProbe.update.mock.calls[0][0]).toMatchObject({ application_id: null });
  });

  it("rejects update without an id, invalid values, duplicates, files, or a foreign link", async () => {
    const missingId = await updateContactAction({}, formData(baseEntries));
    expect(missingId.error).toBe("Contact id is required.");
    expect(client.update).not.toHaveBeenCalled();

    const invalidCases: Array<[string, FormData, string]> = [
      [
        "empty name",
        formData({ ...baseEntries, id: CONTACT_ID, name: " " }),
        "Name is required.",
      ],
      [
        "duplicate name",
        withDuplicate({ ...baseEntries, id: CONTACT_ID }, "name", "Ada"),
        CONTACT_INVALID_INPUT,
      ],
      [
        "file company",
        withFile({ ...baseEntries, id: CONTACT_ID }, "company"),
        CONTACT_INVALID_INPUT,
      ],
    ];

    for (const [label, input, expected] of invalidCases) {
      const probe = activateClient();
      const result = await updateContactAction({}, input);
      expect(result.error, label).toBe(expected);
      expect(probe.update, label).not.toHaveBeenCalled();
    }

    const linkedProbe = activateClient({ application: { data: null, error: null } });
    const foreign = await updateContactAction(
      {},
      formData({ ...baseEntries, id: CONTACT_ID, applicationId: FOREIGN_APPLICATION_ID }),
    );
    expect(foreign.error).toBe("Selected application was not found.");
    expect(linkedProbe.update).not.toHaveBeenCalled();
  });

  it("treats zero, multiple, invalid, or failed update rows as denial", async () => {
    const failures: QueryResult[] = [
      { data: [] },
      { data: [{ id: OTHER_ID }] },
      { data: [{ id: CONTACT_ID }, { id: CONTACT_ID }] },
      { data: null },
      { data: [{ id: CONTACT_ID }], error: { message: "raw provider detail" } },
    ];

    for (const failure of failures) {
      activateClient({ update: failure });
      const result = await updateContactAction(
        {},
        formData({ ...baseEntries, id: CONTACT_ID }),
      );
      expect(result.error).toBe("Unable to update contact.");
      expect(JSON.stringify(result)).not.toContain("raw provider detail");
    }

    const thrownProbe = activateClient();
    thrownProbe.update.mockImplementationOnce(() => {
      throw new Error("network secret");
    });
    const thrown = await updateContactAction(
      {},
      formData({ ...baseEntries, id: CONTACT_ID }),
    );
    expect(thrown.error).toBe("Unable to update contact.");
    expect(JSON.stringify(thrown)).not.toContain("network secret");
  });

  it("deletes only the exact owned contact and ignores a supplied owner_id", async () => {
    const result = await deleteContactAction(
      formData({ id: ` ${CONTACT_ID} `, owner_id: "attacker" }),
    );

    expect(result).toEqual({ message: "Contact deleted." });
    expect(client.deleteId).toHaveBeenCalledWith("id", CONTACT_ID);
    expect(client.deleteOwner).toHaveBeenCalledWith("owner_id", OWNER_ID);
    expect(client.deleteSelect).toHaveBeenCalledWith("id");
    expect(mockedRevalidate).toHaveBeenCalledWith("/workspace/contacts");
  });

  it("requires an id and treats zero, multiple, invalid, or failed delete rows as denial", async () => {
    const missingId = await deleteContactAction(formData({}));
    expect(missingId.error).toBe("Contact id is required.");
    expect(client.remove).not.toHaveBeenCalled();

    const failures: QueryResult[] = [
      { data: [] },
      { data: [{ id: OTHER_ID }] },
      { data: [{ id: CONTACT_ID }, { id: CONTACT_ID }] },
      { data: null },
      { data: [{ id: CONTACT_ID }], error: { message: "raw provider detail" } },
    ];

    for (const failure of failures) {
      activateClient({ remove: failure });
      const result = await deleteContactAction(formData({ id: CONTACT_ID }));
      expect(result.error).toBe("Unable to delete contact.");
      expect(JSON.stringify(result)).not.toContain("raw provider detail");
    }

    const thrownProbe = activateClient();
    thrownProbe.remove.mockImplementationOnce(() => {
      throw new Error("network secret");
    });
    const thrown = await deleteContactAction(formData({ id: CONTACT_ID }));
    expect(thrown.error).toBe("Unable to delete contact.");
    expect(JSON.stringify(thrown)).not.toContain("network secret");
  });

  it("asserts same-origin and verifies identity for every mutation", async () => {
    expect(
      await createContactAction({}, formData(baseEntries)),
    ).toEqual({ message: "Contact created." });
    expect(
      await updateContactAction({}, formData({ ...baseEntries, id: CONTACT_ID })),
    ).toEqual({ message: "Contact updated." });
    expect(await deleteContactAction(formData({ id: CONTACT_ID }))).toEqual({
      message: "Contact deleted.",
    });

    expect(mockedAssert).toHaveBeenCalledTimes(3);
    expect(mockedGetUser).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["create", () => createContactAction({}, formData(baseEntries))],
    [
      "update",
      () => updateContactAction({}, formData({ ...baseEntries, id: CONTACT_ID })),
    ],
    ["delete", () => deleteContactAction(formData({ id: CONTACT_ID }))],
  ])("blocks %s on an origin mismatch before auth or provider access", async (_label, invoke) => {
    mockedAssert.mockRejectedValueOnce(new Error("origin"));

    const result = await invoke();

    expect(result.error).toBe("Invalid request origin.");
    expect(mockedGetUser).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });

  it.each([
    ["create", () => createContactAction({}, formData(baseEntries))],
    [
      "update",
      () => updateContactAction({}, formData({ ...baseEntries, id: CONTACT_ID })),
    ],
    ["delete", () => deleteContactAction(formData({ id: CONTACT_ID }))],
  ])("fails %s closed when identity verification is unavailable", async (_label, invoke) => {
    mockedGetUser.mockResolvedValueOnce({
      user: null,
      client: client as never,
      error: new Error("bad session"),
    });

    const result = await invoke();

    expect(result.error).toBe("You must be signed in.");
    expect(client.from).not.toHaveBeenCalled();
  });
});
