/**
 * Five-axis writing score (pure, offline, ADVISORY). Built on the existing deterministic checks in lib/letter-quality.ts and
 * lib/cover-letter-check.ts and independent of the seven-dimension review those produce.
 *
 * Honest limits: code can find defects and credit measurable signals, but cannot judge whether a letter is good. So each axis has
 * a ceiling below 2.0 (WRITING_AXIS_CEILING, 9.2 in total) and the result says `basis: 'deterministic_signals_only'`. A 9 or 10 for
 * gate 3 needs a human reviewer. Integrity is a separate hard gate: unsupported claims, a wrong employer or a placeholder produce
 * `block` findings with evidence regardless of the axis scores. Nothing here authorizes sending.
 *
 * Swap tests (rubric): company swap = still specific with the employer name removed; candidate swap = rests on this owner's
 * confirmed facts; cut-a-sentence = no sentence is filler. A name-swap letter gets specificity capped at 1.4.
 */
import { checkCoverLetter } from '../../cover-letter-check';
import { letterQuality } from '../../letter-quality';
import {
  ISO_INSTANT, WRITING_AXES, WRITING_AXIS_CEILING,
  type Evidence, type IntelFinding, type WritingAxis, type WritingInput, type WritingScore,
} from '../contract';

const MAX_TEXT = 20_000;
const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? [];
const sentencesOf = (text: string): string[] => text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
const floor1 = (x: number): number => Math.floor((Math.max(0, x) + 1e-9) * 10) / 10;
const clip = (s: string): string => (s.length > 160 ? s.slice(0, 157) + '...' : s);

const TONE = /\b(?:unparalleled|world.class|rockstar|ninja|dynamic team|perfect fit|dream company|esteemed organization|to whom it may concern)\b|!!/i;
const FORMULAIC = /^\s*(?:dear (?:sir|madam|hiring manager)|i am writing to (?:apply|express)|i am (?:excited|thrilled|pleased) to apply)/i;
const FRAME = /^(?:dear|sincerely|best|regards|thank you|thanks|warmly|kind regards|respectfully)\b/i;

const find = (code: string, severity: IntelFinding['severity'], message: string, evidence: Evidence[] = []): IntelFinding => ({ code, severity, message, evidence });

function zero(findings: IntelFinding[]): WritingScore {
  const axes = Object.fromEntries(WRITING_AXES.map(a => [a, { score: 0, evidence: [] as Evidence[] }])) as WritingScore['axes'];
  return { basis: 'deterministic_signals_only', axes, total: 0, swapTests: { company: false, candidate: false, cutSentence: false }, findings };
}

