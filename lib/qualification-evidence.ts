// Pure requirement-review contract. No network, document ingestion, persistence
// or inference. Supplied provenance/approval is a caller assertion, not an Auth
// credential or independent verification of a quote or a person's experience.
import { canonicalPostingUrl, getSource, validJobId, type SourceKey } from './job-discovery';
import { isStrictUuid } from './today-queue';
export type { SourceKey } from './job-discovery';
export type RequirementCategory = 'mandatory' | 'preferred';
export type QualificationStage = 'applied' | 'screening' | 'interview' | 'offer';
export type RequirementProvenance = 'employer' | 'user_provided' | 'ai_inference';
export type JobTextCitation = { source: SourceKey; jobId: string; url: string; field: string; excerpt: string };
export type JobTextCitationInput = JobTextCitation;
export type JobRequirement = {
  id: string; label: string; category: RequirementCategory; minStage: QualificationStage;
  evidence: JobTextCitation[]; satisfied: boolean; unknown: boolean;
  provenance?: RequirementProvenance; whySatisfied?: string | null; whyUnsatisfied?: string | null;
};
export type RequirementInput = JobRequirement;
export type ApprovedExperienceReference = {
  applicationId: string; versionKey: string; sourceSha256: string | null;
  rationale: string; evidenceIds: string[];
  approval?: 'approved' | 'unreviewed' | 'rejected';
  claimProvenance?: 'user_provided' | 'document_reference' | 'ai_inference';
};
export type ReferenceInput = Omit<ApprovedExperienceReference, 'sourceSha256' | 'rationale'> & { sourceSha256?: string | null; rationale?: string };
export type AssessmentContext = {
  applicationId?: string; yearsOfExperience?: number; role?: string;
  // Legacy display metadata only. This count never approves a claim.
  approvedReferenceCount: number;
};
export type Recommendation = 'Prioritize' | 'Stretch' | 'Skip' | 'Unknown';
export type AssessmentEvidence = {
  subject: string; detail: string; source: string;
  kind: 'requirement' | 'reference' | 'citation' | 'unknown' | 'blocker';
  url?: string; jobId?: string; provenance?: string;
};
export type QualificationDecision = {
  recommendation: Recommendation; reason: string; unknowns: string[];
  blockers: string[]; evidence: AssessmentEvidence[];
  scope: 'listed_requirements_only';
  notAssessed: readonly ['career_track', 'location', 'salary', 'work_authorization', 'employment_terms'];
};
export type ValidationResult = { valid: boolean; errors: Record<string, string> };
export const STAGE_ORDER: QualificationStage[] = ['applied', 'screening', 'interview', 'offer'];
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const identifier = (v: unknown, max = 64): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(v);
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const optionalText = (v: unknown, max: number) => v === undefined || v === null || (typeof v === 'string' && v.length <= max);
const result = (errors: Record<string, string>): ValidationResult => ({ valid: Object.keys(errors).length === 0, errors });

export function validateRequirementInput(input: unknown): ValidationResult {
  const errors: Record<string, string> = {};
  if (!record(input)) return result({ input: 'Requirement must be an object.' });
  if (!identifier(input.id)) errors.id = 'Use a literal requirement identifier of 1–64 characters.';
  if (!text(input.label, 240)) errors.label = 'A nonempty label of at most 240 characters is required.';
  if (!['mandatory', 'preferred'].includes(input.category as string)) errors.category = 'Choose mandatory or preferred.';
  if (!STAGE_ORDER.includes(input.minStage as QualificationStage)) errors.minStage = 'Choose a valid review stage.';
  if (typeof input.satisfied !== 'boolean') errors.satisfied = 'satisfied must be boolean.';
  if (typeof input.unknown !== 'boolean') errors.unknown = 'unknown must be boolean.';
  if (input.satisfied === true && input.unknown === true) errors.unknown = 'A requirement cannot be both met and unresolved.';
  if (input.provenance !== undefined && !['employer', 'user_provided', 'ai_inference'].includes(input.provenance as string)) errors.provenance = 'Invalid requirement provenance.';
  if (!optionalText(input.whySatisfied, 1200)) errors.whySatisfied = 'Reason exceeds its limit or is not text.';
  if (!optionalText(input.whyUnsatisfied, 1200)) errors.whyUnsatisfied = 'Reason exceeds its limit or is not text.';
  if (!Array.isArray(input.evidence) || input.evidence.length > 20) errors.evidence = 'Use at most 20 bounded citations.';
  else for (const citation of input.evidence) {
    if (!record(citation) || !getSource(citation.source) || !validJobId(citation.source, citation.jobId)
      || !canonicalPostingUrl(citation.source, citation.jobId, citation.url)
      || !text(citation.field, 120) || !text(citation.excerpt, 2000)) {
      errors.evidence = 'Every citation needs matching official source/job/URL, a field and a nonempty excerpt.';
    }
  }
  return result(errors);
}

