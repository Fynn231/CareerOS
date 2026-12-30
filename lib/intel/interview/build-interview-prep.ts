/**
 * Interview preparation outline (pure, offline, deterministic). Maps each posting requirement to the owner's confirmed facts
 * and produces practice questions, honest-gap prompts, questions to ask the interviewer, and a list of things only the owner can
 * confirm. It never writes an answer, never invents a story, number or credential, and never fetches anything. A requirement
 * with no overlapping confirmed fact is a GAP: the prompt asks the owner to say honestly what is and is not demonstrated.
 *
 * Fact matching is word overlap, so a match means "this fact may be relevant", not "this proves the requirement". The owner
 * decides. Output is template text built from the inputs; it is advisory and never authorizes anything.
 */
import { STAGES } from '../../../domain/types';
import {
  ISO_INSTANT,
  type Evidence, type InterviewPrepInput, type InterviewPrepOutline, type InterviewQuestion, type IntelFinding, type PrepFact, type PrepRequirement, type RequirementCoverage,
} from '../contract';

const MAX_REQUIREMENTS = 30;
const MAX_FACTS = 200;
const STOP = new Set('about above after again also been before being could does each from have into just like more most much must only other over said same should some such than that their them then there these they this those very what when where which while with would your you and for are but not the was were will our out too its has had how why who able strong ability experience years year work working role team teams skills skill knowledge preferred required'.split(' '));
const stem = (w: string): string => (w.length > 5 ? w.replace(/(?:ing|ed|es|s)$/, '') : w);
const terms = (s: string): string[] => [...new Set((s.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []).filter(w => w.length >= 4 && !STOP.has(w)).map(stem))];
const clip = (s: string, n = 140): string => (s.length > n ? s.slice(0, n - 3) + '...' : s);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

const note = (code: string, severity: IntelFinding['severity'], message: string, evidence: Evidence[]): IntelFinding => ({ code, severity, message, evidence });
const empty = (findings: IntelFinding[]): InterviewPrepOutline => ({ basis: 'deterministic_templates', coverage: [], questions: [], askThem: [], toConfirm: [], findings });

const STAGE_CONFIRM: Record<string, string[]> = {
  screening: ['Confirm the call length, who will join, and whether it is a phone or video screen.', 'Confirm how the recruiter describes the next step.'],
  interview: ['Confirm the interview format, the interviewers\' names and roles from the invitation, and whether a task or presentation is expected.', 'Confirm the schedule and time zone in the invitation.'],
  offer: ['Confirm the offer terms in writing before deciding, including pay, start date and any conditions.'],
};

export function buildInterviewPrep(input: InterviewPrepInput): InterviewPrepOutline {
  const bad = (m: string) => empty([note('invalid_input', 'block', m, [{ ref: 'input' }])]);
  const i = input as Partial<InterviewPrepInput> | null | undefined;
  if (!i || !isText(i.employer, 200) || !isText(i.role, 200)) return bad('Employer and role must be non-empty text.');
  if (typeof i.stage !== 'string' || !(STAGES as readonly string[]).includes(i.stage)) return bad('The stage is not recognized.');
  if (typeof i.now !== 'string' || !ISO_INSTANT.test(i.now) || !Number.isFinite(Date.parse(i.now))) return bad('now must be an ISO 8601 UTC instant.');
  if (!Array.isArray(i.requirements) || !Array.isArray(i.facts)) return bad('Requirements and facts must be lists.');
  if (i.requirements.length > MAX_REQUIREMENTS || i.facts.length > MAX_FACTS) return bad('Too many requirements or facts to review at once.');
  const reqs = i.requirements as PrepRequirement[];
  const facts = i.facts as PrepFact[];
  const idsOk = (list: { id: string }[]) => list.every(x => typeof x?.id === 'string' && ID.test(x.id)) && new Set(list.map(x => x.id)).size === list.length;
  if (!idsOk(reqs) || !idsOk(facts)) return bad('Requirement and fact ids must be unique and well formed.');
  if (!reqs.every(r => isText(r.text, 1000) && (r.category === 'mandatory' || r.category === 'preferred'))) return bad('Each requirement needs text and a category.');
  if (!facts.every(f => isText(f.statement, 1000))) return bad('Each fact needs a statement.');

  const { employer, role, stage } = i as InterviewPrepInput;
  const factTerms = facts.map(f => ({ f, t: new Set(terms(f.statement)) }));
  const ordered = [...reqs].sort((a, b) => (a.category === b.category ? 0 : a.category === 'mandatory' ? -1 : 1));

  const coverage: RequirementCoverage[] = [];
  const questions: InterviewQuestion[] = [];
  const askThem: InterviewPrepOutline['askThem'] = [];
  for (const r of ordered) {
    const rt = terms(r.text);
    const need = Math.min(2, rt.length);
    const hits = need === 0 ? [] : factTerms.filter(x => rt.filter(t => x.t.has(t)).length >= need).map(x => x.f.id);
    const gap = hits.length === 0;
    coverage.push({ requirementId: r.id, status: gap ? 'gap' : 'evidenced', factIds: hits });
    const asks = r.category === 'mandatory' ? 'requires' : 'prefers';
    questions.push(gap
      ? { id: `q:${r.id}`, requirementId: r.id, factIds: [], kind: 'gap', prompt: `The posting ${asks}: "${clip(r.text)}". None of your confirmed facts clearly covers this. How will you say honestly what you have and have not done, and what you have done that is closest?` }
      : { id: `q:${r.id}`, requirementId: r.id, factIds: hits, kind: 'evidence', prompt: `The posting ${asks}: "${clip(r.text)}". What is your strongest real example, and what changed because of it?` });
    if (!gap && askThem.length < 3) askThem.push({ id: `a:${r.id}`, requirementId: r.id, prompt: `How does the team measure success in "${clip(r.text, 80)}" in the first few months?` });
  }
  const generic = [
    `What does a strong first 90 days look like for the ${role} role at ${employer}?`,
    'What would you most like the person in this role to learn or fix first?',
    'What are the next steps and timeline from here?',
  ];
  generic.forEach((prompt, n) => askThem.push({ id: `a:g${n + 1}`, requirementId: null, prompt }));

  const toConfirm = [
    `Confirm each requirement and your chosen examples against the original ${employer} posting. This outline is built only from what you supplied.`,
    ...(STAGE_CONFIRM[stage] ?? []),
    'Check each example is a real event you can describe in your own words. This tool never writes the answer.',
  ];

  const findings: IntelFinding[] = [];
  if (reqs.length === 0) findings.push(note('no_requirements', 'fix', 'No requirements were supplied, so no questions could be built. Save or paste the posting\'s requirements.', [{ ref: 'input' }]));
  if (facts.length === 0) findings.push(note('no_facts', 'fix', 'No confirmed facts were supplied. Every requirement is a gap until you confirm facts.', [{ ref: 'input' }]));
  const gaps = coverage.filter(c => c.status === 'gap');
  if (gaps.length > 0) findings.push(note('gaps', 'note', `${gaps.length} of ${coverage.length} requirement(s) have no overlapping confirmed fact. Prepare honest answers rather than stretching.`, gaps.slice(0, 5).map(g => ({ ref: `req:${g.requirementId}` }))));
  findings.push(note('advisory_only', 'note', 'Matches mean a fact may be relevant, not that it proves a requirement. You decide. Nothing here is sent or submitted.', []));

  return { basis: 'deterministic_templates', coverage, questions, askThem, toConfirm, findings };
}
