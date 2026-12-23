import type { ReactNode } from 'react';
import type { Built, Prize, Theme } from '@/domain/town';

/* Desenhos com a base em (0, 0), até 60 de largura e 60 de altura. Cada parte diz em que etapa chega. */

const LIT = '#FFE29A';
type Part = readonly [at: number, node: ReactNode];
const SHIRT = ['#FFC24B', '#EE4B7A', '#2DD4BF', '#6C8CFF', '#FB923C'];
/** Gente vista de longe. */
const folk = (x: number, y: number, i: number) => (
  <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
    <path d="M-2 0v-4a2 2 0 0 1 4 0v4z" fill={SHIRT[i % 5]} />
    <circle cy="-7.4" r="1.9" fill={['#F2C6A0', '#8D5B3E', '#D99A6C'][i % 3]} />
  </g>
);
const windows = (xs: number[], ys: number[], w = 4, h = 5, fill = LIT) => xs.flatMap((x) => ys.map((y) => <rect key={`${x}.${y}`} x={x} y={y} width={w} height={h} rx="0.8" fill={fill} />));

const DRAW: Record<Exclude<Theme, 'tower'>, readonly Part[]> = {
  stage: [
    [2, <path key="b" d="M-24-5q0-40 24-40T24-5z" fill="#F0609E" />],
    [2, <path key="c" d="M-18-5q0-31 18-31T18-5z" fill="#4A1550" />],
    [2, <path key="d" d="M-18-5q0-31 18-31-12 8-12 31zM18-5Q18-36 0-36q12 8 12 31z" fill="#C93D6E" />],
    [5, <path key="e" d="M-13-38-20-5h12zM13-38 20-5H8z" fill={LIT} opacity=".35" className="animate-twinkle" />],
    [4, <g key="f"><path d="M-27-5v-43h54v43" fill="none" stroke="#5B4B8A" strokeWidth="2.4" />{[-18, -6, 6, 18].map((x, i) => <path key={x} d={`M${x - 3}-47h6l1.5 5h-9z`} fill={SHIRT[i]} />)}</g>],
    [6, <g key="g"><circle cx="9" cy="-10" r="4.6" fill="#EE4B7A" stroke="#fff" strokeWidth="1.2" /><circle cx="15" cy="-13" r="2.8" fill="#fff" /><path d="M5-16h7M12-19h7" stroke={LIT} strokeWidth="1.8" strokeLinecap="round" /></g>],
    [1, <g key="h"><path d="M-6-5v-14M-9-5h6" stroke="#E9E5FF" strokeWidth="1.6" /><circle cx="-6" cy="-20.5" r="2.4" fill="#C9C2FF" /></g>],
    [1, <g key="i"><path d="M-27 0v-6h54v6z" fill="#7B2A6E" /><path d="M-27-6h54v2h-54z" fill="#A5438F" /></g>],
    [3, <g key="j">{[-29, 20].map((x) => <g key={x}><rect x={x} y="-20" width="9" height="20" rx="1.4" fill="#241B4A" /><circle cx={x + 4.5} cy="-14.5" r="2.4" fill="#8B7BFF" /><circle cx={x + 4.5} cy="-6.5" r="3.4" fill="#8B7BFF" /></g>)}</g>],
    [8, <g key="k">{[-20, -12, -4, 4, 12, 20].map((x, i) => folk(x, 7 - (i % 2) * 2, i))}</g>],
    [7, <g key="y"><path d="M0-58l2.4 5 5.4.7-4 3.7 1 5.4L0-45.800l-4.800 2.600 1-5.400-4-3.700 5.400-.7z" fill="#FFC24B" /></g>],
  ],
  gym: [
    [6, <g key="a"><path d="M-17-24v-17h34v17z" fill="#1FA37F" />{windows([-13, -4, 5], [-37], 8, 9, '#BFF5E2')}</g>],
    [1, <g key="b"><path d="M-23 0v-25h46V0z" fill="#34D399" /><path d="M-23-25h46v3h-46z" fill="#0D8C7F" /></g>],
    [1, <path key="c" d="M-5 0v-13H5V0z" fill="#0B4F48" />],
    [3, <g key="d">{windows([-19, 9], [-14], 10, 9, '#BFF5E2')}<path d="M-14-5v-5M-17-10h6M14-5v-5M11-10h6" stroke="#0B4F48" strokeWidth="1.4" /></g>],
    [2, <g key="e"><rect x="-13" y="-21.500" width="26" height="6.500" rx="3" fill="#0B4F48" /><path d="M-6-18.200H6M-7-20.400v4.400M7-20.400v4.400M-9.500-19.500v2.600M9.500-19.500v2.600" stroke={LIT} strokeWidth="1.800" strokeLinecap="round" /></g>],
    [8, <g key="f"><path d="M-14-47h28" stroke="#E9E5FF" strokeWidth="2.6" /><path d="M-17-54v14M-13-52v10M17-54v14M13-52v10" stroke="#EE4B7A" strokeWidth="3.6" strokeLinecap="round" /></g>],
    [4, <g key="g"><path d="M-32 2v-13M-23 2v-13" stroke="#5B4B8A" strokeWidth="1.8" /><path d="M-36-11h17" stroke="#E9E5FF" strokeWidth="1.8" /><circle cx="-36" cy="-11" r="4" fill="#EE4B7A" /><circle cx="-19" cy="-11" r="4" fill="#EE4B7A" /></g>],
    [5, <g key="h"><path d="M24 2v-24h8" stroke="#5B4B8A" strokeWidth="2" fill="none" /><rect x="29.500" y="-20" width="6" height="14" rx="3" fill="#E5484D" /></g>],
    [7, <g key="i">{folk(-12, 7, 0)}<path d="M-18-3h12" stroke="#241B4A" strokeWidth="1.4" /><circle cx="-18" cy="-3" r="2.300" fill="#241B4A" /><circle cx="-6" cy="-3" r="2.300" fill="#241B4A" />{folk(12, 7, 3)}</g>],
  ],
  field: [
    [6, <g key="a"><path d="M-28-14v-12h56v12z" fill="#6C7CFF" /><path d="M-28-18h56M-28-22h56" stroke="#fff" strokeOpacity=".5" strokeWidth="1" /></g>],
    [7, <g key="b">{[-24, -16, -8, 0, 8, 16, 24].map((x, i) => folk(x, -18 - (i % 2) * 5, i))}</g>],
    [1, <path key="c" d="M-32 2-24-16h48l8 18z" fill="#2FBF83" />],
    [1, <path key="d" d="M-21-16-26-3l-2 5h9l3-18zM-8-16-10 2H0v-18zM8-16 10 2h10L16-16z" fill="#4DD69B" opacity=".6" />],
    [2, <g key="e" stroke="#fff" strokeWidth="1.2" fill="none"><path d="M-30 1-23-15h46l7 16z" /><path d="M0-15V1" /><ellipse cy="-7" rx="8" ry="4" /></g>],
    [3, <g key="f" stroke="#fff" strokeWidth="1.600" fill="#fff" fillOpacity=".25"><path d="M-29-1v-11l4.500-6v10z" /><path d="M29-1v-11l-4.500-6v10z" /></g>],
    [5, <g key="g">{[-33, 33].map((x) => <g key={x}><path d={`M${x} 0v-42`} stroke="#5B4B8A" strokeWidth="2" /><rect x={x - 6} y="-48" width="12" height="7" rx="1.500" fill={LIT} /><circle cx={x} cy="-44" r="11" fill={LIT} opacity=".22" className="animate-twinkle" /></g>)}</g>],
    [4, <g key="h" className="animate-hop"><circle cx="5" cy="-3" r="3" fill="#fff" /><path d="M5-4.600l1.500 1.100-.6 1.800H4.100l-.6-1.800z" fill="#241B4A" /></g>],
    [8, <g key="i"><rect x="-13" y="-44" width="26" height="13" rx="2" fill="#241B4A" /><path d="M-10-31v5M10-31v5" stroke="#241B4A" strokeWidth="2" /><path d="M-4.500-41.500h9v3q0 4-4.500 4.500-4.500-.5-4.500-4.500zM-1-34h2v1.600h-2z" fill="#FFC24B" /></g>],
  ],
  school: [
    [5, <g key="a"><path d="M-7-26v-20H7v20z" fill="#8E67F2" /><path d="M-9-46 0-56l9 10z" fill="#4E2BB8" /><circle cy="-38" r="4.600" fill="#fff" /><path d="M0-41v3h2.400" stroke="#4E2BB8" strokeWidth="1.200" fill="none" /></g>],
    [6, <g key="b"><path d="M0-56v-9" stroke="#E9E5FF" strokeWidth="1.300" /><path d="M0-65l9 2.800L0-59.500z" fill="#EE4B7A" /></g>],
    [3, <g key="c"><path d="M-32 0v-17h17V0z" fill="#A98BFA" /><path d="M-33-17h19v-3h-19z" fill="#4E2BB8" />{windows([-29, -22], [-12], 4.500, 6)}</g>],
    [4, <g key="d"><path d="M15 0v-17h17V0z" fill="#A98BFA" /><path d="M14-17h19v-3H14z" fill="#4E2BB8" />{windows([18, 25], [-12], 4.500, 6)}</g>],
    [1, <path key="e" d="M-17 0v-24h34V0z" fill="#C9B4FF" />],
    [1, <path key="f" d="M-20-24 0-35l20 11z" fill="#5B34C9" />],
    [1, <path key="g" d="M-4 0v-9a4 4 0 0 1 8 0v9z" fill="#4E2BB8" />],
    [2, <g key="h">{windows([-13, 8], [-20, -10], 5, 6)}<rect x="-2.500" y="-21" width="5" height="5" rx="2.500" fill={LIT} /></g>],
    [7, <g key="i"><rect x="-33" y="-4" width="19" height="9" rx="2" fill="#FFC24B" />{windows([-31, -26, -21], [-2.500], 3.600, 3.400, '#5B34C9')}<circle cx="-28" cy="5.500" r="2" fill="#241B4A" /><circle cx="-19" cy="5.500" r="2" fill="#241B4A" /></g>],
    [8, <g key="z">{folk(12, 7, 1)}{folk(20, 6, 2)}</g>],
  ],
  german: [
    [4, <g key="a"><path d="M14 0v-17h17V0z" fill="#FFE9C9" /><path d="M11-17 22.500-31 34-17z" fill="#8A3B1E" /><path d="M14-9h17M22.500-17V0" stroke="#7A4A22" strokeWidth="1.500" />{windows([16, 25], [-15], 4, 4.500)}</g>],
    [5, <g key="b"><path d="M-33 0v-37h13V0z" fill="#F3D9B0" /><path d="M-35-37-26.500-55-18-37z" fill="#3F7A5A" /><circle cx="-26.500" cy="-30" r="4" fill="#fff" stroke="#7A4A22" strokeWidth="1" /><path d="M-26.500-32.500v2.500h2" stroke="#7A4A22" strokeWidth="1" fill="none" /></g>],
    [1, <path key="c" d="M-18 0v-26h30V0z" fill="#FFF4E0" />],
    [2, <path key="d" d="M-18 0v-26h30V0M-18-13h30M-3-26V0M-18-26-3-13M12-26-3-13" stroke="#7A4A22" strokeWidth="2" fill="none" />],
    [1, <path key="e" d="M-7 0v-10H1V0z" fill="#7A3E12" />],
    [1, <g key="f"><path d="M-22-25-3-48l19 23z" fill="#B8492A" /><path d="M-17-31h28M-12-37H6" stroke="#8A3B1E" strokeWidth="1.300" /></g>],
    [3, <g key="g">{windows([-15, 4], [-11], 5, 6)}{windows([-5.500], [-36], 5, 6)}<path d="M-16-4.500h7M3-4.500h7" stroke="#EE4B7A" strokeWidth="2.400" strokeLinecap="round" strokeDasharray=".1 2.300" /></g>],
    [6, <g key="h"><path d="M-3-48v-14" stroke="#E9E5FF" strokeWidth="1.400" /><path d="M-3-62h13v3H-3z" fill="#1B1B2B" /><path d="M-3-59h13v3H-3z" fill="#E5484D" /><path d="M-3-56h13v3H-3z" fill="#FFC24B" /></g>],
    [7, <g key="i"><path d="M12-20h8" stroke="#3C3170" strokeWidth="1.400" /><path d="M14-15q-1-4 2.500-4t2.500 4-3 4-2-3M19-15q0 4-3 4" stroke="#C97B3D" strokeWidth="2" fill="none" strokeLinecap="round" /><ellipse cx="-22" cy="1" rx="4" ry="5" fill="#A8622E" /><path d="M-26-1h8M-26 3h8" stroke="#5A3A2A" strokeWidth="1" /></g>],
    [8, <g key="z">{folk(-12, 7, 1)}{folk(7, 7, 3)}</g>],
  ],
  pagoda: [
    [5, <g key="a"><path d="M-7-38v-9H7v9z" fill="#C8323A" /><path d="M-15-46q8-1 10-8H5q2 7 10 8 0-3 2-4-9-1-12-8h-10q-3 7-12 8 2 1 2 4z" fill="#1F7A5C" /></g>],
    [6, <g key="b"><path d="M0-58v-8" stroke="#FFC24B" strokeWidth="2" /><circle cy="-66" r="2.200" fill="#FFC24B" /></g>],
    [3, <g key="c"><path d="M-11-22v-12h22v12z" fill="#D8434A" />{windows([-7, 3], [-31], 4, 6)}</g>],
    [4, <path key="d" d="M-21-33q11-1 14-7H7q3 6 14 7 0-3 3-5-12 0-16-7H-8q-4 7-16 7 3 2 3 5z" fill="#2A9C7A" />],
    [1, <g key="e"><path d="M-16-3v-14h32v14z" fill="#E5484D" /><path d="M-22 1v-4h44v4z" fill="#D9D3F5" /><path d="M-4-3v-9h8v9z" fill="#6B1420" /></g>],
    [2, <g key="f"><path d="M-27-16q14-1 17-8h20q3 7 17 8 0-3 3-6-14 1-18-7h-24q-4 8-18 7 3 3 3 6z" fill="#34B98F" /><path d="M-13-3v-13M13-3v-13" stroke="#8A1C26" strokeWidth="2" /></g>],
    [7, <g key="g">{[-23, 23].map((x) => <g key={x} className="animate-float"><path d={`M${x}-18v4`} stroke="#FFC24B" strokeWidth="1" /><ellipse cx={x} cy="-10" rx="4" ry="4.600" fill="#FF5A4F" /><path d={`M${x - 2}-14.500h4M${x - 2}-5.500h4M${x}-5v3`} stroke="#FFC24B" strokeWidth="1.300" /></g>)}</g>],
    [8, <g key="h" transform="translate(-24 5)"><ellipse cy="-5" rx="5.500" ry="5" fill="#fff" /><circle cy="-12" r="4.600" fill="#fff" /><circle cx="-3.700" cy="-15.500" r="1.900" fill="#1B1B2B" /><circle cx="3.700" cy="-15.500" r="1.900" fill="#1B1B2B" /><circle cx="-1.800" cy="-12" r="1.300" fill="#1B1B2B" /><circle cx="1.800" cy="-12" r="1.300" fill="#1B1B2B" /><path d="M-5-6l-1 4M5-6l1 4" stroke="#1B1B2B" strokeWidth="2.800" strokeLinecap="round" /><path d="M7 0v-16M7-10l3-3M7-6l-2-2" stroke="#4DBD83" strokeWidth="1.500" /></g>],
  ],
  language: [
    [1, <g key="a"><path d="M-19 0v-22h38V0z" fill="#38BDF8" /><path d="M-22-22h44v3.500h-44z" fill="#1C5E9E" /></g>],
    [1, <g key="b"><path d="M-4 0v-10a4 4 0 0 1 8 0v10z" fill="#0E3A66" />{windows([-15, 9], [-15], 6, 7)}</g>],
    [6, <g key="c"><circle cy="-35" r="12" fill="#4DB8F0" /><path d="M-9-42q5-2 7 1t-1 5-6 0zM2-34q6-3 8 1t-4 7-5-3z" fill="#4DD69B" /><path d="M-12-35h24M0-47q-9 12 0 24M0-47q9 12 0 24" stroke="#fff" strokeOpacity=".5" strokeWidth="1" fill="none" /><path d="M0-23v2" stroke="#1C5E9E" strokeWidth="4" /></g>],
    [2, <g key="d"><path d="M-28 2v-24" stroke="#7A4A22" strokeWidth="2" /><path d="M-36-21h13l3 2.500-3 2.500h-13zM-20-14h-13l-3 2.500 3 2.500h13z" fill="#FFC24B" /></g>],
    [3, <path key="e" d="M-16-22v-14M-16-36h9v6h-9" stroke="#E9E5FF" strokeWidth="1.200" fill="#EE4B7A" />],
    [4, <path key="f" d="M16-22v-14M16-36h9v6h-9" stroke="#E9E5FF" strokeWidth="1.200" fill="#2DD4BF" />],
    [5, <g key="g"><path d="M27 2v-19" stroke="#E9E5FF" strokeWidth="1.200" /><path d="M27-17h8v5.500h-8z" fill="#8B7BFF" /></g>],
    [7, <g key="h"><path d="M-9-7q0-4 5-4t5 4-5 4l-3 2v-2.500q-2-.500-2-3.500z" fill="#fff" /><circle cx="-6" cy="-7" r=".8" fill="#1C5E9E" /><circle cx="-4" cy="-7" r=".8" fill="#1C5E9E" /><circle cx="-2" cy="-7" r=".8" fill="#1C5E9E" /></g>],
    [8, <g key="z">{folk(-10, 7, 0)}{folk(10, 7, 2)}</g>],
  ],
  lab: [
    [5, <g key="a"><rect x="17" y="-34" width="14" height="34" rx="2" fill="#3A3F8F" />{[-30, -24, -18, -12].map((y, i) => <g key={y}><path d={`M20 ${y}h8`} stroke="#8FA0FF" strokeWidth="2" /><circle cx="28" cy={y} r="1.100" fill={SHIRT[i]} className="animate-twinkle" style={{ animationDelay: `${i * 400}ms` }} /></g>)}</g>],
    [4, <g key="b"><path d="M-4-36v-17" stroke="#C9C2FF" strokeWidth="1.800" /><circle cx="-4" cy="-54" r="3" fill="#EE4B7A" className="animate-twinkle" /></g>],
    [1, <g key="c"><path d="M-24 0v-16q0-21 20-21t20 21V0z" fill="#6C7CFF" /><path d="M-24-16q0-21 20-21-14 5-14 21V0h-6z" fill="#8FA0FF" /></g>],
    [2, <g key="d"><path d="M-14-17a10 10 0 0 1 20 0z" fill="#BDE7FF" /><path d="M-4-27v10M-14-17H6" stroke="#4B45D6" strokeWidth="1.300" /></g>],
    [1, <path key="e" d="M-8 0v-10h8V0z" fill="#2A2E78" />],
    [3, <g key="f"><rect x="2" y="-13" width="12" height="9" rx="1.200" fill="#141845" /><path d="M4-10.500h5M4-8.500h8M4-6.500h3" stroke="#4DF0B4" strokeWidth="1.100" /><rect x="-21" y="-13" width="11" height="9" rx="1.200" fill="#141845" /><path d="M-18-6.500l3-4 2 2 2-3" stroke="#FFC24B" strokeWidth="1.100" fill="none" /></g>],
    [6, <g key="g"><path d="M24-34v-5" stroke="#C9C2FF" strokeWidth="1.800" /><path d="M16-48q0 10 11 10z" fill="#E9E5FF" /><path d="M20-44l6-6" stroke="#EE4B7A" strokeWidth="1.400" /></g>],
    [7, <g key="h" transform="translate(-29 5)"><rect x="-5" y="-12" width="10" height="9" rx="2" fill="#E9E5FF" /><rect x="-4.500" y="-20" width="9" height="7" rx="2" fill="#C9C2FF" /><circle cx="-1.800" cy="-16.500" r="1.200" fill="#2DD4BF" /><circle cx="1.800" cy="-16.500" r="1.200" fill="#2DD4BF" /><path d="M0-20v-3M-5-9l-3 3M5-9l3-4M-2.500-3v3M2.500-3v3" stroke="#8B7BFF" strokeWidth="1.700" strokeLinecap="round" /></g>],
    [8, <g key="i" transform="translate(8 6)"><rect x="-6" y="-13" width="12" height="10" rx="3" fill="#FFC24B" /><rect x="-5" y="-21" width="10" height="7.500" rx="3" fill="#FFD98A" /><path d="M-3-17.500h1.500M1.500-17.500H3" stroke="#3B1500" strokeWidth="1.600" /><path d="M-6-10-10-14M6-10l4-4M-3-3v3M3-3v3" stroke="#D2600F" strokeWidth="1.800" strokeLinecap="round" /><path d="M0-9.500l1 1.900 2 .3-1.500 1.400.4 2L0-4.900l-1.900 1 .4-2L-3-7.300l2-.3z" fill="#EE4B7A" /></g>],
  ],
  arcade: [
    [6, <g key="a"><path d="M0-30v-13" stroke="#C9C2FF" strokeWidth="3" /><circle cy="-47" r="6.500" fill="#EE4B7A" /><circle cx="-2" cy="-49" r="1.800" fill="#fff" opacity=".7" /></g>],
    [1, <path key="b" d="M-23 0v-31h46V0z" fill="#5B3FE0" />],
    [5, <path key="c" d="M-21.500-1v-28.500h43V-1" fill="none" stroke="#2DE8D0" strokeWidth="1.800" className="animate-twinkle" />],
    [1, <path key="d" d="M-6 0v-13H6V0z" fill="#241B4A" />],
    [2, <g key="e"><rect x="-15" y="-27" width="30" height="11" rx="5.500" fill="#241B4A" /><path d="M-10-21.500h6M-7-24.500v6" stroke={LIT} strokeWidth="1.900" /><circle cx="5" cy="-20" r="1.800" fill="#EE4B7A" /><circle cx="9.500" cy="-23" r="1.800" fill="#2DE8D0" /></g>],
    [3, <g key="f"><path d="M-20 1v-14l2-4h7l2 4V1z" fill="#EE4B7A" /><rect x="-18" y="-13" width="7" height="6" rx="1" fill="#BDE7FF" /><circle cx="-14.500" cy="-4" r="1.300" fill={LIT} /></g>],
    [4, <g key="g"><path d="M9 1v-14l2-4h7l2 4V1z" fill="#FB923C" /><rect x="11" y="-13" width="7" height="6" rx="1" fill="#BDE7FF" /><circle cx="14.500" cy="-4" r="1.300" fill={LIT} /></g>],
    [7, <g key="h" fill="#FFC24B">{[[-20, -38], [20, -38], [-12, -44], [12, -44]].map(([x, y]) => <path key={x} d={`M${x} ${y! - 4}l1.200 2.800 2.800 1.200-2.800 1.200-1.200 2.800-1.200-2.800-2.800-1.200 2.800-1.200z`} className="animate-twinkle" />)}</g>],
    [8, <g key="i" transform="translate(-31 4)"><path d="M-6-14h2v-2h2v2h4v-2h2v2h2v4h2v6h-2v3H4v-3h-8v3h-2v-3h-2v-6h2z" fill="#4DF0B4" /><path d="M-3-10h2v2.500h-2zM1-10h2v2.500H1z" fill="#241B4A" /></g>],
  ],
  bank: [
    [8, <g key="a"><path d="M14 3v-9q0-5 9-5t9 5v9z" fill="#A8622E" /><path d="M14-5h18" stroke="#FFC24B" strokeWidth="2" /><rect x="21" y="-6.500" width="4" height="5" rx="1" fill="#FFC24B" />{[17, 21, 25, 29].map((x) => <circle key={x} cx={x} cy="-10" r="2.400" fill="#FFD36B" />)}</g>],
    [7, <path key="b" d="M-10-38l-2-10 6 4 5-7 5 7 6-4-2 10z" fill="#FFC24B" />],
    [1, <g key="c"><path d="M-21 2v-8h7v8zM7 2v-8h7v8z" fill="#E0567F" /><ellipse cx="-3" cy="-20" rx="24" ry="17.500" fill="#FF8FB0" /><ellipse cx="-8" cy="-27" rx="12" ry="6" fill="#fff" opacity=".25" /></g>],
    [2, <g key="d"><path d="M13-33l9-6v12z" fill="#E0567F" /><ellipse cx="20" cy="-18" rx="6" ry="6.500" fill="#FFB3C9" /><circle cx="18.500" cy="-18" r="1.300" fill="#B8325E" /><circle cx="22" cy="-18" r="1.300" fill="#B8325E" /><circle cx="11" cy="-24" r="2" fill="#3A1B2A" /><path d="M-27-20q-6-1-5-6t5-1" stroke="#E0567F" strokeWidth="2" fill="none" /></g>],
    [2, <path key="e" d="M-9-36.500H3" stroke="#B8325E" strokeWidth="2.600" strokeLinecap="round" />],
    [6, <g key="f" className="animate-float"><circle cx="-3" cy="-46" r="6" fill="#FFC24B" stroke="#D2860F" strokeWidth="1.300" /><path d="M-3-49.500v7M-5-48h4M-5-44h4" stroke="#B4520F" strokeWidth="1.200" /></g>],
    ...([[3, -29, 3], [4, 24, 4], [5, -20, 6]] as const).map(([at, x, n]) => [at, <g key={`g${x}`}>{Array.from({ length: n }, (_, i) => <ellipse key={i} cx={x} cy={2 - i * 3} rx="5.500" ry="2.200" fill={i % 2 ? '#FFD36B' : '#F9A93B'} stroke="#C97B0F" strokeWidth=".6" />)}</g>] as const),
  ],
  studio: [
    [6, <g key="a" fill="none" strokeWidth="2.600">{['#EE4B7A', '#FFC24B', '#2DD4BF', '#6C8CFF'].map((c, i) => <path key={c} d={`M${-31 + i * 2.600}-8a${31 - i * 2.600} ${42 - i * 2.600} 0 0 1 ${62 - i * 5.200} 0`} stroke={c} />)}</g>],
    [1, <g key="b"><path d="M-20 0v-22h40V0z" fill="#FFF1E2" /><path d="M-23-21-6-35l29 14z" fill="#E0567F" /></g>],
    [2, <g key="c"><path d="M-3-31 14-22.500H-3z" fill="#BDE7FF" />{windows([-16], [-16], 9, 8, '#BDE7FF')}</g>],
    [1, <path key="d" d="M-3 0v-13h8V0z" fill="#8A2F5B" />],
    [4, <g key="e"><path d="M8-14q0-5 5.500-5t5.500 4-3 3-2 3-6-1z" fill="#C97B3D" /><circle cx="11" cy="-16" r="1.100" fill="#EE4B7A" /><circle cx="14" cy="-17" r="1.100" fill="#2DD4BF" /><circle cx="16.500" cy="-15" r="1.100" fill="#FFC24B" /></g>],
    [3, <g key="f"><path d="M-30 3l4-20 4 20M-26-17v18" stroke="#7A4A22" strokeWidth="1.700" fill="none" /><rect x="-32.500" y="-17" width="13" height="11" fill="#fff" stroke="#C97B3D" strokeWidth="1" /><path d="M-31-7.500l4-5 3 3 2-2 1.500 4z" fill="#4DBD83" /><circle cx="-22.500" cy="-14" r="1.300" fill="#FFC24B" /></g>],
    [5, <g key="g">{['#EE4B7A', '#2DD4BF', '#FFC24B'].map((c, i) => <g key={c}><rect x={12 + i * 6.500} y="-4" width="5.500" height="7" rx="1" fill="#D9D3F5" /><path d={`M${12 + i * 6.500}-4h5.500v2.500h-5.500z`} fill={c} /></g>)}</g>],
    [7, <g key="h"><path d="M-7 7l3-9 3 9" stroke="#3C3170" strokeWidth="1.400" fill="none" /><rect x="-9" y="-8" width="10" height="7" rx="1.500" fill="#241B4A" /><circle cx="-4" cy="-4.500" r="2.200" fill="#8FA0FF" /></g>],
    [8, <g key="i"><circle cy="-45" r="6.500" fill="#FFC24B" /><path d="M0-49l1.300 2.600 2.900.4-2.100 2 .5 2.900L0-42.500l-2.600 1.400.5-2.900-2.100-2 2.900-.4z" fill="#fff" />{folk(26, -5, 1)}</g>],
  ],
  greenhouse: [
    [6, <g key="a"><circle cx="24" cy="-46" r="7" fill="#FFC24B" />{[0, 45, 90, 135, 180, 225, 270, 315].map((r) => <path key={r} d="M0-10v-3" transform={`translate(24 -46) rotate(${r})`} stroke="#FFC24B" strokeWidth="1.800" strokeLinecap="round" />)}</g>],
    [1, <path key="b" d="M-27 1v-6h54v6z" fill="#D9C7A8" />],
    [2, <g key="c"><path d="M-14-5q-6-14-1-22 6 9 1 22M-14-5q-10-5-11-13 9 2 11 13M-14-5q8-5 9-13-9 2-9 13" fill="#2BA586" /></g>],
    [3, <g key="d">{([[4, -12, '#EE4B7A'], [10, -17, '#FFC24B'], [16, -11, '#B79BFF']] as const).map(([x, y, c]) => <g key={x}><path d={`M${x}-5V${y}`} stroke="#1F8A72" strokeWidth="1.500" /><circle cx={x} cy={y} r="3.600" fill={c} /><circle cx={x} cy={y} r="1.200" fill="#fff" /></g>)}</g>],
    [4, <path key="e" d="M-4-5v-17q0-3 3-3t3 3v17z" fill="#8FDcFF" opacity=".9" />],
    [1, <g key="f"><path d="M-24-5v-12q0-25 24-25t24 25v12z" fill="#BDF5E6" opacity=".35" stroke="#E9FFFA" strokeWidth="1.800" /><path d="M0-42V-5M-24-18h48M-13-38q-5 14-5 33M13-38q5 14 5 33" stroke="#E9FFFA" strokeWidth="1.200" fill="none" /></g>],
    [5, <g key="g" className="animate-float"><path d="M-22-46q-5-5-5 0t5 3q5 3 5-3t-5 0z" fill="#EE4B7A" /><path d="M-8-50q-4-4-4 0t4 2.500q4 2.500 4-2.500t-4 0z" fill="#8B7BFF" /></g>],
    [7, <g key="h"><path d="M-33 4v-15M-19 4v-15" stroke="#7A4A22" strokeWidth="2" /><path d="M-33-10q7 10 14 0" fill="#FFC24B" stroke="#D2860F" strokeWidth="1" /></g>],
    [8, <g key="z">{folk(14, 7, 2)}</g>],
  ],
  station: [
    [6, <g key="a" className="animate-float"><path d="M20-43a9 9 0 1 1 9.500 0L27-37h-4.500z" fill="#EE4B7A" /><path d="M22-43.500q-2.500-7 2.500-14 5 7 2.500 14z" fill="#FFC24B" /><rect x="22" y="-36" width="5" height="4" rx="1" fill="#8A5328" /></g>],
    [1, <g key="b"><path d="M-22-4v-20h40v20z" fill="#7FB4F2" /><path d="M-26-24h48l-5-9h-38z" fill="#2F6FCC" />{windows([-18, -9, 9], [-18], 5, 7)}<path d="M-2-4v-13h7v13z" fill="#1C3F7A" /></g>],
    [2, <g key="c"><path d="M-7-33v-9h10v9z" fill="#2F6FCC" /><path d="M-9-42l7-7 7 7z" fill="#1C3F7A" /><circle cx="-2" cy="-37.500" r="3.400" fill="#fff" /><path d="M-2-39.700v2.200h1.700" stroke="#1C3F7A" strokeWidth=".9" fill="none" /></g>],
    [1, <g key="d"><path d="M-31 5v-9h62v9z" fill="#B9AEDD" /><path d="M-31-4h62v2h-62z" fill="#FFC24B" /></g>],
    [5, <g key="e"><rect x="19" y="-12" width="8" height="8" rx="1.500" fill="#A8622E" /><path d="M21.500-12v-2h3v2" stroke="#5A3A2A" strokeWidth="1.200" fill="none" /><rect x="26" y="-9" width="6" height="5" rx="1" fill="#2DD4BF" /></g>],
    [4, <g key="f"><rect x="4" y="-9" width="22" height="13" rx="2" fill="#34D399" />{windows([7, 13, 19], [-6.500], 4.500, 4.500)}<circle cx="9" cy="5" r="2.400" fill="#241B4A" /><circle cx="21" cy="5" r="2.400" fill="#241B4A" /></g>],
    [3, <g key="g"><path d="M-27 4v-12h9v-6h11v6h9V4z" fill="#EE4B7A" /><path d="M-25-8v-6h4v6z" fill="#241B4A" /><rect x="-15.500" y="-11.500" width="6" height="5" rx="1" fill={LIT} /><circle cx="-21" cy="5" r="3" fill="#241B4A" /><circle cx="-12" cy="5" r="3" fill="#241B4A" /><circle cx="-3" cy="5" r="3" fill="#241B4A" /></g>],
    [7, <g key="h">{[[-23, -19, 3.500], [-27, -26, 4.500], [-22, -34, 5.500]].map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={r} fill="#fff" opacity=".7" className="animate-twinkle" />)}</g>],
    [8, <g key="z">{folk(-2, -3, 1)}{folk(12, -3, 0)}{folk(30, -3, 2)}</g>],
  ],
  cafe: [
    [1, <path key="a" d="M-21 0v-27h42V0z" fill="#FFF1E2" />],
    [2, <g key="b">{windows([-17], [-14], 13, 10)}<path d="M3 0v-14h10V0z" fill="#8A3B1E" /><circle cx="11" cy="-6" r="1" fill={LIT} /></g>],
    [1, <g key="c"><path d="M-25-18q0-10 5-10h40q5 0 5 10z" fill="#E5484D" />{[-15, -1, 13].map((x) => <path key={x} d={`M${x}-18q0-10 1-10h5q1 0 1 10z`} fill="#fff" />)}</g>],
    [5, <g key="d"><path d="M-9-41H7v6q0 6-8 6t-8-6z" fill="#8A3B1E" /><path d="M7-39q6 0 5 4t-6 3" stroke="#8A3B1E" strokeWidth="2.200" fill="none" /><path d="M-5-44q-2-3 0-5t0-5M1-44q-2-3 0-5t0-5" stroke="#fff" strokeOpacity=".8" strokeWidth="1.500" fill="none" className="animate-twinkle" /></g>],
    [6, <g key="e"><path d="M-33-32Q-22-20-18-28M33-32Q22-20 18-28" stroke="#3C3170" strokeWidth="1" fill="none" />{[[-29, -27], [-24, -24.500], [24, -24.500], [29, -27]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r="2" fill={SHIRT[i]} className="animate-twinkle" style={{ animationDelay: `${i * 300}ms` }} />)}</g>],
    [4, <g key="f"><path d="M-27 4v-23" stroke="#E9E5FF" strokeWidth="1.600" /><path d="M-37-16q10-13 20 0z" fill="#FFC24B" /><path d="M-30.500-16q3.500-11 7 0z" fill="#EE4B7A" /></g>],
    [3, <g key="g"><path d="M-34-3h14M-27-3v8" stroke="#A8622E" strokeWidth="2.200" /><path d="M-30-6h4v2.500h-4z" fill="#fff" /></g>],
    [7, <g key="h"><path d="M19 5v-7h13v7z" fill="#A8622E" /><path d="M21-2v-6h9v6z" fill="#FFB3C9" /><path d="M21-6h9" stroke="#fff" strokeWidth="1.600" /><circle cx="25.500" cy="-10" r="1.900" fill="#E5484D" /></g>],
    [8, <g key="z">{folk(-14, 7, 2)}{folk(8, 7, 0)}</g>],
  ],
  workshop: [
    [4, <g key="a"><path d="M13-24v-22h8v22z" fill="#8A5328" /><path d="M12-46h10v3H12z" fill="#5A3A2A" />{[[18, -52, 3.500], [22, -58, 4.500]].map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={r} fill="#fff" opacity=".6" className="animate-twinkle" />)}</g>],
    [1, <path key="b" d="M-23 0v-22h46V0z" fill="#E0954F" />],
    [1, <path key="c" d="M-24-22v-11l15 11v-11L6-22v-11l18 11z" fill="#A85B1E" />],
    [2, <g key="d"><path d="M3 0v-14h15V0z" fill="#5A3A2A" /><path d="M3-10h15M3-6h15" stroke="#8A5328" strokeWidth="1.200" />{windows([-19, -10], [-15], 6, 7)}</g>],
    [3, <g key="e" transform="translate(-9 -29)"><g className="animate-spinslow" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>{[0, 45, 90, 135].map((r) => <rect key={r} x="-1.800" y="-8.500" width="3.600" height="17" rx="1" fill="#FFC24B" transform={`rotate(${r})`} />)}<circle r="6" fill="#FFC24B" /><circle r="2.500" fill="#A85B1E" /></g></g>],
    [5, <g key="f"><path d="M-31 2v-48h27M-31-38l9-8" stroke="#FFC24B" strokeWidth="2.400" fill="none" /><path d="M-7-46v10" stroke="#3C3170" strokeWidth="1.200" /><rect x="-11" y="-36" width="8" height="6" fill="#6C8CFF" /></g>],
    [6, <g key="g"><rect x="21" y="-5" width="10" height="9" fill="#C97B3D" stroke="#7A4A22" strokeWidth="1" /><path d="M21-5l10 9M31-5l-10 9" stroke="#7A4A22" strokeWidth="1" /><rect x="23" y="-12" width="7" height="7" fill="#E0B07A" stroke="#7A4A22" strokeWidth="1" /></g>],
    [7, <g key="h"><path d="M-13-42l1.900 3.900 4.300.6-3.100 3 .7 4.300-3.800-2-3.800 2 .7-4.300-3.100-3 4.300-.6z" transform="translate(13 -6)" fill="#EE4B7A" /></g>],
    [8, <g key="z">{folk(-13, 7, 0)}{folk(0, 7, 3)}</g>],
  ],
};

