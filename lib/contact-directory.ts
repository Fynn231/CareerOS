import { isValidContactEmail } from './contacts';

export type DirectoryPerson = {company:string; name:string; role:string; email:string|null};
export type ContactDirectory = {
  source:string;
  lookup(company:string):Promise<readonly DirectoryPerson[]>;
};
export type Suggestions = {source:string; people:DirectoryPerson[]; error?:string};

const fixtures: DirectoryPerson[] = [
  {company:'Copper Kite Observatory',name:'Rowan Lark',role:'Operations recruiting',email:'rowan@example.test'},
  {company:'Copper Kite Observatory',name:'Kit Alder',role:'Night shift lead',email:null},
  {company:'Paper Comet Transit',name:'Iris Fern',role:'Infrastructure recruiting',email:'iris@example.test'},
  {company:'Lantern Vale Labs',name:'Glen Sorrel',role:'Systems recruiting',email:null},
];

export const fictionalDirectory:ContactDirectory = {
  source:'Fictional directory',
  async lookup(company) { return fixtures.filter(person=>person.company===company).map(person=>({...person})); },
};

const label = (text:unknown) => typeof text==='string' && text.trim()===text && text.length>0 &&
  text.length<=120 && !/[\p{Cc}\p{Cf}<>]/u.test(text);

// The adapter receives a company only. No owner ID, application ID, notes or résumé.
export async function suggestions(directory:ContactDirectory,company:string):Promise<Suggestions> {
  const failure={source:'Directory',people:[],error:'Could not verify these suggestions. You can still add a contact manually.'};
  if (!label(company) || !label(directory.source)) return failure;
  try {
    const rows=await directory.lookup(company);
    if (!Array.isArray(rows) || rows.length>20) return failure;
    const people:DirectoryPerson[]=[];
    for (const {company:employer,name,role,email} of rows) {
      if (company!==employer || !label(name) || !label(role) ||
          (email!==null && !isValidContactEmail(email))) return failure;
      if (!people.some(p=>p.name===name && p.email===email)) people.push({company,name,role,email});
    }
    return {source:directory.source,people};
  } catch {return failure;}
}
