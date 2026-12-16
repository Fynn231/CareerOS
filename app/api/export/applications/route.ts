import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
import { exportRecordsCsv } from '@/lib/records-export';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) => Response.json({ error }, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** Downloads the signed-in owner's records as CSV. Read-only; refuses rather than hand over a partial backup. */
export async function GET() {
  let verified;
  try { verified = await getVerifiedUser({ readOnly: true }); } catch { return fail('You must be signed in.', 401); }
  const { user, client, error } = verified;
  if (error || !user || !client) return fail('You must be signed in.', 401);
  const result = await loadOperationsRecords(client, user.id);
  if (!result.available || !result.apps || !result.complete) {
    return fail('Your records could not be fully loaded, so no file was made. Reload and try again. Very large lists can exceed the loading limit.', 503);
  }
  const day = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${exportRecordsCsv(result.apps, result.events)}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="careeros-records-${day}.csv"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
