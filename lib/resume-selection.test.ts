import { describe, expect, it } from 'vitest';
import { selectResume, type ResumeCandidate } from './resume-selection';

const lib: ResumeCandidate[] = [
  { id: 'r1', label: 'RT-Support', version: 'v2', tags: ['help desk', 'ticketing', 'windows', 'customer support'] },
  { id: 'r2', label: 'RT-Systems-QA', version: 'v1', tags: ['qa', 'testing', 'sql', 'systems analysis'] },
  { id: 'r3', label: 'RT-Data', version: 'v2', tags: ['sql', 'data quality', 'excel'] },
];

describe('résumé selection', () => {
  it('picks the version whose tags match the posting and records matched and missing terms', () => {
    const d = selectResume({ title: 'Help Desk Analyst', description: 'Ticketing, Windows and customer support. Kubernetes a plus.' }, lib);
    expect(d.outcome).toBe('selected');
    expect(d.chosen?.label).toBe('RT-Support');
    expect(d.matched).toEqual(expect.arrayContaining(['ticketing', 'windows']));
    expect(d.missing).toContain('kubernetes');
    expect(d.reason).toMatch(/RT-Support v2 matched/);
  });
  it('sends a tie to the owner instead of guessing', () => {
    const d = selectResume({ title: 'Analyst', description: 'SQL reporting' }, lib);
    expect(d.outcome).toBe('needs_review');
    expect(d.reason).toMatch(/match equally/);
  });
  it('reports no match when nothing overlaps, and for an empty library', () => {
    expect(selectResume({ title: 'Welder', description: 'Fabrication' }, lib).outcome).toBe('no_match');
    const e = selectResume({ title: 'Anything', description: 'x' }, []);
    expect(e.outcome).toBe('no_match');
    expect(e.reason).toMatch(/empty/);
  });
  it('is deterministic and never invents terms the résumé lacks', () => {
    const p = { title: 'QA Analyst', description: 'testing and sql' };
    expect(selectResume(p, lib)).toEqual(selectResume(p, [...lib].reverse()));
    expect(selectResume(p, lib).matched.every(t => ['qa', 'testing', 'sql'].includes(t))).toBe(true);
  });
});
