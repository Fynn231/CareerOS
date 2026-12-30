import { ReviewPractice } from "./ReviewPractice";
import Link from "next/link";
import s from "./help.module.css";

export function HelpPanel() {
  return <main id="careeros-help" className={s.root}>
    <p className={s.eyebrow}>CareerOS · Help</p>
    <h1 className={s.heading}>Your workflow, at your pace</h1>
    <p className={s.intro}>Choose an opening, review the requirements and build a plan for today. The local sandbox uses fictional roles and documents only. You stay in control of every save and submission.</p>
    <Link className={s.action} href="/workspace/prepare/tutorial" prefetch={false}>Open quick start</Link>
    <p>You can skip the guide at any time and reopen it here or from the Quick start utility link.</p>
    <nav aria-label="Help sections" className={s.toc}>
      <a href="#review-practice">Practice a review</a><a href="#workflow">The workflow</a><a href="#resumes">Resumes & references</a><a href="#progression">Progression & glossary</a><a href="#privacy">Data & privacy</a><a href="#access">Keyboard & access</a>
    </nav>
    <ReviewPractice />
    <section id="workflow" className={s.paper}>
      <h2>The workflow</h2>
      <ol>
        <li><Link href="/workspace/discover" prefetch={false}>Discover jobs</Link>: browse live employer listings from Cloudflare and Figma (Greenhouse) and Spotify (Lever), with filters. Choose Save for later or Add to Today explicitly. Saving may be unavailable: the identity migration is local only, not yet approved or applied to the hosted database. An unavailable save is not a saved job.</li>
        <li><strong>Review before choosing.</strong> Open “Review qualification and relevance” in preparation. The structured review is local and unsaved; verify the posting manually. It does not certify eligibility or provide AI extraction.</li>
        <li><Link href="/workspace/today" prefetch={false}>Today</Link>: persistent saved jobs planned for the America/New_York calendar date, not a follow-up bucket. Open the direct posting or use the separate Prepare action. Opening a posting does not record an application.</li>
        <li><Link href="/workspace/prepare" prefetch={false}>Application prep</Link>: choose a saved job and an uploaded resume document. Saving a selection does not mark the job Applied, attach a file to an employer form, or submit anything.</li>
        <li><Link href="/workspace" prefetch={false}>Track applications & follow-ups</Link>: after applying yourself on the employer’s site, use the confirmation form in preparation to record a submission date and update a saved application to Applied. You must confirm submission yourself; later stages remain in the tracker. Add a follow-up date separately; it is not today’s application plan. Manage people in <Link href="/workspace/contacts" prefetch={false}>Recruiter contacts</Link>.</li>
      </ol>
    </section>
    <section id="resumes" className={s.paper}>
      <h2>Resumes & references</h2>
      <p><Link href="/workspace/resume-library" prefetch={false}>Resume Library</Link> supports real owner-private PDF and DOCX uploads, up to 5 MiB per file. Each upload has an immutable friendly name and version. Inspect an escaped body-text DOCX preview or an isolated native PDF preview, use the original download, and remove a document with confirmed deletion.</p>
      <p>In Prepare, use My facts to confirm statements before drafting. A correction replaces the earlier value for future checks. Compare the selected PDF with its extracted text and review it before approving. An approval applies only to that file and job.</p>
      <p>Local drafts use confirmed wording. Verify every claim yourself. A writing score is advisory and cannot establish factual accuracy. A standing instruction can pause one job while the rest of your queue stays available.</p>
      <p>Manual reference history is separate: <Link href="/workspace/resumes" prefetch={false}>Advanced resume references</Link> records manually entered version metadata for an application, not a file upload or proof of submission. Use the Library for your actual documents; references do not replace it.</p>
    </section>
    <section id="progression" className={s.paper}>
      <h2>Progression & glossary</h2>
      <dl>
        <dt><strong>Party / Today’s applications</strong></dt><dd>Your planned saved jobs for today, not submitted applications. The fictional Quest Board party is only a temporary demo roster.</dd>
        <dt><strong>Applied</strong></dt><dd>Your confirmed report of submission, not an employer-verified receipt.</dd>
        <dt><strong>Follow-up</strong></dt><dd>An in-app reminder date, not an automatic email or notification.</dd>
        <dt><strong>Characters, quests & rewards</strong></dt><dd>Fantasy presentation. Heroes, side quests and final bosses are story categories, not hiring difficulty. When progress is enabled, each distinct main-track submission earns 20 XP on your explicit report or recorded evidence. A later receipt adds no extra points. Every 100 XP adds a level. Rejections never remove progress.</dd>
        <dt><strong>Analytics</strong></dt><dd>The snapshot shows current stages. Operations groups confirmed outcomes by role family or résumé version. Rates stay hidden for groups with fewer than ten confirmations.</dd>
      </dl>
    </section>
    <section id="privacy" className={s.paper}>
      <h2>Data & privacy</h2>
      <p>The private workspace requires <Link href="/login" prefetch={false}>Account access</Link>. Private records and uploaded documents belong to the signed-in owner, rather than the public demo. Upload only documents you choose to store in your account.</p>
      <p>This guide does not upload or read your files, save jobs, change records, contact employers, or submit applications. Guide progress is temporary React memory only: no browser storage, cookies, account writes, or analytics. Refreshing restarts the guide.</p>
      <p><Link href="/quest" prefetch={false}>Quest Board</Link> and <Link href="/tracker" prefetch={false}>Classic tracker</Link> are fictional public demos; their changes reset on refresh. That demo boundary does not describe the real private workspace.</p>
    </section>
    <section id="access" className={s.paper}>
      <h2>Keyboard & access</h2>
      <p>Tab to Skip to content to bypass the header. Use the Menu button on small screens; Escape closes its navigation and restores button focus. The current destination is identified in navigation. In Quick start, choose a track or skip to Today. In the full walkthrough, Next and Back focus the step heading; Skip or Escape opens an exit screen with a safe workspace return link. Finish also offers a return link. Nothing gates the underlying tools.</p>
      <p>Choose Find a page or press Ctrl+K (Command+K on Mac) outside a text field. Search page names, then Tab to a result or press Enter for a single match. Escape closes the list. Search only checks page names and keywords on this device.</p>
      <p>Controls support keyboard use, visible focus, mobile-sized targets, and reduced motion. The Data mode label describes the route boundary, not proof of an authenticated session.</p>
    </section>
  </main>;
}
