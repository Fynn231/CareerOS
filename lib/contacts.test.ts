import { describe, expect, it } from "vitest";
import {
  CONTACT_INVALID_INPUT,
  CONTACT_LIMITS,
  filterContacts,
  getLinkedContactApplication,
  isMissingContactsTableError,
  isValidContactEmail,
  isValidContactUuid,
  normalizeContactInput,
  validateContactInput,
} from "./contacts";

const uuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const maxEmail = `${"a".repeat(308)}@example.com`;
const tooLongEmail = `${"a".repeat(309)}@example.com`;

describe("contact validation and search helpers", () => {
  it("defines explicit limits and a fixed malformed-input message", () => {
    expect(CONTACT_LIMITS).toEqual({
      name: 200,
      company: 200,
      email: 320,
      notes: 5000,
    });
    expect(CONTACT_INVALID_INPUT).toBe("Invalid contact details.");
  });

  it("requires a nonempty trimmed name and enforces the name limit", () => {
    expect(validateContactInput({ name: "Ada Lovelace" })).toEqual({});
    expect(validateContactInput({ name: "  Ada Lovelace  " })).toEqual({});
    expect(validateContactInput({ name: "   " })).toEqual({
      name: "Name is required.",
    });
    expect(validateContactInput({ name: "" })).toEqual({
      name: "Name is required.",
    });
    expect(validateContactInput({ name: "a".repeat(200) })).toEqual({});
    expect(validateContactInput({ name: "a".repeat(201) })).toEqual({
      name: "Name must be 200 characters or fewer.",
    });
  });

  it("keeps company, email, and notes optional while enforcing their limits", () => {
    expect(
      validateContactInput({
        name: "Ada",
        company: "   ",
        email: "   ",
        notes: "",
      }),
    ).toEqual({});

    expect(validateContactInput({ name: "Ada", company: "c".repeat(200) })).toEqual({});
    expect(validateContactInput({ name: "Ada", company: "c".repeat(201) })).toEqual({
      company: "Company must be 200 characters or fewer.",
    });

    expect(validateContactInput({ name: "Ada", email: "ada@example.com" })).toEqual({});
    expect(validateContactInput({ name: "Ada", email: maxEmail })).toEqual({});
    expect(validateContactInput({ name: "Ada", email: tooLongEmail })).toEqual({
      email: "Email must be 320 characters or fewer.",
    });
    expect(validateContactInput({ name: "Ada", email: "not-an-email" })).toEqual({
      email: "Email must be a valid email address.",
    });

    expect(validateContactInput({ name: "Ada", notes: "n".repeat(5000) })).toEqual({});
    expect(validateContactInput({ name: "Ada", notes: "n".repeat(5001) })).toEqual({
      notes: "Notes must be 5000 characters or fewer.",
    });
  });

  it("accepts canonical UUID application links and rejects malformed ones", () => {
    expect(validateContactInput({ name: "Ada", applicationId: uuid })).toEqual({});
    expect(validateContactInput({ name: "Ada", applicationId: "" })).toEqual({});
    expect(validateContactInput({ name: "Ada", applicationId: "   " })).toEqual({});
    expect(validateContactInput({ name: "Ada", applicationId: "not-a-uuid" })).toEqual({
      applicationId: "Application must be a valid UUID.",
    });
  });

  it("reports each invalid field together instead of hiding the first error", () => {
    const errors = validateContactInput({
      name: "",
      company: "c".repeat(201),
      email: "not-an-email",
      notes: "n".repeat(5001),
      applicationId: "not-a-uuid",
    });

    expect(Object.keys(errors).sort()).toEqual([
      "applicationId",
      "company",
      "email",
      "name",
      "notes",
    ]);
  });

  it("normalizes optional blanks to null and trims text", () => {
    expect(
      normalizeContactInput({
        name: "  Ada Lovelace  ",
        company: "  Analytical Engines  ",
        email: " ada@example.com ",
        notes: "  Met at conference  ",
        applicationId: ` ${uuid} `,
      }),
    ).toEqual({
      name: "Ada Lovelace",
      company: "Analytical Engines",
      email: "ada@example.com",
      notes: "Met at conference",
      applicationId: uuid,
    });

    expect(
      normalizeContactInput({
        name: "Ada",
        company: "",
        email: "   ",
        notes: undefined,
        applicationId: "",
      }),
    ).toEqual({
      name: "Ada",
      company: null,
      email: null,
      notes: "",
      applicationId: null,
    });
  });

  it("validates email shape and length safely", () => {
    for (const value of [
      "ada@example.com",
      "a.b+tag@sub.example.co",
      "ADA@EXAMPLE.COM",
      maxEmail,
    ]) {
      expect(isValidContactEmail(value), value).toBe(true);
    }

    for (const value of [
      "",
      "ada",
      "ada@",
      "@example.com",
      "ada@example",
      "ada @example.com",
      "ada@@example.com",
      " ada@example.com",
      "ada@example.com ",
      tooLongEmail,
    ]) {
      expect(isValidContactEmail(value), value).toBe(false);
    }

    expect(isValidContactEmail(null)).toBe(false);
    expect(isValidContactEmail(42)).toBe(false);
  });

  it("validates canonical UUID shape case-insensitively", () => {
    expect(isValidContactUuid(uuid)).toBe(true);
    expect(isValidContactUuid(uuid.toUpperCase())).toBe(true);
    expect(isValidContactUuid("11111111-1111-1111-1111-111111111111")).toBe(true);

    for (const value of [
      "",
      "not-a-uuid",
      `${uuid}x`,
      uuid.slice(0, -1),
      "aaaaaaaa_aaaa_4aaa_8aaa_aaaaaaaaaaaa",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-",
    ]) {
      expect(isValidContactUuid(value), value).toBe(false);
    }

    expect(isValidContactUuid(null)).toBe(false);
    expect(isValidContactUuid(123)).toBe(false);
  });

  it("searches contact and linked application fields case-insensitively", () => {
    const contacts = [
      {
        id: "contact-1",
        name: "Ada Lovelace",
        company: "Analytical Engines",
        email: "ada@example.com",
        notes: "Met at conference",
        applications: { company: "Aurora", role: "Designer" },
      },
      {
        id: "contact-2",
        name: "Grace Hopper",
        company: "Navy",
        email: null,
        notes: null,
        applications: [{ company: "Imaginary Labs", role: "Moon Engineer" }],
      },
      {
        id: "contact-3",
        name: "Alan Turing",
        company: null,
        email: "alan@example.com",
        notes: "Bletchley",
        applications: null,
      },
    ];

    const ids = (query: string) => filterContacts(contacts, query).map((contact) => contact.id);

    expect(ids("")).toEqual(["contact-1", "contact-2", "contact-3"]);
    expect(ids("   ")).toEqual(["contact-1", "contact-2", "contact-3"]);
    expect(ids("ada")).toEqual(["contact-1"]);
    expect(ids("AURORA")).toEqual(["contact-1"]);
    expect(ids("moon engineer")).toEqual(["contact-2"]);
    expect(ids("navy")).toEqual(["contact-2"]);
    expect(ids("conference")).toEqual(["contact-1"]);
    expect(ids("alan@example.com")).toEqual(["contact-3"]);
    expect(ids("bletchley")).toEqual(["contact-3"]);
    expect(ids("missing")).toEqual([]);
  });

  it("extracts a linked application from object or array embeddings", () => {
    expect(
      getLinkedContactApplication({
        name: "Ada",
        applications: { company: "Aurora", role: "Designer" },
      }),
    ).toEqual({ company: "Aurora", role: "Designer" });
    expect(
      getLinkedContactApplication({
        name: "Grace",
        applications: [{ company: "Imaginary Labs", role: "Moon Engineer" }],
      }),
    ).toEqual({ company: "Imaginary Labs", role: "Moon Engineer" });
    expect(getLinkedContactApplication({ name: "Alan", applications: null })).toBeNull();
    expect(getLinkedContactApplication({ name: "Alan", applications: [] })).toBeNull();
  });

  it("recognizes only missing contacts table errors", () => {
    expect(
      isMissingContactsTableError({
        code: "42P01",
        message: 'relation "public.contacts" does not exist',
      }),
    ).toBe(true);
    expect(
      isMissingContactsTableError({
        code: "42P01",
        message: 'relation "contacts" does not exist',
      }),
    ).toBe(true);
    expect(
      isMissingContactsTableError({
        code: "PGRST205",
        message: "Could not find the table 'public.contacts' in the schema cache",
      }),
    ).toBe(true);

    for (const error of [
      { code: "42703", message: 'column "email" does not exist' },
      { code: "PGRST205", message: "Could not find the table 'public.applications' in the schema cache" },
      { code: "42P01", message: 'relation "public.contacts_archive" does not exist' },
      { code: "42P01", message: 'relation "public.company_contacts" does not exist' },
      { code: "42P01" },
      { code: "PGRST205" },
      { code: "XX000", message: "contacts unavailable for unrelated reason" },
      null,
      "contacts missing",
    ]) {
      expect(isMissingContactsTableError(error), JSON.stringify(error)).toBe(false);
    }
  });
});
