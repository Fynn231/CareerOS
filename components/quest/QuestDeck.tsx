'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { isInteractive } from './interaction';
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
  const [direction,setDirection] = useState(1);
  const [roster, setRoster] = useState(false);
  const [feedback, setFeedback] = useState('');
  const Heading = landing ? 'h2' : 'h1';
  const board = useRef<HTMLElement>(null);
  const deckFocus = useRef<HTMLDivElement>(null);
  const visible = visibleEncounters(jobs, state.filter);
  const job = visible[state.index];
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
        <p>Compare fictional jobs, shortlist the ones you like and see which skills to work on.</p>
      </div>
      <button className={s.partyButton} aria-expanded={roster} onClick={() => {setRoster(!roster); setFeedback('');}}>Build your party ({state.saved.length})</button>
    </header>
    <div className={s.layout}>
      <PlayerRail />
      <div className={s.center} ref={deckFocus} tabIndex={-1}>
        {roster ? <section className={s.roster} aria-label="Party roster">
          <p className={s.eyebrow}>Active Party / Shortlisted roles</p><h2>Your party</h2>
          <p>Saved for this session. Recruiting a role never submits an application.</p>
          {state.saved.length === 0 ? <p>Your party is waiting for its first encounter.</p> : <ul>{jobs.filter(j => state.saved.includes(j.id)).map(j => <li key={j.id}><small>{j.category}</small><button aria-label={`View ${j.title}`} onClick={() => {dispatch({type: 'visit', id: j.id}); browse();}}>{j.title} <span aria-hidden="true">↗</span></button><small>{j.employer} · {j.location}</small></li>)}</ul>}
          <button className={s.quietButton} onClick={browse}>Browse encounters</button>
        </section> : <>
          <div className={s.filters} role="group" aria-label="Encounter category">{filters.map(filter => <button key={filter} aria-pressed={state.filter === filter} onClick={() => {dispatch({type: 'filter', filter}); setFeedback('');}}>{filter}</button>)}</div>
          {job ? <EncounterCard direction={direction} job={job} saved={state.saved.includes(job.id)} onToggle={() => {
            dispatch({type: 'toggle', id: job.id});
            setFeedback(state.saved.includes(job.id) ? `${job.title} removed from your party.` : `${job.title} recruited to your session party. No application sent.`);
          }} onMove={move} /> : <div className={s.empty}><h2>No encounters in this category.</h2><p>Try another category to continue exploring.</p><button className={s.quietButton} onClick={() => dispatch({type: 'filter', filter: 'All encounters'})}>Reset to all encounters</button></div>}
          <div className={s.deckNav}>
            <button aria-label="Previous job" disabled={state.index === 0 || !job} onClick={() => move(-1)}>← Previous</button>
            <p role="status" aria-live="polite" aria-atomic="true">Encounter {visible.length ? state.index + 1 : 0} / {visible.length}<span>{feedback || (job ? `${job.title} · Swipe or use ← →` : 'No fictional roles available')}</span></p>
            <button aria-label="Next job" disabled={state.index >= visible.length - 1 || !job} onClick={() => move(1)}>Next →</button>
          </div>
          {job && state.index === visible.length - 1 && <div className={s.endNote}>You’ve reached this path’s end.<button onClick={() => {dispatch({type: 'filter', filter: state.filter}); setFeedback('Back at the first encounter.');}}>Return to first encounter</button></div>}
        </>}
      </div>
      {job && !roster ? <FitDossier job={job} /> : <aside className={s.dossier}><p className={s.eyebrow}>A deliberate next step</p><h2>Keep your options open.</h2><p>Your party is a reading list of fictional roles. Open an encounter to revisit its mission, profile connections, and concrete preparation ideas.</p><p className={s.legend}>No applications, XP, hiring outcomes, or recruitment probabilities are recorded.</p></aside>}
    </div>
    <footer className={s.footer}>
      {!STATIC_DEMO && <Link href="/prepare" prefetch={false}>Local application prep</Link>}<span>SESSION DEMO · Fictional jobs · Not saved after refresh.</span><span>Authored classes, not automatic hiring assessments. No application is submitted.</span></footer>
  </main>;
}
