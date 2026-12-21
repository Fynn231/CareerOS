"use client";
import { useActionState } from 'react';
import { changeSimulationGrant } from './actions';
import s from '../prepare/PrepareWorkspace.module.css';

export function GrantForm({options, grant}:{options?:{key:string; label:string}[]; grant?:string}) {
  const [result,submit,pending]=useActionState(changeSimulationGrant,{});
  return <form className={s.fact} action={submit}>
    {grant ? <>
      <input type="hidden" name="grant" value={grant}/>
      <input type="hidden" name="action" value="revoke"/>
    </> : <>
      <input type="hidden" name="action" value="issue"/>
      <fieldset disabled={pending}>
        <legend>Jobs and exact résumé versions</legend>
        {options?.map(o=><label className={s.confirm} key={o.key}>
          <input type="checkbox" name="scope" value={o.key}/>{o.label}
        </label>)}
      </fieldset>
      <label>Expires after<select name="minutes">{[5,15,30,60].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
      <label>Maximum attempts<input type="number" className={s.textarea} defaultValue={1} name="limit" min={1} max={Math.min(options?.length??1,50)} required/></label>
      <label className={s.confirm}><input type="checkbox" name="consent" value="fake_submit" required/>
        I allow only the selected jobs and files in the fictional portal.</label>
    </>}
    <button disabled={pending}>{grant?'Revoke permission':'Allow simulation'}</button>
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </form>;
}
