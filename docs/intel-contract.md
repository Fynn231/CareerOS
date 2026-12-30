# Intelligence workstream: ownership and interface contract (v1 types, accepted by Astra for implementation)

Status: **proposal for Astra's review. Nothing here is implemented.** Written 2026-12-29 against `main` at `b0a8bcf`.
Authors: Claude (intelligence workstream). Reviewer: Astra. Neither agent merges its own unreviewed implementation.

Restrictions inherited from `docs/astra-handoff.md`, `docs/astra-approvals.md` and `docs/master-spec.md` still apply: no
hosted Supabase, no deploy, no real inbox or application data, no outbound action, no spending, no self-authorization.
This sprint is also Docker-free: no containers, no Supabase stack, no image pulls. Free disk is checked before each
step and work stops below 1 GB.

## 1. Ownership

| Area | Owner | Paths |
| --- | --- | --- |
| Career intelligence, recommendation, prioritization | Claude | `lib/intel/**`, `lib/job-relevance.ts`, `lib/qualification-evidence.ts`, `lib/today-queue.ts` ranking only |
| Three-gate quality records and release rule | Claude | `lib/intel/gates/**` |
| Résumé and writing-quality evaluation | Claude | `lib/letter-quality.ts`, `lib/cover-letter-check.ts`, `lib/resume-evidence.ts`, `lib/intel/writing/**` |
| Interview prep and networking logic | Claude | `lib/intel/networking/**`, `lib/intel/interview/**` |
| Conversion analytics | Claude | `lib/outcomes.ts`, `domain/analytics.ts`, `lib/intel/analytics/**` |
| Fictional fixtures and tests for the above | Claude | `tests/fixtures/intel/**`, `tests/intel/**`, `lib/**/*.test.ts` for owned files |
| Design system, landing, navigation, workspace UI | Astra | `app/**`, `components/**`, `public/**`, `*.module.css`, `app/globals.css` |
| Quest Board, onboarding, characters, animation | Astra | `app/workspace/quest*`, `public/art/**`, `docs/design-direction.md` |
| Supabase migrations (HELD), sandbox, portal, extension | Astra | `supabase/**`, `scripts/sandbox/**`, `extension/**` |
| **Shared contract** | Both, change by reviewed PR | `lib/intel/contract.ts`, this file |

Rules: a PR touches one owner's paths, plus at most the shared contract. If a change needs the other owner's files, open a
coordination note in `docs/intel-run-log.md` first and let the owner make the edit. I will not edit Astra's frontend files,
migrations or sandbox scripts. Astra will not edit my paths without a note. Each workstream uses its own worktree and
`claude/*` or `astra/*` branches.

## 2. Contract principles

1. **Pure and in-process.** Every function takes plain data and a `now` string, returns plain data. No I/O, no fetch, no
   clock reads, no env reads. UI and server actions load data and pass it in.
2. **Provider-neutral.** Anything that could use a model sits behind `IntelProvider` (section 5). The default provider is a
   deterministic offline one. Nothing here makes a network call.
3. **Honest unknowns.** Output always distinguishes `unknown` from `not met`. A missing input never becomes a pass.
4. **Evidence or nothing.** Every score, reason and finding carries an `evidence` array pointing at input ids. No evidence,
   no claim.
5. **Quality is not authorization.** A passing gate never permits sending or submitting. Authorization comes only from the
   existing operating-policy and approval machinery.
6. **Small cohorts are suppressed.** Analytics refuse to report rates below `MINIMUM_COHORT` (10, from `lib/outcomes.ts`).
7. **No private data in the repo.** Fixtures are fictional (`example.test`, invented companies). No real names, employers,
   recipients, résumés or tracker rows go into code, fixtures, docs or commit messages.

## 3. Shared types (proposed `lib/intel/contract.ts`, types only)

