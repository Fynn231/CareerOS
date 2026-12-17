'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ApplicationRecord, RecordEvent } from '@/lib/application-records';
import { commitImportAction, type CommitState } from './actions';
import { parseImport, previewImport, type Preview } from '@/lib/application-import';
import s from './import.module.css';

const LABELS: Record<string, string> = {
  new: 'New record', exact: 'Matches existing', needs_review: 'Needs review',
  duplicate_receipt: 'Duplicate receipt (not counted)', invalid: 'Invalid',
};

export function ImportPreview({ account, unavailable }: { account?: { apps: ApplicationRecord[]; events: RecordEvent[] }; unavailable?: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<CommitState>({});
  const [previewed, setPreviewed] = useState<{ text: string; format: 'csv' | 'json' } | null>(null);
  const [text, setText] = useState('');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [fileError, setFileError] = useState('');

  const run = (source: string, fmt: 'csv' | 'json') => {
    const parsed = parseImport(source, fmt);
    if (parsed.errors.length > 0) {
      setPreview(null); setFileError(parsed.errors[0].message); return;
    }
    setFileError(''); setResult({}); setPreviewed({ text: source, format: fmt });
    setPreview(previewImport(parsed.rows, account?.apps ?? [], account?.events ?? []));
  };

  // Saving is offered only for exactly the text that was previewed.
  const current = previewed?.text === text && previewed.format === format;
  const save = async () => {
    if (saving || !previewed) return;
    setSaving(true); setResult({});
    try {
      const next = await commitImportAction(previewed.text, previewed.format);
      setResult(next);
      if (next.message) { setPreview(null); setPreviewed(null); router.refresh(); }
    } catch {
      setResult({ error: 'The import was not confirmed. Check Operations before trying again.' });
    } finally { setSaving(false); }
  };

  return <main id="careeros-import" className={s.root}>
    <p className={s.eyebrow}>CareerOS · Import preview</p>
    <h1>Preview an application list</h1>
    <p>Paste CSV or JSON to see what would be new, matched, needing review, or a duplicate receipt. Previewing
      saves nothing. {account ? 'After a clean preview you can save it to your account; existing applications are never edited.' : 'Saving is off here.'} Only receipts and portal confirmations count as confirmed.</p>
    {unavailable && <p role="alert">{unavailable}</p>}
    <section className={s.paper} aria-labelledby="import-input">
      <h2 id="import-input">Your list</h2>
      <div className={s.row}>
        <label>Format{' '}
          <select value={format} onChange={e => setFormat(e.target.value as 'csv' | 'json')}>
            <option value="csv">CSV</option><option value="json">JSON</option>
          </select>
        </label>
      </div>
      <label htmlFor="import-text">Paste records (columns: employer, title, requisition_id, track, status, evidence_kind, evidence_date, evidence_id, deadline, deadline_tz)</label>
      <textarea id="import-text" className={s.area} value={text} onChange={e => setText(e.target.value)} />
      <div className={s.row}>
        <button type="button" className={s.button} onClick={() => run(text, format)}>Preview import</button>
        <span role="status">{fileError}</span>
      </div>
    </section>
    {preview && <section className={s.paper} aria-labelledby="import-result">
      <h2 id="import-result">Preview result</h2>
      <ul className={s.counts} aria-label="Counts from this list">
        <li><strong>{preview.summary.confirmedMain}</strong>Confirmed (main)</li>
        <li><strong>{preview.summary.pendingConfirmation}</strong>Pending confirmation</li>
        <li><strong>{preview.summary.reviewResume}</strong>Review résumé in Prepare</li>
        <li><strong>{preview.summary.ready}</strong>Ready</li>
        <li><strong>{preview.summary.blocked}</strong>Blocked</li>
        <li><strong>{preview.summary.needsReview}</strong>Needs review</li>
        <li><strong>{preview.summary.sideIncomeConfirmed}</strong>Side income confirmed (not in main)</li>
      </ul>
      {!preview.summary.canCommit && <p role="alert" className={s.invalid}>{preview.summary.invalid} invalid and {preview.summary.needsReview} needing review. Resolve them before anything could be imported.</p>}
      {account && preview.summary.canCommit && <div className={s.row}>
        <button type="button" className={s.button} onClick={save} disabled={saving || !current}>{saving ? 'Saving…' : 'Save to my account'}</button>
        {!current && <span>The text changed. Preview again before saving.</span>}
      </div>}
      <div className={s.tableWrap}>
        <table className={s.table}>
          <caption>Row by row</caption>
          <thead><tr><th scope="col">Row</th><th scope="col">Result</th><th scope="col">Employer</th><th scope="col">Title</th><th scope="col">Why</th></tr></thead>
          <tbody>{preview.rows.map(r => <tr key={r.row}>
            <td>{r.row}</td>
            <td className={r.label === 'invalid' ? s.invalid : undefined}>{LABELS[r.label]}</td>
            <td>{r.raw.employer}</td><td>{r.raw.title}</td><td>{r.reason}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>}
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message} <Link href="/workspace/operations">Open Operations</Link></p>}
  </main>;
}
