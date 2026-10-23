import { describe, expect, it, vi } from "vitest";
import {
  CONTACTS_LOAD_ERROR,
  CONTACTS_UNAVAILABLE_NOTICE,
  loadContactApplicationOptions,
  loadWorkspaceContacts,
} from "./contacts-query";

type QueryResult = { data?: unknown; error?: unknown };

function clientWith(results: QueryResult[]) {
  const order = vi.fn();
  results.forEach((result) => order.mockResolvedValueOnce(result));
  const select = vi.fn((columns: string) => {
    void columns;
    return { order };
  });
  const from = vi.fn((table: string) => {
    void table;
    return { select };
  });
  return { from, select, order };
}

const linkedContact = {
  id: "contact-1",
  name: "Ada Lovelace",
  company: "Analytical Engines",
  email: "ada@example.com",
  notes: "Met at conference",
  application_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  updated_at: "2026-10-21T00:00:00.000Z",
  applications: { company: "Aurora", role: "Designer" },
};

describe("contacts workspace query with capability fallback", () => {
  it("selects explicit contact fields plus the linked application company and role", async () => {
    const client = clientWith([{ data: [linkedContact] }]);
    const result = await loadWorkspaceContacts(client);

    expect(result).toEqual({
      contacts: [linkedContact],
      error: null,
      contactsAvailable: true,
    });
    expect(client.from).toHaveBeenCalledWith("contacts");
    expect(client.select).toHaveBeenCalledTimes(1);
    expect(client.select.mock.calls[0][0]).toContain("id");
    expect(client.select.mock.calls[0][0]).toContain("name");
    expect(client.select.mock.calls[0][0]).toContain("company");
    expect(client.select.mock.calls[0][0]).toContain("email");
    expect(client.select.mock.calls[0][0]).toContain("notes");
    expect(client.select.mock.calls[0][0]).toContain("application_id");
    expect(client.select.mock.calls[0][0]).toContain("applications(company, role)");
    expect(client.order).toHaveBeenCalledWith("updated_at", { ascending: false });
  });

  it("normalizes array-shaped linked applications and malformed relations", async () => {
    const client = clientWith([
      {
        data: [
          { ...linkedContact, applications: [{ company: "Aurora", role: "Designer" }] },
          {
            ...linkedContact,
            id: "contact-2",
            applications: [{ company: 42, role: null }],
          },
        ],
      },
    ]);
    const result = await loadWorkspaceContacts(client);

    expect(result.contacts?.[0].applications).toEqual({
      company: "Aurora",
      role: "Designer",
    });
    expect(result.contacts?.[1].applications).toBeNull();
  });

  it("reports the feature as unavailable rather than silently empty when the table is missing", async () => {
    for (const error of [
      { code: "42P01", message: 'relation "public.contacts" does not exist' },
      {
        code: "PGRST205",
        message: "Could not find the table 'public.contacts' in the schema cache",
      },
    ]) {
      const result = await loadWorkspaceContacts(clientWith([{ error }]));
      expect(result).toEqual({
        contacts: null,
        error: null,
        contactsAvailable: false,
        notice: CONTACTS_UNAVAILABLE_NOTICE,
      });
    }
  });

  it("keeps unrelated provider failures as a fixed load error", async () => {
    const result = await loadWorkspaceContacts(
      clientWith([{ error: { code: "42501", message: "permission denied for contacts" } }]),
    );

    expect(result).toMatchObject({
      contacts: null,
      error: CONTACTS_LOAD_ERROR,
      contactsAvailable: false,
    });
    expect(JSON.stringify(result)).not.toContain("permission denied for contacts");
  });

  it("never turns null data or thrown failures into an empty success", async () => {
    const nullData = await loadWorkspaceContacts(clientWith([{ data: null }]));
    expect(nullData).toMatchObject({
      contacts: null,
      error: CONTACTS_LOAD_ERROR,
      contactsAvailable: false,
    });

    const client = clientWith([]);
    client.order.mockRejectedValueOnce(new Error("private provider details"));
    const thrown = await loadWorkspaceContacts(client);
    expect(thrown).toMatchObject({
      contacts: null,
      error: CONTACTS_LOAD_ERROR,
      contactsAvailable: false,
    });
    expect(JSON.stringify(thrown)).not.toContain("private provider details");
  });

  it("treats an empty array as a real empty owner list", async () => {
    const result = await loadWorkspaceContacts(clientWith([{ data: [] }]));

    expect(result).toEqual({
      contacts: [],
      error: null,
      contactsAvailable: true,
    });
  });

  it("loads owned application options with a stable company order", async () => {
    const client = clientWith([
      {
        data: [
          { id: "app-1", company: "Aurora", role: "Designer" },
          { id: "app-2", company: "Imaginary Labs", role: "Moon Engineer" },
        ],
      },
    ]);
    const result = await loadContactApplicationOptions(client);

    expect(result).toEqual({
      applications: [
        { id: "app-1", company: "Aurora", role: "Designer" },
        { id: "app-2", company: "Imaginary Labs", role: "Moon Engineer" },
      ],
      error: null,
    });
    expect(client.from).toHaveBeenCalledWith("applications");
    expect(client.select).toHaveBeenCalledWith("id, company, role");
    expect(client.order).toHaveBeenCalledWith("company", { ascending: true });
  });

  it("fails application options closed on provider errors, null data, or throws", async () => {
    const errorResult = await loadContactApplicationOptions(
      clientWith([{ error: { code: "42501", message: "permission denied" } }]),
    );
    expect(errorResult).toEqual({ applications: null, error: CONTACTS_LOAD_ERROR });

    const nullResult = await loadContactApplicationOptions(clientWith([{ data: null }]));
    expect(nullResult).toEqual({ applications: null, error: CONTACTS_LOAD_ERROR });

    const client = clientWith([]);
    client.order.mockRejectedValueOnce(new Error("network secret"));
    const thrown = await loadContactApplicationOptions(client);
    expect(thrown).toEqual({ applications: null, error: CONTACTS_LOAD_ERROR });
    expect(JSON.stringify(thrown)).not.toContain("network secret");
  });

  it("returns an empty application option list when the owner has no applications", async () => {
    const result = await loadContactApplicationOptions(clientWith([{ data: [] }]));

    expect(result).toEqual({ applications: [], error: null });
  });
});
