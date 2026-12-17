// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { actionClient } from './action-client';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';
import { saveFact } from '@/app/workspace/prepare/fact-action';
import { loadFacts } from '@/lib/candidate-facts-server';
import { currentFacts, fieldFacts, claimFacts } from '@/lib/candidate-facts';
import { reviewFields } from '@/lib/preparation-review';

const auth = vi.hoisted(() => ({ session: vi.fn(), origin: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: auth.session }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: auth.origin }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

it('keeps corrections private, excludes planned credentials and never resurrects stale confirmed values', async () => {
  const { db } = await migratedDatabase();
  try {
    const other = await seedOwner(db);
    const { owner } = await seedOwner(db);
    const client = actionClient(db);
    auth.session.mockResolvedValue({ user: { id: owner }, client });
    const form = new FormData();
    for (const [key, value] of Object.entries({ owner_id: other.owner, key: 'city', value: 'Blue Harbor',
      category: 'field', provenance: 'owner_confirmed', revision: '0' })) form.set(key, value);
    auth.origin.mockRejectedValueOnce(new Error());
    expect((await saveFact(form)).error).toMatch(/origin/);
    expect(auth.session).not.toHaveBeenCalled();
    expect((await saveFact(form)).message).toBeTruthy();
    expect((await saveFact(form)).error).toMatch(/already exists/);
    const read = async () => currentFacts((await loadFacts(client, owner))!);
    expect(fieldFacts(await read())).toEqual({ city: 'Blue Harbor' });
    expect(reviewFields('city, constructor', await read()).check.ready).toBe(false);
    form.set('revision','2');
    expect((await saveFact(form)).error).toBeTruthy();
    form.set('revision','1');
    form.set('value','Lake Road');
    form.set('provenance','document');
    expect((await saveFact(form)).message).toBeTruthy();
    expect(fieldFacts(await read())).toEqual({});
    form.set('revision','0');
    form.set('category','planned');
    form.set('provenance','owner_confirmed');
    form.set('key','certificate');
    form.set('value','Orbital Analyst');
    expect((await saveFact(form)).message).toBeTruthy();
    expect(claimFacts(await read()).credentials).toEqual([]);
    expect(await loadFacts(client, owner)).toHaveLength(3);
    await expect(db.exec("update candidate_facts set value='overwrite'")).rejects.toThrow(/permission denied/);
    await expect(db.exec('delete from candidate_facts')).rejects.toThrow(/permission denied/);
    await asOwner(db, other.owner);
    expect(await loadFacts(client, owner)).toEqual([]);
    expect(await loadFacts(client, other.owner)).toEqual([]);
    await expect(db.query("insert into candidate_facts(owner_id,key,revision,category,value,provenance) values ($1,'x',1,'tool','test','document')",[owner])).rejects.toThrow(/row-level security/);
    await asOwner(db, null);
    expect(await loadFacts(client, owner)).toBeNull();
  } finally { await db.close(); }
}, 20000);
