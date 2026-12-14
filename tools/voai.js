#!/usr/bin/env node
/* Miles Quiz Quest · generate Pip's Mandarin lines with VoAI (see voice/語音錄製規劃.md)
 *
 *   node tools/voai.js balance
 *       Points left on the VoAI key.
 *   node tools/voai.js audition 郁茹:開心 詠芯:開心 ...
 *       A few sample lines per voice → voice/試聽/試聽.html (audio embedded, open anywhere).
 *   node tools/voai.js generate [--only zhChar,zhWord] [--max 20] [--redo file1,file2]
 *       Every Chinese line (key "zh:…") with no file in voice/clips/ yet → VoAI → mp3,
 *       then rewrites js/voice-clips.js. Lines already on disk are skipped (no points spent).
 *   node tools/voai.js tidy
 *       Clean up clips that came straight from VoAI (generate does this itself):
 *       the original goes to voice/原始檔/ (backup, not in git) and voice/clips/ gets a
 *       copy with the silent head/tail trimmed, +5 dB (VoAI is ~-21.5 LUFS → ~-16),
 *       mono 64 kbps (half the size). Needs ffmpeg (winget install Gyan.FFmpeg).
 *
 * The voice and per-category style/speed live in voice/voai.json.
 * The API key is read from .env (VOAI_API_KEY=…, not in git); if this repo has none,
 * from Question Islands' D:\Evelyn\philosophy\voice\試聽\.env, which holds the same key.
 */
const fs = require('fs');
const path = require('path');
const B = require('./build-voice.js');

const { execFileSync } = require('child_process');
const API = 'https://connect.voai.ai';
const RAW = path.join(B.VOICE, '原始檔');
const FILTER = 'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-50dB,areverse,' +
  'silenceremove=start_periods=1:start_silence=0.08:start_threshold=-50dB,areverse,volume=5dB,alimiter=limit=0.95';
