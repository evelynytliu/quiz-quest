#!/usr/bin/env node
/* Miles Quiz Quest · voice line builder (see voice/語音錄製規劃.md)
 *
 *   node tools/build-voice.js script [backup.json]
 *     Collects every line the game can read aloud (fixed host lines, seed
 *     questions & options, numbers 0–999, and — optionally — the questions in a
 *     backup exported from the grown-ups editor) and writes:
 *       voice/錄音腳本.csv   one row per clip: file name, key, what to say, direction
 *       voice/錄音統計.txt   counts and character totals (for pricing)
 *
 *   node tools/build-voice.js manifest
 *     Looks at which mp3 files exist in voice/clips/ and writes js/voice-clips.js
 *     (key → file). The game plays these instead of the browser voice.
 *
 * The key is exactly the text the game passes to the speech queue (whitespace
 * collapsed); Chinese lines are keyed "zh:" + text, as js/audio.js looks them
 * up. The file name is the first 12 hex chars of sha1(key), so a line keeps
 * its file across rebuilds.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const VOICE = path.join(ROOT, 'voice');
const CLIPS = path.join(VOICE, 'clips');
const key = t => String(t).trim().replace(/\s+/g, ' ');
const fileOf = k => crypto.createHash('sha1').update(k, 'utf8').digest('hex').slice(0, 12) + '.mp3';

/* ---------- fixed lines (keep in step with js/game.js and js/main.js) ---------- */
const DIR = {
  host: 'Pip（主持人）：溫暖、明亮、友善；自然的人聲，不要機器人效果；語速約 0.9',
  question: '題目：慢一點、咬字清楚，像念給 5 歲孩子聽；關鍵字稍微加重',
  option: '選項：每個選項語氣完全一樣、平平地念（不能聽出哪個是答案）；念完留短停頓',
  praise: '答對：開心、有精神、短短一句就收',
  encourage: '答錯：溫柔、鼓勵，不失望、不說教',
  number: '數字：中性清楚，像在數數；單獨念，前後不帶語氣',
  glue: '連接詞：中性，會跟前後的錄音接起來，頭尾不要拉長、不要降調結尾',
  results: '結算：慶祝感，但不要太吵',
  zhChar: '中文單字：國語標準音（台灣），清楚、單獨念一個字，不拖音；適合用 VoAI 台灣聲線',
  zhWord: '中文詞語：國語，像指著圖片教孩子念，自然、清楚',
  zhSent: '中文短句：國語，像念繪本，帶一點笑意；斷詞自然（遊戲會跟著字一個一個亮）',
  zhAsk: '中文提問：國語，溫柔的問句語氣（上揚）',
  zhPair: '中文配對：兩個字/詞之間有明顯停頓，像在比較',
  gloss: '英文小註解：中文念完後的英文意思，輕一點、短短帶過'
};
const FIXED = [
  ['host', "Hi! I'm Pip. Pick a game and let's play!"],
  ['host', "Hi Miles! Pick a game and let's play!"],
  ['host', 'Get ready!'],
  ['host', 'How tricky do you want it?'],
  ['glue', 'Is it…'],
  ['glue', 'plus'], ['glue', 'minus'],
  ['glue', 'What is the answer?'],
  ['glue', 'The answer is'],
  ['glue', 'You got'], ['glue', 'out of'],
  ...['Yes!', 'You got it!', 'Awesome!', 'Super!', 'Nice one!', 'Correct!'].map(t => ['praise', t]),
  ...['Good try!', 'Almost!', 'Nice try!', 'Keep going!', "Time's up!"].map(t => ['encourage', t]),
  ...['Quiz Champion!', 'Incredible!', 'Perfect brain!', 'Great job!', 'Well done!', 'So good!',
      'Good try!', 'Keep practising!', 'Nice effort!', 'New high score!'].map(t => ['results', t]),
  ['host', 'Easy'], ['host', 'Medium'], ['host', 'Challenge'],
  ['host', 'Stop playing?'],
  ['host', 'Pick a level'],
  ['host', 'You earned a key! Go unlock a new game!']
];

/* ---------- numbers 0–999 spoken as words ---------- */
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  const h = Math.floor(n / 100), r = n % 100;
  return ONES[h] + ' hundred' + (r ? ' ' + words(r) : '');
}

