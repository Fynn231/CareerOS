import Link from 'next/link';
import { STATIC_DEMO } from '@/lib/static-demo';
import { CrewPortrait, EncounterArt, crewRoster, type CrewId } from '@/components/quest/EncounterArt';
import s from './Welcome.module.css';

const steps = [
  { n: '01', title: 'Discover', body: 'Flip through roles one card at a time. Each shows what the work is, where it is and why it might suit you.' },
  { n: '02', title: 'Prepare', body: 'Read the fit dossier: which parts of your background connect, and the next skills worth building.' },
  { n: '03', title: 'Decide', body: 'Shortlist what you like. You review everything yourself, and CareerOS never submits anything for you.' },
] as const;

const specialty: Record<CrewId, string> = {
  kite: 'Cloud and security roles',
  lynx: 'Data and analytics roles',
  ram: 'Platform and infrastructure roles',
  fox: 'Product and adjacent roles',
  moth: 'Backend and systems roles',
};

const promises = [
  'Fictional roles in the demo',
  'No application is ever sent',
  'Nothing saved after refresh',
] as const;

export function Welcome() {
  return <main className={s.page} aria-labelledby="welcome-title">
    <section className={s.hero}>
      <div className={s.heroCopy}>
        <p className={s.eyebrow}>CareerOS · Public demo</p>
        <h1 id="welcome-title">Find the roles worth <em>your</em> time.</h1>
        <p className={s.lede}>
          CareerOS helps you compare jobs, see which skills to build next and prepare with evidence.
          You stay in charge of every decision.
        </p>
        <div className={s.actions}>
          <Link className={s.primary} href="/quest" prefetch={false}>Explore the demo <span aria-hidden="true">→</span></Link>
          {!STATIC_DEMO
            ? <Link className={s.secondary} href="/workspace/prepare/tutorial" prefetch={false}>Take the quick start</Link>
            : <a className={s.secondary} href="#how-it-works">See how it works</a>}
        </div>
        <ul className={s.promises} aria-label="What the demo does and does not do">
          {promises.map(item => <li key={item}>{item}</li>)}
        </ul>
      </div>
      <div className={s.heroArt} aria-hidden="false">
        <div className={s.stackBack} aria-hidden="true" />
        <figure className={s.heroCard}>
          <div className={s.heroCardTop}><span>◆ Hero encounter</span><span>Fictional role</span></div>
          <EncounterArt category="Heroes" track="Cloud" />
          <figcaption>
            <small>Cloud / Development</small>
            <strong>Junior Cloud Developer</strong>
            <span>Nimbus Harbor · fictional</span>
          </figcaption>
        </figure>
        <p className={s.sticker} aria-hidden="true">No app<br />sent!</p>
      </div>
    </section>

    <section className={s.section} id="how-it-works" aria-labelledby="how-title">
      <p className={s.eyebrow}>How it works</p>
      <h2 id="how-title">Three calm steps, no pressure.</h2>
      <ol className={s.steps}>
        {steps.map(step => <li key={step.n}>
          <span className={s.stepNumber} aria-hidden="true">{step.n}</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </li>)}
      </ol>
    </section>

    <section className={`${s.section} ${s.crewSection}`} aria-labelledby="crew-title">
      <p className={s.eyebrow}>Meet the crew</p>
      <h2 id="crew-title">Five guides, one for each kind of role.</h2>
      <p className={s.sectionLede}>You will meet them on the cards. Each one watches over a different part of the job market.</p>
      <ul className={s.crew}>
        {crewRoster.map(guide => <li key={guide.id} style={{ '--guide': guide.accent } as React.CSSProperties}>
          <div className={s.portrait}><CrewPortrait guide={guide.id} /></div>
          <h3>{guide.name}</h3>
          <p>{specialty[guide.id]}</p>
        </li>)}
      </ul>
    </section>

    <section className={s.closing} aria-labelledby="closing-title">
      <h2 id="closing-title">Ready to look around?</h2>
      <p>It takes about a minute to see how a role card works. Nothing you do here leaves your browser.</p>
      <Link className={s.primary} href="/quest" prefetch={false}>Open the Quest Board <span aria-hidden="true">→</span></Link>
      {!STATIC_DEMO && <Link className={s.quiet} href="/tracker" prefetch={false}>Prefer a plain list? Try the classic tracker</Link>}
    </section>
  </main>;
}
