/**
 * 把 Gradle 产出的 debug APK 拷到项目根目录并改名 fitguide.apk，
 * 顺便打印大小和 SHA256（对比文档里记的值用）。
 *
 * 由 `npm run apk` 在编译完之后调用，也可以单独跑。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const DST = path.join(ROOT, 'fitguide.apk');

if (!fs.existsSync(SRC)) {
  console.error('找不到构建产物：' + SRC);
  console.error('先跑 npm run apk:compile，或检查 gradle 是否编译成功。');
  process.exit(1);
}

fs.copyFileSync(SRC, DST);

const buf = fs.readFileSync(DST);
const sha = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();

console.log('');
console.log('APK 已就绪');
console.log('  路径   : ' + DST);
console.log('  大小   : ' + (buf.length / 1048576).toFixed(2) + ' MB (' + buf.length + ' 字节)');
console.log('  SHA256 : ' + sha);
console.log('');
console.log('装到手机上的方法见 HOW-TO-VIEW-ON-PHONE.md');
