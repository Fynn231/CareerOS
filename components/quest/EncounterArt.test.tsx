import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { EncounterArt } from './EncounterArt';

it.each([
  ['Main quests', /Cloud Warden.*peregrine/i],
  ['Side quests', /Compass Scout.*fox/i],
  ['Final bosses', /Orbital Sentinel.*moth/i],
] as const)('draws the %s scene as local vector art with an accessible name', (category, name) => {
  const { container } = render(<EncounterArt category={category} />);
  expect(screen.getByRole('img')).toHaveAccessibleName(name);
  expect(container.querySelector('image')).toBeNull();
  expect(container.innerHTML).not.toMatch(/https?:|\.png|\.jpg/);
});

it('gives each category a distinct scene with unique gradient ids', () => {
  const a = render(<EncounterArt category="Main quests" />).container.innerHTML;
  const b = render(<EncounterArt category="Final bosses" />).container.innerHTML;
  expect(a).not.toEqual(b);
  expect(a).toContain('ea-mainquests-sky');
  expect(b).toContain('ea-finalbosses-sky');
});

it('assigns each track an original guide and keeps SVG references distinct across repeated cards',()=>{
  const tracks=['Cloud','Analytics','Product','Backend','Platform','Cloud'];
  const {container}=render(<>{tracks.map((track,i)=><EncounterArt category="Main quests" track={track} key={i}/>)}</>);
  const names=screen.getAllByRole('img').map(el=>el.getAttribute('aria-label'));
  expect(new Set(names).size).toBe(5);
  expect(new Set([...container.querySelectorAll('pattern')].map(el=>el.id)).size).toBe(6);
});
