"use client";

import { useState } from 'react';
import type { FactVersion } from '@/lib/candidate-facts';
import { reviewFields, reviewPreparation } from '@/lib/preparation-review';
import { markPrepared, type PreparedResult } from './prepared-action';
import s from './PrepareWorkspace.module.css';

type Props = { previousKeys?:string[]; facts: FactVersion[]; applicationId: string; documentId: string; again: boolean };

export function MarkPrepared({ previousKeys, facts, applicationId, documentId, again }: Props) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<PreparedResult>({});
  const [fields, setFields] = useState('');
  const [legal, setLegal] = useState('');
  const review = reviewPreparation(fields, legal, !!documentId);
  const [keys, setKeys] = useState(previousKeys?.join(',') ?? '');
  const { check, versions } = reviewFields(keys, facts);
  const ready = review.ready && check.ready;
  async function run() {
    if (pending || !ready || result.message) return;
    setPending(true);
    setResult({});
    const form = new FormData();
    form.set('applicationId', applicationId);
    form.set('documentId', documentId);
    form.set('fields', fields);
    form.set('legal', legal);
    form.set('keys', keys);
    form.set('versions', versions);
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
      <label>Required fact names (optional, comma separated)
        <input className={s.textarea} maxLength={500} placeholder="city, email" disabled={pending}
          value={keys} onChange={e => { setKeys(e.target.value); setFields(''); setResult({}); }}/>
      </label>
      <p>Enter names from My facts to check individual fields for this job. CareerOS saves the names and version numbers you review. Keep your answers on the form.</p>
      {check.fields.map(f => <p key={f.key}>{f.label} · {f.state === 'filled' ? 'Confirmed value available' : 'Add or confirm this field in My facts.'}</p>)}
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
        {ready && <p>Checks complete. You can mark this job ready.</p>}
      </div>
      <button type="button" onClick={run} aria-disabled={pending || !ready} aria-busy={pending} aria-describedby="outstanding prepared-help">
        {pending ? 'Saving…' : again ? 'Mark ready with this résumé' : 'Mark ready to submit'}</button>
      <p id="prepared-help">This updates your Ready count. Nothing is submitted or confirmed.</p>
    </>}
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </section>;
}
