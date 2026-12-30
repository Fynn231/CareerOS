'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { isInteractive } from './interaction';
import { Shortlist } from './Shortlist';
import { Launch } from './Launch';
import { PlayerRail } from './PlayerRail';
import { STATIC_DEMO } from '@/lib/static-demo';
import { FitDossier } from './FitDossier';
import { EncounterCard } from './EncounterCard';
import { encounters } from './fixtures';
import { filters, initialDeck, reduceDeck, visibleEncounters, type DeckAction, type Encounter } from './model';
import s from './QuestDeck.module.css';

export function QuestDeck({ jobs = encounters, landing = false }: { jobs?: Encounter[]; landing?: boolean }) {
  const [state, setState] = useState(initialDeck);
  const [answers,setAnswers] = useState<Partial<Record<string,number>>>({});
  const [direction,setDirection] = useState(1);
  const [roster, setRoster] = useState(false);
  const [feedback, setFeedback] = useState('');
  const Heading = landing ? 'h2' : 'h1';
  const board = useRef<HTMLElement>(null);
  const deckFocus = useRef<HTMLDivElement>(null);
  const visible = visibleEncounters(jobs, state.filter);
  const job = visible[state.index];
  const saved = (id: string) => state.saved.includes(id);
  const dispatch = (action: DeckAction) => setState(current => reduceDeck(current, action, jobs));
  const move = (delta: number) => {setDirection(delta); dispatch({type: 'move', delta}); setFeedback('');};
  const browse = () => { setRoster(false); setFeedback(''); requestAnimationFrame(() => deckFocus.current?.focus()); };
  function visit(id?:string) {
    if (id) dispatch({type:'visit',id});
    setFeedback('');
    setRoster(false);
    board.current?.focus({preventScroll:true});
    board.current?.scrollIntoView?.({block:'start'});
  }
  return <main className={s.desk} onKeyDown={e => {
    if (roster || isInteractive(e.target) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1);
    }
  }}>
    {landing && <Launch jobs={jobs} visit={visit}/>}
    <header ref={board} tabIndex={-1} className={s.intro}>
      <div><p className={s.eyebrow}>{landing ? 'Fictional demo / Discover roles' : 'Quest Board / Discover roles'}</p>
        <Heading>{landing ? 'Quest Board' : 'Find your next role.'}</Heading>
        <p>Shortlist a fictional role, try its practice challenge and compare your options.</p>
      </div>
      <button className={s.shortlistButton} aria-expanded={roster} onClick={() => {setRoster(!roster); setFeedback('');}}>{roster ? 'Back to roles' : 'My shortlist ('+state.saved.length+')'}</button>
    </header>
    <div className={s.layout} data-roster={roster}>
      <div className={s.center} ref={deckFocus} tabIndex={-1}>
        {roster ? <Shortlist jobs={jobs.filter(j=>state.saved.includes(j.id))} browse={browse}
          visit={id=>{ dispatch({type:'visit',id}); browse(); }}/> : <>
          <div className={s.filters} role="group" aria-label="Encounter category">{filters.map(filter => <button key={filter} aria-pressed={state.filter === filter} onClick={() => {dispatch({type: 'filter', filter}); setFeedback('');}}>{filter}</button>)}</div>
          {job ? <EncounterCard direction={direction} job={job} saved={state.saved.includes(job.id)} onToggle={() => {
            dispatch({type: 'toggle', id: job.id});
            setFeedback(state.saved.includes(job.id) ? `${job.title} removed from your shortlist.` : `${job.title} shortlisted for this session. No application sent.`);
          }} onMove={move} /> : <div className={s.empty}><h2>No encounters in this category.</h2><p>Try another category to continue exploring.</p><button className={s.quietButton} onClick={() => dispatch({type: 'filter', filter: 'All encounters'})}>Reset to all encounters</button></div>}
          {visible.length>1 && <div className={s.dots} aria-hidden="true">{visible.map((j,i)=><span key={j.id} data-state={i===state.index?'now':saved(j.id)?'saved':i<state.index?'seen':'next'}/>)}</div>}
          <div className={s.deckNav}>
            <button aria-label="Previous job" disabled={state.index === 0 || !job} onClick={() => move(-1)}>← Previous</button>
            <p role="status" aria-live="polite" aria-atomic="true">Encounter {visible.length ? state.index + 1 : 0} / {visible.length}<span>{feedback || (job ? `${job.title} · Swipe or use ← →` : 'No fictional roles available')}</span></p>
            <button aria-label="Next job" disabled={state.index >= visible.length - 1 || !job} onClick={() => move(1)}>Next →</button>
          </div>
          {job && state.index === visible.length - 1 && <div className={s.endNote}>You’ve reached this path’s end.<button onClick={() => {dispatch({type: 'filter', filter: state.filter}); setFeedback('Back at the first encounter.');}}>Return to first encounter</button></div>}
        </>}
      </div>
      {job && !roster && <FitDossier job={job} choice={answers[job.id]}
        answer={choice=>setAnswers(previous=>({...previous,[job.id]:choice}))}/>}
    </div>
    <PlayerRail />
    <footer className={s.footer}>
      {!STATIC_DEMO && <Link href="/prepare" prefetch={false}>Local application prep</Link>}<span>SESSION DEMO · Fictional jobs · Not saved after refresh.</span><span>Authored classes, not automatic hiring assessments. No application is submitted.</span></footer>
  </main>;
}
