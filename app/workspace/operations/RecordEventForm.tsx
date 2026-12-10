'use client';

import { useActionState } from 'react';
import { MANUAL_EVENT_KINDS } from '@/lib/record-event-input';
import { recordEventAction, type RecordEventState } from './actions';
import s from './operations.module.css';

const LABEL: Record<(typeof MANUAL_EVENT_KINDS)[number], string> = {
  employer_receipt: 'Employer receipt (confirms)', portal_confirmation: 'Portal confirmation (confirms)',
  assessment_invite: 'Assessment invite', interview_invite: 'Interview invite', recruiter_reply: 'Recruiter reply',
  rejection: 'Rejection', offer: 'Offer', blocker_opened: 'Blocker opened', blocker_resolved: 'Blocker resolved',
};

export function RecordEventForm({ apps }: { apps: Array<{ id: string; employer: string; title: string }> }) {
  const [state, action, pending] = useActionState<RecordEventState, FormData>(recordEventAction, {});
  return <section className={s.paper} aria-labelledby="ops-record">
    <h2 id="ops-record">Record an event</h2>
    <p>Add what actually happened. Nothing here submits an application or contacts anyone.</p>
    {pending && <p role="status">Saving…</p>}
    {!pending && state.error && <p role="alert">{state.error}</p>}
    {!pending && state.message && <p role="status">{state.message}</p>}
    <form action={action} className={s.form}>
      <label>Application
        <select name="applicationId" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {apps.map(a => <option key={a.id} value={a.id}>{a.employer}, {a.title}</option>)}
        </select></label>
      <label>What happened
        <select name="kind" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {MANUAL_EVENT_KINDS.map(k => <option key={k} value={k}>{LABEL[k]}</option>)}
        </select></label>
      <label>Deadline (invites only)<input type="datetime-local" name="deadlineAt" /></label>
      <label>Deadline timezone, e.g. America/Chicago<input type="text" name="deadlineTz" maxLength={64} /></label>
      <label>Résumé version used (optional)<input type="text" name="resumeVersion" maxLength={120} /></label>
      <label>Reference, to avoid double entry (optional)<input type="text" name="dedupeKey" maxLength={200} /></label>
      <fieldset><legend>Blocker details (blocker opened only)</legend>
        <label>Issue<input type="text" name="issue" maxLength={500} /></label>
        <label>What was tried<input type="text" name="tried" maxLength={500} /></label>
        <label>What was saved<input type="text" name="saved" maxLength={500} /></label>
        <label>Exact next action<input type="text" name="nextAction" maxLength={500} /></label>
        <label>Group<input type="text" name="group" maxLength={500} /></label>
      </fieldset>
      <button type="submit" disabled={pending}>Record event</button>
    </form>
  </section>;
}
