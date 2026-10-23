"use server";

import { revalidatePath } from "next/cache";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { getVerifiedUser } from "@/lib/supabase/server";
import { isValidFollowUpDate, validateFollowUpValues } from "@/lib/followups";

export type FollowUpFormState = {
  error?: string;
  message?: string;
};

const readText = (formData: FormData, key: string): string => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

const readCompletion = (formData: FormData): boolean | null => {
  const values = formData.getAll("followUpCompleted");
  if (values.length !== 1) return null;
  const value = values[0];
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
};

export const updateFollowUpAction = async (
  _prev: FollowUpFormState,
  formData: FormData,
): Promise<FollowUpFormState> => {
  const id = readText(formData, "id");
  if (!id) return { error: "Application id is required." };

  const completed = readCompletion(formData);
  if (completed === null) return { error: "Completion must be true or false." };

  const dates = formData.getAll("followUpDate");
  if (dates.length > 1 || dates.some(value => typeof value !== "string")) {
    return { error: "Follow-up date must be a real YYYY-MM-DD date." };
  }
  const rawDate = readText(formData, "followUpDate");
  const date = rawDate || null;
  if (date !== null && !isValidFollowUpDate(date)) {
    return { error: "Follow-up date must be a real YYYY-MM-DD date." };
  }

  const validationError = validateFollowUpValues({ date, completed });
  if (validationError) return { error: validationError };

  try {
    await assertSameOrigin();
  } catch {
    return { error: "Invalid request origin." };
  }

  let verified: Awaited<ReturnType<typeof getVerifiedUser>>;
  try {
    verified = await getVerifiedUser();
  } catch {
    return { error: "You must be signed in." };
  }
  const { user, error: authError, client } = verified;
  if (authError || !user || !client) return { error: "You must be signed in." };

  try {
    const { data, error } = await client
      .from("applications")
      .update({ follow_up_date: date, follow_up_completed: completed })
      .eq("id", id)
      .eq("owner_id", user.id)
      .select("id");

    if (error || !data || data.length !== 1 || data[0].id !== id) {
      return { error: "Unable to update follow-up." };
    }
  } catch {
    return { error: "Unable to update follow-up." };
  }

  revalidatePath("/workspace");
  return { message: "Follow-up updated." };
};
