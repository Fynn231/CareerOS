import { describe, expect, it } from 'vitest';
import { evaluateRelease, validateReviewRecord } from '../../lib/intel/gates/evaluate-release';
import type { ReviewRecord } from '../../lib/intel/contract';
import { malformedReviewRecords as bad, reviewRecords as ok } from '../fixtures/intel';

const codes = (r: ReviewRecord) => evaluateRelease(r).invalid.map(f => f.code);
const clone = <T,>(v: T): T => structuredClone(v);

describe('evaluateRelease: well-formed records', () => {
  it('clears only when all three gates pass on the current digest', () => {
    const d = evaluateRelease(ok.allPass);
    expect(d).toEqual({ qualityCleared: true, pending: [], stale: [], blockers: [], invalid: [], authorization: 'none' });
  });

  it('treats a missing gate as pending, never as a pass', () => {
    const d = evaluateRelease(ok.oneMissing);
    expect(d.qualityCleared).toBe(false);
    expect(d.pending).toEqual([2]);
  });

  it('treats an explicit PENDING verdict as pending', () => {
    const d = evaluateRelease(ok.onePending);
    expect(d.qualityCleared).toBe(false);
    expect(d.pending).toEqual([2]);
    expect(d.stale).toEqual([]);
  });

  it('marks a verdict on an older digest stale and pending, and ignores its findings', () => {
    const d = evaluateRelease(ok.staleDigest);
    expect(d.qualityCleared).toBe(false);
    expect(d.stale).toEqual([2]);
    expect(d.pending).toEqual([2]);
    expect(d.blockers).toEqual([]);
  });

  it('invalidates every gate when the package is edited', () => {
    const d = evaluateRelease(ok.editedPackage);
    expect(d.qualityCleared).toBe(false);
    expect(d.stale).toEqual([1, 2, 3]);
    expect(d.pending).toEqual([1, 2, 3]);
  });

  it('blocks on a FIX verdict', () => {
    const d = evaluateRelease(ok.fixVerdict);
    expect(d.qualityCleared).toBe(false);
    expect(d.blockers.map(b => b.code)).toContain('gate_fix');
  });

  it('blocks on a block finding even when the scores are perfect', () => {
    const d = evaluateRelease(ok.blockFinding);
    expect(d.qualityCleared).toBe(false);
    expect(d.blockers.map(b => b.code)).toContain('unsupported_claim');
  });

  it('requires 9 on every score a gate reports', () => {
    const d = evaluateRelease(ok.belowThreshold);
    expect(d.qualityCleared).toBe(false);
    expect(d.blockers.map(b => b.code)).toEqual(['score_below_threshold']);
  });

  it('clears at exactly the threshold', () => {
    const r = clone(ok.allPass);
    for (const v of r.verdicts) { v.factual = 9; v.completion = 9; if (v.gate === 3) v.writing = 9; }
    expect(evaluateRelease(r).qualityCleared).toBe(true);
  });

  it('does not average a weak score away', () => {
    const r = clone(ok.allPass);
    r.verdicts[0].factual = 10; r.verdicts[1].factual = 8.9; r.verdicts[2].factual = 10;
    expect(evaluateRelease(r).qualityCleared).toBe(false);
  });

  it('blocks a PASS that carries no score', () => {
    const r = clone(ok.allPass);
    r.verdicts[0].factual = null;
    expect(evaluateRelease(r).blockers.map(b => b.code)).toEqual(['score_missing']);
  });

  it('requires a writing score from gate 3', () => {
    const r = clone(ok.allPass);
    r.verdicts[2].writing = null;
    expect(evaluateRelease(r).blockers.map(b => b.code)).toEqual(['score_missing']);
  });

  it('blocks on unsupported claims and missing fields even when all gates pass', () => {
    expect(evaluateRelease(ok.withUnsupportedClaim).blockers.map(b => b.code)).toEqual(['unsupported_claims']);
    expect(evaluateRelease(ok.withMissingField).blockers.map(b => b.code)).toEqual(['missing_fields']);
  });

  it('does not depend on verdict order', () => {
    const r = clone(ok.allPass);
    r.verdicts.reverse();
    expect(evaluateRelease(r)).toEqual(evaluateRelease(ok.allPass));
  });

  it('never grants authorization, whatever the outcome', () => {
    for (const r of [...Object.values(ok), ...Object.values(bad)]) expect(evaluateRelease(r).authorization).toBe('none');
  });

  it('does not mutate its input', () => {
    const r = clone(ok.blockFinding);
    const before = JSON.stringify(r);
    evaluateRelease(r);
    expect(JSON.stringify(r)).toBe(before);
  });
});

describe('evaluateRelease: malformed records are rejected whole', () => {
  const expected: [keyof typeof bad, string][] = [
    ['duplicateGate', 'duplicate_gate'],
    ['badGateId', 'unexpected_gate'],
    ['badDigest', 'invalid_digest'],
    ['upperCaseDigest', 'invalid_digest'],
    ['scoreTooHigh', 'invalid_score'],
    ['scoreNegative', 'invalid_score'],
    ['scoreNotFinite', 'invalid_score'],
    ['scoreInfinite', 'invalid_score'],
    ['negativeCount', 'invalid_count'],
    ['fractionalCount', 'invalid_count'],
    ['badInstant', 'invalid_instant'],
    ['blockWithoutEvidence', 'block_without_evidence'],
  ];
  for (const [name, code] of expected) {
    it(`${name} is invalid with ${code}`, () => {
      const d = evaluateRelease(bad[name]);
      expect(d.qualityCleared).toBe(false);
      expect(d.invalid.map(f => f.code)).toContain(code);
      expect(d.pending).toEqual([1, 2, 3]);
      expect(d.blockers).toEqual([]);
    });
  }

  it('reports exactly one defect for each single-defect fixture', () => {
    for (const [name] of expected) expect(codes(bad[name]).length, name).toBe(1);
  });

  it('rejects non-object and structurally broken input without throwing', () => {
    for (const junk of [null, undefined, 42, 'x', [], {}, { verdicts: 'no' }] as unknown[]) {
      const d = evaluateRelease(junk as ReviewRecord);
      expect(d.qualityCleared).toBe(false);
      expect(d.invalid.length).toBeGreaterThan(0);
    }
    expect(validateReviewRecord(ok.allPass)).toEqual([]);
  });

  it('rejects a writing score on a gate other than 3', () => {
    const r = clone(ok.allPass);
    r.verdicts[0].writing = 9;
    expect(codes(r)).toEqual(['invalid_score']);
  });

  it('rejects an unknown verdict value, empty reviewer label and non-array findings', () => {
    const a = clone(ok.allPass); (a.verdicts[0] as { verdict: string }).verdict = 'MAYBE';
    expect(codes(a)).toEqual(['invalid_verdict_value']);
    const b = clone(ok.allPass); b.verdicts[0].reviewerLabel = '  ';
    expect(codes(b)).toEqual(['invalid_reviewer']);
    const c = clone(ok.allPass); (c.verdicts[0] as { findings: unknown }).findings = 'none';
    expect(codes(c)).toEqual(['invalid_findings']);
  });

  it('rejects a valid-looking date that does not exist', () => {
    const r = clone(ok.allPass);
    r.verdicts[0].decidedAt = '2026-02-31T10:00:00Z';
    expect(codes(r)).toEqual(['invalid_instant']);
  });
});
