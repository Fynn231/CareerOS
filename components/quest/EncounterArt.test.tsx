import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it} from 'vitest';
import {EncounterArt} from './EncounterArt';

it.each([
 ['Heroes', '0 40 512 420'],
 ['Side quests', '512 40 512 420'],
 ['Final bosses', '1024 40 512 420'],
] as const)('uses the distinct %s portrait while retaining an accessible vector fallback', (category, viewport) => {
 const {container}=render(<EncounterArt category={category}/>);
 expect(screen.getByRole('img')).toHaveAccessibleName(/warden|scout|sentinel/i);
 expect(container.querySelector('svg svg')).toHaveAttribute('viewBox',viewport);
 const asset=container.querySelector('image')!;
 expect(asset).toHaveAttribute('href','/art/astral-guild.png');
 fireEvent.error(asset);
 expect(container.querySelector('image')).not.toBeInTheDocument();
 expect(screen.getByRole('img')).toHaveAccessibleName(/warden|scout|sentinel/i);
});
