"use client";

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { newYorkDate } from '@/lib/followups';
import { confirmSubmission } from './submission-action';
import s from './PrepareWorkspace.module.css';

export function SubmissionConfirmation({ applicationId, stage }: { applicationId: string; stage: string }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const [date, setDate] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !confirmed) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setResult({});
    try {
      const response = await confirmSubmission(data);
      setResult(response);
      if (response.message) router.refresh();
    } catch {
      setResult({ error: 'The result could not be confirmed. Reload the tracker before retrying.' });
    } finally {
      setPending(false);
    }
  }
  return <section className={s.paper} aria-labelledby="submission-heading">
    <p className={s.eyebrow}>03 / Record your application</p>
    <h2 id="submission-heading">Applied on the employer’s site?</h2>
    <p>Submit on the actual posting first. Record it here only after you finish. This saves your report, not an employer-verified receipt.</p>
    {result.message ? <p role="status">{result.message}</p> : stage === 'saved' ? <form onSubmit={submit}>
      <input type="hidden" name="applicationId" value={applicationId}/>
      <label>Submission date<input type="date" name="appliedDate" required max={newYorkDate(new Date())} value={date} onChange={event => setDate(event.target.value)} disabled={pending}/></label>
      <label className={s.confirm}><input type="checkbox" name="confirmed" value="yes" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={pending}/>I confirm I submitted this application on the employer’s site.</label>
      <button disabled={!confirmed || !date || pending}>{pending ? 'Recording submission…' : 'Confirm submission & update tracker'}</button>
      {result.error && <p role="alert">{result.error}</p>}
    </form> : <p>This application is already at “{stage}”. Manage later stages in the tracker; preparation will not reset them.</p>}
    <div className={s.links}><Link href="/workspace">Open tracker & schedule follow-up</Link><Link href={`/workspace/contacts?application=${applicationId}`}>Manage recruiter contacts</Link></div>
    <p>Contacts are entered manually and can be linked to this saved application. Follow-up dates are reminders inside the workspace; no messages are sent.</p>
  </section>;
}
