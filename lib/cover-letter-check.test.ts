import { expect, it } from 'vitest';
import { checkCoverLetter } from './cover-letter-check';

const facts = { statements: ['I resolved help desk tickets during a campus IT internship'], tools: ['sql', 'excel'], credentials: ['security+'] };
const check = (t: string, others: string[] = []) => checkCoverLetter(t, 'Harbor County IT', facts, others);

it('passes a letter whose claims match known facts', () => {
  expect(check('I resolved help desk tickets during a campus IT internship. I hold Security+. I am hands-on with SQL.')).toEqual([]);
});
it('flags invented years, percentages and unknown credentials or tools', () => {
  const f = check('I have 8 years of experience. I cut errors by 40%. I am AWS certified. I am an expert in Kubernetes.');
  expect(f.map(x => x.problem)).toEqual(['unsupported_claim', 'unsupported_claim', 'unsupported_claim', 'unsupported_claim']);
  expect(f[3].detail).toMatch(/kubernetes/i);
});
it('flags a different employer name and unfilled placeholders', () => {
  const f = check('I would love to join Meridian Biologics.\nDear [Hiring Manager],', ['Meridian Biologics']);
  expect(f.map(x => x.problem).sort()).toEqual(['placeholder', 'wrong_employer']);
});
it('does not flag the correct employer', () => {
  expect(check('I am excited to join Harbor County IT.', ['Harbor County IT'])).toEqual([]);
});

it('does not let a substring support a new number or mistake punctuation for part of a tool', () => {
  expect(check('I resolved help desk tickets during a campus IT internship for 18 years.')).toHaveLength(1);
  expect(check('I am proficient with SQL. I am hands-on with Excel.')).toEqual([]);
  expect(check('I am hands-on with C++.')).toHaveLength(1);
  expect(check('I enjoy working with teams.', ['Tea'])).toEqual([]);
  expect(check('I like Harbor County IT.', ['Harbor'])).toEqual([]);
});
