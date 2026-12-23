#!/usr/bin/env node
/**
 * 生成 APK 要内嵌的 Web 资源：_build/web/
 *
 * 只做「复制 + 就地改写」，不改动仓库里的源文件，所以 `node serve.js` 那套
 * 浏览器开发流程完全不受影响。
 *
 * 与 --web 版本的三处差异：
 *   1. 动图从 videos/*.gif 换成 _build/videos/*.mp4（体积 122.8 MB → 17.5 MB）
 *   2. app/data.js 里 gif_url 的扩展名同步改成 .mp4
 *   3. 去掉 sw.js 注册（壳里不需要，资源本来就在本地）
 *
 *   node build_mobile_web.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, '_build', 'web');
const MP4_DIR = path.join(ROOT, '_build', 'videos');

function rmrf(p) { fs.rmSync(p, { recursive: true, force: true }); }

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDir(src, dst, filter) {
  if (!fs.existsSync(src)) return 0;
  let n = 0;
  for (const name of fs.readdirSync(src)) {
    const s = path.join(src, name);
    const d = path.join(dst, name);
    const st = fs.statSync(s);
    if (st.isDirectory()) {
      n += copyDir(s, d, filter);
    } else {
      if (filter && !filter(name, s)) continue;
      copyFile(s, d);
      n++;
    }
  }
  return n;
}

function main() {
  const t0 = Date.now();
  rmrf(OUT);
  fs.mkdirSync(OUT, { recursive: true });

  // ── 1. 入口与样式 ────────────────────────────────
  copyFile(path.join(ROOT, 'app.html'), path.join(OUT, 'app.html'));
  // Capacitor 硬性要求入口叫 index.html，内容就是 app.html（相对路径一律不变）
  copyFile(path.join(ROOT, 'app.html'), path.join(OUT, 'index.html'));
  copyFile(path.join(ROOT, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));
  copyFile(path.join(ROOT, 'app', 'style.css'), path.join(OUT, 'app', 'style.css'));

  // ── 2. app/*.js（app.html 用到的 12 个模块）──────────
  let jsCount = 0;
  for (const name of fs.readdirSync(path.join(ROOT, 'app'))) {
    if (!name.endsWith('.js')) continue;
    copyFile(path.join(ROOT, 'app', name), path.join(OUT, 'app', name));
    jsCount++;
  }

  // ── 3. 详情 JSON ─────────────────────────────────
  const detailCount = copyDir(
    path.join(ROOT, 'app', 'detail'),
    path.join(OUT, 'app', 'detail'),
    (n) => n.endsWith('.json')
  );

  // ── 4. 缩略图 ────────────────────────────────────
  const imgCount = copyDir(
    path.join(ROOT, 'images'),
    path.join(OUT, 'images'),
    (n) => /\.(jpg|jpeg|png|webp)$/i.test(n)
  );

  // ── 5. 动图 MP4 ──────────────────────────────────
  if (!fs.existsSync(MP4_DIR)) {
    console.error('找不到 _build/videos/，请先运行：node build_mobile_media.js');
    process.exit(1);
  }
  const mp4Count = copyDir(MP4_DIR, path.join(OUT, 'videos'), (n) => /\.mp4$/i.test(n));

  // ── 6. 图标 ──────────────────────────────────────
  copyDir(path.join(ROOT, 'icons'), path.join(OUT, 'icons'));

  // ── 7. data.js：gif_url 换成 mp4 ─────────────────
  const dataPath = path.join(OUT, 'app', 'data.js');
  let data = fs.readFileSync(dataPath, 'utf8');
  const before = (data.match(/\.gif"/g) || []).length;
  data = data.replace(/\.gif"/g, '.mp4"');
  fs.writeFileSync(dataPath, data, 'utf8');

  // ── 8. app.js：壳里不注册 Service Worker ─────────
  const appJsPath = path.join(OUT, 'app', 'app.js');
  let appJs = fs.readFileSync(appJsPath, 'utf8');
  if (!/isNativeShell/.test(appJs)) {
    appJs = appJs.replace(
      /function boot\(\) \{/,
      'function isNativeShell() {\n' +
      '    // Capacitor 壳（file:// 或 capacitor://）里资源都在本地，不需要 SW\n' +
      '    return /^(capacitor|file):$/.test(location.protocol) || !!window.Capacitor;\n' +
      '  }\n\n' +
      '  function boot() {'
    );
    appJs = appJs.replace('    registerSW();', '    if (!isNativeShell()) registerSW();');
    fs.writeFileSync(appJsPath, appJs, 'utf8');
  }

  // ── 9. 统计 ──────────────────────────────────────
  let bytes = 0;
  let files = 0;
  (function walk(d) {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else { bytes += st.size; files++; }
    }
  })(OUT);

  const mb = (b) => (b / 1048576).toFixed(1);
  console.log('输出目录      : _build/web/');
  console.log('脚本          :', jsCount, '个');
  console.log('详情 JSON     :', detailCount, '个');
  console.log('缩略图        :', imgCount, '张');
  console.log('动图 MP4      :', mp4Count, '个');
  console.log('gif_url 改写  :', before, '处 -> .mp4');
  console.log('总计          :', files, '个文件,', mb(bytes), 'MB');
  console.log('耗时          :', ((Date.now() - t0) / 1000).toFixed(1) + 's');
}

main();
