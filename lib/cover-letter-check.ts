/**
 * Cover-letter claim checker (pure). Flags sentences that make a checkable claim (a number, a
 * years-of-experience statement, a credential, a named tool) not backed by the owner's known facts,
 * and sentences that name a different employer than the one applied to. It never rewrites text.
 */
export type KnownFacts = { statements: string[]; tools: string[]; credentials: string[] };
export type Finding = { sentence: string; problem: 'unsupported_claim' | 'wrong_employer' | 'placeholder'; detail: string };

const sentences = (text: string): string[] => text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}+#.%\s]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '');

export function checkCoverLetter(text: string, employer: string, facts: KnownFacts, otherEmployers: string[] = []): Finding[] {
  const out: Finding[] = [];
  const known = new Set(facts.statements.map(norm));
  const target = norm(employer);
  const others = [...new Set(otherEmployers)].map(name => ({ name, key: norm(name) }))
    .filter(o => o.key && o.key !== target);
  const tools = facts.tools.map(norm);
  const creds = facts.credentials.map(norm);
  for (const sentence of sentences(text)) {
    const n = norm(sentence);
    if (/\[[^\]]*\]|\b(?:TODO|TBD|INSERT HERE)\b|\{\{[^}]*\}\}|\bXXX\b|lorem ipsum/i.test(sentence)) {
      out.push({ sentence, problem: 'placeholder', detail: 'Contains an unfilled placeholder.' });
      continue;
    }
    const withoutTarget = target ? (' ' + n + ' ').replaceAll(' ' + target + ' ', ' ') : ' ' + n + ' ';
    const other = others.find(o => withoutTarget.includes(' ' + o.key + ' '))?.name;
    if (other) out.push({ sentence, problem: 'wrong_employer', detail: `Names ${other}, not ${employer}.` });
    const years = n.match(/\b(\d+)\+?\s+years?\b/);
    const percent = sentence.match(/\d+(\.\d+)?\s?%/);
    const backed = known.has(n);
    if ((years || percent) && !backed) {
      out.push({ sentence, problem: 'unsupported_claim', detail: `${years ? years[0] : percent![0]} is not in your known facts.` });
    }
    const number = withoutTarget.match(/(?:^|\s)(\d+(?:[.,]\d+)?\+?)(?=\s|$)/);
    if (!years && !percent && number && !backed) {
      out.push({ sentence, problem: 'unsupported_claim', detail: number[1] + ' needs an exact confirmed statement.' });
    }
    const certLike = n.match(/\b(certified|certification|certificate|degree|licensed)\b/);
    if (certLike && !creds.some(c => c && (' ' + n + ' ').includes(' ' + c + ' ')) && !backed) {
      out.push({ sentence, problem: 'unsupported_claim', detail: 'Mentions a credential that is not in your confirmed credentials.' });
    }
    const claimsExperience = /\b(experienced|expert|proficient|extensive experience|hands on)\b.*\b(?:in|with)\s+([a-z0-9+#.]+)/.exec(n);
    if (claimsExperience && !tools.includes(claimsExperience[2]) && !backed) {
      out.push({ sentence, problem: 'unsupported_claim', detail: `Claims experience with "${claimsExperience[2]}", which is not in your known tools.` });
    }
  }
  return out;
}
