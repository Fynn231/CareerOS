"use server";

import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { getAppOrigin } from "@/lib/security/origin";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { sandboxEnabled, sandboxOrigin, appOrigin, sandboxFetch } from "@/lib/supabase/sandbox.mjs";
import type { AuthFormState } from "./actions";

const denied = { error: "Password recovery requires the local sandbox." };
const retry = { error: "Unable to reset the password. Request a new link in this browser." };
const sent = { message: "If that account exists, open the link in the local mail viewer in this browser within ten minutes." };
const cookie = { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" } as const;
const verifier = "sandbox-reset-code-verifier";
const fictional = /^[a-z0-9][a-z0-9._+-]{0,63}@example\.test$/i;

function field(form: FormData, name: string) {
  const values = form.getAll(name);
  return values.length === 1 && typeof values[0] === "string" ? values[0] : "";
}

// Keep recovery isolated from normal sign-in and guest cookies. Only the PKCE
// verifier crosses requests. The exchanged session lives in this action alone.
async function recoveryClient(proof?: string) {
  await assertSameOrigin();
  const config = getSupabasePublicConfig();
  if (!sandboxEnabled() || getAppOrigin() !== appOrigin || config?.url !== sandboxOrigin) return null;
  const store = new Map<string, string>();
  if (proof) store.set(verifier, proof);
  const client = createClient(config.url, config.anonKey, {
    global: { fetch: sandboxFetch },
    auth: {
      flowType: "pkce", storageKey: "sandbox-reset", detectSessionInUrl: false, autoRefreshToken: false,
      storage: {
        getItem: key => store.get(key) ?? null,
        setItem: (key, value) => { store.set(key, value); },
        removeItem: key => { store.delete(key); },
      },
    },
  });
  return { auth: client.auth, store };
}

export async function requestReset(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const client = await recoveryClient().catch(() => null);
  if (!client) return denied;
  const email = field(form, "email").trim().toLowerCase();
  if (!fictional.test(email)) return { error: "Use a fictional address ending in @example.test." };
  const jar = await cookies();
  jar.set("reset-code", "", { ...cookie, path: "/login", maxAge: 0 });
  jar.set("reset-proof", "", { ...cookie, maxAge: 0 });
  try {
    const response = await client.auth.resetPasswordForEmail(email, { redirectTo: appOrigin + "/auth/callback" });
    const proof = client.store.get(verifier);
    if (!response.error && proof) jar.set("reset-proof", proof, cookie);
  } catch { /* Do not disclose account existence or provider errors. */ }
  return sent;
}

export async function finishReset(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const jar = await cookies();
  const proof = jar.get("reset-proof")?.value;
  const code = jar.get("reset-code")?.value;
  const client = await recoveryClient(proof).catch(() => null);
  if (!client) return denied;
  if (!proof || !code) return retry;
  const password = field(form, "password");
  if (password.length < 8 || password !== field(form, "confirmPassword")) {
    return { error: "Enter two matching passwords of at least 8 characters." };
  }
  jar.set("reset-proof", "", { ...cookie, maxAge: 0 });
  jar.set("reset-code", "", { ...cookie, path: "/login", maxAge: 0 });
  try {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session || !("redirectType" in data) || data.redirectType !== "recovery") return retry;
    const verified = await client.auth.getUser(data.session.access_token);
    const user = verified.data.user;
    if (verified.error || !user?.id || user.id !== data.user.id || user.is_anonymous ||
        !user.email_confirmed_at || !fictional.test(user.email ?? "")) return retry;
    const result = await client.auth.updateUser({ password });
    if (result.error || result.data.user?.id !== user.id) return retry;
    return { message: "Password saved. Sign in with your new password." };
  } catch { return retry; }
  finally { await client.auth.signOut({ scope: "local" }).catch(() => {}); }
}
