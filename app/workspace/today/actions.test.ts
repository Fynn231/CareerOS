import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setEventDoneAction, updateTodayIntentAction } from './actions';
import { getVerifiedUser } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { revalidatePath } from 'next/cache';
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const id = '11111111-1111-4111-8111-111111111111';
const select = vi.fn();
const eq = vi.fn();
const update = vi.fn();
const from = vi.fn();
const form = (intent = 'schedule', date?: string) => { const f = new FormData(); f.set('id', id); f.set('intent', intent); if (date)
    f.set('date', date); return f; };
beforeEach(() => { vi.resetAllMocks(); const builder = { eq, select }; eq.mockReturnValue(builder); update.mockReturnValue(builder); from.mockReturnValue({ update }); select.mockResolvedValue({ data: [{ id }], error: null }); vi.mocked(assertSameOrigin).mockResolvedValue(undefined); vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: { from } as never, error: null }); });
it('schedules, reschedules and clears only planned date after verified ownership', async () => {
    for (const date of ['2026-10-22', '2026-11-01', null]) {
        expect(await updateTodayIntentAction({}, form(date ? 'schedule' : 'clear', date ?? undefined))).toHaveProperty('message');
        expect(update).toHaveBeenLastCalledWith({ planned_application_date: date });
    }
    expect(from).toHaveBeenCalledWith('applications');
    expect(eq).toHaveBeenCalledWith('id', id);
    expect(eq).toHaveBeenCalledWith('owner_id', 'owner');
    expect(select).toHaveBeenCalledWith('id');
    expect(vi.mocked(revalidatePath).mock.calls).toEqual(Array.from({ length: 3 }, () => [['/workspace/today'], ['/workspace']]).flat());
});
it('rejects malformed and duplicate input before querying', async () => {
    const invalid = [form(), form('clear', '2026-10-22')];
    const f = form('schedule', '2026-10-22');
    f.set('id', id + '\n');
    invalid.push(f);
    const d = form('clear');
    d.append('id', id);
    invalid.push(d);
    for (const value of invalid)
        expect(await updateTodayIntentAction({}, value)).toHaveProperty('error');
    expect(from).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
});
it('rejects wrong origin and unverified sessions', async () => {
    vi.mocked(assertSameOrigin).mockRejectedValueOnce(new Error());
    expect(await updateTodayIntentAction({}, form('clear'))).toHaveProperty('error');
    expect(getVerifiedUser).not.toHaveBeenCalled();
    vi.mocked(getVerifiedUser).mockResolvedValueOnce({ user: null, client: null, error: new Error('unauthorized') });
    expect(await updateTodayIntentAction({}, form('clear'))).toHaveProperty('error');
    expect(from).not.toHaveBeenCalled();
});
it('returns the same generic failure for zero/foreign rows, errors, missing column and exceptions', async () => {
    for (const result of [{ data: [], error: null }, { data: [{ id: 'foreign' }], error: null }, { data: [{ id }, { id }], error: null }, { data: null, error: { code: '42703' } }, { data: null, error: { message: 'private details' } }]) {
        select.mockResolvedValueOnce(result);
        expect(await updateTodayIntentAction({}, form('clear'))).toEqual({ error: 'Unable to update application plan.' });
    }
    select.mockRejectedValueOnce(new Error('private'));
    expect(await updateTodayIntentAction({}, form('clear'))).toEqual({ error: 'Unable to update application plan.' });
    expect(revalidatePath).not.toHaveBeenCalled();
});

describe('setEventDoneAction', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const form = (eventId: string, done = 'yes') => { const f = new FormData(); f.set('eventId', eventId); f.set('done', done); return f; };
  const stub = (rows: unknown[]) => {
    const q = { update: vi.fn(() => q), eq: vi.fn(() => q), in: vi.fn(() => q), select: vi.fn(async () => ({ data: rows, error: null })) };
    vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: { from: () => q } as never, error: null });
    return q;
  };
  it('changes only completed_at on the owner\'s completable event', async () => {
    const q = stub([{ id }]);
    expect((await setEventDoneAction({}, form(id))).message).toContain('Marked done');
    expect(q.update).toHaveBeenCalledWith({ completed_at: expect.any(String) });
    expect(q.eq).toHaveBeenCalledWith('owner_id', 'owner');
    expect(q.in).toHaveBeenCalledWith('kind', ['assessment_invite', 'interview_invite', 'recruiter_reply']);
    await setEventDoneAction({}, form(id, 'no'));
    expect(q.update).toHaveBeenLastCalledWith({ completed_at: null });
  });
  it('rejects a bad id and reports when nothing was updated', async () => {
    const q = stub([]);
    expect((await setEventDoneAction({}, form('x'))).error).toBe('Invalid request.');
    expect(q.update).not.toHaveBeenCalled();
    expect((await setEventDoneAction({}, form(id))).error).toContain('not updated');
  });
});
