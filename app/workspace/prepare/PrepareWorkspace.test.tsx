import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';import userEvent from '@testing-library/user-event';
import { PrepareWorkspace } from './PrepareWorkspace';
const m=vi.hoisted(()=>({save:vi.fn(),refresh:vi.fn(),describe:vi.fn()}));vi.mock('./prepared-action',()=>({markPrepared:vi.fn()}));vi.mock('./description-action',()=>({saveJobDescription:m.describe}));vi.mock('../resume-library/actions',()=>({saveResumeSelection:m.save}));vi.mock('next/navigation',()=>({useRouter:()=>({refresh:m.refresh})}));
const app={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',company:'Synthetic Co',role:'Engineer',stage:'saved',posting_url:'https://example.test/job',description:null};
const doc={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',owner_id:'11111111-1111-4111-8111-111111111111',friendly_name:'Engineering',version_label:'v1',original_filename:'synthetic.pdf',mime_type:'application/pdf',size_bytes:100,sha256:'a'.repeat(64),object_path:'unused',created_at:'2026-10-22',skill_tags:[]};
beforeEach(()=>{vi.clearAllMocks();m.save.mockResolvedValue({error:'Synthetic save failure'});});
it('chooses a real job, shows actual current resume and preserves an unsaved selection on error and unchanged refresh',async()=>{
 const user=userEvent.setup();const props={applications:[app],documents:[doc],selections:[],available:true,error:null};const {rerender}=render(<PrepareWorkspace {...props}/>);
 await user.selectOptions(screen.getByLabelText('Saved job'),app.id);expect(screen.getByText('Synthetic Co')).toBeInTheDocument();expect(screen.getByRole('link',{name:'Open saved posting'})).toHaveAttribute('href',app.posting_url);
 await user.selectOptions(screen.getByLabelText('Preparation resume'),doc.id);await user.click(screen.getByRole('button',{name:'Save selection'}));expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic save failure');expect(screen.getByLabelText('Preparation resume')).toHaveValue(doc.id);
 rerender(<PrepareWorkspace {...props}/>);expect(screen.getByLabelText('Preparation resume')).toHaveValue(doc.id);expect(m.refresh).not.toHaveBeenCalled();
 expect(screen.getByRole('link',{name:'Upload a resume'})).toHaveAttribute('href',`/workspace/resume-library?application=${app.id}`);
 expect(screen.getByRole('link',{name:'Review qualification and relevance'})).toHaveAttribute('href',`/workspace/qualification?application=${app.id}`);
});
it('shows stored selection and acknowledges changes without marking applied',async()=>{
 const user=userEvent.setup();m.save.mockResolvedValue({message:'Selection saved; status unchanged.'});render(<PrepareWorkspace applications={[app]} documents={[doc]} selections={[{application_id:app.id,resume_document_id:doc.id}]} initialApplication={app.id} available error={null}/>);
 expect(screen.getByLabelText('Preparation resume')).toHaveValue(doc.id);expect(screen.getByText(/not proof of the file/)).toBeInTheDocument();await user.click(screen.getByRole('button',{name:'Save selection'}));expect(await screen.findByRole('status')).toHaveTextContent('Selection saved; status unchanged.');expect(m.refresh).toHaveBeenCalled();
});
it('fails closed when dependent queries fail',()=>{
 render(<PrepareWorkspace applications={[]} documents={null} selections={[]} available={false} error="Migration unavailable"/>);expect(screen.getByRole('alert')).toHaveTextContent('Migration unavailable');expect(screen.queryByLabelText('Saved job')).not.toBeInTheDocument();
});
it('suggests a version from the saved description and tags without saving it',async()=>{
 const user=userEvent.setup();
 const tagged={...doc,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',friendly_name:'Support',skill_tags:['help desk','Active Directory','ticketing']};
 const job={...app,role:'Help Desk Analyst',description:'Tier 1 help desk, ticketing and Active Directory resets.'};
 render(<PrepareWorkspace applications={[job]} documents={[doc,tagged]} selections={[]} initialApplication={job.id} available error={null}/>);
 expect(screen.getByLabelText('Résumé suggestion')).toHaveTextContent('Support v1 matched');
 await user.click(screen.getByRole('button',{name:'Use Support — v1'}));
 expect(screen.getByLabelText('Preparation resume')).toHaveValue(tagged.id);
 expect(m.save).not.toHaveBeenCalled();
});
it('asks for a description before suggesting, and saves it through the action',async()=>{
 const user=userEvent.setup();m.describe.mockResolvedValue({message:'Description saved. Application status unchanged.'});
 render(<PrepareWorkspace applications={[app]} documents={[doc]} selections={[]} initialApplication={app.id} available error={null}/>);
 expect(screen.getByText(/Save the job description to get a résumé suggestion/)).toBeInTheDocument();
 await user.type(screen.getByLabelText(/Job description/),'SQL reporting');
 await user.click(screen.getByRole('button',{name:'Save description'}));
 expect(m.describe).toHaveBeenCalledTimes(1);
 const sent=m.describe.mock.calls[0][0] as FormData;expect(sent.get('applicationId')).toBe(app.id);expect(sent.get('description')).toBe('SQL reporting');
 expect(await screen.findByText('Description saved. Application status unchanged.')).toBeInTheDocument();
});

it('offers Mark ready only until it is recorded for the saved résumé, and says when it is stale',()=>{
 const sel=[{application_id:app.id,resume_document_id:doc.id}];
 const base={applications:[app],documents:[doc],selections:sel,initialApplication:app.id,available:true,error:null};
 const {rerender}=render(<PrepareWorkspace {...base}/>);
 expect(screen.getByRole('button',{name:'Mark ready to submit'})).toBeInTheDocument();
 rerender(<PrepareWorkspace {...base} prepared={{[app.id]:doc.id}}/>);
 expect(screen.getByRole('status')).toHaveTextContent('Marked ready with this résumé.');
 expect(screen.queryByRole('button',{name:/Mark ready/})).not.toBeInTheDocument();
 rerender(<PrepareWorkspace {...base} prepared={{[app.id]:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'}}/>);
 expect(screen.getByRole('status')).toHaveTextContent('not the one saved now');
 expect(screen.getByRole('button',{name:'Mark ready with this résumé'})).toBeInTheDocument();
});

it('keeps outstanding attestations blocked and resets review across job changes', async () => {
 const user=userEvent.setup();
 const other={...app,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',company:'Delta'};
 render(<PrepareWorkspace applications={[app,other]} documents={[doc]} selections={[app,other].map(a=>({application_id:a.id,resume_document_id:doc.id}))} initialApplication={app.id} available error={null}/>);
 const ready=()=>screen.getByRole('button',{name:'Mark ready to submit'});
 await user.selectOptions(screen.getByLabelText('Required questions'),'reviewed');
 await user.selectOptions(screen.getByLabelText('Legal attestations'),'waiting');
 expect(ready()).toHaveAttribute('aria-disabled','true');
 await user.click(ready());
 const {markPrepared}=await import('./prepared-action');
 expect(markPrepared).not.toHaveBeenCalled();
 await user.selectOptions(screen.getByLabelText('Legal attestations'),'personally-completed');
 expect(ready()).toHaveAttribute('aria-disabled','false');
 await user.selectOptions(screen.getByLabelText('Saved job'),other.id);
 expect(ready()).toHaveAttribute('aria-disabled','true');
 expect(screen.getByLabelText('Legal attestations')).toHaveValue('');
});

it('flags specific pasted sentences without rewriting or saving and clears drafts when switching jobs', async () => {
 const user=userEvent.setup();
 const other={...app,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',company:'Delta'};
 render(<PrepareWorkspace applications={[app,other]} documents={[doc]} selections={[]} initialApplication={app.id} available error={null}/>);
 const draft='I love Delta. I have 10 years of experience.';
 const letter=()=>screen.getByLabelText('Cover letter draft');
 await user.click(letter());
 await user.paste(draft);
 await user.click(screen.getByRole('button',{name:'Check claims'}));
 expect(screen.getByText('Names Delta, not Synthetic Co.')).toBeInTheDocument();
 expect(screen.getByText('I have 10 years of experience.')).toBeInTheDocument();
 expect(letter()).toHaveValue(draft);
 await user.type(letter(),'!');
 expect(screen.queryByText('I love Delta.')).toBeNull();
 expect(m.save).not.toHaveBeenCalled();
 expect(m.describe).not.toHaveBeenCalled();
 await user.selectOptions(screen.getByLabelText('Saved job'),other.id);
 expect(letter()).toHaveValue('');
});

it('restores only the names on a stale review and requires fresh human checks',async()=>{
 const user=userEvent.setup();
 const props={applications:[app],documents:[doc],selections:[{application_id:app.id,resume_document_id:doc.id}],
   initialApplication:app.id,available:true,error:null,prepared:{[app.id]:doc.id},recheck:{[app.id]:['city']}};
 const {rerender}=render(<PrepareWorkspace {...props} history={[{key:'city',revision:2,value:'Bay',category:'field',provenance:'document'}]}/>);
 expect(screen.getByText(/A required fact changed/)).toBeInTheDocument();
 expect(screen.queryByText('Marked ready with this résumé.')).not.toBeInTheDocument();
 expect(screen.getByLabelText(/Required fact names/)).toHaveValue('city');
 const repeat=()=>screen.getByRole('button',{name:'Mark ready with this résumé'});
 await user.selectOptions(screen.getByLabelText('Required questions'),'reviewed');
 await user.selectOptions(screen.getByLabelText('Legal attestations'),'none');
 expect(repeat()).toHaveAttribute('aria-disabled','true');
 rerender(<PrepareWorkspace {...props} history={[{key:'city',revision:3,value:'Bay',category:'field',provenance:'owner_confirmed'}]}/>);
 expect(screen.getByLabelText('Required questions')).toHaveValue('');
 expect(screen.getByLabelText('Legal attestations')).toHaveValue('');
 expect(repeat()).toHaveAttribute('aria-disabled','true');
 await user.selectOptions(screen.getByLabelText('Required questions'),'reviewed');
 await user.selectOptions(screen.getByLabelText('Legal attestations'),'none');
 expect(repeat()).toHaveAttribute('aria-disabled','false');
});
