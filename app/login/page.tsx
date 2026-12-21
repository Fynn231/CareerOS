import { GuestStart } from "./GuestSetup";
import { RecoveryForm } from "./RecoveryForm";
import styles from "./access.module.css";
import { sandboxEnabled, appOrigin, sandboxOrigin } from "@/lib/supabase/sandbox.mjs";
import type { Metadata } from "next";
import Link from "next/link";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string | string[]; recovery?: string }>;
}) {
  const resolved = (await Promise.resolve(searchParams ?? {})) as { error?: string | string[]; recovery?: string };
  const authError = Array.isArray(resolved.error) ? resolved.error[0] : resolved.error;
  const showAuthError = authError === "auth";
  const config = getSupabasePublicConfig();
  const configured = config !== null;
  const local = sandboxEnabled() && config?.url === sandboxOrigin && process.env.APP_ORIGIN === appOrigin;

  return (
    <main className={styles.scene}>
      <div className={styles.card}>
        <p className={styles.brand}>CareerOS</p>
        <h1 className="text-2xl font-semibold">Secure workspace</h1>
        {configured && sandboxEnabled() && <p role="note">Local sandbox · Fictional accounts only</p>}
        <p className="mt-1 text-sm text-slate-600">
          Pick up your search with your saved roles, résumés and next steps.
        </p>
        {showAuthError && (
          <div className="mt-4 rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-950">
            Unable to complete authentication. Try again.
          </div>
        )}
        {configured ? (
          local && resolved.recovery === "finish" ? <RecoveryForm finish /> :
          <><LoginForm recovery={local && <details>
            <summary className="min-h-11 cursor-pointer py-3 underline">Forgot password?</summary>
            <RecoveryForm />
          </details>} />{sandboxEnabled() && <GuestStart />}</>
        ) : (
          <div className="mt-6 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            Supabase is not configured. Add the public variables from
            <code className="mx-1">.env.example</code>
            before using this workspace.
          </div>
        )}
        <p className="mt-6 text-sm">
          <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/">
            Return to the credential-free demo
          </Link>
        </p>
      </div>
    </main>
  );
}

export const metadata: Metadata = { title: "Account access" };
