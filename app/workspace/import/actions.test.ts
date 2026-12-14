import { beforeEach, expect, it, vi } from 'vitest';
import { commitImportAction } from './actions';
const m = vi.hoisted(() => ({ verify: vi.fn(), origin: vi.fn(), load: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: m.verify }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: m.origin }));
vi.mock('@/lib/operations-query', () => ({ loadOperationsRecords: m.load }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const csv = 'employer,title,requisition_id,evidence_kind\nAcme,Analyst,A-1,recruiter_reply\n';
let appInsert: ReturnType<typeof vi.fn>, eventInsert: ReturnType<typeof vi.fn>, remove: ReturnType<typeof vi.fn>;
const echo = (rows: unknown[]) => ({ select: async () => ({ data: rows.map((_, i) => ({ id: i })), error: null }) });
beforeEach(() => {
  vi.clearAllMocks();
  m.origin.mockResolvedValue(undefined);
  m.load.mockResolvedValue({ available: true, complete: true, apps: [], events: [] });
  appInsert = vi.fn(echo); eventInsert = vi.fn(echo);
  const q = { in: () => q, eq: () => q, select: async () => ({ data: [{ id: 1 }], error: null }) };
  remove = vi.fn(() => q);
  m.verify.mockResolvedValue({ user: { id: 'owner' }, client: { from: (t: string) => t === 'applications' ? { insert: appInsert, delete: remove } : { insert: eventInsert } } });
});
it('saves applications then events for the signed-in owner', async () => {
  expect((await commitImportAction(csv, 'csv')).message).toBe('Saved 1 new application(s) and 1 event(s).');
  expect(appInsert.mock.calls[0][0][0]).toMatchObject({ owner_id: 'owner', company: 'Acme' });
  expect(eventInsert.mock.calls[0][0][0]).toMatchObject({ owner_id: 'owner', application_id: appInsert.mock.calls[0][0][0].id });
});
it('writes nothing for a bad origin, unsafe list or partial existing data', async () => {
  m.origin.mockRejectedValueOnce(Error()); expect((await commitImportAction(csv, 'csv')).error).toContain('origin');
  expect((await commitImportAction('employer,title\n,x\n', 'csv')).error).toContain('Nothing was saved');
  m.load.mockResolvedValueOnce({ available: true, complete: false, apps: [], events: [] });
  expect((await commitImportAction(csv, 'csv')).error).toContain('nothing was saved');
  expect(appInsert).not.toHaveBeenCalled(); expect(eventInsert).not.toHaveBeenCalled();
});
it('removes the new applications when their events fail', async () => {
  eventInsert.mockReturnValue({ select: async () => ({ data: null, error: { code: '23514' } }) });
  expect((await commitImportAction(csv, 'csv')).error).toContain('removed again');
  expect(remove).toHaveBeenCalledTimes(1);
});
it('cleans up when the events request throws, and does not claim nothing was saved when existing records were touched', async () => {
  eventInsert.mockImplementation(() => { throw new Error('network'); });
  expect((await commitImportAction(csv, 'csv')).error).toContain('removed again');
  expect(remove).toHaveBeenCalledTimes(1);
  m.load.mockResolvedValueOnce({ available: true, complete: true, events: [], apps: [{ id: 'old', employer: 'Acme', title: 'Analyst', requisitionId: 'A-1', canonicalUrl: null, location: null, track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null }] });
  const error = (await commitImportAction(csv, 'csv')).error!;
  expect(error).toContain('Check Operations');
  expect(error).not.toContain('Nothing was saved');
});
