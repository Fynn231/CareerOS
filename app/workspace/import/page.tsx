import type { Metadata } from "next";
import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
import { ImportPreview } from './ImportPreview';

export const dynamic = 'force-dynamic';

export default async function ImportPage() {
  if (!getSupabasePublicConfig()) return <ImportPreview />;
  const { user, client, error } = await getVerifiedUser({ readOnly: true });
  if (error || !user || !client) redirect('/login');
  const current = await loadOperationsRecords(client, user.id);
  if (!current.available || !current.apps || !current.complete) {
    return <ImportPreview unavailable={current.notice ?? 'Your existing records could not be loaded, so saving is off. Reload to retry.'} />;
  }
  return <ImportPreview account={{ apps: current.apps, events: current.events }} />;
}

export const metadata: Metadata = { title: "Import preview" };
