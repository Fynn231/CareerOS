import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import DiscoverPage from '@/app/workspace/discover/page';
import DiscoverLoading from '@/app/workspace/discover/loading';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadDiscoveryFeed } from '@/lib/job-discovery-server';
vi.mock('@/lib/supabase/config',()=>({getSupabasePublicConfig:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:vi.fn()}));
vi.mock('@/lib/job-discovery-server',()=>({loadDiscoveryFeed:vi.fn()}));
vi.mock('@/app/workspace/discover/actions',()=>({saveDiscoveryAction:vi.fn()}));
vi.mock('next/navigation',()=>({redirect:vi.fn((url:string)=>{throw new Error('redirect:'+url);}),useRouter:()=>({refresh:vi.fn()})}));
const limit=vi.fn();const select=vi.fn(()=>({limit}));const from=vi.fn(()=>({select}));
beforeEach(()=>{vi.resetAllMocks();vi.mocked(getSupabasePublicConfig).mockReturnValue({url:'https://example.supabase.co',anonKey:'test'});limit.mockResolvedValue({data:[],error:null});select.mockReturnValue({limit});from.mockReturnValue({select});vi.mocked(getVerifiedUser).mockResolvedValue({user:{id:'owner'} as never,client:{from} as never,error:null});vi.mocked(loadDiscoveryFeed).mockResolvedValue({jobs:[],checkedAt:'2026-10-22T20:00:00Z',partial:false,excluded:0,invalid:0});});
it('loads public source listings only after verified authentication, with no writes',async()=>{
 render(await DiscoverPage({searchParams:Promise.resolve({source:'greenhouse:figma',keywords:'Engineer',location:'NY'})}));
 expect(getVerifiedUser).toHaveBeenCalledWith({readOnly:true});expect(loadDiscoveryFeed).toHaveBeenCalledWith('greenhouse:figma');
 expect(screen.getByRole('heading',{name:'Discover real jobs'})).toBeInTheDocument();
 expect(select).toHaveBeenCalledWith('discovery_source,discovery_job_id,planned_application_date');expect(limit).toHaveBeenCalledWith(0);
});
it('redirects unauthenticated sessions before public network or database reads',async()=>{
 vi.mocked(getVerifiedUser).mockResolvedValueOnce({user:null,client:null,error:new Error()});
 await expect(DiscoverPage({searchParams:Promise.resolve({})})).rejects.toThrow('redirect:/login');expect(loadDiscoveryFeed).not.toHaveBeenCalled();expect(from).not.toHaveBeenCalled();
});
it('keeps feed usable but disables saving when the identity migration is absent',async()=>{
 limit.mockResolvedValueOnce({data:null,error:{code:'42703'}});
 render(await DiscoverPage({searchParams:Promise.resolve({})}));expect(loadDiscoveryFeed).toHaveBeenCalled();
 expect(screen.getByText(/Saving is unavailable until the local discovery identity migration/)).toBeInTheDocument();
});
it('rejects invalid or duplicate URL filter input before source fetch',async()=>{
 for(const params of [{source:'https://evil.test'}, {source:['greenhouse:figma','lever:spotify']},{keywords:'x'.repeat(121)},{location:['NY','London']}]){
  render(await DiscoverPage({searchParams:Promise.resolve(params)}));
 }
 expect(loadDiscoveryFeed).not.toHaveBeenCalled();
});
it('does not fake data or authenticate when configuration is missing',async()=>{
 vi.mocked(getSupabasePublicConfig).mockReturnValueOnce(null);
 render(await DiscoverPage({searchParams:Promise.resolve({})}));expect(screen.getByRole('alert')).toHaveTextContent('Private discovery is unavailable. Supabase is not configured.');
 expect(getVerifiedUser).not.toHaveBeenCalled();expect(loadDiscoveryFeed).not.toHaveBeenCalled();
});
it('provides a truthful loading state rather than fictional cards',()=>{
 render(<DiscoverLoading/>);expect(screen.getByRole('status')).toHaveTextContent('Loading public job listings');expect(screen.queryByRole('article')).not.toBeInTheDocument();
});

it('keeps failed, empty and partial boards distinct and preserves the actual save identity',async()=>{
  const feed={checkedAt:'2026-12-01T10:00:00Z',partial:false,excluded:0,invalid:0,jobs:[]};
  const job={source:'greenhouse:figma' as const,id:'123',company:'Figma',title:'Product Analyst',location:'Seattle',url:'https://boards.greenhouse.io/figma/jobs/123',updatedAt:null,publishedAt:null};
  vi.mocked(loadDiscoveryFeed)
    .mockResolvedValueOnce({...feed,checkedAt:null,error:'Unavailable'})
    .mockResolvedValueOnce({...feed,partial:true,jobs:[job,{...job,id:'124',title:'Senior Product Analyst'}]})
    .mockResolvedValueOnce(feed);
  render(await DiscoverPage({searchParams:Promise.resolve({source:'built-in',keywords:'data analyst | product analyst',location:'Boston | Seattle',level:'hide-senior'})}));
  expect(vi.mocked(loadDiscoveryFeed).mock.calls).toEqual([['greenhouse:cloudflare'],['greenhouse:figma'],['lever:spotify']]);
  expect(screen.getByRole('region',{name:'Board coverage'})).toHaveTextContent(/Cloudflare · Unavailable.*Figma · 1 matching · Incomplete list.*Spotify · 0 matching/);
  expect(screen.getByRole('alert')).toHaveTextContent('Some boards are unavailable or incomplete');
  expect(screen.getByRole('article')).toHaveTextContent('Product Analyst');
  const data = new FormData(screen.getByRole('button',{name:'Save for later'}).closest('form')!);
  expect([data.get('source'),data.get('jobId')]).toEqual(['greenhouse:figma','123']);
});

it('does not equate total failure with zero matches',async()=>{
  vi.mocked(loadDiscoveryFeed).mockResolvedValue({checkedAt:null,partial:false,excluded:0,invalid:0,jobs:[],error:'Unavailable'});
  render(await DiscoverPage({searchParams:Promise.resolve({source:'built-in',level:''})}));
  expect(screen.getByRole('alert')).toHaveTextContent('None of the selected boards');
  expect(screen.queryByText(/No matching listings/)).toBeNull();
});

it('rejects duplicate group selectors and unrecognized levels before loading',async()=>{
  for (const params of [{source:['built-in','built-in']},{source:'built-in',level:'custom'},{level:['hide-senior']}]) {
    await DiscoverPage({searchParams:Promise.resolve(params)});
  }
  expect(loadDiscoveryFeed).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});
