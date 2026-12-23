#!/usr/bin/env node
/**
 * 检查 patterns.json 的质量：逐 target 看模式分布与束分布。
 * 用法：node check_patterns.js [target]
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'exercises.json'), 'utf8'));
const pat = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'patterns.json'), 'utf8'));

const P = pat.patterns;
const H = pat.heads;
const byId = new Map(data.map((e) => [e.id, e]));
const tag = new Map(pat.items.map((r) => [r.id, r]));

const only = process.argv[2];

// 按 target 分组
const targets = {};
for (const e of data) {
  (targets[e.target] = targets[e.target] || []).push(e);
}

for (const [tgt, list] of Object.entries(targets).sort((a, b) => b[1].length - a[1].length)) {
  if (only && tgt !== only) continue;

  const pdist = {};
  const hdist = {};
  let noHead = 0;

  for (const e of list) {
    const r = tag.get(e.id);
    const pzh = P[r.p] ? P[r.p].zh : r.p;
    pdist[pzh] = (pdist[pzh] || 0) + 1;

    const hs = r.h[tgt];
    if (!hs || !hs.length) noHead++;
    else for (const h of hs) hdist[(H[tgt] && H[tgt].heads[h]) || h] = (hdist[(H[tgt] && H[tgt].heads[h]) || h] || 0) + 1;
  }

  const pStr = Object.entries(pdist).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' / ');
  const hStr = Object.entries(hdist).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' / ');

  console.log(
    tgt.padEnd(24) + String(list.length).padStart(4) + '  ' +
    ('[' + pStr + ']').padEnd(34) +
    (H[tgt] ? (hStr || '—') + (noHead ? '  (不分束 ' + noHead + ')' : '') : '（无束概念）')
  );
}
