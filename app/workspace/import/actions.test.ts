import { beforeEach, expect, it, vi } from 'vitest';
import { commitImportAction } from './actions';
const m = vi.hoisted(() => ({ verify: vi.fn(), origin: vi.fn(), load: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: m.verify }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: m.origin }));
vi.mock('@/lib/operations-query', () => ({ loadOperationsRecords: m.load }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const csv = 'employer,title,requisition_id,evidence_kind\nAcme,Analyst,A-1,recruiter_reply\n';
const rpc = vi.fn();
const from = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  m.origin.mockResolvedValue(undefined);
  m.load.mockResolvedValue({ available: true, complete: true, apps: [], events: [] });
  rpc.mockResolvedValue({data: { applications: 1, events: 1 }, error: null});
  m.verify.mockResolvedValue({ user: { id: 'owner' }, client: { rpc, from } });
});
it('saves linked applications and events in one request for the signed-in owner', async () => {
  expect((await commitImportAction(csv, 'csv')).message).toBe('Saved 1 new application(s) and 1 event(s).');
  expect(rpc).toHaveBeenCalledTimes(1);
  const [name, {app_rows, event_rows}] = rpc.mock.calls[0];
  expect(name).toBe('import_application_records');
  expect(app_rows[0]).toMatchObject({ owner_id: 'owner', company: 'Acme' });
  expect(event_rows[0]).toMatchObject({ owner_id: 'owner', application_id: app_rows[0].id });
  expect(from).not.toHaveBeenCalled();
});
it('writes nothing for a bad origin, unsafe list or partial existing data', async () => {
  m.origin.mockRejectedValueOnce(Error()); expect((await commitImportAction(csv, 'csv')).error).toContain('origin');
  expect((await commitImportAction('employer,title\n,x\n', 'csv')).error).toContain('Nothing was saved');
  m.load.mockResolvedValueOnce({ available: true, complete: false, apps: [], events: [] });
  expect((await commitImportAction(csv, 'csv')).error).toContain('nothing was saved');
  expect(rpc).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});
it('never attempts a compensating delete on a failed or incomplete response', async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { code: '23514' } })
     .mockResolvedValueOnce({ data: {applications: 1, events: 0}, error: null });
  for (let i = 0; i < 2; i++) expect((await commitImportAction(csv, 'csv')).error).toContain('Check Operations');
  expect(from).not.toHaveBeenCalled();
});
it('reports an unknown outcome on a lost response for new and existing records', async () => {
  rpc.mockRejectedValue(new Error('network'));
  expect((await commitImportAction(csv, 'csv')).error).toContain('Check Operations');
  m.load.mockResolvedValueOnce({ available: true, complete: true, events: [], apps: [{ id: 'old', employer: 'Acme', title: 'Analyst', requisitionId: 'A-1', canonicalUrl: null, location: null, track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null }] });
  const error = (await commitImportAction(csv, 'csv')).error!;
  expect(error).toContain('Check Operations');
  expect(error).not.toContain('Nothing was saved');
  expect(rpc.mock.calls[1][1].app_rows).toEqual([]);
  expect(from).not.toHaveBeenCalled();
});
