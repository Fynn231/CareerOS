"use client";

import { useState } from 'react';
import { reviewPreparation } from '@/lib/preparation-review';
import { markPrepared, type PreparedResult } from './prepared-action';
import s from './PrepareWorkspace.module.css';

type Props = { applicationId: string; documentId: string; again: boolean };

export function MarkPrepared({ applicationId, documentId, again }: Props) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<PreparedResult>({});
  const [fields, setFields] = useState('');
  const [legal, setLegal] = useState('');
  const review = reviewPreparation(fields, legal, !!documentId);
  async function run() {
    if (pending || !review.ready || result.message) return;
    setPending(true);
    setResult({});
    const form = new FormData();
    form.set('applicationId', applicationId);
    form.set('documentId', documentId);
    form.set('fields', fields);
    form.set('legal', legal);
    try {
      setResult(await markPrepared(form));
    } catch {
      setResult({ error: 'The result could not be confirmed. Reload before retrying.' });
    } finally {
      setPending(false);
    }
  }
  return <section aria-labelledby="review-title" className={s.review}>
    <h3 id="review-title">Final check</h3>
    <p>Review the employer’s form yourself. CareerOS can’t see it. Keep your answers on the form.</p>
    {!documentId && <p>Save a résumé choice above before you review.</p>}
    {documentId && !result.message && <>
      <label>Required questions
        <select value={fields} disabled={pending} onChange={e => { setFields(e.target.value); setResult({}); }}>
          <option value="">Choose a status</option>
          <option value="waiting">I still need an answer</option>
          <option value="reviewed">I checked every required field. Nothing is missing.</option>
        </select>
      </label>
      <label>Legal attestations
        <select value={legal} disabled={pending} onChange={e => { setLegal(e.target.value); setResult({}); }}>
          <option value="">Choose a status</option>
          <option value="waiting">I still need to respond</option>
          <option value="none">The form has none</option>
          <option value="personally-completed">I answered these myself</option>
        </select>
      </label>
      <div aria-live="polite" id="outstanding">
        {review.needsOwner.map(f => <p key={f.key}>{f.label} · {f.key === 'questions' ? 'Check for missing answers.' : f.reason}</p>)}
        {review.ready && <p>Checks complete. You can mark this job ready.</p>}
      </div>
      <button type="button" onClick={run} aria-disabled={pending || !review.ready} aria-busy={pending} aria-describedby="outstanding prepared-help">
        {pending ? 'Saving…' : again ? 'Mark ready with this résumé' : 'Mark ready to submit'}</button>
      <p id="prepared-help">This updates your Ready count. Nothing is submitted or confirmed.</p>
    </>}
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </section>;
}