export function validateReferenceInput(input: unknown): ValidationResult {
  const errors: Record<string, string> = {};
  if (!record(input)) return result({ input: 'Reference must be an object.' });
  if (!isStrictUuid(input.applicationId)) errors.applicationId = 'A literal application UUID is required.';
  if (!identifier(input.versionKey, 120)) errors.versionKey = 'A literal version key of 1–120 characters is required.';
  if (input.sourceSha256 !== undefined && input.sourceSha256 !== null
    && (typeof input.sourceSha256 !== 'string' || input.sourceSha256.length !== 64 || !/^[a-fA-F0-9]{64}$/.test(input.sourceSha256))) errors.sourceSha256 = 'Use exactly 64 hexadecimal characters or no hash.';
  if (!optionalText(input.rationale, 2000)) errors.rationale = 'Rationale exceeds its limit or is not text.';
  if (!Array.isArray(input.evidenceIds) || input.evidenceIds.length > 200 || !input.evidenceIds.every(id => identifier(id)) || new Set(input.evidenceIds).size !== input.evidenceIds.length) errors.evidenceIds = 'Use distinct literal requirement identifiers.';
  if (input.approval !== undefined && !['approved', 'unreviewed', 'rejected'].includes(input.approval as string)) errors.approval = 'Invalid approval state.';
  if (input.claimProvenance !== undefined && !['user_provided', 'document_reference', 'ai_inference'].includes(input.claimProvenance as string)) errors.claimProvenance = 'Invalid claim provenance.';
  return result(errors);
}

export const citationSourceLabel = (citation: JobTextCitation): string => `${citation.source} ${citation.field}`;
export const sourceAnnotation = (input: JobRequirement): string => `${input.id} ${input.label}`;
export const referenceAnnotation = (reference: ApprovedExperienceReference): string => `versionKey=${reference.versionKey}`;
export const descriptionFromId = (id: string): string => `${id.startsWith('req-') ? 'Requirement' : 'Reference'} "${id}"`;
export function buildRequirementEvidence(requirements: JobRequirement[]): AssessmentEvidence[] {
  const evidence: AssessmentEvidence[] = [];
  for (const requirement of requirements) {
    for (const citation of requirement.evidence) evidence.push({ kind: 'citation', subject: requirement.id, detail: citation.excerpt, source: citationSourceLabel(citation), url: citation.url, jobId: citation.jobId, provenance: requirement.provenance ?? 'user_provided' });
    if (requirement.satisfied) evidence.push({ kind: 'requirement', subject: requirement.id, detail: requirement.whySatisfied ?? 'Owner reports a match; approval and coverage are checked separately.', source: sourceAnnotation(requirement), provenance: 'user_provided' });
  }
  return evidence;
}
const decision = (recommendation: Recommendation, reason: string, unknowns: string[], blockers: string[], evidence: AssessmentEvidence[]): QualificationDecision => ({
  recommendation, reason, unknowns, blockers, evidence, scope: 'listed_requirements_only',
  notAssessed: ['career_track', 'location', 'salary', 'work_authorization', 'employment_terms'],
});

export function classifyRecommendation(requirements: JobRequirement[], references: ApprovedExperienceReference[], context: AssessmentContext): QualificationDecision {
  if (!Array.isArray(requirements) || !Array.isArray(references) || requirements.length > 200 || references.length > 500
    || !record(context) || requirements.some(r => !validateRequirementInput(r).valid) || references.some(r => !validateReferenceInput(r).valid)
    || new Set(requirements.map(r => r.id)).size !== requirements.length
    || new Set(references.map(r => `${r.applicationId}:${r.versionKey}`)).size !== references.length) {
    return decision('Unknown', 'Invalid or ambiguous review inputs must be corrected.', ['Review input validation failed.'], [], []);
  }
  const evidence = buildRequirementEvidence(requirements);
  const mandatory = requirements.filter(r => r.category === 'mandatory');
  if (!mandatory.length) return decision('Unknown', 'No mandatory job requirements have been established; references alone cannot establish eligibility.', ['Required qualifications are not established.'], [], evidence);
  const identities = new Set(requirements.flatMap(r => r.evidence.map(c => `${c.source}/${c.jobId}`)));
  if (identities.size > 1) return decision('Unknown', 'This review mixes citations from different jobs.', ['Use one job identity per review.'], [], evidence);
  // Approval must be explicit, relevant and bound to this application. Counts,
  // file hashes, imported metadata and AI suggestions are not approval.
  const approved = references.filter(r => r.approval === 'approved' && r.claimProvenance !== 'ai_inference'
    && r.claimProvenance !== undefined && text(r.rationale, 2000)
    && isStrictUuid(context.applicationId) && r.applicationId === context.applicationId);
  const employerRequirement = (r: JobRequirement) => r.provenance === 'employer' && r.evidence.length > 0;
  const covered = (r: JobRequirement) => approved.some(reference => reference.evidenceIds.includes(r.id));
  const failed = mandatory.filter(r => employerRequirement(r) && !r.unknown && !r.satisfied && text(r.whyUnsatisfied, 1200));
  const unresolved = mandatory.filter(r => !employerRequirement(r) || r.unknown || (r.satisfied && !covered(r)) || (!r.satisfied && !text(r.whyUnsatisfied, 1200)));
  const unknowns = unresolved.map(r => `Unresolved mandatory: "${r.label}". Source review and relevant approved evidence are required.`);
  for (const reference of approved) if (reference.evidenceIds.some(id => requirements.some(r => r.id === id))) evidence.push({ kind: 'reference', subject: reference.versionKey, detail: reference.rationale, source: referenceAnnotation(reference), provenance: reference.claimProvenance });
  if (failed.length) {
    for (const r of failed) evidence.push({ kind: 'blocker', subject: r.id, detail: r.whyUnsatisfied!, source: sourceAnnotation(r), provenance: 'user_provided' });
    return decision('Skip', 'A mandatory requirement is not met according to the supplied employer citation and owner review. Preferred skills cannot override it.', unknowns, failed.map(r => r.label), evidence);
  }
  if (unresolved.length) return decision('Unknown', 'Some mandatory requirements lack reviewed sources or relevant approved evidence.', unknowns, [], evidence);
  const preferredGaps = requirements.filter(r => r.category === 'preferred' && (!employerRequirement(r) || r.unknown || !r.satisfied || !covered(r)));
  if (preferredGaps.length) return decision('Stretch', 'All listed mandatory requirements have supporting evidence; preferred gaps remain. Overall job fit is not yet assessed.', preferredGaps.map(r => `Preferred review: "${r.label}".`), [], evidence);
  return decision('Prioritize', 'All listed mandatory requirements have relevant owner-approved evidence. This is a requirement review, not independent verification or an overall eligibility decision.', [], [], evidence);
}

