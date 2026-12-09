"use client";

import { useState } from 'react';
import type { Category } from './model';
import { EncounterArtFallback } from './EncounterArtFallback';

const portraits = {
  Heroes: { panel: 0, label: 'Cloud warden in a sage cloak holding a glowing lantern staff' },
  'Side quests': { panel: 1, label: 'Compass scout in an ochre coat carrying a brass astrolabe' },
  'Final bosses': { panel: 2, label: 'Armored orbital sentinel holding a luminous planetary core' },
} as const;

/** Original generated guild art, displayed as three independent SVG viewports. */
export function EncounterArt({ category }: { category: Category }) {
  const [failed, setFailed] = useState(false);
  const portrait = portraits[category];
  if (failed) return <EncounterArtFallback category={category}/>;
  return <svg viewBox="0 0 600 390" role="img" aria-label={portrait.label}>
    <svg width="600" height="390" viewBox={`${portrait.panel * 512} 40 512 420`} preserveAspectRatio="xMidYMid slice" overflow="hidden">
      <image href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/art/astral-guild.png`} width="1536" height="1024" onError={() => setFailed(true)}/>
    </svg>
  </svg>;
}
