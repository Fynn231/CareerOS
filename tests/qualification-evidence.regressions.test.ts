import { expect, it } from 'vitest';
import { classifyRecommendation, validateRequirementInput } from '@/lib/qualification-evidence';
const requirement = {
  id: 'req-react', label: 'React experience', category: 'mandatory' as const,
  minStage: 'screening' as const,
  evidence: [{ source: 'greenhouse:figma' as const, jobId: '123', url: 'https://boards.greenhouse.io/figma/jobs/123', field: 'requirements', excerpt: 'React experience is required.' }],
  satisfied: true, unknown: false, whySatisfied: 'Unverified assertion only.',
};
const unrelated = {
  applicationId: '11111111-1111-4111-8111-111111111111', versionKey: 'v1',
  sourceSha256: null, rationale: 'Unrelated manual reference.', evidenceIds: ['req-unrelated'],
};
it('does not prioritize a requirement using an unrelated and unapproved reference', () => {
  expect(classifyRecommendation([requirement], [unrelated], { approvedReferenceCount: 0 }).recommendation).toBe('Unknown');
});
it('does not infer eligibility from an empty requirement set plus reference metadata', () => {
  expect(classifyRecommendation([], [unrelated], { approvedReferenceCount: 0 }).recommendation).toBe('Unknown');
});
it('rejects a citation whose URL does not match its claimed provider and job', () => {
  const input = { ...requirement, evidence: [{ ...requirement.evidence[0], url: 'https://example.invalid/unrelated-job' }] };
  expect(validateRequirementInput(input).valid).toBe(false);
});