export function buildQualificationDecision(requirements: RequirementInput[], references: ReferenceInput[], context: AssessmentContext): { decision: QualificationDecision | null; errors: ValidationResult[] } {
  if (!Array.isArray(requirements) || !Array.isArray(references) || requirements.length > 200 || references.length > 500) return { decision: null, errors: [result({ input: 'Review input exceeds its limit or is not an array.' })] };
  const errors = [...requirements.map(validateRequirementInput), ...references.map(validateReferenceInput)].filter(r => !r.valid);
  const ids = new Set(requirements.map(r => r?.id));
  if (ids.size !== requirements.length) errors.push(result({ id: 'Requirement identifiers must be unique.' }));
  if (new Set(references.map(r => `${r?.applicationId}:${r?.versionKey}`)).size !== references.length) errors.push(result({ versionKey: 'Resolve duplicate or conflicting reference versions before evaluation.' }));
  if (references.some(r => Array.isArray(r?.evidenceIds) && r.evidenceIds.some(id => !ids.has(id)))) errors.push(result({ evidenceIds: 'A reference points to a requirement outside this review.' }));
  if (errors.length) return { decision: null, errors };
  return { decision: classifyRecommendation(requirements, references.map(ref), context), errors: [] };
}

// Explicit SYNTHETIC helpers retained for existing tests, never user defaults.
export const SEED_JOB = { source: 'greenhouse:figma' as SourceKey, jobId: '123', company: 'Figma', title: 'Synthetic engineer', location: 'Synthetic location', url: 'https://boards.greenhouse.io/figma/jobs/123' };
export const SEED_FIELD = 'qualifications';
export function cite(source: SourceKey, excerpt: string, field = SEED_FIELD): JobTextCitation {
  const config = getSource(source)!;
  const jobId = config.provider === 'Greenhouse' ? '123' : 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  return { source, jobId, url: config.provider === 'Greenhouse' ? `https://boards.greenhouse.io/${config.board}/jobs/${jobId}` : `https://jobs.lever.co/${config.board}/${jobId}`, field, excerpt };
}
const fixtureId = (label: string) => `req-${Array.from(label).map(c => c.codePointAt(0)!.toString(16)).join('').slice(0, 56)}`;
export function req(overrides: Partial<JobRequirement> & Pick<JobRequirement, 'label' | 'category' | 'satisfied' | 'unknown'>): JobRequirement {
  return { id: fixtureId(overrides.label), minStage: 'screening', evidence: [], provenance: 'user_provided', ...overrides };
}
export function mandatoryMet(label: string, excerpt: string): JobRequirement {
  return req({ label, category: 'mandatory', satisfied: true, unknown: false, provenance: 'employer', evidence: [cite('greenhouse:figma', excerpt)], whySatisfied: 'Synthetic owner assertion, not approved evidence by itself.' });
}
export function preferredMet(label: string, excerpt: string): JobRequirement {
  return { ...mandatoryMet(label, excerpt), category: 'preferred' };
}
export function ref(overrides: ReferenceInput): ApprovedExperienceReference {
  return { ...overrides, sourceSha256: overrides.sourceSha256 ?? null, rationale: overrides.rationale ?? '' };
}
