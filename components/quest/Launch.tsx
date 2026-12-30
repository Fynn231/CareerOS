import { GuidePortrait } from './GuidePortrait';
import Link from 'next/link';
import Image from 'next/image';
import cipher from './art/cipher.webp';
import { STATIC_DEMO } from '@/lib/static-demo';
import type { Encounter } from './model';
import s from './Launch.module.css';

const paths = [
  ['cloud-warden', 'Cloud'],
  ['signal-reader', 'Data'],
  ['product-scout', 'Product'],
  ['platform-compass', 'Systems'],
  ['orbital-backend', 'Software'],
] as const;

export function Launch({jobs,visit}:{jobs:Encounter[];visit:(id?:string)=>void}) {
  return <div className={s.launch}>
    <div className={s.hero}>
      <div className={s.copy}>
        <p className={s.label}><span aria-hidden="true">✦</span> CareerOS / Your campaign</p>
        <h1>Your next <em>move.</em></h1>
        <p className={s.lead}>You are the hero. Each job is an encounter; five mentors help you see what you already bring and what to practise next.</p>
        <div className={s.actions}>
          <button type="button" onClick={()=>visit()}>Explore roles <span aria-hidden="true">↘</span></button>
          {STATIC_DEMO
            ? <Link prefetch={false} href="/tracker">Try the tracker</Link>
            : <Link prefetch={false} href="/workspace/today">Open my day</Link>}
        </div>
        <p className={s.note}>Explore fictional jobs without signing in. Your shortlist resets on refresh.</p>
      </div>
      <figure className={s.frame}>
        <Image src={cipher} unoptimized loading="eager" fetchPriority="high"
          alt="Cipher Oracle, a lynx with a mint visor and red scarf, carrying a dossier above the city."/>
        <figcaption>Mentor / Cipher Oracle</figcaption>
      </figure>
    </div>
    <div className={s.paths} role="group" aria-label="Explore a career track">
      <p>Choose a mentor <span aria-hidden="true">→</span></p>
      {paths.map(([id, label])=>{
        const job=jobs.find(item=>item.id===id);
        return job && <button type="button" key={id} onClick={()=>visit(id)}>
          <span className={s.avatar}><GuidePortrait job={job}/></span>
          {label}
        </button>;
      })}
    </div>
  </div>;
}