function ffmpeg() {
  const links = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
  return fs.existsSync(links) ? links : 'ffmpeg';
}
// voice/原始檔/<file> (as VoAI sent it) → voice/clips/<file> (trimmed, louder, smaller)
function tidyOne(file) {
  const raw = path.join(RAW, file), out = path.join(B.CLIPS, file), tmp = out + '.tmp.mp3';
  execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', raw, '-af', FILTER, '-ac', '1', '-b:a', '64k', tmp]);
  fs.renameSync(tmp, out);
}
// VoAI now and then returns a broken take: the last syllable cut off, or seconds of noise
// before a clipped word. Score a take from its loudness envelope (10 ms frames):
// 0 = looks fine; higher = worse. Needs ffmpeg; without it every take passes.
function badness(buf, text) {
  let pcm;
  try { pcm = execFileSync(ffmpeg(), ['-v', 'error', '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], { input: buf }); }
  catch (e) { return 0; }
  const s = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1), env = [];
  for (let i = 0; i + 160 <= s.length; i += 160) {
    let a = 0; for (let j = i; j < i + 160; j++) a += s[j] * s[j];
    env.push(10 * Math.log10(a / 160 + 1));
  }
  const first = env.findIndex(v => v >= 50);
  if (first < 0) return 99;                                   // no speech at all
  let last = env.length - 1; while (env[last] < 50) last--;
  let quiet = 0; for (let k = env.length - 1; k >= 0 && env[k] < 30; k--) quiet++;
  const syl = Array.from(String(text)).filter(c => /[\u3400-\u9fff]/.test(c)).length || 1;
  const per = (last - first + 1) / 100 / syl;                 // seconds of speech per syllable
  let bad = 0;
  if (quiet < 3) bad += 3;                                    // stops mid-sound: cut off
  if (syl >= 3 && per < .13) bad += 3;                        // far too quick: syllables dropped
  if (first > 150) bad += 1;                                  // long junk before the word
  return bad;
}
function tidyAll() {
  fs.mkdirSync(RAW, { recursive: true });
  const todo = fs.readdirSync(B.CLIPS).filter(f => /^[0-9a-f]{12}\.mp3$/.test(f) && !fs.existsSync(path.join(RAW, f)));
  todo.forEach((f, i) => {
    fs.renameSync(path.join(B.CLIPS, f), path.join(RAW, f));
    tidyOne(f);
    if ((i + 1) % 200 === 0) console.log(`  ${i + 1}/${todo.length}`);
  });
  console.log(`整理了 ${todo.length} 個檔案（原始檔在 voice/原始檔/）`);
}
const CONF_FILE = path.join(B.VOICE, 'voai.json');

function apiKey() {
  const tries = [path.join(B.ROOT, '.env'), path.resolve(B.ROOT, '..', '..', 'philosophy', 'voice', '試聽', '.env')];
  for (const f of tries) {
    if (!fs.existsSync(f)) continue;
    const m = fs.readFileSync(f, 'utf8').match(/^VOAI_API_KEY=(.+)$/m);
    if (m && m[1].trim()) return m[1].trim();
  }
  throw new Error('找不到 VOAI_API_KEY（放在 .env）');
}
const KEY = apiKey();
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function balance() {
  const r = await fetch(API + '/Key/Usage', { headers: { 'x-api-key': KEY } });
  const d = (await r.json()).data || {};
  return d.current;
}

let speakers = null;
async function stylesOf(model, speaker) {
  if (!speakers) {
    const r = await fetch(API + '/TTS/GetSpeaker', { headers: { 'x-api-key': KEY } });
    speakers = (await r.json()).data || {};
  }
  const list = (speakers.models || []).find(m => m.info && m.info.version === model) || {};
  const s = (list.speakers || []).find(x => x.name === speaker);
  return s ? (s.styles || []) : null;
}

// numbers written as digits ("答對3題") are sent as words; the clip key stays as shown
// A polyphone standing alone (「長」, 「長、短」, 「長，相反的是什麼？」) has no context to pick its
// reading, so a same-sounding character is sent instead; inside words (長頸鹿, 船長, 餅乾) VoAI
// gets it right from context. Only what is sent changes; the clip key stays as shown.
const ALONE = { '長': '常', '乾': '甘', '重': '眾' };
const HAN = /[\u3400-\u9fff]/;
const toSay = t => Array.from(String(t).replace(/(\d)\s*[–—-]\s*(\d)/g, '$1到$2').replace(/\d{1,3}/g, d => B.zhWords(+d)))
  .map((c, i, a) => ALONE[c] && !HAN.test(a[i - 1] || '') && !HAN.test(a[i + 1] || '') ? ALONE[c] : c).join('');

// Single-syllable numbers read from 「四」 came out as a faint 「ㄕ」 or 「ㄒㄒ」; sent as the
// digit itself they sound right (Evelyn compared four ways on 2026-12-13 and chose this),
// except 8, which as a digit sounded like 「ㄅ」 and is sent as 「八」 slower (0.75),
// and 3, which as a digit came out as only an 「s」 (Evelyn, 2026-12-14) and is sent as 「三。」;
// 9 is 「九。」 too (Evelyn's pick from the same comparison).
const SPECIAL = { 'zh:8': { text: '八', speed: .75 }, 'zh:3': { text: '三。', speed: .85 },
  'zh:9': { text: '九。', speed: .85 } };
for (let n = 0; n <= 10; n++) if (!SPECIAL['zh:' + n]) SPECIAL['zh:' + n] = { text: String(n), speed: .9 };

async function tts(text, v, cat, over) {
  // numbers sometimes come back with the last syllable cut off (「七十二」→「七十」);
  // ending them with 「。」 makes VoAI finish the word
  const body = { version: v.model, text: over ? over.text : toSay(text) + (cat === 'zhNum' ? '。' : ''),
    speaker: v.speaker, style: v.style || '預設', speed: (over && over.speed) || v.speed || 1, pitch_shift: v.pitch || 0 };
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const r = await fetch(API + '/TTS/Speech', { method: 'POST', body: JSON.stringify(body),
        headers: { 'x-api-key': KEY, 'x-output-format': 'mp3', 'content-type': 'application/json' } });
      if (r.ok && (r.headers.get('content-type') || '').startsWith('audio')) return Buffer.from(await r.arrayBuffer());
      const msg = await r.text();
      // a single short syllable (「兔」) is refused as "audio is too short": a trailing
      // 「……」 lets it through, and tidy trims the extra pause off again
      if (/too short/.test(msg) && !body.text.endsWith('……')) {
        body.text += '……'; console.log(`    太短，改送「${body.text}」`); attempt--; continue;
      }
      console.log(`    失敗 ${r.status} ${msg.slice(0, 120)}，重試`);
    } catch (e) { console.log(`    連線失敗 ${e.name}，重試`); }
    await sleep(4000 * attempt);
  }
  throw new Error('五次都失敗：' + text);
}

/* voice settings for one line: voai.json has a default plus per-category overrides */
async function voiceFor(conf, cat) {
  const o = Object.assign({}, conf.default, (conf.categories || {})[cat]);
  const v = { model: conf.model, speaker: conf.speaker, style: o.style, speed: o.speed, pitch: o.pitch };
  const styles = await stylesOf(v.model, v.speaker);
  if (!styles) throw new Error(`VoAI 沒有這位聲音：${v.model} / ${v.speaker}`);
  if (!styles.includes(v.style)) v.style = '預設';
  return v;
}

