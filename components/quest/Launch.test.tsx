import {render,screen,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect,it,vi} from 'vitest';
import Home from '@/app/page';
import Board from '@/app/quest/page';

vi.mock('next/image',()=>({default:({alt}:{alt:string})=><span role="img" aria-label={alt}/>}));

it('jumps into the selected track, exits the party view and retains the same shortlist',async()=>{
  const user=userEvent.setup();
  render(<Home/>);
  expect(screen.getByRole('heading',{level:1})).toHaveTextContent('Your next move.');
  const tracks=within(screen.getByRole('group',{name:'Explore a career track'}));
  await user.click(tracks.getByRole('button',{name:'Data'}));
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Data Analyst');
  expect(document.activeElement).toContainElement(screen.getByRole('heading',{name:'Quest Board'}));
  await user.click(screen.getByRole('button',{name:'Recruit to party'}));
  await user.click(screen.getByRole('button',{name:'Build your party (1)'}));
  await user.click(tracks.getByRole('button',{name:'Software'}));
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Backend Engineer');
  expect(screen.getByRole('button',{name:'Build your party (1)'})).toBeVisible();
  await user.click(screen.getByRole('button',{name:'Explore roles'}));
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Backend Engineer');
});

it('keeps the dedicated board directly usable without a second landing page',()=>{
  render(<Board/>);
  expect(screen.getByRole('heading',{level:1})).toHaveTextContent('Find your next role.');
  expect(screen.queryByRole('button',{name:'Explore roles'})).toBeNull();
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
});
