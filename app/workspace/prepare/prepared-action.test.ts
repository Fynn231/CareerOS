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
let rpc: ReturnType<typeof vi.fn>;
const setup = (over: { stage?: string; selection?: unknown; rpcResult?: unknown } = {}) => {
  rpc = vi.fn(async () => over.rpcResult ?? { data: 'recorded', error: null });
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
    const q: Record<string, unknown> = { select: () => q, eq: () => q, maybeSingle: async () => rows[name] };
    return q;
  };
  vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: { from: table, rpc } as never, error: null });
};
beforeEach(() => { vi.resetAllMocks(); vi.mocked(assertSameOrigin).mockResolvedValue(undefined); });
it('records prepared with the résumé read from the account, once per résumé', async () => {
  setup();
  expect((await markPrepared(form())).message).toContain('Marked ready');
  expect(rpc).toHaveBeenCalledWith('record_prepared', {p_job: id, p_document: doc, p_fields: {}, p_rules: []});
});
it('only reports an existing mark after the database has rechecked the selection', async () => {
  setup({ rpcResult: { data: 'already', error: null } });
  expect((await markPrepared(form())).message).toContain('Already marked ready');
  expect(rpc).toHaveBeenCalledTimes(1);
});
it.each(['changed', 'blocked', null, 'unexpected'])('never reports a successful write for %s', async data => {
  setup({rpcResult:{data,error:null}});
  expect((await markPrepared(form())).error).toBeTruthy();
});
it('reports a failed rpc', async () => {
  setup({ rpcResult: { data: null, error: { code: '23514' } } });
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
  expect(rpc).not.toHaveBeenCalled();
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
    expect(rpc).not.toHaveBeenCalled();
  });
