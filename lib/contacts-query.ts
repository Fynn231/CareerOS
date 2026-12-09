// COS-RECRUITERS-001 workspace contacts query with capability fallback.

import {
  isMissingContactsTableError,
  type ContactLinkedApplication,
  type ContactRow,
} from "./contacts";

export const CONTACTS_UNAVAILABLE_NOTICE =
  "Contacts are unavailable until the database migration is applied.";
export const CONTACTS_LOAD_ERROR = "Unable to load contacts right now.";

export type ContactApplicationOption = {
  id: string;
  company: string;
  role: string;
};

export type ContactApplicationOptionsResult = {
  applications: ContactApplicationOption[] | null;
  error: string | null;
};

export type ContactsQueryResult = {
  contacts: ContactRow[] | null;
  error: string | null;
  contactsAvailable: boolean;
  notice?: string;
};

type QueryError = { code?: string; message?: string } | null;
type QueryResponse = {
  data?: Record<string, unknown>[] | null;
  error?: QueryError;
};
type QueryBuilder = {
  select: (columns: string) => QueryBuilder;
  order: (
    column: string,
    options?: { ascending?: boolean },
  ) => Promise<QueryResponse>;
};
type QueryClient = {
  from: (table: string) => unknown;
};

const CONTACTS_SELECT =
  "id, name, company, email, notes, application_id, updated_at, applications(company, role)";

const normalizeLinkedApplication = (
  value: unknown,
): ContactLinkedApplication | null => {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || typeof candidate !== "object") return null;

  const { company, role } = candidate as {
    company?: unknown;
    role?: unknown;
  };
  if (typeof company !== "string" || typeof role !== "string") return null;

  return { company, role };
};

const normalizeRow = (row: Record<string, unknown>): ContactRow => ({
  id: typeof row.id === "string" ? row.id : "",
  name: typeof row.name === "string" ? row.name : "",
  company: typeof row.company === "string" ? row.company : null,
  email: typeof row.email === "string" ? row.email : null,
  notes: typeof row.notes === "string" ? row.notes : null,
  application_id:
    typeof row.application_id === "string" ? row.application_id : null,
  updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  applications: normalizeLinkedApplication(row.applications),
});

export const loadWorkspaceContacts = async (
  client: QueryClient,
): Promise<ContactsQueryResult> => {
  let response: QueryResponse;
  try {
    response = await (client.from("contacts") as QueryBuilder)
      .select(CONTACTS_SELECT)
      .order("updated_at", { ascending: false });
  } catch {
    return {
      contacts: null,
      error: CONTACTS_LOAD_ERROR,
      contactsAvailable: false,
    };
  }

  if (response.error) {
    if (isMissingContactsTableError(response.error)) {
      return {
        contacts: null,
        error: null,
        contactsAvailable: false,
        notice: CONTACTS_UNAVAILABLE_NOTICE,
      };
    }

    return {
      contacts: null,
      error: CONTACTS_LOAD_ERROR,
      contactsAvailable: false,
    };
  }

  if (!Array.isArray(response.data)) {
    return {
      contacts: null,
      error: CONTACTS_LOAD_ERROR,
      contactsAvailable: false,
    };
  }

  return {
    contacts: response.data.map(normalizeRow),
    error: null,
    contactsAvailable: true,
  };
};

export const loadContactApplicationOptions = async (
  client: QueryClient,
): Promise<ContactApplicationOptionsResult> => {
  let response: QueryResponse;
  try {
    response = await (client.from("applications") as QueryBuilder)
      .select("id, company, role")
      .order("company", { ascending: true });
  } catch {
    return { applications: null, error: CONTACTS_LOAD_ERROR };
  }

  if (response.error || !Array.isArray(response.data)) {
    return { applications: null, error: CONTACTS_LOAD_ERROR };
  }

  return {
    applications: response.data.map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      company: typeof row.company === "string" ? row.company : "",
      role: typeof row.role === "string" ? row.role : "",
    })),
    error: null,
  };
};
