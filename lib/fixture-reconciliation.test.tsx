import {expect,it,vi} from 'vitest';
import {render,screen} from '@testing-library/react';
import {compareFixtures,fixtureCalendar,fixtureInbox,type FixtureReader} from './fixture-reconciliation';
import {FixtureComparison} from '@/app/workspace/operations/FixtureComparison';
import type {ApplicationRecord,RecordEvent} from './application-records';

const app:ApplicationRecord={id:'job',employer:'Copper Kite Observatory',title:'Operations analyst',stage:'saved',
  canonicalUrl:null,location:null,requisitionId:'CK-41',track:'main',discoverySource:null,discoveryJobId:null};
const receipt:RecordEvent={kind:'interview_invite',applicationId:'job',dedupeKey:'test-102',occurredAt:'2026-12-17T10:00:00Z',
  deadlineAt:'2027-01-12T19:00:00Z',deadlineTz:'America/Los_Angeles',completedAt:null,detail:null};
const reader=(...rows:unknown[]):FixtureReader=>({read:vi.fn(async()=>rows)});

it('shows matching references once, links the exact timeline and offers no side effects',async()=>{
  const rows=await compareFixtures([Object.freeze(app)],[]);
  expect(rows).toHaveLength(3);
  expect(rows?.[1]).toMatchObject({from:'Both',status:'Review evidence',applicationId:'job'});
  expect(rows?.[0]).toMatchObject({status:'No exact match'});
  render(<FixtureComparison items={rows}/>);
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('link')).toHaveAttribute('href','/workspace/operations/job');
  expect(screen.queryByRole('button')).toBeNull();
});
it('requires the same employer, unique requisition, evidence, event and time',async()=>{
  expect((await compareFixtures([app],[receipt]))?.[1].status).toBe('Already recorded');
  for(const patch of [{applicationId:'other'},{kind:'rejection' as const},{deadlineAt:null}]) {
    expect((await compareFixtures([app],[{...receipt,...patch}]))?.[1].status).toBe('Conflicting evidence');
  }
  expect((await compareFixtures([{...app,employer:'Other'}],[]))?.[1].status).toBe('No exact match');
  const ambiguous=(await compareFixtures([app,{...app,id:'other'}],[]))?.[1];
  expect(ambiguous?.status).toBe('Check for duplicates');
  expect(ambiguous?.applicationId).toBeUndefined();
});
it('stops on unexpected content, missing timezone, ambiguous time, malformed IDs, conflict or reader failure',async()=>{
  const [,invite]=await fixtureInbox.read() as Record<string,unknown>[];
  for (const change of [{body:'untrusted content'},{zone:''},{date:'2026-11-01T01:30'},{evidence:'bad'},{requisition:'unknown'},{date:'2027-01-12T10:30'}]) {
    expect(await compareFixtures([],[],reader({...invite,...change}),fixtureCalendar)).toBeNull();
  }
  expect(await compareFixtures([],[],{read:async()=>{throw Error('untrusted');}})).toBeNull();
});
