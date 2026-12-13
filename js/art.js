/* Quiz Quest · illustrations.
   Every picture is an SVG string drawn in code, in the same "paper collage"
   style as Question Islands: flat paper colours, no gradients, and a thin ink
   outline printed slightly off-register (the translate(-2.5 -2.5) groups). */
window.ART = (function () {
  const INK = '#2F2E38';
  const C = {
    paper: '#FBF7EE', paper1: '#F7F1E5', sea: '#A9D8D3', seaD: '#8CC6C0', coral: '#D9826A', coralD: '#C46F58',
    mustard: '#E9C15F', mustardD: '#C99E3A', moss: '#7FAE8A', mossD: '#5F8F6B', kraft: '#C9AE86', kraftD: '#8A6E4B',
    stamp: '#B8533D', night: '#3B4A6B', blush: '#D9826A'
  };
  // off-register ink outline around the given path data
  const line = (d, w = 1.4) => `<g transform="translate(-2.5 -2.5)" fill="none" stroke="${INK}" stroke-width="${w}" opacity=".85" stroke-linejoin="round" stroke-linecap="round">${d}</g>`;

  /* ---------- Pip: the quiz host, a small round robot ----------
     mood: 'happy' (default) | 'talk' | 'cheer' | 'think' | 'oops' | 'wave' */
  function pip(o = {}) {
    const mood = o.mood || 'happy';
    const cheer = mood === 'cheer';
    const eyes = {
      happy: `<circle cx="55" cy="62" r="5" fill="${INK}"/><circle cx="85" cy="62" r="5" fill="${INK}"/><circle cx="56.6" cy="60.2" r="1.7" fill="${C.paper}"/><circle cx="86.6" cy="60.2" r="1.7" fill="${C.paper}"/>`,
      talk: `<circle cx="55" cy="62" r="5" fill="${INK}"/><circle cx="85" cy="62" r="5" fill="${INK}"/><circle cx="56.6" cy="60.2" r="1.7" fill="${C.paper}"/><circle cx="86.6" cy="60.2" r="1.7" fill="${C.paper}"/>`,
      wave: `<circle cx="55" cy="62" r="5" fill="${INK}"/><circle cx="85" cy="62" r="5" fill="${INK}"/><circle cx="56.6" cy="60.2" r="1.7" fill="${C.paper}"/><circle cx="86.6" cy="60.2" r="1.7" fill="${C.paper}"/>`,
      cheer: `<path d="M48 64 Q55 55 62 64 M78 64 Q85 55 92 64" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`,
      think: `<circle cx="57" cy="59" r="5" fill="${INK}"/><circle cx="87" cy="59" r="5" fill="${INK}"/><circle cx="58.8" cy="57.4" r="1.7" fill="${C.paper}"/><circle cx="88.8" cy="57.4" r="1.7" fill="${C.paper}"/><path d="M49 51 Q55 48 61 50" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
      oops: `<circle cx="55" cy="63" r="4" fill="${INK}"/><circle cx="85" cy="63" r="4" fill="${INK}"/><path d="M48 56 Q54 55 60 52 M92 56 Q86 55 80 52" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`
    }[mood] || '';
    const mouth = {
      happy: `<path d="M62 73 Q70 80 78 73" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
      wave: `<path d="M62 73 Q70 80 78 73" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
      talk: `<ellipse cx="70" cy="75" rx="6" ry="4.6" fill="${INK}"/><ellipse cx="70" cy="77" rx="3.4" ry="2" fill="${C.coral}"/>`,
      cheer: `<path d="M59 71 Q70 71 81 71 Q79 84 70 84 Q61 84 59 71 Z" fill="${INK}"/><path d="M63.5 79 Q70 76 76.5 79 Q74 83 70 83 Q66 83 63.5 79 Z" fill="${C.coral}"/>`,
      think: `<path d="M64 76 L76 74" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
      oops: `<path d="M61 77 Q65.5 72 70 77 Q74.5 82 79 77" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`
    }[mood] || '';
    const extra = mood === 'oops'
      ? `<path d="M110 40 C106 47 106 51 110 52 C114 51 114 47 110 40 Z" fill="${C.sea}" stroke="${INK}" stroke-width="1.2"/>`
      : mood === 'think'
      ? `<circle cx="114" cy="30" r="3" fill="${C.paper}" stroke="${INK}" stroke-width="1.2"/><circle cx="122" cy="20" r="4.2" fill="${C.paper}" stroke="${INK}" stroke-width="1.2"/><text x="122" y="23.5" text-anchor="middle" font-family="Huninn,sans-serif" font-size="8" fill="${INK}">?</text>`
      : cheer
      ? `<path d="M14 26 l3 7 l7 1 l-5 5 l1 7 l-6 -4 l-6 4 l1 -7 l-5 -5 l7 -1 Z" fill="${C.mustard}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M120 34 l2 5 l5 .6 l-4 3.4 l1 5 l-4 -2.6 l-4 2.6 l1 -5 l-4 -3.4 l5 -.6 Z" fill="${C.paper}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`
      : '';
    // arms: down & relaxed / one waving / both up
    const armL = cheer || mood === 'wave'
      ? (cheer ? 'M36 112 C24 104 18 94 16 82' : 'M36 114 C28 118 24 124 24 130')
      : 'M36 114 C28 118 24 124 24 130';
    const armR = cheer || mood === 'wave'
      ? 'M104 112 C116 104 122 94 124 82'
      : 'M104 114 C112 118 116 124 116 130';
    const handL = cheer ? [16, 80] : [24, 132];
    const handR = cheer || mood === 'wave' ? [124, 80] : [116, 132];
    return `<svg viewBox="0 0 140 160" role="img" aria-label="Pip the quiz robot">
    ${extra}
    <path d="M56 140 V152 M84 140 V152" stroke="${C.kraftD}" stroke-width="7" stroke-linecap="round"/>
    <ellipse cx="54" cy="154" rx="10" ry="5" fill="${C.night}"/><ellipse cx="86" cy="154" rx="10" ry="5" fill="${C.night}"/>
    <path d="${armL}" fill="none" stroke="${C.kraftD}" stroke-width="6" stroke-linecap="round"/>
    <path d="${armR}" fill="none" stroke="${C.kraftD}" stroke-width="6" stroke-linecap="round"/>
    <circle cx="${handL[0]}" cy="${handL[1]}" r="6.5" fill="${C.mustard}"/><circle cx="${handR[0]}" cy="${handR[1]}" r="6.5" fill="${C.mustard}"/>
    <rect x="34" y="96" width="72" height="48" rx="18" fill="${C.coral}"/>
    <path d="M42 102 Q70 98 98 102" fill="none" stroke="${C.coralD}" stroke-width="2"/>
    <circle cx="70" cy="121" r="13" fill="${C.paper}"/>
    <path d="M70 112 l2.6 5.6 l6 .7 l-4.5 4.1 l1.3 6 l-5.4 -3.1 l-5.4 3.1 l1.3 -6 l-4.5 -4.1 l6 -.7 Z" fill="${C.mustard}"/>
    <path d="M70 26 V12" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="70" cy="10" r="6.5" fill="${C.mustard}"/><circle cx="68" cy="8" r="2" fill="${C.paper}"/>
    <circle cx="20" cy="60" r="8" fill="${C.kraft}"/><circle cx="120" cy="60" r="8" fill="${C.kraft}"/>
    <rect x="20" y="24" width="100" height="74" rx="32" fill="${C.sea}"/>
    <path d="M30 36 Q44 28 60 28" fill="none" stroke="${C.paper}" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <rect x="32" y="38" width="76" height="50" rx="22" fill="${C.paper}"/>
    <circle cx="46" cy="74" r="5" fill="${C.blush}" opacity=".35"/><circle cx="94" cy="74" r="5" fill="${C.blush}" opacity=".35"/>
    ${eyes}${mouth}
    ${line(`<rect x="20" y="24" width="100" height="74" rx="32"/><rect x="34" y="96" width="72" height="48" rx="18"/><circle cx="70" cy="10" r="6.5"/><circle cx="20" cy="60" r="8"/><circle cx="120" cy="60" r="8"/>`)}
    </svg>`;
  }

  /* ---------- pack icons (64×64) ---------- */
  const ICONS = {
    math: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="6" y="34" width="22" height="22" rx="4" fill="${C.coral}"/><rect x="30" y="34" width="22" height="22" rx="4" fill="${C.mustard}"/><rect x="18" y="10" width="22" height="22" rx="4" fill="${C.sea}"/>
      <text x="17" y="51" text-anchor="middle" font-family="Huninn,sans-serif" font-size="15" fill="${INK}">1</text>
      <text x="41" y="51" text-anchor="middle" font-family="Huninn,sans-serif" font-size="15" fill="${INK}">2</text>
      <text x="29" y="27" text-anchor="middle" font-family="Huninn,sans-serif" font-size="15" fill="${INK}">3</text>
      <path d="M54 14 l2 4 l4 .5 l-3 3 l.8 4 l-3.8 -2 l-3.8 2 l.8 -4 l-3 -3 l4 -.5 Z" fill="${C.paper}" stroke="${INK}" stroke-width="1"/>
      ${line('<rect x="6" y="34" width="22" height="22" rx="4"/><rect x="30" y="34" width="22" height="22" rx="4"/><rect x="18" y="10" width="22" height="22" rx="4"/>', 1.3)}</svg>`,
    science: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M24 8 H40 M27 8 V26 L12 50 C9 55 12 58 17 58 H47 C52 58 55 55 52 50 L37 26 V8" fill="${C.paper}"/>
      <path d="M17.5 42 H46.5 L52 50 C55 55 52 58 47 58 H17 C12 58 9 55 12 50 Z" fill="${C.moss}"/>
      <circle cx="26" cy="49" r="3" fill="${C.paper}"/><circle cx="36" cy="52" r="2" fill="${C.paper}"/><circle cx="40" cy="46" r="2.4" fill="${C.paper}"/>
      <circle cx="44" cy="20" r="3" fill="${C.sea}" stroke="${INK}" stroke-width="1"/><circle cx="50" cy="11" r="4" fill="${C.sea}" stroke="${INK}" stroke-width="1"/>
      ${line('<path d="M23 8 H41 M27 8 V26 L12 50 C9 55 12 58 17 58 H47 C52 58 55 55 52 50 L37 26 V8"/>', 1.4)}</svg>`,
    words: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M6 14 C16 10 26 12 32 18 C38 12 48 10 58 14 V54 C48 50 38 52 32 58 C26 52 16 50 6 54 Z" fill="${C.paper}"/>
      <path d="M32 18 V58" stroke="${C.kraftD}" stroke-width="1.6"/>
      <text x="19" y="42" text-anchor="middle" font-family="Huninn,sans-serif" font-size="18" fill="${C.stamp}">A</text>
      <text x="45" y="42" text-anchor="middle" font-family="Huninn,sans-serif" font-size="18" fill="${C.night}">a</text>
      <path d="M50 4 V20 L54 16 L58 20 V4 Z" fill="${C.coral}"/>
      ${line('<path d="M6 14 C16 10 26 12 32 18 C38 12 48 10 58 14 V54 C48 50 38 52 32 58 C26 52 16 50 6 54 Z"/>', 1.4)}</svg>`,
    tv: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 6 L32 16 L44 4" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="6" y="16" width="52" height="38" rx="8" fill="${C.mustard}"/>
      <rect x="12" y="22" width="32" height="26" rx="6" fill="${C.sea}"/>
      <circle cx="22" cy="33" r="2.4" fill="${INK}"/><circle cx="33" cy="33" r="2.4" fill="${INK}"/><path d="M23 39 Q27.5 43 32 39" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="51" cy="28" r="3" fill="${C.coral}"/><circle cx="51" cy="38" r="3" fill="${C.paper}"/>
      <path d="M16 54 L12 60 M48 54 L52 60" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      ${line('<rect x="6" y="16" width="52" height="38" rx="8"/>', 1.4)}</svg>`,
    trophy: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M18 14 C6 14 6 32 20 32 M46 14 C58 14 58 32 44 32" fill="none" stroke="${C.mustardD}" stroke-width="4" stroke-linecap="round"/>
      <path d="M16 8 H48 V20 C48 32 40 38 32 38 C24 38 16 32 16 20 Z" fill="${C.mustard}"/>
      <path d="M28 38 H36 V48 H28 Z" fill="${C.mustardD}"/><rect x="18" y="48" width="28" height="10" rx="3" fill="${C.coral}"/>
      <path d="M32 14 l2.4 5 l5.4 .6 l-4 3.7 l1.1 5.4 l-4.9 -2.8 l-4.9 2.8 l1.1 -5.4 l-4 -3.7 l5.4 -.6 Z" fill="${C.paper}"/>
      ${line('<path d="M16 8 H48 V20 C48 32 40 38 32 38 C24 38 16 32 16 20 Z"/><rect x="18" y="48" width="28" height="10" rx="3"/>', 1.4)}</svg>`,
    globe: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="${C.sea}"/>
      <path d="M16 20 C22 18 26 22 24 28 C22 34 28 36 30 42 C31 48 26 52 22 50 C14 44 12 30 16 20 Z" fill="${C.moss}"/>
      <path d="M36 12 C42 14 46 18 44 22 C42 26 48 26 52 30 C54 36 52 42 48 46 C44 42 40 40 40 34 C40 28 34 26 34 20 C34 16 34 14 36 12 Z" fill="${C.moss}"/>
      <path d="M22 14 Q28 10 34 10" fill="none" stroke="${C.paper}" stroke-width="2.4" stroke-linecap="round"/>
      ${line('<circle cx="32" cy="32" r="24"/>', 1.4)}</svg>`,
    chinese: () => `<svg viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(-6 32 32)"><rect x="8" y="8" width="48" height="48" rx="8" fill="${C.paper}" stroke="${C.stamp}" stroke-width="3.4"/>
      <text x="32" y="45" text-anchor="middle" font-family="Iansui,'Kaiti TC',serif" font-size="34" fill="${C.stamp}">中</text></g></svg>`
  };
  // which icon each built-in pack uses; custom packs fall back to their emoji
  const PACK_ICON = { 'math-machine': 'math', science: 'science', english: 'words', cartoons: 'tv', challenge: 'trophy', world: 'globe', chinese: 'chinese', 'zh-quest': 'chinese' };
  function packIcon(packId) { const k = PACK_ICON[packId]; return k ? ICONS[k]() : ''; }

  /* ---------- small UI pieces ---------- */
  function star(on = true) {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6 l7.6 15.6 l17.2 2.4 l-12.4 12 l3 17 L32 45 l-15.4 8 l3 -17 l-12.4 -12 l17.2 -2.4 Z" fill="${on ? C.mustard : '#E3DACA'}"/>
      ${on ? `<path d="M24 22 L28 20" stroke="${C.paper}" stroke-width="3" stroke-linecap="round"/>` : ''}
      ${line('<path d="M32 6 l7.6 15.6 l17.2 2.4 l-12.4 12 l3 17 L32 45 l-15.4 8 l3 -17 l-12.4 -12 l17.2 -2.4 Z"/>', on ? 1.6 : 1.2)}</svg>`;
  }
  const speaker = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const home = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 L12 4 L20 11 V20 H14.5 V15 H9.5 V20 H4 Z" fill="${C.paper}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><rect x="10.3" y="15.5" width="3.4" height="4.5" fill="${C.coral}"/></svg>`;
  const gear = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.6 5-1.9-.4a7 7 0 0 1-.7 1.6l1.1 1.6-1.9 1.9-1.6-1.1a7 7 0 0 1-1.6.7l-.4 1.9h-2.8l-.4-1.9a7 7 0 0 1-1.6-.7l-1.6 1.1-1.9-1.9 1.1-1.6a7 7 0 0 1-.7-1.6l-1.9-.4v-2.8l1.9-.4a7 7 0 0 1 .7-1.6L4.8 6.5l1.9-1.9 1.6 1.1a7 7 0 0 1 1.6-.7l.4-1.9h2.8l.4 1.9a7 7 0 0 1 1.6.7l1.6-1.1 1.9 1.9-1.1 1.6a7 7 0 0 1 .7 1.6l1.9.4Z" fill="${C.paper}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  const lock = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="#E3DACA" stroke="${INK}" stroke-width="1.5"/><path d="M8 10 V7 a4 4 0 0 1 8 0 V10" fill="none" stroke="${INK}" stroke-width="1.5"/></svg>`;
  // Kahoot-style answer shapes, drawn instead of typed so they look the same everywhere
  const SHAPES = [
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 L21 19 H3 Z" fill="${C.paper}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 L21 12 L12 21 L3 12 Z" fill="${C.paper}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
    `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="${C.paper}" stroke="${INK}" stroke-width="1.8"/></svg>`,
    `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2" fill="${C.paper}" stroke="${INK}" stroke-width="1.8"/></svg>`
  ];
  const bigO = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="${C.paper}" stroke-width="16"/>${line('<circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="26"/>', 2.2)}</svg>`;
  const bigX = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M22 22 L78 78 M78 22 L22 78" stroke="${C.paper}" stroke-width="17" stroke-linecap="round"/>${line('<path d="M16 28 L28 16 L50 38 L72 16 L84 28 L62 50 L84 72 L72 84 L50 62 L28 84 L16 72 L38 50 Z"/>', 2.2)}</svg>`;
  const clock = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="${C.paper}" stroke="${INK}" stroke-width="1.6"/><path d="M12 9 V13 L15 15" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/><path d="M9 3 H15" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/></svg>`;

  return { pip, packIcon, star, speaker, home, gear, lock, SHAPES, bigO, bigX, clock, ICONS };
})();
