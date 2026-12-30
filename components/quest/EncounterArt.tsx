import { useId } from 'react';
import type { Category } from './model';

// Five original linocut masks. The art is self-contained so switching roles
// never reaches a remote server or loads a font, even on the static demo.
const crew = {
  kite: ['Cloud Warden', 'peregrine in a high flight collar', '#ff5949', '#9d2335'],
  lynx: ['Cipher Oracle', 'lynx with a split optical visor', '#88f1ce', '#147978'],
  ram: ['Forge Architect', 'ram with copper spiral horns', '#ffcf60', '#c65a25'],
  fox: ['Compass Scout', 'fox in a windblown scarf', '#fe9186', '#c33365'],
  moth: ['Orbital Sentinel', 'luna moth with constellation wings', '#b8aeff', '#6051bb'],
} as const;
type Guide = keyof typeof crew;
const defaults: Record<Category,Guide> = { 'Main quests':'kite','Side quests':'fox','Final bosses':'moth' };
const ink='#10121c', paper='#fff7df';

export const guideName = (guide:Guide) => crew[guide][0];

export function guideFor(track:string, category:Category):Guide {
  if (/analytics/i.test(track)) return 'lynx';
  if (/product/i.test(track)) return 'fox';
  if (/platform|infrastructure/i.test(track)) return 'ram';
  if (/backend/i.test(track)) return 'moth';
  if (/security|cloud/i.test(track)) return 'kite';
  return defaults[category];
}

function Mask({ guide, accent, shadow }: {guide:Guide; accent:string; shadow:string}) {
  if (guide==='kite') return <>
    <path fill={ink} d="M-119 63 -30 12 62 30 100 67 114 110 88 99 72 153 34 176 -25 160 -86 119 -57 116 -133 97 -70 80 -159 85Z"/>
    <path fill={paper} d="M-143 60 -26 17 46 32 88 60 39 55 77 75 -7 69 -69 95 -33 69 -104 79 -53 51Z"/>
    <path fill={accent} d="M-52 46 3 26 44 37 -16 42 -4 49 -82 64Z"/>
    <path fill={paper} d="M-77 101 -20 91 23 112 66 99 44 148 -4 158 -67 120 -19 126Z"/>
    <path fill={accent} d="M-12 79 62 87 27 99 12 96Z"/>
    <path d="M29 83 38 91 31 100 21 98 19 85Z" fill={ink}/>
    <path d="M75 81Q116 88 135 125L96 119 81 150 51 118Z" fill={paper}/>
    <path d="M74 101 127 120 94 113 81 146 59 120Z" fill={accent}/>
    <path d="M66 125 82 139 75 155Z" fill={shadow}/>
    <path d="m83 100 13 5-13 1Z" fill={ink}/>
    <path d="M-119 100 -68 89 -88 99 -64 110 -95 108 -54 142Z" fill={shadow}/>
  </>;
  return <>
    {guide==='moth' && [-1,1].map(side=><g key={side} transform={`scale(${side} 1)`}>
      <path fill={ink} d="M33 137 82 26 217 -19 185 87 125 118 180 113 197 209 100 183Z"/>
      <path fill={accent} d="M66 111 105 39 203 -7 154 62 179 52 160 84Z"/>
      <path fill={shadow} d="M87 141 162 124 181 179Z"/>
      <circle cx="135" cy="54" r="23" fill={ink}/><circle cx="135" cy="54" r="11" fill={paper}/>
      <path d="M17 73 40 7 79 -19 48 12 25 80Z" fill={paper}/>
    </g>)}
    {[-1,1].map(side=><g key={side} transform={`scale(${side} 1)`}>
      {(guide==='fox'||guide==='lynx') && <>
        <path fill={ink} d={guide==='fox'?'M19 69 105 -5 76 111Z':'M13 81 76 20 112 -20 89 79 69 100Z'}/>
        <path fill={paper} d="M43 66 91 19 71 84Z"/><path fill={shadow} d="M51 66 80 41 65 84Z"/>
      </>}
      {guide==='ram' && <>
        <path d="M50 56C142 -55 197 116 108 126C43 135 79 29 124 79Q133 92 115 97" fill="none" stroke={ink} strokeWidth="46"/>
        <path d="M50 56C142 -55 197 116 108 126C43 135 79 29 124 79Q133 92 115 97" fill="none" stroke={accent} strokeWidth="29"/>
        <path d="M81 28 91 51M113 19 109 47M142 36 127 57M154 66 136 69M148 101 134 90M116 138 116 114" stroke={shadow} strokeWidth="6"/>
      </>}
      <path fill={ink} d="M-1 36 48 47 100 100 82 104 112 137 71 130 84 152 39 149 -1 187Z"/>
      <path fill={side===1?paper:accent} d="M0 44 43 55 79 86 38 78 16 93 21 118 54 103 73 105 89 124 57 121 62 135 26 137 0 172Z"/>
      <path fill={ink} d="M0 59 27 78 84 81 52 111 19 121 0 109Z"/>
      <path fill={side===1?accent:paper} d="M12 109 56 91 39 106Z"/>
      <path d="M29 97 38 96 33 112Z" fill={ink}/>
      <path fill={ink} d="M0 132 17 132 0 147Z"/>
      {guide==='lynx' && <path fill={shadow} d="M14 89 101 54 83 82 34 92 4 116Z"/>}
      {guide==='moth' && <path fill={ink} d="M0 69 18 94 9 142 0 161Z"/>}
    </g>)}
    <path fill={ink} d="M-10 69 0 52 10 69 0 86Z"/>
    {guide==='ram' && <>
      <path d="M-33 112 0 91 33 112 24 157 0 181 -24 157Z" fill={paper}/>
      <path d="M0 91 33 112 24 157 0 181Z" fill={accent}/>
      <path d="M-23 137 -3 144 -6 153 -16 149ZM23 137 3 144 6 153 16 149ZM-12 161H12L0 166Z" fill={ink}/>
    </>}
    {guide==='moth' && <>
      <path d="M0 40 14 87 0 151 -14 87Z" fill={accent}/>
      <path d="M0 57 6 87 0 108 -6 87Z" fill={ink}/>
      <path d="M-76 75 -21 101 -44 120 -65 107ZM76 75 21 101 44 120 65 107Z" fill={shadow}/>
      <circle cx="-45" cy="103" r="7" fill={paper}/><circle cx="45" cy="103" r="7" fill={paper}/>
    </>}
    {guide==='fox' && <path fill={accent} d="M-86 135 -278 95 -202 137 -294 130 -120 173 23 191 97 139 15 173Z"/>}
  </>;
}

