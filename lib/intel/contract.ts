/**
 * Intelligence contract, version 1. TYPES AND CONSTANTS ONLY: no behavior, no I/O, no clock.
 * Spec and rules: docs/intel-contract.md. Change this file only through a PR reviewed by the other workstream.
 *
 * Every function that implements these types is pure and in-process: it takes plain data plus an explicit
 * `now` and returns plain data. A verdict, score or ranking never grants permission to send or submit.
 */
import type { KnownFacts } from '../cover-letter-check';
import type { QualificationJob, RelevanceResult } from '../job-relevance';
import type { Stage } from '../../domain/types';

export const CONTRACT_VERSION = 1;

/** Every instant crossing this boundary is an ISO 8601 UTC string, e.g. "2026-12-29T23:47:18.000Z" or "...T23:47:18Z". */
export type IsoInstant = string;
export const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
/** Lowercase hex SHA-256 digest (64 chars). */
export type Sha256Hex = string;
export const SHA256_HEX = /^[0-9a-f]{64}$/;

export type Evidence = {
  /** Id of an input record, e.g. "fact:f12" or "job:j3#requirements.2". Never free text and never private data. */
  ref: string;
  excerpt?: string;
};
export type Confidence = 'low' | 'medium' | 'high';

/** Named IntelFinding because lib/cover-letter-check.ts already exports a different `Finding`. */
export type IntelFinding = {
  /** Stable machine id, e.g. "unsupported_claim". */
  code: string;
  severity: 'block' | 'fix' | 'note';
  message: string;
  /** Required and non-empty when severity is 'block'. */
  evidence: Evidence[];
};

/* ---------- 1. Opportunity ranking ---------- */

export type OpportunityInput = {
  id: string;
  job: QualificationJob;
  stage: Stage;
  appliedAt: IsoInstant | null;
  followUpsDue: number;
  contactCount: number;
  /** Existing owner-review result. null means the fit review has not been done: unknown, never a pass. */
  relevance: RelevanceResult | null;
  resumeChosen: boolean;
};

