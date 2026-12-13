/* Quiz engine: countdown -> questions (timer + speed scoring + streaks) ->
   results. Relies on window.showScreen (main.js), window.Sfx, window.Confetti. */
window.Game = (function () {
  const SHAPES = ART.SHAPES;     // drawn triangle / diamond / circle / square

  let queue = [];
  let idx = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let correctCount = 0;
  let packId = '';
  let timer = null;
  let qStart = 0;
  let timerTotal = 0;     // ms for the current question
  let timerRemaining = 0; // ms left, banked whenever the timer is paused
  let timerRunStart = 0;  // Date.now() when the current running segment began
  let locked = false;
  let countdownTimer = null;
  let advanceTimer = null;
  let advTok = 0;          // bumped when the round moves on, so stale auto-advances do nothing
  let qTok = 0;            // bumped per question, so a late "done reading" can't start the wrong clock
  let timerStarted = false; // the clock starts only once Pip has finished reading
  let timed = true;        // Settings → Timer off = relaxed play, no clock
  let paused = false;      // the "Stop playing?" dialog is open

  // DOM
  const el = {
    cdPack: document.getElementById('countdown-pack'),
    cdNum: document.getElementById('countdown-number'),
    cdBuddy: document.getElementById('countdown-buddy'),
    progress: document.getElementById('q-progress'),
    timerBar: document.getElementById('timer-bar'),
    timerNum: document.getElementById('timer-num'),
    score: document.getElementById('q-score'),
    streakFlag: document.getElementById('q-streak'),
    streakCount: document.getElementById('streak-count'),
    qEmoji: document.getElementById('q-emoji'),
    qText: document.getElementById('q-text'),
    speakBtn: document.getElementById('q-speak'),
    listenBtn: document.getElementById('q-listen'),
    listenStatus: document.getElementById('q-listen-status'),
    answers: document.getElementById('answer-grid'),
    feedback: document.getElementById('feedback'),
    fbIcon: document.getElementById('feedback-icon'),
    fbStamp: document.getElementById('feedback-stamp'),
    timerWrap: document.getElementById('timer-wrap'),
    fbText: document.getElementById('feedback-text'),
    fbPoints: document.getElementById('feedback-points'),
    fbNext: document.getElementById('feedback-next')
  };

  // after answering, "hear it again" replays the answer (no clock to pause)
  let replay = null;
  el.speakBtn.addEventListener('click', () => {
    if (!queue[idx] || paused) return;
    Sfx.tap();
    if (locked) {
      if (!replay) return;
      Sfx.stopSpeak(); clearSpeaking(); stopKaraoke(); replay();
      return;
    }
    listenWhileReading(readCurrent);
  });
  // hearing something again never costs time: the clock waits while Pip talks
  function listenWhileReading(fn) {
    const tok = qTok;
    pauseTimer();
    fn();
    Sfx.whenIdle(() => { if (tok === qTok && !paused) { if (timerStarted) resumeTimer(); else beginTimer(tok); } }, 15000);
  }

  // Chinese-learning question types (answered by sound + pictures, no reading)
  //   zh:    hear a word, tap the character   zhpic: see a character, tap its picture
  //   zhodd: spot the one character that's different (Spot the Twin)
  function isZhType(q) { return q && (q.type === 'zh' || q.type === 'zhpic' || q.type === 'zhodd'); }
  // The quiz speaks the game's language: English games stay English, every
  // other game (Chinese games, Math Machine) is Chinese.
  let en = false;
  function isEnglishPack(id) { return !!id && id.indexOf('zh-') !== 0 && id !== 'math-machine'; }
  const T = (enText, zhText) => en ? enText : zhText;
  const say = (text, onState) => en ? Sfx.speak(text, onState) : Sfx.speakZh(text, onState);
  function setChrome() {
    document.documentElement.lang = en ? 'en' : 'zh-Hant';
    const lbl = el.speakBtn.querySelector('.q-speak-label');
    if (lbl) lbl.textContent = T('Hear it again', '再聽一次');
    el.speakBtn.title = T('Read it to me', '再聽一次');
    const pts = document.getElementById('q-pts'); if (pts) pts.textContent = T('pts', '分');
    const sw = document.getElementById('q-streak-word'); if (sw) sw.textContent = T('streak!', '連對！');
  }

  /* ---------- karaoke: light up a sentence's characters one by one ----------
     While a sentence is being spoken, each character grows and glows in turn,
     pulling young eyes off the emoji and onto the characters themselves.
     Sync: browsers that report live speech progress (boundary events) drive
     the highlight directly; elsewhere a timer paced by the device's measured
     speaking speed (Sfx.zhPace) keeps it close. */
  let karaokeTimer = null;
  let kCtl = null;                    // controller for the active karaoke
  function stopKaraoke() { clearTimeout(karaokeTimer); karaokeTimer = null; kCtl = null; }
  // The highlight only ever moves forward, one character at a time: when
  // speech reports it is further along, the highlight hurries to catch up
  // (never skipping a character); when speech is behind, it waits (never
  // lighting a character twice). iPhones report progress a word at a time
  // ("恐龍" · "騎" · "馬"), so the clock walks through a word on its own.
  function karaoke(target, text) {
    stopKaraoke();
    if (!target) return null;
    target.innerHTML = '';
    const spans = Array.from(text).map(c => {
      const s = document.createElement('span');
      s.className = 'kchar'; s.textContent = c;
      target.appendChild(s);
      return s;
    });
    const last = spans.length - 1;
    const HURRY = 70;                 // ms per character while catching up
    let i = -1;                       // the character lit now
    let want = -1;                    // where speech says it has reached
    let cap = last;                   // how far the clock may go on its own
    let done = false;                 // speech has finished
    const light = j => spans.forEach((s, k) => s.classList.toggle('lit', k === j));
    const tick = () => {
      clearTimeout(karaokeTimer);
      if (i >= cap) {                 // wait for speech (or wrap up when it's over)
        if (done) karaokeTimer = setTimeout(() => light(-1), 250);
        return;
      }
      i++;
      light(i);
      karaokeTimer = setTimeout(tick, (done || i < want) ? HURRY : Sfx.zhPace());
    };
    karaokeTimer = setTimeout(tick, 300);   // small lead-in while speech spins up
    kCtl = {
      // live speech progress: speech is now at character idx (a word of len)
      to(idx, len) {
        if (done || idx < 0 || idx > last) return;
        const end = Math.min(last, idx + Math.max(1, len || 2) - 1);
        if (idx <= i) { cap = Math.max(i, end); return; }   // highlight is ahead: hold
        want = idx; cap = end;
        tick();
      },
      // speech finished: light whatever is left, quickly, then clear
      end() {
        if (done) return;
        done = true; want = last; cap = last;
        tick();
      }
    };
    return kCtl;
  }
  // speech callbacks for a karaoke'd utterance — routed through the module
  // handle so a stale utterance can't drive a newer question's highlights
  function karaokeHooks(ctl) {
    return [
      on => { if (!on && kCtl === ctl && ctl) ctl.end(); },
      (idx, len) => { if (kCtl === ctl && ctl) ctl.to(idx, len); }
    ];
  }

  // read the current question aloud, the right way for its type
  function readCurrent() {
    const q = queue[idx];
    if (!q) return;
    clearSpeaking();
    if (isZhType(q)) {
      // character question: say the Chinese word (no English); a sentence on
      // the big tile follows along character by character as it's spoken.
      // q.say is a spoken prompt that must not give the answer away
      // ("有幾隻貓？", "大，相反的是什麼？")
      if (q.say) {
        Sfx.speakZh(q.say);
      } else if (q.packId === 'zh-sentences' && q.type === 'zhpic') {
        const [onState, onBoundary] = karaokeHooks(karaoke(el.qEmoji, q.zh));
        Sfx.speakZh(q.zh, onState, onBoundary);
      } else {
        Sfx.speakZh(q.zh || q.options[q.correct] || q.emoji);
      }
    } else {
      if (en) Sfx.speakList(q.speak || q.text, q.options, setSpeaking);
      else Sfx.speakList(q.speakZh || q.speak || q.text, q.options, setSpeaking, null, 'zh');
    }
  }

  /* ---------- voice answering ---------- */
  let listenToken = 0;   // bumped to invalidate stale recognition callbacks

  function setListenState(state, msg) {
    // state: 'idle' | 'listening'
    if (!el.listenBtn) return;
    el.listenBtn.classList.toggle('listening', state === 'listening');
    el.listenBtn.textContent = state === 'listening' ? '🎤 Listening…' : '🎤 Say your answer';
    if (el.listenStatus) el.listenStatus.textContent = msg || '';
  }

  function cancelListening() {
    listenToken++;        // any in-flight session's callbacks become no-ops
    Voice.stop();
    if (el.listenBtn) el.listenBtn.classList.remove('listening');
  }

  function startListening() {
    if (locked || !Voice.supported()) return;
    const q = queue[idx];
    if (!q) return;
    Sfx.stopSpeak();
    clearSpeaking();
    pauseTimer();                 // stop the clock — give them time to speak
    const my = ++listenToken;

    // no answer was chosen: show a message and start the clock again
    function done(msg, speak) {
      if (my !== listenToken) return;
      listenToken++;              // ensure only one termination path runs
      setListenState('idle', msg || '');
      resumeTimer();
      if (speak) Sfx.speak(speak);
    }
    const TRY = "Didn't catch that — try again, or tap your answer.";   // the mic is offered in English games only

    Voice.start({
      onStart: () => { if (my !== listenToken) return; setListenState('listening', 'Listening… say your answer!'); },
      onResult: (alts) => {
        if (my !== listenToken || locked) return;
        const i = spokenToIndex(alts, q.options);
        if (i >= 0) {
          listenToken++;                        // handled — keep timer paused, we're answering
          setListenState('idle', '');
          setSpeaking(i, true);                 // briefly show what was picked
          Voice.stop();
          setTimeout(() => { if (locked) return; setSpeaking(i, false); answer(i, el.answers.children[i]); }, 350);
        }
        // no confident match: let onEnd call done() and resume the clock
      },
      onError: (code) => {
        if (code === 'not-allowed' || code === 'service-not-allowed')
          done('🎤 Microphone is off — allow it in Settings, or just tap.');
        else if (code === 'network')
          done('🌐 Need internet for voice — tap your answer instead.');
        else if (code !== 'aborted')
          done(TRY, "I didn't catch that. Try again, or tap your answer.");
        // 'aborted' = we stopped on purpose; ignore
      },
      onEnd: () => { done(TRY, "I didn't catch that. Try again, or tap your answer."); }
    });
  }

  if (el.listenBtn) el.listenBtn.addEventListener('click', () => { Sfx.tap(); startListening(); });

  /* ---------- 跟讀: record yourself saying the word, then hear it back ----------
     Kids love hearing their own voice — it makes them *want* to say the word
     out loud, which is half the battle of learning to read. */
  const echoBtn = document.getElementById('q-echo');
  const ECHO_MS = 2800;                     // recording window
  let echoState = 'idle';                   // idle | recording | playing
  let echoRec = null;
  let echoAudio = null;
  let echoStopTimer = null;
  let echoSupported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

  function setEchoLabel() {
    if (!echoBtn) return;
    echoBtn.textContent = echoState === 'recording' ? '🔴 唸出來！'
      : echoState === 'playing' ? '👂 這是你的聲音！'
      : '🎙️ 跟著唸';
    echoBtn.classList.toggle('listening', echoState === 'recording');
  }

  function cancelEcho() {
    clearTimeout(echoStopTimer);
    if (echoRec && echoRec.state !== 'inactive') { try { echoRec.stop(); } catch (e) {} }
    if (echoRec && echoRec.stream) echoRec.stream.getTracks().forEach(t => t.stop());
    echoRec = null;
    if (echoAudio) { try { echoAudio.pause(); } catch (e) {} echoAudio = null; }
    if (echoState !== 'idle') { echoState = 'idle'; setEchoLabel(); }
  }

  function startEcho() {
    if (locked || echoState === 'playing') return;
    if (echoState === 'recording') {         // tap again = done early
      clearTimeout(echoStopTimer);
      if (echoRec && echoRec.state !== 'inactive') echoRec.stop();
      return;
    }
    Sfx.stopSpeak();
    pauseTimer();                            // no rush while they practise
    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      const chunks = [];
      echoRec = new MediaRecorder(stream);
      echoRec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      echoRec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        clearTimeout(echoStopTimer);
        if (!chunks.length) { echoState = 'idle'; setEchoLabel(); resumeTimer(); return; }
        const url = URL.createObjectURL(new Blob(chunks));
        echoState = 'playing'; setEchoLabel();
        echoAudio = new Audio(url);
        echoAudio.onended = echoAudio.onerror = () => {
          URL.revokeObjectURL(url);
          echoAudio = null;
          echoState = 'idle'; setEchoLabel();
          resumeTimer();
        };
        echoAudio.play().catch(() => { echoState = 'idle'; setEchoLabel(); resumeTimer(); });
      };
      echoState = 'recording'; setEchoLabel();
      echoRec.start();
      echoStopTimer = setTimeout(() => { if (echoRec && echoRec.state !== 'inactive') echoRec.stop(); }, ECHO_MS);
    }).catch(() => {
      // mic blocked — hide the button for the rest of the session
      echoSupported = false;
      echoBtn.classList.add('hidden');
      if (el.listenStatus) el.listenStatus.textContent = '🎤 麥克風沒有打開，還是可以點和聽喔！';
      resumeTimer();
    });
  }

  if (echoBtn) echoBtn.addEventListener('click', () => { Sfx.tap(); startEcho(); });

  // ----- match spoken words to one of the on-screen options -----
  const NUMWORDS = { zero:'0', one:'1', two:'2', three:'3', four:'4', five:'5', six:'6',
    seven:'7', eight:'8', nine:'9', ten:'10', eleven:'11', twelve:'12', thirteen:'13',
    fourteen:'14', fifteen:'15', sixteen:'16', seventeen:'17', eighteen:'18',
    nineteen:'19', twenty:'20' };
  const TRUE_WORDS = ['true', 'yes', 'right', 'correct', 'yeah', 'yep', 'yup'];
  const FALSE_WORDS = ['false', 'no', 'wrong', 'nope', 'nah'];
  // little filler / article words that shouldn't have to be spoken
  const STOP = { a:1, an:1, the:1, of:1, is:1, it:1, its:1, to:1, and:1, or:1,
    um:1, uh:1, er:1, please:1, maybe:1, answer:1 };

  function normalize(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function toDigits(s) { return s.split(' ').map(w => NUMWORDS[w] || w).join(' '); }
  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(new Array(n).fill(0)));
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d[m][n];
  }

  // the "key" words of an option, with little filler/article words removed
  // so "a rock" just needs "rock", "the moon" just needs "moon".
  function keyWords(normOpt) {
    const toks = normOpt.split(' ').filter(w => w && !STOP[w]);
    return toks.length ? toks : normOpt.split(' ').filter(Boolean);
  }

  function spokenToIndex(alts, options) {
    const optNorm = options.map(o => toDigits(normalize(o)));
    const optKeys = optNorm.map(keyWords);
    let best = -1, bestScore = 0;

    for (const raw of alts || []) {
      const t = toDigits(normalize(raw));
      if (!t) continue;
      const tokens = t.split(' ').filter(Boolean);
      const tokenSet = {};
      tokens.forEach(tk => { tokenSet[tk] = 1; });

      // True / False questions: accept friendly synonyms
      if (options.length === 2 && (optNorm[0] === 'true' || optNorm[1] === 'false')) {
        const ti = optNorm[0] === 'true' ? 0 : 1;
        const fi = optNorm[1] === 'false' ? 1 : 0;
        for (const tok of tokens) {
          if (TRUE_WORDS.indexOf(tok) >= 0) return ti;
          if (FALSE_WORDS.indexOf(tok) >= 0) return fi;
        }
      }

      for (let i = 0; i < optNorm.length; i++) {
        const o = optNorm[i], keys = optKeys[i];
        let score = 0;
        if (t === o) score = 100;                                  // exact
        else if (o.length >= 3 && t.indexOf(o) >= 0) score = 90;   // whole option said inside a sentence
        else {
          // how many of the option's key words did they say? (any one is enough)
          let hit = 0, near = 0;
          for (const w of keys) {
            if (tokenSet[w]) hit++;
            else if (w.length >= 4 && tokens.some(tk => lev(tk, w) <= 1)) near++;
          }
          if (keys.length) {
            if (hit === keys.length) score = 95;                   // said every key word
            else if (hit > 0) score = 84;                          // said at least one key word
            else if (near === keys.length) score = 80;             // close on every key word
            else if (near > 0) score = 74;                         // close on a key word
          }
        }
        if (score > bestScore) { bestScore = score; best = i; }
      }
    }
    return bestScore >= 72 ? best : -1;   // need a fairly confident match
  }

  el.fbNext.addEventListener('click', () => {
    if (!locked || paused) return;
    Sfx.tap(); clearTimeout(advanceTimer); advTok++; Sfx.stopSpeak(); next();
  });

  function start(pId, questions) {
    packId = pId;
    queue = questions;
    idx = 0; score = 0; streak = 0; bestStreak = 0; correctCount = 0;
    paused = false;
    timed = Store.getSettings().timer !== false;
    en = isEnglishPack(pId);
    setChrome();
    Store.takeRoundChars();          // a fresh list of characters met this round
    Sfx.resume();
    runCountdown();
  }

  function runCountdown() {
    const pack = Store.getPack(packId);
    const who = Store.getCurrentPlayer();
    const title = pack ? (en ? pack.name : (window.packTitle ? window.packTitle(pack) : pack.name)) : '';
    el.cdPack.textContent = (pack ? pack.emoji + ' ' + title : '') + (who ? ' · ' + who : '');
    if (en) Sfx.sayChain([{ text: (title ? title + '! ' : '') + 'Get ready!', lang: 'en' }]);
    else Sfx.speakZh((title ? title + '！' : '') + '準備好了嗎？');
    const buddy = Store.getBuddy();
    el.cdBuddy.textContent = buddy;
    el.cdBuddy.classList.toggle('hidden', !buddy);
    showScreen('countdown');
    let n = 3;
    el.cdNum.textContent = n;
    setTimeout(() => Sfx.beep(), 0);
    countdownTimer = setInterval(() => {
      n--;
      if (n > 0) {
        el.cdNum.textContent = n;
        el.cdNum.style.animation = 'none'; void el.cdNum.offsetWidth; el.cdNum.style.animation = 'pop .6s ease';
        Sfx.beep();
      } else {
        el.cdNum.textContent = T('GO!', '開始！');
        el.cdNum.style.animation = 'none'; void el.cdNum.offsetWidth; el.cdNum.style.animation = 'pop .6s ease';
        Sfx.go();
        clearInterval(countdownTimer);
        setTimeout(showQuestion, 650);
      }
    }, 800);
  }

  // gently enlarge the answer button the voice is currently reading
  function setSpeaking(i, on) {
    const b = el.answers.children[i];
    if (b) b.classList.toggle('speaking', on);
  }
  function clearSpeaking() {
    [...el.answers.children].forEach(b => b.classList.remove('speaking'));
  }

  function showQuestion() {
    locked = false;
    replay = null;
    qTok++;
    advTok++;
    stopKaraoke();
    const q = queue[idx];
    showScreen('quiz');
    if (window.scrollY > 0) window.scrollTo(0, 0);   // phones may have scrolled down to the feedback card
    el.progress.textContent = (idx + 1) + ' / ' + queue.length;
    el.score.textContent = score;
    el.feedback.classList.add('hidden');
    if (el.fbStamp) el.fbStamp.classList.add('hidden');

    // ----- question visual -----
    const isCJK = q.emoji && /[㐀-鿿぀-ヿ가-힯]/.test(q.emoji);
    const cjkLen = isCJK ? Array.from(q.emoji).length : 0;
    // 1 char: big square tile · 2 chars: wide tile · 3+ chars: sentence banner
    el.qEmoji.className = 'q-emoji' + (isCJK ? ' cjk-char' : '')
      + (cjkLen > 1 ? ' cjk-word' : '') + (cjkLen > 2 ? ' cjk-sent' : '')
      + (q.count ? ' count-tile' : '');
    if (q.math) {
      el.qEmoji.textContent = ['🚀', '🌟', '🧠', '🤖', '🎯', '🦖', '🍩', '⚡'][Math.floor(Math.random() * 8)];
      el.qText.innerHTML = renderMath(q.math, q.level);
    } else {
      el.qEmoji.textContent = q.emoji || '❓';
      el.qText.textContent = q.text;
    }

    // streak flag
    if (streak >= 2) { el.streakFlag.classList.remove('hidden'); el.streakCount.textContent = streak; }
    else { el.streakFlag.classList.add('hidden'); }

    // ----- answers -----
    el.answers.innerHTML = '';
    if (q.type === 'tf') {
      // big O (True) / X (False) buttons
      el.answers.className = 'answer-grid tf-grid';
      const defs = [
        { cls: 'tf-o', sym: ART.bigO, label: q.options[0] || 'True' },
        { cls: 'tf-x', sym: ART.bigX, label: q.options[1] || 'False' }
      ];
      defs.forEach((d, i) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn tf-btn ' + d.cls;
        btn.innerHTML = '<span class="tf-sym">' + d.sym + '</span>'
          + '<span class="tf-label">' + escapeHtml(d.label) + '</span>';
        btn.addEventListener('click', () => answer(i, btn));
        el.answers.appendChild(btn);
      });
    } else if (q.type === 'zhodd') {
      // Spot the Twin: identical tiles, one look-alike — no 🔊 chips before
      // answering (the sound would give it away), the eyes have to do the
      // work. Once answered, every tile speaks its own character when tapped.
      el.answers.className = 'answer-grid odd-grid' + (q.options.length > 4 ? ' odd-grid-6' : '');
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn zh-opt odd-opt a' + (i % 7);
        btn.innerHTML = '<span class="zh-opt-char"></span>';
        btn.querySelector('.zh-opt-char').textContent = opt;
        btn.addEventListener('click', () => {
          if (!locked) { answer(i, btn); return; }
          // reviewing after the answer: say this tile's character and meaning
          Sfx.stopSpeak();
          [...el.answers.children].forEach(b => b.classList.remove('speaking'));
          Sfx.speakZhEn(opt, opt === q.zh ? q.en : q.baseEn, on => setSpeaking(i, on));
        });
        el.answers.appendChild(btn);
      });
    } else if (isZhType(q)) {
      // Chinese: tap the character you heard (zh) or the picture that matches
      // the character (zhpic); the 🔊 chip says that option in Mandarin
      el.answers.className = 'answer-grid';
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn zh-opt a' + i;
        btn.innerHTML = '<span class="zh-opt-char"></span><span class="opt-speak" title="Hear it">' + ART.speaker + '</span>';
        const chSpan = btn.querySelector('.zh-opt-char');
        chSpan.textContent = opt;
        // count visible symbols, ignoring emoji variation selectors / joiners
        const optLen = Array.from(opt.replace(/[\uFE0E\uFE0F\u200D]/g, '')).length;
        if (q.type === 'zh' && optLen > 1) chSpan.classList.add('zh-opt-word');
        if (q.type === 'zh' && optLen > 4) chSpan.classList.add('zh-opt-sent');
        if (q.type === 'zhpic' && optLen > 1) chSpan.classList.add('zh-pic-multi');
        btn.addEventListener('click', () => answer(i, btn));
        const say = q.type === 'zhpic' && q.optZh ? q.optZh[i] : opt;
        btn.querySelector('.opt-speak').addEventListener('click', e => {
          e.stopPropagation();
          Sfx.tap(); Sfx.stopSpeak(); clearSpeaking(); stopKaraoke();
          if (locked) Sfx.speakZh(String(say), on => setSpeaking(i, on));   // reviewing after the answer
          else listenWhileReading(() => Sfx.speakZh(String(say), on => setSpeaking(i, on)));
        });
        el.answers.appendChild(btn);
      });
    } else {
      // multiple choice — each with a 🔊 chip so kids can hear that one option
      el.answers.className = 'answer-grid';
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn a' + i;
        btn.innerHTML = '<span class="shape">' + SHAPES[i % 4] + '</span>'
          + '<span class="label">' + escapeHtml(opt) + '</span>'
          + '<span class="opt-speak" title="' + T('Hear it', '聽一聽') + '">' + ART.speaker + '</span>';
        btn.addEventListener('click', () => answer(i, btn));
        btn.querySelector('.opt-speak').addEventListener('click', e => {
          e.stopPropagation();
          Sfx.tap(); Sfx.stopSpeak(); clearSpeaking();
          if (locked) say(String(opt), on => setSpeaking(i, on));            // reviewing after the answer
          else listenWhileReading(() => say(String(opt), on => setSpeaking(i, on)));
        });
        el.answers.appendChild(btn);
      });
    }

    // voice answering: offer the mic only when supported (not on Chinese qs)
    cancelListening();
    if (el.listenBtn) {
      if (Voice.supported() && en && !isZhType(q)) { el.listenBtn.classList.remove('hidden'); el.listenBtn.disabled = false; }
      else { el.listenBtn.classList.add('hidden'); }
    }
    setListenState('idle', '');
    // 跟讀 echo button: Chinese questions only
    cancelEcho();
    if (echoBtn) echoBtn.classList.toggle('hidden', !(isZhType(q) && q.type !== 'zhodd' && echoSupported));

    // auto-read the question aloud (Chinese-aware), kids decode by sound;
    // the clock waits (striped bar) until Pip has finished reading
    prepTimer(q.time || 30);
    const tok = qTok;
    setTimeout(() => {
      if (tok !== qTok || locked) return;
      readCurrent();
      Sfx.whenIdle(() => { if (tok === qTok && !paused) beginTimer(tok); }, 16000);
    }, 300);
    qStart = Date.now();
  }

  const MATH_OBJ = ['🍎', '🍪', '⭐', '🚀', '🏀', '🐢', '🎈', '⚽', '🦖', '🍓', '🐠', '🧁'];
  function renderMath(m, level) {
    const eq = '<div class="m-eq">'
      + '<span class="m-tile">' + m.a + '</span>'
      + '<span class="m-opb">' + m.op + '</span>'
      + '<span class="m-tile t2">' + m.b + '</span>'
      + '<span class="m-eqs">=</span>'
      + '<span class="m-qm">?</span></div>';
    if (level === 1) {
      const e = MATH_OBJ[Math.floor(Math.random() * MATH_OBJ.length)];
      if (m.op === '+') {
        return '<div class="m-objects">' + group(m.a, e) + '<span class="m-op2">＋</span>' + group(m.b, e) + '</div>' + eq;
      }
      return '<div class="m-objects">' + group(m.a, e, m.a - m.b) + '</div>'
        + '<div class="m-take">take away ' + m.b + '</div>' + eq;
    }
    return eq;
  }
  function group(n, e, fadeFrom) {
    let s = '<span class="m-grp">';
    for (let i = 0; i < n; i++) s += '<span class="ob' + (fadeFrom != null && i >= fadeFrom ? ' gone' : '') + '">' + e + '</span>';
    return s + '</span>';
  }

  // show a full, waiting clock; it starts when beginTimer() is called
  function prepTimer(seconds) {
    clearInterval(timer); timer = null;
    timerStarted = false;
    timerTotal = seconds * 1000;
    timerRemaining = timerTotal;
    el.timerBar.classList.remove('warn');
    el.timerBar.style.width = '100%';
    el.timerNum.textContent = seconds;
    if (el.timerWrap) {
      el.timerWrap.classList.toggle('off', !timed);
      el.timerWrap.classList.add('wait');
    }
  }
  function beginTimer(tok) {
    if (tok !== qTok || timerStarted || locked || paused) return;
    timerStarted = true;
    if (el.timerWrap) el.timerWrap.classList.remove('wait');
    if (timed) runTimer();
  }

  function runTimer() {
    clearInterval(timer);
    timerRunStart = Date.now();
    timer = setInterval(() => {
      const left = Math.max(0, timerRemaining - (Date.now() - timerRunStart));
      const pct = (left / timerTotal) * 100;
      el.timerBar.style.width = pct + '%';
      const secLeft = Math.ceil(left / 1000);
      el.timerNum.textContent = secLeft;
      if (pct < 35) el.timerBar.classList.add('warn');
      if (secLeft <= 5 && secLeft > 0 && !locked) Sfx.tick();
      if (left <= 0) { clearInterval(timer); timer = null; if (!locked) timeUp(); }
    }, 100);
  }

  // pause the countdown (e.g. while listening to a spoken answer)
  function pauseTimer() {
    if (!timer) return;
    timerRemaining = Math.max(0, timerRemaining - (Date.now() - timerRunStart));
    clearInterval(timer); timer = null;
  }
  function resumeTimer() {
    if (timer || locked || paused || !timerStarted || !timed || timerRemaining <= 0) return;
    runTimer();
  }
  // seconds actually consumed so far (excludes any paused/talking time)
  function timerUsedSeconds() {
    let left = timerRemaining;
    if (timer) left = Math.max(0, timerRemaining - (Date.now() - timerRunStart));
    return (timerTotal - left) / 1000;
  }

  function answer(choice, btn) {
    if (locked) return;
    locked = true;
    clearInterval(timer);
    Sfx.stopSpeak();
    cancelListening();
    cancelEcho();
    if (el.listenBtn) el.listenBtn.disabled = true;
    setListenState('idle', '');
    const q = queue[idx];
    const right = choice === q.correct;
    const used = timerUsedSeconds();   // excludes time spent talking/listening
    const limit = q.time || 30;

    // disable buttons & reveal (twin tiles stay tappable so each one can
    // be heard while reviewing)
    [...el.answers.children].forEach((b, i) => {
      if (q.type !== 'zhodd') {
        b.style.pointerEvents = 'none';
        const sp = b.querySelector('.opt-speak'); if (sp) sp.style.pointerEvents = 'auto';   // still hear each one
      }
      b.classList.remove('speaking');
      if (i === q.correct) b.classList.add('right');
      else if (i === choice) b.classList.add('wrong');
      else b.classList.add('dimmed');
    });
    // Spot the Twin: the first thing they hear is the character they tapped
    if (q.type === 'zhodd') Sfx.speakZh(q.options[choice]);

    // the Garden remembers every character met, right or wrong
    if (isZhType(q) && q.zh) Store.noteChars(q.zh, right);

    let gained = 0;
    if (right) {
      const factor = Math.max(0, 1 - (used / limit) * 0.5); // speed bonus, min ~half
      gained = timed ? Math.round(500 + 500 * factor) : 750; // 500..1000 (relaxed play: 750)
      streak++;
      bestStreak = Math.max(bestStreak, streak);
      if (streak >= 2) gained += Math.min(streak, 8) * 50;  // streak bonus
      score += gained;
      correctCount++;
      Sfx.correct();
      setTimeout(() => Sfx.stamp(), 180);
      Confetti.burst(40);
      // streak milestones get an extra emoji shower
      if (streak >= 3) {
        const ems = streak >= 7 ? ['🔥', '⭐', '⚡'] : streak >= 5 ? ['🔥', '⚡'] : ['🔥'];
        Confetti.emojiBurst(ems, 8 + streak * 2);
      }
    } else {
      streak = 0;
      Sfx.wrong();
    }

    el.score.textContent = score;
    showFeedback(right, gained, q.options[q.correct]);
  }

  function timeUp() {
    locked = true;
    Sfx.stopSpeak();
    cancelListening();
    cancelEcho();
    if (el.listenBtn) el.listenBtn.disabled = true;
    setListenState('idle', '');
    const q = queue[idx];
    [...el.answers.children].forEach((b, i) => {
      if (q.type !== 'zhodd') {
        b.style.pointerEvents = 'none';
        const sp = b.querySelector('.opt-speak'); if (sp) sp.style.pointerEvents = 'auto';   // still hear each one
      }
      b.classList.remove('speaking');
      if (i === q.correct) b.classList.add('right'); else b.classList.add('dimmed');
    });
    streak = 0;
    if (isZhType(q) && q.zh) Store.noteChars(q.zh, false);
    Sfx.wrong();
    showFeedback(null, 0, q.options[q.correct]);
  }

  const PRAISE = { en: ['Yes!', 'You got it!', 'Awesome!', 'Super!', 'Nice one!', 'Correct!'],
                  zh: ['答對了！', '好棒！', '太厲害了！', '沒錯！', '你好棒！'] };
  const STAMPS = { en: ['YES!', 'WOW!', 'GREAT!', 'SUPER!'], zh: ['讚！', '好棒！', '答對！', '厲害！'] };
  const TRYAGAIN = { en: ['Good try!', 'Almost!', 'Keep going!', 'Nice try!'], zh: ['差一點點！', '沒關係！', '再試試看！', '加油！'] };
  const lang = () => en ? 'en' : 'zh';
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // the small English meaning next to a Chinese word — only when grown-ups turn it on
  const hint = w => (w && Store.getSettings().enHint) ? ' ' + w : '';

  function showFeedback(right, gained, correctText) {
    clearTimeout(advanceTimer);
    el.feedback.classList.remove('hidden');
    el.feedback.classList.toggle('correct', right === true);
    el.feedback.classList.toggle('wrong', right !== true);

    // the quiz buddy pops out to cheer (or console)
    const buddyBox = document.getElementById('feedback-buddy');
    if (buddyBox) {
      const buddy = Store.getBuddy();
      buddyBox.classList.toggle('hidden', !buddy);
      if (buddy) {
        document.getElementById('fb-buddy-emoji').textContent = buddy;
        document.getElementById('fb-buddy-mood').textContent = right === true ? '🎉' : '🤗';
        buddyBox.classList.remove('cheer', 'comfort');
        void buddyBox.offsetWidth;
        buddyBox.classList.add(right === true ? 'cheer' : 'comfort');
      }
    }

    const cq = queue[idx];
    const isZh = isZhType(cq);
    // for Chinese questions, reinforce the word: say it in Mandarin, then its
    // English meaning ("魚 ... fish!") — q.zh is the character even when the
    // tapped answer was a picture. Whole sentences stay Mandarin-only: the
    // English translation is long, gets cut off, and doesn't help here.
    // q.after overrides what's said afterwards (opposites say both words:
    // "大、小 … big and small")
    const zhWord = isZh ? (cq.after ? cq.after.zh : (cq.zh || correctText)) : '';
    const enWord = cq.after ? cq.after.en : cq.en;
    const isSentence = cq.packId === 'zh-sentences';
    const sayAnswer = () => {
      if (cq.seq) {
        // "木 … tree" with every 木 tile glowing, then "本 … root" on the odd one
        const tiles = [...el.answers.children];
        Sfx.speakSeq(cq.seq, (i, on) => {
          tiles.forEach((b, k) => {
            const isOdd = cq.options[k] === cq.zh;
            if ((i === 0 && !isOdd) || (i === 1 && isOdd)) b.classList.toggle('speaking', on);
          });
        });
        return;
      }
      if (!isSentence) { Sfx.speakZhEn(zhWord, enWord); return; }
      // follow the spoken sentence character by character: on the big tile
      // (picture questions) or on the correct answer button (sentence options)
      const target = cq.type === 'zhpic'
        ? el.qEmoji
        : (el.answers.children[cq.correct] && el.answers.children[cq.correct].querySelector('.zh-opt-char'));
      const [onState, onBoundary] = karaokeHooks(karaoke(target, zhWord));
      Sfx.speakZh(zhWord, onState, onBoundary);
    };
    // Pip pops up: cheering, comforting (never cross), or thinking at time-up
    el.fbIcon.innerHTML = ART.pip({ mood: right === true ? 'cheer' : right === false ? 'oops' : 'think' });
    el.fbIcon.style.animation = 'none'; void el.fbIcon.offsetWidth; el.fbIcon.style.animation = '';
    if (el.fbStamp) {
      el.fbStamp.classList.toggle('hidden', right !== true);
      if (right === true) {
        el.fbStamp.textContent = pick(STAMPS[lang()]);
        el.fbStamp.classList.remove('show'); void el.fbStamp.offsetWidth; el.fbStamp.classList.add('show');
      }
    }
    // phones: the card is under the answers — bring the right answer and the
    // card into view together
    if (getComputedStyle(el.feedback).position !== 'fixed') {
      requestAnimationFrame(() => el.feedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
    const tok = ++advTok;
    // "hear it again" after answering: the answer, read the same way
    const qSaid = [].concat(cq.speakZh || cq.speak || cq.text || []).map(String);
    replay = isZh ? sayAnswer
      : () => Sfx.sayChain([].concat(
          qSaid.map(t => ({ text: t, lang: lang() })),
          [{ gap: 250 }, { text: T('The answer is', '答案是'), lang: lang() }, { text: String(correctText), lang: lang() }]));
    const autoNext = ms => { advanceTimer = setTimeout(() => Sfx.whenIdle(() => { if (tok === advTok && !paused) next(); }, 6000), ms); };
    if (right === true) {
      const praise = pick(PRAISE[lang()]);
      el.fbText.textContent = praise;
      el.fbPoints.textContent = '+' + gained + (streak >= 2 ? '   🔥' + streak : '')
        + (cq.seq ? '   ' + cq.base + hint(cq.baseEn) + ' · ' + cq.zh + hint(cq.en) : '');
      el.fbNext.textContent = T('Next ▶', '下一題 ▶');
      // (twins wait for the tapped character to finish before teaching both)
      if (isZh) setTimeout(() => { if (tok === advTok) sayAnswer(); }, cq.seq ? 1100 : 350);
      else say(praise);
      // got it right — keep the pace, but Next can skip ahead. Whatever Pip
      // is saying is finished first (sentences and twins take longer).
      autoNext(cq.seq ? 5200 : isSentence ? 3300 : isZh ? 2600 : 1700);
    } else {
      const line = right === false ? pick(TRYAGAIN[lang()]) : T("Time's up!", '時間到！');
      el.fbText.textContent = line;
      el.fbPoints.innerHTML = T('The answer is: ', '答案是：') + '<span class="ans">' + escapeHtml(correctText)
        + (cq.picHint ? ' ' + cq.picHint : '') + '</span>'
        + (cq.seq ? escapeHtml(hint(cq.en)) + ' · 其他都是 <span class="ans">' + escapeHtml(cq.base) + '</span>' + escapeHtml(hint(cq.baseEn)) : '');
      el.fbNext.textContent = T('Got it ▶', '知道了 ▶');
      // wrong / timed out — read the answer aloud (in Mandarin for Chinese qs)
      if (isZh) setTimeout(() => { if (tok === advTok) sayAnswer(); }, cq.seq ? 1100 : 450);
      else if (en) setTimeout(() => tok === advTok && Sfx.sayChain([{ text: line, lang: 'en' }, { gap: 150 }, { text: 'The answer is', lang: 'en' }, { text: String(correctText), lang: 'en' }]), 450);
      else setTimeout(() => tok === advTok && Sfx.sayChain([{ text: line, lang: 'zh' }, { gap: 150 }, { text: '答案是', lang: 'zh' }, { text: String(correctText), lang: 'zh' }]), 450);
    }
  }

  function next() {
    idx++;
    if (idx < queue.length) showQuestion();
    else finish();
  }

  function finish() {
    el.feedback.classList.add('hidden');
    Results.show({ packId, correct: correctCount, total: queue.length, score, bestStreak });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function stop() {
    clearInterval(timer); timer = null; clearInterval(countdownTimer); clearTimeout(advanceTimer);
    advTok++; qTok++; paused = false;
    Sfx.stopSpeak(); cancelListening(); cancelEcho(); stopKaraoke();
  }

  // "Stop playing?" is open: freeze the clock and the auto-advance
  function pause() {
    if (paused) return;
    paused = true;
    pauseTimer();
    clearTimeout(advanceTimer);
    advTok++;
    Sfx.stopSpeak(); cancelListening(); cancelEcho(); clearSpeaking();
  }
  // back to the game: the clock carries on (or starts, if Pip hadn't finished
  // reading); after an answer the Next button waits for the child
  function resume() {
    if (!paused) return;
    paused = false;
    if (locked) return;
    if (timerStarted) resumeTimer(); else beginTimer(qTok);
  }

  function currentPack() { return packId; }

  return { start, stop, currentPack, pause, resume };
})();
