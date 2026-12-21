import { checkCoverLetter, type KnownFacts } from './cover-letter-check';

type Input = {
  text:string; employer:string; role:string; posting:string; resume:string;
  known:KnownFacts; otherEmployers:string[];
};
const words=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}+#]+/gu)??[];
const normalize=(s:string)=>words(s).join(' ');
const generic=new Set(words('this that your with team role work opportunity company impact required skills support looking seeking must experience have will their from about responsible ability excellent growth mission join'));
const lines=(text:string)=>text.split(/(?<=[.!?])\s+|\n/).map(normalize).filter(Boolean);

export function letterQuality({text,employer,role,posting,resume,known,otherEmployers}:Input) {
  const claims=checkCoverLetter(text,employer,known,otherEmployers);
  const body=text.replace(/^\s*Dear [^\n]+\n/i,'');
  const terms=new Set(words(body));
  const count=words(text).length;
  const target=new Set(words(employer+' '+role));
  const distinctive=[...new Set(words(posting))].filter(w=>w.length>=4 && !generic.has(w) && !target.has(w));
  const matched=distinctive.filter(w=>terms.has(w));
  const roleTerms=words(role).filter(w=>w.length>=3 && terms.has(w));
  const specific=!!normalize(employer) && (' '+normalize(body)+' ').includes(' '+normalize(employer)+' ') && matched.length>=2;
  const swap=!posting.trim()?'unknown':specific?'detail':'generic';
  const sentences=new Set(lines(text));
  const overlap=[...new Set(lines(resume))].filter(s=>words(s).length>=6 && sentences.has(s));
  const supported=known.statements.filter(s=>sentences.has(normalize(s)));
  const tone=/\b(?:unparalleled|world.class|rockstar|ninja|dynamic team|perfect fit|dream company|esteemed organization|to whom it may concern)\b|!!/i.test(text);
  const dash=text.includes('—');
  const length=count<60 || count>500;
  const firstPerson=/\bi(?:[’'](?:m|d|ve|ll))?\b/i.test(text);
  const narrative=/\b(?:when|after|before|while|during|once)\b/i.test(text) &&
    /\b(?:helped|changed|saved|prevented|resolved|reduced|restored|improved|learned)\b/i.test(text);
  const flags = [
    swap==='unknown' && 'Save the posting to compare employer-specific details.',
    swap==='generic' && 'Swap test. Explain why this team and name a concrete detail from the posting.',
    !!overlap.length && 'A sentence repeats the résumé. Tell the story behind the result instead.',
    tone && 'Read this aloud and replace inflated praise with a concrete reason.',
    dash && 'Replace em dashes with natural punctuation.',
    length && 'Check the length. A very short or long letter may need another edit.',
  ].filter((item):item is string=>!!item);
  const dimensions=[
    ['Role fit',20,!!roleTerms.length && matched.length>0,'Connect the story to the work in this role.'],
    ['Evidence',20,supported.length>0,'Include a confirmed statement about work you did.'],
    ['Company specificity',15,specific,'Look for a distinctive detail beyond the company and role names.'],
    ['Voice',15,firstPerson && !tone,'Use a natural first-person voice.'],
    ['Narrative',15,narrative,'Describe a situation and what changed for someone.'],
    ['Mechanics',10,!dash && !length,'Review punctuation and length.'],
    ['Judgment',5,!!resume.trim() && !overlap.length && !tone,'Compare against the résumé and remove boilerplate.'],
  ] as const;
  const rubric=dimensions.map(([label,weight,signal,hint])=>({label,weight,points:signal?weight:0,hint}));
  return {claims,count,swap,matched,overlap,flags,rubric,
    score:claims.length ? null : rubric.reduce((total,row)=>total+row.points,0)};
}