export const PRIORITIES = ['now', 'soon', 'later', 'hold'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const NEXT_ACTIONS = ['review_fit', 'prepare', 'follow_up', 'network', 'wait', 'close'] as const;
export type NextAction = (typeof NEXT_ACTIONS)[number];

export type RankedOpportunity = {
  id: string;
  /** 1 = first. Equal scores tie-break by id so the order is stable. */
  rank: number;
  priority: Priority;
  reasons: IntelFinding[];
  blockers: IntelFinding[];
  confidence: Confidence;
  nextAction: NextAction;
};

/* ---------- 2. Three-gate review record ---------- */

export const GATE_IDS = [1, 2, 3] as const;
export type GateId = (typeof GATE_IDS)[number];
export const VERDICTS = ['PASS', 'FIX', 'PENDING'] as const;
export type VerdictValue = (typeof VERDICTS)[number];

/**
 * The complete reviewed package. The package digest must cover all of it, so changing an attachment, the job
 * target, an answer or any copy changes the digest and makes earlier verdicts stale.
 */
export type ReviewPackage = {
  applicationId: string;
  jobTarget: { employer: string; title: string; requisitionId: string | null; canonicalUrl: string | null };
  attachments: { name: string; sha256: Sha256Hex }[];
  answers: { key: string; value: string }[];
  copy: { kind: 'resume' | 'letter' | 'message'; text: string }[];
};

export type GateVerdict = {
  gate: GateId;
  /** A label only. It proves nothing about identity; real independent reviews need verifiable reviewer identities. */
  reviewerLabel: string;
  packageSha256: Sha256Hex;
  decidedAt: IsoInstant;
  verdict: VerdictValue;
  /** 0 to 10 inclusive and finite, or null when not scored. */
  factual: number | null;
  completion: number | null;
  /** Gate 3 only. */
  writing: number | null;
  findings: IntelFinding[];
};

export type ReviewRecord = {
  workId: string;
  packageSha256: Sha256Hex;
  /** At most one current verdict per gate. Duplicates and unexpected gate ids are rejected, not merged. */
  verdicts: GateVerdict[];
  /** Non-negative safe integers. */
  unsupportedClaims: number;
  missingFields: number;
};

export const RELEASE_THRESHOLD = 9;

export type ReleaseDecision = {
  /** True means quality-cleared. It is NOT authorization to send or submit. */
  qualityCleared: boolean;
  /** Gates whose verdict is absent or on an older digest. They count as pending. */
  pending: GateId[];
  stale: GateId[];
  blockers: IntelFinding[];
  /** Set when the record itself is malformed (duplicates, bad digest, out-of-range score, bad counts). */
  invalid: IntelFinding[];
  authorization: 'none';
};

/* ---------- 3. Writing quality ---------- */

export const WRITING_AXES = ['specificity', 'proof', 'voice', 'causal_fit', 'craft'] as const;
export type WritingAxis = (typeof WRITING_AXES)[number];

/** Mirrors the input of lib/letter-quality.ts plus an explicit instant. Independent of the existing seven-dimension review. */
export type WritingInput = {
  text: string;
  employer: string;
  role: string;
  posting: string;
  resume: string;
  known: KnownFacts;
  otherEmployers: string[];
  now: IsoInstant;
};

/** Highest score each axis can reach from deterministic signals alone. Reaching 2.0 everywhere needs a human or gate review. */
export const WRITING_AXIS_CEILING: Record<WritingAxis, number> = { specificity: 2, proof: 1.8, voice: 1.6, causal_fit: 1.8, craft: 2 };

export type WritingScore = {
  /** 'deterministic_signals_only' scores are advisory and cap at 9.2. 'human_reviewed' scores come from a gate reviewer. */
  basis: 'deterministic_signals_only' | 'human_reviewed';
  /** Each axis 0 to 2 in steps of 0.1. No rounding up. */
  axes: Record<WritingAxis, { score: number; evidence: Evidence[]; deduction?: string }>;
  /** Sum of the five axes, 0 to 10. */
  total: number;
  /** true = the letter survived the test. */
  swapTests: { company: boolean; candidate: boolean; cutSentence: boolean };
  findings: IntelFinding[];
};

/* ---------- 4. Networking gate ---------- */

export type VerifiedHook = {
  id: string;
  text: string;
  source: Evidence;
  verifiedBy: 'owner' | 'document';
};
export type NetworkingDraftInput = {
  recipientId: string;
  draft: string;
  hooks: VerifiedHook[];
  roleSource: Evidence | null;
  now: IsoInstant;
};
export type NetworkingStatus = 'ready_for_review' | 'needs_hook' | 'needs_source' | 'blocked';
export type NetworkingVerdict = { status: NetworkingStatus; findings: IntelFinding[]; authorization: 'none' };

/* ---------- 5. Conversion analytics ---------- */

/** Suppress any rate whose denominator is below this. Matches MINIMUM_COHORT in lib/outcomes.ts. */
export const MIN_COHORT = 10;

export type VersionOutcome = {
  /** Attributable résumé version id, or null for the separate unattributed row. */
  versionId: string | null;
  attribution: 'attributed' | 'unknown' | 'conflicting';
  /** Distinct confirmed main-track applications. Always shown with the numerator. */
  confirmed: number;
  advanced: number;
  rate: number | null;
  suppressed: boolean;
};
export type FunnelStep = { from: Stage; to: Stage; entered: number; advanced: number; rate: number | null; suppressed: boolean };
export type ConversionSummary = {
  steps: FunnelStep[];
  versions: VersionOutcome[];
  /** Never set from a small difference. Always false when any compared cohort is suppressed. */
  versionComparisonAllowed: boolean;
  cohort: number;
  /** Notes about evidence that was ignored (future-dated, unusable) and a block finding if `now` is invalid. */
  findings: IntelFinding[];
};

/* ---------- 5b. Interview preparation (offline outline) ---------- */

/** A requirement taken from the posting. The caller extracts it; this module never fetches a posting. */
export type PrepRequirement = { id: string; text: string; category: 'mandatory' | 'preferred' };
/** An OWNER-CONFIRMED fact only. Inferred or planned facts must be filtered out by the caller. */
export type PrepFact = { id: string; statement: string };
export type InterviewPrepInput = {
  employer: string;
  role: string;
  stage: Stage;
  requirements: PrepRequirement[];
  facts: PrepFact[];
  now: IsoInstant;
};
export type RequirementCoverage = {
  requirementId: string;
  status: 'evidenced' | 'gap';
  /** Ids of the facts that overlap this requirement. Empty when status is 'gap'. */
  factIds: string[];
};
export type InterviewQuestion = {
  id: string;
  prompt: string;
  requirementId: string;
  /** Facts the owner could draw on. A question with no facts is an honest-gap prompt, never an invented answer. */
  factIds: string[];
  kind: 'evidence' | 'gap';
};
export type InterviewPrepOutline = {
  basis: 'deterministic_templates';
  coverage: RequirementCoverage[];
  questions: InterviewQuestion[];
  /** Questions the owner can ask the interviewer. */
  askThem: { id: string; prompt: string; requirementId: string | null }[];
  /** Things only the owner can confirm. Unknown stays unknown. */
  toConfirm: string[];
  findings: IntelFinding[];
};

/* ---------- 6. Provider interface (offline only in this sprint) ---------- */

export type IntelRequestKind = 'writing_review' | 'fit_review' | 'interview_prep';
export type IntelRequest = { kind: IntelRequestKind; input: unknown; maxChars: number };
export type IntelResult =
  | { ok: true; output: unknown; providerId: string }
  | { ok: false; code: 'unavailable' | 'invalid_input' | 'invalid_output'; message: string };
export interface IntelProvider {
  id: string;
  /** Only providers with offline: true may be registered in this sprint. */
  offline: boolean;
  run(req: IntelRequest): Promise<IntelResult>;
}
