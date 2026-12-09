import { expect, it } from 'vitest';
import {
  buildQualificationDecision, classifyRecommendation, citationSourceLabel,
  mandatoryMet, preferredMet, ref, req,
  validateReferenceInput, validateRequirementInput,
  type JobRequirement, type ApprovedExperienceReference,
} from '@/lib/qualification-evidence';

const applicationId = '11111111-1111-4111-8111-111111111111';
const citation = { source: 'greenhouse:figma' as const, jobId: '123', url: 'https://boards.greenhouse.io/figma/jobs/123', field: 'requirements', excerpt: 'React experience is required.' };
const requirement = (extra: Partial<JobRequirement> = {}) => ({ id: 'req-react', label: 'React experience', category: 'mandatory' as const, minStage: 'screening' as const, evidence: [citation], satisfied: true, unknown: false, provenance: 'employer' as const, whySatisfied: 'Owner reviewed the evidence.', ...extra });
const approved = (extra: Partial<ApprovedExperienceReference> = {}) => ({ applicationId, versionKey: 'v1', sourceSha256: null, rationale: 'Approved project evidence documents React work.', evidenceIds: ['req-react'], approval: 'approved' as const, claimProvenance: 'user_provided' as const, ...extra });
const context = { applicationId, approvedReferenceCount: 1 };

