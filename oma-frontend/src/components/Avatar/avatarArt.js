// The default avatars: every account shows the picture of its kind instead of an uploaded photo. A man's and a woman's for
// the Admin, the Focal Person, the farmer and the fisherfolk; a mixed group for the farmers' and the fisherfolk cooperative.
// Drawn in the login picture's style and colours (salakot, terraces, the bangka, OMAg green). No screen and no network:
// avatarMarkup() returns the inside of a 120 x 120 SVG as a string (RoleAvatar.jsx draws it), avatarKeyFor() says which one
// an account gets.
const SK={a:['#C68A5E','#A86E46'],b:['#A86B42','#8A5433'],c:['#9C613A','#7E4A2C'],d:['#B9784A','#9A5E36']};
const HAIR='#2B211B',HAIR2='#3A2A20';
const salakot=(x,y,w)=>{const s=w/44;return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="22" cy="16.4" rx="19" ry="2" fill="#A88A45" opacity="0.6"/><path d="M1 15 Q22 11 43 15 L22 1 Z" fill="#D9B567" stroke="#A88A45" stroke-width="0.8"/><path d="M22 1 L43 15 Q34 12.6 27 12.2 Z" fill="#A88A45" opacity="0.35"/><path d="M1 15 Q22 11 43 15" stroke="#8C6A30" stroke-width="1" fill="none"/><g stroke="#B08F4B" stroke-width="0.55" fill="none"><path d="M22 2 L6 14"/><path d="M22 2 L11.5 13"/><path d="M22 2 L17 12.4"/><path d="M22 2 L22 12.2"/><path d="M22 2 L27 12.4"/><path d="M22 2 L32.5 13"/><path d="M22 2 L38 14"/><path d="M8.5 11 Q22 8.6 35.5 11"/><path d="M14 7 Q22 5.6 30 7"/></g><circle cx="22" cy="1.6" r="1.5" fill="#8C6A30"/></g>`};
function face(o){const[s,d]=SK[o.skin];const f=o.f;return `
<rect x="53" y="68" width="14" height="21" rx="6" fill="${d}"/><path d="M53 80 Q60 85 67 80 L67 84 Q60 88 53 84 Z" fill="#000" opacity="0.08"/>
<circle cx="43.6" cy="60" r="3.5" fill="${d}"/><circle cx="76.4" cy="60" r="3.5" fill="${d}"/><path d="M42.6 58.6 q1.6 1.4 0.4 3" stroke="${s}" stroke-width="0.8" fill="none"/><path d="M77.4 58.6 q-1.6 1.4 -0.4 3" stroke="${s}" stroke-width="0.8" fill="none"/>
<ellipse cx="60" cy="58" rx="16.2" ry="17.6" fill="${s}"/>
<path d="M69 45 C79 54 76 70 64 75.4 C71 67 73 57 69 45 Z" fill="${d}" opacity="0.3"/>
<path d="M${f?'50.6 53.2 Q54 50.8 57.6 52.6':'50 53.6 Q53.8 51.8 57.8 53'}" stroke="${HAIR}" stroke-width="${f?1.1:1.6}" fill="none" stroke-linecap="round"/><path d="M${f?'69.4 53.2 Q66 50.8 62.4 52.6':'70 53.6 Q66.2 51.8 62.2 53'}" stroke="${HAIR}" stroke-width="${f?1.1:1.6}" fill="none" stroke-linecap="round"/>
<ellipse cx="54" cy="58.6" rx="2.7" ry="${f?2.1:1.9}" fill="#FFFFFF"/><ellipse cx="66" cy="58.6" rx="2.7" ry="${f?2.1:1.9}" fill="#FFFFFF"/>
<circle cx="54.4" cy="58.8" r="1.55" fill="#2B1B12"/><circle cx="66.4" cy="58.8" r="1.55" fill="#2B1B12"/><circle cx="54.9" cy="58.2" r="0.5" fill="#FFF"/><circle cx="66.9" cy="58.2" r="0.5" fill="#FFF"/>
${f?'<path d="M51.2 57.4 L50 56.4 M68.8 57.4 L70 56.4 M51.6 56.8 Q54 55.6 56.6 56.8 M63.4 56.8 Q66 55.6 68.4 56.8" stroke="#2B1B12" stroke-width="0.8" fill="none" stroke-linecap="round"/>':''}
<path d="M60.2 59.4 Q62 63.6 59.6 64.8 Q58.6 65 58 64.4" stroke="${d}" stroke-width="1.1" fill="none" stroke-linecap="round"/>
${f?'<path d="M55.4 68 Q57.8 66.6 60 67.4 Q62.2 66.6 64.6 68 Q60 72.6 55.4 68 Z" fill="#C4625A"/><path d="M56.6 68.3 Q60 69.8 63.4 68.3" stroke="#9E4A43" stroke-width="0.6" fill="none"/><path d="M58 70.2 Q60 70.8 62 70.2" stroke="#E7A49B" stroke-width="0.6" fill="none"/>':'<path d="M55 68 Q60 72 65 68" stroke="#6E3522" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M57.5 71.4 Q60 72.4 62.5 71.4" stroke="'+d+'" stroke-width="0.8" fill="none"/>'}
<circle cx="50.2" cy="64.4" r="2.8" fill="#E8907A" opacity="${f?0.42:0.25}"/><circle cx="69.8" cy="64.4" r="2.8" fill="#E8907A" opacity="${f?0.42:0.25}"/>
${o.ear?'<circle cx="43.6" cy="64.4" r="1.3" fill="#E6CF84" stroke="#B08F4B" stroke-width="0.4"/><circle cx="76.4" cy="64.4" r="1.3" fill="#E6CF84" stroke="#B08F4B" stroke-width="0.4"/>':''}`}
const hair={
 mShort:c=>`<path d="M43.6 58 C41.4 43 50 37.6 60.6 38 C71.6 38 79 45 76.4 58 C75 50.6 70.8 46.6 64.4 46 C58 48 51.4 47.4 46.6 51.6 Z" fill="${c}"/><path d="M50 43 C55 40.6 63 40.4 69 43" stroke="#5A4535" stroke-width="1" fill="none" opacity="0.7"/><path d="M64.4 46 C68 44.4 72 45.4 74 48" stroke="#5A4535" stroke-width="0.8" fill="none" opacity="0.6"/>`,
 fBack:c=>`<path d="M41.6 58 C39.6 42 49 36 60 36 C71 36 80.4 42 78.4 58 C79.6 71 82.8 82 88 94 C78 99 42 99 32 94 C37.2 82 40.4 71 41.6 58 Z" fill="${c}"/><path d="M38 90 C42 80 42 70 42.6 62" stroke="#4A382B" stroke-width="0.9" fill="none" opacity="0.7"/><path d="M82 90 C78 80 78 70 77.4 62" stroke="#4A382B" stroke-width="0.9" fill="none" opacity="0.7"/>`,
 fFront:c=>`<path d="M43.4 57 C42.6 44 50.6 38.6 60 38.6 C70 38.6 78 44 76.6 56 C73.6 47.6 66.4 44.6 57.4 46.4 C51.6 47.8 46.8 51.6 43.4 57 Z" fill="${c}"/><path d="M48 46 C53 41.6 62 40.6 70 43.4" stroke="#5A4535" stroke-width="1" fill="none" opacity="0.7"/>`,
 braid:c=>`<g fill="${c}" stroke="#4A382B" stroke-width="0.6">${[0,1,2,3,4].map(i=>`<ellipse cx="${41-i*0.6}" cy="${74+i*6}" rx="${4.2-i*0.3}" ry="3.6"/>`).join('')}</g><path d="M38.4 102 l-1.6 5 M38.4 102 l1 5 M38.4 102 l-0.2 5.4" stroke="${c}" stroke-width="1.2" stroke-linecap="round"/><circle cx="38.4" cy="101" r="1.6" fill="#C0503A"/>`,
 pony:c=>`<path d="M73 50 C86 51 91 64 85 80 C84 70 80 62 72 58 Z" fill="${c}" stroke="#4A382B" stroke-width="0.6"/><circle cx="76" cy="52.4" r="2" fill="#2B6C46"/>`,
};
const bodies={
 polo:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#1B4D2E"/><path d="M16 124 C18 99 36 88 46 88.8 C40 97 37 110 38 124 Z" fill="#163F26"/><path d="M60 89 L60 108" stroke="#2B6C46" stroke-width="1"/><circle cx="60" cy="96" r="1" fill="#F4F1E8"/><circle cx="60" cy="102" r="1" fill="#F4F1E8"/><path d="M47 88 L58 99 L60 89 Z M73 88 L62 99 L60 89 Z" fill="#F4F1E8"/><path d="M85 108 l6 -2 l1 6 l-6 2 Z" fill="#2B6C46" stroke="#E6CF84" stroke-width="0.4"/>`,
 blazer:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#1B4D2E"/><path d="M52 88 L60 104 L68 88 Z" fill="#F4F1E8"/><path d="M52 88 C54 94 57 99 60 104 L56 124 L44 124 L46 98 Z M68 88 C66 94 63 99 60 104 L64 124 L76 124 L74 98 Z" fill="#163F26"/><path d="M49 92 L54 101 L48 103 Z M71 92 L66 101 L72 103 Z" fill="#2B6C46"/><circle cx="60" cy="96" r="1.5" fill="#E6CF84"/>`,
 lanyard:`<path d="M52 88 L58 115 M68 88 L62 115" stroke="#E6CF84" stroke-width="2.2"/><rect x="52" y="104" width="16" height="13" rx="2" fill="#FFF" stroke="#C9D6C9" stroke-width="0.6"/><rect x="52" y="104" width="16" height="4" rx="1.5" fill="#2B6C46"/><rect x="54.5" y="109.5" width="5" height="5" rx="1" fill="#C9D6C9"/><path d="M61 110.6 H66 M61 113.4 H65" stroke="#9BB0A0" stroke-width="0.9"/>`,
 vest:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#F4F1E8"/><path d="M50 88 L60 96 L70 88 L66 87 L60 92 L54 87 Z" fill="#E3DDCB"/><path d="M20 124 C22 100 34 91 49 89 L54 124 Z M100 124 C98 100 86 91 71 89 L66 124 Z" fill="#B79B6B"/><path d="M20 124 C22 100 34 91 49 89 L44 96 C38 104 36 114 36 124 Z" fill="#A2865A"/><rect x="29" y="104" width="11" height="9" rx="1.5" fill="#A2865A" stroke="#8C734B" stroke-width="0.5"/><rect x="80" y="104" width="11" height="9" rx="1.5" fill="#A2865A" stroke="#8C734B" stroke-width="0.5"/><path d="M29 106.6 H40 M80 106.6 H91" stroke="#8C734B" stroke-width="0.5"/>`,
 clip:`<g transform="rotate(-8 74 104)"><rect x="62" y="92" width="26" height="31" rx="2.5" fill="#8C6A3F"/><rect x="65" y="96" width="20" height="25" rx="1" fill="#FFF"/><rect x="70" y="90" width="10" height="5" rx="1.5" fill="#C9D3D8" stroke="#8E9EA6" stroke-width="0.5"/><path d="M67.5 101 l1.6 1.8 l3 -3.4 M67.5 107 l1.6 1.8 l3 -3.4 M67.5 113 l1.6 1.8 l3 -3.4" stroke="#2B6C46" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M74 101.6 H82 M74 107.6 H82 M74 113.6 H80" stroke="#B5C2B8" stroke-width="1.2"/></g><path d="M86 94 L94 86" stroke="#2E6FA3" stroke-width="2" stroke-linecap="round"/>`,
 workM:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#ECE6D3"/><path d="M16 124 C18 99 36 88 46 88.6 C40 96 37 108 38 124 Z" fill="#CFC5A8"/><path d="M50 88 L70 88 L62 99 L58 99 Z" fill="#C0503A"/><path d="M60 99 L56.6 107 L63.4 107 Z" fill="#A8432F"/><path d="M60 99 L60 124" stroke="#B9AE90" stroke-width="0.7"/><circle cx="60" cy="111" r="1" fill="#9C9172"/><circle cx="60" cy="118" r="1" fill="#9C9172"/>`,
 workF:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#C9677A"/><g stroke="#A84D62" stroke-width="1" opacity="0.8"><path d="M30 96 V124 M42 90 V124 M54 88 V124 M66 88 V124 M78 90 V124 M90 96 V124"/><path d="M18 108 H102 M17 118 H103 M26 98 H94"/></g><path d="M16 124 C18 99 36 88 46 88.6 C40 96 37 108 38 124 Z" fill="#000" opacity="0.12"/><path d="M50 88 C54 92 66 92 70 88" stroke="#F4F1E8" stroke-width="2.4" fill="none"/><path d="M70 88 C82 90 90 98 94 110 L86 112 C84 102 78 96 68 92 Z" fill="#F4F1E8"/><path d="M76 92 L72 104" stroke="#D8D2C0" stroke-width="0.6"/>`,
 fishM:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#D98E4A"/><path d="M16 124 C18 99 36 88 46 88.6 C40 96 37 108 38 124 Z" fill="#B9733A"/><path d="M51 88 C55 92.6 65 92.6 69 88" stroke="#F0D9B5" stroke-width="2.2" fill="none"/>`,
 fishF:`<path d="M16 124 C18 99 36 88 60 88 C84 88 102 99 104 124 Z" fill="#6FB3B8"/><path d="M16 124 C18 99 36 88 46 88.6 C40 96 37 108 38 124 Z" fill="#4E989E"/><path d="M51 88 C55 92.6 65 92.6 69 88" stroke="#E8F4F5" stroke-width="2.2" fill="none"/><path d="M84 92 C70 100 52 112 40 124" stroke="#8FA3A0" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M84 92 C70 100 52 112 40 124" stroke="#5C706D" stroke-width="0.7" stroke-dasharray="2 2" fill="none"/>`,
};
const bangus=`<g transform="translate(33 101) rotate(-6)"><path d="M0 0 C6 -7 22 -10 38 -8 C46 -7 50 -4 54 -1 L54 1 C50 4 46 7 38 8 C22 10 6 7 0 0 Z" fill="#CFE6EE" stroke="#6E93A6" stroke-width="0.8"/><path d="M20 -8.6 C24 -14 29 -14 32 -8.4 Z" fill="#B9D6E2" stroke="#6E93A6" stroke-width="0.6"/><path d="M52 0 L64 -9 L60 0 L64 9 Z" fill="#B9D6E2" stroke="#6E93A6" stroke-width="0.8"/><path d="M3 1 C14 6 30 7 44 5 C38 8 18 9 3 1 Z" fill="#FFF" opacity="0.55"/><path d="M8 -1 C24 -2 40 -2 52 -0.4" stroke="#6E93A6" stroke-width="0.5" fill="none" opacity="0.7"/><circle cx="7" cy="-1.6" r="1.7" fill="#0E3C56"/><circle cx="6.6" cy="-2" r="0.5" fill="#FFF"/><path d="M12 -5 C14 -1 14 2 12 5" stroke="#6E93A6" stroke-width="0.8" fill="none"/></g>`;
const bilao=`<g transform="translate(78 108)"><ellipse cx="0" cy="0" rx="22" ry="8" fill="#C9A24A" stroke="#8C6A30" stroke-width="0.8"/><ellipse cx="0" cy="-1" rx="18.4" ry="6" fill="#D9B567"/><g stroke="#B08F4B" stroke-width="0.5" fill="none"><ellipse cx="0" cy="-1" rx="13" ry="4.2"/><ellipse cx="0" cy="-1" rx="7" ry="2.2"/><path d="M-18 -1 H18 M0 -7 V5"/></g>${[[-10,-3,-8],[-1,-4,6],[8,-2,-4],[-4,1,10]].map(([x,y,r])=>`<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 0 C-3 -2.6 3 -2.6 6 0 C3 2.6 -3 2.6 -6 0 Z" fill="#CFE6EE" stroke="#6E93A6" stroke-width="0.5"/><path d="M6 0 L9 -2 L9 2 Z" fill="#B9D6E2"/><circle cx="-4" cy="-0.4" r="0.6" fill="#0E3C56"/></g>`).join('')}</g><circle cx="58" cy="108" r="3.8" fill="${SK.c[0]}"/><circle cx="99" cy="104" r="3.8" fill="${SK.c[0]}"/>`;
const bg={
 admin:`<rect width="120" height="120" fill="#EBF5EE"/><circle cx="96" cy="26" r="9" fill="#F4E7B8" opacity="0.8"/><g fill="#CFE6D2"><path d="M22 52 L60 31 L98 52 Z"/><rect x="24" y="52" width="72" height="44"/></g><path d="M22 52 L98 52" stroke="#B7D8B9" stroke-width="1.4"/><g fill="#EBF5EE"><rect x="30" y="58" width="6" height="32" rx="1"/><rect x="44" y="58" width="6" height="32" rx="1"/><rect x="70" y="58" width="6" height="32" rx="1"/><rect x="84" y="58" width="6" height="32" rx="1"/></g><circle cx="60" cy="44" r="4" fill="#EBF5EE" stroke="#B7D8B9" stroke-width="1"/><path d="M60 31 L60 15" stroke="#9BBFA0" stroke-width="1.4"/><path d="M60 15 L73 18.4 L60 22 Z" fill="#9BBFA0"/><path d="M0 100 C40 94 80 104 120 96 V120 H0 Z" fill="#B7D8B9"/>`,
 focal:`<rect width="120" height="120" fill="#E8F1E4"/><circle cx="24" cy="26" r="9" fill="#F4E7B8" opacity="0.85"/><path d="M0 70 C30 64 70 76 120 66 V120 H0 Z" fill="#D6E8C9"/><path d="M0 84 C30 78 70 90 120 80 V120 H0 Z" fill="#C6DDB9"/><path d="M0 96 C34 90 74 102 120 92 V120 H0 Z" fill="#AED09A"/><g stroke="#8DBA78" stroke-width="0.9" fill="none"><path d="M0 70 C30 64 70 76 120 66"/><path d="M0 84 C30 78 70 90 120 80"/><path d="M0 96 C34 90 74 102 120 92"/></g><g stroke="#8DBA78" stroke-width="1.2" stroke-linecap="round">${[8,18,28,92,102,112].map(x=>`<path d="M${x} 80 v-6 M${x} 80 l-3 -4 M${x} 80 l3 -4"/>`).join('')}</g>`,
 farmer:`<rect width="120" height="120" fill="#DCEFE0"/><circle cx="94" cy="24" r="10" fill="#F4E7B8"/><circle cx="94" cy="24" r="14" fill="#F4E7B8" opacity="0.35"/><path d="M0 62 C20 56 40 60 60 56 S100 52 120 58 V120 H0 Z" fill="#9CC98A" opacity="0.6"/><path d="M0 70 C30 64 80 76 120 66 V120 H0 Z" fill="#7FB36A"/><path d="M0 82 C34 76 78 88 120 78 V120 H0 Z" fill="#5E9E52"/><path d="M0 95 C34 89 80 101 120 91 V120 H0 Z" fill="#43833F"/><g stroke="#B7D8B9" stroke-width="0.9" fill="none" opacity="0.8"><path d="M0 70 C30 64 80 76 120 66"/><path d="M0 82 C34 76 78 88 120 78"/><path d="M0 95 C34 89 80 101 120 91"/></g><g stroke="#9BD08A" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M12 116 C10 100 6 92 0 86"/><path d="M14 116 C14 98 16 90 20 84"/><path d="M106 116 C108 100 112 92 118 86"/><path d="M104 116 C104 98 102 90 98 84"/></g><g stroke="#E6CF84" stroke-width="3.2" stroke-dasharray="0.01 3" stroke-linecap="round" fill="none"><path d="M20 84 C25 82 28 88 26 96"/><path d="M98 84 C93 82 90 88 92 96"/></g>`,
 fisher:`<rect width="120" height="120" fill="#D6ECF3"/><circle cx="24" cy="24" r="9" fill="#F4E7B8" opacity="0.9"/><path d="M78 42 Q86 36 94 42 M86 32 Q91 28 96 32" stroke="#7FB0C4" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M0 74 C20 70 40 78 60 74 S100 70 120 74 V120 H0 Z" fill="#2E7FA6"/><path d="M0 90 C20 86 40 94 60 90 S100 86 120 90 V120 H0 Z" fill="#1F6A8E"/><g stroke="#9BC1CF" stroke-width="1" fill="none" opacity="0.85"><path d="M0 74 C20 70 40 78 60 74 S100 70 120 74"/><path d="M0 82 C20 78 40 86 60 82 S100 78 120 82"/><path d="M0 98 C20 94 40 102 60 98 S100 94 120 98"/></g><path d="M12 72 L26 72 L24 77.6 L14 77.6 Z" fill="#F2EFE4"/><path d="M13 74.4 L25 74.4" stroke="#2E6FA3" stroke-width="0.9"/><path d="M13.6 76 L24.4 76" stroke="#C0392B" stroke-width="0.7"/><path d="M19 72 L19 60 L26 70.4 Z" fill="#FFF" stroke="#C9D6C9" stroke-width="0.5"/><path d="M19 60 L13 70.4 L19 70.4 Z" fill="#E8EFEF"/>`,
};
const frame=(c)=>`<circle cx="60" cy="60" r="52" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1"/><circle cx="60" cy="60" r="58.6" fill="none" stroke="${c}" stroke-width="2.8"/>`;
function person(o){
  let s='';
  if(o.hb) s+=o.hb;
  s+=o.body;
  s+=face(o);
  if(o.hf) s+=o.hf;
  if(o.hat) s+=o.hat;
  if(o.front) s+=o.front;
  return s;
}
const cap=`<path d="M42 55 C42 41 50 35 60 35 C70 35 78 41 78 55 Z" fill="#2B6C46"/><path d="M42 55 C42 41 50 35 56 35.4 C50 40 47.6 47 47 55 Z" fill="#1B4D2E"/><path d="M58 55 C70 52.4 84 53.4 91 57.6 C84 60 70 59 58 57.4 Z" fill="#1B4D2E"/><circle cx="60" cy="44" r="3.6" fill="#E6CF84"/><circle cx="60" cy="44" r="1.8" fill="#2B6C46"/><path d="M60 35 V40.4" stroke="#1B4D2E" stroke-width="0.6"/>`;
const bucket=`<path d="M41 53 C41 40 50 34.6 60 34.6 C70 34.6 79 40 79 53 Z" fill="#5C7A8A"/><path d="M41 53 C41 40 50 34.6 55 35 C50 40 47 46 46.4 53 Z" fill="#4A6574"/><path d="M34 53 C44 49.6 76 49.6 86 53 C80 57.6 40 57.6 34 53 Z" fill="#4A6574"/><path d="M42 47.6 C50 45.6 70 45.6 78 47.6" stroke="#7F9AA8" stroke-width="1.8" fill="none"/><path d="M40 52 C48 50 72 50 80 52" stroke="#3B5563" stroke-width="0.6" fill="none" stroke-dasharray="1.6 1.4"/>`;
const scarf=`<path d="M41.4 57 C39.4 41 49.4 35 60 35 C70.6 35 80.6 41 78.6 57 C73 49 66 46.6 60 46.6 C54 46.6 47 49 41.4 57 Z" fill="#2E6FA3"/><g fill="#9CC4E0">${[[48,42],[56,39],[64,39],[72,42],[52,46],[68,46],[60,43]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.1"/>`).join('')}</g><path d="M77 52 C84 54 88 60 86 68 L82 66 C83 60 81 56 76 55 Z" fill="#245D8A"/><path d="M80 60 C86 62 89 68 87 74" stroke="#2E6FA3" stroke-width="3" fill="none" stroke-linecap="round"/>`;
const AV={
 'admin-m':[bg.admin+person({skin:'a',f:0,body:bodies.polo+bodies.lanyard,hf:hair.mShort(HAIR)}),'#1B4D2E','Admin, man'],
 'admin-f':[bg.admin+person({skin:'d',f:1,ear:1,hb:hair.fBack(HAIR2),body:bodies.blazer+bodies.lanyard,hf:hair.fFront(HAIR2)}),'#1B4D2E','Admin, woman'],
 'focal-m':[bg.focal+person({skin:'c',f:0,body:bodies.vest,hat:cap,front:bodies.clip+`<circle cx="62" cy="108" r="3.8" fill="${SK.c[0]}"/>`}),'#2B6C46','Focal Person, man'],
 'focal-f':[bg.focal+person({skin:'a',f:1,ear:1,hb:hair.pony(HAIR2),body:bodies.vest,hf:hair.fFront(HAIR2),hat:cap,front:bodies.clip+`<circle cx="62" cy="108" r="3.8" fill="${SK.a[0]}"/>`}),'#2B6C46','Focal Person, woman'],
 'farmer-m':[bg.farmer+person({skin:'b',f:0,body:bodies.workM,hat:salakot(22,21,76)}),'#43833F','Farmer, man'],
 'farmer-f':[bg.farmer+person({skin:'d',f:1,ear:1,hb:hair.braid(HAIR),body:bodies.workF,hf:hair.fFront(HAIR),hat:salakot(22,21,76)}),'#43833F','Farmer, woman'],
 'fisher-m':[bg.fisher+person({skin:'c',f:0,body:bodies.fishM,hat:bucket,front:bangus+`<circle cx="35" cy="103" r="4" fill="${SK.c[0]}"/><circle cx="84" cy="97" r="4" fill="${SK.c[0]}"/>`}),'#1F6A8E','Fisherfolk, man'],
 'fisher-f':[bg.fisher+person({skin:'b',f:1,ear:1,body:bodies.fishF,hat:scarf,front:bilao}),'#1F6A8E','Fisherfolk, woman'],
};
const mini=(x,y,sc,inner)=>`<g transform="translate(${x} ${y}) scale(${sc}) translate(-60 -60)">${inner}</g>`;
AV['coop-farm']=[`<rect width="120" height="120" fill="#EBF5EE"/><circle cx="96" cy="22" r="8" fill="#F4E7B8"/><path d="M0 84 C30 78 80 90 120 80 V120 H0 Z" fill="#AED09A"/><path d="M0 96 C34 90 80 102 120 92 V120 H0 Z" fill="#8DBA78"/>`
 +mini(31,78,0.62,person({skin:'b',f:0,body:bodies.workM,hat:salakot(22,21,76)}))
 +mini(89,78,0.62,person({skin:'c',f:0,body:bodies.workM.replace('#ECE6D3','#CFE3EE').replace('#CFC5A8','#B5CEDD'),hat:salakot(22,21,76)}))
 +mini(60,72,0.78,person({skin:'d',f:1,ear:1,hb:hair.braid(HAIR),body:bodies.workF,hf:hair.fFront(HAIR),hat:salakot(22,21,76)}))
 +`<g stroke="#E6CF84" stroke-width="1.6" stroke-linecap="round" fill="none"><path d="M60 124 C58 114 52 110 46 106"/><path d="M60 124 C60 112 60 108 60 102"/><path d="M60 124 C62 114 68 110 74 106"/></g><g stroke="#E6CF84" stroke-width="3" stroke-dasharray="0.01 2.8" stroke-linecap="round" fill="none"><path d="M46 106 C42 102 42 98 46 96"/><path d="M60 102 C58 98 60 94 63 93"/><path d="M74 106 C78 102 78 98 74 96"/></g><path d="M54 115 H66" stroke="#7A5A2E" stroke-width="3" stroke-linecap="round"/>`,'#2B6C46','Farmers cooperative'];
AV['coop-fish']=[`<rect width="120" height="120" fill="#D6ECF3"/><circle cx="22" cy="22" r="8" fill="#F4E7B8"/>`
 +mini(32,70,0.6,person({skin:'c',f:0,body:bodies.fishM,hat:bucket}))
 +mini(88,70,0.6,person({skin:'b',f:1,ear:1,body:bodies.fishF.replace(/<path d="M84 92[^>]*>/g,''),hat:scarf}))
 +mini(60,64,0.72,person({skin:'a',f:0,body:bodies.fishM.replace('#D98E4A','#E0C25A').replace('#B9733A','#C3A645'),hat:salakot(22,21,76)}))
 +`<path d="M-4 104 C20 100 40 108 60 104 S100 100 124 104 V124 H-4 Z" fill="#1F6A8E"/><path d="M6 84 C16 88 104 88 114 82 C110 94 100 100 86 101 L32 101 C20 100 10 94 6 84 Z" fill="#F2EFE4" stroke="#7A7160" stroke-width="0.8"/><path d="M7 87 C18 91 102 91 113 85 L112 88.6 C100 94.6 20 94.6 8.4 90.6 Z" fill="#2E6FA3"/><path d="M9 91.6 C20 95.4 100 95.4 111 89.6 L110.2 91.4 C100 97.2 20 97.2 10 93.4 Z" fill="#C0392B"/><circle cx="104" cy="87" r="1.4" fill="#F2EFE4" stroke="#0E3C56" stroke-width="0.5"/><rect x="-4" y="99" width="128" height="4" rx="2" fill="#9A7748"/><path d="M0 104 C20 100 40 108 60 104 S100 100 120 104" stroke="#9BC1CF" stroke-width="1.2" fill="none"/><path d="M0 112 C20 108 40 116 60 112 S100 108 120 112" stroke="#9BC1CF" stroke-width="0.9" fill="none" opacity="0.7"/>`,'#1F6A8E','Fisherfolk cooperative'];

// What a key is called (the image's accessible name), e.g. "Farmer, woman".
export const AVATAR_KEYS = Object.keys(AV)
export const avatarLabel = (key) => (AV[key] || AV['admin-m'])[2]

// The inside of the avatar's SVG (viewBox 0 0 120 120). `clipId` must be unique on the page: the circle that crops the drawing.
export function avatarMarkup(key, clipId) {
  const [inner, ring] = AV[key] || AV['admin-m']
  return `<defs><clipPath id="${clipId}"><circle cx="60" cy="60" r="60"/></clipPath></defs><g clip-path="url(#${clipId})">${inner}</g>${frame(ring)}`
}

// Which avatar an account gets: by its kind, and for a person by Sex (a staff account's own field, a farmer's or fisherfolk's
// gender on their record). Anything not set shows the man's.
export function avatarKeyFor({ role, linkedRecordType, sex }) {
  const g = String(sex || '').toLowerCase() === 'female' ? 'f' : 'm'
  if (role === 'ADMIN') return `admin-${g}`
  if (role === 'EVALUATOR') return `focal-${g}`
  if (linkedRecordType === 'FARMERS_ORG') return 'coop-farm'
  if (linkedRecordType === 'FISHERFOLK_ORG') return 'coop-fish'
  if (linkedRecordType === 'FISHERFOLK') return `fisher-${g}`
  return `farmer-${g}`
}

// The same, for the signed-in account as /accounts/me/ returns it.
export const avatarKeyForUser = (user) => avatarKeyFor({
  role: user?.role,
  linkedRecordType: user?.linked_record_type,
  sex: user?.sex || user?.linked_record?.gender,
})
