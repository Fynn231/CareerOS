import { describe, expect, it } from 'vitest';
import { GATE_IDS, ISO_INSTANT, MIN_COHORT, NEXT_ACTIONS, PRIORITIES, SHA256_HEX, WRITING_AXES } from '../../lib/intel/contract';
import { MINIMUM_COHORT } from '../../lib/outcomes';
import * as fx from '../fixtures/intel';

const wellFormed = Object.values(fx.reviewRecords);

describe('intel contract constants', () => {
  it('keeps the cohort minimum in step with the existing outcomes module', () => {
    expect(MIN_COHORT).toBe(MINIMUM_COHORT);
  });
  it('accepts only canonical instants and lowercase digests', () => {
    expect(ISO_INSTANT.test('2026-12-30T15:00:00Z')).toBe(true);
    expect(ISO_INSTANT.test('2026-12-30T15:00:00.123Z')).toBe(true);
    expect(ISO_INSTANT.test('2026-12-30 15:00:00')).toBe(false);
    expect(ISO_INSTANT.test('2026-12-30T15:00:00+02:00')).toBe(false);
    expect(SHA256_HEX.test(fx.DIGEST_A)).toBe(true);
    expect(SHA256_HEX.test(fx.DIGEST_A.toUpperCase())).toBe(false);
    expect(SHA256_HEX.test('abc')).toBe(false);
  });
});

describe('fictional fixtures', () => {
  it('use valid digests, instants and scores in every well-formed record', () => {
    for (const r of wellFormed) {
      expect(SHA256_HEX.test(r.packageSha256)).toBe(true);
      const gates = r.verdicts.map(v => v.gate);
      expect(new Set(gates).size).toBe(gates.length);
      for (const v of r.verdicts) {
        expect(GATE_IDS).toContain(v.gate);
        expect(SHA256_HEX.test(v.packageSha256)).toBe(true);
        expect(ISO_INSTANT.test(v.decidedAt)).toBe(true);
        for (const s of [v.factual, v.completion, v.writing]) {
          if (s !== null) expect(Number.isFinite(s) && s >= 0 && s <= 10).toBe(true);
        }
        for (const f of v.findings) if (f.severity === 'block') expect(f.evidence.length).toBeGreaterThan(0);
      }
      expect(Number.isSafeInteger(r.unsupportedClaims) && r.unsupportedClaims >= 0).toBe(true);
      expect(Number.isSafeInteger(r.missingFields) && r.missingFields >= 0).toBe(true);
    }
  });

  it('gives each malformed record exactly one defect a validator must catch', () => {
    const m = fx.malformedReviewRecords;
    const gates = (r: { verdicts: { gate: number }[] }) => r.verdicts.map(v => v.gate);
    expect(new Set(gates(m.duplicateGate)).size).not.toBe(gates(m.duplicateGate).length);
    expect(gates(m.badGateId).some(g => !(GATE_IDS as readonly number[]).includes(g))).toBe(true);
    expect(SHA256_HEX.test(m.badDigest.verdicts[1].packageSha256)).toBe(false);
    expect(SHA256_HEX.test(m.upperCaseDigest.verdicts[1].packageSha256)).toBe(false);
    expect(m.scoreTooHigh.verdicts[0].factual).toBeGreaterThan(10);
    expect(m.scoreNegative.verdicts[0].completion).toBeLessThan(0);
    expect(Number.isFinite(m.scoreNotFinite.verdicts[0].factual as number)).toBe(false);
    expect(Number.isFinite(m.scoreInfinite.verdicts[1].factual as number)).toBe(false);
    expect(m.negativeCount.unsupportedClaims).toBeLessThan(0);
    expect(Number.isInteger(m.fractionalCount.missingFields)).toBe(false);
    expect(ISO_INSTANT.test(m.badInstant.verdicts[1].decidedAt)).toBe(false);
    const f = m.blockWithoutEvidence.verdicts[1].findings[0];
    expect(f.severity === 'block' && f.evidence.length === 0).toBe(true);
  });

  it('models stale and edited packages by digest only', () => {
    expect(fx.reviewRecords.staleDigest.verdicts[1].packageSha256).not.toBe(fx.reviewRecords.staleDigest.packageSha256);
    expect(fx.reviewRecords.editedPackage.packageSha256).not.toBe(fx.reviewRecords.editedPackage.verdicts[0].packageSha256);
  });

  it('keeps ranking, writing and funnel examples inside the contract vocabulary', () => {
    expect(fx.rankedExample.map(r => r.rank)).toEqual([1, 2, 3]);
    for (const r of fx.rankedExample) {
      expect(PRIORITIES).toContain(r.priority);
      expect(NEXT_ACTIONS).toContain(r.nextAction);
    }
    for (const s of Object.values(fx.writingScores)) {
      expect(Object.keys(s.axes).sort()).toEqual([...WRITING_AXES].sort());
      const sum = Object.values(s.axes).reduce((n, a) => n + a.score, 0);
      expect(Math.abs(sum - s.total)).toBeLessThan(1e-9);
      for (const a of Object.values(s.axes)) expect(a.score >= 0 && a.score <= 2).toBe(true);
    }
    for (const c of Object.values(fx.conversionSummaries)) {
      for (const v of c.versions) expect(v.suppressed).toBe(v.confirmed < MIN_COHORT || v.attribution !== 'attributed');
      expect(c.versionComparisonAllowed).toBe(false);
    }
  });

  it('stays fictional', () => {
    const text = JSON.stringify(fx);
    expect(text).not.toMatch(/@(?!example\.test)[a-z0-9.-]+\.[a-z]{2,}/i);
    for (const url of text.match(/https?:\/\/[^"\s]+/g) ?? []) expect(new URL(url).hostname.endsWith('.example.test')).toBe(true);
  });
});
