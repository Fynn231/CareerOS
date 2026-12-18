// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./sandbox-action', () => ({
  planSandboxJob: vi.fn(async () => ({ id: '00000000-0000-4000-8000-000000000001' })),
}));
import { SandboxBoard } from './SandboxBoard';

afterEach(cleanup);

test('keyboard focus moves to the next step after a job is saved, not the page body', async () => {
  const user = userEvent.setup();
  render(<SandboxBoard />);
  const add = screen.getAllByRole('button', { name: 'Add to Today' })[0];
  add.focus();
  await user.keyboard('{Enter}');
  const next = await screen.findByRole('link', { name: 'Prepare saved job' });
  expect(next).toHaveFocus();
  expect(next).toHaveAttribute('href', '/workspace/prepare?application=00000000-0000-4000-8000-000000000001');
});

test('duplicate job errors leave the keyboard on the retry control',async()=>{
  const {planSandboxJob} = await import('./sandbox-action');
  vi.mocked(planSandboxJob).mockResolvedValueOnce({error:'Already saved.'});
  const user=userEvent.setup();
  render(<SandboxBoard/>);
  const add=screen.getAllByRole('button',{name:'Add to Today'})[0];
  add.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByRole('alert')).toHaveTextContent('Already saved.');
  expect(add).toHaveFocus();
});
