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

/* ---------- fixed lines (keep in step with the js/ files) ---------- */
const DIR = {
  host: 'Pip（英文主持）：只在英文題組出現；溫暖、明亮、友善，語速約 0.9',
  question: '英文題目：慢一點、咬字清楚，像念給 5 歲孩子聽；關鍵字稍微加重',
  option: '英文選項：每個選項語氣完全一樣、平平地念（不能聽出哪個是答案）',
  praise: '英文答對：開心、有精神、短短一句就收',
  encourage: '英文答錯：溫柔、鼓勵，不失望、不說教',
  glue: '英文連接詞：中性，頭尾不要拉長',
  gloss: '（選配）英文小註解：只有大人打開「英文提示」才會念',
  zhHost: '皮皮（國語主持）：溫暖、親切、像大哥哥大姊姊；語速自然偏慢',
  zhPraise: '國語答對／結算：開心、有精神，短短一句就收',
  zhEncourage: '國語答錯：溫柔、鼓勵，不失望',
  zhNum: '國語數字：中性清楚，單獨念，前後不帶語氣（數學題會拼接）',
  zhGlue: '國語連接詞：中性，會跟數字接起來，頭尾不拖音',
  zhChar: '中文單字：國語標準音（台灣），清楚、單獨念一個字，不拖音',
  zhWord: '中文詞語：國語，像指著圖片教孩子念，自然、清楚',
  zhSent: '中文短句：國語，像念繪本，帶一點笑意；斷詞自然（遊戲會跟著字一個一個亮）',
  zhAsk: '中文提問：國語，溫柔的問句語氣（上揚）',
  zhPair: '中文配對：兩個字/詞之間有明顯停頓，像在比較'
};
const FIXED = [
  ['host', 'Get ready!'],
  ['glue', 'Is it…'],
  ['glue', 'The answer is'],
  ['host', "I didn't catch that. Try again, or tap your answer."],
  ...['Yes!', 'You got it!', 'Awesome!', 'Super!', 'Nice one!', 'Correct!'].map(t => ['praise', t]),
  ...['Good try!', 'Almost!', 'Nice try!', 'Keep going!', "Time's up!"].map(t => ['encourage', t])
];
// Chinese lines Pip says everywhere outside the English games
const FIXED_ZH = [
  ['zhHost', '嗨！我是皮皮。今天想玩什麼？'], ['zhHost', '嗨！我是皮皮。今天要不要寫三個字？'],
  // with a player's name: "嗨，" + name (device voice) + one of the asks
  ['zhHost', '嗨，'], ['zhHost', '今天想玩什麼？'], ['zhHost', '今天要不要寫三個字？'],
  ['zhHost', '好！我念給你聽。'], ['zhHost', '不玩了嗎？'], ['zhHost', '選一個難度'],
  ['zhHost', '你得到一把鑰匙！可以去打開新遊戲囉！'], ['zhHost', '今天的三個字寫完了！送你一把鑰匙！'],
  ['zhHost', '它後來變成哪個字？'], ['zhHost', '這一彈收齊了！新的扭蛋機來了！'], ['zhHost', '這一彈收齊了！你全部都收齊了！'],
  ['zhGlue', '答案是'], ['zhGlue', '加'], ['zhGlue', '減'], ['zhGlue', '等於多少？'],
  ...['答對了！', '好棒！', '太厲害了！', '沒錯！', '你好棒！', '新紀錄！',
      '闖關冠軍！', '太厲害了！', '全部都會！', '做得好！', '很厲害喔！',
      '有努力喔！', '多練習會更好！', '再玩一次吧！'].map(t => ['zhPraise', t]),
  ...['差一點點！', '沒關係！', '再試試看！', '加油！', '時間到！'].map(t => ['zhEncourage', t])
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

/* numbers 0–999 the way they are said in Taiwan Mandarin: 2 二, 200 兩百, 105 一百零五 */
const ZD = '零一二三四五六七八九';
function zhWords(n) {
  if (n < 10) return ZD[n];
  if (n < 20) return '十' + (n % 10 ? ZD[n % 10] : '');
  if (n < 100) return ZD[Math.floor(n / 10)] + '十' + (n % 10 ? ZD[n % 10] : '');
  const h = Math.floor(n / 100), r = n % 100;
  return (h === 2 ? '兩' : ZD[h]) + '百' + (r === 0 ? '' : r < 10 ? '零' + ZD[r] : (r < 20 ? '一' : '') + zhWords(r));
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
  const zh = (cat, t) => add(cat, 'zh:' + key(t), key(t));
  const read = f => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
  const zhPart = t => (String(t).match(/[㐀-鿿][㐀-鿿\s]*/) || [''])[0].trim();
  const enOnly = t => String(t).replace(/[^\x00-\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();

  /* English: only inside the English question packs */
  FIXED.forEach(([c, t]) => add(c, t));
  const seed = loadSeed();
  const enPacks = (seed.packs || []).filter(p => p.lang !== 'zh' && p.id !== 'math-machine');
  enPacks.forEach(p => add('host', enOnly(p.name) + '! Get ready!'));
  const banks = [seed];
  if (backupPath) banks.push(JSON.parse(fs.readFileSync(backupPath, 'utf8')));
  const enIds = new Set(enPacks.map(p => p.id));
  banks.forEach(bank => (bank.questions || []).forEach(q => {
    if (bank === seed && !enIds.has(q.packId)) return;
    add('question', q.speak || q.text);
    (q.options || []).forEach(o => add('option', String(o)));
  }));

  /* Chinese: home, dialogs, results, prizes, Math Machine and all Chinese games */
  FIXED_ZH.forEach(([c, t]) => zh(c, t));
  const mainJs = read('main.js');
  const ZH_NAME = { 'math-machine': '數學機器' };
  (seed.packs || []).filter(p => p.lang === 'zh' || p.id === 'math-machine').forEach(p => {
    const t = zhPart(p.name) || ZH_NAME[p.id];
    zh('zhHost', t + '！準備好了嗎？');
    zh('zhHost', '解鎖了！' + t + '！');
  });
  for (const m of mainJs.matchAll(/desc: *'([^']+)'/g)) zh('zhHost', m[1]);          // level picker question
  for (const m of mainJs.matchAll(/\[\['([^']+)', '[^']*'\], \['([^']+)', '[^']*'\], \['([^']+)', '[^']*'\]\]/g))
    [m[1], m[2], m[3]].forEach(n => zh('zhHost', n.replace(/^[^㐀-鿿\w]+/, '')));   // level names
  for (let n = 0; n <= 10; n++) zh('zhHost', `答對${n}題，總共10題。`);
  // results: "剛剛的「火」，要不要寫寫看？" for every character on the writing map
  const writeChars = new Set();
  for (const m of read('write.js').matchAll(/chars: \[([^\]]+)\]/g)) m[1].replace(/'([^']+)'/g, (_, c) => writeChars.add(c));
  writeChars.forEach(c => zh('zhHost', '剛剛的「' + c + '」，要不要寫寫看？'));
  // prize machine: "哇！你抽到聰明的狐狸！"
  const zn = read('prizes.js').match(/const ZH_NAME = (\{.*?\});/);
  if (zn) Object.values(JSON.parse(zn[1])).forEach(n => zh('zhPraise', '哇！你抽到' + n + '！'));
  for (let n = 0; n <= 999; n++) add('zhNum', 'zh:' + n, zhWords(n));                // Math Machine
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
  const core = rows.filter(r => r.cat !== 'gloss');
  const total = core.reduce((a, r) => a + r.say.length, 0);
  const report = ['Miles Quiz Quest · 錄音統計（node tools/build-voice.js script 產生）', '',
    ...Object.entries(by).map(([c, v]) => `${c.padEnd(10)} ${String(v.n).padStart(5)} 句  ${String(v.c).padStart(7)} 字元`),
    '', `合計 ${core.length} 句、${total} 字元（不含選配的 gloss 英文小註解）`,
    `　英文 ${core.filter(r => !r.key.startsWith('zh:')).length} 句；中文 ${core.filter(r => r.key.startsWith('zh:')).length} 句（key 以 zh: 開頭）`].join('\n');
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

module.exports = { collect, fileOf, key, zhWords, ROOT, VOICE, CLIPS, writeManifest };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'script') writeScript(arg);
  else if (cmd === 'manifest') writeManifest();
  else console.log('usage: node tools/build-voice.js script [backup.json] | manifest\n(VoAI generation: node tools/voai.js)');
}
