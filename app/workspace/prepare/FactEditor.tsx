"use client";

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { categories, currentFacts, sources, type FactVersion } from '@/lib/candidate-facts';
import { saveFact } from './fact-action';
import s from './PrepareWorkspace.module.css';

function Edit({ fact }: { fact?: FactVersion }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{error?: string; message?: string}>({});
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setResult({});
    try {
      const next = await saveFact(data);
      setResult(next);
      if (next.message) { form.reset(); router.refresh(); }
    } catch { setResult({ error: 'Save unconfirmed. Reload before retrying.' }); }
    finally { setPending(false); }
  }
  return <form onSubmit={save} className={s.fact}>
    <input type="hidden" name="revision" value={fact?.revision ?? 0}/>
    <fieldset disabled={pending}>
      <legend>{fact ? 'Save a correction' : 'New fact'}</legend>
      <label>Short name (letters, numbers, underscores or hyphens)
        <input className={s.textarea} name="key" required maxLength={40} pattern="[a-zA-Z][a-zA-Z0-9_\-]*"
          placeholder="e.g. city" readOnly={!!fact} defaultValue={fact?.key}/>
      </label>
      <label>Type<select name="category" defaultValue={fact?.category}>
        {Object.entries(categories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Value<input className={s.textarea} name="value" required maxLength={500} defaultValue={fact?.value}/></label>
      <label>Source<select name="provenance" required defaultValue="">
        <option value="" disabled>Choose a source</option>
        {Object.entries(sources).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </fieldset>
    <button aria-disabled={pending} aria-busy={pending}>{fact ? 'Save correction' : 'Save fact'}</button>
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </form>;
}

export function FactEditor({ history }: { history: FactVersion[] }) {
  return <details className={s.paper}>
    <summary>My facts · {currentFacts(history).length}</summary>
    <p>Shared across your jobs. Only facts you confirm can support checks. Planned credentials stay excluded.
      Corrections keep previous versions. Leave out secrets, identity numbers and legal answers.</p>
    {currentFacts(history).map(f => <details key={f.key} className={s.fact}>
      <summary>{f.key} · {categories[f.category]} · v{f.revision}</summary>
      {history.filter(row => row.key === f.key).map(row =>
        <p key={row.revision}>v{row.revision} · {categories[row.category]} · {sources[row.provenance]} — {row.value}</p>)}
      <Edit key={f.revision} fact={f}/>
    </details>)}
    <Edit/>
  </details>;
}