export function scoreWriting(input: WritingInput): WritingScore {
  const i = input as Partial<WritingInput> | null | undefined;
  const bad = (msg: string) => zero([find('invalid_input', 'block', msg, [{ ref: 'input' }])]);
  if (!i || typeof i.text !== 'string' || !i.text.trim()) return bad('The letter text is missing or empty.');
  if (i.text.length > MAX_TEXT) return bad('The letter is too long to review.');
  for (const key of ['employer', 'role', 'posting', 'resume'] as const) if (typeof i[key] !== 'string') return bad(`${key} must be text.`);
  if (typeof i.now !== 'string' || !ISO_INSTANT.test(i.now) || !Number.isFinite(Date.parse(i.now))) return bad('now must be an ISO 8601 UTC instant.');
  if (!i.known || !Array.isArray(i.known.statements) || !Array.isArray(i.known.tools) || !Array.isArray(i.known.credentials) || !Array.isArray(i.otherEmployers)) {
    return bad('Known facts and other employers must be lists.');
  }
  const { text, employer, role, posting, resume, known, otherEmployers } = i as WritingInput;

  const lq = letterQuality({ text, employer, role, posting, resume, known, otherEmployers });
  const claims = checkCoverLetter(text, employer, known, otherEmployers);
  const parts = sentencesOf(text);
  const body = parts.filter(s => !FRAME.test(s));
  const findings: IntelFinding[] = [];

  // Integrity: hard findings with evidence, independent of scores.
  const claimFindings = claims.map(c => find(`claim_${c.problem}`, 'block', c.detail, [{ ref: `copy:letter#${parts.indexOf(c.sentence) + 1}`, excerpt: clip(c.sentence) }]));
  findings.push(...claimFindings);

  const points = (label: string) => lq.rubric.find(r => r.label === label)?.points ?? 0;
  const evidenceBacked = points('Evidence') > 0;
  const narrative = points('Narrative') > 0;
  const roleFit = points('Role fit') > 0;
  const firstPerson = /\bi(?:[’'](?:m|d|ve|ll))?\b/i.test(text);
  const tone = TONE.test(text);
  const formulaic = FORMULAIC.test(text);
  const dash = text.includes('—');
  const badLength = lq.count < 60 || lq.count > 500;
  const overlap = lq.overlap.length;
  const matched = lq.matched.length;

  // Swap tests.
  const company = lq.swap === 'detail';
  const candidate = evidenceBacked && firstPerson;
  const targetWords = new Set(words(employer + ' ' + role));
  const supportedSet = new Set(known.statements.map(s => words(s).join(' ')));
  const filler = body.filter(s => {
    const w = words(s);
    const distinctive = w.some(x => x.length >= 4 && !targetWords.has(x) && lq.matched.includes(x));
    const namesEmployer = !!employer.trim() && words(employer).every(x => w.includes(x));
    return !distinctive && !namesEmployer && !supportedSet.has(w.join(' ')) && w.length >= 3;
  });
  const cutSentence = filler.length === 0 && new Set(body.map(s => words(s).join(' '))).size === body.length;

  const axes = {} as WritingScore['axes'];
  const set = (axis: WritingAxis, raw: number, evidence: Evidence[], deduction?: string) => {
    axes[axis] = { score: floor1(Math.min(raw, WRITING_AXIS_CEILING[axis])), evidence, ...(deduction ? { deduction } : {}) };
  };

  // specificity
  let spec = 2; const specWhy: string[] = [];
  if (!company) { spec = Math.min(spec, 1.4); specWhy.push(lq.swap === 'unknown' ? 'no posting to compare against' : 'reads the same with another company name'); }
  if (matched < 2) { spec -= 0.4; specWhy.push('fewer than two distinctive posting details'); }
  const early = parts.slice(0, 3).join(' ');
  if (employer.trim() && !words(early).join(' ').includes(words(employer).join(' '))) { spec -= 0.3; specWhy.push('employer not named early'); }
  set('specificity', spec, [{ ref: 'job:posting' }, { ref: 'copy:letter' }], specWhy.join('; ') || undefined);

  // proof
  let proof = 1.8; const proofWhy: string[] = [];
  if (!evidenceBacked) { proof = 0.8; proofWhy.push('no owner-confirmed statement appears in the letter'); }
  if (!narrative) { proof -= 0.4; proofWhy.push('no situation-and-change story'); }
  if (claims.some(c => c.problem === 'unsupported_claim')) { proof = Math.min(proof, 0.4); proofWhy.push('contains unsupported claims'); }
  set('proof', proof, [{ ref: 'facts:known' }], proofWhy.join('; ') || undefined);

  // voice
  let voice = 1.6; const voiceWhy: string[] = [];
  if (!firstPerson) { voice -= 0.6; voiceWhy.push('no natural first-person voice'); }
  if (tone) { voice -= 0.8; voiceWhy.push('inflated praise'); }
  if (formulaic) { voice -= 0.4; voiceWhy.push('formulaic opener'); }
  set('voice', voice, [{ ref: 'copy:letter' }], voiceWhy.join('; ') || undefined);

  // causal fit
  let fit = 1.8; const fitWhy: string[] = [];
  if (!roleFit) { fit = 0.8; fitWhy.push('does not connect the story to the role'); }
  else if (matched < 2) { fit -= 0.4; fitWhy.push('few posting details linked to the evidence'); }
  set('causal_fit', fit, [{ ref: 'job:posting' }, { ref: 'facts:known' }], fitWhy.join('; ') || undefined);

  // craft
  let craft = 2; const craftWhy: string[] = [];
  if (dash) { craft -= 0.6; craftWhy.push('em dash'); }
  if (badLength) { craft -= 0.6; craftWhy.push('length outside 60 to 500 words'); }
  if (overlap > 0) { craft -= Math.min(0.9, overlap * 0.3); craftWhy.push('repeats résumé sentences'); }
  if (filler.length > 0) { craft -= Math.min(0.6, filler.length * 0.2); craftWhy.push('filler sentences'); }
  if (claims.some(c => c.problem === 'placeholder')) { craft -= 1; craftWhy.push('unfilled placeholder'); }
  set('craft', craft, [{ ref: 'copy:letter' }], craftWhy.join('; ') || undefined);

  // Advisory findings.
  if (!company) findings.push(find('company_swap', 'fix', lq.swap === 'unknown' ? 'Save the posting so employer-specific detail can be checked.' : 'The letter reads the same with another company name. Add a sourced detail about this team.', [{ ref: 'copy:letter' }]));
  if (!candidate) findings.push(find('candidate_swap', 'fix', 'The letter does not rest on a confirmed fact from this owner.', [{ ref: 'facts:known' }]));
  if (!cutSentence) findings.push(find('cut_sentence', 'fix', `${filler.length || 'Some'} sentence(s) add nothing specific. Cut or sharpen them.`, filler.slice(0, 3).map(s => ({ ref: `copy:letter#${parts.indexOf(s) + 1}`, excerpt: clip(s) }))));
  if (overlap > 0) findings.push(find('resume_repeat', 'fix', 'A sentence repeats the résumé. Tell the story behind the result.', [{ ref: 'copy:letter' }]));
  if (tone) findings.push(find('inflated_tone', 'fix', 'Replace inflated praise with a concrete reason.', [{ ref: 'copy:letter' }]));
  if (formulaic) findings.push(find('formulaic_opener', 'fix', 'Open with something specific to this role.', [{ ref: 'copy:letter#1', excerpt: clip(parts[0] ?? '') }]));
  if (dash) findings.push(find('em_dash', 'fix', 'Replace em dashes with natural punctuation.', [{ ref: 'copy:letter' }]));
  if (badLength) findings.push(find('length', 'fix', 'Check the length. Very short or very long letters usually need another edit.', [{ ref: 'copy:letter' }]));
  if (!narrative) findings.push(find('no_story', 'note', 'No short situation-and-change story was detected.', [{ ref: 'copy:letter' }]));
  findings.push(find('advisory_only', 'note', 'Scores come from deterministic signals and cannot reach 10. A gate 3 reviewer must judge voice and craft.', []));

  const total = floor1(WRITING_AXES.reduce((n, a) => n + axes[a].score, 0));
  return { basis: 'deterministic_signals_only', axes, total, swapTests: { company, candidate, cutSentence }, findings };
}
