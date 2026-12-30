import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DiscoverWorkspace } from '@/app/workspace/discover/DiscoverWorkspace';
import { saveDiscoveryAction } from '@/app/workspace/discover/actions';
const refresh=vi.hoisted(()=>vi.fn());
vi.mock('next/navigation',()=>({useRouter:()=>({refresh})}));
vi.mock('@/app/workspace/discover/actions',()=>({saveDiscoveryAction:vi.fn()}));
const job={source:'greenhouse:figma' as const,id:'123',company:'Figma',title:'<img src=x onerror=alert(1)> Engineer',location:'New York',url:'https://boards.greenhouse.io/figma/jobs/123',updatedAt:'2026-10-21T00:00:00Z',publishedAt:null};
const props={source:'greenhouse:figma',sources:[{key:'greenhouse:figma',company:'Figma',provider:'Greenhouse'}],keywords:'',location:'',available:true,feed:{jobs:[job],checkedAt:'2026-10-22T20:00:00Z',partial:false,excluded:0,invalid:0}};
it('renders escaped genuine listing metadata, official links, filter controls and separate explicit save actions',()=>{
 const {container}=render(<DiscoverWorkspace {...props}/>);
 expect(screen.getByRole('heading',{name:job.title})).toBeInTheDocument();expect(container.querySelector('img')).toBeNull();
 expect(screen.getByRole('link',{name:'Open official posting'})).toHaveAttribute('href',job.url);
 expect(screen.getByRole('link',{name:'Open official posting'})).toHaveAttribute('rel','noopener noreferrer');
 expect(screen.getByLabelText('Employer / provider')).toHaveValue('greenhouse:figma');
 expect(screen.getByLabelText('Keywords')).toHaveAttribute('maxLength','120');
 expect(screen.getByLabelText('Location')).toBeInTheDocument();
 expect(screen.getByText('Posting age unknown')).toBeInTheDocument();
 expect(screen.getByText(/Provider updated/)).toHaveTextContent('2026-10-21');
 expect(screen.getByText(/Compensation unverified/)).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Save for later'})).toBeEnabled();expect(screen.getByRole('button',{name:'Add to Today'})).toBeEnabled();
 expect(vi.mocked(saveDiscoveryAction)).not.toHaveBeenCalled();
});
it('shows pending then exact acknowledged record links without implying an application',async()=>{
 let done!:(v:unknown)=>void;
 vi.mocked(saveDiscoveryAction).mockImplementationOnce(()=>new Promise(resolve=>{done=resolve as never;}));
 render(<DiscoverWorkspace {...props}/>);const user=userEvent.setup();
 await user.click(screen.getByRole('button',{name:'Add to Today'}));
 expect(await screen.findByRole('status')).toHaveTextContent('Verifying and saving');expect(screen.getByRole('button',{name:'Save for later'})).toBeDisabled();
 const id='11111111-1111-4111-8111-111111111111';
 done({id,message:'Job saved. No application was submitted.',prepareHref:`/workspace/prepare?application=${id}`,todayHref:'/workspace/today',workspaceHref:'/workspace'});
 expect(await screen.findByText('Job saved. No application was submitted.')).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Prepare saved job'})).toHaveAttribute('href',`/workspace/prepare?application=${id}`);
 await waitFor(()=>expect(refresh).toHaveBeenCalled());
});
it('preserves a retry action and shows an exact error when save fails',async()=>{
 vi.mocked(saveDiscoveryAction).mockResolvedValueOnce({error:'This job is no longer listed or cannot be verified.'});
 render(<DiscoverWorkspace {...props}/>);await userEvent.setup().click(screen.getByRole('button',{name:'Save for later'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('This job is no longer listed or cannot be verified.');
 expect(screen.getByRole("button",{name:"Save for later"})).toHaveFocus();
 expect(screen.getByRole('button',{name:'Save for later'})).toBeEnabled();
});
it('distinguishes empty, partial, error and missing migration without fake listings',()=>{
 const {rerender}=render(<DiscoverWorkspace {...props} feed={{...props.feed,jobs:[]}}/>);
 expect(screen.getByText(/No matching listings/)).toBeInTheDocument();
 rerender(<DiscoverWorkspace {...props} feed={{...props.feed,partial:true}}/>);expect(screen.getByRole('alert')).toHaveTextContent('incomplete');
 rerender(<DiscoverWorkspace {...props} feed={{...props.feed,jobs:[],error:'Unable to load this provider. Retry later.'}}/>);expect(screen.getByRole('alert')).toHaveTextContent('Unable to load this provider. Retry later.');expect(screen.queryByText(/No matching listings/)).not.toBeInTheDocument();
 rerender(<DiscoverWorkspace {...props} available={false} notice="Saving is unavailable until the local discovery identity migration is applied to this database."/>);
 expect(screen.getByRole('button',{name:'Save for later'})).toBeDisabled();expect(screen.getByRole('link',{name:'Open official posting'})).toBeInTheDocument();
});
it('keeps the acknowledged saved-record links when a refreshed provider list removes the card',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 vi.mocked(saveDiscoveryAction).mockResolvedValueOnce({id,message:'Job saved. No application was submitted.',prepareHref:`/workspace/prepare?application=${id}`,todayHref:'/workspace/today',workspaceHref:'/workspace'});
 const {rerender}=render(<DiscoverWorkspace {...props}/>);
 await userEvent.setup().click(screen.getByRole('button',{name:'Save for later'}));
 expect(await screen.findByText('Job saved. No application was submitted.')).toBeInTheDocument();
 rerender(<DiscoverWorkspace {...props} feed={{...props.feed,jobs:[]}}/>);
 expect(screen.getByText('Job saved. No application was submitted.')).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Prepare saved job'})).toHaveAttribute('href',`/workspace/prepare?application=${id}`);
});
it('announces a filter navigation while the next public list is loading',()=>{
 render(<DiscoverWorkspace {...props}/>);
 const form=screen.getByRole('button',{name:'Find jobs'}).closest('form')!;
 form.addEventListener('submit',event=>event.preventDefault());
 fireEvent.submit(form);
 expect(screen.getByRole('status')).toHaveTextContent('Loading public job listings');
 expect(screen.getByRole('button',{name:'Find jobs'})).toBeDisabled();
});

it('submits the combined search filters and reveals later matches on demand without saving',async()=>{
 const user=userEvent.setup();
 render(<DiscoverWorkspace {...props} feed={{...props.feed,jobs:Array.from({length:25},(_,i)=>({...job,id:String(i+1),title:'Analyst '+(i+1)}))}}/>);
 await user.selectOptions(screen.getByLabelText('Employer / provider'),'built-in');
 await user.selectOptions(screen.getByLabelText('Title filter'),'hide-senior');
 await user.type(screen.getByLabelText('Keywords'),'analyst | developer');
 const data=new FormData(screen.getByRole('button',{name:'Find jobs'}).closest('form')!);
 expect(Object.fromEntries(data)).toMatchObject({source:'built-in',keywords:'analyst | developer',level:'hide-senior'});
 expect(screen.getAllByRole('article')).toHaveLength(24);
 await user.click(screen.getByRole('button',{name:'Show more jobs'}));
 expect(screen.getAllByRole('article')).toHaveLength(25);
 expect(screen.getByRole('heading',{name:'Analyst 25'})).toBeVisible();
 expect(screen.getByRole('article',{name:'Analyst 25'})).toHaveFocus();
 expect(screen.queryByRole('button',{name:'Show more jobs'})).toBeNull();
});
