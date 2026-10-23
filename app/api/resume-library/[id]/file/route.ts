import { createHash } from 'node:crypto';
import { getVerifiedUser } from '@/lib/supabase/server';
import { ownedDocument } from '@/lib/resume-library-server';
import { MAX_FILE_BYTES, RESUME_BUCKET, isUuid, validateFileIdentity } from '@/lib/resume-library';
import { parseDocx } from '@/lib/resume-library-files';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'};
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
 const {id}=await params;
 if(!isUuid(id)) return new Response('File unavailable.',{status:404,headers});
 try {
  const {user,client,error}=await getVerifiedUser();
  if(error||!user||!client) return new Response('Sign in required.',{status:401,headers});
  const row=await ownedDocument(client,user.id,id);
  if(!row) return new Response('File unavailable.',{status:404,headers});
  const result=await client.storage.from(RESUME_BUCKET).download(row.object_path);
  if(result.error||!result.data||result.data.size>MAX_FILE_BYTES||result.data.size!==row.size_bytes) return new Response('File unavailable. Reload to retry.',{status:503,headers});
  const bytes=new Uint8Array(await result.data.arrayBuffer());
  validateFileIdentity(row.original_filename,row.mime_type,bytes,bytes.length);
  if(createHash('sha256').update(bytes).digest('hex')!==row.sha256) return new Response('File integrity could not be verified.',{status:503,headers});
  const download=new URL(request.url).searchParams.get('download')==='1';
  const filename=encodeURIComponent(row.original_filename).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  const disposition=`${download?'attachment':'inline'}; filename="resume.${row.mime_type==='application/pdf'?'pdf':'docx'}"; filename*=UTF-8''${filename}`;
  if(!download&&row.mime_type!=='application/pdf') {
   const text=await parseDocx(bytes);
   return new Response(text,{headers:{...headers,'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'inline'}});
  }
  return new Response(bytes as BodyInit,{headers:{...headers,'Content-Type':row.mime_type,'Content-Disposition':disposition}});
 }catch{return new Response('File unavailable. Reload to retry.',{status:503,headers});}
}
