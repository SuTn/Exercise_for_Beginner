/**
 * 找 ffmpeg 可执行文件。build_mobile_media.js 和 build_mobile_icons.js 共用。
 *
 * 查找顺序：
 *   1. 环境变量 FFMPEG_PATH
 *   2. PATH 里的 ffmpeg
 *
 * ffmpeg 是外部依赖，不随仓库分发。找不到时给出安装提示并退出。
 */
'use strict';

const fs = require('fs');
const path = require('path');

function findFfmpeg() {
  if (process.env.FFMPEG_PATH) {
    if (fs.existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
    console.error('FFMPEG_PATH 指向的文件不存在：' + process.env.FFMPEG_PATH);
    process.exit(1);
  }

  const names = process.platform === 'win32' ? ['ffmpeg.exe', 'ffmpeg'] : ['ffmpeg'];
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const n of names) {
      const p = path.join(dir, n);
      try {
        if (fs.existsSync(p)) return p;
      } catch (_) {
        /* ignore */
      }
    }
  }

  console.error('找不到 ffmpeg —— 转码和图标生成都需要它。');
  console.error('');
  console.error('  安装：');
  console.error('    Windows   scoop install ffmpeg   或   choco install ffmpeg');
  console.error('    macOS     brew install ffmpeg');
  console.error('    Ubuntu    sudo apt install ffmpeg');
  console.error('');
  console.error('  已装但不在 PATH 里，就用环境变量指定：');
  console.error('    Windows   set FFMPEG_PATH=C:\\path\\to\\ffmpeg.exe');
  console.error('    macOS     export FFMPEG_PATH=/usr/local/bin/ffmpeg');
  console.error('');
  console.error('  只是想在浏览器/手机上浏览动作、不打包 APK 的话，用不到 ffmpeg：');
  console.error('    node serve.js        然后打开 http://localhost:8080/');
  process.exit(1);
}

module.exports = { findFfmpeg };
