'use client';

import { useRef, useState } from 'react';
import s from './practice.module.css';

// A fixed lesson. Answers never produce a verdict, change readiness or grant permission.
const lessons = [
  {
    title: 'Match the file', stage: 'Preparation',
    source: 'The posting', evidence: 'Operations analyst · CK-41. Include a résumé for this opening.',
    question: 'Which attachment belongs to this application?',
    choices: [
      ['CK-14 · Research analyst.pdf', 'The employer matches, but the requisition and title differ. Check both before attaching a file.'],
      ['CK-41 · Operations analyst.pdf', 'The requisition and title both match. Open the file and check its contents before using it.'],
    ], answer: 1,
  },
  {
    title: 'Check the claim', stage: 'Fact check',
    source: 'Confirmed project note', evidence: 'I flagged 18 duplicate bookings for a supervisor to review. I didn’t track the final corrections.',
    question: 'Which line can you support?',
    choices: [
      ['I flagged 18 possible duplicates for review.', 'That matches the work and leaves the outcome open.'],
      ['I prevented 18 double bookings.', 'The note confirms a flag for review. It says nothing about how many bookings were prevented.'],
    ], answer: 0,
  },
  {
    title: 'Read it as the hiring team', stage: 'Writing review',
    source: 'The team’s priority', evidence: 'Observatory staff need to spot scheduling conflicts before they assign telescope time.',
    question: 'Which opening connects the example to this team?',
    choices: [
      ['I’m excited to bring my attention to detail to your innovative organization.', 'You could send that to almost any team. Mention a decision this team has to make.'],
      ['I’d love to help your team catch booking conflicts before two observers count on the same telescope.', 'This gives the reader a concrete reason to care about the booking example.'],
    ], answer: 1,
  },
] as const;

export function ReviewPractice() {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lesson = lessons[step];
  const correct = lesson && choice === lesson.answer;
  function move(next: number) {
    setChoice(null);
    setStep(next);
    heading.current?.focus();
  }

  return <section id="review-practice" className={s.panel} aria-labelledby="practice-heading">
    <div className={s.banner}>
      <div>
        <p className={s.kicker}>Fictional practice · Copper Kite Observatory</p>
        <h2 id="practice-heading" ref={heading} tabIndex={-1}>Before you apply</h2>
        <p>Try three checks on one application. Nothing is saved or sent.</p>
      </div>
      <svg viewBox="0 0 180 128" className={s.art} aria-hidden="true">
        <path fill="currentColor" d="M2 68 67 49 45 5 100 38 138 0 129 44 179 40 139 72 171 119 110 94 85 128 74 87 8 108 37 77Z"/>
        <g transform="rotate(-12 88 64)" stroke="#151623" strokeWidth="5">
          <path fill="#fff7e5" d="M48 14h62l20 22v78H48z"/>
          <path fill="none" d="M109 14v23h21M62 40h35M62 55h49M62 70h22M62 85h17"/>
          <path strokeWidth="14" d="m127 87 25 27"/>
          <circle fill="#9df0d2" cx="111" cy="72" r="28"/>
          <path fill="none" d="m96 71 11 10 19-21"/>
        </g>
      </svg>
    </div>
    <ol className={s.steps} aria-label="Practice progress">
      {lessons.map((item, index) => <li key={item.stage} aria-current={step===index?'step':undefined}>
        <span>{step>index?'Done':'0'+(index+1)}</span> {item.stage}
      </li>)}
    </ol>
    {lesson ? <div className={s.case} key={step}>
      <div className={s.source}>
        <p className={s.kicker}>{lesson.source}</p>
        <p>{lesson.evidence}</p>
      </div>
      <div className={s.review}>
        <h3>{lesson.title}</h3>
        <fieldset>
          <legend>{lesson.question}</legend>
          {lesson.choices.map(([text], i) => <button key={text} type="button" aria-pressed={choice===i}
            onClick={()=>setChoice(i)}>{text}</button>)}
        </fieldset>
        <div role="status" aria-atomic="true">{choice!==null && <p className={s.reason}>
          <strong>{correct?'That fits.':'Try again.'}</strong> {lesson.choices[choice][1]}
        </p>}</div>
        {correct && <button type="button" className={s.next} onClick={()=>move(step+1)}>
          {step===lessons.length-1?'Finish practice':'Next check'} <span aria-hidden="true">→</span>
        </button>}
      </div>
    </div> : <div className={s.finish} role="status">
      <h3>Three checks complete.</h3>
      <p>When a file, answer or target job changes, review the whole package again. A quality review never gives permission to apply.</p>
      <button type="button" className={s.next} onClick={()=>move(0)}>Practice again</button>
    </div>}
  </section>;
}
