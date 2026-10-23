"use server";

import { revalidatePath } from "next/cache";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { getVerifiedUser } from "@/lib/supabase/server";
import {
  RESUME_REFERENCE_INVALID_INPUT,
  isValidResumeReferenceUuid,
  normalizeResumeReferenceInput,
  validateResumeReferenceInput,
  type ResumeReferenceInput,
} from "@/lib/resume-references";

export type ResumeReferenceFormState = {
  error?: string;
  message?: string;
};

type VerifiedResult = Awaited<ReturnType<typeof getVerifiedUser>>;
type VerifiedSession = {
  user: NonNullable<VerifiedResult["user"]>;
  client: NonNullable<VerifiedResult["client"]>;
};
type GuardResult =
  | { session: VerifiedSession }
  | { failure: ResumeReferenceFormState };

const CREATE_FIELDS = [
  "applicationId",
  "versionKey",
  "sourceSha256",
  "rationale",
] as const;

const readSingleText = (formData: FormData, key: string): string | null => {
  const values = formData.getAll(key);
  if (values.length > 1) return null;
  if (values.length === 0) return "";
  return typeof values[0] === "string" ? values[0] : null;
};

const readCreateInput = (formData: FormData): ResumeReferenceInput | null => {
  const values: Partial<Record<(typeof CREATE_FIELDS)[number], string>> = {};
  for (const key of CREATE_FIELDS) {
    const value = readSingleText(formData, key);
    if (value === null) return null;
    values[key] = value;
  }

  return {
    applicationId: values.applicationId ?? "",
    versionKey: values.versionKey ?? "",
    sourceSha256: values.sourceSha256 ?? "",
    rationale: values.rationale ?? "",
  };
};

const guardMutation = async (): Promise<GuardResult> => {
  try {
    await assertSameOrigin();
  } catch {
    return { failure: { error: "Invalid request origin." } };
  }

  let verified: VerifiedResult;
  try {
    verified = await getVerifiedUser();
  } catch {
    return { failure: { error: "You must be signed in." } };
  }

  const { user, error, client } = verified;
  if (error || !user || !client) {
    return { failure: { error: "You must be signed in." } };
  }

  return { session: { user, client } };
};

const hasOwnedApplication = async (
  client: VerifiedSession["client"],
  ownerId: string,
  applicationId: string,
): Promise<boolean> => {
  try {
    const { data, error } = await client
      .from("applications")
      .select("id")
      .eq("id", applicationId)
      .eq("owner_id", ownerId)
      .maybeSingle();

    return !error && data?.id === applicationId;
  } catch {
    return false;
  }
};

export const createResumeReferenceAction = async (
  _prev: ResumeReferenceFormState,
  formData: FormData,
): Promise<ResumeReferenceFormState> => {
  const guarded = await guardMutation();
  if ("failure" in guarded) return guarded.failure;
  const { user, client } = guarded.session;

  const input = readCreateInput(formData);
  if (!input) return { error: RESUME_REFERENCE_INVALID_INPUT };

  const validation = validateResumeReferenceInput(input);
  const validationError = Object.values(validation)[0];
  if (validationError) return { error: validationError };

  const values = normalizeResumeReferenceInput(input);
  if (!(await hasOwnedApplication(client, user.id, values.applicationId))) {
    return { error: "Selected application was not found." };
  }

  try {
    const { data, error } = await client
      .from("resume_references")
      .insert({
        owner_id: user.id,
        application_id: values.applicationId,
        version_key: values.versionKey,
        source_sha256: values.sourceSha256,
        rationale: values.rationale,
      })
      .select("id");

    if (error || !Array.isArray(data) || data.length !== 1) {
      return { error: "Unable to save resume reference." };
    }

    const createdId = data[0]?.id;
    if (
      typeof createdId !== "string" ||
      !isValidResumeReferenceUuid(createdId)
    ) {
      return { error: "Unable to save resume reference." };
    }
  } catch {
    return { error: "Unable to save resume reference." };
  }

  revalidatePath("/workspace/resumes");
  return { message: "Resume reference saved." };
};

export const deleteResumeReferenceAction = async (
  formData: FormData,
): Promise<ResumeReferenceFormState> => {
  const guarded = await guardMutation();
  if ("failure" in guarded) return guarded.failure;
  const { user, client } = guarded.session;

  const rawId = readSingleText(formData, "id");
  if (rawId === null) return { error: RESUME_REFERENCE_INVALID_INPUT };
  const id = rawId;
  if (!id) return { error: "Resume reference id is required." };
  if (!isValidResumeReferenceUuid(id)) {
    return { error: RESUME_REFERENCE_INVALID_INPUT };
  }

  try {
    const { data, error } = await client
      .from("resume_references")
      .delete()
      .eq("id", id)
      .eq("owner_id", user.id)
      .select("id");

    if (
      error ||
      !Array.isArray(data) ||
      data.length !== 1 ||
      data[0]?.id !== id
    ) {
      return { error: "Unable to delete resume reference." };
    }
  } catch {
    return { error: "Unable to delete resume reference." };
  }

  revalidatePath("/workspace/resumes");
  return { message: "Resume reference deleted." };
};
