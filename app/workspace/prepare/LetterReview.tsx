"use client";

import { useState } from 'react';
import { claimFacts, type Fact } from '@/lib/candidate-facts';
import { checkCoverLetter } from '@/lib/cover-letter-check';
import s from './PrepareWorkspace.module.css';

type Props = { employer: string; employers: string[]; facts?: Fact[] };

export function LetterReview({ employer, employers, facts = [] }: Props) {
  const [text, setText] = useState('');
  const [checked, setChecked] = useState(false);
  const known = claimFacts(facts);
  const findings = checked ? checkCoverLetter(text, employer, known, employers) : [];
  return <section aria-labelledby="letter-heading">
    <h3 className={s.step} id="letter-heading">Check a cover letter for {employer}</h3>
    <p id="letter-help">Optional. Look for placeholders, other saved employers and unsupported claims.
      Your text stays in this tab and clears when you switch jobs. Nothing is rewritten.</p>
    <label>Cover letter draft
      <textarea rows={5} className={s.textarea} aria-describedby="letter-help" autoComplete="off" spellCheck={false}
        value={text} onChange={e => { setText(e.target.value); setChecked(false); }}/>
    </label>
    {text.length > 20000 && <p role="alert">Check up to 20,000 characters at a time. Split the letter into sections.</p>}
    <button type="button" disabled={!text.trim() || text.length > 20000} onClick={() => setChecked(true)}>Check claims</button>
    {checked && <>
      <p role="status">{findings.length ? findings.length + (findings.length === 1 ? ' item to review.' : ' items to review.') : 'No patterns flagged.'} This check can miss claims. Verify each sentence yourself.</p>
      {!known.statements.length && !known.credentials.length && !known.tools.length &&
        <p>No confirmed statements, credentials or tools are available for comparison.</p>}
      <ol className={s.flags}>
        {findings.map((item, index) => <li key={index}>
          <strong>{item.detail}</strong><p>{item.sentence}</p>
        </li>)}
      </ol>
    </>}
  </section>;
}
