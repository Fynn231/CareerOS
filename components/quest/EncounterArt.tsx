import type { Category } from './model';

type Scene = { label: string; sky: [string, string]; glow: string; tower: number; steps: number; caption: string };

const scenes: Record<Category, Scene> = {
  Heroes: { label: 'A stone staircase climbing through emerald dusk toward a tall golden-lit tower', sky: ['#0f2a2a', '#1f5a4a'], glow: '#f0cf7a', tower: 1, steps: 14, caption: 'THE ASCENT' },
  'Side quests': { label: 'A narrow side stair and bridge leading to a small spire among emerald clouds', sky: ['#13292f', '#2b5f52'], glow: '#e7be74', tower: 0.7, steps: 10, caption: 'THE SIDE STAIR' },
  'Final bosses': { label: 'A long staircase rising into a storm toward a vast tower with a blazing gold core', sky: ['#0b1a1d', '#173f3a'], glow: '#ffd77a', tower: 1.25, steps: 18, caption: 'THE HIGH TOWER' },
};

/** Original vector scene (ascending staircase to a tower, emerald and gold). No external assets. */
export function EncounterArt({ category }: { category: Category }) {
  const scene = scenes[category];
  const id = `ea-${category.replace(/\W/g, '').toLowerCase()}`;
  const tw = 70 * scene.tower, th = 210 * scene.tower, tx = 430, ty = 330 - th;
  const steps = Array.from({ length: scene.steps }, (_, i) => {
    const t = i / (scene.steps - 1);
    return { x: 40 + t * (tx - 70), y: 372 - t * (372 - (ty + th * 0.52)), w: 62 - t * 22 };
  });
  return <svg viewBox="0 0 600 390" role="img" aria-label={scene.label}>
    <defs>
      <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={scene.sky[0]} /><stop offset="1" stopColor={scene.sky[1]} /></linearGradient>
      <radialGradient id={`${id}-glow`}><stop offset="0" stopColor={scene.glow} stopOpacity=".85" /><stop offset="1" stopColor={scene.glow} stopOpacity="0" /></radialGradient>
    </defs>
    <rect width="600" height="390" fill={`url(#${id}-sky)`} />
    <g fill={scene.glow} opacity=".7">{[[60, 50], [150, 90], [250, 40], [340, 70], [540, 60], [90, 150], [560, 140], [200, 24]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2 : 1.3} />)}</g>
    <circle cx={tx + tw / 2} cy={ty + 10} r={110 * scene.tower} fill={`url(#${id}-glow)`} opacity=".55" />
    <path d="M0 330Q120 300 230 330T430 322T600 336V390H0Z" fill="#0c2326" opacity=".9" />
    <g stroke="#0a1c1f" strokeWidth="2" strokeLinejoin="round">
      <path d={`M${tx} ${330}V${ty + 40}L${tx + tw / 2} ${ty - 28 * scene.tower}L${tx + tw} ${ty + 40}V330Z`} fill="#2a6b58" />
      <path d={`M${tx + tw} 330V${ty + 40}L${tx + tw / 2} ${ty - 28 * scene.tower}L${tx + tw * 1.25} ${ty + 56}V330Z`} fill="#1b4a40" />
      <rect x={tx - 14} y={ty + 60} width={tw + 28} height="12" fill="#3a8a72" />
      <rect x={tx - 8} y={ty + th * 0.5} width={tw + 16} height="10" fill="#3a8a72" />
      <path d={`M${tx + tw / 2} ${ty - 28 * scene.tower}V${ty - 52 * scene.tower}`} stroke={scene.glow} strokeWidth="3" />
      <path d={`M${tx + tw / 2} ${ty - 52 * scene.tower}l16 7-16 7z`} fill={scene.glow} stroke="none" />
    </g>
    <g fill={scene.glow}>{[0.2, 0.38, 0.56, 0.74].map((f, i) => <rect key={i} x={tx + tw / 2 - 4} y={ty + th * f} width="8" height="16" rx="4" />)}</g>
    <g stroke="#0a1c1f" strokeWidth="1.5">{steps.map((s, i) => <g key={i}>
      <rect x={s.x} y={s.y} width={s.w} height="9" fill={i === steps.length - 1 ? scene.glow : '#6fb69c'} />
      <rect x={s.x} y={s.y + 9} width={s.w} height="7" fill="#2f6f5d" />
    </g>)}</g>
    <g fill="none" stroke={scene.glow} opacity=".75"><path d="M20 40V20h40M540 20h40v40M20 330v40h40M540 370h40v-40" /></g>
    <text x="76" y="40" fill={scene.glow} fontFamily="monospace" fontSize="11" letterSpacing="3">{scene.caption}</text>
  </svg>;
}
