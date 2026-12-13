/* App glue: screen routing, home grid, game launching, the shared level
   picker, parent gate. Loaded last. */
(function () {
  const ROUND_SIZE = 10;
  let gateAnswer = 0;
  let gateThen = null;          // what to do once a grown-up has answered
  const lastLevel = {};          // remembered per game for "Play again"

  const screens = {
    home: 'screen-home',
    countdown: 'screen-countdown',
    quiz: 'screen-quiz',
    results: 'screen-results',
    prizes: 'screen-prizes',
    write: 'screen-write',
    mini: 'screen-mini',
    parent: 'screen-parent'
  };

  let current = 'home';
  window.showScreen = function (name) {
    Object.values(screens).forEach(id => document.getElementById(id).classList.remove('active'));
    const id = screens[name] || name;
    document.getElementById(id).classList.add('active');
    current = name;
    window.scrollTo(0, 0);
  };

  /* ---------- drawn art ----------
     Any element with data-art="pip|star|gear|speaker|clock|home" gets its
     picture from js/art.js; data-mood picks Pip's face. */
  function fillArt(root) {
    (root || document).querySelectorAll('[data-art]').forEach(el => {
      const k = el.dataset.art;
      if (k === 'pip') el.innerHTML = ART.pip({ mood: el.dataset.mood || 'happy' });
      else if (k === 'star') el.innerHTML = ART.star(true);
      else if (ART[k]) el.innerHTML = ART[k];
    });
    (root || document).querySelectorAll('.exit-home').forEach(b => { b.innerHTML = ART.home; });
  }
  window.setPip = function (el, mood) {
    if (!el) return;
    el.dataset.mood = mood;
    el.innerHTML = ART.pip({ mood });
  };
  // "Character Quest 認字" → English part + the Chinese part in the 楷書 font
  function packNameHtml(name) {
    const m = String(name).match(/^(.*?)\s*([\u3400-\u9fff][\u3400-\u9fff\s]*)$/);
    if (!m || !m[1]) return escapeHtml(name);
    return escapeHtml(m[1]) + ' <span class="zh">' + escapeHtml(m[2]) + '</span>';
  }
  const enOnly = name => String(name).replace(/[^\x00-\x7f]+/g, '').trim();
  // The kid side is Chinese; only the English games keep English names
  // (with a small Chinese label so grown-ups and Pip can name them).
  const ZH_NAME = { 'math-machine': '數學機器', science: '科學實驗室', english: '英文單字', world: '世界酷知識' };
  window.packTitle = p => packTitle(p);
  const zhPart = name => (String(name).match(/[\u3400-\u9fff][\u3400-\u9fff\s]*/) || [''])[0].trim();
  function packTitle(p) {                      // what Pip calls the game, in Chinese
    return zhPart(p.name) || ZH_NAME[p.id] || p.name;
  }
  function packCardName(p) {
    if (p.lang === 'zh' || p.id === 'math-machine') {
      const en = enOnly(p.name);
      return '<span class="zh">' + escapeHtml(packTitle(p)) + '</span>'
        + (en ? '<small class="en-sub">' + escapeHtml(en) + '</small>' : '');
    }
    return escapeHtml(p.name) + (ZH_NAME[p.id] ? '<small class="zh-sub">' + escapeHtml(ZH_NAME[p.id]) + '</small>' : '');
  }

  // one line under each game's name on the home screen
  const SUBS = {
    'zh-quest': '👂 聽聽看，點一點', 'zh-words': '👂 兩個字的詞', 'zh-sentences': '😜 好笑的短句',
    'zh-write': '✍️ 一筆一畫寫', 'zh-build': '🧩 把字拼起來', 'zh-whack': '🔨 打中對的字',
    'zh-twins': '👀 找出不一樣', 'zh-match': '🃏 翻牌配對', 'zh-bingo': '🎱 連成一條線',
    'zh-order': '🧱 排出一句話', 'zh-morph': '🏺 圖畫變成字', 'zh-flash': '⚡ 看一眼再寫',
    'zh-hunt': '🔍 找出藏起來的字', 'zh-count': '🔢 有幾個？', 'zh-opposites': '↔️ 大 ↔ 小',
    'zh-garden': '🌱 幫字澆水', 'math-machine': '🤖 加減法，玩不完'
  };

  /* ---------- home ---------- */
  function renderHome() {
    document.getElementById('hero-line').textContent = heroLine();

    const coins = Store.getCoins();
    document.getElementById('home-coins').textContent = coins;
    // wiggle the prize button when there's an egg waiting to be opened
    document.getElementById('open-prizes').classList.toggle('ready', coins >= Prizes.EGG_COST);

    // the day's main job, writing, sits first and biggest
    const wq = Store.getQuests().find(q => q.id === 'write');
    if (wq) {
      document.getElementById('open-write').classList.toggle('done', wq.done);
      document.getElementById('write-cta-title').textContent = wq.done ? '今天的字寫完了！' : '今天寫三個字';
      document.getElementById('write-cta-sub').textContent = wq.done ? '還想寫？再多寫幾個 🌟' : '寫完送一把鑰匙 🔑';
      document.getElementById('write-cta-prog').textContent = wq.done ? '✅' : wq.prog + ' / ' + wq.goal;
    }

    // today's quests + play streak
    const rows = document.getElementById('quest-rows');
    rows.innerHTML = '';
    Store.getQuests().forEach(q => {
      const row = document.createElement('div');
      row.className = 'quest-row' + (q.done ? ' done' : '');
      row.innerHTML = `<span class="q-icon">${q.icon}</span>
        <span class="q-label">${q.label}</span>
        <span class="q-prog">${q.done ? '✅ +💰' + q.reward : q.prog + ' / ' + q.goal}</span>`;
      rows.appendChild(row);
    });
    const streak = Store.getPlayStreak();
    document.getElementById('quest-streak').textContent = streak >= 2 ? ` · 🔥 連續 ${streak} 天` : '';

    // two labeled shelves — Chinese games and English games look different
    // so a pre-reader can tell them apart at a glance
    const grids = {
      zh: document.getElementById('pack-grid-zh'),
      en: document.getElementById('pack-grid-en')
    };
    grids.zh.innerHTML = ''; grids.en.innerHTML = '';
    const thirsty = Store.dueChars().length;
    const plants = Object.keys(Store.getCharStats()).length;

    // keys: shown while there are still games to open
    const keys = Store.getKeys();
    const lockedLeft = Store.lockedGames().length;
    const keyCard = document.getElementById('key-card');
    keyCard.classList.toggle('hidden', !lockedLeft);
    document.getElementById('home-keys').textContent = keys;
    const left = Store.keysLeftToday();
    document.getElementById('key-msg').textContent = keys
      ? '👆 點鎖住的遊戲，就能打開！'
      : left > 0
        ? '任何遊戲拿到 ⭐⭐，就有一把鑰匙（今天還可以拿 ' + left + ' 把）'
        : '今天的鑰匙拿完了，明天再來！';

    Store.getPacks().forEach(p => {
      const count = Store.countFor(p.id);
      if (!p.generated && count === 0) return; // hide empty custom packs
      const lang = p.lang === 'zh' ? 'zh' : 'en';
      const card = document.createElement('button');
      card.className = 'pack-card ' + (p.color || 'a1') + (lang === 'zh' ? ' zh-card' : '');
      let sub = SUBS[p.id] || (p.generated ? '∞ 玩不完' : count + ' 題');
      if (p.id === 'zh-garden') sub = plants ? `🌱 ${plants} 株` + (thirsty ? ` · 💧 ${thirsty} 株口渴` : '') : sub;
      const best = Store.getBest(p.id);
      card.innerHTML = `<span class="p-emoji">${ART.packIcon(p.id) || escapeHtml(p.emoji || '❓')}</span>
        <span class="p-name">${packCardName(p)}</span>
        <span class="p-count">${sub}${best ? ' · 🏅' + best : ''}</span>`;
      if (p.id === 'zh-garden' && thirsty) card.classList.add('thirsty');
      if (Store.isLocked(p.id)) {
        card.classList.add('locked');
        if (keys > 0) card.classList.add('unlockable');
        card.querySelector('.p-count').textContent = keys > 0 ? '🔑 點我解鎖' : '🔒 要一把鑰匙';
        const lock = document.createElement('span');
        lock.className = 'p-lock'; lock.textContent = keys > 0 ? '🔓' : '🔒';
        card.appendChild(lock);
        card.addEventListener('click', () => { Sfx.resume(); tryUnlock(p, card); });
      } else {
        card.addEventListener('click', () => { Sfx.resume(); Sfx.tap(); launchPack(p.id); });
      }
      grids[lang].appendChild(card);
    });
  }

  function heroLine() {
    const cur = Store.getCurrentPlayer();
    const w = Store.getQuests().find(q => q.id === 'write');
    const ask = w && !w.done ? '今天要不要寫三個字？' : '今天想玩什麼？';
    return cur ? `嗨，${cur}！${ask}` : `嗨！我是皮皮。${ask}`;
  }
  // Pip says hello; his face talks while he speaks
  function sayHero() {
    Sfx.resume();
    const pip = document.getElementById('hero-pip');
    const bubble = document.querySelector('.bubble');
    setPip(pip, 'talk');
    Sfx.speakZh(heroLine(), on => {
      if (bubble) bubble.classList.toggle('reading', on);
      if (!on) setPip(pip, 'happy');
    });
    Sfx.whenIdle(() => { setPip(pip, 'happy'); if (bubble) bubble.classList.remove('reading'); }, 8000);
  }
  document.getElementById('hero-say').addEventListener('click', () => { Sfx.tap(); sayHero(); });
  document.getElementById('open-write').addEventListener('click', () => { Sfx.resume(); Sfx.tap(); Writer.open(); });
  document.getElementById('hero-pip').addEventListener('click', () => { Sfx.pop(); sayHero(); });

  /* ---------- unlocking ----------
     With a key: the padlock pops, the card lights up and the game opens.
     Without one: a little teaser of what's inside, and how to earn a key. */
  let unlocking = false;
  function tryUnlock(pack, card) {
    if (unlocking) return;
    const g = GAMES[pack.id] || {};
    if (Store.getKeys() <= 0) {
      Sfx.tap();
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      const left = Store.keysLeftToday();
      document.getElementById('key-msg').textContent = '🔒 ' + packTitle(pack) + '：' + (g.desc || '')
        + (left > 0 ? ' 任何遊戲拿到 ⭐⭐ 就有鑰匙！' : ' 今天的鑰匙拿完了，明天再來！');
      Sfx.speakZh(packTitle(pack) + '。' + (g.desc || '')
        + (left > 0 ? '任何遊戲拿到兩顆星，就有一把鑰匙喔！' : '明天再來拿鑰匙吧！'));
      return;
    }
    if (!Store.unlockGame(pack.id)) return;
    unlocking = true;
    card.classList.add('unlocking');
    card.querySelector('.p-lock').textContent = '🔓';
    card.querySelector('.p-count').textContent = '✨ 解鎖了！';
    Sfx.fanfare(); Sfx.coin();
    Confetti.burst(80, card.getBoundingClientRect().top + 60);
    Confetti.emojiBurst(['🔑', '✨', '🌟'], 16);
    Sfx.speakZh('解鎖了！' + packTitle(pack) + '！');
    setTimeout(() => { unlocking = false; renderHome(); launchPack(pack.id); }, 1500);
  }

  /* ---------- launching ----------
     Every generated game is described here: how to ask for a level and
     how to start it. Quiz-engine games build a question list; mini-games
     open their own module. */
  const LEVELS = {
    quest: [['🐣 入門字', '14 個簡單的字'], ['🦊 更多字', '40 個字'], ['🐉 認字大師', '全部的字']],
    words: [['🐣 入門詞', '15 個簡單的詞'], ['🦊 更多詞', '35 個詞'], ['🐉 詞語大師', '全部 59 個詞']],
    sents: [['🐣 入門句', '22 句簡單的'], ['🦊 更多句', '53 句'], ['🐉 句子大師', '全部 80 句']],
    math: [['🐣 簡單', '小小的數字'], ['🦊 中等', '三位數，不用進位'], ['🐉 挑戰', '要進位、借位']],
    build: [['🐣 兩塊拼', '日＋月＝明'], ['🦊 更多字', '難一點的字'], ['🐉 三塊拼', '木木木＝森']],
    whack: [['🐣 慢慢地鼠', '簡單的字，慢慢來'], ['🦊 快快地鼠', '更多字，快一點'], ['🐉 超快地鼠', '全部的字，超快！']],
    twins: [['🐣 簡單雙胞胎', '4 格，差很多'], ['🦊 有點像', '4 格，要仔細看'], ['🐉 老鷹眼睛', '6 格，超像的']],
    match: [['🐣 6 對', '字配圖'], ['🦊 8 對', '更多字'], ['🐉 10 對', '詞語配圖']],
    bingo: [['🐣 3 × 3', '有圖片提示'], ['🦊 4 × 4', '更大的板'], ['🐉 只用耳朵', '4 × 4，沒有圖片']],
    order: [['🐣 3 塊', '短短的句子'], ['🦊 3–4 塊', '長一點'], ['🐉 4–5 塊', '最長的句子']],
    flash: [['🐣 筆畫少', '1–3 畫'], ['🦊 中等', '4–6 畫'], ['🐉 筆畫多', '7 畫以上']],
    hunt: [['🐣 少少的', '20 個字'], ['🦊 多一點', '30 個字'], ['🐉 雙胞胎躲起來', '混進很像的字']],
    count: [['🐣 數到三', '一、兩、三'], ['🦊 數到五', '更多東西'], ['🐉 數到九', '好多東西']],
    opposites: [['🐣 入門', '大小、上下、冷熱'], ['🦊 更多', '左右、快慢、男女'], ['🐉 全部', '所有的相反詞']]
  };
  const quiz = gen => level => { Game.stop(); Game.start(gen.id, gen.make(level, ROUND_SIZE)); };
  const GAMES = {
    'math-machine': { levels: LEVELS.math, desc: '要多難呢？', start: level => { Game.stop(); Game.start('math-machine', Store.generateMath(level, ROUND_SIZE)); } },
    'zh-quest':     { levels: LEVELS.quest, desc: '聽一聽、看一看，點出來！', start: quiz({ id: 'zh-quest', make: Store.generateZh }) },
    'zh-words':     { levels: LEVELS.words, desc: '聽一聽、看一看，點出來！', start: quiz({ id: 'zh-words', make: Store.generateZhWords }) },
    'zh-sentences': { levels: LEVELS.sents, desc: '好笑的短句，聽完點出來！', start: quiz({ id: 'zh-sentences', make: Store.generateZhSentences }) },
    'zh-twins':     { levels: LEVELS.twins, desc: '有一個不一樣，找出來！', start: quiz({ id: 'zh-twins', make: Store.generateTwins }) },
    'zh-count':     { levels: LEVELS.count, desc: '數一數有幾個，選出對的說法！', start: quiz({ id: 'zh-count', make: Store.generateCount }) },
    'zh-opposites': { levels: LEVELS.opposites, desc: '聽到一個字，點它的相反！', start: quiz({ id: 'zh-opposites', make: Store.generateOpposites }) },
    'zh-build':     { levels: LEVELS.build, desc: '把小塊拼起來，變成一個字！', start: level => Builder.open(level) },
    'zh-whack':     { levels: LEVELS.whack, desc: '聽到哪個字，就打拿著它的地鼠！', start: level => Whack.open(level) },
    'zh-match':     { levels: LEVELS.match, desc: '翻開卡片，把字和圖配成一對！', start: level => Match.open(level) },
    'zh-bingo':     { levels: LEVELS.bingo, desc: '聽到就蓋章，連成一條線就贏了！', start: level => Bingo.open(level) },
    'zh-order':     { levels: LEVELS.order, desc: '把詞語積木排好，變成一句話！', start: level => Order.open(level) },
    'zh-flash':     { levels: LEVELS.flash, desc: '仔細看，再憑記憶寫出來！', start: level => Flash.open(level) },
    'zh-hunt':      { levels: LEVELS.hunt, desc: '字躲在人群裡，全部找出來！', start: level => Hunt.open(level) },
    'zh-morph':     { start: () => Morph.open() },
    'zh-write':     { start: () => Writer.open() },
    'zh-garden':    { start: () => Garden.open() }
  };

  function launchPack(packId) {
    const pack = Store.getPack(packId);
    if (!pack || Store.isLocked(packId)) return;
    if (pack.generated) {
      const g = GAMES[packId];
      if (!g) return;
      if (g.levels) openLevels(pack, g);
      else g.start();
      return;
    }
    let qs = Store.questionsFor(packId).slice();
    if (!qs.length) return;
    qs = Store.shuffle(qs).slice(0, ROUND_SIZE).map(Store.shuffleOptions);
    Game.stop();
    Game.start(packId, qs);
  }

  // the "Play again" button: same game, same level
  function replay() {
    const custom = Results.replay();
    if (custom) { custom(); return; }
    const pid = Results.currentPack();
    const pack = Store.getPack(pid);
    const g = GAMES[pid];
    if (pack && pack.generated && g) g.start(lastLevel[pid] || 1);
    else launchPack(pid);
  }

  /* ---------- level picker (one modal, every game) ---------- */
  const LAST_LEVEL_KEY = 'milesQuiz.lastLevel.v1';
  function savedLevels() { try { return JSON.parse(localStorage.getItem(LAST_LEVEL_KEY) || '{}') || {}; } catch (e) { return {}; } }
  Object.assign(lastLevel, savedLevels());
  function rememberLevel(id, lv) {
    lastLevel[id] = lv;
    try { localStorage.setItem(LAST_LEVEL_KEY, JSON.stringify(lastLevel)); } catch (e) {}
  }
  function openLevels(pack, g) {
    document.getElementById('level-title').innerHTML = escapeHtml(pack.emoji) + ' ' + escapeHtml(packTitle(pack));
    document.getElementById('level-desc').textContent = g.desc || '選一個難度';
    const box = document.getElementById('level-buttons');
    box.innerHTML = '';
    g.levels.forEach((lv, i) => {
      const btn = document.createElement('button');
      btn.className = 'level-btn' + (lastLevel[pack.id] === i + 1 ? ' last' : '');
      btn.dataset.level = i + 1;
      btn.innerHTML = escapeHtml(lv[0]) + '<br><small>' + escapeHtml(lv[1]) + '</small>';
      btn.addEventListener('click', () => {
        Sfx.tap();
        rememberLevel(pack.id, i + 1);
        closeModal('level-modal');
        g.start(i + 1);
      });
      box.appendChild(btn);
    });
    document.getElementById('level-modal').classList.remove('hidden');
    // Pip reads the question and each level, lighting up the one he's on
    const btns = [...box.children];
    const items = [{ text: g.desc || '選一個難度', lang: 'zh' }, { gap: 250 }];
    g.levels.forEach((lv, i) => {
      items.push({ text: lv[0].replace(/^[^\u3400-\u9fff\w]+/, ''), lang: 'zh',
        onStart: () => btns[i] && btns[i].classList.add('reading'),
        onEnd: () => btns[i] && btns[i].classList.remove('reading') }, { gap: 200 });
    });
    Sfx.sayChain(items);
  }
  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
    document.querySelectorAll('.level-btn.reading').forEach(b => b.classList.remove('reading'));
    Sfx.stopSpeak();
  }

  document.querySelectorAll('[data-close]').forEach(b => {
    b.addEventListener('click', () => { Sfx.tap(); closeModal(b.dataset.close); });
  });
  // tapping the dim backdrop closes a dialog too (the leave dialog = "keep playing")
  document.querySelectorAll('.modal').forEach(m => {
    m.addEventListener('click', e => {
      if (e.target !== m) return;
      if (m.id === 'leave-modal') stayInGame();
      else closeModal(m.id);
    });
  });

  /* ---------- parent gate ---------- */
  // other screens (e.g. setting a child's name) can ask for the same check
  window.askParent = function (then) { openGate(then); };

  function openGate(then) {
    gateThen = typeof then === 'function' ? then : null;
    const a = 6 + Math.floor(Math.random() * 4);   // 6..9
    const b = 6 + Math.floor(Math.random() * 4);
    gateAnswer = a * b;
    document.getElementById('gate-question').textContent = `${a} × ${b} = ?`;
    document.getElementById('gate-answer').value = '';
    document.getElementById('gate-error').classList.add('hidden');
    document.getElementById('gate-modal').classList.remove('hidden');
    setTimeout(() => document.getElementById('gate-answer').focus(), 50);
  }

  document.getElementById('open-parent').addEventListener('click', () => openGate(null));
  document.getElementById('gate-submit').addEventListener('click', checkGate);
  document.getElementById('gate-answer').addEventListener('keydown', e => { if (e.key === 'Enter') checkGate(); });

  /* ---------- parent weekly report ---------- */
  function renderReport() {
    const body = document.getElementById('report-body');
    if (!body) return;
    const players = Store.getPlayers();
    const names = players.length ? players : [''];
    body.innerHTML = '';
    names.forEach(name => {
      const acts = Store.getActivityFor(name, 7);
      const rounds = acts.filter(a => a.kind === 'round');
      const writes = acts.filter(a => a.kind === 'write');
      const zhRounds = rounds.filter(r => { const p = Store.getPack(r.packId); return p && p.lang === 'zh'; });
      const grown = Store.withPlayer(name, () => Object.keys(Store.getCharStats()).length);
      const ok = rounds.reduce((s, r) => s + (r.ok || 0), 0);
      const total = rounds.reduce((s, r) => s + (r.total || 0), 0);
      const days = new Set(acts.map(a => a.d)).size;
      const chars = {};
      writes.forEach(w => { chars[w.ch] = (chars[w.ch] || 0) + 1; });
      const charList = Object.keys(chars).join('、');

      const div = document.createElement('div');
      div.className = 'report-player';
      const title = name ? `👦 ${escapeHtml(name)}` : '👦 (未命名玩家)';
      div.innerHTML = !acts.length
        ? `<h4>${title}</h4><p class="report-empty">這週還沒有遊玩紀錄</p>`
        : `<h4>${title} <span class="muted">玩了 ${days} 天</span></h4>
          <ul class="report-list">
            <li>🎮 完成 ${rounds.length} 回合（中文 ${zhRounds.length} 回合）</li>
            <li>✅ 答對率 ${total ? Math.round(ok / total * 100) + '%（' + ok + ' / ' + total + ' 題）' : '—'}</li>
            <li>✍️ 寫了 ${writes.length} 次字${charList ? '：<span class="report-chars">' + charList + '</span>' : ''}</li>
            <li>🌱 花園裡有 ${grown} 個字</li>
          </ul>`;
      body.appendChild(div);
    });
  }

  /* ---------- parent: cloud save (Google sign-in, js/cloud.js + js/sync.js) ---------- */
  const G_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4 6.8-10 6.8-17.2z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.7l-7.8 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
  let toastTimer = null;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3800);
  }
  function syncLine() {
    const st = Cloud.state;
    if (st === 'syncing' || st === 'loading') return ['busy', '同步中……'];
    if (st === 'error' || st === 'notable') return ['bad', Cloud.error];
    if (Cloud.lastSync) { const d = Cloud.lastSync; return ['ok', `已同步 · ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`]; }
    return ['ok', '已登入'];
  }
  function renderCloud() {
    const box = document.getElementById('cloud-body');
    if (!box) return;
    if (!Cloud.configured) { box.innerHTML = '<p class="hint">這個版本沒有雲端存檔，進度只存在這台裝置。</p>'; return; }
    if (Cloud.framed) {
      box.innerHTML = `<p class="hint">這裡是試玩預覽，不能登入。請用正式網址開啟遊戲，就可以用 Google 登入、把進度存到雲端。${Cloud.site ? '<br>' + escapeHtml(Cloud.site) : ''}</p>`;
      return;
    }
    const u = Cloud.user;
    if (!u) {
      const err = Cloud.state === 'error' ? `<p class="cloud-st bad">${escapeHtml(Cloud.error)}</p>` : '';
      const busy = Cloud.state === 'loading';
      box.innerHTML = `<p>進度目前只存在這台裝置。大人用 Google 登入後，每個孩子的金幣、貼紙、寫字星星、鑰匙都會存到雲端，換 iPhone、iPad、電腦都能接著玩。</p>
        ${err}<button id="cloud-signin" class="ghost-btn g-btn" type="button"${busy ? ' disabled' : ''}>${G_ICON} ${busy ? '讀取中……' : '用 Google 登入'}</button>
        <p class="hint">第一次登入時，這台裝置上已經有的進度會全部合併到雲端，不會不見。</p>`;
      return;
    }
    const av = Cloud.avatar();
    const [cls, line] = syncLine();
    box.innerHTML = `<div class="cloud-who">${av ? `<img src="${escapeHtml(av)}" alt="" referrerpolicy="no-referrer">` : '<span class="cloud-av">☁️</span>'}
        <div><b>${escapeHtml(Cloud.name())}</b><small>${escapeHtml(Cloud.email())}</small></div></div>
      <p class="cloud-st ${cls}">${escapeHtml(line)}</p>
      <button id="cloud-now" class="ghost-btn" type="button">🔄 立即同步</button>
      <button id="cloud-signout" class="ghost-btn" type="button">登出</button>
      <p class="hint">進度會自動存到雲端。在別台裝置用同一個 Google 帳號登入，就會看到一樣的進度。登出後進度還會留在這台裝置。</p>`;
  }
  document.getElementById('cloud-body').addEventListener('click', async e => {
    if (e.target.closest('#cloud-signin')) { Sfx.tap(); e.target.closest('#cloud-signin').disabled = true; Cloud.signIn(); }
    if (e.target.closest('#cloud-now')) { Sfx.tap(); Sync.run(); }
    if (e.target.closest('#cloud-signout')) {
      Sfx.tap();
      if (!confirm('登出雲端存檔？進度會留在這台裝置，之後再登入會接著同步。')) return;
      await Sync.run();                       // 登出前把還沒存的存上去
      await Cloud.signOut();
      toast('登出了。進度還留在這台裝置。');
    }
  });
  let welcomed = false;
  Cloud.onChange(ev => {
    renderCloud();
    if (ev === 'signin') {
      const fresh = Cloud.justSignedIn();
      Sync.run().then(() => {
        if (fresh && !welcomed && Cloud.state === 'ok') { welcomed = true; toast('登入了！進度已經跟雲端同步。'); }
        else if (fresh && Cloud.state !== 'ok' && Cloud.error) toast(Cloud.error);
      });
    }
  });
  // 雲端帶來別台裝置的進度：重畫看得到的畫面（玩到一半的遊戲不打斷，回首頁時會重畫）
  Sync.onApplied(() => {
    if (current === 'home') { renderPlayers(); renderHome(); }
    else if (current === 'parent') { renderKids(); renderReport(); renderUnlockStatus(); }
  });

  /* ---------- parent: the children in this family ---------- */
  const kidLabel = name => name || '（未命名玩家）';
  function kidRow(name, info, buttons) {
    const row = document.createElement('div');
    row.className = 'kid-row';
    const t = document.createElement('div'); t.className = 'kid-info';
    const b = document.createElement('b'); b.textContent = kidLabel(name); t.appendChild(b);
    if (info) { const sm = document.createElement('small'); sm.textContent = info; t.appendChild(sm); }
    row.appendChild(t);
    buttons.forEach(([label, cls, fn]) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'kid-btn' + (cls ? ' ' + cls : ''); btn.textContent = label;
      btn.addEventListener('click', fn);
      row.appendChild(btn);
    });
    return row;
  }
  function renderKids() {
    const el = document.getElementById('kid-list');
    if (!el) return;
    el.innerHTML = '';
    const players = Store.getPlayers();
    if (!players.length) { el.innerHTML = '<p class="report-empty">還沒有小朋友，按下面的按鈕加上名字。</p>'; return; }
    players.forEach(name => {
      const info = Store.withPlayer(name, () => '💰 ' + Store.getCoins() + ' 金幣 · 🎟️ ' + Object.keys(Store.getStickers()).length + ' 種貼紙');
      el.appendChild(kidRow(name, info, [['移除', 'danger', () => {
        if (!confirm(`移除「${name}」？這個小朋友的金幣、貼紙、寫字星星和分數都會一起刪掉，不能復原。`)) return;
        Store.removePlayer(name);
        renderKids(); renderReport(); renderUnlockStatus(); renderPlayers();
      }]]));
    });
  }
  function addKid(after) {
    const name = (prompt('小朋友的名字：') || '').trim();
    if (!name) return;
    Store.addPlayer(name);
    renderPlayers();
    if (after) after();
  }
  document.getElementById('kid-add').addEventListener('click', () => {
    addKid(() => { renderKids(); renderReport(); renderUnlockStatus(); });
  });

  /* ---------- parent: unlock switches, one row per child ---------- */
  function renderUnlockStatus() {
    const el = document.getElementById('unlock-list');
    if (!el) return;
    el.innerHTML = '';
    const players = Store.getPlayers();
    (players.length ? players : ['']).forEach(name => {
      const info = Store.withPlayer(name, () => {
        const locked = Store.lockedGames().length;
        return (locked ? '還有 ' + locked + ' 個遊戲鎖住' : '全部解鎖了') + ' · 🔑 ' + Store.getKeys() + ' 把鑰匙';
      });
      el.appendChild(kidRow(name, info, [
        ['🔓 全部解鎖', '', () => { Store.withPlayer(name, () => Store.unlockAll()); renderUnlockStatus(); }],
        ['🔒 重新鎖上', '', () => {
          if (!confirm(`把「${kidLabel(name)}」的小遊戲全部重新鎖上，鑰匙歸零？`)) return;
          Store.withPlayer(name, () => Store.lockAll()); renderUnlockStatus();
        }]
      ]));
    });
  }

  function checkGate() {
    const val = parseInt(document.getElementById('gate-answer').value, 10);
    if (val === gateAnswer) {
      closeModal('gate-modal');
      if (gateThen) { const fn = gateThen; gateThen = null; fn(); return; }
      Editor.refresh();
      renderKids();
      renderReport();
      renderErrors();
      renderUnlockStatus();
      renderCloud();
      showScreen('parent');
    } else {
      document.getElementById('gate-error').classList.remove('hidden');
      document.getElementById('gate-answer').value = '';
    }
  }

  document.getElementById('parent-exit').addEventListener('click', () => {
    renderHome();
    showScreen('home');
  });

  // 🏠 buttons. Halfway through a quiz or a mini-game Pip checks first
  // ("Stop playing?") and the quiz waits; elsewhere it just goes home.
  function goHome() { Game.stop(); Mini.stop(); closeModal('leave-modal'); renderHome(); showScreen('home'); }
  function askLeave() {
    Sfx.tap();
    if (current !== 'quiz' && current !== 'mini') { goHome(); return; }
    if (current === 'quiz') Game.pause();
    document.getElementById('leave-modal').classList.remove('hidden');
    Sfx.speakZh('不玩了嗎？');
  }
  function stayInGame() {
    Sfx.tap();
    closeModal('leave-modal');
    if (current === 'quiz') Game.resume();
  }
  document.querySelectorAll('.exit-home').forEach(b => b.addEventListener('click', askLeave));
  document.getElementById('leave-stay').addEventListener('click', stayInGame);
  document.getElementById('leave-go').addEventListener('click', () => { Sfx.tap(); goHome(); });

  /* ---------- settings ---------- */
  function applySettings() {
    const st = Store.getSettings();
    Sfx.configure({ voice: st.voice, sfx: st.sfx, enHint: st.enHint });
    document.body.classList.toggle('en-hint', !!st.enHint);
    document.getElementById('set-voice').checked = !!st.voice;
    document.getElementById('set-sfx').checked = !!st.sfx;
    document.getElementById('set-timer').checked = !!st.timer;
    document.getElementById('set-enhint').checked = !!st.enHint;
  }
  document.getElementById('open-settings').addEventListener('click', () => {
    Sfx.tap(); applySettings();
    document.getElementById('settings-modal').classList.remove('hidden');
  });
  [['set-voice', 'voice'], ['set-sfx', 'sfx'], ['set-timer', 'timer'], ['set-enhint', 'enHint']].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('change', e => {
      Store.setSetting(key, e.target.checked);
      applySettings();
      Sfx.tap();
      if (key === 'voice' && e.target.checked) Sfx.speakZh('好！我念給你聽。');
    });
  });

  /* ---------- Pip's voice (grown-ups) ---------- */
  const VP_SAMPLE = { zh: '這是裝置內建的聲音，沒有錄音的句子會用它念。', en: 'Hi! I am Pip. What makes our lights and TV turn on?' };
  // "Microsoft HsiaoChen Online (Natural) - Chinese (Taiwan)" → "HsiaoChen（自然語音）"
  const shortVoice = n => String(n).replace(/^Microsoft\s+/i, '').replace(/\s+-\s+.*$/, '')
    .replace(/\s*Online\s*\(Natural\)/i, '（自然語音）').trim();
  function renderVoicePick() {
    ['zh', 'en'].forEach(lang => {
      const sel = document.getElementById('vp-' + lang);
      if (!sel || document.activeElement === sel) return;
      const list = Sfx.voiceChoices(lang);
      const auto = list[0] ? '自動（推薦：' + shortVoice(list[0].name) + '）' : '自動（裝置預設）';
      sel.innerHTML = '<option value="">' + escapeHtml(auto) + '</option>' +
        list.map(v => '<option value="' + escapeHtml(v.uri) + '">' + escapeHtml(shortVoice(v.name) + ' · ' + v.lang) + '</option>').join('');
      const cur = list.find(v => v.current);
      sel.value = Sfx.isPinned(lang) && cur ? cur.uri : '';
    });
  }
  ['zh', 'en'].forEach(lang => {
    document.getElementById('vp-' + lang).addEventListener('change', e => {
      Sfx.pinVoice(lang, e.target.value);
      renderVoicePick();
      Sfx.stopSpeak(); lang === 'zh' ? Sfx.speakZh(VP_SAMPLE.zh) : Sfx.speak(VP_SAMPLE.en);
    });
  });
  document.querySelectorAll('.vp-try').forEach(b => b.addEventListener('click', () => {
    Sfx.resume(); Sfx.stopSpeak();
    b.dataset.lang === 'zh' ? Sfx.speakZh(VP_SAMPLE.zh) : Sfx.speak(VP_SAMPLE.en);
  }));
  if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', renderVoicePick);
  renderVoicePick();

  /* ---------- problem log (grown-ups) ---------- */
  function renderErrors() {
    const box = document.getElementById('err-log');
    if (!box) return;
    const list = Store.getErrors();
    box.innerHTML = list.length
      ? list.map(e => '<div class="err-row"><b>' + new Date(e.t).toLocaleString() + (e.n > 1 ? ' ×' + e.n : '')
          + '</b>' + escapeHtml(e.m) + '</div>').join('')
      : '<div class="err-row">目前沒有問題 👍</div>';
  }
  document.getElementById('err-clear').addEventListener('click', () => { Store.clearErrors(); renderErrors(); });
  window.addEventListener('error', e => Store.logError((e.message || 'error') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')));
  window.addEventListener('unhandledrejection', e => Store.logError('promise: ' + ((e.reason && e.reason.message) || e.reason)));

  /* ---------- results buttons ---------- */
  document.getElementById('play-again').addEventListener('click', () => { Sfx.tap(); replay(); });
  document.getElementById('back-home').addEventListener('click', () => {
    Sfx.tap(); Game.stop(); Mini.stop(); renderHome(); showScreen('home');
  });

  /* ---------- prize machine ---------- */
  function openPrizes() {
    Sfx.resume(); Sfx.tap();
    Game.stop(); Mini.stop();
    Prizes.refresh();
    showScreen('prizes');
  }
  document.getElementById('open-prizes').addEventListener('click', openPrizes);
  document.getElementById('go-prizes').addEventListener('click', openPrizes);

  /* ---------- players ---------- */
  function renderPlayers() {
    const list = document.getElementById('player-list');
    list.innerHTML = '';
    const players = Store.getPlayers();
    const current = Store.getCurrentPlayer();
    if (!players.length) {
      const hint = document.createElement('span');
      hint.className = 'player-hint';
      hint.textContent = '加上你的名字 →';
      list.appendChild(hint);
    }
    players.forEach(name => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'player-chip' + (name === current ? ' active' : '');
      // no ✕ here: removing a child (and all their progress) is in 大人專區
      const nm = document.createElement('span'); nm.className = 'pc-name'; nm.textContent = name;
      chip.appendChild(nm);
      chip.addEventListener('click', () => { Sfx.tap(); Store.setCurrentPlayer(name); renderPlayers(); renderHome(); });
      list.appendChild(chip);
    });
  }

  document.getElementById('add-player').addEventListener('click', () => {
    Sfx.tap();
    addKid(renderHome);
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- boot ---------- */
  fillArt();
  applySettings();
  Store.load();
  Editor.init();
  Prizes.init();
  Writer.init();
  renderPlayers();
  renderHome();
  showScreen('home');
  renderCloud();
  Cloud.start();
  // unlock audio on first interaction (browser autoplay policy) — audio.js
  // also unlocks iPad speech on the very first touch
  document.addEventListener('click', () => Sfx.resume(), { once: true });
})();
