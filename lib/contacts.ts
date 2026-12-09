// COS-RECRUITERS-001 contact validation and search helpers.

export const CONTACT_LIMITS = {
  name: 200,
  company: 200,
  email: 320,
  notes: 5000,
} as const;

export const CONTACT_INVALID_INPUT = "Invalid contact details.";

export type ContactInput = {
  name: string;
  company?: string | null;
  email?: string | null;
  notes?: string | null;
  applicationId?: string | null;
};

export type ContactValues = {
  name: string;
  company: string | null;
  email: string | null;
  notes: string;
  applicationId: string | null;
};

export type ContactLinkedApplication = {
  company: string | null;
  role: string | null;
};

export type ContactListItem = {
  name: string;
  company?: string | null;
  email?: string | null;
  notes?: string | null;
  applications?: ContactLinkedApplication | ContactLinkedApplication[] | null;
};

export type ContactRow = ContactListItem & {
  id: string;
  application_id: string | null;
  updated_at?: string | null;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalText = (value: string | null | undefined): string | null => {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
};

export const isValidContactEmail = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= CONTACT_LIMITS.email &&
  EMAIL_PATTERN.test(value);

export const isValidContactUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID_PATTERN.test(value);

export const normalizeContactInput = (input: ContactInput): ContactValues => ({
  name: (input.name ?? "").trim(),
  company: optionalText(input.company),
  email: optionalText(input.email),
  notes: (input.notes ?? "").trim(),
  applicationId: optionalText(input.applicationId),
});

export const validateContactInput = (
  input: ContactInput,
): Record<string, string> => {
  const values = normalizeContactInput(input);
  const errors: Record<string, string> = {};

  if (!values.name) {
    errors.name = "Name is required.";
  } else if (values.name.length > CONTACT_LIMITS.name) {
    errors.name = `Name must be ${CONTACT_LIMITS.name} characters or fewer.`;
  }

  if (values.company && values.company.length > CONTACT_LIMITS.company) {
    errors.company = `Company must be ${CONTACT_LIMITS.company} characters or fewer.`;
  }

  if (values.email) {
    if (values.email.length > CONTACT_LIMITS.email) {
      errors.email = `Email must be ${CONTACT_LIMITS.email} characters or fewer.`;
    } else if (!isValidContactEmail(values.email)) {
      errors.email = "Email must be a valid email address.";
    }
  }

  if (values.notes.length > CONTACT_LIMITS.notes) {
    errors.notes = `Notes must be ${CONTACT_LIMITS.notes} characters or fewer.`;
  }

  if (values.applicationId && !isValidContactUuid(values.applicationId)) {
    errors.applicationId = "Application must be a valid UUID.";
  }

  return errors;
};

export const getLinkedContactApplication = (
  contact: ContactListItem,
): ContactLinkedApplication | null => {
  const relation = contact.applications;
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation ?? null;
};

export const filterContacts = <T extends ContactListItem>(
  contacts: T[],
  search: string,
): T[] => {
  const query = search.trim().toLowerCase();
  if (!query) return contacts;

  return contacts.filter((contact) => {
    const linked = getLinkedContactApplication(contact);
    return [
      contact.name,
      contact.company ?? "",
      contact.email ?? "",
      contact.notes ?? "",
      linked?.company ?? "",
      linked?.role ?? "",
    ].some((value) => value.toLowerCase().includes(query));
  });
};

export const isMissingContactsTableError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof message !== "string") return false;
  const text = message.trim();

  if (code === "42P01") {
    return /^relation\s+"?(?:public\.)?contacts"?\s+does not exist\b/i.test(
      text,
    );
  }

  if (code === "PGRST205") {
    return /^could not find the table\s+['"](?:public\.)?contacts['"]\s+in the schema cache\b/i.test(
      text,
    );
  }

  return false;
};
