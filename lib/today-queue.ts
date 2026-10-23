export const isStrictUuid = (value: unknown): value is string => typeof value === 'string' && value.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const isStrictDate = (value: unknown): value is string => {
    if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const [year, month, day] = value.split('-').map(Number);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
};
export function readTodayIntent(form: FormData): {
    id: string;
    date: string | null;
} | null {
    const single = (key: string) => { const values = form.getAll(key); return values.length === 1 && typeof values[0] === 'string' ? values[0] : null; };
    const id = single('id');
    const intent = single('intent');
    if (!isStrictUuid(id))
        return null;
    if (intent === 'clear' && form.getAll('date').length === 0)
        return { id, date: null };
    const date = single('date');
    return intent === 'schedule' && isStrictDate(date) ? { id, date } : null;
}
export function safePostingUrl(value: unknown): string | null {
    if (typeof value !== 'string' || !/^https?:\/\/[^/?#\\\s]+/.test(value) || /[\s\\\u0000-\u001f\u007f]/.test(value))
        return null;
    try {
        const url = new URL(value);
        return url.hostname && !url.username && !url.password && ['http:', 'https:'].includes(url.protocol) ? value : null;
    }
    catch {
        return null;
    }
}
export function selectTodayQueue<T extends {
    stage: string;
    planned_application_date: string | null;
}>(rows: T[], today: string): {
    today: T[];
    overdue: T[];
    other: T[];
} {
    const saved = rows.filter(row => row.stage === 'saved');
    return { today: saved.filter(row => row.planned_application_date === today), overdue: saved.filter(row => row.planned_application_date !== null && row.planned_application_date < today), other: saved.filter(row => row.planned_application_date === null || row.planned_application_date > today) };
}
