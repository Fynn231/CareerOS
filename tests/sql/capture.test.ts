// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect,it,vi,afterEach} from 'vitest';
import {actionClient} from './action-client';
import {seedOwner,migratedDatabase,asOwner} from './sandbox';
import {appOrigin,sandboxOrigin} from '@/lib/supabase/sandbox.mjs';
import {saveCapture} from '@/app/workspace/capture/action';
const boundary=vi.hoisted(()=>({session:vi.fn(),headers:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:boundary.session}));
vi.mock('next/headers',()=>({headers:boundary.headers}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});

it('persists only a reviewed local lead, scopes duplicates to its owner and never applies or fetches the link',async()=>{
  const {db}=await migratedDatabase();
  try {
    await db.exec(readFileSync('scripts/sandbox/capture.sql','utf8'));
    const other=await seedOwner(db);
    const {owner}=await seedOwner(db);
    const network=vi.fn(()=>{throw Error('Unexpected egress');});
    vi.stubGlobal('fetch',network);
    const url='https://jobs.example.test/roles/17';
    const form=new FormData();
    for(const [key,value] of Object.entries({company:'Silver Orchard',role:'Analyst',url,owner_id:other.owner,stage:'applied',intent:'save'}))form.set(key,value);
    const save=()=>saveCapture(owner,{},form);
    expect((await save()).error).toMatch(/sandbox/i);
    vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX','1');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','sb_publishable_fixture');
    vi.stubEnv('APP_ORIGIN',appOrigin);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://other.example.test');
    expect((await save()).error).toMatch(/sandbox/i);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',sandboxOrigin);
    boundary.headers.mockResolvedValue(new Headers({host:new URL(appOrigin).host,origin:'https://other.example.test'}));
    expect((await save()).error).toMatch(/origin/);
    expect(boundary.session).not.toHaveBeenCalled();
    boundary.headers.mockResolvedValue(new Headers({host:new URL(appOrigin).host,origin:appOrigin}));
    boundary.session.mockResolvedValue({user:{id:owner},client:actionClient(db)});
    expect((await saveCapture(other.owner,{},form)).error).toMatch(/original account/);
    for(const name of ['intent','url','role','company']){
      const original=String(form.get(name));
      form.append(name,original);
      expect((await save()).error).toBeTruthy();
      form.set(name,original);
    }
    form.set('url',url+'?token=never-store');
    expect((await save()).error).toBeTruthy();
    form.set('url',url);
    const read=async()=> (await db.query('select owner_id,stage,posting_url,canonical_url,applied_date from applications where company=$1',['Silver Orchard'])).rows;
    expect(await read()).toEqual([]);
    const first=await save();
    expect(first.id).toBeTruthy();
    expect(first.existing).toBe(false);
    // A second tab that already passed its preflight enters the same transaction.
    const retry=async (title:string)=>db.query<{job:unknown}>('select sandbox_capture_job($1,$2,$3) job',
      ['Silver Orchard',title,url]);
    expect((await retry('Analyst')).rows[0].job).toMatchObject({id:first.id,existing:true});
    await expect(retry('New title')).rejects.toThrow(/Review existing/);
    expect(await save()).toEqual({id:first.id,existing:true});
    expect(await read()).toEqual([{owner_id:owner,stage:'saved',posting_url:url,canonical_url:url,applied_date:null}]);
    expect((await db.query('select id from application_events where application_id=$1',[first.id])).rows).toEqual([]);
    form.set('url',url+'b');
    expect((await save()).similar).toBe(true);
    form.set('distinct','yes');
    expect((await save()).id).toBeTruthy();
    expect(await read()).toHaveLength(2);
    await asOwner(db,other.owner);
    expect(await read()).toEqual([]);
    await asOwner(db,null);
    await expect(retry('Analyst')).rejects.toMatchObject({code:'42501'});
    expect(network).not.toHaveBeenCalled();
  } finally {await db.close();}
});
