import { render,screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect,it } from 'vitest';
import { outcomes } from '@/lib/outcomes';
import { SAMPLE_APPLICATIONS as apps,SAMPLE_EVENTS as events } from '@/lib/operations-sample';
import { Outcomes } from './Outcomes';

it('uses distinct confirmed applications, skips side income and does not infer missing milestones',()=>{
 const data=[...events,{...events[0],applicationId:'s6',kind:'portal_confirmation' as const},
   {...events[0],applicationId:'s1',kind:'offer' as const}];
 expect(outcomes([...apps,...apps],[...data,...data],'family')).toEqual([
   expect.objectContaining({name:'Infrastructure and support',confirmed:1,assessment:0,interview:0,offer:1,rate:null})]);
});

it('suppresses rates until there are ten confirmations and ignores repeat invitations',()=>{
 const jobs=Array.from({length:10},(_,i)=>({...apps[0],id:String(i)}));
 const receipts=jobs.map(job=>({...events[0],kind:'portal_confirmation' as const,applicationId:job.id}));
 const invites=receipts.slice(0,3).map(e=>({...e,kind:'interview_invite' as const}));
 expect(outcomes(jobs.slice(1),receipts,'family')[0].rate).toBeNull();
 expect(outcomes(jobs,[...receipts,...invites,...invites],'family')[0].rate).toBe(30);
});

it('does not credit the currently selected file for an unknown or conflicting receipt version',async()=>{
 const user=userEvent.setup();
 const receipt={...events[0],applicationId:'s1',kind:'employer_receipt' as const,resumeDocumentId:null,resumeVersion:null};
 const props={apps,events:[receipt],incomplete:false};
 const view=render(<Outcomes {...props}/>);
 await user.click(screen.getByRole('button',{name:'By résumé version'}));
 expect(screen.getByText('Version unknown')).toBeVisible();
 expect(screen.getByText(/Small sample/)).toBeVisible();
 view.rerender(<Outcomes {...props} events={['v1','v2'].map(id=>({...receipt,resumeDocumentId:id}))}/>);
 expect(screen.getByText('Conflicting evidence')).toBeVisible();
 view.rerender(<Outcomes {...props} incomplete/>);
 expect(screen.queryByRole('meter')).toBeNull();
 expect(screen.getByText(/complete record/)).toBeVisible();
});

it('shows a per-file rate at ten distinct confirmations, and withdraws it on incomplete data',async()=>{
 const user=userEvent.setup();
 const jobs=Array.from({length:10},(_,i)=>({...apps[0],id:'job'+i}));
 const receipts=jobs.map(job=>({...events[0],kind:'portal_confirmation' as const,applicationId:job.id,
   resumeDocumentId:'file-001',resumeVersion:'Night shift'}));
 const invites=receipts.slice(0,3).map(event=>({...event,kind:'interview_invite' as const}));
 const props={apps:jobs,events:[...receipts,...receipts,...invites,...invites],incomplete:false};
 const view=render(<Outcomes {...props} apps={jobs.slice(0,9)}/>);
 await user.click(screen.getByRole('button',{name:'By résumé version'}));
 expect(screen.getByText('3 of 9')).toBeVisible();
 expect(screen.getByText(/after 1 more confirmation in this group/)).toBeVisible();
 expect(screen.queryByText(/%/)).toBeNull();
 view.rerender(<Outcomes {...props}/>);
 expect(screen.getByText('3 of 10')).toBeVisible();
 expect(screen.getByRole('meter',{name:/Night shift/})).toHaveAttribute('aria-valuetext','3 of 10');
 expect(screen.getByText('30%')).toBeVisible();
 view.rerender(<Outcomes {...props} incomplete/>);
 expect(screen.queryByText('30%')).toBeNull();
 expect(screen.queryByText('3 of 10')).toBeNull();
});

it.each(['label','conflict','unknown'])('keeps %s attribution counts-only even with ten receipts',async kind=>{
 const jobs=Array.from({length:10},(_,i)=>({...apps[0],id:'job'+i}));
 const receipts=jobs.map(job=>({...events[0],kind:'employer_receipt' as const,applicationId:job.id,
   resumeDocumentId:kind==='conflict'?'file-A':null,resumeVersion:kind==='label'?'Example':null}));
 const second=kind==='conflict'?receipts.map(event=>({...event,resumeDocumentId:'file-B'})):[];
 render(<Outcomes apps={jobs} events={[...receipts,...second]} incomplete={false}/>);
 expect(screen.getByText('0%')).toBeVisible();
 await userEvent.setup().click(screen.getByRole('button',{name:'By résumé version'}));
 expect(screen.getByText('0 of 10')).toBeVisible();
 expect(screen.getByText('Counts only')).toBeVisible();
 expect(screen.queryByText(/%/)).toBeNull();
 expect(screen.queryByRole('meter')).toBeNull();
 expect(screen.getByText(kind==='conflict'?/Receipts disagree/:/do not identify/)).toBeVisible();
});
