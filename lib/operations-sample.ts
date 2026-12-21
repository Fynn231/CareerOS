/** Fictional sample records for the Operations view. No real employers, people or documents. */
import type { ApplicationRecord, RecordEvent } from './application-records';

const a = (id: string, employer: string, title: string, requisitionId: string | null, stage: string, track: 'main' | 'side_income' = 'main'): ApplicationRecord =>
  ({ id, selectedResumeId: 'doc-' + id, employer, title, requisitionId, canonicalUrl: null, location: null, track, stage, discoverySource: null, discoveryJobId: null });
const e = (applicationId: string, kind: RecordEvent['kind'], occurredAt: string, extra: Partial<RecordEvent> = {}): RecordEvent =>
  ({ applicationId, resumeDocumentId: 'doc-' + applicationId, kind, occurredAt, dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, ...extra });

export const SAMPLE_APPLICATIONS: ApplicationRecord[] = [
  a('s1', 'Harbor County IT', 'Help Desk Analyst', 'REQ-1042', 'applied'),
  a('s2', 'Harbor County IT', 'Help Desk Analyst', 'REQ-1043', 'saved'),
  a('s3', 'Meridian Biologics', 'IT Systems Analyst', 'R-7731', 'saved'),
  a('s4', 'Lakeshore Health', 'Service Desk Associate', null, 'applied'),
  a('s5', 'Northwind Robotics', 'Junior QA Analyst', 'NW-88', 'screening'),
  a('s6', 'Pixel Freelance Studio', 'Part-time Support Contractor', 'PF-3', 'applied', 'side_income'),
  a('s7', 'Cedar Ridge Labs', 'Data Quality Associate', 'CR-12', 'saved'),
];

export const SAMPLE_EVENTS: RecordEvent[] = [
  e('s1', 'prepared', '2026-12-08T14:00:00Z', { resumeVersion: 'RT-Support v2' }),
  e('s1', 'portal_confirmation', '2026-12-08T15:00:00Z', { dedupeKey: 'conf-harbor-1042', resumeVersion: 'RT-Support v2' }),
  e('s1', 'employer_receipt', '2026-12-08T16:30:00Z', { dedupeKey: 'mail-harbor-1042' }),
  e('s3', 'prepared', '2026-12-08T17:00:00Z', { resumeVersion: 'RT-Systems-QA v1' }),
  e('s3', 'blocker_opened', '2026-12-08T18:00:00Z', { detail: { issue: 'Email verification code needed', tried: 'Completed the form up to the final step', saved: 'Draft kept in the portal', nextAction: 'Enter the code sent to the applicant', group: 'verification' } }),
  e('s5', 'assessment_invite', '2026-12-09T13:00:00Z', { deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago', resumeVersion: 'RT-Systems-QA v1' }),
  e('s6', 'portal_confirmation', '2026-12-07T12:00:00Z', { dedupeKey: 'conf-pf-3' }),
  e('s7', 'prepared', '2026-12-09T10:00:00Z', { resumeVersion: 'RT-Data v2' }),
];
