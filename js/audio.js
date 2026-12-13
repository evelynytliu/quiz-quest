/* Sound effects (Web Audio, synthesised live — no files, works offline) and
   read-aloud (recorded clips first, the browser voice as a fallback).

   Read-aloud runs through ONE queue: every speak* call cancels what is being
   said and starts a new chain of lines. Each line plays its recording when
   js/voice-clips.js lists one (English lines are keyed by their text, Chinese
   lines by "zh:" + text — see voice/語音錄製規劃.md), otherwise the device
   voice reads it. Lessons carried over from Question Islands:
     - every line has a safety timeout, because onend is not always fired
     - audio is unlocked on the first tap (iPad Safari stays silent otherwise)
     - speech is reset when the app goes to the background and comes back
   The public API is unchanged, so every game keeps calling Sfx.* as before. */
window.Sfx = (function () {
  let ctx = null, out = null;
  let muted = false;                         // everything off (legacy switch)
  let sfxOn = true, voiceOn = true;          // the two switches in Settings
  let enHint = false;                        // grown-ups area: say the English meaning after Chinese words

  /* ================= effects ================= */
  function ac() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC(); out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination); }
    catch (e) { ctx = null; }
    return ctx;
  }
  function tone(f, d, { type = 'sine', v = .15, at = 0, to = null } = {}) {
    const c = ac(); if (!c) return; const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05);
  }
  function noise(d, { v = .2, at = 0, f = 800, q = 1, type = 'lowpass' } = {}) {
    const c = ac(); if (!c) return; const t = c.currentTime + at;
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * d), c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t);
  }
  const FX = {
    tap: () => tone(720, .07, { type: 'triangle', v: .08 }),
    pop: () => { tone(480, .14, { v: .14, to: 980 }); },
    coin: () => { tone(988, .08, { type: 'square', v: .07 }); tone(1319, .26, { type: 'square', v: .07, at: .08 }); },
    stamp: () => { noise(.16, { v: .5, f: 380 }); tone(120, .2, { v: .28, to: 55 }); },
    // right answer: bright little arpeggio with a sparkle on top
    correct: () => {
      [523, 659, 784].forEach((f, i) => tone(f, .22, { type: 'triangle', v: .12, at: i * .07 }));
      [1568, 2093].forEach((f, i) => tone(f, .3, { v: .04, at: .22 + i * .06 }));
    },
    // wrong answer: one soft, low "boop" — never a harsh buzzer
    wrong: () => tone(330, .3, { type: 'triangle', v: .09, to: 200 }),
    tick: () => tone(1500, .03, { type: 'square', v: .025 }),
    beep: () => tone(660, .16, { type: 'triangle', v: .14 }),
    go: () => { tone(784, .12, { type: 'triangle', v: .14 }); tone(1047, .35, { type: 'triangle', v: .14, at: .1 }); },
    whoosh: () => noise(.45, { v: .12, f: 1200, type: 'bandpass', q: .7 }),
    sparkle: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, .32, { v: .05, at: i * .06 })),
    fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? .7 : .17, { type: 'triangle', v: .11, at: i * .11 }))
  };
  function fx(name) { if (muted || !sfxOn || !ac()) return; try { FX[name] && FX[name](); } catch (e) {} }

  /* ================= voices ================= */
  const hasTTS = 'speechSynthesis' in window;
  let voice = null, zhVoice = null;
  // The most natural voice the device has is chosen by rank, so it is the
  // same one every time; a grown-up can pin another one per device.
  const VOICE_KEY = 'milesQuiz.voice.v1';
  function pinned() { try { return JSON.parse(localStorage.getItem(VOICE_KEY)) || {}; } catch (e) { return {}; } }
  // joke and retro voices that ship with Apple devices, and robotic engines
  const ODD = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b|eloquence|espeak|novelty/i;
  function quality(v) {
    const id = String(v.name || '') + ' ' + String(v.voiceURI || '');
    let s = 0;
    if (/natural|neural/i.test(id)) s += 60;                    // Edge online voices
    if (/premium|高品質/i.test(id)) s += 50;                     // Apple downloaded voices
    else if (/enhanced|優化|增強|加強/i.test(id)) s += 40;
    if (/google/i.test(id)) s += 30;                             // Chrome's network voices
    if (ODD.test(id)) s -= 200;
    return s;
  }
  function zhScore(v) {
    const lang = String(v.lang || ''), name = String(v.name || '');
    // Cantonese (yue-Hant-HK, zh-HK) is NOT Mandarin and must never win
    if (/^yue/i.test(lang) || /(-|_)hk/i.test(lang) || /cantonese|廣東話|粵語|粤语/i.test(name)) return -1000;
    let s = quality(v);
    if (/^(zh|cmn)(-|_)(tw|hant)/i.test(lang) || /台灣|臺灣|國語/i.test(name)) s += 100;   // Taiwan Mandarin
    else if (/^(zh|cmn)(-|_)(cn|hans)/i.test(lang) || /^cmn/i.test(lang)) s += 40;
    else if (/^zh$/i.test(lang)) s += 30;
    if (/hsiaochen|曉臻/i.test(name)) s += 12;     // warm and clear
    else if (/hsiaoyu|曉雨/i.test(name)) s += 8;
    else if (/mei-?jia|美佳/i.test(name)) s += 10;
    else if (/yating|雅婷/i.test(name)) s += 6;
    else if (/hanhan|涵涵/i.test(name)) s += 3;
    return s;
  }
  function enScore(v) {
    const lang = String(v.lang || ''), name = String(v.name || '');
    let s = quality(v);
    if (/^en(-|_)us/i.test(lang)) s += 50; else if (/^en(-|_)(gb|au|ca|ie|nz)/i.test(lang)) s += 25; else s += 10;
    if (/\b(ava|emma|jenny|aria)\b/i.test(name)) s += 12;
    else if (/samantha/i.test(name)) s += 10;
    else if (/\b(zoe|allison|susan|michelle|zira)\b/i.test(name)) s += 8;
    if (/\bana\b/i.test(name)) s -= 10;              // a child's voice: fun, but harder to understand
    return s;
  }
  function ranked(lang) {
    if (!hasTTS) return [];
    const all = speechSynthesis.getVoices() || [];
    const list = lang === 'zh'
      ? all.filter(v => /^(zh|yue|cmn)/i.test(v.lang) || /中文|國語|普通话|台灣|臺灣/i.test(v.name))
      : all.filter(v => /^en/i.test(v.lang));
    const score = lang === 'zh' ? zhScore : enScore;
    return list.map(v => ({ v, s: score(v) })).filter(x => x.s > -100)
      .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name)).map(x => x.v);
  }
  function pickVoice() {
    if (!hasTTS) return;
    const pin = pinned();
    const zh = ranked('zh'), en = ranked('en');
    // no Mandarin at all? use no voice: lang "zh-TW" lets the engine pick its own
    zhVoice = zh.find(v => v.voiceURI === pin.zh) || zh[0] || null;
    voice = en.find(v => v.voiceURI === pin.en) || en[0] || null;
  }
  // for the grown-ups area: every usable voice, best first
  function voiceChoices(lang) {
    const cur = lang === 'zh' ? zhVoice : voice;
    return ranked(lang).map((v, i) => ({ uri: v.voiceURI, name: v.name, lang: v.lang, best: i === 0, current: !!cur && cur.voiceURI === v.voiceURI }));
  }
  function pinVoice(lang, uri) {
    const pin = pinned();
    if (uri) pin[lang] = uri; else delete pin[lang];
    try { localStorage.setItem(VOICE_KEY, JSON.stringify(pin)); } catch (e) {}
    pickVoice();
  }
  function isPinned(lang) { return !!pinned()[lang]; }
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

  function zhAvailable() {
    if (zhVoice) return true;
    try { return (speechSynthesis.getVoices() || []).some(v => /^(zh|yue|cmn)/i.test(v.lang)); }
    catch (e) { return false; }
  }
  function zhVoiceInfo() { return zhVoice ? zhVoice.name + ' [' + zhVoice.lang + ']' : ''; }

  // How fast this device's Mandarin voice talks (ms per character), learned
  // from real utterances; paces the karaoke highlight where the browser
  // doesn't report live speech progress.
  let zhCharMs = 0;
  function noteZhTiming(chars, ms) {
    if (chars < 3) return;
    const per = ms / chars;
    if (per < 120 || per > 1200) return;
    zhCharMs = zhCharMs ? zhCharMs * 0.5 + per * 0.5 : per;
  }
  function zhPace() { return zhCharMs ? Math.min(800, Math.max(180, Math.round(zhCharMs))) : 480; }

  /* ================= the read-aloud queue ================= */
  const CLIPS = window.VOICE_CLIPS || {};
  const norm = t => String(t).trim().replace(/\s+/g, ' ');
  const clipFor = (text, lang) => CLIPS[(lang === 'zh' ? 'zh:' : '') + norm(text)];
  window.__voiceMiss = new Set();     // lines with no recording yet (handy when planning recordings)
  const player = new Audio(); player.preload = 'auto';
  // Recordings are decoded once into memory and played through Web Audio, so a
  // chain like "9 · 加 · 5 · 等於多少？" runs on without the pause an <audio>
  // element takes to load and start each file (long on iPhones). The <audio>
  // element is the fallback when Web Audio isn't available or a file won't decode.
  const bufs = new Map();             // src → Promise<AudioBuffer>
  function loadBuf(src) {
    if (bufs.has(src)) return bufs.get(src);
    const c = ac();
    if (!c || typeof fetch !== 'function') return Promise.reject(new Error('no web audio'));
    const p = fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => new Promise((ok, bad) => {         // old Safari only has the callback form
        const q = c.decodeAudioData(ab, ok, bad);
        if (q && q.then) q.then(ok, bad);
      }));
    p.catch(() => bufs.delete(src));
    bufs.set(src, p);
    return p;
  }
  const warm = src => { loadBuf(src).catch(() => {}); };
  let voiceOut = null, curNode = null;
  function voiceBus() {
    const c = ac(); if (!c) return null;
    if (!voiceOut) { voiceOut = c.createGain(); voiceOut.gain.value = 1; voiceOut.connect(c.destination); }
    return voiceOut;
  }
  // iPhone (iOS 17+): let Web Audio play even with the silent switch on, like the
  // <audio> element did, so turning to Web Audio doesn't mute Pip
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

  let chain = 0;                      // bumped whenever the queue is replaced or stopped
  let busy = false;
  let idleWaiters = [];

  function flushIdle() {
    setTimeout(() => {
      if (busy) return;
      const w = idleWaiters; idleWaiters = [];
      w.forEach(x => { clearTimeout(x.t); try { x.fn(); } catch (e) {} });
    }, 0);
  }
  // run fn once nothing is being read (now, or when the current chain ends,
  // is stopped, or after maxMs at the latest)
  function whenIdle(fn, maxMs) {
    if (!busy) { setTimeout(fn, 0); return; }
    const x = { fn };
    x.t = setTimeout(() => { idleWaiters = idleWaiters.filter(y => y !== x); fn(); }, maxMs || 15000);
    idleWaiters.push(x);
  }

  function stopSpeak() {
    chain++;
    busy = false;
    player.onended = player.onerror = null;
    try { player.pause(); } catch (e) {}
    if (curNode) { const n = curNode; curNode = null; n.onended = null; try { n.stop(); } catch (e) {} }
    if (hasTTS) { try { speechSynthesis.cancel(); } catch (e) {} }
    flushIdle();
  }

  /* one line: { text, lang: 'en' | 'zh', rate, onStart, onEnd, onBoundary }
     or a pause: { gap: ms } */
  function sayOne(it, id, done) {
    let finished = false, t0 = 0;
    const fin = () => {
      if (finished) return; finished = true; clearTimeout(safety);
      if (it.lang === 'zh' && t0) noteZhTiming(Array.from(String(it.text)).length, Date.now() - t0);
      if (id === chain && it.onEnd) { try { it.onEnd(); } catch (e) {} }
      done();
    };
    const begin = () => { t0 = Date.now(); if (id === chain && it.onStart) { try { it.onStart(); } catch (e) {} } };
    const len = String(it.text).length;
    const safety = setTimeout(fin, it.lang === 'zh' ? 3000 + len * 700 : 4000 + len * 130);

    const src = clipFor(it.text, it.lang);
    const tts = () => {
      if (!hasTTS) { fin(); return; }
      const u = new SpeechSynthesisUtterance(String(it.text));
      if (it.lang === 'zh') {
        u.lang = (zhVoice && zhVoice.lang) || 'zh-TW';
        u.rate = it.rate || .75; u.pitch = 1.05; if (zhVoice) u.voice = zhVoice;
      } else {
        u.lang = 'en-US'; u.rate = it.rate || .85; u.pitch = 1.1; if (voice) u.voice = voice;
      }
      u.volume = it.silent ? 0 : 1;
      u.onstart = begin; u.onend = fin; u.onerror = fin;
      if (it.onBoundary) u.onboundary = e => {
        if (id === chain && e && typeof e.charIndex === 'number') { try { it.onBoundary(e.charIndex, e.charLength || 0); } catch (er) {} }
      };
      try { speechSynthesis.speak(u); } catch (e) { fin(); }
    };
    if (src) {
      let fellBack = false, follow = 0;
      const stopFollow = () => { clearInterval(follow); follow = 0; };
      const fall = () => { stopFollow(); if (fellBack || finished || id !== chain) return; fellBack = true; tts(); };
      // a recording has no word timings: report progress in proportion to how
      // much of the clip has played (skipping its short silent head and tail)
      const startFollow = pos => {
        if (!it.onBoundary || follow) return;
        const n = Array.from(String(it.text)).length;
        let last = -1;
        follow = setInterval(() => {
          if (id !== chain || finished) { stopFollow(); return; }
          const [t, d] = pos();
          if (!d || !isFinite(d)) return;
          const f = Math.min(.999, Math.max(0, (t - .05) / Math.max(.2, d - .15)));
          const k = Math.floor(f * n);
          if (k !== last) { last = k; try { it.onBoundary(k, 1); } catch (e) {} }
        }, 30);
      };
      const viaElement = () => {
        if (id !== chain || finished) return;
        player.onended = () => { stopFollow(); if (id === chain) fin(); };
        player.onerror = fall;
        player.onplaying = () => { begin(); startFollow(() => [player.currentTime, player.duration]); };
        player.src = src;
        const p = player.play();
        if (p && p.catch) p.catch(e => { if (!e || e.name !== 'AbortError') fall(); });
      };
      const c = ac();
      if (!c || c.state !== 'running') { viaElement(); return; }   // not unlocked yet
      loadBuf(src).then(buf => {
        if (id !== chain || finished) return;
        const node = c.createBufferSource();
        node.buffer = buf;
        node.connect(voiceBus());
        node.onended = () => { if (curNode === node) curNode = null; stopFollow(); if (id === chain) fin(); };
        curNode = node;
        const at = c.currentTime;
        node.start();
        begin();
        startFollow(() => [c.currentTime - at, buf.duration]);
      }, viaElement);
      return;
    }
    if (!it.silent && !it.name) window.__voiceMiss.add((it.lang === 'zh' ? 'zh:' : '') + norm(it.text));
    tts();
  }

  // A Mandarin line with a player's name in it ("嗨，以澈！今天要不要寫三個字？")
  // has no recording of its own. Rather than read the whole line in the device
  // voice, play the recorded pieces around the name and say only the name with
  // the device voice: "嗨，" · 以澈 · "今天要不要寫三個字？".
  const LEAD_PUNCT = /^[\s，。！？、,.!?…]+/;
  function playerNames() {
    try {
      return (window.Store && Store.getPlayers ? Store.getPlayers() : [])
        .map(n => String(n).trim()).filter(Boolean).sort((a, b) => b.length - a.length);
    } catch (e) { return []; }
  }
  function splitNames(it) {
    if (it.gap || it.lang !== 'zh' || it.text == null || clipFor(it.text, 'zh')) return [it];
    const text = norm(it.text);
    const names = playerNames().filter(n => text.includes(n));
    if (!names.length) return [it];
    const re = new RegExp('(' + names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')');
    const out = [];
    let at = 0;
    text.split(re).forEach((p, i) => {
      const from = at; at += p.length;
      if (!p) return;
      if (i % 2) { out.push({ text: p, lang: 'zh', name: true, from }); return; }
      const t = p.replace(LEAD_PUNCT, '');                 // "！今天…" → "今天…"
      if (t !== p && out.length) out.push({ gap: 150 });
      if (t) out.push({ text: t, lang: 'zh', from: from + p.length - t.length });
    });
    const said = out.filter(x => !x.gap);
    if (!said.length) return [it];
    said.forEach(x => {
      x.rate = it.rate;
      if (it.onBoundary) { const off = x.from; x.onBoundary = (k, l) => it.onBoundary(off + k, l); }
    });
    said[0].onStart = it.onStart;
    said[said.length - 1].onEnd = it.onEnd;
    return out;
  }

  // replace whatever is being read with this chain of lines
  function play(items, onDone) {
    stopSpeak();
    const list = [].concat(...(items || []).filter(it => it && (it.gap || (it.text != null && String(it.text).trim() !== '')))
      .map(splitNames));
    if (muted || !voiceOn || !list.length || (!hasTTS && !list.some(it => it.text && clipFor(it.text, it.lang)))) {
      list.forEach(it => { if (it.onEnd) try { it.onEnd(); } catch (e) {} });
      if (onDone) setTimeout(onDone, 0);
      flushIdle();
      return;
    }
    // fetch every recording in this chain up front, so "7 · 加 · 6 · 等於多少？"
    // doesn't pause to download each piece in turn
    list.forEach(it => { const s = it.text != null && clipFor(it.text, it.lang); if (s) warm(s); });
    const id = chain;
    busy = true;
    const step = i => {
      if (id !== chain) return;
      if (i >= list.length) { busy = false; if (onDone) try { onDone(); } catch (e) {} flushIdle(); return; }
      const it = list[i];
      if (it.gap) { setTimeout(() => step(i + 1), it.gap); return; }
      sayOne(it, id, () => step(i + 1));
    };
    step(0);
  }

  // onState(isSpeaking) fires when the line starts and ends
  const stateHooks = onState => typeof onState === 'function'
    ? { onStart: () => onState(true), onEnd: () => onState(false) } : {};

  function speak(text, onState) {
    play([Object.assign({ text, lang: 'en' }, stateHooks(onState))]);
  }

  // Mandarin; onBoundary(charIndex) follows live speech progress where supported
  function speakZh(text, onState, onBoundary) {
    play([Object.assign({ text, lang: 'zh', onBoundary: typeof onBoundary === 'function' ? onBoundary : null }, stateHooks(onState))]);
  }

  // "魚 … fish!" — the Chinese word, then its English meaning
  function speakZhEn(zhText, enText, onState) {
    const items = [Object.assign({ text: zhText, lang: 'zh' }, stateHooks(onState))];
    if (enText && enHint) items.push({ gap: 150 }, { text: String(enText), lang: 'en' });
    play(items);
  }

  // several Chinese words in turn, each with its meaning ("木 … tree … 本 … root");
  // onItem(index, isSpeaking) lights up what is being said
  function speakSeq(items, onItem) {
    const list = [];
    (items || []).forEach((it, i) => {
      const on = () => { if (typeof onItem === 'function') onItem(i, true); };
      const off = () => { if (typeof onItem === 'function') onItem(i, false); };
      const en = enHint && it.en;
      list.push({ text: it.zh, lang: 'zh', rate: .7, onStart: on, onEnd: en ? null : off });
      if (en) list.push({ gap: 120 }, { text: String(it.en), lang: 'en', onEnd: off });
      if (i < items.length - 1) list.push({ gap: 450 });
    });
    play(list);
  }

  // the question, "Is it…", then each option; onOption(index, isSpeaking)
  // lets the game light up the button being read. onDone: all read.
  function speakList(question, options, onOption, onDone, lang) {
    lang = lang === 'zh' ? 'zh' : 'en';
    // the question may come in pieces (["7", "加", "6", "等於多少？"])
    const list = [].concat(question).map(t => ({ text: String(t), lang, rate: lang === 'en' ? .82 : undefined }));
    if (options && options.length) {
      list.push({ gap: lang === 'en' ? 200 : 450 });
      if (lang === 'en') list.push({ text: 'Is it…', lang: 'en' });
      options.forEach((o, i) => {
        list.push({ text: String(o), lang, onStart: () => onOption && onOption(i, true), onEnd: () => onOption && onOption(i, false) });
        list.push({ gap: 220 });
      });
    }
    play(list, onDone);
  }

  // a free-form chain, for callers that need it: [{ text, lang, rate, onStart, onEnd } | { gap }]
  function sayChain(items, onDone) { play(items, onDone); }

  /* ================= switches & lifecycle ================= */
  function resume() { const c = ac(); if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} } }
  function setMuted(m) { muted = !!m; if (m) stopSpeak(); }
  function configure(s) {
    s = s || {};
    if ('sfx' in s) sfxOn = !!s.sfx;
    if ('voice' in s) { voiceOn = !!s.voice; if (!voiceOn) stopSpeak(); }
    if ('enHint' in s) enHint = !!s.enHint;
  }
  function canSpeak() { return voiceOn && !muted && (hasTTS || Object.keys(CLIPS).length > 0); }
  function speaking() { return busy; }

  // iPad Safari: audio only works after a touch, so unlock everything on the first one
  const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
  function unlock() {
    resume();
    try { player.src = SILENT; const p = player.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    if (hasTTS) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {} }
    document.removeEventListener('pointerdown', unlock, true);
    document.removeEventListener('touchend', unlock, true);
  }
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('touchend', unlock, true);
  // back from the background: speech engines often get stuck, so start clean
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSpeak(); else resume();
  });

  return {
    // effects
    correct: () => fx('correct'), wrong: () => fx('wrong'), tick: () => fx('tick'), beep: () => fx('beep'),
    go: () => fx('go'), fanfare: () => fx('fanfare'), tap: () => fx('tap'), coin: () => fx('coin'),
    pop: () => fx('pop'), stamp: () => fx('stamp'), sparkle: () => fx('sparkle'), whoosh: () => fx('whoosh'),
    fx,
    // read-aloud
    speak, speakList, speakZh, speakZhEn, speakSeq, sayChain, stopSpeak, whenIdle, speaking,
    zhAvailable, zhVoiceInfo, zhPace, voiceChoices, pinVoice, isPinned,
    // switches
    resume, setMuted, configure, canSpeak
  };
})();
