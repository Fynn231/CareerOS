import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  loadContactApplicationOptions,
  loadWorkspaceContacts,
  type ContactApplicationOption,
} from "@/lib/contacts-query";
import { ContactsWorkspace } from "./ContactsWorkspace";
import { sandboxEnabled } from "@/lib/supabase/sandbox.mjs";
import { SignOutForm } from "../SignOutForm";

export const dynamic = "force-dynamic";

export default async function ContactsPage({ searchParams }: { searchParams?: Promise<{ application?: string | string[] }> }) {
  const requested = (await searchParams)?.application;
  const configured = getSupabasePublicConfig() !== null;
  if (!configured) {
    return (
      <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">Contacts</h1>
          <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            Supabase is not configured. Add the public variables from
            <code className="mx-1">.env.example</code> before using contacts.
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

  const result = await loadWorkspaceContacts(client);
  const options = result.contactsAvailable
    ? await loadContactApplicationOptions(client)
    : { applications: [] as ContactApplicationOption[], error: null };

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <p className="text-sm text-slate-600">
            Server-verified account. Private contact records are isolated by Row
            Level Security.
          </p>
          <SignOutForm />
        </div>

        <ContactsWorkspace
          showDirectory={sandboxEnabled()}
          initialApplicationId={typeof requested === "string" && options.applications?.some(row => row.id === requested) ? requested : ""}
          contacts={result.contacts}
          applications={options.applications ?? []}
          error={result.error ?? options.error}
          contactsAvailable={result.contactsAvailable}
          notice={result.notice}
        />

        {options.error && (
          <p role="status" className="text-sm text-amber-800">
            Application links are unavailable right now.
          </p>
        )}

        <p className="text-sm">
          <Link className="inline-flex min-h-11 items-center text-teal-700 underline" href="/workspace">
            Return to workspace
          </Link>
        </p>
      </div>
    </main>
  );
}

export const metadata: Metadata = { title: "Recruiter contacts" };
