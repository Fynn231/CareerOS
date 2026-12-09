import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { EncounterArt } from './EncounterArt';

it.each([
  ['Heroes', /staircase.*tower/i],
  ['Side quests', /side stair.*spire/i],
  ['Final bosses', /staircase.*tower.*gold/i],
] as const)('draws the %s scene as local vector art with an accessible name', (category, name) => {
  const { container } = render(<EncounterArt category={category} />);
  expect(screen.getByRole('img')).toHaveAccessibleName(name);
  expect(container.querySelector('image')).toBeNull();
  expect(container.innerHTML).not.toMatch(/https?:|\.png|\.jpg/);
});

it('gives each category a distinct scene with unique gradient ids', () => {
  const a = render(<EncounterArt category="Heroes" />).container.innerHTML;
  const b = render(<EncounterArt category="Final bosses" />).container.innerHTML;
  expect(a).not.toEqual(b);
  expect(a).toContain('ea-heroes-sky');
  expect(b).toContain('ea-finalbosses-sky');
});
