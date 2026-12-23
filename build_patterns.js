#!/usr/bin/env node
/**
 * 生成「动作模式 + 肌肉束」标签。
 *
 * 设计要点：
 * 1) 按 target 分域写规则。同一个词在不同 target 下含义完全不同：
 *    "raise" 在 calves 是提踵，在 abs 是举腿，在 delts 才是平举。
 *    先按 target 收窄，再在域内细分，准确率远高于全局正则。
 * 2) 判不出来就标 other，不猜。错标的分束会直接导致训练计划排错，
 *    比"未分类"危险得多。other 会列出来，交人工复核。
 * 3) 束（heads）由「模式 + 角度」推导，不是从肌肉名猜。
 *    例：过顶推 → 三角肌前束；侧平举 → 中束；反向飞鸟 → 后束。
 *
 * 用法：
 *   node build_patterns.js           # 生成 data/patterns.json + app/patterns.js
 *   node build_patterns.js --list    # 额外列出 other，便于补规则
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'exercises.json'), 'utf8'));

// ── 动作模式 ──────────────────────────────────────────
const PATTERNS = {
  cardio:        { zh: '有氧',       group: 'cardio' },

  squat:         { zh: '深蹲',       group: 'legs' },
  hinge:         { zh: '髋铰链',     group: 'legs' },
  lunge:         { zh: '弓步',       group: 'legs' },
  leg_ext:       { zh: '腿屈伸',     group: 'legs' },
  leg_curl:      { zh: '腿弯举',     group: 'legs' },
  calf_raise:    { zh: '提踵',       group: 'legs' },
  hip_abduct:    { zh: '髋外展',     group: 'legs' },
  hip_adduct:    { zh: '髋内收',     group: 'legs' },
  hip_ext:       { zh: '髋伸展',     group: 'legs' },

  h_push:        { zh: '水平推',     group: 'chest' },
  fly:           { zh: '飞鸟',       group: 'chest' },
  pullover:      { zh: '直臂下拉',   group: 'back' },
  scapular:      { zh: '肩胛前伸',   group: 'chest' },
  v_push:        { zh: '过顶推',     group: 'shoulder' },
  lateral_raise: { zh: '侧平举',     group: 'shoulder' },
  front_raise:   { zh: '前平举',     group: 'shoulder' },
  rear_fly:      { zh: '反向飞鸟',   group: 'shoulder' },
  upright_row:   { zh: '直立划船',   group: 'shoulder' },

  v_pull:        { zh: '垂直拉',     group: 'back' },
  h_pull:        { zh: '划船',       group: 'back' },
  shrug:         { zh: '耸肩',       group: 'back' },
  hyper:         { zh: '背部伸展',   group: 'back' },

  curl:          { zh: '弯举',       group: 'arms' },
  tri_ext:       { zh: '臂屈伸',     group: 'arms' },
  wrist:         { zh: '腕部',       group: 'arms' },

  crunch:        { zh: '卷腹',       group: 'core' },
  leg_raise:     { zh: '举腿',       group: 'core' },
  rotation:      { zh: '旋转',       group: 'core' },
  side_bend:     { zh: '侧屈',       group: 'core' },
  plank:         { zh: '支撑',       group: 'core' },

  carry:         { zh: '负重行走',   group: 'shoulder' },
  olympic:       { zh: '爆发举',     group: 'legs' },
  plyo:          { zh: '跳跃',       group: 'legs' },
  hip_rot:       { zh: '髋旋转',     group: 'legs' },
  bridge:        { zh: '臀桥',       group: 'legs' },
  stretch:       { zh: '拉伸',       group: null },
  other:         { zh: '其他',       group: null },
};

// 拉伸动作不套用训练动作模式：拉伸的刺激方式和负荷逻辑与力量动作完全不同。
const STRETCH_RE = /stretch|mobility|flexib|\bpose\b|yoga|toe touch|sphinx|upward facing dog|wide angle|big toe|pigeon|cobra|keens to chest|hug\b/i;

// ── 肌肉束 ────────────────────────────────────────────
// 只对「训练安排会区别对待」的肌肉展开束。
const HEADS = {
  delts:     { zh: '三角肌',   heads: { anterior: '前束', lateral: '中束', posterior: '后束' } },
  pectorals: { zh: '胸肌',     heads: { upper: '上胸', mid: '中胸', lower: '下胸' } },
  biceps:    { zh: '肱二头肌', heads: { long: '长头', short: '短头' } },
  triceps:   { zh: '肱三头肌', heads: { long: '长头', lateral: '外侧头', medial: '内侧头' } },
  abs:       { zh: '腹肌',     heads: { upper: '上腹', lower: '下腹', oblique: '腹斜肌' } },
};

// ── 名称 → 动作模式（按 target 分域）──────────────────
// rules 按顺序匹配，先中先得；都没中就用 n（可写 other）。
const D = (n, rules) => ({ n, rules });

const BY_TARGET = {
  // ── 胸 ──
  pectorals: D('other', [
    ['scapular', /scapular|serratus|push.?up plus|protraction|flexor depresor|retractor/i],
    ['fly',      /flye?|pec deck|cross.?over|butterfly|isometric|squeeze|wiper|chest pass|breeding|bent.?over/i],
    ['pullover', /pullover/i],
    ['h_push',   /press|push.?up|dip|push\b|bike/i],
  ]),

  // ── 肩 ──
  delts: D('other', [
    // 后束：反向飞鸟族
    ['rear_fly', /rear delt|rear fly|revers\w*\s*fly|reverse fly|reverse pec|face pull|prone (y|t|w)|bent.?over (lateral|reverse)|lying rear|seated rear|rear lateral|deltoid rear|后束/i],
    // 旋转/绕环：肩袖、古巴推等
    ['rotation', /internal (shoulder )?rotation|external (shoulder )?rotation|cuban|around world|round arm|arm circle/i],
    // 中束：侧平举族
    ['lateral_raise', /lateral raise|side raise|lateral delt|side lateral|lateral machine|scaption|\by[- ]raise|\bt[- ]raise|iron cross|side lying one hand raise|incline raise|skier|中束|侧平举/i],
    // 前束：前平举族
    ['front_raise', /front raise|front delt|forward raise|front shoulder|alternate raise|dumbbell raise|前束/i],
    // 直立划船
    ['upright_row', /upright row|high pull/i],
    // 过顶推
    ['v_push', /press|push|jer\w*|snatch|thruster|bradford|arnold|clean|alternate shoulder|pirate/i],
    ['carry', /carry|suitcase|waiter|overhead hold/i],
    ['cardio', /battling rope|boxing|left hook|rope wave/i],
    ['plyo', /step with swing|kneeling step|swing/i],
  ]),

  // ── 手臂 ──
  biceps: D('other', [
    ['v_pull', /pull.?up|chin.?up|pulldown/i],
    ['wrist', /wrist|forearm twist/i],
    ['curl',  /curl|preacher|concentration|spider|scott|drag|clean/i],
  ]),

  triceps: D('tri_ext', [
    ['tri_ext', /extension|press|pushdown|push.?down|dip|kickback|skull|crusher|close.?grip|diamond|body.?up|arm blaster/i],
    ['h_push',  /bench press|push.?up/i],
  ]),

  forearms: D('wrist', [
    ['curl',  /curl|brachialis|brachioradialis|reverse curl/i],
    ['wrist', /wrist|grip|finger|hand|roller|twist/i],
  ]),

  // ── 核心 ──
  abs: D('crunch', [
    // 抗旋转/抗伸展：pallof press、健腹轮 rollout、平板支撑一类
    ['plank',     /pallof|rollout|rollerout|plank|hollow hold|hold|static|isometric|farmer|dead ?bug|bird.?dog|body saw|stir (the )?pot/i],
    ['rotation',  /twist|rotation|russian|oblique crunch|windmill|side jackknife|bicycle|air bike/i],
    ['side_bend', /side bend|side bridge|oblique/i],
    ['leg_raise', /leg raise|knee raise|knee tuck|flutter|scissor|reverse crunch|hanging|leg lift|heel toucher|toe touch|legs? (up|down)|v.?up/i],
    ['crunch',    /crunch|sit.?up|curl.?up|jackknife/i],
  ]),

  // ── 背 ──
  lats: D('v_pull', [
    ['pullover', /pullover|straight.?arm/i],
    ['h_pull',   /row|pull.?in|face pull/i],
    ['v_pull',   /pulldown|pull.?up|chin.?up|lat pull|muscle.?up|kipping/i],
  ]),

  'upper back': D('h_pull', [
    ['rear_fly', /reverse fly|revers\w*\s*fly|rear delt|face pull|prone (y|t|w)|bent.?over lateral|y.?raise|t.?raise/i],
    ['shrug',    /shrug/i],
    ['h_pull',   /row|pull|chin|pulldown/i],
  ]),

  spine: D('other', [
    ['h_pull', /row/i],
    ['hyper',  /extension|superman|back raise|hyperextension|sphinx|upward facing|lower back curl|pelvic tilt|leg raise/i],
    ['hinge',  /deadlift|good morning|rdl|romanian/i],
    ['plyo',   /ball hug|hug/i],
  ]),

  traps: D('shrug', [
    ['upright_row', /upright row|high pull/i],
    ['shrug',       /shrug|neck|upper trap/i],
  ]),

  'levator scapulae': D('shrug', [
    ['shrug', /./],
  ]),

  'serratus anterior': D('scapular', [
    ['h_push',   /push.?up|bench|press/i],
    ['scapular', /./],
  ]),

  // ── 下肢 ──
  quads: D('other', [
    ['olympic',  /clean|snatch|jerk|power clean|hang clean|pull\b/i],
    ['plyo',     /jump|hop|bound|leap|quick feet|balance board/i],
    ['carry',    /farmers walk|farmer/i],
    ['lunge',    /lunge|split squat|step.?up|step.?down/i],
    ['leg_ext',  /leg extension|knee extension|sissy/i],
    ['squat',    /squat|leg press|hack|pistol|sled/i],
    ['stretch',  /^quads?$|toe touch/i],
  ]),

  hamstrings: D('other', [
    ['olympic',  /clean|snatch|jerk|pull\b/i],
    ['leg_curl', /leg curl|hamstring curl|femoral|glute.?ham|nordic|inverse leg curl|seated curl|platform slide/i],
    ['hinge',    /deadlift|good morning|rdl|romanian|stiff.?leg|hip hinge|pull.?through|rack pull|kick out sit/i],
    ['stretch',  /./],
  ]),
  glutes: D('other', [
    ['hip_rot',    /internal rotation|external rotation|lying twist|lower body rotation|diagonal/i],
    ['hip_abduct', /abduction|abductor|clamshell|side.?lying hip|lateral band walk|monster walk|fire hydrant|standing hip|leg kick|outside leg|leg wide press/i],
    ['bridge',     /bridge|pelvic tilt|hip lift|lifting \(on hip\)|hip thrust/i],
    ['hyper',      /hyper ?extension|reverse hyper/i],
    ['hip_ext',    /hip extension|kickback|donkey kick|pull.?through|hip press/i],
    ['olympic',    /clean|snatch|swing|tire flip|high pull/i],
    ['plyo',       /jump|kick|flutter|swimmer|march|toe touch|quick feet|spider crawl|push.?up/i],
    ['lunge',      /lunge|split squat|step.?up/i],
    ['squat',      /squat|leg press|sled/i],
    ['hinge',      /deadlift|good morning|rdl|romanian|stiff.?leg|rack pull/i],
    ['stretch',    /./],
  ]),

  calves: D('calf_raise', [
    ['rotation',   /circle|rotation/i],
    ['calf_raise', /raise|press|jump|hop|skip/i],
  ]),

  adductors: D('hip_adduct', [['hip_adduct', /./]]),
  abductors: D('hip_abduct', [['hip_abduct', /./]]),

  'cardiovascular system': D('cardio', [['cardio', /./]]),
};

// ── 动作模式 → 受刺激的肌肉 ───────────────────────────
const PATTERN_HEADS = {
  h_push:        [['pectorals', ['mid']], ['delts', ['anterior']], ['triceps', ['lateral']]],
  fly:           [['pectorals', ['mid']], ['delts', ['anterior']]],
  v_push:        [['delts', ['anterior']], ['triceps', ['long']], ['pectorals', ['upper']]],
  lateral_raise: [['delts', ['lateral']]],
  front_raise:   [['delts', ['anterior']], ['pectorals', ['upper']]],
  rear_fly:      [['delts', ['posterior']], ['upper back', []]],
  upright_row:   [['delts', ['lateral']], ['traps', []]],
  scapular:      [['serratus anterior', []]],
  carry:         [['delts', ['anterior']], ['traps', []]],

  v_pull:        [['lats', []], ['biceps', ['long']], ['upper back', []]],
  h_pull:        [['lats', []], ['upper back', []], ['delts', ['posterior']], ['biceps', ['short']]],
  pullover:      [['lats', []], ['pectorals', ['mid']]],
  shrug:         [['traps', []]],
  hyper:         [['spine', []], ['glutes', []]],

  curl:          [['biceps', ['short']]],
  tri_ext:       [['triceps', ['lateral']]],
  wrist:         [['forearms', []]],

  squat:         [['quads', []], ['glutes', []]],
  hinge:         [['hamstrings', []], ['glutes', []], ['spine', []]],
  lunge:         [['quads', []], ['glutes', []]],
  leg_ext:       [['quads', []]],
  leg_curl:      [['hamstrings', []]],
  calf_raise:    [['calves', []]],
  hip_abduct:    [['abductors', []], ['glutes', []]],
  hip_adduct:    [['adductors', []]],
  hip_ext:       [['glutes', []]],

  crunch:        [['abs', ['upper']]],
  leg_raise:     [['abs', ['lower']]],
  rotation:      [['abs', ['oblique']]],
  side_bend:     [['abs', ['oblique']]],
  plank:         [['abs', ['upper']]],

  cardio:        [['cardiovascular system', []]],
};

// ── 角度/变式 → 具体束 ────────────────────────────────
// 命中多条就取并集：一个动作可以同时刺激多个束。
// 例："front lateral raise" 同时练前束和中束，不能只归一个。
const HEAD_RULES = {
  pectorals: [
    [/incline|low.?to.?high|upper chest/i, ['upper']],
    [/decline|high.?to.?low|\bdips?\b/i, ['lower']],
    [/flye?|cross.?over|pec deck|butterfly/i, ['mid', 'upper']],
  ],
  delts: [
    [/rear|revers\w*\s*fly|face pull|prone|后束/i, ['posterior']],
    [/lateral|side raise|scaption|\by[- ]raise|\bt[- ]raise|upright|skier|中束/i, ['lateral']],
    [/front|forward|anterior|前束/i, ['anterior']],
    [/press|push|jer|snatch|thruster|cuban|arnold|bradford/i, ['anterior']],
    [/around world|round arm|arm circle|circumduction/i, ['anterior', 'lateral', 'posterior']],
    [/rear delt row|bent.?over row|face pull|high pull/i, ['posterior']],
    // 反向飞鸟类：后束为主，中束参与稳定
    [/rear|revers\w*\s*fly|reverse pec/i, ['posterior', 'lateral']],
  ],
  biceps: [
    [/incline|drag|overhead|long head|behind/i, ['long']],
    [/preacher|concentration|spider|scott|short head/i, ['short']],
  ],
  triceps: [
    [/overhead|behind (the )?neck|back of the head|french press|skull|crusher|lying.*(extension|press)|seated.*extension/i, ['long']],
    [/reverse.?grip/i, ['medial']],
    [/pushdown|push.?down|kickback|dip\b|close.?grip|diamond|bench press|body.?up/i, ['lateral']],
  ],
  abs: [
    [/oblique|twist|rotation|russian|side bend|windmill|bicycle|air bike/i, ['oblique']],
    [/leg raise|knee raise|hanging|reverse crunch|leg lift|toe touch|heel toucher/i, ['lower']],
    [/crunch|sit.?up|plank/i, ['upper']],
  ],
};

// ── 判定 ──────────────────────────────────────────────
function decide(ex) {
  const name = ex.name.toLowerCase();
  // 拉伸优先：拉伸的负荷逻辑与力量动作不同，不能混进"过顶推/髋铰链"之类
  if (STRETCH_RE.test(name)) return { pattern: 'stretch', src: 'name' };
  const dom = BY_TARGET[ex.target];
  if (!dom) return { pattern: 'other', src: 'none' };
  for (const [pid, re] of dom.rules) {
    if (re.test(name)) return { pattern: pid, src: 'name' };
  }
  return { pattern: dom.n, src: 'default' };
}

function headsFor(ex, pattern) {
  const name = ex.name.toLowerCase();
  const target = ex.target;
  const out = {};
  const add = (tgt, hs) => {
    if (!out[tgt]) out[tgt] = new Set();
    for (const h of hs) out[tgt].add(h);
  };

  // 1. 主 target 的束：角度规则取并集；无命中再用模式映射
  let primary = null;
  const hits = [];
  for (const [re, hs] of HEAD_RULES[target] || []) {
    if (re.test(name)) for (const h of hs) if (!hits.includes(h)) hits.push(h);
  }
  if (hits.length) primary = hits;
  if (!primary) {
    for (const [tgt, hs] of PATTERN_HEADS[pattern] || []) {
      if (tgt === target) { primary = hs; break; }
    }
  }
  add(target, primary || []);

  // 2. 协同肌
  for (const [tgt, hs] of PATTERN_HEADS[pattern] || []) {
    if (tgt !== target) add(tgt, hs);
  }

  // 3. 原始 secondary_muscles 里能对应到已知束的
  const SEC = {
    'upper chest': ['pectorals', ['upper']],
    'rear deltoids': ['delts', ['posterior']],
    'lower abs': ['abs', ['lower']],
    'obliques': ['abs', ['oblique']],
    'abdominals': ['abs', []],
    'hip flexors': ['abs', ['lower']],
  };
  for (const sm of ex.secondary_muscles || []) {
    const a = SEC[sm];
    if (a) add(a[0], a[1]);
  }

  const res = {};
  for (const [tgt, set] of Object.entries(out)) {
    if (HEADS[tgt]) res[tgt] = [...set];
  }
  return res;
}

// ── 全量 ──────────────────────────────────────────────
const result = [];
const stat = {};
const bySrc = { name: 0, default: 0, none: 0 };

for (const ex of data) {
  const d = decide(ex);
  bySrc[d.src]++;
  stat[d.pattern] = (stat[d.pattern] || 0) + 1;
  result.push({ id: ex.id, p: d.pattern, s: d.src, h: headsFor(ex, d.pattern) });
}

// ── 输出 ──────────────────────────────────────────────
fs.writeFileSync(
  path.join(ROOT, 'data', 'patterns.json'),
  JSON.stringify({
    generated_at: new Date().toISOString(),
    note: '动作模式（p）与受刺激肌肉束（h）。由 build_patterns.js 生成。',
    patterns: Object.fromEntries(Object.entries(PATTERNS).map(([k, v]) => [k, { zh: v.zh, group: v.group }])),
    heads: HEADS,
    items: result,
  })
);

fs.writeFileSync(
  path.join(ROOT, 'app', 'patterns.js'),
  'window.PAT_META=' + JSON.stringify({
    patterns: Object.fromEntries(Object.entries(PATTERNS).map(([k, v]) => [k, v.zh])),
    heads: HEADS,
  }) + ';\n' +
  'window.PAT_ITEMS=' + JSON.stringify(result.map((r) => [r.id, r.p, r.h])) + ';\n'
);

const kb = (f) => (fs.statSync(path.join(ROOT, f)).size / 1024).toFixed(1);
console.log('已生成 data/patterns.json ' + kb('data/patterns.json') + ' KB，app/patterns.js ' + kb('app/patterns.js') + ' KB\n');

console.log('=== 动作模式分布 ===');
Object.entries(stat).sort((a, b) => b[1] - a[1]).forEach(([p, n]) => {
  console.log('  ' + (PATTERNS[p] ? PATTERNS[p].zh : p).padEnd(10) + String(n).padStart(5));
});

console.log('\n=== 判定来源 ===');
console.log('  名称命中      ' + String(bySrc.name).padStart(5) + '  ' + Math.round(bySrc.name / data.length * 100) + '%');
console.log('  target 兜底   ' + String(bySrc.default).padStart(5) + '  ' + Math.round(bySrc.default / data.length * 100) + '%');
console.log('  完全未分类    ' + String(bySrc.none).padStart(5));

console.log('\n=== 各肌肉的束分布 ===');
for (const [tgt, def] of Object.entries(HEADS)) {
  const counts = {};
  for (const r of result) {
    if (!r.h[tgt]) continue;
    if (!r.h[tgt].length) counts['(不分束)'] = (counts['(不分束)'] || 0) + 1;
    else for (const h of r.h[tgt]) counts[def.heads[h] || h] = (counts[def.heads[h] || h] || 0) + 1;
  }
  if (!Object.keys(counts).length) continue;
  console.log('  ' + def.zh.padEnd(10) +
    Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([h, n]) => h + ' ' + n).join('  '));
}

if (process.argv.includes('--list')) {
  const map = new Map(data.map((e) => [e.id, e]));
  for (const key of ['none', 'default']) {
    const rows = result.filter((r) => r.s === key);
    if (!rows.length) continue;
    console.log('\n=== ' + (key === 'none' ? '无规则可用的 target' : '靠兜底（名称未命中）') + ' ' + rows.length + ' 条 ===');
    const seen = {};
    for (const r of rows) {
      const e = map.get(r.id);
      seen[e.target] = (seen[e.target] || 0) + 1;
      if (seen[e.target] <= 8) console.log('  [' + e.target.padEnd(22) + '] ' + e.name);
    }
  }
  const oth = result.filter((r) => r.p === 'other');
  if (oth.length) {
    console.log('\n=== 标为「其他」的 ' + oth.length + ' 条（需人工复核）===');
    for (const r of oth) console.log('  [' + map.get(r.id).target.padEnd(22) + '] ' + map.get(r.id).name);
  }
}
