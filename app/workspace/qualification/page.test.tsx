import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import Page, { dynamic } from './page';
const m=vi.hoisted(()=>({config:vi.fn(),verify:vi.fn(),load:vi.fn(),fetch:vi.fn(),redirect:vi.fn(()=>{throw Error('LOGIN');}),notFound:vi.fn(()=>{throw Error('NOT_FOUND');})}));
vi.mock('@/lib/supabase/config',()=>({getSupabasePublicConfig:m.config}));vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:m.verify}));vi.mock('@/lib/qualification-job-source-server',async original=>({...await original<object>(),loadQualificationJob:m.load}));vi.mock('@/lib/job-discovery-server',()=>({fetchQualificationJobText:m.fetch}));vi.mock('next/navigation',()=>({redirect:m.redirect,notFound:m.notFound}));
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',owner='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',client={};
beforeEach(()=>{vi.clearAllMocks();m.config.mockReturnValue({});m.verify.mockResolvedValue({user:{id:owner},client});m.load.mockResolvedValue({status:'available',application:{id,company:'Synthetic Company',role:'Engineer',stage:'saved',posting_url:'https://boards.greenhouse.io/figma/jobs/123'}});m.fetch.mockResolvedValue({status:'unavailable',reason:'Could not retrieve source. Reload to retry.'});});
it('is private dynamic and loads only the verified owner’s exact selected job before public text',async()=>{
 render(await Page({searchParams:Promise.resolve({application:id})}));expect(dynamic).toBe('force-dynamic');expect(m.verify).toHaveBeenCalledWith({readOnly:true});expect(m.load).toHaveBeenCalledWith(client,owner,id);expect(m.fetch).toHaveBeenCalledWith('greenhouse:figma','123');expect(screen.getByText('Could not retrieve source. Reload to retry.')).toBeInTheDocument();expect(screen.getByText('Engineer')).toBeInTheDocument();
});
it('offers a real choice with no selected application and no private query or invented job',async()=>{
 render(await Page({searchParams:Promise.resolve({})}));expect(screen.getByRole('link',{name:'Choose a saved job in Prepare'})).toHaveAttribute('href','/workspace/prepare');expect(m.load).not.toHaveBeenCalled();expect(m.fetch).not.toHaveBeenCalled();expect(m.verify).toHaveBeenCalled();
});
it('rejects malformed/repeated literal IDs before auth or backend lookup',async()=>{
 for(const application of [id+' ',id+'\n',[id,id],'../jobs'])await expect(Page({searchParams:Promise.resolve({application})})).rejects.toThrow('NOT_FOUND');expect(m.verify).not.toHaveBeenCalled();expect(m.load).not.toHaveBeenCalled();
});
it('redirects absent or failed verified identity without private or public lookup',async()=>{
 for(const result of [{user:null,client:null},{user:{id:owner},client,error:Error('private')}]){m.verify.mockResolvedValue(result);await expect(Page({searchParams:Promise.resolve({application:id})})).rejects.toThrow('LOGIN');}expect(m.load).not.toHaveBeenCalled();expect(m.fetch).not.toHaveBeenCalled();
});
it('distinguishes unavailable configuration/backend from missing or foreign job',async()=>{
 m.config.mockReturnValue(null);const {unmount}=render(await Page({searchParams:Promise.resolve({application:id})}));expect(screen.getByRole('alert')).toHaveTextContent('unavailable');expect(m.verify).not.toHaveBeenCalled();unmount();m.config.mockReturnValue({});m.load.mockResolvedValue({status:'unavailable'});render(await Page({searchParams:Promise.resolve({application:id})}));expect(screen.getByRole('alert')).toHaveTextContent('unavailable');expect(m.fetch).not.toHaveBeenCalled();m.load.mockResolvedValue({status:'missing'});await expect(Page({searchParams:Promise.resolve({application:id})})).rejects.toThrow('NOT_FOUND');
});
it('retains functional manual review for unsupported saved postings without fetching arbitrary URLs',async()=>{
 m.load.mockResolvedValue({status:'available',application:{id,company:'Manual',role:'Researcher',stage:'saved',posting_url:'https://example.test/job'}});render(await Page({searchParams:Promise.resolve({application:id})}));expect(m.fetch).not.toHaveBeenCalled();expect(screen.getByText(/Unsupported or manual posting/)).toBeInTheDocument();expect(screen.getByRole('button',{name:'Evaluate review'})).toBeInTheDocument();
});
