// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from './route';
import { pdfFixture, docxFixture } from '../../../tests/resume-library/fixtures';
import { DOCX_MIME, MAX_BODY_BYTES } from '@/lib/resume-library';
const mocks=vi.hoisted(()=>({verify:vi.fn(),origin:vi.fn(),library:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:mocks.verify}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:mocks.origin}));
vi.mock('@/lib/resume-library-server',()=>({loadLibrary:mocks.library}));
const owner='11111111-1111-4111-8111-111111111111';
let upload:ReturnType<typeof vi.fn>,remove:ReturnType<typeof vi.fn>,insert:ReturnType<typeof vi.fn>,lookup:ReturnType<typeof vi.fn>;
function request(extra=false,type='application/pdf') {
 const form=new FormData();form.append('friendlyName','Synthetic resume');form.append('versionLabel','v1');form.append('file',new File([pdfFixture()], 'synthetic.pdf',{type})); if(extra)form.append('friendlyName','duplicate');
 return new Request('http://localhost/api/resume-library',{method:'POST',body:form});
}
beforeEach(()=>{
 vi.clearAllMocks();mocks.origin.mockResolvedValue(undefined);mocks.library.mockResolvedValue({available:true});
 upload=vi.fn().mockResolvedValue({data:{path:'synthetic'},error:null}); remove=vi.fn().mockResolvedValue({data:[],error:null});lookup=vi.fn().mockResolvedValue({data:null,error:null});
 insert=vi.fn(payload=>({select:async()=>({data:[{id:payload.id}],error:null})}));
 lookup.mockImplementation(async()=>({data:insert.mock.calls[0]?.[0]??null,error:null}));
 const query={select:()=>query,eq:()=>query,maybeSingle:lookup,insert};
 mocks.verify.mockResolvedValue({user:{id:owner},error:null,client:{from:()=>query,storage:{from:()=>({upload,remove})}}});
});
it('authenticates and checks origin before reading the bounded body',async()=>{
 const req=request();const read=vi.spyOn(req.body!,'getReader');mocks.origin.mockRejectedValue(Error('secret'));
 expect((await POST(req)).status).toBe(403);expect(read).not.toHaveBeenCalled();
 mocks.origin.mockResolvedValue(undefined);mocks.verify.mockResolvedValue({user:null});expect((await POST(request())).status).toBe(401);
});
it('uploads unchanged PDF bytes under generated owner key without overwrite or application changes',async()=>{
 const response=await POST(request());expect(response.status).toBe(201);
 const [key,bytes,options]=upload.mock.calls[0];expect(key).toMatch(new RegExp(`^${owner}/[0-9a-f-]+\\.pdf$`));expect(Buffer.from(bytes).equals(pdfFixture())).toBe(true);expect(options).toEqual({contentType:'application/pdf',upsert:false});
 expect(insert.mock.calls[0][0]).toMatchObject({owner_id:owner,friendly_name:'Synthetic resume',version_label:'v1',mime_type:'application/pdf',size_bytes:pdfFixture().length});expect(insert.mock.calls[0][0].sha256).toMatch(/^[a-f0-9]{64}$/);
});
it('accepts a valid synthetic DOCX as unchanged private bytes and rejects external links',async()=>{
 const make=(bytes:Buffer)=>{const form=new FormData();form.set('friendlyName','Synthetic DOCX');form.set('versionLabel','v1');form.set('file',new File([new Uint8Array(bytes)],'synthetic.docx',{type:DOCX_MIME}));return new Request('https://example.test/api/resume-library',{method:'POST',body:form});};
 expect((await POST(make(docxFixture()))).status).toBe(201);expect(Buffer.from(upload.mock.calls[0][1]).equals(docxFixture())).toBe(true);
 expect((await POST(make(docxFixture({'word/_rels/document.xml.rels':'<Relationships><Relationship TargetMode="External" Target="https://example.test"/></Relationships>'})))).status).toBe(400);expect(upload).toHaveBeenCalledTimes(1);
});
it('rejects actual over-cap streams with absent or spoofed Content-Length',async()=>{
 for(const length of [undefined,'1',String(MAX_BODY_BYTES+1)]){
  const headers:Record<string,string>={'Content-Type':'multipart/form-data; boundary=x'};if(length!==undefined)headers['Content-Length']=length;
  const req=new Request('https://example.test/api/resume-library',{method:'POST',headers,body:new Uint8Array(MAX_BODY_BYTES+1)});
  expect((await POST(req)).status).toBe(400);
 }
 expect(upload).not.toHaveBeenCalled();
});
it('does not claim upload success without independent metadata readback',async()=>{
 lookup.mockResolvedValue({data:null,error:{message:'synthetic readback unavailable'}});
 expect((await POST(request())).status).toBe(503);expect(remove).not.toHaveBeenCalled();
});
it('rejects duplicate fields, contradictory MIME and unavailable library before upload',async()=>{
 expect((await POST(request(true))).status).toBe(400);expect((await POST(request(false,'text/html'))).status).toBe(400);
 mocks.library.mockResolvedValue({available:false});expect((await POST(request())).status).toBe(503);expect(upload).not.toHaveBeenCalled();
});
it('compensates only the successfully uploaded new object after proven absent metadata',async()=>{
 insert.mockReturnValue({select:async()=>({data:null,error:{message:'private provider error'}})});lookup.mockResolvedValue({data:null,error:null});
 const response=await POST(request());expect(response.status).toBe(503);expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);expect(await response.text()).not.toContain('private provider');
});
it('does not delete on ambiguous metadata lookup or failed upload',async()=>{
 insert.mockReturnValue({select:async()=>{throw Error('uncertain');}});lookup.mockResolvedValue({data:null,error:{message:'offline'}});
 expect((await POST(request())).status).toBe(503);expect(remove).not.toHaveBeenCalled();
 upload.mockResolvedValue({error:{message:'conflict'}});expect((await POST(request())).status).toBe(503);expect(remove).not.toHaveBeenCalled();
});