const SPINE = ['#F0A04B', '#EE4B7A', '#6C8CFF', '#34B98F', '#8E67F2', '#38BDF8', '#E5484D'];
/** A torre dos livros: cada capítulo lido é mais um livro na pilha. */
function tower(parts: number, full: number, from: number): ReactNode {
  const h = Math.min(6.5, 52 / full);
  const top = -6 - parts * h;
  return (
    <>
      <path d="M-22 1v-4h44v4zM-19-3v-3h38v3z" fill="#D9D3F5" />
      {Array.from({ length: parts }, (_, i) => {
        const w = 30 - ((i * 7) % 5) - (i / full) * 6;
        const x = -w / 2 + ((i * 5) % 7) - 3;
        const y = -6 - (i + 1) * h;
        return (
          <g key={i} className={i >= from ? 'animate-pop' : undefined} style={i >= from ? { animationDelay: `${500 + Math.min(12, i - from) * 160}ms`, transformBox: 'fill-box', transformOrigin: '50% 100%' } : undefined}>
            <rect x={x} y={y} width={w} height={h - 0.25} rx={Math.min(1.4, h / 3)} fill={SPINE[i % SPINE.length]} />
            <path d={`M${x + w - 5} ${y + h * 0.18}h4.400v${h * 0.6}h-4.400z`} fill="#FFF6E5" />
            {h > 3 && <path d={`M${x + 4} ${y + 0.4}v${h - 1}`} stroke="#fff" strokeOpacity=".6" strokeWidth="1.300" />}
          </g>
        );
      })}
      <path d="M-4.500-3v-9a4.500 4.500 0 0 1 9 0v9z" fill="#5A2A12" stroke="#FFE29A" strokeWidth="1.200" />
      {parts >= full ? (
        <g>
          <path d={`M-14 ${top}L0 ${top - 13} 14 ${top}z`} fill="#B4520F" />
          <path d={`M0 ${top - 13}v-9l9 3-9 3`} fill="#FFC24B" stroke="#fff" strokeWidth=".9" />
        </g>
      ) : (
        <g className="animate-float">
          <path d={`M0 ${top - 3}q-4-3-9-2v-6q5-1 9 2 4-3 9-2v6q-5-1-9 2z`} fill="#fff" stroke="#8A3B1E" strokeWidth="1" />
          <path d={`M0 ${top - 9}v6`} stroke="#8A3B1E" strokeWidth="1" />
        </g>
      )}
    </>
  );
}

