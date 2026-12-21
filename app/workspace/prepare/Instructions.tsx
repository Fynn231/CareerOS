"use client";

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { currentRules, ruleNames, type Rule } from '@/lib/operating-policy';
import { saveInstruction } from './policy-action';
import s from './PrepareWorkspace.module.css';

type Props = { app: string; documentId: string; rules: Rule[]; at: string };

function Editor({ app, documentId, rule }: Pick<Props,'app'|'documentId'> & {rule?: Rule}) {
  const router = useRouter();
  const [kind,setKind] = useState<Rule['kind']>(rule?.kind ?? 'field');
  const [pending,setPending] = useState(false);
  const [result,setResult] = useState<{error?: string; message?: string}>({});
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setResult({});
    try {
      const next = await saveInstruction(data);
      setResult(next);
      if (next.message) {
        if (!rule) { form.reset(); setKind('field'); }
        router.refresh();
      }
    } catch { setResult({error:'Reload to verify whether this instruction was saved.'}); }
    finally { setPending(false); }
  }
  return <form className={s.fact} onSubmit={save}>
    <input type="hidden" name="rule" value={rule?.rule_id ?? ''}/>
    <input type="hidden" name="version" value={rule?.version ?? 0}/>
    <input type="hidden" name="documentId" value={documentId}/>
    <fieldset disabled={pending}>
      <legend>{rule ? 'New version' : 'Add an instruction'}</legend>
      <label>Apply to<select name="scope" defaultValue={rule && !rule.application_id ? 'all' : app}>
        <option value={app}>This job</option><option value="all">All my jobs</option>
      </select></label>
      <label>Rule<select name="kind" value={kind} onChange={e=>setKind(e.target.value as Rule['kind'])}>
        {Object.entries(ruleNames).filter(([k])=>rule || k!=='disabled').map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>
      {(kind === 'field' || kind === 'credential') && <label>Fact name
        <input className={s.textarea} name="subject" maxLength={40} required defaultValue={rule?.kind===kind ? rule.subject : ''}/>
      </label>}
      <label>Reason shown if blocked
        <input className={s.textarea} name="instruction" maxLength={300} required defaultValue={rule?.instruction}/>
      </label>
    </fieldset>
    {kind==='resume' && <p>{documentId ? 'This pins the saved version shown above.' : 'Save a résumé choice first.'}</p>}
    <button aria-disabled={pending} aria-busy={pending} disabled={kind==='resume' && !documentId}>
      {rule ? 'Save new version' : 'Save instruction'}
    </button>
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </form>;
}

export function Instructions({ app, documentId, rules, at }: Props) {
  const active = currentRules(rules,new Date(at)).filter(r=>!r.application_id || r.application_id===app);
  return <details className={s.suggestion}>
    <summary>Standing instructions · {active.filter(r=>r.kind!=='disabled').length} active</summary>
    <p>Rules can stop preparation. They never approve a submission. Corrections take effect immediately and keep the earlier versions.</p>
    {active.map(rule=><details key={rule.rule_id}>
      <summary>{rule.application_id ? 'This job' : 'All jobs'} · {rule.instruction} · v{rule.version}</summary>
      {rules.filter(r=>r.rule_id===rule.rule_id).map(r=><p key={r.version}>
        v{r.version} · {r.effective_at.slice(0,10)} · {ruleNames[r.kind]} {r.subject} — {r.instruction}
      </p>)}
      <Editor key={rule.version} app={app} documentId={documentId} rule={rule}/>
    </details>)}
    <Editor app={app} documentId={documentId}/>
  </details>;
}
