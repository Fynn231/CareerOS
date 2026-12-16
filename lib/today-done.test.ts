import { expect, it } from 'vitest';
import { rankToday, type ApplicationRecord, type RecordEvent } from './application-records';

const app = (over: Partial<ApplicationRecord> = {}): ApplicationRecord => ({ id: 'a', employer: 'Acme', title: 'Analyst', requisitionId: null,
  canonicalUrl: null, location: null, track: 'main', stage: 'screening', discoverySource: null, discoveryJobId: null, ...over });
const event = (over: Partial<RecordEvent>): RecordEvent => ({ id: 'e1', applicationId: 'a', kind: 'interview_invite', occurredAt: '2026-12-01T00:00:00Z',
  dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, ...over });
const rank = (events: RecordEvent[], a = app()) => rankToday({ apps: [a], events, leads: [], now: new Date('2026-12-14T00:00:00Z') });

it('moves a completed item to recently done for a week', () => {
  expect(rank([event({})]).queue).toMatchObject([{ kind: 'interview', eventId: 'e1' }]);
  const done = rank([event({ completedAt: '2026-12-13T00:00:00Z' })]);
  expect(done.queue).toEqual([]);
  expect(done.done).toMatchObject([{ eventId: 'e1' }]);
  expect(rank([event({ completedAt: '2026-12-01T00:00:00Z' })]).done).toEqual([]);
});
it('drops invites once the application is closed or a later rejection arrives', () => {
  expect(rank([event({})], app({ stage: 'rejected' })).queue).toEqual([]);
  expect(rank([event({}), event({ id: 'e2', kind: 'rejection', occurredAt: '2026-12-02T00:00:00Z' })]).queue).toEqual([]);
  expect(rank([event({ id: 'e2', kind: 'rejection', occurredAt: '2026-11-01T00:00:00Z' }), event({})]).queue).toHaveLength(1);
});
it('offers no Reopen when the item could not come back', () => {
  const finished = event({ completedAt: '2026-12-13T00:00:00Z' });
  expect(rank([finished], app({ stage: 'rejected' })).done).toEqual([]);
  expect(rank([finished, event({ id: 'e2', kind: 'rejection', occurredAt: '2026-12-02T00:00:00Z' })]).done).toEqual([]);
  expect(rank([finished, event({ id: 'e3', kind: 'blocker_opened', occurredAt: '2026-12-02T00:00:00Z' })]).done).toEqual([]);
});
