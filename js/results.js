/* The shared results screen: stars, score, high score, coins and daily
   quests. The quiz engine and every mini-game finish here, so a round of
   Bingo pays out exactly like a round of Character Quest. */
window.Results = (function () {
  const el = {
    stars: document.getElementById('result-stars'),
    title: document.getElementById('result-title'),
    line: document.getElementById('result-line'),
    score: document.getElementById('result-score'),
    best: document.getElementById('result-best'),
    coins: document.getElementById('result-coins'),
    quests: document.getElementById('result-quests'),
    buddy: document.getElementById('result-buddy'),
    pip: document.getElementById('result-pip'),
    prizes: document.getElementById('go-prizes'),
    key: document.getElementById('result-key'),
    write: document.getElementById('write-these')
  };
  let writeCh = '';
  if (el.write) el.write.addEventListener('click', () => {
    if (!writeCh) return;
    Sfx.tap();
    Writer.openChar(writeCh);
  });
  let replayFn = null;
  let lastPack = '';

  /* opts: { packId, correct, total, score, bestStreak, line, replay }
       line   — optional custom summary ("You matched 8 pairs in 21 flips")
       replay — optional function that starts the same game again */
  function show(opts) {
    const total = opts.total || 1;
    const correct = opts.correct || 0;
    const ratio = correct / total;
    let stars = 1;
    if (ratio >= 0.9) stars = 3; else if (ratio >= 0.6) stars = 2;
    if (opts.stars) stars = opts.stars;
    el.stars.innerHTML = [0, 1, 2].map(i => '<span class="rs">' + ART.star(i < stars) + '</span>').join('');
    // stars land one by one, each with a little ding
    for (let i = 0; i < stars; i++) setTimeout(() => Sfx.fx('sparkle'), 300 + i * 250);
    if (el.pip) setPip(el.pip, stars === 3 ? 'cheer' : stars === 2 ? 'happy' : 'wave');

    const titles = stars === 3 ? ['闖關冠軍！', '太厲害了！', '全部都會！']
      : stars === 2 ? ['做得好！', '好棒！', '很厲害喔！']
      : ['有努力喔！', '多練習會更好！', '再玩一次吧！'];
    const title = titles[Math.floor(Math.random() * titles.length)];
    el.title.textContent = title + (stars === 3 ? ' 🏆' : stars === 2 ? ' 🎉' : ' 💪');
    const who = Store.getCurrentPlayer();
    const plain = `${who ? who + '，' : ''}答對 ${correct} / ${total} 題`;
    el.line.textContent = opts.line
      || plain + (opts.bestStreak >= 3 ? `  •  最多連對 🔥${opts.bestStreak}` : '');
    el.score.textContent = opts.score || 0;

    lastPack = opts.packId;
    replayFn = opts.replay || null;
    const isBest = Store.setBest(opts.packId, opts.score || 0);
    const best = Store.getBest(opts.packId);
    el.best.textContent = isBest ? '🏅 新紀錄！' : (best ? '最高分：' + best : '');

    // prize-machine coins: one per correct answer, plus a star bonus.
    // Chinese games pay double — a little nudge towards learning characters.
    const pack = Store.getPack(opts.packId);
    const zh = !!(pack && pack.lang === 'zh');
    let coinsEarned = correct + (stars === 3 ? 5 : stars === 2 ? 2 : 0);
    if (zh) coinsEarned *= 2;
    if (coinsEarned) { Store.addCoins(coinsEarned); Sfx.coin(); }
    el.coins.textContent = coinsEarned
      ? '💰 得到 ' + coinsEarned + ' 枚金幣！' + (zh ? ' 🀄 中文遊戲雙倍！' : '')
      : '';

    // daily quests + the parent's learning log
    Store.logRound(opts.packId, correct, total);
    const questsDone = []
      .concat(zh ? Store.bumpQuest('zhround', 1) : [])
      .concat(Store.bumpQuest('correct', correct))
      .concat(Store.noteGamePlayed(opts.packId));
    if (el.quests) {
      el.quests.innerHTML = questsDone
        .map(q => '🎯 完成今日任務！ ' + q.icon + ' +💰' + q.reward)
        .join('<br>');
      el.quests.classList.toggle('hidden', !questsDone.length);
      if (questsDone.length) { Sfx.coin(); Confetti.emojiBurst(['🎯', '⭐'], 10); }
    }
    if (el.prizes) el.prizes.textContent = '🎁 扭蛋 · 💰' + Store.getCoins();

    // a good round earns a key that opens a new game (a couple a day)
    const gotKey = stars >= 2 && Store.earnKey();
    if (el.key) {
      el.key.classList.toggle('hidden', !gotKey);
      if (gotKey) {
        const left = Store.lockedGames().length;
        el.key.textContent = '🔑 得到一把鑰匙，可以打開新遊戲！'
          + (left > 1 ? '（還有 ' + left + ' 個遊戲等你）' : '');
        setTimeout(() => { Sfx.coin(); Confetti.emojiBurst(['🔑', '✨'], 12); }, 900);

      }
    }

    // writing is the goal: offer to write a character met in this round,
    // the one with the fewest writing stars so far
    const met = Store.takeRoundChars().filter(ch => window.Writer && Writer.writable(ch));
    const ws = Store.getWriteStars();
    met.sort((a, b) => (ws[a] || 0) - (ws[b] || 0));
    writeCh = met[0] || '';
    if (el.write) {
      el.write.classList.toggle('hidden', !writeCh);
      el.write.innerHTML = writeCh ? '✍️ 寫寫看「<span class="wt-ch">' + writeCh + '</span>」' : '';
    }

    const buddy = Store.getBuddy();
    el.buddy.textContent = buddy;
    el.buddy.classList.toggle('hidden', !buddy);

    showScreen('results');
    Sfx.fanfare();
    // Pip reads the result in Chinese: "做得好！答對八題，總共十題。" (+ the key news)
    const spoken = t => String(t).replace(/[^\u3400-\u9fff\w\s，。！？、：/]+/gu, ' ').replace(/\s+/g, ' ').trim();
    const said = [{ text: title, lang: 'zh' }, { gap: 200 }];
    said.push({ text: opts.line ? spoken(opts.line) : `答對${correct}題，總共${total}題。`, lang: 'zh' });
    if (isBest && opts.score) said.push({ gap: 250 }, { text: '新紀錄！', lang: 'zh' });
    if (gotKey) said.push({ gap: 300 }, { text: '你得到一把鑰匙！可以去打開新遊戲囉！', lang: 'zh' });
    if (writeCh) said.push({ gap: 300 }, { text: '剛剛的「' + writeCh + '」，要不要寫寫看？', lang: 'zh' });
    setTimeout(() => { if (document.getElementById('screen-results').classList.contains('active')) Sfx.sayChain(said); }, 900);
    if (stars >= 2) { Confetti.rain(120); setTimeout(() => Confetti.rain(80), 600); }
    if (stars === 3) Confetti.emojiBurst(['⭐', '🌟'], 16);
  }

  // called by the "Play again" button
  function replay() { return replayFn; }
  function currentPack() { return lastPack; }

  return { show, replay, currentPack };
})();
