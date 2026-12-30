import { guideFor, guideName } from './EncounterArt';
import type { Encounter } from './model';
import s from './GuidePortrait.module.css';

export function GuidePortrait({job,caption=false}:{job:Encounter; caption?:boolean}) {
  const guide=guideFor(job.track,job.category);
  const label=guideName(guide);
  return <span className={s.window} data-guide={guide} role={caption?'img':undefined}
    aria-label={caption?label:undefined} aria-hidden={!caption}>
    {caption && <span className={s.name}>{label}</span>}
  </span>;
}