/** Desenha a construção. `from`: partes que já existiam na última visita; as novas sobem uma a uma. */
export function drawBuilding(b: Pick<Built, 'theme' | 'parts' | 'full' | 'doneAt'>, from = b.parts): ReactNode {
  const body =
    b.theme === 'tower'
      ? tower(b.parts, b.full, from)
      : DRAW[b.theme].map(([at, node], i) =>
          at > b.parts ? null : at > from ? (
            <g key={i} className="animate-pop" style={{ animationDelay: `${500 + (at - from - 1) * 420}ms`, transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
              {node}
            </g>
          ) : (
            <g key={i}>{node}</g>
          ),
        );
  if (!b.doneAt) return body;
  return (
    <>
      <path d="M-33 6v-5h66v5zM-29 1v-4h58v4z" fill="#C9891A" />
      <path d="M-33 1h66v1.500h-66zM-29-3h58v1.300h-58z" fill="#FFE9A8" />
      <g transform="translate(0 -3) scale(.9)" filter="url(#mp-gold)">{body}</g>
      {[[-28, -34, 0], [27, -44, 700], [20, -14, 1400]].map(([x, y, d]) => (
        <path key={x} d={`M${x} ${y! - 5}l1.400 3.600 3.600 1.400-3.600 1.400-1.400 3.600-1.400-3.600-3.600-1.400 3.600-1.400z`} fill="#fff" className="animate-twinkle" style={{ animationDelay: `${d}ms` }} />
      ))}
    </>
  );
}
/** O ouro dos monumentos. Precisa estar no mesmo svg de quem usa. */
export const Gold = () => (
  <filter id="mp-gold" colorInterpolationFilters="sRGB">
    <feColorMatrix values=".5 .55 .15 0 .16 .38 .45 .12 0 .06 .12 .16 .06 0 0 0 0 0 1 0" />
  </filter>
);

export function BuildingArt({ b, from, className = 'h-16 w-16' }: { b: Pick<Built, 'theme' | 'parts' | 'full' | 'doneAt'>; from?: number; className?: string }) {
  return (
    <svg viewBox="-40 -70 80 80" className={className} aria-hidden>
      <defs>
        <Gold />
      </defs>
      {b.parts ? drawBuilding(b, from) : <g opacity=".35">{drawBuilding({ ...b, parts: b.full > 8 ? 3 : 2 })}</g>}
    </svg>
  );
}

/** Os prêmios da sequência. */
export const PRIZE_DRAW: Record<Prize, ReactNode> = {
  lanterns: (
    <>
      <path d="M-19 0v-36M19 0v-36" stroke="#7A4A22" strokeWidth="2.400" strokeLinecap="round" />
      <path d="M-19-35Q0-23 19-35" stroke="#3C3170" strokeWidth="1.200" fill="none" />
      {[[-12, -31, '#EE4B7A'], [-4, -28.500, '#FFC24B'], [4, -28.500, '#2DD4BF'], [12, -31, '#8B7BFF']].map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x} cy={Number(y) + 5} r="6.500" fill={LIT} opacity=".3" className="animate-twinkle" style={{ animationDelay: `${i * 350}ms` }} />
          <ellipse cx={x} cy={Number(y) + 5} rx="3.400" ry="4.200" fill={String(c)} />
        </g>
      ))}
    </>
  ),
  campfire: (
    <>
      <circle cy="-10" r="18" fill="#FFB23E" opacity=".22" className="animate-twinkle" />
      <path d="M-11 0 9-6M11 0-9-6" stroke="#7A4A22" strokeWidth="4" strokeLinecap="round" />
      <g className="animate-float">
        <path d="M-8-5q-3-9 4-14 0 4 2 5 1-7 5-10 0 6 4 9t-1 10q-7 4-14 0z" fill="#FF7A2F" />
        <path d="M-3.500-4.500q-2-5 2-8 1 3 3.500 4t-.5 4.500q-2.500 1.500-5-.5z" fill="#FFE29A" />
      </g>
      <path d="M-22 1h9M13 1h9" stroke="#A8622E" strokeWidth="4.500" strokeLinecap="round" />
    </>
  ),
  carousel: (
    <>
      <path d="M-20 0v-4h40v4z" fill="#8E67F2" />
      <path d="M0-4v-24M-16-4v-22M16-4v-22M-8-4v-23M8-4v-23" stroke="#FFC24B" strokeWidth="1.500" />
      {[[-12, '#fff'], [0, '#FFB3C9'], [12, '#BDE7FF']].map(([x, c], i) => (
        <g key={i} className="animate-float" style={{ animationDelay: `${i * -900}ms` }}>
          <path d={`M${Number(x) - 5}-14h7l2-5 3 2-1 7h-1v4h-1.500v-4h-6v4h-1.500v-5z`} fill={String(c)} />
        </g>
      ))}
      <path d="M-22-26q22-3 44 0L0-41z" fill="#EE4B7A" />
      <path d="M-11-26.800 0-41 11-26.800q-11-1-22 0z" fill="#FFF1E2" />
      <path d="M-3.500-27.200 0-41l3.500 13.800z" fill="#EE4B7A" />
      <circle cy="-42" r="2.200" fill="#FFC24B" />
    </>
  ),
  wheel: (
    <>
      <path d="M-13 0 0-28 13 0M-16 0h32" stroke="#5B4B8A" strokeWidth="2.800" fill="none" strokeLinecap="round" />
      <g transform="translate(0 -28)">
        <g className="animate-spinslow" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
          <circle r="19" fill="none" stroke="#E9E5FF" strokeWidth="2" />
          {[0, 45, 90, 135].map((r) => <path key={r} d="M0-19V19" transform={`rotate(${r})`} stroke="#C9C2FF" strokeWidth="1" />)}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((r, i) => <circle key={r} cy="-19" r="4" transform={`rotate(${r})`} fill={SHIRT[i % 5]} />)}
        </g>
        <circle r="3" fill="#FFC24B" />
      </g>
    </>
  ),
  balloon: (
    <g className="animate-float">
      <path d="M-5-17-3-9h6l2-8" stroke="#7A4A22" strokeWidth="1.200" fill="none" />
      <path d="M-5-17Q-16-26-16-36a16 16 0 0 1 32 0Q16-26 5-17z" fill="#EE4B7A" />
      <path d="M-3-17q-8-19 3-35 11 16 3 35z" fill="#FFC24B" />
      <path d="M-15-40q15 6 30 0" stroke="#fff" strokeWidth="2.200" fill="none" />
      <rect x="-4.500" y="-9" width="9" height="7" rx="1.500" fill="#A8622E" />
    </g>
  ),
  dragon: (
    <>
      <path d="M-22-2q4-9 11-5t8-3-2-13q0-13 12-15 8-1 11 6l5 3-5 4q-6 2-8 0 5 9 0 18T-4 1t-18-3z" fill="#34B98F" />
      <path d="M-4-1q9-2 11-9t-3-14q-3-4-1-8" stroke="#BDF5C6" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M-3-22q-14-3-17-15 9 1 11 4 0-6 5-9 4 8 4 16z" fill="#8B7BFF" />
      <path d="M6-38l-2-6 6 4M12-38l1-6 4 6" fill="#FFC24B" />
      <circle cx="13" cy="-32.500" r="1.700" fill="#1B1B2B" />
      <path d="M23-30l8-2-4 3 5 2z" fill="#FF7A2F" className="animate-twinkle" />
    </>
  ),
  rocket: (
    <>
      <path d="M-14 0v-3h28v3z" fill="#5B4B8A" />
      <path d="M12-3v-32h4" stroke="#EE4B7A" strokeWidth="2.200" fill="none" />
      <path d="M-4-3q4 6 8 0z" fill="#FFB23E" className="animate-twinkle" />
      <path d="M-7-8l-6 6v-9l6-6zM7-8l6 6v-9l-6-6z" fill="#EE4B7A" />
      <path d="M-7-5v-24q0-12 7-18 7 6 7 18v24z" fill="#F4F1FF" />
      <path d="M-5.800-36Q-4-43 0-47q4 4 5.800 11z" fill="#EE4B7A" />
      <circle cy="-26" r="4" fill="#4DB8F0" stroke="#5B4B8A" strokeWidth="1.500" />
      <path d="M-7-12H7" stroke="#C9C2FF" strokeWidth="2" />
    </>
  ),
  castle: (
    <>
      <path d="M-22 0v-22h10V0zM12 0v-22h10V0z" fill="#F9B93B" />
      <path d="M-24-22-17-36l7 14zM10-22l7-14 7 14z" fill="#EE4B7A" />
      <path d="M-13 0v-17h26V0z" fill="#FFD36B" />
      <path d="M-13-17v-4h4v4h4v-4h3v4h4v-4h3v4h4v-4h4v4z" fill="#FFD36B" />
      <path d="M-6-20v-14H6v14z" fill="#FFC24B" />
      <path d="M-8-34 0-49l8 15z" fill="#8B7BFF" />
      <path d="M-4.500 0v-7a4.500 4.500 0 0 1 9 0v7z" fill="#8A5328" />
      <path d="M-18.500-15h3v5h-3zM15.500-15h3v5h-3zM-1.500-30h3v5h-3z" fill="#8A3B1E" />
      <path d="M0-49v-6l6 2-6 2" fill="#EE4B7A" stroke="#fff" strokeWidth=".7" />
    </>
  ),
};