async function audition(specs) {
  const conf = JSON.parse(fs.readFileSync(CONF_FILE, 'utf8'));
  const LINES = [
    ['zhHost', '嗨！我是皮皮。今天要不要寫三個字？'],
    ['zhSent', '熊愛吃蜂蜜'],
    ['zhChar', '火'],
    ['zhWord', '長頸鹿'],
    ['zhEncourage', '差一點點！'],
    ['zhPraise', '答對了！']
  ];
  const before = await balance();
  const out = [];
  for (const spec of specs) {
    const [speaker, style] = spec.split(':');
    const c = Object.assign({}, conf, { speaker });
    const clips = [];
    for (const [cat, text] of LINES) {
      const v = await voiceFor(c, cat);
      if (style && cat !== 'zhChar' && cat !== 'zhWord') {
        const styles = await stylesOf(v.model, speaker);
        if (styles.includes(style)) v.style = style;
      }
      const buf = await tts(text, v);
      clips.push({ text, style: v.style, b64: buf.toString('base64') });
      console.log(`  ${speaker} ${v.style} ${text}`);
    }
    out.push({ speaker, clips });
  }
  const after = await balance();
  const dir = path.join(B.VOICE, '試聽');
  fs.mkdirSync(dir, { recursive: true });
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>皮皮的聲音試聽</title>
<style>body{font-family:system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;max-width:640px;margin:20px auto;padding:0 14px;background:#fff8ec;color:#2b2b2b}
h1{font-size:22px}section{background:#fff;border:2px solid #2b2b2b;border-radius:14px;padding:12px 14px;margin:14px 0}
h2{margin:0 0 8px;font-size:20px}.row{display:flex;align-items:center;gap:10px;margin:6px 0;flex-wrap:wrap}
.t{min-width:9em}.s{color:#888;font-size:13px}audio{height:34px;max-width:100%}button{font-size:15px;padding:6px 12px;border-radius:10px;border:2px solid #2b2b2b;background:#ffd166}</style></head><body>
<h1>皮皮的聲音試聽（VoAI Neo）</h1><p>每位念同樣 6 句。按「全部播放」可以連續聽一位。試聽共扣 ${before - after} 點，剩 ${after} 點。</p>
${out.map((v, i) => `<section><h2>${i + 1}. ${esc(v.speaker)}</h2><button onclick="playAll(this)">▶ 全部播放</button>
${v.clips.map(c => `<div class="row"><span class="t">${esc(c.text)}</span><span class="s">${esc(c.style)}</span><audio controls preload="none" src="data:audio/mpeg;base64,${c.b64}"></audio></div>`).join('\n')}</section>`).join('\n')}
<script>function playAll(b){const a=[...b.parentNode.querySelectorAll('audio')];document.querySelectorAll('audio').forEach(x=>x.pause());let i=0;const n=()=>{if(i>=a.length)return;const x=a[i++];x.currentTime=0;x.onended=()=>setTimeout(n,400);x.play();};n();}</script>
</body></html>`;
  const f = path.join(dir, '試聽.html');
  fs.writeFileSync(f, html, 'utf8');
  console.log(`試聽頁：${f}\n扣 ${before - after} 點，剩 ${after} 點`);
}

async function generate(args) {
  const conf = JSON.parse(fs.readFileSync(CONF_FILE, 'utf8'));
  if (!conf.speaker) throw new Error('voice/voai.json 還沒選 speaker');
  const opt = {};
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1];
  const only = opt.only ? new Set(opt.only.split(',')) : null;
  const redo = new Set((opt.redo || '').split(',').filter(Boolean));
  let rows = B.collect().filter(r => r.key.startsWith('zh:') && (!only || only.has(r.cat)));
  rows = rows.filter(r => redo.has(r.file) || !fs.existsSync(path.join(B.CLIPS, r.file)));
  if (opt.max) rows = rows.slice(0, +opt.max);
  const chars = rows.reduce((a, r) => a + toSay(r.say).length, 0);
  const before = await balance();
  console.log(`要生成 ${rows.length} 句、約 ${chars} 字；目前剩 ${before} 點`);
  if (chars > before) throw new Error('點數不夠');
  fs.mkdirSync(B.CLIPS, { recursive: true });
  fs.mkdirSync(RAW, { recursive: true });
  const logf = path.join(B.VOICE, 'voai-gen.log');
  let done = 0;
  const work = rows.slice();
  const worker = async () => {
    while (work.length) {
      const r = work.shift();
      const v = await voiceFor(conf, r.cat);
      let buf = null, worst = Infinity;
      for (let take = 1; take <= 5 && worst > 0; take++) {   // retry broken takes
        const b = await tts(r.say, v, r.cat, SPECIAL[r.key]), w = badness(b, r.say);
        if (w < worst) { buf = b; worst = w; }
        if (w > 0) console.log(`    「${r.say}」第 ${take} 次聽起來不完整（${w}）${take < 5 ? '，重錄' : ''}`);
      }
      fs.writeFileSync(path.join(RAW, r.file), buf);
      tidyOne(r.file);
      fs.appendFileSync(logf, `${r.file}\t${r.cat}\t${v.style}\t${v.speed || 1}\t${r.say}\n`);
      done++;
      if (done % 25 === 0 || done === rows.length) console.log(`  ${done}/${rows.length}  ${r.cat}  ${r.say.slice(0, 20)}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker));
  const after = await balance();
  console.log(`完成 ${done} 句，扣 ${before - after} 點，剩 ${after} 點`);
  B.writeManifest();
}

(async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'balance') console.log('剩餘點數：', await balance());
  else if (cmd === 'audition') await audition(rest);
  else if (cmd === 'generate') await generate(rest);
  else if (cmd === 'tidy') tidyAll();
  else console.log('usage: node tools/voai.js balance | audition 郁茹:開心 … | generate [--only cats] [--max N] [--redo files] | tidy');
})().catch(e => { console.error(e.message || e); process.exit(1); });
