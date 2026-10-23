import { isStrictDate, isStrictUuid } from './today-queue';
export type TodayApplication = {
    id: string;
    company: string;
    role: string;
    stage: string;
    posting_url: string | null;
    planned_application_date: string | null;
};
export type TodayQueryResult = {
    applications: TodayApplication[] | null;
    available: boolean;
    complete: boolean;
    error?: string;
    notice?: string;
};
type Response = {
    data?: unknown;
    count?: number | null;
    error?: {
        code?: string;
        message?: string;
    } | null;
};
type Builder = {
    select: (columns: string, options: {
        count: 'exact';
    }) => Builder;
    eq: (column: string, value: string) => Builder;
    order: (column: string, options: {
        ascending: boolean;
    }) => PromiseLike<Response>;
};
type Client = {
    from: (table: string) => unknown;
};
const failure = (): TodayQueryResult => ({ applications: null, available: false, complete: false, error: 'Unable to load application plans. Reload to retry.' });
function validRow(value: unknown): value is TodayApplication {
    if (!value || typeof value !== 'object')
        return false;
    const r = value as Record<string, unknown>;
    return isStrictUuid(r.id) && typeof r.company === 'string' && r.company.trim().length > 0 && typeof r.role === 'string' && r.role.trim().length > 0 && typeof r.stage === 'string' && ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn'].includes(r.stage) && (r.posting_url === null || typeof r.posting_url === 'string') && (r.planned_application_date === null || isStrictDate(r.planned_application_date));
}
export async function loadTodayApplications(client: Client, ownerId: string): Promise<TodayQueryResult> {
    try {
        const result = await (client.from('applications') as Builder).select('id, company, role, stage, posting_url, planned_application_date', { count: 'exact' }).eq('owner_id', ownerId).order('updated_at', { ascending: false });
        if (result.error) {
            const { code, message } = result.error;
            const missing = typeof message === 'string' && ((code === '42703' && /\bcolumn\s+(?:"?applications"?\.)?"?planned_application_date"?\s+does not exist\b/i.test(message)) || (code === 'PGRST204' && /could not find the ['"]planned_application_date['"] column\b.*\bschema cache\b/i.test(message)));
            return missing ? { applications: null, available: false, complete: false, notice: 'Today scheduling is unavailable until the database migration is applied. Your existing application tracker is unchanged.' } : failure();
        }
        if (!Array.isArray(result.data) || !result.data.every(validRow) || new Set(result.data.map(r => r.id)).size !== result.data.length)
            return failure();
        const count = result.count;
        return { applications: result.data, available: true, complete: typeof count === 'number' && Number.isInteger(count) && count >= 0 && count === result.data.length };
    }
    catch {
        return failure();
    }
}
