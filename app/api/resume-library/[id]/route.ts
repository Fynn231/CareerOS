import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { ownedDocument } from '@/lib/resume-library-server';
import { isUuid, RESUME_BUCKET } from '@/lib/resume-library';
export const runtime='nodejs';
const reply=(value:{error?:string;message?:string},status:number)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}) {
 try {await assertSameOrigin();}catch{return reply({error:'Invalid request origin.'},403);}
 const {id}=await params;
 if(!isUuid(id)) return reply({error:'Resume unavailable.'},404);
 if(request.headers.get('X-Confirm-Delete')!==id) return reply({error:'Explicit deletion confirmation is required.'},400);
 try {
  const {user,client,error}=await getVerifiedUser();
  if(error||!user||!client) return reply({error:'You must be signed in.'},401);
  const row=await ownedDocument(client,user.id,id);
  if(!row) return reply({error:'Resume unavailable.'},404);
  const removed=await client.storage.from(RESUME_BUCKET).remove([row.object_path]);
  if(removed.error) return reply({error:'File deletion was not confirmed. Metadata and selection links were retained. Reload before retrying.'},503);
  const result=await client.from('resume_documents').delete().eq('id',id).eq('owner_id',user.id).select('id');
  if(result.error||result.data?.length!==1||result.data[0]?.id!==id) return reply({error:'The file was removed, but metadata deletion was not confirmed. Reload and confirm deletion again to reconcile the remaining metadata. Applications are retained.'},503);
  const check=await client.from('resume_documents').select('id').eq('id',id).eq('owner_id',user.id).maybeSingle();
  if(check.error||check.data) return reply({error:'File removed; metadata removal could not be verified. Reload to reconcile.'},503);
  return reply({message:'Resume and selection links deleted. Applications retained.'},200);
 }catch{return reply({error:'Deletion could not be confirmed. The file may have been removed while metadata remains; reload before retrying.'},503);}
}
