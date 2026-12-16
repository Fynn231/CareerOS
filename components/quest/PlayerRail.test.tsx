import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PlayerRail } from './PlayerRail';

it('labels the public player and credentials as fictional', () => {
  render(<PlayerRail />);
  expect(screen.getByRole('heading', { name: 'River' })).toBeVisible();
  expect(screen.getByText('Fictional player')).toBeVisible();
  expect(screen.getAllByText('FICTIONAL DEMO')).toHaveLength(2);
});
