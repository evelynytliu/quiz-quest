/* Prize Machine: coins earned in quizzes crack open surprise capsules full
   of stickers. There is one machine per sticker series — finish a series
   and the next machine arrives. Rarer stickers glow harder, any pull can
   turn out ✨ shiny, duplicates pile up into golden tickets, and the golden
   machine only ever gives rare stickers. Per-player, stored via Store. */
window.Prizes = (function () {
  const EGG_COST = 10;               // the classic machine (home screen wiggle)
  const SHINY_ODDS = 1 / 20;

  // r: 1 common · 2 rare · 3 super rare · 4 legendary
  const SERIES = [
    { id: 1, name: 'Classic 經典', emoji: '🎁', cost: 10, theme: 'classic', stickers: [
      { e: '🐶', n: 'Puppy', r: 1 }, { e: '🐱', n: 'Kitten', r: 1 }, { e: '🐰', n: 'Bunny', r: 1 },
      { e: '🐹', n: 'Hamster', r: 1 }, { e: '🐸', n: 'Frog', r: 1 }, { e: '🐢', n: 'Turtle', r: 1 },
      { e: '🐝', n: 'Busy Bee', r: 1 }, { e: '🦋', n: 'Butterfly', r: 1 }, { e: '🐞', n: 'Ladybug', r: 1 },
      { e: '🐠', n: 'Rainbow Fish', r: 1 }, { e: '🦆', n: 'Ducky', r: 1 }, { e: '🐷', n: 'Piggy', r: 1 },
      { e: '🐮', n: 'Moo Cow', r: 1 }, { e: '🐵', n: 'Cheeky Monkey', r: 1 }, { e: '🍎', n: 'Shiny Apple', r: 1 },
      { e: '🍪', n: 'Cookie', r: 1 }, { e: '🧁', n: 'Cupcake', r: 1 }, { e: '🍩', n: 'Donut', r: 1 },
      { e: '⚽', n: 'Soccer Ball', r: 1 }, { e: '🏀', n: 'Basketball', r: 1 }, { e: '🚗', n: 'Race Car', r: 1 },
      { e: '🚂', n: 'Choo-Choo Train', r: 1 }, { e: '⛵', n: 'Sailboat', r: 1 }, { e: '🎈', n: 'Balloon', r: 1 },
      { e: '🦊', n: 'Clever Fox', r: 2 }, { e: '🐼', n: 'Panda', r: 2 }, { e: '🐨', n: 'Koala', r: 2 },
      { e: '🦁', n: 'Lion King', r: 2 }, { e: '🐙', n: 'Octopus', r: 2 }, { e: '🦉', n: 'Wise Owl', r: 2 },
      { e: '🐧', n: 'Penguin', r: 2 }, { e: '🦖', n: 'T-Rex', r: 2 }, { e: '🦕', n: 'Long-Neck Dino', r: 2 },
      { e: '🚀', n: 'Rocket Ship', r: 2 }, { e: '🛸', n: 'Flying Saucer', r: 2 }, { e: '🌈', n: 'Rainbow', r: 2 },
      { e: '🦄', n: 'Unicorn', r: 3 }, { e: '🐉', n: 'Dragon', r: 3 }, { e: '🧜‍♀️', n: 'Mermaid', r: 3 },
      { e: '🧚', n: 'Fairy', r: 3 }, { e: '🤖', n: 'Super Robot', r: 3 }, { e: '👑', n: 'Golden Crown', r: 3 },
      { e: '💎', n: 'Diamond', r: 3 }, { e: '🏆', n: 'Gold Trophy', r: 3 }
    ] },
    { id: 2, name: 'Ocean 海洋', emoji: '🐬', cost: 20, theme: 'ocean', stickers: [
      { e: '🦀', n: 'Crab', r: 1 }, { e: '🐚', n: 'Seashell', r: 1 }, { e: '🐡', n: 'Puffer Fish', r: 1 },
      { e: '🦐', n: 'Shrimp', r: 1 }, { e: '🐟', n: 'Little Fish', r: 1 }, { e: '🦑', n: 'Squid', r: 1 },
      { e: '🌊', n: 'Big Wave', r: 1 }, { e: '🏖️', n: 'Sandy Beach', r: 1 }, { e: '🏝️', n: 'Palm Island', r: 1 },
      { e: '⚓', n: 'Anchor', r: 1 }, { e: '🛶', n: 'Canoe', r: 1 }, { e: '🚤', n: 'Speedboat', r: 1 },
      { e: '🎣', n: 'Fishing Rod', r: 1 }, { e: '🐊', n: 'Crocodile', r: 1 },
      { e: '🐬', n: 'Dolphin', r: 2 }, { e: '🐳', n: 'Spouting Whale', r: 2 }, { e: '🦈', n: 'Shark', r: 2 },
      { e: '🦞', n: 'Lobster', r: 2 }, { e: '🧭', n: 'Compass', r: 2 }, { e: '🚢', n: 'Cruise Ship', r: 2 },
      { e: '🏴‍☠️', n: 'Pirate Flag', r: 3 }, { e: '🌅', n: 'Ocean Sunrise', r: 3 }, { e: '🐋', n: 'Blue Whale', r: 3 },
      { e: '🔱', n: 'Golden Trident', r: 4 }, { e: '🧜‍♂️', n: 'Merman King', r: 4 }
    ] },
    { id: 3, name: 'Space 太空', emoji: '🪐', cost: 20, theme: 'space', stickers: [
      { e: '🪐', n: 'Ringed Planet', r: 1 }, { e: '🌙', n: 'Crescent Moon', r: 1 }, { e: '⭐', n: 'Little Star', r: 1 },
      { e: '🌟', n: 'Glowing Star', r: 1 }, { e: '☄️', n: 'Comet', r: 1 }, { e: '🌍', n: 'Earth', r: 1 },
      { e: '🌕', n: 'Full Moon', r: 1 }, { e: '🔭', n: 'Telescope', r: 1 }, { e: '🛰️', n: 'Satellite', r: 1 },
      { e: '🌠', n: 'Shooting Star', r: 1 }, { e: '🌌', n: 'Milky Way', r: 1 }, { e: '✈️', n: 'Jet Plane', r: 1 },
      { e: '🎇', n: 'Sparkler', r: 1 }, { e: '🌞', n: 'Smiling Sun', r: 1 },
      { e: '👩‍🚀', n: 'Astronaut', r: 2 }, { e: '👨‍🚀', n: 'Space Captain', r: 2 }, { e: '👽', n: 'Friendly Alien', r: 2 },
      { e: '🌛', n: 'Sleepy Moon', r: 2 }, { e: '🛩️', n: 'Little Plane', r: 2 }, { e: '🎆', n: 'Fireworks', r: 2 },
      { e: '🌚', n: 'Moon Face', r: 2 },
      { e: '🌏', n: 'Blue Planet', r: 3 }, { e: '🎑', n: 'Moon Festival', r: 3 }, { e: '💫', n: 'Dizzy Star', r: 3 },
      { e: '☀️', n: 'Golden Sun', r: 4 }, { e: '👾', n: 'Space Invader', r: 4 }
    ] },
    { id: 4, name: 'Magic 魔法', emoji: '🔮', cost: 30, theme: 'magic', stickers: [
      { e: '🏰', n: 'Castle', r: 1 }, { e: '🔮', n: 'Crystal Ball', r: 1 }, { e: '🎩', n: 'Magic Hat', r: 1 },
      { e: '🍄', n: 'Magic Mushroom', r: 1 }, { e: '🌹', n: 'Rose', r: 1 }, { e: '🕯️', n: 'Candle', r: 1 },
      { e: '📜', n: 'Old Scroll', r: 1 }, { e: '🗝️', n: 'Old Key', r: 1 }, { e: '🧸', n: 'Teddy Bear', r: 1 },
      { e: '🎠', n: 'Carousel', r: 1 }, { e: '🎪', n: 'Circus Tent', r: 1 }, { e: '🧩', n: 'Puzzle Piece', r: 1 },
      { e: '🎭', n: 'Theatre Masks', r: 1 }, { e: '🎁', n: 'Gift Box', r: 1 },
      { e: '🧙', n: 'Wizard', r: 2 }, { e: '🧝', n: 'Elf', r: 2 }, { e: '🧞', n: 'Genie', r: 2 },
      { e: '🦸', n: 'Superhero', r: 2 }, { e: '🐲', n: 'Baby Dragon', r: 2 }, { e: '🦢', n: 'Swan', r: 2 },
      { e: '🦚', n: 'Peacock', r: 2 },
      { e: '👸', n: 'Princess', r: 3 }, { e: '🤴', n: 'Prince', r: 3 }, { e: '🧙‍♀️', n: 'Sorceress', r: 3 },
      { e: '🗡️', n: 'Magic Sword', r: 4 }, { e: '🛡️', n: 'Hero Shield', r: 4 }
    ] },
    { id: 5, name: 'Wild World 世界動物', emoji: '🦒', cost: 30, theme: 'wild', stickers: [
      { e: '🦒', n: 'Giraffe', r: 1 }, { e: '🦓', n: 'Zebra', r: 1 }, { e: '🦘', n: 'Kangaroo', r: 1 },
      { e: '🐘', n: 'Elephant', r: 1 }, { e: '🦛', n: 'Hippo', r: 1 }, { e: '🦏', n: 'Rhino', r: 1 },
      { e: '🐪', n: 'Camel', r: 1 }, { e: '🦙', n: 'Llama', r: 1 }, { e: '🐿️', n: 'Squirrel', r: 1 },
      { e: '🦔', n: 'Hedgehog', r: 1 }, { e: '🦇', n: 'Bat', r: 1 }, { e: '🐺', n: 'Wolf', r: 1 },
      { e: '🐻', n: 'Bear', r: 1 }, { e: '🐗', n: 'Boar', r: 1 },
      { e: '🦥', n: 'Sloth', r: 2 }, { e: '🦦', n: 'Otter', r: 2 }, { e: '🦩', n: 'Flamingo', r: 2 },
      { e: '🦃', n: 'Turkey', r: 2 }, { e: '🦡', n: 'Badger', r: 2 }, { e: '🐆', n: 'Leopard', r: 2 },
      { e: '🐅', n: 'Tiger', r: 2 },
      { e: '🦍', n: 'Gorilla', r: 3 }, { e: '🦧', n: 'Orangutan', r: 3 }, { e: '🦅', n: 'Eagle', r: 3 },
      { e: '🐯', n: 'Golden Tiger', r: 4 }, { e: '🦜', n: 'Rainbow Parrot', r: 4 }
    ] }
  ];
  // the golden machine: every unlocked series, rare and up, legendary odds doubled
  const GOLD = { id: 'gold', name: 'Golden 黃金', emoji: '🏆', cost: 50, theme: 'gold' };

  const WEIGHT = { 1: 10, 2: 5, 3: 3, 4: 3 };        // ≈ 3% legendary per pull
  const GOLD_WEIGHT = { 2: 4, 3: 3, 4: 3 };
  const RARITY = { 1: '⭐ 普通', 2: '⭐⭐ 稀有', 3: '⭐⭐⭐ 超稀有', 4: '🌈 傳說' };
  // sticker names, said and shown in Chinese
  const ZH_NAME = {"Puppy": "小狗狗", "Kitten": "小貓咪", "Bunny": "小兔子", "Hamster": "倉鼠", "Frog": "青蛙", "Turtle": "烏龜", "Busy Bee": "忙碌的蜜蜂", "Butterfly": "蝴蝶", "Ladybug": "瓢蟲", "Rainbow Fish": "彩虹魚", "Ducky": "小鴨子", "Piggy": "小豬", "Moo Cow": "哞哞牛", "Cheeky Monkey": "調皮猴子", "Shiny Apple": "亮亮的蘋果", "Cookie": "餅乾", "Cupcake": "杯子蛋糕", "Donut": "甜甜圈", "Soccer Ball": "足球", "Basketball": "籃球", "Race Car": "賽車", "Choo-Choo Train": "嘟嘟火車", "Sailboat": "帆船", "Balloon": "氣球", "Clever Fox": "聰明的狐狸", "Panda": "熊貓", "Koala": "無尾熊", "Lion King": "獅子王", "Octopus": "章魚", "Wise Owl": "聰明的貓頭鷹", "Penguin": "企鵝", "T-Rex": "暴龍", "Long-Neck Dino": "長脖子恐龍", "Rocket Ship": "火箭", "Flying Saucer": "飛碟", "Rainbow": "彩虹", "Unicorn": "獨角獸", "Dragon": "龍", "Mermaid": "美人魚", "Fairy": "小仙子", "Super Robot": "超級機器人", "Golden Crown": "金皇冠", "Diamond": "鑽石", "Gold Trophy": "金獎盃", "Crab": "螃蟹", "Seashell": "貝殼", "Puffer Fish": "河豚", "Shrimp": "蝦子", "Little Fish": "小魚", "Squid": "魷魚", "Big Wave": "大浪", "Sandy Beach": "沙灘", "Palm Island": "椰子島", "Anchor": "船錨", "Canoe": "獨木舟", "Speedboat": "快艇", "Fishing Rod": "釣竿", "Crocodile": "鱷魚", "Dolphin": "海豚", "Spouting Whale": "噴水鯨魚", "Shark": "鯊魚", "Lobster": "龍蝦", "Compass": "指南針", "Cruise Ship": "郵輪", "Pirate Flag": "海盜旗", "Ocean Sunrise": "海上日出", "Blue Whale": "藍鯨", "Golden Trident": "黃金三叉戟", "Merman King": "海王", "Ringed Planet": "土星", "Crescent Moon": "彎彎的月亮", "Little Star": "小星星", "Glowing Star": "發光的星星", "Comet": "彗星", "Earth": "地球", "Full Moon": "滿月", "Telescope": "望遠鏡", "Satellite": "人造衛星", "Shooting Star": "流星", "Milky Way": "銀河", "Jet Plane": "噴射機", "Sparkler": "仙女棒", "Smiling Sun": "微笑太陽", "Astronaut": "太空人", "Space Captain": "太空船長", "Friendly Alien": "友善的外星人", "Sleepy Moon": "想睡的月亮", "Little Plane": "小飛機", "Fireworks": "煙火", "Moon Face": "月亮臉", "Blue Planet": "藍色星球", "Moon Festival": "中秋賞月", "Dizzy Star": "暈暈的星星", "Golden Sun": "金太陽", "Space Invader": "太空怪獸", "Castle": "城堡", "Crystal Ball": "水晶球", "Magic Hat": "魔術帽", "Magic Mushroom": "魔法蘑菇", "Rose": "玫瑰", "Candle": "蠟燭", "Old Scroll": "古老卷軸", "Old Key": "古老鑰匙", "Teddy Bear": "泰迪熊", "Carousel": "旋轉木馬", "Circus Tent": "馬戲團帳篷", "Puzzle Piece": "拼圖", "Theatre Masks": "戲劇面具", "Gift Box": "禮物盒", "Wizard": "魔法師", "Elf": "小精靈", "Genie": "神燈精靈", "Superhero": "超級英雄", "Baby Dragon": "小龍寶寶", "Swan": "天鵝", "Peacock": "孔雀", "Princess": "公主", "Prince": "王子", "Sorceress": "女巫", "Magic Sword": "魔法劍", "Hero Shield": "勇者盾牌", "Giraffe": "長頸鹿", "Zebra": "斑馬", "Kangaroo": "袋鼠", "Elephant": "大象", "Hippo": "河馬", "Rhino": "犀牛", "Camel": "駱駝", "Llama": "羊駝", "Squirrel": "松鼠", "Hedgehog": "刺蝟", "Bat": "蝙蝠", "Wolf": "野狼", "Bear": "熊", "Boar": "山豬", "Sloth": "樹懶", "Otter": "水獺", "Flamingo": "紅鶴", "Turkey": "火雞", "Badger": "獾", "Leopard": "花豹", "Tiger": "老虎", "Gorilla": "大猩猩", "Orangutan": "紅毛猩猩", "Eagle": "老鷹", "Golden Tiger": "黃金老虎", "Rainbow Parrot": "彩虹鸚鵡"};
  const nm = x => ZH_NAME[x.n] || x.n;
  const sname = s => (String(s.name).match(/[\u3400-\u9fff]+/) || [s.name])[0];   // "Ocean 海洋" → 海洋

  // idle -> dispensing (knob turns, capsule drops) -> ready (tap to open) -> idle
  let phase = 'idle';
  let prize = null;        // { sticker, shiny, paidWithTicket }
  let resetTimer = null;
  let machine = SERIES[0]; // the machine on display

  const el = {
    coins: document.getElementById('prize-coins'),
    tickets: document.getElementById('prize-tickets'),
    ticketPill: document.getElementById('ticket-pill'),
    tabs: document.getElementById('machine-tabs'),
    title: document.getElementById('machine-title'),
    machine: document.getElementById('gacha-machine'),
    balls: document.getElementById('gacha-balls'),
    knob: document.getElementById('gacha-knob'),
    drop: document.getElementById('gacha-drop'),
    capsule: document.getElementById('gacha-capsule'),
    capSticker: document.getElementById('cap-sticker'),
    price: document.getElementById('gacha-price'),
    name: document.getElementById('egg-name'),
    rarity: document.getElementById('egg-rarity'),
    hint: document.getElementById('egg-hint'),
    count: document.getElementById('sticker-count'),
    book: document.getElementById('sticker-book'),
    dupeCount: document.getElementById('dupe-count')
  };

  /* ---------- which series are open ---------- */
  function seriesComplete(s) {
    const owned = Store.getStickers();
    return s.stickers.every(x => owned[x.e]);
  }
  // a series opens once the one before it is complete
  function seriesOpen(s) {
    const i = SERIES.indexOf(s);
    return i <= 0 || seriesComplete(SERIES[i - 1]);
  }
  function openSeries() { return SERIES.filter(seriesOpen); }
  function allStickers() { return [].concat.apply([], SERIES.map(s => s.stickers)); }
  function findSticker(e) { return allStickers().find(s => s.e === e); }

  function pool() {
    if (machine === GOLD) return [].concat.apply([], openSeries().map(s => s.stickers)).filter(s => s.r >= 2);
    return machine.stickers;
  }
  function pick() {
    const list = pool();
    const w = machine === GOLD ? GOLD_WEIGHT : WEIGHT;
    let total = 0;
    list.forEach(s => { total += w[s.r] || 0; });
    let roll = Math.random() * total;
    for (const s of list) {
      roll -= w[s.r] || 0;
      if (roll < 0) return s;
    }
    return list[0];
  }

  /* ---------- rendering ---------- */
  const BALL_COLORS = {
    classic: ['#ec5f49', '#4f88d6', '#f3c64c', '#3aa86a', '#9a6bd0', '#f08cae'],
    ocean: ['#4f88d6', '#74c5c0', '#2f9bd6', '#7fd3f2', '#3aa86a', '#fffdf8'],
    space: ['#8a7fda', '#4f5bd6', '#f3c64c', '#2c2f6b', '#f08cae', '#74c5c0'],
    magic: ['#9a6bd0', '#f3a0bb', '#e6b03f', '#8a7fda', '#ec5f49', '#f3c64c'],
    wild: ['#e8850c', '#3aa86a', '#c98a4b', '#f3c64c', '#8b5a2b', '#a6d36b'],
    gold: ['#f5c045', '#ffe08a', '#e6b03f', '#fff3cf', '#f0b429', '#ffd166']
  };
  function fillDome() {
    if (!el.balls) return;
    el.balls.innerHTML = '';
    const colors = BALL_COLORS[machine.theme] || BALL_COLORS.classic;
    for (let i = 0; i < 14; i++) {
      const b = document.createElement('span');
      b.className = 'gacha-ball';
      const c1 = colors[i % colors.length];
      b.style.background = `linear-gradient(160deg, ${c1} 50%, #fffdf8 50%)`;
      b.style.setProperty('--jig', (Math.random() * 0.6 + 0.7).toFixed(2) + 's');
      b.style.left = (4 + (i % 5) * 19 + Math.random() * 4) + '%';
      b.style.bottom = (2 + Math.floor(i / 5) * 26 + Math.random() * 8) + '%';
      el.balls.appendChild(b);
    }
  }

  function renderCoins() {
    el.coins.textContent = Store.getCoins();
    const t = Store.getTickets();
    el.tickets.textContent = t;
    el.ticketPill.classList.toggle('has', t > 0);
    if (el.dupeCount) el.dupeCount.textContent = Store.getDupes();
  }

  function machineCost() {
    if (machine === GOLD && Store.getTickets() > 0) return 0;   // a ticket pays
    return machine.cost;
  }
  function renderHint() {
    const cost = machineCost();
    if (machine === GOLD && cost === 0) el.hint.textContent = '🎟️ 你有金色彩券！轉一轉，免費拿稀有扭蛋！';
    else el.hint.textContent = Store.getCoins() >= cost
      ? '轉一轉，拿一顆扭蛋！'
      : '要 💰' + cost + ' 才能轉，去玩遊戲賺金幣吧！';
  }

  function renderTabs() {
    el.tabs.innerHTML = '';
    SERIES.concat([GOLD]).forEach(s => {
      const open = s === GOLD || seriesOpen(s);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'machine-tab theme-' + s.theme + (s === machine ? ' active' : '') + (open ? '' : ' locked');
      const done = s !== GOLD && seriesComplete(s);
      b.innerHTML = '<span class="mt-emoji">' + (open ? s.emoji : '🔒') + '</span>'
        + '<span class="mt-name">' + sname(s) + '</span>'
        + '<span class="mt-cost">' + (open ? (s === GOLD ? '💰50 / 🎟️' : '💰' + s.cost) + (done ? ' ✅' : '') : '先收齊 ' + SERIES[SERIES.indexOf(s) - 1].emoji) + '</span>';
      b.addEventListener('click', () => {
        Sfx.tap();
        if (!open) {
          const prev = SERIES[SERIES.indexOf(s) - 1];
          el.hint.textContent = '🔒 收齊' + sname(prev) + '的貼紙，才會打開' + sname(s) + '扭蛋機！';
          Sfx.speakZh('先收齊' + sname(prev) + '的貼紙喔！');
          return;
        }
        if (phase !== 'idle') return;
        machine = s;
        refresh();
      });
      el.tabs.appendChild(b);
    });
  }

  function renderMachine() {
    el.machine.className = 'gacha-machine theme-' + machine.theme;
    el.title.textContent = machine.emoji + ' ' + sname(machine) + (machine === GOLD ? '扭蛋機：只出稀有以上！' : '系列');
    el.price.textContent = machine === GOLD ? (Store.getTickets() > 0 ? '🎟️ 1' : '50') : String(machine.cost);
    fillDome();
  }

  function renderBook() {
    const owned = Store.getStickers();
    const shiny = Store.getShiny();
    const buddy = Store.getBuddy();
    let have = 0, total = 0;
    el.book.innerHTML = '';
    SERIES.forEach((s, si) => {
      const open = seriesOpen(s);
      const got = s.stickers.filter(x => owned[x.e]).length;
      if (open) { have += got; total += s.stickers.length; }
      const sec = document.createElement('section');
      sec.className = 'book-series theme-' + s.theme + (open ? '' : ' locked');
      const head = document.createElement('div');
      head.className = 'book-head';
      head.innerHTML = '<span class="bh-emoji">' + s.emoji + '</span><span class="bh-name">第 ' + s.id + ' 彈 · ' + sname(s) + '</span>'
        + '<span class="bh-prog">' + (open ? (got === s.stickers.length ? '🏅 收齊了！' : got + ' / ' + s.stickers.length) : '🔒 先收齊第 ' + (s.id - 1) + ' 彈') + '</span>';
      sec.appendChild(head);
      const grid = document.createElement('div');
      grid.className = 'sticker-grid';
      s.stickers.forEach(x => {
        const n = open ? (owned[x.e] || 0) : 0;
        const sh = open ? (shiny[x.e] || 0) : 0;
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'sticker' + (n ? ' owned' : ' locked')
          + (x.r === 2 ? ' rare' : x.r === 3 ? ' epic' : x.r === 4 ? ' legend' : '')
          + (sh ? ' shiny' : '') + (n && buddy === x.e ? ' buddy' : '');
        d.textContent = n ? x.e : '❓';
        d.title = n ? (sh ? '閃亮' : '') + nm(x) : '???';
        if (n > 1) {
          const c = document.createElement('span');
          c.className = 'st-count'; c.textContent = 'x' + n;
          d.appendChild(c);
        }
        if (sh) {
          const c = document.createElement('span');
          c.className = 'st-shiny'; c.textContent = '✨';
          d.appendChild(c);
        }
        if (n && buddy === x.e) {
          const t = document.createElement('span');
          t.className = 'st-buddy-tag'; t.textContent = '好朋友';
          d.appendChild(t);
        }
        if (n) d.addEventListener('click', () => {
          Sfx.pop();
          const cur = Store.getBuddy();
          Store.setBuddy(cur === x.e ? '' : x.e);   // tap again to unset
          if (Store.getBuddy()) Sfx.speakZh(nm(x) + '現在是你的好朋友了！');
          renderBook();
        });
        grid.appendChild(d);
      });
      sec.appendChild(grid);
      el.book.appendChild(sec);
    });
    el.count.textContent = have + ' / ' + total;
  }

  function resetMachine() {
    clearTimeout(resetTimer);
    phase = 'idle';
    prize = null;
    el.machine.classList.remove('shaking', 'deny');
    el.knob.classList.remove('turning');
    el.drop.classList.add('hidden');
    el.drop.classList.remove('falling');
    el.capsule.classList.add('hidden');
    el.capsule.classList.remove('landed', 'open', 'r2', 'r3', 'r4', 'shiny');
    el.capSticker.textContent = '';
  }

  // step 1: turn the knob — a capsule rattles down the chute
  function turnKnob() {
    if (phase !== 'idle') return;
    const cost = machineCost();
    if (Store.getCoins() < cost) {
      el.machine.classList.remove('deny'); void el.machine.offsetWidth; el.machine.classList.add('deny');
      Sfx.wrong();
      renderHint();
      return;
    }
    phase = 'dispensing';
    el.name.textContent = '';
    el.rarity.textContent = '';
    el.rarity.className = 'egg-rarity';
    let ticket = false;
    if (cost === 0) ticket = Store.useTicket();
    else Store.addCoins(-cost);
    renderCoins();
    el.hint.textContent = '🌀 喀啦喀啦…出來了！';

    const sticker = pick();
    prize = { sticker, shiny: Math.random() < SHINY_ODDS, ticket };
    el.knob.classList.add('turning');
    el.machine.classList.add('shaking');
    Sfx.beep(); setTimeout(() => Sfx.beep(), 300); setTimeout(() => Sfx.beep(), 600);

    // the capsule appears in the chute and drops
    setTimeout(() => {
      el.drop.className = 'gacha-drop r' + sticker.r;
      el.drop.classList.add('falling');
      Sfx.pop();
    }, 750);

    // then rolls out as a big capsule, ready to open
    setTimeout(() => {
      el.knob.classList.remove('turning');
      el.machine.classList.remove('shaking');
      el.drop.classList.add('hidden');
      el.capsule.className = 'gacha-capsule landed r' + sticker.r + (prize.shiny ? ' shiny' : '');
      el.capSticker.textContent = '';
      el.hint.textContent = sticker.r === 4 ? '🌈 裡面在發光…快點開它！'
        : '👆 點一下扭蛋，打開它！';
      Sfx.coin();
      if (sticker.r === 4) Sfx.fanfare();
      phase = 'ready';
    }, 1500);
  }

  // step 2: tap the capsule — it cracks open and the sticker pops out
  function openCapsule() {
    if (phase !== 'ready' || !prize) return;
    phase = 'open';
    const s = prize.sticker;
    const isNew = Store.addSticker(s.e) === 1;
    let newShiny = false;
    if (prize.shiny) newShiny = Store.addShiny(s.e) === 1;
    // a duplicate that isn't a new shiny goes into the ticket pile
    let ticketMade = false;
    if (!isNew && !newShiny) ticketMade = Store.addDupe();
    const wasComplete = seriesComplete(machine === GOLD ? SERIES[0] : machine);
    el.capSticker.textContent = s.e;
    el.capsule.classList.add('open');
    const shinyTag = prize.shiny ? '閃亮' : '';
    el.name.textContent = isNew ? '✨ 新的！' + shinyTag + nm(s)
      : newShiny ? '✨ 閃亮版' + nm(s) + '！'
      : '又是' + nm(s) + '！' + (ticketMade ? '🎟️ 換到一張金色彩券！' : '離 🎟️ 更近一步');
    el.rarity.textContent = RARITY[s.r];
    el.rarity.className = 'egg-rarity r' + s.r;
    Sfx.coin();
    if (s.r === 4) {
      Sfx.fanfare(); setTimeout(() => Sfx.fanfare(), 500);
      Confetti.rain(160); setTimeout(() => Confetti.rain(120), 700);
      Confetti.emojiBurst(['🌈', '✨', '🌟', '💫'], 28);
    } else if (s.r === 3) {
      Sfx.fanfare();
      Confetti.rain(110);
      Confetti.emojiBurst(['✨', '🌟'], 18);
    } else {
      Confetti.burst(s.r === 2 ? 70 : 45, window.innerHeight * 0.32);
    }
    if (prize.shiny) { setTimeout(() => Sfx.coin(), 250); Confetti.emojiBurst(['✨'], 14); }
    if (ticketMade) { setTimeout(() => { Sfx.coin(); Confetti.emojiBurst(['🎟️'], 8); }, 500); }
    const said = s.r === 4 ? '傳說級的！你抽到' + nm(s) + '！'
      : isNew ? '哇！你抽到' + (prize.shiny ? '閃亮的' : '') + nm(s) + '！'
      : newShiny ? '哇，閃亮版的' + nm(s) + '！'
      : '又是' + nm(s) + '！' + (ticketMade ? '你換到一張金色彩券！' : '');
    Sfx.speakZh(said);
    renderCoins(); renderBook(); renderHint();
    // a completed series opens the next machine
    const cur = machine === GOLD ? null : machine;
    if (cur && !wasComplete && seriesComplete(cur)) {
      const next = SERIES[SERIES.indexOf(cur) + 1];
      setTimeout(() => {
        Sfx.fanfare(); Confetti.rain(150); Confetti.emojiBurst(['🏅', '🎉'], 20);
        el.hint.textContent = '🏅 這一彈收齊了！' + (next ? sname(next) + '扭蛋機來了！' : '全部都收齊了！');
        Sfx.speakZh('這一彈收齊了！' + (next ? '新的扭蛋機來了！' : '你全部都收齊了！'));
        renderTabs();
      }, 2200);
      resetTimer = setTimeout(resetMachine, 5200);
      return;
    }
    // admire the sticker, then the machine is ready again
    resetTimer = setTimeout(resetMachine, 2300);
  }

  function refresh() {
    resetMachine();
    const seeded = Store.seedTickets();
    if (machine !== GOLD && !seriesOpen(machine)) machine = SERIES[0];
    renderTabs();
    renderMachine();
    el.name.textContent = '';
    el.rarity.textContent = '';
    renderCoins(); renderBook(); renderHint();
    if (seeded) {
      el.hint.textContent = '🎟️ 以前重複的貼紙換到 ' + seeded + ' 張金色彩券！去黃金扭蛋機試試！';
      Sfx.coin();
    }
  }

  function init() {
    fillDome();
    el.knob.addEventListener('click', () => { Sfx.resume(); turnKnob(); });
    el.machine.addEventListener('click', (e) => {
      if (e.target === el.knob || el.knob.contains(e.target)) return;
      Sfx.resume(); turnKnob();
    });
    el.capsule.addEventListener('click', () => { Sfx.resume(); openCapsule(); });
  }

  return { init, refresh, EGG_COST, SERIES, findSticker };
})();
