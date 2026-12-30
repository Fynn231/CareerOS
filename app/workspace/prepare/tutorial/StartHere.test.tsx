import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it, vi} from 'vitest';
import {StartHere} from './StartHere';
import {planSandboxJob} from '../../discover/sandbox-action';
vi.mock('../../discover/sandbox-action',()=>({planSandboxJob:vi.fn()}));
beforeEach(()=>vi.resetAllMocks());

it('requires a fresh role choice after switching tracks and only plans on explicit submit',async()=>{
  const user=userEvent.setup();
  vi.mocked(planSandboxJob).mockResolvedValue({id:'fictional'});
  render(<StartHere sandbox/>);
  await user.click(screen.getByLabelText('Analytics'));
  await user.click(screen.getByLabelText(/Operations analyst/));
  await user.click(screen.getByLabelText('Infrastructure'));
  const add=screen.getByRole('button',{name:'Add to Today'});
  expect(add).toHaveAttribute('aria-disabled','true');
  expect(screen.getByLabelText(/Infrastructure associate/)).not.toBeChecked();
  expect(planSandboxJob).not.toHaveBeenCalled();
  await user.click(screen.getByLabelText(/Infrastructure associate/));
  add.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByRole('link',{name:'Open my plan'})).toHaveFocus();
  expect(vi.mocked(planSandboxJob).mock.calls[0][1].get('requisition')).toBe('PC-27');
  expect(screen.getByRole('status')).toHaveTextContent('Paper Comet Transit');
});
it('keeps the real discovery route free of fixture actions and allows skipping',async()=>{
  const user=userEvent.setup();
  render(<StartHere sandbox={false}/>);
  expect(screen.getByText('Skip to Today')).toHaveAttribute('href','/workspace/today');
  await user.click(screen.getByLabelText('Analytics'));
  expect(screen.getByText('Browse Analytics roles')).toHaveAttribute('href','/workspace/discover?keywords=analyst');
  expect(screen.queryByText(/Copper Kite/)).toBeNull();
  expect(planSandboxJob).not.toHaveBeenCalled();
  await user.click(screen.getByText('Walk through all tools'));
  expect(screen.getByRole('button',{name:'Skip tutorial'})).toBeInTheDocument();
});

it('shows progress and the track mentor without changing what is planned',async()=>{
  const user=userEvent.setup();
  render(<StartHere sandbox={false}/>);
  const stepper=screen.getByRole('list',{name:'Quick start progress'});
  expect(stepper.querySelector('[aria-current=step]')).toHaveTextContent('Choose a track');
  await user.click(screen.getByLabelText('Infrastructure'));
  expect(stepper.querySelector('[aria-current=step]')).toHaveTextContent('Pick a role');
  expect(screen.getByText(/Your mentor for this track/)).toHaveTextContent('Forge Architect');
  await user.click(screen.getByLabelText('Analytics'));
  expect(screen.getByText(/Your mentor for this track/)).toHaveTextContent('Cipher Oracle');
  expect(planSandboxJob).not.toHaveBeenCalled();
});
