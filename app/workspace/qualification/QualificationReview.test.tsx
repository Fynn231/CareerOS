import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QualificationReview } from './QualificationReview';
import type { JobSourceText } from '@/lib/job-relevance';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const application={id,company:'Synthetic Company',role:'Junior engineer',posting_url:'https://boards.greenhouse.io/figma/jobs/123',stage:'saved'};
const source:JobSourceText={status:'available',source:'greenhouse:figma',jobId:'123',url:application.posting_url,retrievedAt:new Date().toISOString(),text:'3 years professional experience. TypeScript. US remote. US authorization. Guaranteed base salary USD 80000 annually. Salaried employment.'};
beforeEach(()=>vi.restoreAllMocks());
it('opens the selected real job with blank claims and an honest unsaved, source-only boundary',()=>{
 render(<QualificationReview application={application} source={source}/>);
 expect(screen.getByRole('heading',{name:'Qualification review'})).toBeInTheDocument();expect(screen.getByText('Junior engineer')).toBeInTheDocument();
 expect(screen.getByText(/NOT SAVED/)).toBeInTheDocument();expect(screen.getByRole('link',{name:'Back to this job’s Prepare'})).toHaveAttribute('href',`/workspace/prepare?application=${id}`);
 expect(screen.getAllByLabelText('Your supporting claim').every(input=>(input as HTMLTextAreaElement).value==='')).toBe(true);
 expect(screen.getAllByRole('checkbox').every(input=>!(input as HTMLInputElement).checked)).toBe(true);
});
it('evaluates edited professional years as a hard failure; edits revoke approval, allow recovery, and clear',async()=>{
 const user=userEvent.setup();render(<QualificationReview application={application} source={source}/>);
 await user.click(screen.getByRole('button',{name:'Evaluate review'}));expect(screen.getByRole('heading',{name:'Overall: Unknown'})).toBeInTheDocument();
 const years=within(screen.getByRole('group',{name:'Professional experience'}));
 await user.type(years.getByLabelText('Exact job quote'),'3 years professional experience.');
 await user.type(years.getByLabelText('Your supporting claim'),'One year of professional work; coursework excluded.');
 await user.type(years.getByLabelText('Required professional years'),'3');await user.type(years.getByLabelText('Your non-overlapping professional years'),'1');
 await user.selectOptions(years.getByLabelText('Your comparison'),'met');await user.click(years.getByRole('checkbox'));
 await user.click(screen.getByRole('button',{name:'Evaluate review'}));expect(screen.getByRole('heading',{name:'Overall: Skip'})).toBeInTheDocument();expect(screen.getAllByText(/Owner reports 1 professional years/).length).toBeGreaterThan(0);
 await user.clear(years.getByLabelText('Your non-overlapping professional years'));await user.type(years.getByLabelText('Your non-overlapping professional years'),'4');expect(years.getByRole('checkbox')).not.toBeChecked();expect(screen.queryByRole('heading',{name:'Overall: Skip'})).not.toBeInTheDocument();
 await user.click(years.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Evaluate review'}));expect(screen.getByRole('heading',{name:'Overall: Unknown'})).toBeInTheDocument();
 await user.click(screen.getByRole('button',{name:'Clear local review'}));expect(years.getByLabelText('Your supporting claim')).toHaveValue('');expect(screen.queryByRole('heading',{name:'Overall: Unknown'})).not.toBeInTheDocument();
});
it('never upgrades manual/unfetched quotes and renders entered markup as inert text without storage or candidate network',async()=>{
 const user=userEvent.setup(), fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);const storage=vi.spyOn(Storage.prototype,'setItem');
 try{
 const {container}=render(<QualificationReview application={application} source={{status:'unavailable',reason:'Public text unavailable. Reload to retry.'}}/>);
 const skills=within(screen.getByRole('group',{name:'Skills'}));await user.type(skills.getByLabelText('Exact job quote'),'<img src="https://evil.test/track">');await user.type(skills.getByLabelText('Your supporting claim'),'<script>alert("candidate")</script>');await user.selectOptions(skills.getByLabelText('Your comparison'),'met');await user.click(skills.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Evaluate review'}));
 expect(screen.getByRole('heading',{name:'Overall: Unknown'})).toBeInTheDocument();expect(container.querySelector('img,script,iframe')).toBeNull();expect(screen.getByText('<script>alert("candidate")</script>',{selector:'p'})).toBeInTheDocument();expect(screen.getByText('Public text unavailable. Reload to retry.')).toBeInTheDocument();expect(storage).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
 }finally{vi.unstubAllGlobals();}
});
it('adds and removes preferred requirements without weakening the hard dimensions',async()=>{
 const user=userEvent.setup();render(<QualificationReview application={application} source={source}/>);await user.click(screen.getByRole('button',{name:'Add preferred skill'}));
 const preferred=within(screen.getByRole('group',{name:'Preferred skill 1'}));await user.type(preferred.getByLabelText('Requirement'),'TypeScript');await user.click(preferred.getByRole('button',{name:'Remove preferred skill'}));expect(screen.queryByRole('group',{name:'Preferred skill 1'})).not.toBeInTheDocument();expect(screen.getByRole('group',{name:'Professional experience'})).toBeInTheDocument();
});
it('supports the complete owner-reviewed path, preferred Stretch and fresh-mount loss of local facts',async()=>{
 const user=userEvent.setup();const {unmount}=render(<QualificationReview application={application} source={source}/>);
 const quotes:Record<string,string>={'Career track':'TypeScript.','Professional experience':'3 years professional experience.','Location':'US remote.','Work authorization':'US authorization.','Guaranteed pay':'Guaranteed base salary USD 80000 annually.','Employment terms':'Salaried employment.','Skills':'TypeScript.'};
 for(const [name,quote] of Object.entries(quotes)){
  const group=within(screen.getByRole('group',{name}));
  await user.type(group.getByLabelText('Exact job quote'),quote);
  await user.type(group.getByLabelText('Your supporting claim'),'Synthetic owner fact personally reviewed for '+name);
  if(name==='Professional experience'){await user.type(group.getByLabelText('Required professional years'),'3');await user.type(group.getByLabelText('Your non-overlapping professional years'),'4');}
  if(name==='Guaranteed pay'){
   await user.selectOptions(group.getByLabelText('Job pay basis'),'guaranteed');await user.type(group.getByLabelText('Cited guaranteed minimum'),'80000');await user.type(group.getByLabelText('Your minimum pay expectation'),'70000');await user.type(group.getByLabelText('Job pay currency (3-letter code)'),'USD');await user.type(group.getByLabelText('Your expectation currency (3-letter code)'),'USD');await user.selectOptions(group.getByLabelText('Job pay period'),'annual');await user.selectOptions(group.getByLabelText('Your expectation period'),'annual');
  }
  if(name==='Employment terms')await user.selectOptions(group.getByLabelText('Cited employment arrangement'),'salaried');
  await user.selectOptions(group.getByLabelText('Your comparison'),'met');await user.click(group.getByRole('checkbox'));
 }
 await user.click(screen.getByRole('button',{name:'Evaluate review'}));expect(screen.getByRole('heading',{name:'Overall: Prioritize'})).toBeInTheDocument();expect(screen.getAllByRole('link',{name:'Cited job 123'})).toHaveLength(7);
 await user.click(screen.getByRole('button',{name:'Add preferred skill'}));const preferred=within(screen.getByRole('group',{name:'Preferred skill 1'}));await user.type(preferred.getByLabelText('Requirement'),'Preferred portfolio');await user.click(screen.getByRole('button',{name:'Evaluate review'}));expect(screen.getByRole('heading',{name:'Overall: Stretch'})).toBeInTheDocument();
 const skills=within(screen.getByRole('group',{name:'Skills'}));await user.selectOptions(skills.getByLabelText('Claim provenance'),'ai_inference');await user.click(skills.getByRole('checkbox'));await user.click(screen.getByRole('button',{name:'Evaluate review'}));expect(screen.getByRole('heading',{name:'Overall: Unknown'})).toBeInTheDocument();
 unmount();render(<QualificationReview application={application} source={source}/>);expect(screen.getAllByLabelText('Your supporting claim').every(input=>(input as HTMLTextAreaElement).value==='')).toBe(true);expect(screen.queryByRole('heading',{name:/Overall:/})).not.toBeInTheDocument();
},60000);
it('renders even supplied source markup as inert text, and permits no form transmission fields',()=>{
 const {container}=render(<QualificationReview application={application} source={{...source,text:'<img src="https://evil.test"> <script>bad()</script>'}}/>);
 expect(container.querySelector('img,script,iframe')).toBeNull();expect(screen.getAllByText('<img src="https://evil.test"> <script>bad()</script>').map(node=>node.tagName)).toEqual(['P','BLOCKQUOTE']);expect(container.querySelector('form [name]')).toBeNull();expect(container.querySelector('form')).not.toHaveAttribute('action');
});

it('cites saved text without granting approval or treating it as fresh employer evidence',async()=>{
 const user=userEvent.setup();
 render(<QualificationReview application={{...application,posting_url:null,description:'Required: SQL. Explain reports to shift leads.'}}
   source={{status:'unsupported',reason:'Manual'}}/>);
 expect(screen.getByText('Posting age unknown')).toBeVisible();
 await user.type(screen.getByLabelText('Filter passages'),'SQL');
 expect(screen.queryByText('Use passage 2')).toBeNull();
 await user.click(screen.getByText('Use passage 1'));
 const skills=within(screen.getByRole('group',{name:'Skills'}));
 expect(skills.getByLabelText('Exact job quote')).toHaveValue('Required: SQL.');
 expect(skills.getByRole('checkbox')).not.toBeChecked();
 expect(screen.getByText('Use passage 1')).toBeDisabled();
 await user.type(skills.getByLabelText('Your supporting claim'),'I use SQL.');
 await user.selectOptions(skills.getByLabelText('Your comparison'),'met');
 await user.click(skills.getByRole('checkbox'));
 await user.click(screen.getByText('Evaluate review'));
 expect(screen.getByText('Overall: Unknown')).toBeVisible();
 expect(screen.getByText('Saved description · unverified · Passage 1')).toBeVisible();
 expect(screen.getByText('Skills: Unknown')).toBeVisible();
});

it('links a matching source passage to the reviewed skill and clears approval when edited',async()=>{
 const user=userEvent.setup();
 render(<QualificationReview application={application} source={source}/>);
 await user.click(screen.getByText('Use passage 2'));
 const skill=within(screen.getByRole('group',{name:'Skills'}));
 await user.type(skill.getByLabelText('Your supporting claim'),'I write TypeScript.');
 await user.selectOptions(skill.getByLabelText('Your comparison'),'met');
 await user.click(skill.getByRole('checkbox'));
 await user.click(screen.getByText('Evaluate review'));
 expect(screen.getByText('Skills: Met')).toBeVisible();
 expect(screen.getByText('Employer text · Passage 2')).toBeVisible();
 await user.clear(skill.getByLabelText('Exact job quote'));
 expect(skill.getByRole('checkbox')).not.toBeChecked();
 expect(screen.queryByText('Skills: Met')).toBeNull();
});
