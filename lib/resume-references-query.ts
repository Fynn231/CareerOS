// COS-RESUMES-001 workspace resume-reference query with capability fallback.

import {
  isMissingResumeReferencesTableError,
  type ResumeReferenceLinkedApplication,
  type ResumeReferenceRow,
} from "./resume-references";

export const RESUME_REFERENCES_UNAVAILABLE_NOTICE =
  "Resume references are unavailable until the database migration is applied.";
export const RESUME_REFERENCES_LOAD_ERROR =
  "Unable to load resume references right now.";

export type ResumeReferencesQueryResult = {
  references: ResumeReferenceRow[] | null;
  error: string | null;
  available: boolean;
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

const RESUME_REFERENCES_SELECT =
  "id, application_id, version_key, source_sha256, rationale, created_at, applications(company, role)";

const normalizeLinkedApplication = (
  value: unknown,
): ResumeReferenceLinkedApplication | null => {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || typeof candidate !== "object") return null;

  const { company, role } = candidate as {
    company?: unknown;
    role?: unknown;
  };
  if (typeof company !== "string" || typeof role !== "string") return null;

  return { company, role };
};

const normalizeRow = (row: Record<string, unknown>): ResumeReferenceRow => ({
  id: typeof row.id === "string" ? row.id : "",
  application_id:
    typeof row.application_id === "string" ? row.application_id : "",
  version_key: typeof row.version_key === "string" ? row.version_key : "",
  source_sha256:
    typeof row.source_sha256 === "string" ? row.source_sha256 : null,
  rationale: typeof row.rationale === "string" ? row.rationale : "",
  created_at: typeof row.created_at === "string" ? row.created_at : "",
  applications: normalizeLinkedApplication(row.applications),
});

export const loadWorkspaceResumeReferences = async (
  client: QueryClient,
): Promise<ResumeReferencesQueryResult> => {
  let response: QueryResponse;
  try {
    response = await (client.from("resume_references") as QueryBuilder)
      .select(RESUME_REFERENCES_SELECT)
      .order("created_at", { ascending: false });
  } catch {
    return {
      references: null,
      error: RESUME_REFERENCES_LOAD_ERROR,
      available: false,
    };
  }

  if (response.error) {
    if (isMissingResumeReferencesTableError(response.error)) {
      return {
        references: null,
        error: null,
        available: false,
        notice: RESUME_REFERENCES_UNAVAILABLE_NOTICE,
      };
    }

    return {
      references: null,
      error: RESUME_REFERENCES_LOAD_ERROR,
      available: false,
    };
  }

  if (!Array.isArray(response.data)) {
    return {
      references: null,
      error: RESUME_REFERENCES_LOAD_ERROR,
      available: false,
    };
  }

  return {
    references: response.data.map(normalizeRow),
    error: null,
    available: true,
  };
};
