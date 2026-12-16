// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { GET } from './route';
const m = vi.hoisted(() => ({ verify: vi.fn(), load: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: m.verify }));
vi.mock('@/lib/operations-query', () => ({ loadOperationsRecords: m.load }));
const apps = [{ id: 'a', employer: 'Acme', title: 'Analyst', requisitionId: 'R-1', canonicalUrl: null, location: null, track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null }];
beforeEach(() => {
  vi.clearAllMocks();
  m.verify.mockResolvedValue({ user: { id: 'owner' }, client: {}, error: null });
  m.load.mockResolvedValue({ available: true, complete: true, apps, events: [] });
});
it('downloads the owner\'s own records as a private CSV attachment', async () => {
  const res = await GET();
  expect(res.status).toBe(200);
  expect(m.load).toHaveBeenCalledWith({}, 'owner');
  expect(res.headers.get('Content-Type')).toContain('text/csv');
  expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="careeros-records-\d{4}-\d{2}-\d{2}\.csv"$/);
  expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await res.text()).toContain('Acme,Analyst,R-1');
});
it('refuses when signed out or when the records are partial', async () => {
  m.verify.mockResolvedValueOnce({ user: null, client: null, error: new Error('x') });
  expect((await GET()).status).toBe(401);
  m.verify.mockRejectedValueOnce(new Error('x'));
  expect((await GET()).status).toBe(401);
  m.load.mockResolvedValueOnce({ available: true, complete: false, apps, events: [] });
  expect((await GET()).status).toBe(503);
  m.load.mockResolvedValueOnce({ available: false, complete: false, apps: null, events: [] });
  expect((await GET()).status).toBe(503);
});
