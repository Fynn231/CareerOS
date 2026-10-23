import { createHash, randomUUID } from 'node:crypto';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadLibrary } from '@/lib/resume-library-server';
import { MAX_FILE_BYTES, RESUME_BUCKET, isUuid, validateFileIdentity, validateLabels } from '@/lib/resume-library';
import { parseDocx, readBoundedBody } from '@/lib/resume-library-files';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request) {
 try {await assertSameOrigin();} catch {return reply('Invalid request origin.',403);}
 let verified;
 try {verified=await getVerifiedUser();}catch{return reply('You must be signed in.',401);}
 const {user,client,error}=verified;
 if(error||!user||!client||!isUuid(user.id)) return reply('You must be signed in.',401);
 if(!(await loadLibrary(client,user.id)).available) return reply('Private Resume Library is unavailable. Reload to retry.',503);
 let file:File,name:string,version:string,bytes:Uint8Array,format:{ext:'pdf'|'docx';mime:string};
 try {
  const contentType=request.headers.get('content-type');
  if(!contentType?.toLowerCase().startsWith('multipart/form-data;')) throw Error();
  const body=await readBoundedBody(request);
  const form=await new Response(body as BodyInit,{headers:{'Content-Type':contentType}}).formData();
  if([...form.keys()].some(key=>!['file','friendlyName','versionLabel'].includes(key))||['file','friendlyName','versionLabel'].some(key=>form.getAll(key).length!==1)) throw Error();
  const raw=form.get('file'), n=form.get('friendlyName'),v=form.get('versionLabel');
  if(!(raw instanceof File)||typeof n!=='string'||typeof v!=='string'||!validateLabels(n,v)||raw.size>MAX_FILE_BYTES) throw Error();
  file=raw;name=n;version=v;bytes=new Uint8Array(await file.arrayBuffer());format=validateFileIdentity(file.name,file.type,bytes,bytes.length);
  if(format.ext==='docx') await parseDocx(bytes);
 } catch {return reply('Invalid upload. Choose one PDF or DOCX up to 5 MiB, with a name and version. DOCX must be unencrypted, without macros or external resources. Ordinary hyperlinks are text only.',400);}
 const id=randomUUID(),path=`${user.id}/${id}.${format.ext}`;
 const payload={id,owner_id:user.id,friendly_name:name,version_label:version,original_filename:file.name,mime_type:format.mime,size_bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),object_path:path};
 try {
  const stored=await client.storage.from(RESUME_BUCKET).upload(path,bytes,{contentType:format.mime,upsert:false});
  if(stored.error||!stored.data) return reply('Upload was not confirmed. Do not blindly retry; reload the library to reconcile.',503);
 } catch {return reply('Upload was not confirmed. Reload before retrying.',503);}
 let saved=false;
 try {const result=await client.from('resume_documents').insert(payload).select('id');saved=!result.error&&result.data?.length===1&&result.data[0].id===id;}catch{/* reconcile exact newly generated id below */}
 if(!saved) {
  try {
   const check=await client.from('resume_documents').select('id').eq('id',id).eq('owner_id',user.id).maybeSingle();
   if(check.error) return reply('Upload reconciliation is unavailable. Reload before retrying; the uploaded object may remain.',503);
   if(check.data?.id===id) saved=true;
   else {
    const removed=await client.storage.from(RESUME_BUCKET).remove([path]);
    return reply(removed.error?'Metadata could not be saved and cleanup was not confirmed. The private uploaded object may remain; reconcile before retrying.':'Resume could not be saved. The new upload was removed; your previous versions are unchanged.',503);
   }
  } catch {return reply('Upload reconciliation is unavailable. The private uploaded object may remain; reload before retrying.',503);}
 }
 try {
  const check=await client.from('resume_documents').select('id,object_path,sha256').eq('id',id).eq('owner_id',user.id).maybeSingle();
  if(check.error||check.data?.id!==id||check.data.object_path!==path||check.data.sha256!==payload.sha256) return reply('Upload may have been saved, but readback was not confirmed. Reload before retrying.',503);
 }catch{return reply('Upload may have been saved, but readback was not confirmed. Reload before retrying.',503);}
 return Response.json({message:'Resume uploaded as a new private version.',id},{status:201,headers:{'Cache-Control':'private, no-store'}});
}
