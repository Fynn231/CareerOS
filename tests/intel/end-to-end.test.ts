/**
 * End-to-end scenario on ONE fictional application, using only the public index. It walks the engines in the order an owner would
 * meet them and checks the seams between them: digests feed the release rule, the writing score and claim checks feed gate
 * findings, the funnel reads the same events the ranking implies, and nothing anywhere authorizes an action.
 */
import { describe, expect, it } from 'vitest';
import {
  buildInterviewPrep, checkNetworkingDraft, conversionFunnel, evaluateRelease, rankOpportunities, reviewPackageDigest, runIntel, scoreWriting,
  type GateVerdict, type ReviewPackage, type ReviewRecord, type WritingInput,
} from '../../lib/intel';
import type { ApplicationRecord, RecordEvent } from '../../lib/application-records';
import { DIGEST_B, NOW, interviewPrepInput, networkingDrafts, opportunities } from '../fixtures/intel';

const posting = 'Harbor Lantern Labs seeks a Data Analyst to build dashboards that track warehouse delivery delays and help operations leaders reduce late shipments. You will clean messy spreadsheets, write SQL queries, and explain findings to non-technical teams.';
const known = { statements: ['I rebuilt a weekly delivery report so the team could see late shipments by route.'], tools: ['sql'], credentials: [] };
const letter = [
  'Dear Harbor Lantern Labs team,',
  'Harbor Lantern Labs caught my attention because the Data Analyst role centers on explaining delivery delays to operations leaders in plain language.',
  'When our weekly report kept arriving late, the late shipments stayed hidden for days.',
  'I rebuilt a weekly delivery report so the team could see late shipments by route.',
  'That changed how the team scheduled drivers, and it taught me to write SQL queries that answer one clear question at a time.',
  'At Harbor Lantern Labs I would bring the same habit to your dashboards, so operations leaders can reduce late shipments before customers notice.',
  'I would value the chance to talk through how I clean messy spreadsheets and explain findings to non-technical teams.',
  'Thank you for your time.',
].join('\n');
const writing = (text = letter): WritingInput => ({ text, employer: 'Harbor Lantern Labs', role: 'Data Analyst', posting, resume: 'Data analyst intern. Built dashboards.', known, otherEmployers: ['Northwind Quay'], now: NOW });

const pkg = (text = letter): ReviewPackage => ({
  applicationId: '00000000-0000-4000-8000-000000000001',
  jobTarget: { employer: 'Harbor Lantern Labs', title: 'Data Analyst', requisitionId: 'HL-1001', canonicalUrl: 'https://jobs.example.test/harbor-lantern/hl-1001' },
  attachments: [{ name: 'analyst-resume.pdf', sha256: DIGEST_B }],
  answers: [{ key: 'work_authorization', value: 'Yes' }, { key: 'start_date', value: '2027-02-01' }],
  copy: [{ kind: 'letter', text }],
});
const digest = (p: ReviewPackage) => reviewPackageDigest(p) as string;

const verdict = (gate: 1 | 2 | 3, packageSha256: string, over: Partial<GateVerdict> = {}): GateVerdict => ({
  gate, reviewerLabel: `fictional-${gate}`, packageSha256, decidedAt: '2026-12-30T14:00:00.000Z', verdict: 'PASS',
  factual: 10, completion: 10, writing: gate === 3 ? 9.5 : null, findings: [], ...over,
});
const record = (p: ReviewPackage, verdicts: GateVerdict[], over: Partial<ReviewRecord> = {}): ReviewRecord =>
  ({ workId: 'fictional-work-1', packageSha256: digest(p), verdicts, unsupportedClaims: 0, missingFields: 0, ...over });