/* ---------- collect ---------- */
function loadSeed() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'seed.js'), 'utf8'), ctx);
  return ctx.window.SEED;
}
function collect(backupPath) {
  const rows = new Map();
  const add = (cat, text, say) => {
    const k = key(text);
    if (!k || rows.has(k)) return;
    rows.set(k, { file: fileOf(k), key: k, say: say || k, cat, dir: DIR[cat] || '' });
  };
  FIXED.forEach(([c, t]) => add(c, t));
  const seed = loadSeed();
  // pack names are said at the countdown: "Science Lab! Get ready!" (English part only)
  const enOnly = t => String(t).replace(/[^\x00-\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const packNames = new Set((seed.packs || []).map(p => enOnly(p.name)));
  const mainJs = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  // the Chinese games live in main.js, not the seed
  for (const m of mainJs.matchAll(/name: *'([^']+)'/g)) packNames.add(enOnly(m[1]));
  packNames.forEach(n => n && add('host', n + '! Get ready!'));
  // level picker: Pip reads the question, then each level's name
  for (const m of mainJs.matchAll(/desc: *'([^']+)'/g)) add('host', m[1]);
  for (const m of mainJs.matchAll(/\['[^\x00-\x7f]+ ([A-Za-z][^']*)', '/g)) add('host', m[1]);
  const banks = [seed];
  if (backupPath) banks.push(JSON.parse(fs.readFileSync(backupPath, 'utf8')));
  banks.forEach(bank => (bank.questions || []).forEach(q => {
    add('question', q.speak || q.text);
    (q.options || []).forEach(o => add('option', String(o)));
  }));
  for (let n = 0; n <= 999; n++) add('number', String(n), words(n));
  collectZh(add);
  return [...rows.values()];
}

/* ---------- Chinese games (js/zh-data.js) — keys are "zh:" + text ---------- */
function collectZh(addRaw) {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'zh-data.js'), 'utf8'), ctx);
  const Z = ctx.window.ZH;
  const zh = (cat, t) => addRaw(cat, 'zh:' + key(t), key(t));
  const en = t => t && addRaw('gloss', t);
  Z.WORDS.forEach(w => { zh('zhChar', w.ch); en(w.en); });
  Z.WORDS2.forEach(w => { zh('zhWord', w.ch); en(w.en); });
  Z.SENTS.forEach(s => { zh('zhSent', s.ch); en(s.en); });
  Z.BUILD.forEach(b => { zh('zhChar', b.ch); b.parts.forEach(p => zh('zhChar', p)); zh('zhPair', b.parts.join('、')); en(b.en); });
  zh('zhAsk', '哪一個不一樣？');
  Z.TWINS.forEach(t => { zh('zhChar', t.a); zh('zhChar', t.b); zh('zhPair', t.a + '，' + t.b); en(t.ae); en(t.be); });
  Z.OPPOSITES.forEach(o => {
    [[o.a, o.b, o.ae, o.be], [o.b, o.a, o.be, o.ae]].forEach(([x, y, xe, ye]) => {
      zh('zhAsk', x + '，相反的是什麼？'); zh('zhPair', x + '、' + y); zh('zhChar', x); en(xe + ' and ' + ye);
    });
  });
  Z.COUNT.forEach(c => {
    zh('zhAsk', '有幾' + c.m + c.ch + '？');
    for (let k = 1; k <= 9; k++) zh('zhWord', Z.NUMBERS[k] + c.m + c.ch);
  });
}

/* ---------- commands ---------- */
const csvCell = v => /[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
function writeScript(backupPath) {
  const rows = collect(backupPath);
  fs.mkdirSync(CLIPS, { recursive: true });
  const head = ['file', 'category', 'key', 'say', 'direction', 'chars', 'done'];
  const lines = [head.join(',')].concat(rows.map(r =>
    [r.file, r.cat, r.key, r.say, r.dir, r.say.length, fs.existsSync(path.join(CLIPS, r.file)) ? 'yes' : ''].map(csvCell).join(',')));
  fs.writeFileSync(path.join(VOICE, '錄音腳本.csv'), '﻿' + lines.join('\r\n'), 'utf8');   // BOM so Excel shows 中文

  const by = {};
  rows.forEach(r => { by[r.cat] = by[r.cat] || { n: 0, c: 0 }; by[r.cat].n++; by[r.cat].c += r.say.length; });
  const total = rows.reduce((a, r) => a + r.say.length, 0);
  const report = ['Miles Quiz Quest · 錄音統計（node tools/build-voice.js script 產生）', '',
    ...Object.entries(by).map(([c, v]) => `${c.padEnd(10)} ${String(v.n).padStart(5)} 句  ${String(v.c).padStart(7)} 字元`),
    '', `合計 ${rows.length} 句、${total} 字元（英文：字母＋空白，數字以英文單字計；中文：一個字算一個字元）`,
    `　英文 ${rows.filter(r => !r.key.startsWith('zh:')).length} 句；中文 ${rows.filter(r => r.key.startsWith('zh:')).length} 句（key 以 zh: 開頭）`].join('\n');
  fs.writeFileSync(path.join(VOICE, '錄音統計.txt'), report + '\n', 'utf8');
  console.log(report);
}
function writeManifest() {
  const rows = collect();
  const have = rows.filter(r => fs.existsSync(path.join(CLIPS, r.file)));
  const body = have.map(r => `${JSON.stringify(r.key)}: ${JSON.stringify('voice/clips/' + r.file)},`).join('\n');
  fs.writeFileSync(path.join(ROOT, 'js', 'voice-clips.js'),
    '// Recorded voice lines: sentence → mp3 file. Generated by tools/build-voice.js\n' +
    '// (see voice/語音錄製規劃.md). Lines not listed here are read by the browser voice.\n' +
    'window.VOICE_CLIPS = Object.assign(window.VOICE_CLIPS || {}, {\n' + body + (body ? '\n' : '') + '});\n', 'utf8');
  console.log(`voice-clips.js: ${have.length} / ${rows.length} lines have a recording`);
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'script') writeScript(arg);
else if (cmd === 'manifest') writeManifest();
else console.log('usage: node tools/build-voice.js script [backup.json] | manifest');
