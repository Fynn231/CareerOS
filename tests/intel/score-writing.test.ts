import { describe, expect, it } from 'vitest';
import { scoreWriting } from '../../lib/intel/writing/score-writing';
import { WRITING_AXES, WRITING_AXIS_CEILING, type WritingInput } from '../../lib/intel/contract';
import { NOW } from '../fixtures/intel';

const posting = 'Harbor Lantern Labs seeks a Data Analyst to build dashboards that track warehouse delivery delays and help operations leaders reduce late shipments. You will clean messy spreadsheets, write SQL queries, and explain findings to non-technical teams.';
const known = { statements: ['I rebuilt a weekly delivery report so the team could see late shipments by route.'], tools: ['sql'], credentials: [] };
const good = [
  'Dear Harbor Lantern Labs team,',
  'Harbor Lantern Labs caught my attention because the Data Analyst role centers on explaining delivery delays to operations leaders in plain language.',
  'When our weekly report kept arriving late, the late shipments stayed hidden for days.',
  'I rebuilt a weekly delivery report so the team could see late shipments by route.',
  'That changed how the team scheduled drivers, and it taught me to write SQL queries that answer one clear question at a time.',
  'At Harbor Lantern Labs I would bring the same habit to your dashboards, so operations leaders can reduce late shipments before customers notice.',
  'I would value the chance to talk through how I clean messy spreadsheets and explain findings to non-technical teams.',
  'Thank you for your time.',
].join('\n');
const base: WritingInput = { text: good, employer: 'Harbor Lantern Labs', role: 'Data Analyst', posting, resume: 'Data analyst intern. Built dashboards.', known, otherEmployers: ['Northwind Quay'], now: NOW };
const score = (over: Partial<WritingInput> = {}) => scoreWriting({ ...base, ...over });
const codes = (s: ReturnType<typeof scoreWriting>) => s.findings.map(f => f.code);

describe('scoreWriting', () => {
  it('scores a specific, evidence-backed letter highly but never above the deterministic ceiling', () => {
    const s = score();
    expect(s.basis).toBe('deterministic_signals_only');
    expect(s.total).toBeGreaterThanOrEqual(8.5);
    expect(s.total).toBeLessThanOrEqual(9.2);
    for (const a of WRITING_AXES) expect(s.axes[a].score).toBeLessThanOrEqual(WRITING_AXIS_CEILING[a]);
    expect(s.swapTests).toEqual({ company: true, candidate: true, cutSentence: true });
    expect(s.findings.filter(f => f.severity === 'block')).toEqual([]);
    expect(codes(s)).toContain('advisory_only');
  });

  it('keeps the total equal to the sum of the axes', () => {
    const s = score();
    const sum = WRITING_AXES.reduce((n, a) => n + s.axes[a].score, 0);
    expect(Math.abs(sum - s.total)).toBeLessThan(0.1);
  });

  it('fails the company swap and caps specificity at 1.4 when the letter fits any employer', () => {
    const s = score({ text: good.replaceAll('Harbor Lantern Labs', 'Another Company') });
    expect(s.swapTests.company).toBe(false);
    expect(s.axes.specificity.score).toBeLessThanOrEqual(1.4);
    expect(codes(s)).toContain('company_swap');
  });

  it('caps specificity when there is no posting to compare against', () => {
    const s = score({ posting: '' });
    expect(s.axes.specificity.score).toBeLessThanOrEqual(1.4);
    expect(s.axes.specificity.deduction).toMatch(/no posting/);
  });

  it('blocks on an unsupported claim, with evidence, and sinks the proof axis', () => {
    const s = score({ text: good + '\nI have 12 years of experience leading analytics teams.' });
    const b = s.findings.filter(f => f.severity === 'block');
    expect(b.length).toBeGreaterThan(0);
    expect(b.every(f => f.evidence.length > 0 && f.code.startsWith('claim_'))).toBe(true);
    expect(s.axes.proof.score).toBeLessThanOrEqual(0.4);
  });

  it('blocks on a wrong employer name and on a placeholder', () => {
    expect(codes(score({ text: good + '\nI also admire Northwind Quay.' }))).toContain('claim_wrong_employer');
    const p = score({ text: good + '\nMy favorite part was [INSERT HERE].' });
    expect(codes(p)).toContain('claim_placeholder');
  });

  it('marks the candidate swap failing when no confirmed fact is used', () => {
    const s = score({ known: { statements: [], tools: [], credentials: [] } });
    expect(s.swapTests.candidate).toBe(false);
    expect(s.axes.proof.score).toBeLessThanOrEqual(0.8);
  });

  it('marks the cut-a-sentence test failing on filler or repeated sentences', () => {
    const s = score({ text: good + '\nI am a hard worker with many strengths overall.\nI am a hard worker with many strengths overall.' });
    expect(s.swapTests.cutSentence).toBe(false);
    expect(codes(s)).toContain('cut_sentence');
    expect(s.axes.craft.score).toBeLessThan(2);
  });

  it('penalizes inflated, formulaic, dash-filled and résumé-copying writing', () => {
    const s = score({ text: 'To whom it may concern, I am writing to apply. I am a perfect fit for your dynamic team — truly world-class.', resume: 'x' });
    expect(codes(s)).toEqual(expect.arrayContaining(['inflated_tone', 'em_dash', 'length']));
    expect(s.total).toBeLessThan(6);
    const copy = score({ text: good + '\nData analyst intern built dashboards for the operations team at the warehouse.', resume: 'Data analyst intern built dashboards for the operations team at the warehouse.' });
    expect(codes(copy)).toContain('resume_repeat');
  });

  it('is deterministic and does not mutate its input', () => {
    const input = structuredClone(base);
    const a = scoreWriting(input);
    expect(scoreWriting(input)).toEqual(a);
    expect(input).toEqual(base);
  });

  it('returns zeros and a block finding for invalid input without throwing', () => {
    const cases: unknown[] = [null, undefined, {}, { ...base, text: '   ' }, { ...base, text: 'x'.repeat(20_001) }, { ...base, employer: 5 }, { ...base, now: 'today' }, { ...base, known: null }, { ...base, otherEmployers: 'none' }];
    for (const c of cases) {
      const s = scoreWriting(c as WritingInput);
      expect(s.total).toBe(0);
      expect(s.findings[0]).toMatchObject({ code: 'invalid_input', severity: 'block' });
      expect(s.findings[0].evidence.length).toBeGreaterThan(0);
    }
  });

  it('gives every fix or block finding an evidence ref', () => {
    const s = score({ text: good.replaceAll('Harbor Lantern Labs', 'Another Company') + '\nI have 9 years of experience.' });
    for (const f of s.findings) if (f.severity !== 'note') expect(f.evidence.length).toBeGreaterThan(0);
  });
});
