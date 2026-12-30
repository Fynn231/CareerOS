import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Welcome } from './Welcome';

it('introduces the product honestly and leads to the demo', () => {
  render(<Welcome />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Find the roles worth your time.');
  expect(screen.getByRole('link', { name: /Explore the demo/ })).toHaveAttribute('href', '/quest');
  const promises = screen.getByRole('list', { name: 'What the demo does and does not do' });
  expect(within(promises).getByText('No application is ever sent')).toBeInTheDocument();
});

it('explains the three steps in order and introduces all five guides', () => {
  render(<Welcome />);
  const steps = within(screen.getByRole('heading', { name: /Three calm steps/ }).closest('section')!).getAllByRole('heading', { level: 3 });
  expect(steps.map(h => h.textContent)).toEqual(['Discover', 'Prepare', 'Decide']);
  const crew = screen.getByRole('heading', { name: /Five guides/ }).closest('section')!;
  expect(within(crew).getAllByRole('img')).toHaveLength(5);
  expect(within(crew).getByRole('img', { name: /Cloud Warden/ })).toBeInTheDocument();
});

it('uses only local vector art and no remote assets', () => {
  const { container } = render(<Welcome />);
  expect(container.querySelector('image')).toBeNull();
  expect(container.innerHTML).not.toMatch(/https?:|\.png|\.jpg/);
});

it('gives every guide portrait distinct svg pattern ids', () => {
  const { container } = render(<Welcome />);
  const ids = [...container.querySelectorAll('pattern')].map(p => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});
