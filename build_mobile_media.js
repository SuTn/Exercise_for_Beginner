#!/usr/bin/env node
/**
 * 把 videos/*.gif 批量转成 videos/*.mp4，供 APK 内置。
 *
 * 为什么要转：1324 个 GIF 共 122.8 MB，原样打进 APK 安装包太大，而且
 * Android WebView 解码 GIF 是逐帧位图重绘，很吃内存。源素材是 180×180、
 * 10 fps、3 秒、12 帧的小循环，转 H.264 后体积约剩 8–14%，画质看不出差别。
 *
 * 输出到 _build/videos/*.mp4（已存在且比源文件新的会跳过，可反复执行）。
 *
 *   node build_mobile_media.js            # 增量转换
 *   node build_mobile_media.js --force    # 全部重转
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'videos');
const OUT_DIR = path.join(ROOT, '_build', 'videos');

// 质量参数：crf 20 + preset slow，在 180×180 的线稿上肉眼与原 GIF 无差。
// 想更小就把 CRF 调到 23（约省 20% 体积），线稿边缘会略软。
const CRF = '20';
const PRESET = 'slow';
const WORKERS = Math.min(8, require('os').cpus().length || 4);

const FFMPEG = process.env.FFMPEG_PATH || findFfmpeg();

function findFfmpeg() {
  const candidates = [
    'ffmpeg',
    'D:\\software\\ffmpeg-7.1.1-full_build\\bin\\ffmpeg.exe',
  ];
  for (const c of candidates) {
    try {
      if (c.includes(path.sep) && !fs.existsSync(c)) continue;
      return c;
    } catch (_) { /* ignore */ }
  }
  return 'ffmpeg';
}

function convert(src, out) {
  return new Promise((resolve, reject) => {
    const args = [
      '-y', '-loglevel', 'error',
      '-i', src,
      '-c:v', 'libx264',
      '-preset', PRESET,
      '-crf', CRF,
      '-pix_fmt', 'yuv420p',
      '-an',
      '-movflags', '+faststart',
      out,
    ];
    execFile(FFMPEG, args, { windowsHide: true }, (err) => {
      if (err) reject(err); else resolve();
    });
  });
}

async function main() {
  const force = process.argv.includes('--force');
  if (!fs.existsSync(SRC_DIR)) {
    console.error('找不到 videos/ 目录：' + SRC_DIR);
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const gifs = fs.readdirSync(SRC_DIR).filter((f) => /\.gif$/i.test(f));
  if (!gifs.length) {
    console.error('videos/ 里没有 GIF');
    process.exit(1);
  }

  const queue = [];
  let skipped = 0;
  let srcBytes = 0;
  for (const name of gifs) {
    const src = path.join(SRC_DIR, name);
    const out = path.join(OUT_DIR, name.replace(/\.gif$/i, '.mp4'));
    srcBytes += fs.statSync(src).size;
    if (!force && fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) {
      skipped++;
      continue;
    }
    queue.push({ src, out, name });
  }

  console.log(`GIF 总数 ${gifs.length}，已转换跳过 ${skipped}，本次待转 ${queue.length}`);
  if (!queue.length) return report(gifs, srcBytes);

  const total = queue.length;
  let done = 0;
  let failed = 0;
  const t0 = Date.now();

  async function worker() {
    for (;;) {
      const job = queue.shift();
      if (!job) return;
      try {
        await convert(job.src, job.out);
      } catch (e) {
        failed++;
        console.error('\n转换失败 ' + job.name + ': ' + (e.message || e).split('\n')[0]);
      }
      done++;
      if (done % 25 === 0 || done === total) {
        const el = (Date.now() - t0) / 1000;
        const per = el / done;
        process.stdout.write(
          `\r  ${done}/${total}  ${el.toFixed(0)}s  剩余约 ${Math.round(per * (total - done))}s   `
        );
      }
    }
  }

  const runners = [];
  for (let i = 0; i < Math.min(WORKERS, total); i++) runners.push(worker());
  await Promise.all(runners);
  process.stdout.write('\n');
  if (failed) {
    console.error(`有 ${failed} 个转换失败，退出码 1`);
  }
  report(gifs, srcBytes);
  if (failed) process.exit(1);
}

function report(gifs, srcBytes) {
  let outBytes = 0;
  let n = 0;
  for (const name of gifs) {
    const out = path.join(OUT_DIR, name.replace(/\.gif$/i, '.mp4'));
    if (fs.existsSync(out)) { outBytes += fs.statSync(out).size; n++; }
  }
  const mb = (b) => (b / 1048576).toFixed(1);
  console.log(`产出 ${n} 个 MP4：${mb(outBytes)} MB（原 GIF ${mb(srcBytes)} MB，占 ${((outBytes / srcBytes) * 100).toFixed(1)}%）`);
}

main().catch((e) => { console.error(e); process.exit(1); });
