#!/usr/bin/env node
/**
 * 把 data/exercises.json + data/name_zh.json 拆成 App 用的两份产物：
 *   app/data.js               精简索引（列表/筛选/搜索只需要这些字段）
 *   app/detail/<id>.json      单条详情（点开某动作时才 fetch）
 *
 * 之所以一条一个文件：单条详情约 6 KB，GIF 约 93 KB。
 * 若按每 100 条打一片，看一条要下 600 KB，比动图还大，得不偿失。
 *
 * 用法：node build_app_data.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT_APP = path.join(ROOT, 'app');
const OUT_DETAIL = path.join(OUT_APP, 'detail');

const exercises = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exercises.json'), 'utf8'));
const nameZh = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/name_zh.json'), 'utf8'));

fs.rmSync(OUT_DETAIL, { recursive: true, force: true });
fs.mkdirSync(OUT_DETAIL, { recursive: true });

// ── 精简索引 ──────────────────────────────────────────
// 数组形式而非对象，省掉每条的字段名，约省 40% 体积。
// category 与 body_part 在全部 1324 条里完全相同，只存一份。
// 字段顺序必须与 app/index.js 里的 F 常量一致。
const F = ['id', 'name', 'name_zh', 'category', 'equipment', 'target', 'image', 'gif_url'];

const slim = exercises.map(ex => [
  ex.id,
  ex.name,
  nameZh[ex.name] || '',
  ex.category,
  ex.equipment,
  ex.target,
  ex.image,
  ex.gif_url,
]);

fs.writeFileSync(
  path.join(OUT_APP, 'data.js'),
  'window.EXERCISE_FIELDS=' + JSON.stringify(F) + ';\n' +
  'window.EXERCISES=' + JSON.stringify(slim) + ';\n',
  'utf8'
);

// ── 单条详情 ──────────────────────────────────────────
// 只保留详情页要用的：分步说明（10 语言原样保留，前端 ui.js:413 只取
// `d.s.zh || d.s.en`，缺则回退英文）与协同肌肉。instructions 整段长文本不再下发。
let detailBytes = 0;

for (const ex of exercises) {
  const payload = {
    s: ex.instruction_steps || {},
    x: ex.secondary_muscles || (ex.muscle_group ? [ex.muscle_group] : []),
  };
  const body = JSON.stringify(payload);
  detailBytes += body.length;
  fs.writeFileSync(path.join(OUT_DETAIL, ex.id + '.json'), body, 'utf8');
}

// ── 报告 ─────────────────────────────────────────────
const sizeOf = f => fs.statSync(f).size;
const dataSize = sizeOf(path.join(OUT_APP, 'data.js'));
const kb = n => (n / 1024).toFixed(0) + ' KB';

console.log('exercises        :', exercises.length);
console.log('app/data.js      :', kb(dataSize), '<- 首屏要下的');
console.log('app/detail/*.json:', exercises.length, '个, 合计', (detailBytes / 1048576).toFixed(1), 'MB');
console.log('单条详情平均     :', (detailBytes / exercises.length / 1024).toFixed(1), 'KB');
