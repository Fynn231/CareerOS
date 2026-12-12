import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import PreparePage from './page';
import LibraryPage from '../resume-library/page';
const m=vi.hoisted(()=>({verify:vi.fn(),config:vi.fn(),library:vi.fn(),preparation:vi.fn(),notFound:vi.fn(()=>{throw Error('NOT_FOUND');}),redirect:vi.fn(()=>{throw Error('LOGIN');})}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:m.verify}));vi.mock('@/lib/supabase/config',()=>({getSupabasePublicConfig:m.config}));vi.mock('@/lib/resume-library-server',()=>({loadLibrary:m.library,loadPreparation:m.preparation}));vi.mock('next/navigation',()=>({redirect:m.redirect,notFound:m.notFound,useRouter:()=>({refresh:vi.fn()})}));
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
beforeEach(()=>{vi.clearAllMocks();m.config.mockReturnValue({});m.verify.mockResolvedValue({user:{id:'11111111-1111-4111-8111-111111111111'},client:{}});m.library.mockResolvedValue({documents:[],available:true,error:null});m.preparation.mockResolvedValue({applications:[{id,company:'Synthetic Co',role:'Engineer',stage:'saved',posting_url:null,description:null}],selections:[],error:null});});
it('renders private pages from verified owner queries, with owned job context',async()=>{
 render(await PreparePage({searchParams:Promise.resolve({application:id})}));expect(screen.getByText('Synthetic Co')).toBeInTheDocument();expect(m.verify).toHaveBeenCalledWith({readOnly:true});
});
it('rejects literal malformed, repeated and foreign context before offering preparation',async()=>{
 for(const application of [id+'\n',[id,id],'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']) await expect(PreparePage({searchParams:Promise.resolve({application})})).rejects.toThrow('NOT_FOUND');
 await expect(LibraryPage({searchParams:Promise.resolve({application:id+' '})})).rejects.toThrow('NOT_FOUND');
});
it('shows unavailable rather than an empty library if schema/storage is unavailable',async()=>{
 m.library.mockResolvedValue({documents:null,available:false,error:'Migration unavailable'});render(await LibraryPage({searchParams:Promise.resolve({})}));expect(screen.getByRole('alert')).toHaveTextContent('Migration unavailable');expect(screen.queryByLabelText('Resume file')).not.toBeInTheDocument();
});
it('redirects unauthenticated users without querying private metadata',async()=>{
 m.verify.mockResolvedValue({user:null,client:null});await expect(PreparePage({searchParams:Promise.resolve({})})).rejects.toThrow('LOGIN');expect(m.library).not.toHaveBeenCalled();
});
