import Link from "next/link";
import s from "./help.module.css";

export function HelpPanel() {
  return <main id="careeros-help" className={s.root}>
    <p className={s.eyebrow}>CareerOS · Help</p>
    <h1 className={s.heading}>Your workflow, at your pace</h1>
    <p className={s.intro}>Find real openings, review the requirements, plan today’s applications, and prepare with your own resume. You stay in control of every save and submission.</p>
    <Link className={s.action} href="/workspace/prepare/tutorial" prefetch={false}>Open quick start</Link>
    <p>You can skip the guide at any time and reopen it here or from the Quick start utility link.</p>
    <nav aria-label="Help sections" className={s.toc}>
      <a href="#workflow">The workflow</a><a href="#resumes">Resumes & references</a><a href="#privacy">Data & privacy</a><a href="#access">Keyboard & access</a>
    </nav>
    <section id="workflow" className={s.paper}>
      <h2>The workflow</h2>
      <ol>
        <li><Link href="/workspace/discover" prefetch={false}>Discover jobs</Link>: browse live employer listings from Cloudflare and Figma (Greenhouse) and Spotify (Lever), with filters. Choose Save for later or Add to Today explicitly. Saving may be unavailable: the identity migration is local only, not yet approved or applied to the hosted database. An unavailable save is not a saved job.</li>
        <li><strong>Review before choosing.</strong> Qualification is in development; use manual review of the actual posting and your experience. There is no completed automatic matching, qualification evaluation, or AI extraction to rely on.</li>
        <li><Link href="/workspace/today" prefetch={false}>Today</Link>: persistent saved jobs planned for the America/New_York calendar date, not a follow-up bucket. Open the direct posting or use the separate Prepare action. Opening a posting does not record an application.</li>
        <li><Link href="/workspace/prepare" prefetch={false}>Application prep</Link>: choose a saved job and an uploaded resume document. Saving a selection does not mark the job Applied, attach a file to an employer form, or submit anything.</li>
        <li><Link href="/workspace" prefetch={false}>Track applications & follow-ups</Link>: after applying yourself on the employer’s site, explicitly record the application and stage. Add a follow-up date separately; it is not today’s application plan. Manage people in <Link href="/workspace/contacts" prefetch={false}>Recruiter contacts</Link>.</li>
      </ol>
    </section>
    <section id="resumes" className={s.paper}>
      <h2>Resumes & references</h2>
      <p><Link href="/workspace/resume-library" prefetch={false}>Resume Library</Link> supports real owner-private PDF and DOCX uploads, up to 5 MiB per file. Each upload has an immutable friendly name and version. Inspect an escaped body-text DOCX preview or an isolated native PDF preview, use the original download, and remove a document with confirmed deletion.</p>
      <p>Manual reference history is separate: <Link href="/workspace/resumes" prefetch={false}>Advanced resume references</Link> records manually entered version metadata for an application, not a file upload or proof of submission. Use the Library for your actual documents; references do not replace it.</p>
    </section>
    <section id="privacy" className={s.paper}>
      <h2>Data & privacy</h2>
      <p>The private workspace requires <Link href="/login" prefetch={false}>Account access</Link>. Private records and uploaded documents belong to the signed-in owner, rather than the public demo. Upload only documents you choose to store in your account.</p>
      <p>This guide does not upload or read your files, save jobs, change records, contact employers, or submit applications. Guide progress is temporary React memory only: no browser storage, cookies, account writes, or analytics. Refreshing restarts the guide.</p>
      <p><Link href="/quest" prefetch={false}>Quest Board</Link> and <Link href="/tracker" prefetch={false}>Classic tracker</Link> are fictional public demos; their changes reset on refresh. That demo boundary does not describe the real private workspace.</p>
    </section>
    <section id="access" className={s.paper}>
      <h2>Keyboard & access</h2>
      <p>Tab to Skip to content to bypass the header. Use the Menu button on small screens; Escape closes its navigation and restores button focus. The current destination is identified in navigation. In Quick start, Next and Back focus the step heading; Skip or Escape opens an exit screen with a safe workspace return link. Finish also offers a return link. Nothing gates the underlying tools.</p>
      <p>Controls support keyboard use, visible focus, mobile-sized targets, and reduced motion. The Data mode label describes the route boundary, not proof of an authenticated session.</p>
    </section>
  </main>;
}
