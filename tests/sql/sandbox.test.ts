// @vitest-environment node
import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';

it('replays all migrations twice on fresh databases and isolates the fictional seed under RLS', async () => {
  for (let i = 0; i < 2; i++) {
    const { db, migrations } = await migratedDatabase();
    try {
      expect(migrations.length).toBeGreaterThanOrEqual(10);
      expect((await db.query("select has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE') as allowed")).rows)
        .toEqual([{ allowed: false }]);
      const first = await seedOwner(db);
      const second = await seedOwner(db);
      for (const [self, other] of [[first, second], [second, first]]) {
        await asOwner(db, self.owner);
        for (const [table, records] of Object.entries(self.rows)) {
          expect((await db.query(`select owner_id from ${table}`)).rows)
            .toEqual(records.map(() => ({ owner_id: self.owner })));
        }
        const files = await db.query<{name: string; bytes: Uint8Array}>('select name, bytes from storage.objects');
        expect(files.rows).toHaveLength(1);
        const doc = self.rows.resume_documents[0];
        expect(files.rows[0].name).toBe(doc.object_path);
        expect(createHash('sha256').update(files.rows[0].bytes).digest('hex')).toBe(doc.sha256);
        for (const table of ['applications', 'contacts', 'resume_documents', 'application_resume_selections']) {
          expect((await db.query(`delete from ${table} where owner_id=$1 returning owner_id`, [other.owner])).rows).toEqual([]);
        }
        expect((await db.query('delete from storage.objects where name=$1 returning name',
          [other.rows.resume_documents[0].object_path])).rows).toEqual([]);
        await expect(db.query("insert into contacts(owner_id,name) values ($1,'Fictional')", [other.owner]))
          .rejects.toMatchObject({ code: '42501' });
        await expect(db.query('update application_resume_selections set resume_document_id=$1',
          [other.rows.resume_documents[0].id])).rejects.toMatchObject({ code: '23503' });
      }
      await asOwner(db, null);
      for (const table of [...Object.keys(first.rows), 'storage.objects']) {
        await expect(db.query(`select * from ${table}`)).rejects.toMatchObject({ code: '42501' });
      }
    } finally { await db.close(); }
  }
});
