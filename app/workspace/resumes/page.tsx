import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  loadContactApplicationOptions,
  type ContactApplicationOption,
} from "@/lib/contacts-query";
import { loadWorkspaceResumeReferences } from "@/lib/resume-references-query";
import { ResumeReferencesWorkspace } from "./ResumeReferencesWorkspace";
import { SignOutForm } from "../SignOutForm";

export const dynamic = "force-dynamic";

export default async function ResumeReferencesPage() {
  const configured = getSupabasePublicConfig() !== null;
  if (!configured) {
    return (
      <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">Resume references</h1>
          <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            Supabase is not configured. Add the public variables from
            <code className="mx-1">.env.example</code> before using resume
            references.
          </div>
          <p className="mt-6 text-sm">
            <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/workspace">
              Return to workspace
            </Link>
          </p>
        </div>
      </main>
    );
  }

  const { user, error, client } = await getVerifiedUser({ readOnly: true });
  if (error || !user || !client) redirect("/login");

  const result = await loadWorkspaceResumeReferences(client);
  const options = result.available
    ? await loadContactApplicationOptions(client)
    : { applications: [] as ContactApplicationOption[], error: null };

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <p className="text-sm text-slate-600">
            Server-verified account. Private resume-reference metadata is
            isolated by Row Level Security. No document is uploaded or read.
          </p>
          <SignOutForm />
        </div>

        <ResumeReferencesWorkspace
          references={result.references}
          applications={options.applications ?? []}
          error={result.error}
          referencesAvailable={result.available}
          notice={result.notice}
          applicationOptionsError={options.error}
        />

        <p className="text-sm">
          <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/workspace">
            Return to workspace
          </Link>
        </p>
      </div>
    </main>
  );
}

export const metadata: Metadata = { title: "Résumés" };
