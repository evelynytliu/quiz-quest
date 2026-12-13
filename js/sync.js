/* Quiz Quest · 進度同步：這台裝置 ⇄ 雲端
   進度平常照舊存在這台裝置（localStorage），沒登入、沒網路都能玩。
   大人登入 Google 後，每次進度有變（金幣、貼紙、星星、鑰匙、玩家……），
   過兩三秒就把「這台的進度」和「雲端的進度」合在一起，存回兩邊。

   合併用「三方比對」：記住上次兩邊同步好的那一份（base），
   只把每一邊「之後新增的」加上去，所以兩台裝置各自賺的金幣會加總、
   花掉的會扣掉，不會因為換裝置而少掉或重複。
   第一次登入時沒有 base：這台已經有的進度全部加進雲端，什麼都不丟。

   存的是每個玩家的進度（Store.PROGRESS 列的那些）和玩家名單；
   題庫（大人自己出的題目）和聲音、計時這類裝置設定還是只存在這台。 */
window.Sync = (() => {
  const P = Store.PROGRESS;
  const PK = Store.PLAYERS_KEY;
  const BASE = 'milesQuiz.cloudBase.v1';    // { uid, data }：上次這台和雲端一致的那一份
  const OWNER = 'milesQuiz.cloudUid.v1';    // 這台的進度屬於哪個帳號
  const ACT_CAP = 500;

  const read = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fb : v; } catch (e) { return fb; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const empty = () => ({ v: 1, players: [], p: {} });

  // 物件的 key 排好再轉字串：雲端（jsonb）會改掉 key 的順序，比對時不能被騙
  function canon(x) {
    if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }

  /* ---------- 這台的進度 ⇄ 一份可以存到雲端的資料 ---------- */
  // { v, players: [名字], p: { 名字: { coins, stickers, write, … } } }（★ = 還沒加玩家時的進度）
  function snapshot() {
    const players = read(PK, []);
    const p = {};
    Object.keys(P).forEach(f => {
      const all = read(P[f], {});
      Object.keys(all).forEach(name => { if (all[name] != null) (p[name] = p[name] || {})[f] = all[name]; });
    });
    return { v: 1, players: Array.isArray(players) ? players : [], p };
  }
  function apply(st) {
    Object.keys(P).forEach(f => {
      const all = {};
      Object.keys(st.p).forEach(name => { if (st.p[name] && st.p[name][f] !== undefined) all[name] = st.p[name][f]; });
      write(P[f], all);
    });
    write(PK, st.players);
  }

  /* ---------- 合併 ---------- */
  const num = x => (typeof x === 'number' && isFinite(x) ? x : 0);
  // 會增減的數字（金幣、鑰匙、票）：雲端的 + 這台自上次同步後的增減
  const c3 = (b, l, r) => Math.max(0, num(r) + num(l) - num(b));
  const union = (a, b) => Array.from(new Set([].concat(a || [], b || [])));
  // 清單（玩家、解鎖的遊戲）：兩邊新加的都留；任一邊刪掉的就刪
  function set3(b, l, r) {
    b = b || []; l = l || []; r = r || [];
    const out = r.filter(x => !(b.indexOf(x) >= 0 && l.indexOf(x) < 0));
    l.forEach(x => { if (b.indexOf(x) < 0 && out.indexOf(x) < 0) out.push(x); });
    return out;
  }
  // 單一個值（夥伴貼紙、名字）：這台改過就用這台的，不然用雲端的
  function scalar3(b, l, r) {
    if (b === undefined) return (l !== undefined && l !== '') ? l : r;
    return canon(l) !== canon(b) ? l : r;
  }
  function count3(b, l, r) {           // { 貼紙: 張數 }
    b = b || {}; l = l || {}; r = r || {};
    const out = {};
    union(Object.keys(l), Object.keys(r)).forEach(k => { const v = c3(b[k], l[k], r[k]); if (v > 0) out[k] = v; });
    return out;
  }
  function maxMap(l, r) {              // { 字: 星星 }、{ 遊戲: 最高分 }：取高的
    const out = Object.assign({}, r);
    Object.keys(l || {}).forEach(k => { out[k] = Math.max(num(l[k]), num(out[k])); });
    return out;
  }
  // 遊玩紀錄：兩邊的都留，同一筆不重複（新紀錄有時間 t，舊紀錄看內容）
  function list3(l, r) {
    const key = e => (e && e.t ? 't' + e.t : canon(e));
    const have = {};
    (r || []).forEach(e => { const k = key(e); have[k] = (have[k] || 0) + 1; });
    const out = (r || []).slice(), seen = {};
    (l || []).forEach(e => { const k = key(e); seen[k] = (seen[k] || 0) + 1; if (seen[k] > (have[k] || 0)) out.push(e); });
    out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : num(a.t) - num(b.t)));
    return out.slice(-ACT_CAP);
  }
  function quest3(b, l, r) {           // 今日任務：日期新的那份；同一天就合在一起
    if (l.date !== r.date) return l.date > r.date ? l : r;
    const same = b && b.date === l.date;
    const lp = l.prog || {}, rp = r.prog || {}, bp = (b && b.prog) || {};
    const prog = {};
    union(Object.keys(lp), Object.keys(rp)).forEach(id => { prog[id] = same ? c3(bp[id], lp[id], rp[id]) : Math.max(num(lp[id]), num(rp[id])); });
    return { date: l.date, prog, games: union(l.games, r.games), done: union(l.done, r.done) };
  }
  function chars2(l, r) {              // 花園的字：同一個字取練習比較多次的紀錄
    const out = Object.assign({}, r);
    Object.keys(l || {}).forEach(ch => {
      const a = l[ch], c = out[ch];
      if (!c || num(a.seen) > num(c.seen) || (num(a.seen) === num(c.seen) && num(a.stage) > num(c.stage))) out[ch] = a;
    });
    return out;
  }
  function day2(l, r) {                // { date, earned }：日期新的；同一天取多的
    l = l || { date: '', earned: 0 }; r = r || { date: '', earned: 0 };
    if (l.date !== r.date) return l.date > r.date ? l : r;
    return { date: l.date, earned: Math.max(num(l.earned), num(r.earned)) };
  }
  function unlock3(b, l, r) {
    b = b || {};
    return { keys: c3(b.keys, l.keys, r.keys), unlocked: set3(b.unlocked, l.unlocked, r.unlocked), today: day2(l.today, r.today) };
  }
  function tickets3(b, l, r) {
    b = b || {};
    const o = { tickets: c3(b.tickets, l.tickets, r.tickets), dupes: c3(b.dupes, l.dupes, r.dupes), seeded: !!(l.seeded || r.seeded) };
    while (o.dupes >= Store.DUPES_PER_TICKET) { o.dupes -= Store.DUPES_PER_TICKET; o.tickets++; }
    return o;
  }
  function mergeField(f, b, l, r) {
    switch (f) {
      case 'coins': return c3(b, l, r);
      case 'stickers': case 'shiny': return count3(b, l, r);
      case 'tickets': return tickets3(b, l, r);
      case 'write': case 'best': return maxMap(l, r);
      case 'activity': return list3(l, r);
      case 'quests': return quest3(b, l, r);
      case 'chars': return chars2(l, r);
      case 'unlock': return unlock3(b, l, r);
      default: return scalar3(b, l, r);     // buddy, writeName
    }
  }
  function mergePlayer(b, l, r) {
    if (!l) return r;
    if (!r) return l;
    b = b || {};
    const out = {};
    union(Object.keys(l), Object.keys(r)).forEach(f => {
      out[f] = l[f] === undefined ? r[f] : r[f] === undefined ? l[f] : mergeField(f, b[f], l[f], r[f]);
    });
    return out;
  }
  function merge(b, l, r) {
    b = b || empty();
    const bp = b.p || {}, lp = l.p || {}, rp = r.p || {};
    const p = {};
    set3(Object.keys(bp), Object.keys(lp), Object.keys(rp)).forEach(k => { p[k] = mergePlayer(bp[k], lp[k], rp[k]); });
    return { v: 1, players: set3(b.players, l.players, r.players), p };
  }

  /* ---------- 什麼時候同步 ---------- */
  let busy = null, again = false, timer = null, lastRun = 0;
  const appliedSubs = [];
  const notify = () => appliedSubs.forEach(f => { try { f(); } catch (e) { console.error(e); } });

  function readBase(uid) { const b = read(BASE, null); return b && b.uid === uid ? b.data : null; }

  async function syncOnce() {
    const u = Cloud.user;
    for (let i = 0; i < 4; i++) {
      const row = await Cloud.pull();
      if (!Cloud.user || Cloud.user.id !== u.id) return;
      const remote = row && row.data && row.data.p ? row.data : null;
      const local = snapshot();             // 拿到雲端資料後馬上合併、寫回，中間不等待
      const owner = read(OWNER, null);
      let merged;
      if (owner && owner !== u.id) {
        // 這台的進度是另一個帳號的：先留一份備份在這台，再換成這個帳號的進度
        write('milesQuiz.cloudBackup.' + owner, local);
        merged = remote || empty();
      } else {
        merged = remote ? merge(readBase(u.id), local, remote) : local;
      }
      if (canon(merged) !== canon(local)) { apply(merged); notify(); }
      write(OWNER, u.id);
      // 還沒寫上雲端前，base = 剛剛讀到的雲端；這樣萬一寫失敗，下次也不會重複加
      write(BASE, { uid: u.id, data: remote });
      if (await Cloud.push(merged, row ? row.rev : null)) {
        write(BASE, { uid: u.id, data: merged });
        return;
      }
      // 別台裝置剛好也在存：重讀一次再合併
    }
    throw new Error('同步一直被別台裝置搶先，等一下再試。');
  }

  async function run() {
    if (!Cloud.user) return;
    clearTimeout(timer); timer = null;
    if (busy) { again = true; return busy; }
    lastRun = Date.now();
    busy = (async () => {
      try {
        Cloud.set('syncing');
        await syncOnce();
        Cloud.lastSync = new Date();
        Cloud.set('ok');
      } catch (e) { Cloud.fail(e); }
    })();
    await busy;
    busy = null;
    if (again) { again = false; return run(); }
  }
  function soon(ms) { if (!Cloud.user) return; clearTimeout(timer); timer = setTimeout(run, ms); }

  Store.setOnChange(() => soon(2500));
  document.addEventListener('visibilitychange', () => {
    if (!Cloud.user) return;
    if (document.visibilityState === 'hidden') { if (timer) run(); }      // 要離開了：還沒存的馬上存
    else if (Date.now() - lastRun > 10000) run();                          // 回來了：看看別台裝置有沒有新進度
  });
  window.addEventListener('pagehide', () => { if (timer && Cloud.user) run(); });
  window.addEventListener('online', () => { if (Cloud.user) run(); });

  return {
    run,
    onApplied(f) { appliedSubs.push(f); },
    // 給測試用
    _merge: merge, _snapshot: snapshot, _apply: apply, _canon: canon
  };
})();
