import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { PageFinder } from './PageFinder';

const pages = [{ href: '/workspace/resume-library', label: 'Resumes' }, { href: '/workspace/operations', label: 'Operations' }];

it('keeps the finder open on a press inside the panel so a link click in Safari or Firefox still lands', async () => {
  render(<PageFinder pages={pages} />);
  await userEvent.click(screen.getByRole('button', { name: /find a page/i }));
  const link = screen.getByRole('link', { name: 'Resumes' });
  // fireEvent returns false when a handler called preventDefault, which is what stops the input from blurring.
  expect(fireEvent.mouseDown(link)).toBe(false);
  expect(fireEvent.mouseDown(screen.getByText(/pages\. tab to choose/i))).toBe(false);
});

it('still lets the search input itself take a press normally', async () => {
  render(<PageFinder pages={pages} />);
  await userEvent.click(screen.getByRole('button', { name: /find a page/i }));
  expect(fireEvent.mouseDown(screen.getByRole('searchbox'))).toBe(true);
});

it('still closes when focus leaves the finder for something else', async () => {
  render(<><PageFinder pages={pages} /><button type="button">Elsewhere</button></>);
  await userEvent.click(screen.getByRole('button', { name: /find a page/i }));
  expect(screen.getByRole('searchbox')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
});
