import { describe, expect, it } from 'vitest';
import { buildInterviewPrep } from '../../lib/intel/interview/build-interview-prep';
import type { InterviewPrepInput } from '../../lib/intel/contract';
import { interviewPrepInput as base } from '../fixtures/intel';

const run = (over: Partial<InterviewPrepInput> = {}) => buildInterviewPrep({ ...base, ...over });

describe('buildInterviewPrep', () => {
  it('maps requirements to confirmed facts and marks the rest as gaps', () => {
    const o = run();
    const by = Object.fromEntries(o.coverage.map(c => [c.requirementId, c]));
    expect(by.r1).toEqual({ requirementId: 'r1', status: 'evidenced', factIds: ['f1', 'f2'] });
    expect(by.r2).toEqual({ requirementId: 'r2', status: 'gap', factIds: [] });
    expect(by.r3).toEqual({ requirementId: 'r3', status: 'evidenced', factIds: ['f2'] });
    expect(o.basis).toBe('deterministic_templates');
  });

  it('turns a gap into an honest-gap prompt that offers no answer and cites no fact', () => {
    const q = run().questions.find(x => x.requirementId === 'r2')!;
    expect(q.kind).toBe('gap');
    expect(q.factIds).toEqual([]);
    expect(q.prompt).toMatch(/honestly/);
  });

  it('puts mandatory requirements before preferred ones', () => {
    expect(run().coverage.map(c => c.requirementId)).toEqual(['r1', 'r2', 'r3']);
    const flipped = run({ requirements: [...base.requirements].reverse() });
    expect(flipped.coverage.map(c => c.requirementId)).toEqual(['r2', 'r1', 'r3']);
  });

  it('never writes an answer or invents a fact: every cited fact id exists in the input', () => {
    const o = run();
    const ids = new Set<string>(base.facts.map(f => f.id));
    for (const q of o.questions) for (const id of q.factIds) expect(ids.has(id)).toBe(true);
    const text = JSON.stringify(o);
    expect(text).not.toMatch(/\b\d+ years\b|%|certified/i);
  });

  it('matches by shared words only, so a differently worded but relevant fact is not matched (documented limit)', () => {
    const o = run({ facts: [{ id: 'f9', statement: 'I rebuilt a weekly report so the team could see late shipments.' }] });
    expect(o.coverage.find(c => c.requirementId === 'r1')!.status).toBe('gap');
  });

  it('treats everything as a gap when no confirmed facts exist', () => {
    const o = run({ facts: [] });
    expect(o.coverage.every(c => c.status === 'gap')).toBe(true);
    expect(o.findings.map(f => f.code)).toEqual(expect.arrayContaining(['no_facts', 'gaps']));
  });

  it('builds no questions and says so when there are no requirements', () => {
    const o = run({ requirements: [] });
    expect(o.questions).toEqual([]);
    expect(o.findings.map(f => f.code)).toContain('no_requirements');
    expect(o.askThem.length).toBeGreaterThan(0);
  });

  it('adds stage-specific things only the owner can confirm', () => {
    expect(run({ stage: 'interview' }).toConfirm.join(' ')).toMatch(/interviewers/);
    expect(run({ stage: 'offer' }).toConfirm.join(' ')).toMatch(/in writing/);
    expect(run({ stage: 'saved' }).toConfirm.length).toBe(2);
  });

  it('asks the interviewer role-specific and requirement-linked questions, capped', () => {
    const o = run();
    expect(o.askThem.some(a => a.prompt.includes('Harbor Lantern Labs') && a.prompt.includes('Data Analyst'))).toBe(true);
    expect(o.askThem.filter(a => a.requirementId !== null).length).toBeLessThanOrEqual(3);
  });

  it('is deterministic and does not mutate its input', () => {
    const input = structuredClone(base);
    const a = buildInterviewPrep(input);
    expect(buildInterviewPrep(input)).toEqual(a);
    expect(input).toEqual(base);
  });

  it('rejects malformed input with a block finding and no questions, without throwing', () => {
    const cases: unknown[] = [
      null, undefined, {}, { ...base, employer: ' ' }, { ...base, stage: 'dreaming' }, { ...base, now: 'today' },
      { ...base, requirements: 'x' }, { ...base, facts: null },
      { ...base, requirements: [{ id: 'r1', text: 'a b c d', category: 'mandatory' }, { id: 'r1', text: 'dup', category: 'mandatory' }] },
      { ...base, requirements: [{ id: 'r1', text: 'ok text', category: 'must' }] },
      { ...base, facts: [{ id: 'f 1', statement: 'bad id' }] },
      { ...base, facts: [{ id: 'f1', statement: '' }] },
      { ...base, requirements: Array.from({ length: 31 }, (_, n) => ({ id: `r${n}`, text: 'some text here', category: 'mandatory' })) },
    ];
    for (const c of cases) {
      const o = buildInterviewPrep(c as InterviewPrepInput);
      expect(o.questions).toEqual([]);
      expect(o.findings[0]).toMatchObject({ code: 'invalid_input', severity: 'block' });
      expect(o.findings[0].evidence.length).toBeGreaterThan(0);
    }
  });

  it('gives every fix or block finding evidence', () => {
    for (const o of [run(), run({ facts: [] }), run({ requirements: [] })]) for (const f of o.findings) if (f.severity !== 'note') expect(f.evidence.length).toBeGreaterThan(0);
  });
});
