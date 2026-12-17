import { beforeEach, expect, it, vi } from 'vitest';
import { markPrepared } from './prepared-action';
import { getVerifiedUser } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/lib/security/same-origin';
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const id = '11111111-1111-4111-8111-111111111111';
const doc = '22222222-2222-4222-8222-222222222222';
const form = (value = id) => { const f = new FormData(); f.set('applicationId', value); f.set('documentId', doc); f.set('fields', 'reviewed'); f.set('legal', 'none'); f.set('keys', ''); return f; };
let insert: ReturnType<typeof vi.fn>;
const setup = (over: { stage?: string; selection?: unknown; insertResult?: unknown; latest?: unknown } = {}) => {
  insert = vi.fn(() => ({ select: async () => over.insertResult ?? { data: [{ id: 'e' }], error: null } }));
  const table = (name: string) => {
    if (name === 'operating_policy' || name === 'candidate_facts') {
      const result = {select:()=>result, eq:()=>result, order:async()=>({data:[],count:0,error:null})};
      return result;
    }
    const rows: Record<string, unknown> = {
      applications: { data: { id, stage: over.stage ?? 'saved' }, error: null },
      application_resume_selections: { data: 'selection' in over ? over.selection : { resume_document_id: doc }, error: null },
      resume_documents: { data: { id: doc, friendly_name: 'Analyst résumé', version_label: 'v3' }, error: null },
    };
    const q: Record<string, unknown> = { select: () => q, eq: () => q, maybeSingle: async () => rows[name], insert, order: () => q, limit: async () => ({ data: over.latest ?? [], error: null }) };
    return q;
  };
  vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: { from: table } as never, error: null });
};
beforeEach(() => { vi.resetAllMocks(); vi.mocked(assertSameOrigin).mockResolvedValue(undefined); });
it('records prepared with the résumé read from the account, once per résumé', async () => {
  setup();
  expect((await markPrepared(form())).message).toContain('Marked ready');
  expect(insert).toHaveBeenCalledWith({ application_id: id, owner_id: 'owner', kind: 'prepared', source: 'manual',
    dedupe_key: expect.stringMatching(new RegExp(`^prepared:${id}:${doc}:[0-9a-f-]{36}$`)), resume_document_id: doc, resume_version_label: 'Analyst résumé — v3', detail: { policy: [] } });
});
it('is a no-op only when the latest ready record already names this résumé', async () => {
  setup({ latest: [{ resume_document_id: doc }] });
  expect((await markPrepared(form())).message).toContain('Already marked ready');
  expect(insert).not.toHaveBeenCalled();
  setup({ latest: [{ resume_document_id: '33333333-3333-4333-8333-333333333333' }] });
  expect((await markPrepared(form())).message).toContain('Marked ready to submit');
  expect(insert).toHaveBeenCalledTimes(1);
});
it('reports a failed insert', async () => {
  setup({ insertResult: { data: null, error: { code: '23514' } } });
  expect((await markPrepared(form())).error).toContain('Not marked ready');
});
it('refuses without a saved résumé, past the saved stage, or with bad input', async () => {
  setup({ selection: null });
  expect((await markPrepared(form())).error).toContain('Save a résumé choice first');
  setup({ stage: 'applied' });
  expect((await markPrepared(form())).error).toContain('past that stage');
  expect((await markPrepared(form('nope'))).error).toBe('Choose a saved application.');
  vi.mocked(assertSameOrigin).mockRejectedValueOnce(Error());
  expect((await markPrepared(form())).error).toBe('Invalid request origin.');
  expect(insert).not.toHaveBeenCalled();
});

it.each([['fields', 'waiting'], ['legal', 'waiting'], ['legal', 'true'], ['documentId', 'bad']])(
  'rejects incomplete or forged %s (%s), including duplicate parameters', async (field, value) => {
    setup();
    const request = form();
    request.set('ready', 'true');
    request.append(field, value);
    expect((await markPrepared(request)).error).toBeTruthy();
    request.set(field, value);
    expect((await markPrepared(request)).error).toBeTruthy();
    request.delete(field);
    expect((await markPrepared(request)).error).toBeTruthy();
    expect(insert).not.toHaveBeenCalled();
  });
