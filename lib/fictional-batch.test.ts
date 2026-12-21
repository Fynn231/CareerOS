import { expect,it,vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { parseLocalItem,runFictionalBatch } from './fictional-batch';

it('keeps moving past revoked, uncertain and duplicate jobs without fabricating evidence',async()=>{
 const row=()=>({job:randomUUID(),document:randomUUID(),cityRevision:1,digest:'a'.repeat(64)});
 const first=row();
 const attempt=vi.fn().mockResolvedValueOnce({decision:'revoked'}).mockRejectedValueOnce(Error())
   .mockResolvedValueOnce({decision:'pending',receipt:''}).mockResolvedValueOnce({decision:'pending',receipt:randomUUID()});
 const result=await runFictionalBatch([first,first,row(),row(),row()],attempt);
 expect(attempt).toHaveBeenCalledTimes(4);
 expect(result.map(r=>r.outcome)).toEqual(['blocked','skipped','pending_confirmation','pending_confirmation','receipt_ready']);
 const encoded=[first.job,first.document,first.digest,1].join('/');
 expect(parseLocalItem(encoded)).toEqual(first);
 expect(parseLocalItem(encoded+'/extra')).toBeNull();
 expect(parseLocalItem('https://example.test/')).toBeNull();
});
