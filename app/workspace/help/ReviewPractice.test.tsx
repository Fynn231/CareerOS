import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ReviewPractice } from './ReviewPractice';

it('requires the matching file, a supported claim and a team-specific opening without writing anything',async()=>{
  const user = userEvent.setup();
  const fetchSpy = vi.spyOn(globalThis,'fetch');
  const storage = vi.spyOn(Storage.prototype,'setItem');
  try {
    render(<ReviewPractice/>);
    const click = (name: RegExp)=>user.click(screen.getByRole('button',{name}));
    for (const [wrong,right,next] of [
      [/CK-14/,/CK-41/,/Next check/],
      [/I prevented/,/I flagged/,/Next check/],
      [/attention to detail/,/two observers/,/Finish practice/],
    ]) {
      await click(wrong);
      expect(screen.getByRole('status')).toHaveTextContent('Try again');
      expect(screen.queryByRole('button',{name:next})).toBeNull();
      await click(right);
      expect(screen.getByRole('status')).toHaveTextContent('That fits');
      await click(next);
      expect(screen.getByRole('heading',{name:'Before you apply'})).toHaveFocus();
    }
    expect(screen.getByRole('status')).toHaveTextContent('never gives permission');
    await click(/Practice again/);
    expect(screen.getByRole('heading',{name:'Match the file'})).toBeVisible();
    expect(screen.queryByRole('button',{pressed:true})).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
  } finally { fetchSpy.mockRestore(); storage.mockRestore(); }
});

it('withdraws the next step if a keyboard user changes a correct answer',async()=>{
  const user=userEvent.setup();
  render(<ReviewPractice/>);
  await user.tab();
  await user.tab();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('button',{name:'Next check'})).toBeVisible();
  await user.tab({shift:true});
  await user.keyboard(' ');
  expect(screen.getByRole('button',{name:/CK-14/})).toHaveAttribute('aria-pressed','true');
  expect(screen.queryByRole('button',{name:'Next check'})).toBeNull();
});
