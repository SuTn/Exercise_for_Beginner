#!/usr/bin/env node
/**
 * 找出所有未翻译的英文词条：主力肌群、次要肌群、器械、部位。
 * 用法：node check_zh.js
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;

// 在 node 里加载 data.js + query.js：给它们一个共享的假 window
const window = {};
for (const f of ['app/data.js', 'app/query.js']) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  new Function('window', src)(window);
}

const Q = window.Q;
const items = Q.all;

const missing = new Map(); // term -> {count, where:Set}
function note(term, where) {
  if (!term) return;
  if (Q.t(term) !== term) return; // 已翻译
  if (!missing.has(term)) missing.set(term, { count: 0, where: new Set() });
  const m = missing.get(term);
  m.count++;
  m.where.add(where);
}

for (const e of items) {
  note(e.equipment, 'equipment');
  note(e.target, 'target');
  note(e.category, 'category');
}

// 次要肌群在 detail JSON 里
const detailDir = path.join(root, 'app', 'detail');
let files = 0;
for (const f of fs.readdirSync(detailDir)) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(fs.readFileSync(path.join(detailDir, f), 'utf8'));
  if (Array.isArray(d.x)) for (const m of d.x) note(m, 'secondary');
  files++;
}

const rows = [...missing.entries()].sort((a, b) => b[1].count - a[1].count);

console.log('扫描 ' + items.length + ' 条动作 / ' + files + ' 个详情，未翻译词条 ' + rows.length + ' 个：\n');
for (const [term, m] of rows) {
  console.log(String(m.count).padStart(5) + '  ' + term.padEnd(28) + '  ' + [...m.where].join(','));
}

const secondaryOnly = rows.filter(([, m]) => m.where.size === 1 && m.where.has('secondary'));
if (secondaryOnly.length) {
  console.log('\n仅出现在次要肌群里的 ' + secondaryOnly.length + ' 个：');
  console.log(secondaryOnly.map(([t]) => '  ' + JSON.stringify(t) + ': "",').join('\n'));
}
