"use server";

import { revalidatePath } from "next/cache";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { getVerifiedUser } from "@/lib/supabase/server";
import {
  CONTACT_INVALID_INPUT,
  isValidContactUuid,
  normalizeContactInput,
  validateContactInput,
  type ContactInput,
} from "@/lib/contacts";

export type ContactFormState = {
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
  | { failure: ContactFormState };

const CONTACT_FIELDS = [
  "name",
  "company",
  "email",
  "notes",
  "applicationId",
] as const;

const readSingleText = (formData: FormData, key: string): string | null => {
  const values = formData.getAll(key);
  if (values.length > 1) return null;
  if (values.length === 0) return "";
  return typeof values[0] === "string" ? values[0] : null;
};

const readContactInput = (formData: FormData): ContactInput | null => {
  const values: Partial<Record<(typeof CONTACT_FIELDS)[number], string>> = {};
  for (const key of CONTACT_FIELDS) {
    const value = readSingleText(formData, key);
    if (value === null) return null;
    values[key] = value;
  }

  return {
    name: values.name ?? "",
    company: values.company ?? "",
    email: values.email ?? "",
    notes: values.notes ?? "",
    applicationId: values.applicationId ?? "",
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

export const createContactAction = async (
  _prev: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> => {
  const guarded = await guardMutation();
  if ("failure" in guarded) return guarded.failure;
  const { user, client } = guarded.session;

  const input = readContactInput(formData);
  if (!input) return { error: CONTACT_INVALID_INPUT };

  const validation = validateContactInput(input);
  const validationError = Object.values(validation)[0];
  if (validationError) return { error: validationError };

  const values = normalizeContactInput(input);
  if (
    values.applicationId &&
    !(await hasOwnedApplication(client, user.id, values.applicationId))
  ) {
    return { error: "Selected application was not found." };
  }

  try {
    const { data, error } = await client
      .from("contacts")
      .insert({
        owner_id: user.id,
        name: values.name,
        company: values.company,
        email: values.email,
        notes: values.notes,
        application_id: values.applicationId,
      })
      .select("id");

    if (error || !Array.isArray(data) || data.length !== 1) {
      return { error: "Unable to save contact." };
    }

    const createdId = data[0]?.id;
    if (typeof createdId !== "string" || !isValidContactUuid(createdId)) {
      return { error: "Unable to save contact." };
    }
  } catch {
    return { error: "Unable to save contact." };
  }

  revalidatePath("/workspace/contacts");
  return { message: "Contact created." };
};

export const updateContactAction = async (
  _prev: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> => {
  const guarded = await guardMutation();
  if ("failure" in guarded) return guarded.failure;
  const { user, client } = guarded.session;

  const rawId = readSingleText(formData, "id");
  if (rawId === null) return { error: CONTACT_INVALID_INPUT };
  const id = rawId.trim();
  if (!id) return { error: "Contact id is required." };
  if (!isValidContactUuid(id)) return { error: CONTACT_INVALID_INPUT };

  const input = readContactInput(formData);
  if (!input) return { error: CONTACT_INVALID_INPUT };

  const validation = validateContactInput(input);
  const validationError = Object.values(validation)[0];
  if (validationError) return { error: validationError };

  const values = normalizeContactInput(input);
  if (
    values.applicationId &&
    !(await hasOwnedApplication(client, user.id, values.applicationId))
  ) {
    return { error: "Selected application was not found." };
  }

  try {
    const { data, error } = await client
      .from("contacts")
      .update({
        name: values.name,
        company: values.company,
        email: values.email,
        notes: values.notes,
        application_id: values.applicationId,
      })
      .eq("id", id)
      .eq("owner_id", user.id)
      .select("id");

    if (
      error ||
      !Array.isArray(data) ||
      data.length !== 1 ||
      data[0]?.id !== id
    ) {
      return { error: "Unable to update contact." };
    }
  } catch {
    return { error: "Unable to update contact." };
  }

  revalidatePath("/workspace/contacts");
  return { message: "Contact updated." };
};

export const deleteContactAction = async (
  formData: FormData,
): Promise<ContactFormState> => {
  const guarded = await guardMutation();
  if ("failure" in guarded) return guarded.failure;
  const { user, client } = guarded.session;

  const rawId = readSingleText(formData, "id");
  if (rawId === null) return { error: CONTACT_INVALID_INPUT };
  const id = rawId.trim();
  if (!id) return { error: "Contact id is required." };
  if (!isValidContactUuid(id)) return { error: CONTACT_INVALID_INPUT };

  try {
    const { data, error } = await client
      .from("contacts")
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
      return { error: "Unable to delete contact." };
    }
  } catch {
    return { error: "Unable to delete contact." };
  }

  revalidatePath("/workspace/contacts");
  return { message: "Contact deleted." };
};
