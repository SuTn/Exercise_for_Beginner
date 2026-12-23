#!/usr/bin/env node
/**
 * 生成 PWA 图标（纯 node，不依赖图形库）：
 *   icons/icon-192.png
 *   icons/icon-512.png
 *   icons/icon-maskable-512.png
 *
 * 图形：橙色底 + 白色哑铃。手写 PNG 编码（zlib deflate + CRC32）。
 * 用法：node build_icons.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, 'icons');
fs.mkdirSync(OUT, { recursive: true });

const ACCENT = [0xff, 0x4f, 0x00];
const WHITE = [0xff, 0xff, 0xff];

// ── CRC32 ────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePNG(size, pixels) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // color type RGBA
  ihdr[10] = 0;  // deflate
  ihdr[11] = 0;  // filter
  ihdr[12] = 0;  // interlace

  // 每行前置 filter byte 0
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── 绘制 ─────────────────────────────────────────────
/**
 * 绘制哑铃本体。bg 决定底色：
 *   'accent'  橙色圆角底（PWA 图标）
 *   'none'    透明底，只有白色哑铃（Android 自适应图标前景 / 启动画面用）
 */
function draw(size, mode) {
  const transparent = mode === 'glyph';
  const maskable = mode === 'maskable';
  const px = Buffer.alloc(size * size * 4);

  // maskable 图标要求主体落在中间 80% 安全区内，且底色铺满整块（便于裁圆）
  // glyph 是给 Android 自适应图标当「前景」用的，会让系统再裁一圈，
  //   所以源图本身要画得饱满，留白交给 Android 那边的 compose 处理
  const scale = maskable ? 0.72 : transparent ? 0.95 : 0.84;

  // 圆角半径：maskable 铺满（由系统裁剪），普通图标自身圆角，透明版无底
  const radius = (maskable || transparent) ? 0 : size * 0.22;

  const cx = size / 2;
  const cy = size / 2;

  // 哑铃几何（以 size 为单位的相对量，再乘 scale）
  const barHalfLen = size * 0.30 * scale;   // 横杆半长
  const barThick   = size * 0.052 * scale;  // 横杆粗细
  const plateW     = size * 0.068 * scale;  // 杠片宽
  const plateH     = size * 0.26 * scale;   // 杠片高
  const plateGap   = size * 0.008 * scale;  // 杠片间距

  function inRoundRect(x, y, w, h, r) {
    const dx = Math.max(Math.abs(x - size / 2) - (w / 2 - r), 0);
    const dy = Math.max(Math.abs(y - size / 2) - (h / 2 - r), 0);
    return dx * dx + dy * dy <= r * r;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const px_ = x + 0.5;
      const py = y + 0.5;

      // 背景
      let insideBg;
      if (transparent) {
        insideBg = false;
      } else if (radius > 0) {
        insideBg = inRoundRect(px_, py, size, size, radius);
      } else {
        insideBg = true;
      }

      if (!insideBg) {
        if (transparent) {
          // 透明底：直接看哑铃，不铺色
          px[i] = 0; px[i + 1] = 0; px[i + 2] = 0; px[i + 3] = 0;
        } else {
          px[i] = 0; px[i + 1] = 0; px[i + 2] = 0; px[i + 3] = 0;
          continue;
        }
      } else {
        px[i] = ACCENT[0]; px[i + 1] = ACCENT[1]; px[i + 2] = ACCENT[2]; px[i + 3] = 255;
      }

      // 哑铃：横杆
      const dx = px_ - cx;
      const dy = py - cy;

      const inBar =
        Math.abs(dx) <= barHalfLen &&
        Math.abs(dy) <= barThick / 2;

      // 左右各两片杠片
      const plateInner = barHalfLen;
      const plateOuter = barHalfLen + plateW;
      const plateOuter2 = barHalfLen + plateW + plateGap + plateW * 0.62;

      const inPlate1 =
        Math.abs(dx) >= plateInner - plateW * 0.15 && Math.abs(dx) <= plateOuter &&
        Math.abs(dy) <= plateH / 2;

      const inPlate2 =
        Math.abs(dx) > plateOuter + plateGap && Math.abs(dx) <= plateOuter2 &&
        Math.abs(dy) <= plateH * 0.34;

      if (inBar || inPlate1 || inPlate2) {
        px[i] = WHITE[0]; px[i + 1] = WHITE[1]; px[i + 2] = WHITE[2];
        px[i + 3] = 255;
      }
    }
  }
  return px;
}

function make(size, mode, name) {
  const file = path.join(OUT, name);
  fs.writeFileSync(file, encodePNG(size, draw(size, mode)));
  return file;
}

const files = [
  make(192, 'accent', 'icon-192.png'),
  make(512, 'accent', 'icon-512.png'),
  make(512, 'maskable', 'icon-maskable-512.png'),
  // Android 自适应图标前景 + 启动画面用：透明底，只有白色哑铃
  make(512, 'glyph', 'icon-glyph-512.png'),
];

files.forEach((f) => {
  console.log(path.basename(f).padEnd(24), (fs.statSync(f).size / 1024).toFixed(1) + ' KB');
});