describe('review package digest', () => {
  it('is a stable lowercase sha-256, independent of list order', () => {
    const a = pkg();
    const b: ReviewPackage = { ...a, answers: [...a.answers].reverse() };
    expect(digest(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(digest(b)).toBe(digest(a));
  });

  it('changes when any part of the package changes', () => {
    const base = digest(pkg());
    const edits: ReviewPackage[] = [
      { ...pkg(), applicationId: '00000000-0000-4000-8000-000000000002' },
      { ...pkg(), jobTarget: { ...pkg().jobTarget, requisitionId: 'HL-1002' } },
      { ...pkg(), jobTarget: { ...pkg().jobTarget, canonicalUrl: null } },
      { ...pkg(), attachments: [{ name: 'analyst-resume.pdf', sha256: 'a'.repeat(64) }] },
      { ...pkg(), attachments: [{ name: 'other.pdf', sha256: DIGEST_B }] },
      { ...pkg(), answers: [{ key: 'work_authorization', value: 'No' }, { key: 'start_date', value: '2027-02-01' }] },
      { ...pkg(), answers: [{ key: 'work_authorization', value: 'Yes' }] },
      pkg(letter + '\nP.S. One more line.'),
      { ...pkg(), copy: [{ kind: 'message', text: letter }] },
    ];
    for (const e of edits) expect(digest(e)).not.toBe(base);
  });

  it('refuses a malformed package instead of producing a digest', () => {
    const bad: unknown[] = [null, {}, { ...pkg(), applicationId: '' }, { ...pkg(), attachments: [{ name: 'x', sha256: 'XYZ' }] },
      { ...pkg(), answers: [{ key: 'a', value: '1' }, { key: 'a', value: '2' }] }, { ...pkg(), copy: [{ kind: 'poem', text: 'x' }] }, { ...pkg(), jobTarget: null }];
    for (const b of bad) expect(reviewPackageDigest(b as ReviewPackage)).toBeNull();
  });
});

describe('one fictional application, end to end', () => {
  it('ranks the application, reviews the letter, clears the gates and goes stale on edit', () => {
    // 1. Ranking: the interview-stage application is first and nothing it says is a permission.
    const ranked = rankOpportunities(opportunities, NOW);
    expect(ranked[0]).toMatchObject({ id: 'opp-c', rank: 1 });

    // 2. Writing: advisory score is capped, no integrity blocks.
    const score = scoreWriting(writing());
    expect(score.findings.filter(f => f.severity === 'block')).toEqual([]);
    expect(score.total).toBeLessThanOrEqual(9.2);

    // 3. Three gates on the exact package. Gate 3 supplies the human writing score.
    const p = pkg();
    const cleared = evaluateRelease(record(p, [verdict(1, digest(p)), verdict(2, digest(p)), verdict(3, digest(p))]));
    expect(cleared).toMatchObject({ qualityCleared: true, authorization: 'none', pending: [], stale: [], blockers: [], invalid: [] });

    // 4. A material edit changes the digest, so every earlier verdict is stale and nothing is cleared.
    const edited = pkg(letter.replace('plain language', 'plain English'));
    const stale = evaluateRelease({ ...record(edited, [verdict(1, digest(p)), verdict(2, digest(p)), verdict(3, digest(p))]) });
    expect(stale.qualityCleared).toBe(false);
    expect(stale.stale).toEqual([1, 2, 3]);
  });

  it('lets an integrity problem found by the writing check block release even with perfect reviewer scores', () => {
    const lying = letter + '\nI have 12 years of experience leading analytics teams.';
    const score = scoreWriting(writing(lying));
    const blocks = score.findings.filter(f => f.severity === 'block');
    expect(blocks.length).toBeGreaterThan(0);
    const p = pkg(lying);
    const decision = evaluateRelease(record(p, [verdict(1, digest(p)), verdict(2, digest(p), { findings: blocks }), verdict(3, digest(p))], { unsupportedClaims: blocks.length }));
    expect(decision.qualityCleared).toBe(false);
    expect(decision.blockers.map(b => b.code)).toEqual(expect.arrayContaining(['unsupported_claims', 'claim_unsupported_claim']));
  });

  it('keeps the networking gate and the release gate separate: ready for review is not cleared', () => {
    const n = checkNetworkingDraft(networkingDrafts.withHook);
    expect(n).toMatchObject({ status: 'ready_for_review', authorization: 'none' });
    const p = pkg();
    expect(evaluateRelease(record(p, [])).qualityCleared).toBe(false);
  });

  it('feeds the funnel from the same kinds of events and suppresses a small cohort', () => {
    const apps: ApplicationRecord[] = [{ id: 'a1', employer: 'Harbor Lantern Labs', title: 'Data Analyst', requisitionId: 'HL-1001', canonicalUrl: null, location: null, track: 'main', stage: 'interview', discoverySource: null, discoveryJobId: null }];
    const ev = (kind: RecordEvent['kind'], at: string): RecordEvent => ({ applicationId: 'a1', kind, occurredAt: at, dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, resumeVersion: 'v1' });
    const f = conversionFunnel([ev('employer_receipt', '2026-12-01T10:00:00Z'), ev('interview_invite', '2026-12-10T10:00:00Z')], apps, NOW);
    expect(f.cohort).toBe(1);
    expect(f.steps.find(s => s.to === 'interview')).toMatchObject({ entered: 1, advanced: 1, rate: null, suppressed: true });
    expect(f.versionComparisonAllowed).toBe(false);
  });

  it('prepares for the interview from confirmed facts only and flags the honest gap', () => {
    const o = buildInterviewPrep(interviewPrepInput);
    expect(o.coverage.filter(c => c.status === 'gap').map(c => c.requirementId)).toEqual(['r2']);
    expect(o.toConfirm.join(' ')).toMatch(/interviewers/);
  });

  it('gives the same answers through the provider registry as through direct calls', async () => {
    const r = await runIntel('offline-deterministic', { kind: 'writing_review', input: writing(), maxChars: 50_000 });
    expect(r).toEqual({ ok: true, providerId: 'offline-deterministic', output: JSON.parse(JSON.stringify(scoreWriting(writing()))) });
    const i = await runIntel('offline-deterministic', { kind: 'interview_prep', input: interviewPrepInput, maxChars: 50_000 });
    expect(i.ok && i.output).toEqual(JSON.parse(JSON.stringify(buildInterviewPrep(interviewPrepInput))));
  });

  it('never grants authorization from any engine', () => {
    const p = pkg();
    const outputs = [
      evaluateRelease(record(p, [verdict(1, digest(p)), verdict(2, digest(p)), verdict(3, digest(p))])),
      checkNetworkingDraft(networkingDrafts.withHook), checkNetworkingDraft(networkingDrafts.noHook),
    ];
    for (const o of outputs) expect(o.authorization).toBe('none');
    expect(JSON.stringify([rankOpportunities(opportunities, NOW), scoreWriting(writing()), buildInterviewPrep(interviewPrepInput)])).not.toMatch(/"authorized"|"approved"/);
  });
});
