import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadTodayApplications } from '@/lib/today-queue-query';
import { newYorkDate } from '@/lib/followups';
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
    return <TodayQueue {...result} today={today}/>;
}
