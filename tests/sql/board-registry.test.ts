// @vitest-environment node
import {expect,it,vi,afterEach} from 'vitest';
import {registerBoards} from '@/lib/board-registry';
import {migratedDatabase,asOwner,seedOwner} from './sandbox';
import {actionClient} from './action-client';

const boards=[
  {company:'Copper Kite Observatory',provider:'Greenhouse',board:'copperkite'},
  {company:'Paper Comet Transit',provider:'Lever',board:'papercomet'},
];
const gh='greenhouse:copperkite',lever='lever:papercomet';
const ghJob={id:137,title:'Transit analyst',absolute_url:'https://job-boards.greenhouse.io/copperkite/jobs/137',content:'Monitor reports.'};
const leverJob={id:'a2345678-1234-4234-8234-123456789abc',text:'Operations analyst',
  hostedUrl:'https://jobs.lever.co/papercomet/a2345678-1234-4234-8234-123456789abc',descriptionPlain:'Review alerts.'};

const session=vi.hoisted(()=>vi.fn());
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:session}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:vi.fn()}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetModules();});

it('rejects the entire optional registry on ambiguity, malformed tokens or attempted endpoint changes',()=>{
  const base=registerBoards([],JSON.stringify([boards[0]]));
  const extra=boards[1];
  for(const data of ['{','null','{}',JSON.stringify(Array(25).fill(extra)),
    ...[boards[0],{...extra,url:'https://other.example.test'},{...extra,provider:'Other'},
      {...extra,company:'<A>'},...['a\n','../x','/other','a?','a#','a%20b','a.b','a:b',''].map(board=>({...extra,board}))]
      .map(row=>JSON.stringify([extra,row]))]) {
    expect(registerBoards(base,data)).toBe(base);
  }
});

it('checks and saves two additional boards against provider fixtures and real database constraints',async()=>{
  vi.stubEnv('NEXT_PUBLIC_CAREEROS_JOB_BOARDS',JSON.stringify(boards));
  const {loadDiscoveryFeed,fetchQualificationJobText}=await import('@/lib/job-discovery-server');
  const {saveDiscoveryAction}=await import('@/app/workspace/discover/actions');
  const {identifyQualificationSource}=await import('@/lib/qualification-job-source-server');
  const {db}=await migratedDatabase();
  try {
    const other=await seedOwner(db);
    const {owner}=await seedOwner(db);
    const client=actionClient(db);
    session.mockResolvedValue({user:{id:owner},client});
    const routes=new Map<string,unknown>([
      ['https://boards-api.greenhouse.io/v1/boards/copperkite/jobs',{jobs:[ghJob],meta:{total:1}}],
      ['https://boards-api.greenhouse.io/v1/boards/copperkite/jobs/137',ghJob],
      ['https://api.lever.co/v0/postings/papercomet?mode=json&limit=1001',[leverJob]],
      ['https://api.lever.co/v0/postings/papercomet/'+leverJob.id+'?mode=json',leverJob],
    ]);
    const network=vi.fn(async (url:string,options:RequestInit)=>{
      if (options.method!=='GET' || options.credentials!=='omit' || options.redirect!=='error' || !routes.has(url)) throw Error('Unexpected request');
      return Response.json(routes.get(url));
    });
    vi.stubGlobal('fetch',network);
    const save=(source:string,jobId:string)=>{
      const form=new FormData();
      for (const [key,value] of Object.entries({source,jobId,intent:'save',company:'Forged',stage:'applied'})) form.set(key,value);
      return saveDiscoveryAction({},form);
    };
    expect((await loadDiscoveryFeed('lever:unregistered')).error).toBeTruthy();
    expect(network).not.toHaveBeenCalled();
    expect((await save(gh,'137')).error).toMatch(/board registration/);
    const register="insert into discovery_board_keys(source) values ($1),($2)";
    await expect(db.query(register,[gh,lever])).rejects.toMatchObject({code:'42501'});
    await db.exec('reset role');
    await db.query(register,[gh,lever]);
    await asOwner(db,owner);
    const insert=(source:string,id:string)=>db.query("insert into applications(owner_id,company,role,stage,discovery_source,discovery_job_id) values($1,'Fictional','Analyst','saved',$2,$3)",[owner,source,id]);
    await expect(insert('lever:unknown',leverJob.id)).rejects.toMatchObject({code:'23503'});
    for(const [key,id] of [[gh,'01'],[gh,'9007199254740992'],[lever,'1'],[lever,leverJob.id.toUpperCase()]]) {
      await expect(insert(key,id)).rejects.toMatchObject({code:'23514'});
    }
    for(const [key,company,id] of [[gh,boards[0].company,'137'],[lever,boards[1].company,leverJob.id]]) {
      const feed=await loadDiscoveryFeed(key);
      expect(feed.jobs).toHaveLength(1);
      expect(feed.jobs[0]).toMatchObject({source:key,company,id});
      expect(identifyQualificationSource(feed.jobs[0].url)).toMatchObject({source:key,jobId:id});
      expect(await fetchQualificationJobText(key,id)).toMatchObject({status:'available',source:key,jobId:id});
      const first=await save(key,id);
      expect(first.id,first.error).toBeTruthy();
      expect(await save(key,id)).toMatchObject({id:first.id,message:expect.stringMatching(/Already saved/)});
      const find=async()=> (await db.query('select company,stage,discovery_job_id from applications where discovery_source=$1',[key])).rows;
      expect(await find()).toEqual([{company,stage:'saved',discovery_job_id:id}]);
      await asOwner(db,other.owner);
      expect(await find()).toEqual([]);
      await asOwner(db,owner);
    }
    vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX','1');
    network.mockClear();
    expect((await loadDiscoveryFeed(gh)).error).toBeTruthy();
    expect((await save(lever,leverJob.id)).error).toBeTruthy();
    expect(network).not.toHaveBeenCalled();
  } finally {await db.close();}
});
