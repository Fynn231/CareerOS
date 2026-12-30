import { describe, expect, it } from 'vitest';
import { rankOpportunities } from '../../lib/intel/ranking/rank-opportunities';
import { NEXT_ACTIONS, PRIORITIES, type OpportunityInput } from '../../lib/intel/contract';
import type { RelevanceResult } from '../../lib/job-relevance';
import { NOW, opportunities, rankedExample } from '../fixtures/intel';

const rel = (recommendation: RelevanceResult['recommendation']): RelevanceResult => ({
  recommendation, reason: 'fictional', items: [], blockers: [], unknowns: [], scope: 'owner_review_not_independent_verification',
});
const opp = (over: Partial<OpportunityInput> & { id: string }): OpportunityInput => ({
  job: { source: null, jobId: null, url: null, title: 'Role' }, stage: 'saved', appliedAt: null,
  followUpsDue: 0, contactCount: 0, relevance: null, resumeChosen: false, ...over,
});
const one = (o: OpportunityInput) => rankOpportunities([o], NOW)[0];

describe('rankOpportunities', () => {
  it('orders the fixture the way the UI example expects', () => {
    const r = rankOpportunities(opportunities, NOW);
    expect(r.map(x => [x.id, x.rank, x.priority, x.nextAction])).toEqual(rankedExample.map(x => [x.id, x.rank, x.priority, x.nextAction]));
  });

  it('ranks contiguously from 1 and uses only the contract vocabulary', () => {
    const r = rankOpportunities(opportunities, NOW);
    expect(r.map(x => x.rank)).toEqual([1, 2, 3]);
    for (const x of r) { expect(PRIORITIES).toContain(x.priority); expect(NEXT_ACTIONS).toContain(x.nextAction); }
  });

  it('is deterministic and ignores input order', () => {
    const a = rankOpportunities(opportunities, NOW);
    const b = rankOpportunities([...opportunities].reverse(), NOW);
    expect(b).toEqual(a);
  });

  it('breaks ties by id', () => {
    const r = rankOpportunities([opp({ id: 'b' }), opp({ id: 'a' })], NOW);
    expect(r.map(x => x.id)).toEqual(['a', 'b']);
  });

  it('does not mutate its input', () => {
    const copy = structuredClone(opportunities);
    rankOpportunities(opportunities, NOW);
    expect(opportunities).toEqual(copy);
  });

  it('treats an unreviewed fit as unknown with low confidence, never a pass', () => {
    const x = one(opp({ id: 'a' }));
    expect(x.blockers.map(b => b.code)).toContain('fit_unreviewed');
    expect(x.confidence).toBe('low');
    expect(x.nextAction).toBe('review_fit');
  });

  it('holds a role the owner review says to skip', () => {
    const x = one(opp({ id: 'a', relevance: rel('Skip'), stage: 'applied' }));
    expect(x.priority).toBe('hold');
    expect(x.reasons.map(r => r.code)).toContain('fit_skip');
  });

  it('holds closed applications and closes them', () => {
    for (const stage of ['rejected', 'withdrawn'] as const) {
      const x = one(opp({ id: 'a', stage, followUpsDue: 5, relevance: rel('Prioritize') }));
      expect([x.priority, x.nextAction]).toEqual(['hold', 'close']);
    }
  });

  it('ranks a prioritized interview above a stretch application', () => {
    const r = rankOpportunities([
      opp({ id: 'a', stage: 'applied', relevance: rel('Stretch'), resumeChosen: true, contactCount: 1 }),
      opp({ id: 'b', stage: 'interview', relevance: rel('Prioritize'), resumeChosen: true }),
    ], NOW);
    expect(r[0].id).toBe('b');
    expect(r[0].priority).toBe('now');
  });

  it('surfaces due follow-ups and caps their weight', () => {
    const base = { id: 'a', stage: 'applied' as const, contactCount: 1, relevance: rel('Stretch') };
    const three = one(opp({ ...base, followUpsDue: 3 }));
    const fifty = one(opp({ ...base, followUpsDue: 50 }));
    expect(fifty.nextAction).toBe('follow_up');
    expect([fifty.priority, fifty.reasons.length]).toEqual([three.priority, three.reasons.length]);
    expect(rankOpportunities([opp({ ...base, id: 'z', followUpsDue: 50 }), opp({ ...base, id: 'a', followUpsDue: 3 })], NOW).map(r => r.id)).toEqual(['a', 'z']);
  });

  it('flags a saved job with no résumé chosen', () => {
    const x = one(opp({ id: 'a', relevance: rel('Prioritize') }));
    expect(x.blockers.map(b => b.code)).toContain('no_resume');
  });

  it('suggests following up after a long wait and networking when there is no contact', () => {
    const waiting = one(opp({ id: 'a', stage: 'applied', appliedAt: '2026-12-01T10:00:00Z', contactCount: 1, relevance: rel('Prioritize') }));
    expect(waiting.nextAction).toBe('follow_up');
    const lonely = one(opp({ id: 'b', stage: 'applied', appliedAt: '2026-12-29T10:00:00Z', contactCount: 0, relevance: rel('Prioritize') }));
    expect(lonely.nextAction).toBe('network');
  });

  it('does not trust a future or unparseable applied date', () => {
    for (const appliedAt of ['2027-06-01T10:00:00Z', 'last week', '2026-02-31T10:00:00Z']) {
      const x = one(opp({ id: 'a', stage: 'applied', appliedAt, contactCount: 1, relevance: rel('Prioritize') }));
      expect(x.blockers.map(b => b.code)).toContain('applied_date_unusable');
      expect(x.nextAction).toBe('wait');
    }
  });

  it('puts invalid and duplicate inputs last on hold with a block finding, without throwing', () => {
    const r = rankOpportunities([
      opp({ id: 'good', stage: 'interview', relevance: rel('Prioritize'), resumeChosen: true }),
      opp({ id: 'good' }),
      { ...opp({ id: 'bad-stage' }), stage: 'dreaming' as never },
      { ...opp({ id: 'bad-count' }), followUpsDue: -1 },
      { ...opp({ id: 'frac' }), contactCount: 1.5 },
      { id: '' } as never,
      null as never,
    ], NOW);
    expect(r[0].id).toBe('good');
    expect(r.slice(1).every(x => x.priority === 'hold' && x.blockers.some(b => b.severity === 'block'))).toBe(true);
    expect(r.map(x => x.rank)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(r.filter(x => x.id === 'good').map(x => x.blockers[0]?.code)).toEqual([undefined, 'duplicate_id']);
  });

  it('holds everything when the clock input is invalid, and tolerates a non-list', () => {
    expect(rankOpportunities(opportunities, 'now').every(x => x.priority === 'hold' && x.blockers[0].code === 'invalid_now')).toBe(true);
    expect(rankOpportunities(undefined as never, NOW)).toEqual([]);
  });

  it('ignores a malformed relevance recommendation rather than rewarding it', () => {
    const x = one(opp({ id: 'a', stage: 'applied', contactCount: 1, relevance: { ...rel('Prioritize'), recommendation: 'Great' as never } }));
    expect(x.blockers.map(b => b.code)).toContain('fit_unknown');
    expect(x.confidence).toBe('low');
  });

  it('gives every blocking or reasoning finding an evidence ref', () => {
    for (const x of rankOpportunities(opportunities, NOW)) for (const f of [...x.reasons, ...x.blockers]) expect(f.evidence.length).toBeGreaterThan(0);
  });
});
