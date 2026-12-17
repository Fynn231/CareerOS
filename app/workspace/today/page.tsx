import type { Metadata } from "next";
import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadTodayApplications } from '@/lib/today-queue-query';
import { newYorkDate } from '@/lib/followups';
import { withPolicyReasons } from '@/lib/policy-queue';
import { loadOperationsRecords } from '@/lib/operations-query';
import { rankToday } from '@/lib/application-records';
import { TodayQueue } from './TodayQueue';
export const dynamic = 'force-dynamic';
export default async function TodayPage() {
    const today = newYorkDate(new Date());
    if (!getSupabasePublicConfig())
        return <TodayQueue today={today} applications={null} available={false} complete={false} notice="Supabase is not configured. Today scheduling is unavailable until the public configuration is provided."/>;
    const { user, client, error } = await getVerifiedUser({ readOnly: true });
    if (error || !user || !client)
        redirect('/login');
    const result = await loadTodayApplications(client, user.id);
    // Deadlines, replies and blockers come from receipt events. A missing migration omits the panel;
    // a failed load is shown as an alert, never as "nothing needs attention".
    const ops = await withPolicyReasons(client, user.id, await loadOperationsRecords(client, user.id));
    const attention = ops.available && ops.apps
        ? { ...rankToday({ apps: ops.apps, events: ops.events, leads: [], now: new Date() }), complete: ops.complete }
        : ops.error ? { queue: [], blocked: [], complete: false, error: 'Receipt records could not be loaded, so deadlines and blockers are not shown. Reload to retry.' } : null;
    return <TodayQueue {...result} today={today} attention={attention}/>;
}

export const metadata: Metadata = { title: "Today" };
