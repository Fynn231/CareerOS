import type { Metadata } from "next";
import Link from 'next/link';
import { STATIC_DEMO } from '@/lib/static-demo';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6 text-slate-900">
      <p className="text-xs uppercase tracking-[0.2em] text-teal-700">CareerOS</p>
      <h1 className="text-3xl font-semibold">Page not found</h1>
      {STATIC_DEMO && (
        <p className="text-slate-700">
          This is the static public demo. The private workspace (/login, /workspace) needs a Supabase
          backend, so it only runs locally and is not part of this site.
        </p>
      )}
      <p className="flex gap-6">
        <Link href="/" className="underline">Explore the quest deck</Link>
        <Link href="/tracker" className="underline">Classic tracker</Link>
      </p>
    </main>
  );
}

export const metadata: Metadata = { title: "Page not found" };
