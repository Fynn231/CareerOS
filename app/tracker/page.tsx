import type { Metadata } from "next";
import Link from 'next/link';
import { TrackerApp } from '@/components/TrackerApp';
import { STATIC_DEMO } from '@/lib/static-demo';

export default function TrackerPage() {
  return <><nav aria-label="Demo modes" className="bg-[var(--header-bg)] px-6 py-3 text-sm text-[var(--header-text)]"><Link href="/" className="inline-flex min-h-11 items-center underline">← Explore the quest deck</Link>{!STATIC_DEMO && <Link href="/prepare" prefetch={false} className="inline-flex min-h-11 items-center underline ml-6">Application prep</Link>}</nav><TrackerApp /></>;
}

export const metadata: Metadata = { title: "Classic tracker (demo)" };