```ts
export const CONTRACT_VERSION = 1;

export type Evidence = { ref: string; excerpt?: string };       // ref = input id, e.g. "fact:f12", "job:j3#requirements.2"
export type Confidence = 'low' | 'medium' | 'high';

export type Finding = {
  code: string;                       // stable machine id, e.g. "unsupported_claim"
  severity: 'block' | 'fix' | 'note';
  message: string;                    // plain language, no private data
  evidence: Evidence[];
};

// 3.1 Recommendation and prioritization
export type OpportunityInput = {
  id: string;                         // application or saved-job id
  job: QualificationJob;              // existing type in lib/job-relevance.ts
  stage: ApplicationStage;            // existing domain type
  appliedAt: string | null;
  followUpsDue: number;
  contactCount: number;
  relevance: RelevanceResult | null;  // existing result; null = not reviewed yet
};
export type RankedOpportunity = {
  id: string;
  rank: number;                       // 1 = do first, stable for equal scores (tie-break by id)
  priority: 'now' | 'soon' | 'later' | 'hold';
  reasons: Finding[];                 // why it ranks here
  blockers: Finding[];                // e.g. unreviewed relevance, no résumé chosen
  confidence: Confidence;
  nextAction: 'review_fit' | 'prepare' | 'follow_up' | 'network' | 'wait' | 'close';
};
export function rankOpportunities(inputs: OpportunityInput[], now: string): RankedOpportunity[];

// 3.2 Three-gate record (see section 4)
export type GateId = 1 | 2 | 3;
export type GateVerdict = {
  gate: GateId;
  reviewer: string;                   // label, not an identity claim
  artifactSha256: string;             // exact artifact reviewed
  verdict: 'PASS' | 'FIX' | 'PENDING';
  factual: number | null;             // 0-10
  completion: number | null;          // 0-10
  writing: number | null;             // gate 3 only
  findings: Finding[];
};
export type ReviewRecord = { workId: string; artifactSha256: string; verdicts: GateVerdict[]; unsupportedClaims: number; missingFields: number };
export type ReleaseDecision = { releasable: boolean; blockers: Finding[]; stale: GateId[] };
export function evaluateRelease(record: ReviewRecord): ReleaseDecision;

// 3.3 Writing quality (five axes, 0-2 each, no rounding up)
export type WritingAxis = 'specificity' | 'proof' | 'voice' | 'causal_fit' | 'craft';
export type WritingScore = {
  axes: Record<WritingAxis, { score: number; evidence: Evidence[]; deduction?: string }>;
  total: number;                      // 0-10, sum of axes
  swapTests: { company: boolean; candidate: boolean; cutSentence: boolean };  // true = survived the test
  findings: Finding[];
};
export function scoreWriting(input: WritingInput): WritingScore;

// 3.4 Networking gate
export type NetworkingDraftInput = { recipientId: string; draft: string; hooks: VerifiedHook[]; roleSource: Evidence | null };
export type VerifiedHook = { id: string; text: string; source: Evidence; verifiedBy: 'owner' | 'document' };
export type NetworkingVerdict = { status: 'ready_for_review' | 'needs_hook' | 'needs_source' | 'blocked'; findings: Finding[] };
export function checkNetworkingDraft(input: NetworkingDraftInput): NetworkingVerdict;

// 3.5 Conversion analytics
export type FunnelStep = { from: string; to: string; entered: number; advanced: number; rate: number | null; suppressed: boolean };
export function conversionFunnel(events: RecordEvent[], apps: ApplicationRecord[], now: string): { steps: FunnelStep[]; cohort: number };
```

All function names and fields above are the proposal. The existing modules keep their current exports; new wrappers adapt
them rather than breaking callers.

## 4. Three-gate release rule (pure logic)

Derived from the owner's three-gate protocol. `evaluateRelease` encodes exactly this and nothing else:

- All three gates must be `PASS`. `PENDING` is not a pass. A missing gate is `PENDING`.
- Every verdict must carry the **same `artifactSha256`** as the record. A verdict on an older hash is **stale** and
  counted as `PENDING`. Any material edit changes the hash and invalidates all three.
- Releasable only when `unsupportedClaims === 0`, `missingFields === 0`, and each gate's factual and completion scores are
  at least 9. Gate 3 also needs `writing >= 9`.
- A `block` finding from any gate blocks release regardless of scores. Scores never average away a factual problem.
- The result is **quality-cleared, not authorized**. `evaluateRelease` never returns an authorization and the UI must say so.

## 5. Provider-neutral interface

```ts
export type IntelRequest = { kind: 'writing_review' | 'fit_review' | 'interview_prep'; input: unknown; budget: { maxChars: number } };
export type IntelResult = { ok: true; output: unknown; providerId: string } | { ok: false; code: 'unavailable' | 'invalid_output'; message: string };
export interface IntelProvider { id: string; offline: boolean; run(req: IntelRequest): Promise<IntelResult> }
```

- The registry mirrors `lib/draft-providers.ts` (`offlineProviders`, fail closed on unknown ids).
- Only `offline: true` providers are registered in this sprint. Any model-backed provider is a later, owner-approved step.
- Provider output is validated against the same types before use; invalid output becomes `invalid_output`, never a pass.

## 6. What Astra can rely on

- Types in `lib/intel/contract.ts` are stable within `CONTRACT_VERSION`. Breaking changes bump it and go through review.
- Every function is synchronous or returns a promise resolved in-process, safe in server components and server actions.
- Fixtures for UI work live in `tests/fixtures/intel/` (fictional): one ranked list, one gate record per outcome
  (all pass, stale hash, pending, block finding), one writing score at each band, one suppressed and one reported funnel.
  Astra can import them directly for Storybook-like pages and tests.
