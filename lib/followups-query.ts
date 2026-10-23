// COS-FOLLOWUPS-001 workspace query with capability fallback.

import { isMissingFollowUpColumnsError } from "./followups";

export type WorkspaceApplicationRow = {
  id: string;
  company: string;
  role: string;
  stage: string;
  notes: string | null;
  posting_url: string | null;
  applied_date: string | null;
  follow_up_date: string | null;
  follow_up_completed: boolean;
  // Metadata for aggregates; existing form defaults remain unchanged.
  snapshotFollowUpInvalid?: boolean;
};

export type FollowUpQueryResult = {
  applications: WorkspaceApplicationRow[] | null;
  error: string | null;
  followUpsAvailable: boolean;
  notice?: string;
  totalCount: number | null;
  complete: boolean;
};

type QueryError = { code?: string; message?: string } | null;
type QueryResponse = {
  data?: Record<string, unknown>[] | null;
  error?: QueryError;
  count?: number | null;
};
type QueryBuilder = {
  select: (columns: string, options?: { count?: "exact" }) => QueryBuilder;
  order: (column: string, options?: { ascending?: boolean }) => Promise<QueryResponse>;
};
type QueryClient = {
  from: (table: string) => unknown;
};

const APPLICATIONS_SELECT =
  "id, company, role, stage, notes, posting_url, applied_date, follow_up_date, follow_up_completed";
const LEGACY_APPLICATIONS_SELECT =
  "id, company, role, stage, notes, posting_url, applied_date";
const FOLLOW_UPS_UNAVAILABLE =
  "Follow-ups are unavailable until the database migration is applied.";
const LOAD_ERROR = "Unable to load applications right now.";

const runQuery = async (
  client: QueryClient,
  columns: string,
): Promise<QueryResponse> =>
  (client.from("applications") as QueryBuilder)
    .select(columns, { count: "exact" })
    .order("updated_at", { ascending: false });

const exactCount = (response: QueryResponse): number | null =>
  typeof response.count === "number" &&
  Number.isInteger(response.count) &&
  response.count >= 0
    ? response.count
    : null;

const countCompleteness = (
  response: QueryResponse,
  rowCount: number,
): { totalCount: number | null; complete: boolean } => {
  const totalCount = exactCount(response);
  return { totalCount, complete: totalCount !== null && totalCount === rowCount };
};

const normalizeRow = (row: Record<string, unknown>): WorkspaceApplicationRow => ({
  ...(row as WorkspaceApplicationRow),
  follow_up_date:
    typeof row.follow_up_date === "string" ? row.follow_up_date : null,
  follow_up_completed: row.follow_up_completed === true,
  ...(typeof row.follow_up_completed !== "boolean" ||
  (row.follow_up_date !== null && typeof row.follow_up_date !== "string")
    ? { snapshotFollowUpInvalid: true }
    : {}),
});

export const loadWorkspaceApplications = async (
  client: QueryClient,
): Promise<FollowUpQueryResult> => {
  let primary: QueryResponse;
  try {
    primary = await runQuery(client, APPLICATIONS_SELECT);
  } catch {
    return {
      applications: null,
      error: LOAD_ERROR,
      followUpsAvailable: false,
      totalCount: null,
      complete: false,
    };
  }

  if (!primary.error) {
    if (!Array.isArray(primary.data)) {
      return {
        applications: null,
        error: LOAD_ERROR,
        followUpsAvailable: false,
        totalCount: null,
        complete: false,
      };
    }
    return {
      applications: primary.data.map(normalizeRow),
      error: null,
      followUpsAvailable: true,
      ...countCompleteness(primary, primary.data.length),
    };
  }

  if (!isMissingFollowUpColumnsError(primary.error)) {
    return {
      applications: null,
      error: LOAD_ERROR,
      followUpsAvailable: false,
      totalCount: null,
      complete: false,
    };
  }

  let fallback: QueryResponse;
  try {
    fallback = await runQuery(client, LEGACY_APPLICATIONS_SELECT);
  } catch {
    return {
      applications: null,
      error: LOAD_ERROR,
      followUpsAvailable: false,
      totalCount: null,
      complete: false,
    };
  }

  if (fallback.error || !Array.isArray(fallback.data)) {
    return {
      applications: null,
      error: LOAD_ERROR,
      followUpsAvailable: false,
      totalCount: null,
      complete: false,
    };
  }

  return {
    applications: fallback.data.map((row) => ({
      ...(row as WorkspaceApplicationRow),
      follow_up_date: null,
      follow_up_completed: false,
    })),
    error: null,
    followUpsAvailable: false,
    notice: FOLLOW_UPS_UNAVAILABLE,
    ...countCompleteness(fallback, fallback.data.length),
  };
};
