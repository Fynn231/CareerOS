import { expect, it, vi } from 'vitest';
import { loadTodayApplications } from './today-queue-query';
const row = { id: '11111111-1111-4111-8111-111111111111', company: 'Fictional Co', role: 'Engineer', stage: 'saved', posting_url: null, planned_application_date: null };
const setup = (response: unknown) => { const order = vi.fn().mockResolvedValue(response); const eq = vi.fn(() => ({ order })); const select = vi.fn(() => ({ eq })); const from = vi.fn(() => ({ select })); return { client: { from }, from, select, eq, order }; };
it('loads owner-scoped exact-count rows without pretending a truncated response is complete', async () => {
    const q = setup({ data: [row], count: 1, error: null });
    expect(await loadTodayApplications(q.client, 'owner')).toMatchObject({ applications: [row], available: true, complete: true });
    expect(q.eq).toHaveBeenCalledWith('owner_id', 'owner');
    expect(q.select).toHaveBeenCalledWith('id, company, role, stage, posting_url, planned_application_date', { count: 'exact' });
    for (const count of [null, undefined, 2, 0, -1, 1.5]) {
        const q = setup({ data: [row], count });
        expect(await loadTodayApplications(q.client, 'owner')).toMatchObject({ complete: false, available: true });
    }
});
it('does not disguise missing column, invalid data, error or null response as empty', async () => {
    const q = setup({ data: null, error: { code: '42703', message: 'column applications.planned_application_date does not exist' } });
    expect(await loadTodayApplications(q.client, 'owner')).toMatchObject({ available: false, applications: null, notice: expect.stringMatching(/migration/) });
    for (const response of [{ data: null }, { data: [{ ...row, planned_application_date: '2026-02-30' }] }, { data: [{ ...row, id: row.id + '\n' }] }, { data: [row, row] }, { data: [{ ...row, stage: 'fictional' }] }, { data: [], error: { message: 'private' } }]) {
        expect(await loadTodayApplications(setup(response).client, 'owner')).toMatchObject({ applications: null, available: false, error: expect.any(String), complete: false });
    }
    const thrown = setup({});
    thrown.order.mockRejectedValueOnce(new Error('private'));
    expect(await loadTodayApplications(thrown.client, 'owner')).toHaveProperty('error', expect.any(String));
});
it('recognizes a real complete empty result only with exact zero count', async () => { expect(await loadTodayApplications(setup({ data: [], count: 0 }).client, 'owner')).toMatchObject({ applications: [], complete: true, available: true }); });