it('rejects invalid categories and stages without rejecting valid preferred/applied values', () => {
  const result = validateRequirementInput({ ...requirement(), id: 'bad id!', label: 'x'.repeat(300), category: 'unsupported', minStage: 'unsupported' });
  expect(result.valid).toBe(false);
  for (const key of ['id', 'label', 'category', 'minStage']) expect(result.errors[key]).toBeDefined();
  expect(validateRequirementInput({ ...requirement(), category: 'preferred', minStage: 'applied' }).valid).toBe(true);
});
it('rejects malformed runtime input without throwing', () => {
  for (const value of [null, {}, { ...requirement(), evidence: [null] }, { ...requirement(), evidence: [{ ...citation, excerpt: 42 }] }]) {
    expect(() => validateRequirementInput(value)).not.toThrow();
    expect(validateRequirementInput(value).valid).toBe(false);
  }
});
it('binds job citations to literal provider/job identity, URL and nonempty excerpts', () => {
  expect(validateRequirementInput(requirement()).valid).toBe(true);
  for (const extra of [{ source: 'unknown' }, { jobId: '123\n' }, { url: 'https://example.invalid/job' }, { url: 'https://boards.greenhouse.io/figma/jobs/456' }, { excerpt: '' }]) {
    expect(validateRequirementInput({ ...requirement(), evidence: [{ ...citation, ...extra }] }).valid).toBe(false);
  }
});
it('rejects contradictory met-and-unknown flags and blank labels', () => {
  expect(validateRequirementInput(requirement({ satisfied: true, unknown: true })).valid).toBe(false);
  expect(validateRequirementInput(requirement({ label: '   ' })).valid).toBe(false);
});
it('preserves valid version syntax but rejects padded identifiers and malformed hashes', () => {
  expect(validateReferenceInput(approved({ versionKey: 'v-2.1' })).valid).toBe(true);
  for (const versionKey of [' v1', 'v1\n', '', 'x'.repeat(121)]) expect(validateReferenceInput(approved({ versionKey })).valid).toBe(false);
  for (const sourceSha256 of ['bad', 'G'.repeat(64), 'a'.repeat(64) + '\n']) expect(validateReferenceInput(approved({ sourceSha256 })).valid).toBe(false);
  expect(validateReferenceInput(approved({ sourceSha256: 'aB'.repeat(32) })).valid).toBe(true);
});
it('validates application IDs and every referenced requirement identifier', () => {
  for (const extra of [{ applicationId: 'a' }, { applicationId: applicationId + '\n' }, { evidenceIds: ['bad id'] }, { evidenceIds: [12] }]) expect(validateReferenceInput({ ...approved(), ...extra }).valid).toBe(false);
});
it('allows omitted rationale as input but does not treat it as approved evidence', () => {
  const input = { applicationId, versionKey: 'v1', evidenceIds: ['req-react'], approval: 'approved' as const };
  expect(validateReferenceInput(input).valid).toBe(true);
  expect(classifyRecommendation([requirement()], [ref(input)], context).recommendation).toBe('Unknown');
});
it('does not promote unrelated references even when an approval count is supplied', () => {
  expect(classifyRecommendation([requirement()], [approved({ evidenceIds: ['req-other'] })], context).recommendation).toBe('Unknown');
});
it('does not turn manual metadata or AI-inferred claims into approved evidence', () => {
  for (const extra of [{ approval: 'unreviewed' as const }, { approval: 'rejected' as const }, { claimProvenance: 'ai_inference' as const }]) expect(classifyRecommendation([requirement()], [approved(extra)], context).recommendation).toBe('Unknown');
});
it('does not reuse a reference from another application', () => {
  expect(classifyRecommendation([requirement()], [approved({ applicationId: '22222222-2222-4222-8222-222222222222' })], context).recommendation).toBe('Unknown');
});
it('prioritizes reviewed mandatory requirements only with relevant approved evidence', () => {
  const result = classifyRecommendation([requirement()], [approved()], context);
  expect(result.recommendation).toBe('Prioritize');
  expect(result.reason).toContain('mandatory');
  expect(result.evidence).toContainEqual(expect.objectContaining({ kind: 'reference', detail: approved().rationale }));
});
it('keeps employer requirement citations distinct from AI suggestions and unreviewed input', () => {
  for (const provenance of ['ai_inference', 'user_provided'] as const) expect(classifyRecommendation([requirement({ provenance })], [approved()], context).recommendation).toBe('Unknown');
});
it('never offsets a mandatory experience failure with preferred skill matches', () => {
  const failed = requirement({ id: 'req-experience', label: 'Five years of professional experience', satisfied: false, whyUnsatisfied: 'Owner confirms less than five years.' });
  const result = classifyRecommendation([failed, preferredMet('React', 'React preferred.')], [approved()], context);
  expect(result.recommendation).toBe('Skip');
  expect(result.blockers).toContain('Five years of professional experience');
  expect(result.unknowns).not.toContain('Five years of professional experience');
  expect(result.evidence).toContainEqual(expect.objectContaining({ kind: 'blocker', subject: 'req-experience' }));
});
it('lists unresolved mandatory requirements without claiming a known failure', () => {
  const result = classifyRecommendation([requirement({ satisfied: false, unknown: true })], [], context);
  expect(result.recommendation).toBe('Unknown');
  expect(result.unknowns).toEqual(expect.arrayContaining([expect.stringContaining('React experience')]));
  expect(result.blockers).toEqual([]);
});
it('returns Unknown without required qualifications regardless of reference metadata', () => {
  expect(classifyRecommendation([], [], context).recommendation).toBe('Unknown');
  expect(classifyRecommendation([], [approved()], context).recommendation).toBe('Unknown');
  expect(classifyRecommendation([preferredMet('React', 'React preferred.')], [approved()], context).recommendation).toBe('Unknown');
});
it('does not call unsubstantiated mandatory matches a Stretch', () => {
  expect(classifyRecommendation([requirement()], [], context).recommendation).toBe('Unknown');
});
it('uses Stretch for preferred gaps only after mandatory requirements have evidence', () => {
  const preferred = { ...preferredMet('Design systems', 'Design systems preferred.'), satisfied: false, whyUnsatisfied: 'No design-system experience.' };
  expect(classifyRecommendation([requirement(), preferred], [approved()], context).recommendation).toBe('Stretch');
});
it('retains the verbatim job excerpt and its URL in decision evidence', () => {
  const result = classifyRecommendation([requirement()], [approved()], context);
  expect(result.evidence).toContainEqual(expect.objectContaining({ kind: 'citation', detail: citation.excerpt, url: citation.url, jobId: citation.jobId }));
  expect(citationSourceLabel(citation)).toBe('greenhouse:figma requirements');
});
it('uses deterministic synthetic fixture identifiers', () => {
  expect(mandatoryMet('React', 'React required.')).toEqual(mandatoryMet('React', 'React required.'));
  const input = { label: 'React', category: 'mandatory' as const, satisfied: false, unknown: true };
  expect(req(input)).toEqual(req(input));
});
it('validates the public entry point and rejects ambiguous requirement links', () => {
  expect(buildQualificationDecision([requirement()], [approved()], context)).toMatchObject({ errors: [], decision: { recommendation: 'Prioritize' } });
  expect(buildQualificationDecision([requirement(), requirement()], [approved()], context).decision).toBeNull();
  expect(buildQualificationDecision([requirement()], [approved({ evidenceIds: ['req-missing'] })], context).decision).toBeNull();
});
it('does not resolve conflicting approval records by silently choosing the approved copy', () => {
  const references = [approved(), approved({ approval: 'rejected', rationale: 'Evidence was withdrawn.' })];
  expect(classifyRecommendation([requirement()], references, context).recommendation).toBe('Unknown');
  expect(buildQualificationDecision([requirement()], references, context).decision).toBeNull();
});
it('does not mutate input facts', () => {
  const inputs = { requirements: [requirement()], references: [approved()], context };
  const before = structuredClone(inputs);
  classifyRecommendation(inputs.requirements, inputs.references, inputs.context);
  expect(inputs).toEqual(before);
});
