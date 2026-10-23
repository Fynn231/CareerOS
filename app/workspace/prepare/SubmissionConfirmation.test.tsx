import {beforeEach,expect,it,vi} from 'vitest';
import {render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {SubmissionConfirmation} from './SubmissionConfirmation';
const m=vi.hoisted(()=>({save:vi.fn(),refresh:vi.fn()}));
vi.mock('./submission-action',()=>({confirmSubmission:m.save}));
vi.mock('next/navigation',()=>({useRouter:()=>({refresh:m.refresh})}));
beforeEach(()=>{vi.clearAllMocks();});
it('requires the user to provide a date and confirm before recording, then prevents repeat submission',async()=>{
 const user=userEvent.setup();m.save.mockResolvedValue({message:'Submission recorded.'});render(<SubmissionConfirmation applicationId="job" stage="saved"/>);
 const button=screen.getByRole('button',{name:'Confirm submission & update tracker'});expect(button).toBeDisabled();expect(m.save).not.toHaveBeenCalled();
 await user.type(screen.getByLabelText('Submission date'),'2026-01-01');await user.click(screen.getByRole('checkbox'));await user.click(button);
 expect(await screen.findByRole('status')).toHaveTextContent('Submission recorded.');expect(m.save).toHaveBeenCalledTimes(1);expect(m.refresh).toHaveBeenCalledOnce();expect(screen.queryByRole('button')).not.toBeInTheDocument();
 const f=m.save.mock.calls[0][0];expect(f.get('confirmed')).toBe('yes');expect(f.get('appliedDate')).toBe('2026-01-01');
});
it('keeps user input and shows an honest error when the result is unknown',async()=>{const user=userEvent.setup();m.save.mockRejectedValue(Error());render(<SubmissionConfirmation applicationId="job" stage="saved"/>);await user.type(screen.getByLabelText('Submission date'),'2026-01-01');await user.click(screen.getByRole('checkbox'));await user.click(screen.getByRole('button'));expect(await screen.findByRole('alert')).toHaveTextContent('could not be confirmed');expect(screen.getByRole('checkbox')).toBeChecked();expect(m.refresh).not.toHaveBeenCalled();});
it.each(['applied','interview','rejected'])('never offers to reset an existing %s stage',stage=>{render(<SubmissionConfirmation applicationId="job" stage={stage}/>);expect(screen.queryByRole('button')).not.toBeInTheDocument();expect(screen.getByText(/already at/)).toHaveTextContent(stage);});

it('keeps the actual application context when opening recruiter contacts',()=>{
 render(<SubmissionConfirmation applicationId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" stage="applied"/>);
 expect(screen.getByRole('link',{name:'Manage recruiter contacts'})).toHaveAttribute('href','/workspace/contacts?application=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
});
