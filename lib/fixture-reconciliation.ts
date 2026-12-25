import {isValidTimeZoneName, normalizeRequisition, type ApplicationRecord, type RecordEvent} from './application-records';
import {zonedWallTimeToUtc} from './zoned-time';

// The only input catalog is fictional. There is no credential, message text,
// remote transport, mutable session or method to act on a message.
const jobs={
  'LV-14':'Lantern Vale Labs',
  'CK-41':'Copper Kite Observatory',
  'PC-27':'Paper Comet Transit',
} as const;
type Item={
  evidence:string; requisition:keyof typeof jobs;
  stage:'employer_receipt'|'interview_invite'; date:string; zone:string;
};
export interface FixtureReader {read():Promise<readonly unknown[]>}
export const fixtureInbox:FixtureReader={
  async read(){return [
    {evidence:'test-101',requisition:'LV-14',stage:'employer_receipt',date:'2026-12-18T14:00',zone:'America/New_York'},
    {evidence:'test-102',requisition:'CK-41',stage:'interview_invite',date:'2027-01-12T11:00',zone:'America/Los_Angeles'},
  ];}
};
export const fixtureCalendar:FixtureReader={
  async read(){return [
    {evidence:'test-102',requisition:'CK-41',stage:'interview_invite',date:'2027-01-12T11:00',zone:'America/Los_Angeles'},
    {evidence:'test-103',requisition:'PC-27',stage:'interview_invite',date:'2027-01-14T10:00',zone:'America/New_York'},
  ];}
};

export type Comparison=Item & {employer:string; from:'Inbox'|'Calendar'|'Both'; applicationId?:string;
  status:'No exact match'|'Check for duplicates'|'Already recorded'|'Review evidence'|'Conflicting evidence'};

function checked(raw:unknown,calendar:boolean):Item|null {
  if (!raw || typeof raw!=='object' || Array.isArray(raw) ||
      Object.keys(raw).sort().join(',')!=='date,evidence,requisition,stage,zone') return null;
  const {evidence,requisition,stage,date,zone}=raw as Item;
  if (typeof evidence!=='string' || !/^test-[0-9]{1,8}$/.test(evidence) ||
      typeof requisition!=='string' || !Object.hasOwn(jobs,requisition) ||
      !(stage==='interview_invite' || (!calendar && stage==='employer_receipt')) ||
      typeof date!=='string' || date.length!==16 || typeof zone!=='string' ||
      !isValidTimeZoneName(zone) || !zonedWallTimeToUtc(date,zone).ok) return null;
  return {evidence,requisition,stage,date,zone};
}

export async function compareFixtures(apps:ApplicationRecord[],events:RecordEvent[],
    inbox:FixtureReader=fixtureInbox,calendar:FixtureReader=fixtureCalendar):Promise<Comparison[]|null> {
  try {
    const inputs=await Promise.all([inbox.read(),calendar.read()]);
    const items=new Map<string,Comparison>();
    for (const [i,rows] of inputs.entries()) {
      if (!Array.isArray(rows) || rows.length>100) return null;
      for (const row of rows) {
        const item=checked(row,i===1);
        if (!item) return null;
        const prior=items.get(item.evidence);
        const from=i===0?'Inbox':'Calendar';
        if (prior) {
          if (prior.stage!==item.stage || prior.date!==item.date || prior.zone!==item.zone ||
              prior.requisition!==item.requisition) return null;
          if (prior.from!==from) prior.from='Both';
          continue;
        }
        const employer=jobs[item.requisition];
        const matches=apps.filter(a=>a.employer===employer && normalizeRequisition(a.requisitionId)===item.requisition);
        const saved=events.filter(e=>e.dedupeKey===item.evidence);
        const comparison:Comparison={...item,employer,from,status:'No exact match'};
        if (matches.length>1) comparison.status='Check for duplicates';
        if (matches.length===1) {
          comparison.applicationId=matches[0].id;
          comparison.status='Review evidence';
          if (saved.length) {
            const exact=saved.length===1 && saved[0].applicationId===matches[0].id && saved[0].kind===item.stage;
            const when=zonedWallTimeToUtc(item.date,item.zone);
            const timestamp=item.stage==='interview_invite'?saved[0].deadlineAt:saved[0].occurredAt;
            comparison.status=exact && when.ok && timestamp && Date.parse(timestamp)===Date.parse(when.iso)
              ? 'Already recorded':'Conflicting evidence';
          }
        }
        items.set(item.evidence,comparison);
      }
    }
    return [...items.values()];
  } catch {return null;}
}
