/**
 * Fictional fixtures for the intelligence contract (docs/intel-contract.md). Everything here is invented:
 * example.test addresses, made-up employers, made-up digests. Safe to import from tests and fictional UI.
 * No real names, employers, recipients, résumés or tracker rows belong in this file.
 */
import type {
  GateVerdict,
  InterviewPrepInput,
  IntelFinding,
  NetworkingDraftInput,
  OpportunityInput,
  RankedOpportunity,
  ReviewPackage,
  ReviewRecord,
  ConversionSummary,
  WritingScore,
} from '../../../lib/intel/contract';

export const NOW = '2026-12-30T15:00:00.000Z';

/** sha256("fictional:package-a") and friends, precomputed so fixtures stay static. */
export const DIGEST_A = '9ade9b904ea7e40198d8e0fe751a31771d17a52835e27cba24dbc4ee3dd69d3d';
export const DIGEST_A_EDITED = '6265d9330ae03ced8229b544b5507fd77f4ef7d8375ba90d2262047cb33b0eaf';
export const DIGEST_B = '6e98946035f51716e49480772dadecb7a758c7e814b70a73285be49192b9eda2';

export const reviewPackage: ReviewPackage = {
  applicationId: '00000000-0000-4000-8000-000000000001',
  jobTarget: { employer: 'Harbor Lantern Labs', title: 'Data Analyst', requisitionId: 'HL-1001', canonicalUrl: 'https://jobs.example.test/harbor-lantern/hl-1001' },
  attachments: [{ name: 'analyst-resume.pdf', sha256: DIGEST_B }],
  answers: [{ key: 'work_authorization', value: 'Yes' }],
  copy: [{ kind: 'letter', text: 'Fictional letter text for Harbor Lantern Labs.' }],
};

const note = (code: string, message: string): IntelFinding => ({ code, severity: 'note', message, evidence: [] });
const block = (code: string, message: string, ref: string): IntelFinding => ({ code, severity: 'block', message, evidence: [{ ref }] });

const verdict = (gate: 1 | 2 | 3, over: Partial<GateVerdict> = {}): GateVerdict => ({
  gate,
  reviewerLabel: `fictional-reviewer-${gate}`,
  packageSha256: DIGEST_A,
  decidedAt: '2026-12-30T14:00:00.000Z',
  verdict: 'PASS',
  factual: 10,
  completion: 10,
  writing: gate === 3 ? 10 : null,
  findings: [],
  ...over,
});

const record = (verdicts: GateVerdict[], over: Partial<ReviewRecord> = {}): ReviewRecord => ({
  workId: 'fictional-work-1',
  packageSha256: DIGEST_A,
  verdicts,
  unsupportedClaims: 0,
  missingFields: 0,
  ...over,
});

/** Review records by outcome. `valid` ones are well formed; `malformed` ones must be rejected by evaluateRelease. */
export const reviewRecords = {
  allPass: record([verdict(1), verdict(2), verdict(3)]),
  oneMissing: record([verdict(1), verdict(3)]),
  onePending: record([verdict(1), verdict(2, { verdict: 'PENDING', factual: null, completion: null }), verdict(3)]),
  staleDigest: record([verdict(1), verdict(2, { packageSha256: DIGEST_B }), verdict(3)]),
  editedPackage: record([verdict(1), verdict(2), verdict(3)], { packageSha256: DIGEST_A_EDITED }),
  fixVerdict: record([verdict(1), verdict(2, { verdict: 'FIX', factual: 7, findings: [note('weak_proof', 'Proof is thin.')] }), verdict(3)]),
  blockFinding: record([verdict(1), verdict(2, { findings: [block('unsupported_claim', 'A claim has no source.', 'fact:none')] }), verdict(3)]),
  belowThreshold: record([verdict(1), verdict(2, { factual: 8 }), verdict(3)]),
  withUnsupportedClaim: record([verdict(1), verdict(2), verdict(3)], { unsupportedClaims: 1 }),
  withMissingField: record([verdict(1), verdict(2), verdict(3)], { missingFields: 1 }),
} as const;

