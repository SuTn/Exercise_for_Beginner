#!/usr/bin/env node
/**
 * 用项目已有的 icons/*.png 生成 Android 需要的图标与启动画面。
 *
 * Capacitor 生成的是默认 Android 机器人图标，跟 App 视觉完全不搭。这里按
 * Android 官方尺寸铺满各 density：
 *   - 传统图标（Android 7-）：橙色圆角底 + 白哑铃，整图缩放
 *   - 自适应图标（Android 8+）：前景 = 透明底白哑铃，背景 = 橙色
 *   - 启动画面：橙底 + 居中白哑铃（与 theme_color #ff4f00 一致）
 *
 *   node build_icons.js              # 先重建 icons/
 *   node build_mobile_icons.js       # 再铺到 android/ 各 density
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const SRC_ICON = path.join(ROOT, 'icons', 'icon-512.png');
const SRC_GLYPH = path.join(ROOT, 'icons', 'icon-glyph-512.png');

const FFMPEG = process.env.FFMPEG_PATH ||
  'D:\\software\\ffmpeg-7.1.1-full_build\\bin\\ffmpeg.exe';

const ACCENT = '0xff4f00';

// 传统图标边长（48dp）
const LEGACY = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
// 自适应图标前景画布（108dp）
const ADAPTIVE = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };

function ffmpeg(args) {
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error'].concat(args), { windowsHide: true });
}

function scalePng(src, dst, size) {
  ffmpeg(['-i', src, '-vf', `scale=${size}:${size}:flags=lanczos`, '-frames:v', '1', dst]);
}

/** 纯色底 + 居中图标 */
function compose(src, dst, w, h, iconSize, bg) {
  ffmpeg([
    '-f', 'lavfi', '-i', `color=c=${bg}:s=${w}x${h}:d=1`,
    '-i', src,
    '-filter_complex',
    `[1:v]scale=${iconSize}:${iconSize}:flags=lanczos[ic];[0:v][ic]overlay=(W-w)/2:(H-h)/2:format=auto`,
    '-frames:v', '1',
    dst,
  ]);
}

function main() {
  for (const f of [SRC_ICON, SRC_GLYPH]) {
    if (!fs.existsSync(f)) {
      console.error('缺少 ' + f + '，先跑 node build_icons.js');
      process.exit(1);
    }
  }
  if (!fs.existsSync(RES)) {
    console.error('缺少 android/ 工程，先跑 npx cap add android');
    process.exit(1);
  }

  let count = 0;

  // ── 1. 传统图标：橙色圆角底 + 白哑铃 ──
  for (const [density, size] of Object.entries(LEGACY)) {
    const dir = path.join(RES, 'mipmap-' + density);
    fs.mkdirSync(dir, { recursive: true });
    scalePng(SRC_ICON, path.join(dir, 'ic_launcher.png'), size);
    scalePng(SRC_ICON, path.join(dir, 'ic_launcher_round.png'), size);
    count += 2;
  }

  // ── 2. 自适应图标前景：透明底白哑铃，画在 108dp 画布的中间安全区内 ──
  //   安全区是直径 66dp 的圆（约画布 61%）。哑铃是横向的、且垂直居中，
  //   所以横向可以占到 56% 而不被裁；用 pad 合成以保留真正的透明边。
  for (const [density, canvas] of Object.entries(ADAPTIVE)) {
    const dir = path.join(RES, 'mipmap-' + density);
    const glyph = Math.round(canvas * 0.56);
    const offset = Math.round((canvas - glyph) / 2);
    ffmpeg([
      '-i', SRC_GLYPH,
      '-vf', `scale=${glyph}:${glyph}:flags=lanczos,` +
             `pad=${canvas}:${canvas}:${offset}:${offset}:color=black@0,format=rgba`,
      '-frames:v', '1',
      path.join(dir, 'ic_launcher_foreground.png'),
    ]);
    count++;
  }

  // ── 3. 启动画面：橙底 + 居中白哑铃 ──
  const splash = {
    'drawable': [480, 320],
    'drawable-land-mdpi': [480, 320],
    'drawable-land-hdpi': [800, 480],
    'drawable-land-xhdpi': [1280, 720],
    'drawable-land-xxhdpi': [1600, 960],
    'drawable-land-xxxhdpi': [1920, 1280],
    'drawable-port-mdpi': [320, 480],
    'drawable-port-hdpi': [480, 800],
    'drawable-port-xhdpi': [720, 1280],
    'drawable-port-xxhdpi': [960, 1600],
    'drawable-port-xxxhdpi': [1280, 1920],
  };

  for (const [dirName, [w, h]] of Object.entries(splash)) {
    const dir = path.join(RES, dirName);
    fs.mkdirSync(dir, { recursive: true });
    const glyph = Math.round(Math.min(w, h) * 0.30);
    compose(SRC_GLYPH, path.join(dir, 'splash.png'), w, h, glyph, ACCENT);
    count++;
  }

  console.log('生成', count, '个资源文件到 android/app/src/main/res/');
}

main();
