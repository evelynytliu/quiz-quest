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
    key: document.getElementById('result-key')
  };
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

    const titles = stars === 3 ? ['Quiz Champion!', 'Incredible!', 'Perfect brain!']
      : stars === 2 ? ['Great job!', 'Well done!', 'So good!']
      : ['Good try!', 'Keep practising!', 'Nice effort!'];
    const title = titles[Math.floor(Math.random() * titles.length)];
    el.title.textContent = title + (stars === 3 ? ' 🏆' : stars === 2 ? ' 🎉' : ' 💪');
    const who = Store.getCurrentPlayer();
    el.line.textContent = opts.line
      || `${who ? who + ', you' : 'You'} got ${correct} / ${total} right`
        + (opts.bestStreak >= 3 ? `  •  best streak 🔥${opts.bestStreak}` : '');
    el.score.textContent = opts.score || 0;

    lastPack = opts.packId;
    replayFn = opts.replay || null;
    const isBest = Store.setBest(opts.packId, opts.score || 0);
    const best = Store.getBest(opts.packId);
    el.best.textContent = isBest ? '🏅 New high score!' : (best ? 'High score: ' + best : '');

    // prize-machine coins: one per correct answer, plus a star bonus.
    // Chinese games pay double — a little nudge towards learning characters.
    const pack = Store.getPack(opts.packId);
    const zh = !!(pack && pack.lang === 'zh');
    let coinsEarned = correct + (stars === 3 ? 5 : stars === 2 ? 2 : 0);
    if (zh) coinsEarned *= 2;
    if (coinsEarned) { Store.addCoins(coinsEarned); Sfx.coin(); }
    el.coins.textContent = coinsEarned
      ? '💰 +' + coinsEarned + ' coins earned!' + (zh ? ' 🀄 ×2 bonus!' : '')
      : '';

    // daily quests + the parent's learning log
    Store.logRound(opts.packId, correct, total);
    const questsDone = []
      .concat(zh ? Store.bumpQuest('zhround', 1) : [])
      .concat(Store.bumpQuest('correct', correct))
      .concat(Store.noteGamePlayed(opts.packId));
    if (el.quests) {
      el.quests.innerHTML = questsDone
        .map(q => '🎯 Daily quest done! ' + q.icon + ' +💰' + q.reward)
        .join('<br>');
      el.quests.classList.toggle('hidden', !questsDone.length);
      if (questsDone.length) { Sfx.coin(); Confetti.emojiBurst(['🎯', '⭐'], 10); }
    }
    if (el.prizes) el.prizes.textContent = '🎁 Prizes · 💰' + Store.getCoins();

    // a good round earns a key that opens a new game (a couple a day)
    const gotKey = stars >= 2 && Store.earnKey();
    if (el.key) {
      el.key.classList.toggle('hidden', !gotKey);
      if (gotKey) {
        const left = Store.lockedGames().length;
        el.key.textContent = '🔑 You earned a key! Unlock a new game 得到一把鑰匙，可以開新遊戲！'
          + (left > 1 ? ' (' + left + ' games waiting)' : '');
        setTimeout(() => { Sfx.coin(); Confetti.emojiBurst(['🔑', '✨'], 12); }, 900);

      }
    }

    const buddy = Store.getBuddy();
    el.buddy.textContent = buddy;
    el.buddy.classList.toggle('hidden', !buddy);

    showScreen('results');
    Sfx.fanfare();
    // Pip reads the result: "Great job! You got 8 out of 10!" (+ the key news)
    const said = [{ text: title, lang: 'en' }, { gap: 200 }];
    if (opts.line) said.push({ text: String(opts.line).replace(/[^\x00-\x7f]+/g, ' ').trim(), lang: 'en' });
    else said.push({ text: 'You got', lang: 'en' }, { text: String(correct), lang: 'en' }, { text: 'out of', lang: 'en' }, { text: String(total), lang: 'en' });
    if (isBest && opts.score) said.push({ gap: 250 }, { text: 'New high score!', lang: 'en' });
    if (gotKey) said.push({ gap: 300 }, { text: 'You earned a key! Go unlock a new game!', lang: 'en' });
    setTimeout(() => { if (document.getElementById('screen-results').classList.contains('active')) Sfx.sayChain(said); }, 900);
    if (stars >= 2) { Confetti.rain(120); setTimeout(() => Confetti.rain(80), 600); }
    if (stars === 3) Confetti.emojiBurst(['⭐', '🌟'], 16);
  }

  // called by the "Play again" button
  function replay() { return replayFn; }
  function currentPack() { return lastPack; }

  return { show, replay, currentPack };
})();
