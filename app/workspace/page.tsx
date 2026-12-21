import { GuestSetup } from "@/app/login/GuestSetup";
import { sandboxEnabled } from "@/lib/supabase/sandbox.mjs";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { WorkspaceApplications } from "./WorkspaceApplications";
import { SignOutForm } from "./SignOutForm";
import { STAGES } from "@/domain/types";
import { loadWorkspaceApplications } from "@/lib/followups-query";
import { newYorkDate } from "@/lib/followups";
import { buildWorkspaceSnapshot } from "@/lib/workspace-snapshot";
import { WorkspaceSnapshot } from "./WorkspaceSnapshot";

export const dynamic = "force-dynamic";

type DbApplication = {
  id: string;
  company: string;
  role: string;
  stage: string;
  notes: string | null;
  posting_url: string | null;
  applied_date: string | null;
  follow_up_date: string | null;
  follow_up_completed: boolean;
};

export default async function WorkspacePage() {
  const configured = getSupabasePublicConfig() !== null;
  if (!configured) {
    return (
      <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">Secure workspace</h1>
          <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            Supabase is not configured. Add the public variables from
            <code className="mx-1">.env.example</code> before using this workspace.
          </div>
          <p className="mt-6 text-sm">
            <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/">Return to demo</Link>
          </p>
        </div>
      </main>
    );
  }

  const { user, error, client } = await getVerifiedUser({ readOnly: true });
  if (error || !user || !client) redirect("/login");

  const result = await loadWorkspaceApplications(client);

  if (result.error || result.applications === null) {
    return (
      <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">Secure workspace</h1>
          <div className="mt-4 rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-950">
            Unable to load applications right now.
          </div>
          <div className="mt-6">
            <SignOutForm />
          </div>
        </div>
      </main>
    );
  }

  const applications = (result.applications as DbApplication[]) ?? [];
  const asOf = new Date();
  const snapshot = buildWorkspaceSnapshot({
    rows: applications,
    totalCount: result.totalCount,
    complete: result.complete,
    asOf,
    followUpsAvailable: result.followUpsAvailable,
  });

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-2xl font-semibold">Secure workspace</h1>
            <p className="text-sm text-slate-600">
              Server-verified account. Private application records are isolated by Row Level Security.
            </p>
          </div>
          <SignOutForm />
        </div>
        <p className="text-sm"><Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/workspace/discover">{sandboxEnabled() ? "Discover fictional jobs" : "Discover real jobs"}</Link></p>
        {sandboxEnabled() && (
          <GuestSetup key={user.id + (user.is_anonymous ? "-email" : "-password")} id={user.id}
            complete={!user.is_anonymous && user.user_metadata?.sandbox_setup !== true} needsEmail={user.is_anonymous === true} />
        )}
        <WorkspaceSnapshot snapshot={snapshot} />
        <WorkspaceApplications
          applications={applications}
          stages={STAGES}
          today={newYorkDate(asOf)}
          followUpsAvailable={result.followUpsAvailable}
          followUpNotice={result.notice}
        />
        <p className="text-sm">
          <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/workspace/contacts">Recruiter contacts</Link>
        </p>
        <p className="text-sm">
          <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/workspace/resume-library">Resume Library</Link>
        </p>
        <p className="text-sm">
          <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/">Return to credential-free demo</Link>
        </p>
      </div>
    </main>
  );
}

export const metadata: Metadata = { title: "Private workspace" };