export const malformedReviewRecords = {
  duplicateGate: record([verdict(1), verdict(1), verdict(2), verdict(3)]),
  badGateId: record([verdict(1), verdict(2), { ...verdict(3), gate: 4 as unknown as 3 }]),
  badDigest: record([verdict(1), verdict(2, { packageSha256: 'not-a-digest' }), verdict(3)]),
  upperCaseDigest: record([verdict(1), verdict(2, { packageSha256: DIGEST_A.toUpperCase() }), verdict(3)]),
  scoreTooHigh: record([verdict(1, { factual: 11 }), verdict(2), verdict(3)]),
  scoreNegative: record([verdict(1, { completion: -1 }), verdict(2), verdict(3)]),
  scoreNotFinite: record([verdict(1, { factual: Number.NaN }), verdict(2), verdict(3)]),
  scoreInfinite: record([verdict(1), verdict(2, { factual: Number.POSITIVE_INFINITY }), verdict(3)]),
  negativeCount: record([verdict(1), verdict(2), verdict(3)], { unsupportedClaims: -1 }),
  fractionalCount: record([verdict(1), verdict(2), verdict(3)], { missingFields: 0.5 }),
  badInstant: record([verdict(1), verdict(2, { decidedAt: 'yesterday' }), verdict(3)]),
  blockWithoutEvidence: record([
    verdict(1),
    verdict(2, { findings: [{ code: 'unsupported_claim', severity: 'block', message: 'No evidence attached.', evidence: [] }] }),
    verdict(3),
  ]),
} as const;

/** Ranking inputs. `relevance: null` means the fit review is not done. */
export const opportunities: OpportunityInput[] = [
  { id: 'opp-a', job: { source: null, jobId: null, url: null, title: 'Data Analyst' }, stage: 'saved', appliedAt: null, followUpsDue: 0, contactCount: 0, relevance: null, resumeChosen: false },
  { id: 'opp-b', job: { source: null, jobId: null, url: null, title: 'Operations Analyst' }, stage: 'applied', appliedAt: '2026-12-10T15:00:00.000Z', followUpsDue: 1, contactCount: 1, relevance: null, resumeChosen: true },
  { id: 'opp-c', job: { source: null, jobId: null, url: null, title: 'Research Associate' }, stage: 'interview', appliedAt: '2026-12-01T15:00:00.000Z', followUpsDue: 0, contactCount: 2, relevance: null, resumeChosen: true },
];

/** Expected shape of a ranked result list, for UI development before the engine exists. Not engine output. */
export const rankedExample: RankedOpportunity[] = [
  { id: 'opp-c', rank: 1, priority: 'now', reasons: [note('active_interview', 'An interview stage is open.')], blockers: [], confidence: 'high', nextAction: 'prepare' },
  { id: 'opp-b', rank: 2, priority: 'soon', reasons: [note('follow_up_due', 'One follow-up is due.')], blockers: [], confidence: 'medium', nextAction: 'follow_up' },
  { id: 'opp-a', rank: 3, priority: 'later', reasons: [], blockers: [note('fit_unreviewed', 'Fit has not been reviewed.')], confidence: 'low', nextAction: 'review_fit' },
];

