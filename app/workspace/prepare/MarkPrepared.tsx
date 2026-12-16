"use client";

import { useState } from 'react';
import { markPrepared, type PreparedResult } from './prepared-action';
import s from './PrepareWorkspace.module.css';

/** Shown for a saved job with a saved résumé. "Ready" is your own record that preparation is finished. */
export function MarkPrepared({ applicationId, again = false }: { applicationId: string; again?: boolean }) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<PreparedResult>({});
  async function run() {
    if (pending) return;
    setPending(true); setResult({});
    const form = new FormData();
    form.set('applicationId', applicationId);
    try { setResult(await markPrepared(form)); } catch { setResult({ error: 'The result could not be confirmed. Reload before retrying.' }); } finally { setPending(false); }
  }
  return <div className={s.links}>
    <button type="button" onClick={run} disabled={pending} aria-busy={pending} aria-describedby="prepared-help">
      {pending ? 'Saving…' : again ? 'Mark ready with this résumé' : 'Mark ready to submit'}</button>
    <p id="prepared-help">Use this when preparation is finished. It adds the job to your Ready count. It does not submit anything and is not a receipt.</p>
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </div>;
}
