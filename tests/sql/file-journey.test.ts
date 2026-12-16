// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/resume-library/route';
import { GET } from '@/app/api/resume-library/[id]/file/route';
import { DELETE } from '@/app/api/resume-library/[id]/route';
import { saveResumeSelection } from '@/app/workspace/resume-library/actions';
import { DOCX_MIME } from '@/lib/resume-library';
import { appOrigin } from '@/lib/supabase/sandbox.mjs';
import { docxFixture } from '../resume-library/fixtures';
import { resumePdf } from '../../scripts/sandbox/fixtures.mjs';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';
import { actionClient } from './action-client';

const boundary = vi.hoisted(() => ({ session: vi.fn(), headers: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: boundary.session }));
vi.mock('next/headers', () => ({ headers: boundary.headers }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it('uploads, selects, previews and downloads the exact private bytes before isolated cleanup', async () => {
  vi.stubEnv('APP_ORIGIN', appOrigin);
  boundary.headers.mockResolvedValue(new Headers({ origin: appOrigin, host: new URL(appOrigin).host }));
  const { db } = await migratedDatabase();
  try {
    const a = await seedOwner(db);
    const b = await seedOwner(db);
    const client = actionClient(db);
    const login = async (id: string | null) => {
      await asOwner(db, id);
      boundary.session.mockResolvedValue({ user: id ? { id } : null, client, error: null });
    };
    const application = a.rows.applications[1].id;
    for (const [filename, mime, bytes] of [
      ['sample.pdf', 'application/pdf', resumePdf()],
      ['sample.docx', DOCX_MIME, docxFixture()],
    ] as const) {
      await login(a.owner);
      const body = new FormData();
      body.set('friendlyName', 'Fictional operations');
      body.set('versionLabel', 'Review copy');
      body.set('file', new File([Uint8Array.from(bytes)], filename, { type: mime }));
      const endpoint = appOrigin + '/api/resume-library';
      const post = () => POST(new Request(endpoint, { method: 'POST', body }));
      boundary.headers.mockResolvedValueOnce(new Headers());
      expect((await post()).status).toBe(403);
      const uploaded = await post();
      expect(uploaded.status).toBe(201);
      const { id } = await uploaded.json();
      const ctx = { params: Promise.resolve({ id }) };
      const path = endpoint + '/' + id;
      const read = (suffix = '') => GET(new Request(path + '/file' + suffix), ctx);
      const remove = () => DELETE(new Request(path, { method: 'DELETE', headers: { 'X-Confirm-Delete': id } }), ctx);
      const select = new FormData();
      select.set('applicationId', application);
      select.set('documentId', id);
      expect(await saveResumeSelection(select)).toHaveProperty('message');
      const preview = await read();
      expect(preview.status).toBe(200);
      expect(preview.headers.get('Cache-Control')).toBe('private, no-store');
      if (mime === DOCX_MIME) {
        expect(preview.headers.get('Content-Type')).toMatch(/^text\/plain/);
        expect(await preview.text()).toContain('<script>synthetic</script>');
      } else expect(Buffer.from(await preview.arrayBuffer()).equals(bytes)).toBe(true);

      await login(b.owner);
      expect((await read()).status).toBe(404);
      expect((await remove()).status).toBe(404);
      await login(null);
      expect((await read()).status).toBe(401);
      expect((await remove()).status).toBe(401);
      await login(a.owner);
      const original = await read('?download=1');
      expect(original.headers.get('Content-Disposition')).toContain('attachment');
      expect(Buffer.from(await original.arrayBuffer()).equals(bytes)).toBe(true);

      // A bad read of exactly the right size must still fail integrity verification.
      const bad = Uint8Array.from(bytes);
      bad[bad.length - 1] ^= 1;
      const broken = { ...client, storage: { from: () => ({ download: async () => ({ data: new Blob([bad]) }) }) } };
      boundary.session.mockResolvedValueOnce({ user: { id: a.owner }, client: broken, error: null });
      expect((await read('?download=1')).status).toBe(503);
      expect((await remove()).status).toBe(200);
      expect((await read()).status).toBe(404);
      expect((await db.query('select * from application_resume_selections where application_id=$1', [application])).rows).toHaveLength(0);
      expect((await db.query('select stage from applications where id=$1', [application])).rows).toEqual([{ stage: 'applied' }]);
      expect((await db.query('select name from storage.objects')).rows).toEqual([{ name: a.rows.resume_documents[0].object_path }]);
    }
  } finally { await db.close(); }
});