/** Writing scores at three bands. Illustrative shapes for UI work, not engine output. */
const axis = (score: number) => ({ score, evidence: [] });
export const writingScores: Record<'strong' | 'passing' | 'generic', WritingScore> = {
  strong: { basis: 'human_reviewed', axes: { specificity: axis(2), proof: axis(1.9), voice: axis(1.9), causal_fit: axis(2), craft: axis(1.9) }, total: 9.7, swapTests: { company: true, candidate: true, cutSentence: true }, findings: [] },
  passing: { basis: 'deterministic_signals_only', axes: { specificity: axis(1.8), proof: axis(1.8), voice: axis(1.8), causal_fit: axis(1.8), craft: axis(1.8) }, total: 9, swapTests: { company: true, candidate: true, cutSentence: true }, findings: [note('minor_opportunity', 'One sentence could be tighter.')] },
  generic: { basis: 'deterministic_signals_only', axes: { specificity: axis(1.4), proof: axis(1), voice: axis(1.2), causal_fit: axis(1), craft: axis(1.4) }, total: 6, swapTests: { company: false, candidate: true, cutSentence: false }, findings: [{ code: 'company_swap', severity: 'fix', message: 'The letter reads the same with another company name.', evidence: [{ ref: 'copy:letter#2' }] }] },
};

export const networkingDrafts: Record<'withHook' | 'noHook' | 'nameSwap', NetworkingDraftInput> = {
  withHook: {
    recipientId: 'contact-1',
    draft: 'Hello Sam, your public write-up on tidy dashboards stuck with me; I would value 15 minutes to hear how you got started.',
    hooks: [{ id: 'hook-1', text: 'Published a short write-up on tidy dashboards.', source: { ref: 'doc:profile-1' }, verifiedBy: 'document' }],
    roleSource: { ref: 'doc:directory-1' },
    now: NOW,
  },
  noHook: {
    recipientId: 'contact-2',
    draft: 'Hello Alex, I admire your company and would like a quick chat.',
    hooks: [],
    roleSource: { ref: 'doc:directory-2' },
    now: NOW,
  },
  nameSwap: {
    recipientId: 'contact-3',
    draft: 'Hello Jordan, your public write-up on tidy dashboards stuck with me; I would value 15 minutes to hear how you got started.',
    hooks: [{ id: 'hook-1', text: 'Published a short write-up on tidy dashboards.', source: { ref: 'doc:profile-1' }, verifiedBy: 'document' }],
    roleSource: null,
    now: NOW,
  },
};

/** Funnel examples: one reported cohort and one suppressed cohort. */
export const conversionSummaries: Record<'reported' | 'suppressed', ConversionSummary> = {
  reported: {
    cohort: 24,
    steps: [{ from: 'applied', to: 'screening', entered: 24, advanced: 6, rate: 25, suppressed: false }],
    versions: [
      { versionId: 'resume-v1', attribution: 'attributed', confirmed: 12, advanced: 3, rate: 25, suppressed: false },
      { versionId: 'resume-v2', attribution: 'attributed', confirmed: 10, advanced: 3, rate: 30, suppressed: false },
      { versionId: null, attribution: 'unknown', confirmed: 2, advanced: 0, rate: null, suppressed: true },
    ],
    versionComparisonAllowed: false,
    findings: [],
  },
  suppressed: {
    cohort: 7,
    steps: [{ from: 'applied', to: 'screening', entered: 7, advanced: 2, rate: null, suppressed: true }],
    versions: [{ versionId: 'resume-v1', attribution: 'attributed', confirmed: 7, advanced: 2, rate: null, suppressed: true }],
    versionComparisonAllowed: false,
    findings: [],
  },
};

/** Interview-prep input: two mandatory requirements (one covered, one a gap) and one preferred. All fictional. */
export const interviewPrepInput: InterviewPrepInput = {
  employer: 'Harbor Lantern Labs',
  role: 'Data Analyst',
  stage: 'interview',
  requirements: [
    { id: 'r1', text: 'Build dashboards that track delivery delays for operations leaders', category: 'mandatory' },
    { id: 'r2', text: 'Maintain production Kubernetes clusters', category: 'mandatory' },
    { id: 'r3', text: 'Explain findings to non-technical teams', category: 'preferred' },
  ],
  facts: [
    { id: 'f1', statement: 'I built a dashboard that tracked delivery delays so operations leaders could see late shipments by route.' },
    { id: 'f2', statement: 'I presented dashboard findings to a non-technical operations team each month.' },
  ],
  now: NOW,
};
