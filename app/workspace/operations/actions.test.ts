import { beforeEach, expect, it, vi } from 'vitest';
import { recordEventAction } from './actions';
import { getVerifiedUser } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { revalidatePath } from 'next/cache';
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const id = '11111111-1111-4111-8111-111111111111';
const select = vi.fn(); const insert = vi.fn(); const from = vi.fn(); const lookup = vi.fn();
const form = () => { const f = new FormData(); f.set('applicationId', id); f.set('kind', 'portal_confirmation'); return f; };
beforeEach(() => {
  vi.resetAllMocks();
  insert.mockReturnValue({ select }); const q = { eq: () => q, limit: lookup }; from.mockReturnValue({ insert, select: () => q });
  lookup.mockResolvedValue({ data: [{ application_id: id, kind: 'portal_confirmation' }], error: null });
  select.mockResolvedValue({ data: [{ id: 'e1' }], error: null });
  vi.mocked(assertSameOrigin).mockResolvedValue(undefined);
  vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: { from } as never, error: null });
});
it('inserts an owner-scoped manual event and revalidates', async () => {
  expect(await recordEventAction({}, form())).toHaveProperty('message');
  expect(from).toHaveBeenCalledWith('application_events');
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: 'owner', application_id: id, kind: 'portal_confirmation', source: 'manual' }));
  expect(revalidatePath).toHaveBeenCalledWith('/workspace/operations');
});
it('rejects wrong origin, unverified sessions and invalid input before any insert', async () => {
  vi.mocked(assertSameOrigin).mockRejectedValueOnce(new Error());
  expect(await recordEventAction({}, form())).toHaveProperty('error');
  vi.mocked(getVerifiedUser).mockResolvedValueOnce({ user: null, client: null, error: new Error('x') });
  expect(await recordEventAction({}, form())).toHaveProperty('error');
  const bad = form(); bad.set('kind', 'authorized');
  expect(await recordEventAction({}, bad)).toHaveProperty('error');
  expect(insert).not.toHaveBeenCalled();
});
it('treats a duplicate as already recorded and hides other failure details', async () => {
  const withRef = () => { const f = form(); f.set('dedupeKey', 'mail-1'); return f; };
  select.mockResolvedValueOnce({ data: null, error: { code: '23505' } });
  expect(await recordEventAction({}, withRef())).toEqual({ message: 'That event was already recorded. Nothing changed.' });
  select.mockResolvedValueOnce({ data: null, error: { code: '23505' } });
  lookup.mockResolvedValueOnce({ data: [{ application_id: 'other', kind: 'employer_receipt' }], error: null });
  expect(await recordEventAction({}, withRef())).toMatchObject({ error: expect.stringContaining('different event') });
  select.mockResolvedValueOnce({ data: null, error: { code: '500', message: 'private' } });
  expect(await recordEventAction({}, form())).toMatchObject({ error: 'Unable to record the event.' });
  select.mockResolvedValueOnce({ data: [], error: null });
  expect(await recordEventAction({}, form())).toHaveProperty('error');
  select.mockRejectedValueOnce(new Error('private'));
  expect(await recordEventAction({}, form())).toMatchObject({ error: 'Unable to record the event.', values: { applicationId: id, kind: 'portal_confirmation' } });
  expect(revalidatePath).not.toHaveBeenCalled();
});