export function EncounterArt({category,track=''}:{category:Category;track?:string}) {
  const guide=guideFor(track,category);
  const [name,description,accent,shadow]=crew[guide];
  const uid=useId().replace(/[^a-z0-9]/gi,'');
  const id='ea-'+category.replace(/\W/g,'').toLowerCase()+'-sky-'+uid;
  return <svg role="img" aria-label={name+' — '+description} viewBox="0 0 600 212" preserveAspectRatio="xMidYMid slice">
    <defs>
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
        <circle cx="1" cy="1" r="1.25" fill={ink}/>
      </pattern>
    </defs>
    <path fill={accent} d="M0 0H600V212H0Z"/>
    <path fill={shadow} d="M0 0H293L0 134ZM600 0V212H89Z"/>
    <path fill={`url(#${id})`} opacity=".5" d="M0 0H253L0 183ZM600 14V212H404Z"/>
    <circle cx="330" cy="112" r="129" fill={paper}/>
    <circle cx="330" cy="112" r="119" fill="none" stroke={ink} strokeWidth="2" strokeDasharray="56 4 3 4"/>
    <path fill={ink} d="M0 53 190 22 0 85ZM600 79 458 110 600 91ZM0 192 206 125 0 212ZM600 154 433 175 600 183Z"/>
    <path fill={paper} d="M0 101 227 53 0 123ZM600 11 413 100 600 42Z"/>
    <g transform="translate(326 2) rotate(-7 0 110)">
      <path fill={ink} stroke={paper} strokeWidth="4" d="M-222 235 -166 176 -89 154 -126 104 -48 129 36 137 139 112 98 162 188 184 244 245Z"/>
      <path fill={shadow} d="M-210 233 -170 189 -81 162 -110 124 -13 178 11 212 -78 180 -120 200Z"/>
      <path fill={accent} d="m80 169 39-39-46 21-46 53 95-22Z"/>
      <path fill={paper} d="M-199 226 -165 191 -115 177 -141 195ZM154 186 202 215 146 199Z"/>
      <Mask guide={guide} accent={accent} shadow={shadow}/>
    </g>
    <path d="M43 27H19V51M559 188H581V164" stroke={paper} strokeWidth="4" fill="none"/>
    <path d="m538 38 6 19 22 4-23 6-7 22-5-21-20-4 19-6ZM78 124l4 11 12 3-12 3-5 12-3-12-13-2 13-4Z" fill={paper}/>
  </svg>;
}

export type CrewId = Guide;
export const crewRoster = (Object.keys(crew) as Guide[]).map(id => {
  const [name, description, accent, shadow] = crew[id];
  return { id, name, description, accent, shadow };
});

/** Square portrait of one guide, used by the welcome page. Same local vector art as the cards. */
export function CrewPortrait({ guide }: { guide: Guide }) {
  const [name, description, accent, shadow] = crew[guide];
  const uid = useId().replace(/[^a-z0-9]/gi, '');
  const id = 'cp-' + guide + '-' + uid;
  return <svg role="img" aria-label={name + ' — ' + description} viewBox="-230 -40 460 400">
    <defs>
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
        <circle cx="1" cy="1" r="1.25" fill={ink} />
      </pattern>
    </defs>
    <rect x="-230" y="-40" width="460" height="400" fill={accent} />
    <path fill={shadow} d="M-230 -40H20L-230 190ZM230 360H-10L230 120Z" />
    <path fill={'url(#' + id + ')'} opacity=".45" d="M-230 -40H-60L-230 100ZM230 360H80L230 230Z" />
    <circle cx="0" cy="130" r="150" fill={paper} />
    <circle cx="0" cy="130" r="139" fill="none" stroke={ink} strokeWidth="2.5" strokeDasharray="56 4 3 4" />
    <g transform="translate(0 70)">
      <path fill={ink} stroke={paper} strokeWidth="4" d="M-200 290 -150 205 -80 175 -50 150 50 150 80 175 150 205 200 290Z" />
      <path fill={shadow} d="M-180 284 -140 214 -78 186 -50 166 -20 210 -60 250Z" />
      <Mask guide={guide} accent={accent} shadow={shadow} />
    </g>
    <path d="M-205 -15h-22v24M205 335h22v-24" stroke={paper} strokeWidth="4" fill="none" />
  </svg>;
}
