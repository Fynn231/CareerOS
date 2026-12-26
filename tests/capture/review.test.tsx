import {expect,it,vi} from 'vitest';
import {render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ReviewCapture} from '@/app/workspace/capture/ReviewCapture';
import {reviewLink} from '@/extension/job.mjs';
import {saveCapture} from '@/app/workspace/capture/action';
vi.mock('@/app/workspace/capture/action',()=>({saveCapture:vi.fn()}));

it('clears the fragment, requires deliberate save, preserves edits on a duplicate and links the verified record',async()=>{
  const link=reviewLink({company:'Silver Orchard',role:'Analyst',url:'https://jobs.example.test/open/19'});
  history.replaceState(null,'','/workspace/capture#'+new URL(link).hash.slice(1));
  const user=userEvent.setup();
  render(<ReviewCapture account="fixture"/>);
  expect(location.hash).toBe('');
  expect(screen.getByLabelText('Company')).toHaveValue('Silver Orchard');
  await user.type(screen.getByLabelText('Job title'),' II');
  expect(saveCapture).not.toHaveBeenCalled();
  vi.mocked(saveCapture).mockResolvedValueOnce({similar:true,error:'Similar job'}).mockResolvedValueOnce({id:'fixture-job'});
  await user.click(screen.getByRole('button',{name:'Save job'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Similar job');
  expect(screen.getByLabelText('Job title')).toHaveValue('Analyst II');
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button',{name:'Save job'}));
  expect(vi.mocked(saveCapture).mock.calls[1][2].get('distinct')).toBe('yes');
  const next=await screen.findByRole('link',{name:'Review in Prepare'});
  expect(next).toHaveAttribute('href','/workspace/prepare?application=fixture-job');
  expect(next).toHaveFocus();
});
