import {expect,it,vi} from 'vitest';
import {suggestions,fictionalDirectory} from './contact-directory';
const company='Copper Kite Observatory';
const person={company,name:'Kit Alder',role:'Shift lead',email:null};
it('returns only explicitly listed fictional contacts and never infers an email',async()=>{
  const result=await suggestions(fictionalDirectory,company);
  expect(result.people).toHaveLength(2);
  expect(result.people[1]).toMatchObject({name:'Kit Alder',email:null});
  expect((await suggestions(fictionalDirectory,'Copper')).people).toEqual([]);
});
it('limits inputs to company and removes extra data and duplicate people',async()=>{
  const lookup=vi.fn(async()=>[{...person,opaque:'ignore'},person]);
  expect(await suggestions({source:'Fixture',lookup},company)).toEqual({source:'Fixture',people:[person]});
  expect(lookup).toHaveBeenCalledExactlyOnceWith(company);
});
it('rejects mixed employers, invalid contacts, excessive results and adapter failures',async()=>{
  for (const rows of [[person,{...person,company:'Other'}],[{...person,email:'?'}],Array(21).fill(person),[{...person,name:'<a>'}]]) {
    const result=await suggestions({source:'Fixture',lookup:async()=>rows},company);
    expect(result.error).toBeTruthy();
    expect(result.people).toEqual([]);
  }
  const failed=await suggestions({source:'Fixture',lookup:async()=>{throw Error('private');}},company);
  expect(failed.error).toBeTruthy();
  expect(failed.error).not.toContain('private');
});
