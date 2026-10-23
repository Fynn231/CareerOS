// COS-RESUMES-001 manual resume-reference metadata helpers.
// These values describe manually recorded references; they never prove that a
// document exists, was uploaded, was hashed, or was submitted to an employer.

export const RESUME_REFERENCE_LIMITS = {
  versionKey: 120,
  sourceSha256: 64,
  rationale: 2000,
} as const;

export const RESUME_REFERENCE_INVALID_INPUT =
  "Invalid resume reference details.";

export type ResumeReferenceInput = {
  applicationId: string;
  versionKey: string;
  sourceSha256?: string | null;
  rationale?: string | null;
};

export type ResumeReferenceValues = {
  applicationId: string;
  versionKey: string;
  sourceSha256: string | null;
  rationale: string;
};

export type ResumeReferenceLinkedApplication = {
  company: string | null;
  role: string | null;
};

export type ResumeReferenceRow = {
  id: string;
  application_id: string;
  version_key: string;
  source_sha256: string | null;
  rationale: string;
  created_at: string;
  applications: ResumeReferenceLinkedApplication | null;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const SHA256_PATTERN = /^[0-9A-Fa-f]{64}$/;

export const isValidResumeReferenceUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID_PATTERN.test(value);

const normalizeApplicationId = (value: string | null | undefined): string =>
  value ?? "";

// A hash is optional, but an accepted value is preserved literally so mixed
// case is never rewritten and padded values are rejected rather than repaired.
const normalizeSourceSha256 = (
  value: string | null | undefined,
): string | null => {
  const raw = value ?? "";
  return raw.trim() ? raw : null;
};

export const normalizeResumeReferenceInput = (
  input: ResumeReferenceInput,
): ResumeReferenceValues => ({
  applicationId: normalizeApplicationId(input.applicationId),
  versionKey: input.versionKey ?? "",
  sourceSha256: normalizeSourceSha256(input.sourceSha256),
  rationale: (input.rationale ?? "").trim(),
});

export const validateResumeReferenceInput = (
  input: ResumeReferenceInput,
): Record<string, string> => {
  const values = normalizeResumeReferenceInput(input);
  const errors: Record<string, string> = {};

  if (!isValidResumeReferenceUuid(values.applicationId)) {
    errors.applicationId = "Select a valid application.";
  }

  if (!VERSION_KEY_PATTERN.test(values.versionKey)) {
    errors.versionKey =
      "Version key must be a stable identifier of 1-120 letters, numbers, dots, colons, underscores, or hyphens, starting with a letter or number.";
  }

  if (values.sourceSha256 && !SHA256_PATTERN.test(values.sourceSha256)) {
    errors.sourceSha256 =
      "Source SHA-256 must be exactly 64 hexadecimal characters.";
  }

  if (values.rationale.length > RESUME_REFERENCE_LIMITS.rationale) {
    errors.rationale = `Rationale must be ${RESUME_REFERENCE_LIMITS.rationale} characters or fewer.`;
  }

  return errors;
};

export const getLinkedResumeReferenceApplication = (
  reference: Pick<ResumeReferenceRow, "applications">,
): ResumeReferenceLinkedApplication | null => {
  const relation = reference.applications;
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation ?? null;
};

export const filterResumeReferences = (
  references: ResumeReferenceRow[],
  search: string,
): ResumeReferenceRow[] => {
  const query = search.trim().toLowerCase();
  if (!query) return references;

  return references.filter((reference) => {
    const linked = getLinkedResumeReferenceApplication(reference);
    return [
      reference.version_key,
      reference.source_sha256 ?? "",
      reference.rationale,
      linked?.company ?? "",
      linked?.role ?? "",
    ].some((value) => value.toLowerCase().includes(query));
  });
};

export const isMissingResumeReferencesTableError = (
  error: unknown,
): boolean => {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof message !== "string") return false;
  const text = message.trim();

  if (code === "42P01") {
    return /^relation\s+"?(?:public\.)?resume_references"?\s+does not exist\b/i.test(
      text,
    );
  }

  if (code === "PGRST205") {
    return /^could not find the table\s+['"](?:public\.)?resume_references['"]\s+in the schema cache\b/i.test(
      text,
    );
  }

  return false;
};
