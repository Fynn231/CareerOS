// @vitest-environment node
import { it,expect } from 'vitest';
import { migratedDatabase,seedOwner,asOwner } from './sandbox';
import { loadProgress,progressFor } from '@/lib/submission-progress';
import { actionClient } from './action-client';

it('distinguishes explicit owner credit from confirmation and preserves one award on repeat or rejection',async()=>{
 const {db}=await migratedDatabase();
 try {
  const other=await seedOwner(db);
  const {owner,rows}=await seedOwner(db);
  const job=rows.applications[0].id, second=rows.applications[1].id;
  const balance=()=>loadProgress(actionClient(db),owner);
  const event=(id:string,kind:string,source='manual')=>db.query(
    'insert into application_events(owner_id,application_id,kind,source) values ($1,$2,$3,$4)',[owner,id,kind,source]);
  expect(await balance()).toEqual({total:0,level:1,within:0});
  await db.query("update applications set stage='applied', applied_date='2026-01-01' where id=$1",[job]);
  await event(job,'prepared');
  await event(job,'employer_receipt','import');
  expect((await balance())?.total).toBe(0);
  await db.query("update applications set stage='saved' where id=$1",[job]);
  await db.query("update applications set stage='applied', applied_date='2026-01-01', reported_submission_date='2026-01-01' where id=$1",[job]);
  expect((await balance())?.total).toBe(20);
  await event(job,'employer_receipt');
  await event(job,'portal_confirmation');
  await event(job,'rejection');
  await db.query("update applications set stage='rejected' where id=$1",[job]);
  expect((await db.query('select basis,points from submission_progress')).rows).toEqual([{basis:'owner_report',points:20}]);
  await db.query("update applications set track='side_income' where id=$1",[second]);
  await event(second,'employer_receipt');
  expect((await balance())?.total).toBe(20);
  await db.query("update applications set track='main' where id=$1",[second]);
  await event(second,'portal_confirmation');
  await event(second,'employer_receipt');
  expect((await balance())?.total).toBe(40);
  await db.query('delete from applications where id=$1',[job]);
  const replacement=await db.query<{id:string}>("insert into applications(owner_id,company,role,stage,requisition_id) values ($1,'Lantern Vale Labs','New title','saved','lv-12') returning id",[owner]);
  await event(replacement.rows[0].id,'employer_receipt');
  expect((await balance())?.total).toBe(40);
  for (const query of ["insert into submission_progress default values","delete from submission_progress","update submission_progress set points=20"])
    await expect(db.query(query)).rejects.toMatchObject({code:'42501'});
  await asOwner(db,other.owner);
  expect((await db.query('select * from submission_progress')).rows).toEqual([]);
  await asOwner(db,null);
  await expect(db.query('select * from submission_progress')).rejects.toMatchObject({code:'42501'});
 } finally {await db.close();}
});

it('levels every 100 points and never treats invalid counts as zero',()=>{
 expect(progressFor(5)).toEqual({total:100,level:2,within:0});
 expect(progressFor(11)).toEqual({total:220,level:3,within:20});
 expect(progressFor(-1)).toBeNull();
});