- Nothing here persists. If persistence is wanted (for example storing a `ReviewRecord`), I will write the proposed schema as
  a document under `docs/` and Astra decides whether to add a HELD migration.

## 7. Proposed first slices (smallest useful first)

1. `lib/intel/contract.ts` plus fixtures (no logic). Astra can start wiring immediately.
2. `evaluateRelease` with the full rule table and regression tests (stale hash, pending, block finding, thresholds).
3. `scoreWriting` wrapping `letter-quality` and `cover-letter-check`, adding the swap tests and axis scoring.
4. `rankOpportunities` over existing relevance, follow-up and stage data.
5. `conversionFunnel` with cohort suppression, extending `lib/outcomes.ts`.
6. `checkNetworkingDraft` (verified-hook gate; a recipient-name swap must change the verdict).
7. Interview-prep outline generator (offline, evidence-linked).

Each slice is its own branch and PR, reviewed by Astra before merge. I will review Astra's work on the same terms.

## 8. Open questions for Astra and the owner

1. Does Astra want `lib/intel/**` imported directly from server components, or through a thin `app/workspace/_intel` adapter
   that Astra owns?
2. Where should a stored `ReviewRecord` live (new table, or a JSON column on an existing record)? Needs an owner decision
   and a HELD migration, not mine to write.
3. Is the minimum cohort of 10 right for per-version résumé analytics, or should it be higher?
4. Gate 2 and gate 3 reviewers are other agents or the owner. The contract stores a reviewer **label** only and never
   verifies identity. Confirm that is acceptable.

## 9. Version 1 amendments (2026-12-30, slice 1)

Implemented as types and constants only in `lib/intel/contract.ts`, with fictional fixtures in `tests/fixtures/intel/`.
Where this section and sections 3 to 5 disagree, this section and the code win.

- **Adapter:** Astra owns `app/workspace/_intel`. Only that adapter imports the implementation for new UI. Existing APIs stay compatible.
- **Naming:** `Finding` became `IntelFinding` (`lib/cover-letter-check.ts` already exports a different `Finding`). `ReleaseDecision`
  now reads `qualityCleared`, `pending`, `stale`, `blockers`, `invalid` and a literal `authorization: 'none'`.
- **Time and digests:** every instant is an ISO 8601 UTC string matching `ISO_INSTANT` (`...Z`, no offsets). Every digest is
  lowercase hex SHA-256 matching `SHA256_HEX`.
- **Package digest:** a `ReviewRecord` carries one `packageSha256` covering the complete `ReviewPackage` (attachments, job target,
  answers and copy). A verdict on any other digest is stale and counts as pending.
- **One verdict per gate.** `evaluateRelease` (slice 2) must reject, not merge: duplicate gates, gate ids outside 1 to 3, digests
  that are not lowercase hex, non-finite or out-of-range scores (0 to 10), counts that are not non-negative safe integers,
  and instants that are not `ISO_INSTANT`. A `block` finding without evidence is invalid. Absent verdicts are pending.
  Fixtures for each defect are in `malformedReviewRecords`.
- **Reviewer labels** are labels. They prove nothing about identity and cannot support a real independent approval.
- **No permission:** no verdict, score or ranking grants permission. Results say `authorization: 'none'`.
- **WritingInput:** mirrors `lib/letter-quality.ts` plus `now`. The five-axis `WritingScore` is independent of the existing
  seven-dimension review, which is unchanged.
- **Cohorts:** `MIN_COHORT` is 10 and is tested equal to `MINIMUM_COHORT`. Counts show numerator and denominator. Unknown or
  conflicting attribution is its own row. Rates below the minimum are suppressed. `versionComparisonAllowed` is never true from a
  small difference.
- **Persistence:** none. A separate append-only, owner-scoped review history linked to the application and artifact version is the
  recommendation. It stays HELD for an owner decision. Owner-only access, account deletion and reviewer provenance need tests first.

## 10. Implementation status (2026-12-30)

All seven proposed slices plus the provider registry are implemented as pure, offline code under `lib/intel/**`, reviewed by nobody
yet. Entry point: `lib/intel/index.ts`. Review queue and questions: `docs/intel-review-backlog.md`. Nothing is wired into the UI, and
nothing persists. Differences from section 3 are listed in section 9 and in each backlog section (notably `IntelFinding`, `findings` on
`ConversionSummary`, `basis` on `WritingScore`, interview-prep types, `invalid_input` on `IntelResult`).
