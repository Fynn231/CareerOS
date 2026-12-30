'use client';
import { useRef } from 'react';
import type { Encounter } from './model';
import { isInteractive, swipeDirection } from './interaction';
import { GuidePortrait } from './GuidePortrait';
import { challenges } from './practice';
import s from './QuestDeck.module.css';

export function EncounterCard({ job, saved, onToggle, onMove, direction }: {
  direction: number; job: Encounter; saved: boolean; onToggle: () => void; onMove: (delta: number) => void;
}) {
  const gesture = useRef<{ id: number; x: number; y: number; vertical: boolean } | null>(null);
  function reset(element:HTMLElement) {
    gesture.current = null;
    element.style.removeProperty('--drag');
    delete element.dataset.dragging;
  }
  return <div className={s.cardStage}><article className={s.card} data-testid="quest-card" data-category={job.category} tabIndex={0} aria-label={`${job.title} encounter card. Use left and right arrows or swipe to browse.`}
    onPointerDown={e => {
      if (isInteractive(e.target) || e.button !== 0 || e.isPrimary === false) return;
      if (gesture.current) { reset(e.currentTarget); return; }
      gesture.current = {id: e.pointerId, x: e.clientX, y: e.clientY, vertical: false};
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }}
    onPointerMove={e => {
      const g = gesture.current;
      if (!g || g.id !== e.pointerId) return;
      if (Math.abs(e.clientY - g.y) > 12 && Math.abs(e.clientY - g.y) >= Math.abs(e.clientX - g.x)) g.vertical = true;
      if (g.vertical) { reset(e.currentTarget); return; }
      const x=Math.max(-14,Math.min(14,(e.clientX-g.x)*.2));
      e.currentTarget.dataset.dragging='true';
      e.currentTarget.style.setProperty('--drag',x+'px');
    }}
    onPointerCancel={e=>reset(e.currentTarget)}
    onLostPointerCapture={e=>reset(e.currentTarget)}
    onPointerUp={e => {
      const g = gesture.current;
      reset(e.currentTarget);
      if (!g || g.id !== e.pointerId || g.vertical || isInteractive(e.target)) return;
      const swipe = swipeDirection(e.clientX - g.x, e.clientY - g.y);
      if (swipe) onMove(swipe);
    }}>
    <div key={job.id} data-entry={direction<0?"left":"right"} className={s.cardInner}>
      <div className={s.cardTop}><span>{job.category === 'Main quests' ? '◇ Main quest' : job.category === 'Side quests' ? '⌖ Side quest' : '✦ Final boss'}</span><span>Fictional role</span></div>
      <div className={s.art}><GuidePortrait job={job} caption/></div>
      <div className={s.cardCopy}>
        <p className={s.eyebrow}>{job.track}</p>
        <h2 data-testid="quest-role">{job.title}</h2>
        <p className={s.employer}>{job.employer}<br />{job.location}</p>
        <p className={s.summary}>{job.summary}</p>
        <ul className={s.chips} aria-label="What this encounter offers">
          {challenges[job.id] && <li>Challenge ready to practise</li>}
          <li>{job.gaps.length} next {job.gaps.length===1?'step':'steps'} to build</li>
        </ul>
      </div>
      <div className={s.cardBottom}><button className={s.saveRole} onClick={onToggle}>{saved ? 'Remove from shortlist' : 'Shortlist role'} <span aria-hidden="true">{saved ? '−' : '+'}</span></button><small>{saved?'Shortlisted this session':'Save for this session'}<br />No application sent.</small></div>
    </div>
  </article></div>;
}
