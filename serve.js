#!/usr/bin/env node
/**
 * 零依赖静态服务器，给手机局域网访问用。
 *
 *   node serve.js            # 默认 8080
 *   node serve.js 3000       # 指定端口
 *
 * 启动后会打印可用的局域网地址，手机连同一个 WiFi 直接打开即可。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = __dirname;
const PORT = Number(process.argv[2]) || 8080;
const HOST = '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
// 演示动图已转成 mp4；apk 是给手机下载安装用的
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.apk': 'application/vnd.android.package-archive',
};

// 不对外提供的路径：源码/凭证/版本库/依赖目录。
// 这是个局域网开发服务器，手机只需要 app.html + app/ + images/ + videos/ + data/。
const DENY = [
  /^\/\.git(\/|$)/i,
  /^\/(node_modules|android|_build|_tmp_[^/]*|_shots)(\/|$)/i,
  /^\/[^/]*\.(?:md|json)$/i,          // 根目录的 package.json / capacitor.config.json / README.md 等
  // 注意：sw.js 必须能访问，否则 Service Worker 注册失败
  /^\/(?:serve|cdp|build_[^/]*|check_[^/]*|_qa[^/]*)\.js$/i,
  /^\/local\.properties$/i,
  /^\/\./i,                            // 所有点开头的隐藏文件
];

/** 请求路径是否命中黑名单 */
function isDenied(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(clean);
  } catch (_) {
    return true; // 非法编码一律拒绝
  }
  if (decoded.includes('\0')) return true;  // 空字节会让 fs.stat 抛异常、进程崩溃
  return DENY.some((re) => re.test(decoded.replace(/\\/g, '/')));
}

function localIPs() {
  const out = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const ni of ifaces[name] || []) {
      if (ni.family !== 'IPv4' || ni.internal) continue;
      // 跳过 Hyper-V / WSL 之类的虚拟网卡，它们手机连不上
      const n = (ni.address || '').toLowerCase();
      if (n.startsWith('169.254.')) continue;
      out.push({ name, address: ni.address, virtual: name.toLowerCase().includes('vethernet') || name.toLowerCase().includes('virtual') });
    }
  }
  // 真实网卡排前面
  out.sort((a, b) => Number(a.virtual) - Number(b.virtual));
  return out;
}

/** 防目录穿越 */
function safeResolve(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(clean);
  } catch (_) {
    return null; // 非法 URI 编码（如 /%）直接拒绝
  }
  if (decoded.includes('\0')) return null;
  const joined = path.join(ROOT, decoded);
  const resolved = path.resolve(joined);
  // 用分隔符收尾比较，避免 ROOT 本身以 'E:\xxx-evil' 这种前缀绕过
  const rootWithSep = path.resolve(ROOT) + path.sep;
  if (resolved !== path.resolve(ROOT) && !resolved.startsWith(rootWithSep)) return null;
  return resolved;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }

  let urlPath = req.url || '/';
  if (urlPath === '/' || urlPath === '') urlPath = '/app.html';

  if (isDenied(urlPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  let file = safeResolve(urlPath);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  // 目录 → index.html
  try {
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      const idx = path.join(file, 'index.html');
      if (fs.existsSync(idx)) file = idx;
    }
  } catch (_) { /* ignore */ }

  // 用 try/catch 兜住所有同步 fs 异常，避免一个畸形请求把整个进程干掉
  let stat;
  try {
    stat = fs.statSync(file);
  } catch (_) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(file).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    // 媒体文件浏览器可以长期缓存；壳文件每次问一下，方便改了立刻生效
    'Cache-Control': ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)
      ? 'public, max-age=604800'
      : 'no-cache',
    // Service Worker 必须能控制整个 scope
    'Service-Worker-Allowed': '/',
  };

  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  res.writeHead(200, headers);
  const stream = fs.createReadStream(file);
  stream.pipe(res);
  stream.on('error', () => res.destroy());
});

server.listen(PORT, HOST, () => {
  const ips = localIPs();
  console.log('');
  console.log('  健身指南 · 本机开发服务器已启动');
  console.log('  ─────────────────────────────────────────');
  console.log('  本机：   http://localhost:' + PORT + '/');
  for (const ip of ips) {
    console.log('  手机：   http://' + ip.address + ':' + PORT + '/'.padEnd(1));
  }
  console.log('  ─────────────────────────────────────────');
  console.log('  手机和电脑需连同一个 WiFi，用上面的「手机」地址打开。');
  console.log('  Ctrl+C 停止。');
  console.log('');
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
