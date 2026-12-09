import { expect, it } from 'vitest';
import { readTodayIntent, isStrictDate, isStrictUuid, selectTodayQueue, safePostingUrl } from './today-queue';
const id = '11111111-1111-4111-8111-111111111111';
const form = (action = 'schedule', date?: string) => { const f = new FormData(); f.set('id', id); f.set('intent', action); if (date !== undefined)
    f.set('date', date); return f; };
it('accepts only literal UUIDs and real strict calendar dates', () => {
    expect(isStrictUuid(id)).toBe(true);
    for (const value of [id + '\n', ' ' + id, id + ' ', 'row-1'])
        expect(isStrictUuid(value)).toBe(false);
    for (const value of ['2024-02-29', '2000-02-29', '2026-10-22'])
        expect(isStrictDate(value)).toBe(true);
    for (const value of ['1900-02-29', '2026-02-29', '2026-04-31', '0000-01-01', '2026-10-22\n', ' 2026-10-22'])
        expect(isStrictDate(value)).toBe(false);
});
it('requires explicit clear and rejects duplicate or file-valued fields', () => {
    expect(readTodayIntent(form('schedule', '2026-10-22'))).toEqual({ id, date: '2026-10-22' });
    expect(readTodayIntent(form('clear'))).toEqual({ id, date: null });
    for (const f of [form(), form('schedule', ''), form('unknown'), form('clear', '2026-10-22')])
        expect(readTodayIntent(f)).toBeNull();
    for (const key of ['id', 'intent', 'date']) {
        const f = form('schedule', '2026-10-22');
        f.append(key, 'extra');
        expect(readTodayIntent(f)).toBeNull();
        const file = form('schedule', '2026-10-22');
        file.set(key, new File(['x'], 'x'));
        expect(readTodayIntent(file)).toBeNull();
    }
});
import { newYorkDate } from './followups';
it('buckets only saved jobs, separates overdue intent, and uses New York day boundaries', () => {
    const rows = [{ stage: 'saved', planned_application_date: '2026-10-22' }, { stage: 'saved', planned_application_date: null }, { stage: 'saved', planned_application_date: '2026-10-21' }, { stage: 'applied', planned_application_date: '2026-10-22' }];
    expect(newYorkDate(new Date('2026-10-22T03:59:59Z'))).toBe('2026-10-21');
    expect(newYorkDate(new Date('2026-10-22T04:00:00Z'))).toBe('2026-10-22');
    expect(selectTodayQueue(rows, '2026-10-22')).toEqual({ today: [rows[0]], other: [rows[1]], overdue: [rows[2]] });
    expect(rows[2].stage).toBe('saved');
});
it('returns original literal http(s) URLs only, never repaired or fabricated links', () => {
    for (const url of ['https://example.invalid/job?a=1#x', 'http://example.invalid/a'])
        expect(safePostingUrl(url)).toBe(url);
    for (const url of [null, '', 'javascript:alert(1)', 'data:text/html,x', '//example.invalid', ' https://example.invalid', 'https://example.invalid\n', 'https:example.invalid', 'https:///example.invalid', 'https:////example.invalid', 'https://?x', 'https://user:pass@example.invalid', 'https://example.invalid/ bad'])
        expect(safePostingUrl(url)).toBeNull();
});
