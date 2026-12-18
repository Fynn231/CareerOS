import { render,screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect,it } from 'vitest';
import { LetterReview } from './LetterReview';

it('assembles only the chosen statements, protects edits, and catches a corrected source',async()=>{
  const user=userEvent.setup();
  const facts=['I like Copper Kite because of the telescope logs.','I restored a broken reporting feed.',
    'I’d love to help with the next shift.'].map((value,i)=>({
      key:'source'+i,revision:1,value,category:'statement' as const,provenance:'owner_confirmed' as const,
    }));
  const props={facts,role:'Analyst',posting:'Review telescope logs.',employer:'Copper Kite',employers:[]};
  const view=render(<LetterReview {...props}/>);
  await user.click(screen.getByText('Build a draft from My facts'));
  const select=screen.getAllByRole('combobox');
  for (const [i,control] of select.entries()) await user.selectOptions(control,'source'+i+':1');
  const button=screen.getByRole('button',{name:'Build draft'});
  await user.click(button);
  const textarea=screen.getByLabelText('Cover letter draft');
  const expected='Dear Copper Kite team,\n\n'+facts.map(f=>f.value).join('\n\n');
  expect(textarea).toHaveValue(expected);
  expect(button).toBeDisabled();
  expect(screen.getByText(/Advisory writing score/)).toBeInTheDocument();
  view.rerender(<LetterReview {...props} facts={[facts[0],{...facts[1],revision:2,value:'I documented a fix.'},facts[2]]}/>);
  expect(screen.getByRole('alert')).toHaveTextContent('A source changed');
  expect(screen.queryByText(/Advisory writing score/)).toBeNull();
  await user.type(textarea,' I handled 30 cases.');
  await user.click(screen.getByRole('button',{name:'Check claims'}));
  expect(screen.getByText(/30 needs an exact/)).toBeVisible();
  expect(textarea).toHaveValue(expected+' I handled 30 cases.');
});
