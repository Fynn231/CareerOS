// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { docxFixture, pdfFixture } from '../../../../tests/resume-library/fixtures';
import { DOCX_MIME } from '@/lib/resume-library';
import { GET } from './file/route';
import { DELETE } from './route';
const m=vi.hoisted(()=>({verify:vi.fn(),origin:vi.fn(),owned:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:m.verify}));vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:m.origin}));vi.mock('@/lib/resume-library-server',()=>({ownedDocument:m.owned}));
const owner='11111111-1111-4111-8111-111111111111',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const bytes=pdfFixture();
let download:ReturnType<typeof vi.fn>,remove:ReturnType<typeof vi.fn>,del:ReturnType<typeof vi.fn>;
const context=(value=id)=>({params:Promise.resolve({id:value})});
beforeEach(()=>{
 vi.clearAllMocks();m.origin.mockResolvedValue(undefined);m.owned.mockResolvedValue({id,owner_id:owner,object_path:`${owner}/${id}.pdf`,original_filename:'synthetic.pdf',mime_type:'application/pdf',size_bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 download=vi.fn().mockResolvedValue({data:new Blob([bytes]),error:null});remove=vi.fn().mockResolvedValue({data:[],error:null});del=vi.fn().mockResolvedValue({data:[{id}],error:null});
 const q={delete:()=>q,eq:()=>q,select:del};
 m.verify.mockResolvedValue({user:{id:owner},client:{storage:{from:()=>({download,remove})},from:()=>q}});
});
it('requires literal UUID and an owned metadata record before private download',async()=>{
 expect((await GET(new Request('https://x.test'),context(id+'\n'))).status).toBe(404);expect(m.owned).not.toHaveBeenCalled();
 m.owned.mockResolvedValue(null);expect((await GET(new Request('https://x.test'),context())).status).toBe(404);expect(download).not.toHaveBeenCalled();
});
it('serves isolated PDF with no-store and safe attachment disposition',async()=>{
 const result=await GET(new Request('https://x.test?download=1'),context());expect(result.status).toBe(200);expect(result.headers.get('content-type')).toBe('application/pdf');expect(result.headers.get('content-security-policy')).toContain('sandbox');expect(result.headers.get('x-content-type-options')).toBe('nosniff');expect(result.headers.get('cache-control')).toContain('no-store');expect(result.headers.get('content-disposition')).toContain('attachment;');expect(Buffer.from(await result.arrayBuffer()).equals(bytes)).toBe(true);
});
it('returns DOCX as bounded plain text and preserves original download bytes',async()=>{
 const docx=docxFixture();m.owned.mockResolvedValue({id,owner_id:owner,object_path:`${owner}/${id}.docx`,original_filename:'synthetic.docx',mime_type:DOCX_MIME,size_bytes:docx.length,sha256:createHash('sha256').update(docx).digest('hex')});download.mockResolvedValue({data:new Blob([new Uint8Array(docx)]),error:null});
 const preview=await GET(new Request('https://x.test'),context());expect(preview.status).toBe(200);expect(preview.headers.get('content-type')).toContain('text/plain');expect(await preview.text()).toContain('<script>synthetic</script>');
 const original=await GET(new Request('https://x.test?download=1'),context());expect(original.headers.get('content-type')).toBe(DOCX_MIME);expect(Buffer.from(await original.arrayBuffer()).equals(docx)).toBe(true);
});
it('reports missing or altered files without disclosing provider errors',async()=>{
 download.mockResolvedValue({data:null,error:{message:'private provider details'}});const missing=await GET(new Request('https://x.test'),context());expect(missing.status).toBe(503);expect(await missing.text()).not.toContain('private provider');
 download.mockResolvedValue({data:new Blob(['%PDF-1.4'+'.'.repeat(bytes.length-8)]),error:null});expect((await GET(new Request('https://x.test'),context())).status).toBe(503);
});
it('completes confirmed deletion with independent absent-metadata readback',async()=>{
 const q={delete:()=>q,eq:()=>q,select:()=>q,then:(resolve:(value:unknown)=>void)=>resolve({data:[{id}],error:null}),maybeSingle:async()=>({data:null,error:null})};
 const session=await m.verify();session.client.from=()=>q;
 const response=await DELETE(new Request('https://x.test',{method:'DELETE',headers:{'X-Confirm-Delete':id}}),context());expect(response.status).toBe(200);expect(await response.text()).toContain('Applications retained');expect(remove).toHaveBeenCalledWith([`${owner}/${id}.pdf`]);
});
it('requires same origin and explicit confirmation before deleting',async()=>{
 expect((await DELETE(new Request('https://x.test',{method:'DELETE'}),context())).status).toBe(400);expect(remove).not.toHaveBeenCalled();m.origin.mockRejectedValue(Error());expect((await DELETE(new Request('https://x.test',{method:'DELETE',headers:{'X-Confirm-Delete':id}}),context())).status).toBe(403);
});
it('keeps metadata when Storage fails and reports partial metadata failure honestly',async()=>{
 remove.mockResolvedValue({error:{message:'private'}});
 const req=()=>new Request('https://x.test',{method:'DELETE',headers:{'X-Confirm-Delete':id}});
 expect((await DELETE(req(),context())).status).toBe(503);expect(del).not.toHaveBeenCalled();
 remove.mockResolvedValue({data:[],error:null});del.mockResolvedValue({data:[],error:null});const result=await DELETE(req(),context());expect(result.status).toBe(503);expect(await result.text()).toContain('metadata');
});
