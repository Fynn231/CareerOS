'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { STATIC_DEMO } from '@/lib/static-demo';
import { PageFinder } from './PageFinder';
import { ThemeToggle } from './ThemeToggle';
import s from './CareerShell.module.css';

const destinations = [
  { href: '/workspace/today', label: 'Today' },
  { href: '/workspace/discover', label: 'Discover jobs' },
  { href: '/workspace/prepare', label: 'Application prep' },
  { href: '/workspace', label: 'Private workspace' },
  { href: '/workspace/resume-library', label: 'Resumes' },
  { href: '/workspace/contacts', label: 'Recruiter contacts' },
  { href: '/workspace/operations', label: 'Operations' },
  { href: '/workspace/import', label: 'Import preview' },
  { href: '/quest', label: 'Quest Board' },
  { href: '/tracker', label: 'Classic tracker' },
  { href: '/login', label: 'Account access' },
];

// The static Pages build has no backend, so it offers only the public demo pages.
const visibleDestinations = STATIC_DEMO ? destinations.filter(({ href }) => href === '/quest' || href === '/tracker') : destinations;

const searchPages = [
  ...visibleDestinations,
  {href:'/workspace/prepare/tutorial',label:'Quick start'},
  {href:'/workspace/help',label:'Help'},
  {href:'/workspace/help#review-practice',label:'Practice a review'},
];

export function CareerShell({ children }: { children: ReactNode }) {
  const [professional, setProfessional] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const path = usePathname() ?? '';
  const pathname = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  const [menuPathname, setMenuPathname] = useState(pathname);
  // Reset only disclosure state; preserve the server-rendered page subtree and its focus.
  if (menuPathname !== pathname) {
    setMenuPathname(pathname);
    setMenuOpen(false);
  }
  const isHistory = /^\/workspace\/operations\/[0-9a-f-]{36}$/i.test(pathname);
  const active = isHistory ? '/workspace/operations' : destinations.find(({ href }) => pathname === href)?.href;
  const mode = ['/', '/quest', '/tracker'].includes(pathname) ? 'Fictional demo'
    : pathname === '/prepare' ? 'Local preparation'
    : pathname === '/workspace/capture' ? 'Local sandbox'
    : pathname === '/workspace/help' ? 'CareerOS · Guide'
    : pathname === '/workspace/prepare/tutorial' ? 'CareerOS · Quick start'
    : pathname === '/workspace/simulation' ? 'Local simulation'
    : isHistory || pathname === '/workspace/qualification' ? 'Private account'
    : pathname === '/login' ? 'Account access'
    : ['/workspace', '/workspace/discover', '/workspace/today', '/workspace/contacts', '/workspace/resumes', '/workspace/resume-library', '/workspace/prepare', '/workspace/operations', '/workspace/import'].includes(pathname) ? 'Private account'
    : 'CareerOS';
  return <div className={s.shell} data-style={professional ? "professional" : "expressive"}>
    <a className={s.skip} href="#careeros-content" onClick={() => document.getElementById('careeros-content')?.focus()}>Skip to content</a>
    <header className={s.header} onKeyDown={event => {
      if (event.key === 'Escape' && menuOpen) {
        event.preventDefault();
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className={s.identity}>
        <Link className={s.brand} href="/" prefetch={false}>
          <svg viewBox="0 0 48 42" width="45" height="40" aria-hidden="true">
            <path fill="currentColor" d="M16 2H47L40 12H22L13 29H28L34 21H24L29 15H46L33 40H0Z"/>
            <path fill="var(--signal)" d="M2 6H17L8 19H0L9 10H2Z"/>
          </svg>Career<span>OS</span></Link>
      </div>
      {!STATIC_DEMO && <div className={s.utilities} role="group" aria-label="Help and learning">
        <Link href="/workspace/help" prefetch={false} aria-current={pathname === '/workspace/help' ? 'page' : undefined}>Help</Link>
        <Link href="/workspace/prepare/tutorial" prefetch={false} aria-current={pathname === '/workspace/prepare/tutorial' ? 'page' : undefined}
          onClick={() => setHintDismissed(true)}>Quick start</Link>
      </div>}
      {!STATIC_DEMO && <PageFinder key={pathname} pages={searchPages}/>}
      <button type="button" className={s.styleSwitch} aria-label="Professional mode" aria-pressed={professional}
        onClick={() => setProfessional(p => !p)}>
        <span aria-hidden="true" /><b>Pro<i className={s.long}>fessional</i> mode</b>
      </button>
      <ThemeToggle />
      <span className={s.mode} role="group" aria-label="Current data mode"><small>Data mode</small>{mode}</span>
      <button className={s.menu} ref={menuButton} type="button" aria-controls="careeros-navigation" aria-expanded={menuOpen}
        onClick={() => setMenuOpen(open => !open)}>Menu</button>
      <nav className={s.navigation} id="careeros-navigation" aria-label="Primary CareerOS navigation" data-open={menuOpen}>
        {visibleDestinations.map(({ href, label }) => <Link key={href} href={href} prefetch={false}
          aria-current={active === href ? 'page' : undefined}>{label}{['/quest', '/tracker'].includes(href) && <span className={s.demoBadge} aria-hidden="true">Demo</span>}</Link>)}
      </nav>
    </header>
    {mode === 'Private account' && !hintDismissed && <aside className={s.hint} aria-label="New to the workflow?">
      <p><strong>New to the workflow?</strong> Pick a role and plan your first step in the quick start.</p>
      <Link href="/workspace/prepare/tutorial" prefetch={false} onClick={() => setHintDismissed(true)}>Start the guide</Link>
      <button type="button" aria-label="Not now, dismiss quick start hint" onClick={() => {
        setHintDismissed(true);
        document.getElementById('careeros-content')?.focus();
      }}>Not now</button>
    </aside>}
    <div className={s.content} id="careeros-content" tabIndex={-1}>{children}</div>
  </div>;
}
