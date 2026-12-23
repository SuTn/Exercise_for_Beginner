# 手机上怎么看这个 App

两条路，按你想要的效果选。**都已验证可用**。

---

## 路线一：装成真正的 App（推荐，能离线）

先跑 `npm install && npm run apk`，约 1 分钟，项目根目录就会出现 `fitguide.apk`（34.92 MB）。
（它是构建产物，不在 git 仓库里 —— 每改一次代码就是新的一份 35 MB，不适合入库。）

| 项目 | 值 |
|---|---|
| 大小 | 34.92 MB |
| 要求 | Android 5.1（API 22）及以上 |
| 应用名 | 健身指南 |
| 包名 | `com.devillmy.fitguide` |
| 版本 | 1.0（versionCode 1） |
| SHA256 | `B6518D87B553DA4BC93C0C317BB3C5FBA635CFEF54C76219907BA58406043668` |

### 怎么装到手机上

#### 方式 A：局域网直接下载（不用数据线，最快）

1. 电脑上启动服务器（在项目根目录）：
   ```bash
   node serve.js 8080
   ```
   终端会打印「手机：http://x.x.x.x:8080/」这样的地址。

2. 手机连**同一个 WiFi**，浏览器打开 `http://<终端打印的IP>:8080/fitguide.apk`。
   IP 随网络变化，以终端输出为准。

3. 下载完成后通知栏点开文件，或到「文件管理 → Download」里点它安装。
   会提示「禁止安装未知应用」→ 点「设置」→ 允许浏览器/文件管理安装 → 返回继续。

> 服务器已经确认支持 `.apk` 的 MIME 类型（`application/vnd.android.package-archive`），
> 下载完整性也校验过：34.92 MB，SHA256 与源文件一致。

#### 方式 B：数据线

1. 手机 USB 接电脑，通知栏把「USB 用途」改成「文件传输 / MTP」
2. 电脑上把 `fitguide.apk` 拷到手机的 `Download` 文件夹
3. 手机上用「文件管理」进 `Download`，点它安装，同样要允许「未知来源」

#### 方式 C：微信/QQ 传给自己

1. 电脑微信 →「文件传输助手」→ 把 `fitguide.apk` 发过去
2. 手机微信点开下载，再点安装
3. 注意：微信有时会改文件后缀导致装不上，遇到就改用方式 A 或 B

### 装完是什么样

- 桌面出现橙色哑铃图标，名字「健身指南」
- 打开就是全屏，没有浏览器地址栏
- 四个 tab：动作库 / 训练 / 打卡 / 我的
- **完全离线**：1324 个动作 + 1324 个演示视频全在安装包里，开飞行模式也能用
- 返回键正常：详情页按返回是关掉详情，不会直接退出 App
- 打卡数据存在手机本地（`localStorage`），**卸载 App 会丢**

### 一个必须说清楚的限制

这台电脑装不了 Android 模拟器 —— 缺硬件虚拟化驱动（AEHD / WHPX），
装驱动需要管理员权限并重启，我这个会话做不了。所以**我没能在真机或模拟器上亲手点一遍**。

作为替代，我做了两件事：

**1. 资源完整性核对**
把 APK 里的 `assets/public/*` 全部解出来（3994 个文件），和构建产物逐文件比对 MD5 —— **0 差异**。
比构建产物多出的 2 个文件是 Capacitor 自己注入的 `cordova.js` / `cordova_plugins.js`，属正常。
确认包里有 1324 个 `.mp4`、1324 张封面图、0 个 `.gif`，`data.js` 里 `.gif` 引用为 0。

**2. 用 APK 里解出来的真实资源跑完整流程**
Android WebView 和 Chrome 是同一个 Blink 引擎，所以用 Chrome 按手机尺寸（390×844 @2x）
加载**从 APK 里解出来的那份资源**，等价于在手机上跑。三套自动化测试全过：

**功能与布局 53 项全过**

| 验证项 | 结果 |
|---|---|
| 首屏渲染 | 40 张卡片、总数 1324、4 个 tab |
| 月历 | 42 格 / 6 行 / 高 284.6px / 每格 44×44 / 无溢出 |
| 打卡与补登 | 点亮、累计、连续天数统计正确 |
| 数据持久化 | `localStorage` 读写、跨刷新保留 |
| 搜索「卧推」 | 32 条，首条「弹力带 卧推」 |
| 清空搜索 | 恢复 40 张 |
| 打开详情 | 标题、5 个步骤、8 个替代动作 |
| **视频播放** | `readyState=4`、时长 3 秒、正在播放、`error=null` |
| 视频格式 | `currentSrc` 确认是 `.mp4` |
| 加载动画 | 正确移除 |
| 收藏 | 点亮成功 |
| 返回键 | 关详情、留在列表 |
| 四个 tab 切换 | 反复切 16 次无重复追加、无残留 |
| 控制台报错 | **0 条** |

**回归 15 项全过**：动作库 1324 条、搜索过滤、训练页拆分、打卡页统计、我的页摘要行、无横向溢出。

**月历遍历 48 个月全过**：2024–2027 每个月都是 42 格 / 6 行，高度恒为 **284px**，无一个月错位 —— 这排除了「某个月份天数特殊导致排版塌掉」的可能。

**3. 模拟 Capacitor 壳环境**
用 CDP 在文档开始前注入 `window.Capacitor`（等价于 Android 上 `Bridge.java` 用
`WebViewCompat.addDocumentStartJavaScript` 注入 native-bridge.js），确认：

| 检查项 | 结果 |
|---|---|
| `window.Capacitor` 存在 | true |
| `isNativeShell()` 返回 | true |
| Service Worker 注册数 | **0**（壳里正确跳过） |
| 页面与视频 | 正常 |

这很关键 —— 配置里 `androidScheme: https`，WebView 地址是 `https://localhost`，
所以 `isNativeShell()` 的协议判断匹配不上，实际是靠 `window.Capacitor` 这个兜底条件生效的。
已确认 Capacitor 6 会无条件执行 `win.Capacitor = cap`，这条路径可靠。

这些验证脚本是本地一次性的，没有提交进仓库。装上后如果有任何问题（白屏、视频不动、闪退），
把现象和手机型号反馈上来，改完重新打包即可 —— 打包只要几分钟。

---

## 路线二：不装 App，浏览器里看（30 秒，先看看长什么样）

```bash
node serve.js 8080
```

手机连**同一个 WiFi**，浏览器打开：

```
http://<终端打印的IP>:8080/
```

**能做什么**：浏览、搜索、筛选、看动图、看步骤、打卡，全都能用。
已验证：40 张卡片、总数 1324、搜索正常、详情 GIF 正常加载（180×180，`loaded` 类已加）、打卡功能与 App 内一致。

**限制**（因为是 `http://` 不是 `https://`）：
- 不能离线，断网打不开
- 不能「添加到主屏幕」变成独立图标
- 打卡数据存在浏览器里，换浏览器或清缓存会丢

这是浏览器安全策略，不是代码问题 —— Service Worker 只在 https 或 localhost 下可用。
想在这条路线上拿到离线能力，就只能改用路线一（APK），或者把站点部署到 https。

---

## 怎么选

| 你的需求 | 用哪条 |
|---|---|
| 只是想看看界面和内容 | 路线二，30 秒搞定 |
| 想真正当 App 用、健身房没网也能查 | 路线一 |
| 想发给别人用 | 另说，需要签名发布或上架 |

---

## 两个方式会打架吗

不会。路线一和路线二用的是不同的资源：

- 路线一（APK）：`_build/web/`，动图已转成 mp4，视频从 122.78 MB 压到 17.49 MB
- 路线二（浏览器）：项目根目录的 `app.html` + `videos/*.gif`，保持原样

前端代码（`app/ui.js`）同时支持两种格式 —— `renderMedia()` 看到 `.mp4` 用 `<video>`，
看到 `.gif` 用 `<img>`。两条路都验证过了。

---

## 服务器怎么停 / 怎么重启

```bash
# 停：在那个终端窗口按 Ctrl+C

# 重启
node serve.js 8080

# 换端口
node serve.js 3000
```

如果提示 `EADDRINUSE: address already in use 8080`，说明旧的服务器还开着。
先关掉旧窗口，或者用别的端口。

---

## 想重新打包 APK

改了前端代码后：

```bash
npm run apk
```

一条命令做四件事：重新组装 Web 资源 → `cap sync` 同步到 Android 工程 →
`gradlew assembleDebug` 编译 → 把产物拷成根目录的 `fitguide.apk` 并打印 SHA256。

首次跑要先 `npm install`。想分步执行：

```bash
npm run build:all     # GIF→MP4（增量）+ 组装 _build/web
npm run cap:sync      # 同步到 android/app/src/main/assets/public
npm run apk:compile   # gradlew assembleDebug
node build_mobile_apk.js   # 拷到根目录
```

环境变量（如果新开的终端里没有）：

```
JAVA_HOME=<JDK 17 路径>
ANDROID_HOME=<Android SDK 路径>
ANDROID_SDK_ROOT=<Android SDK 路径>
```

首次编译会下载 Gradle 8.2.1（约 123 MB）和依赖，之后走缓存，
实测 `assembleDebug` 约 **1 分钟**。

`android/local.properties` 里记着 SDK 路径，这个文件**不入库**（已 gitignore），
换机器后需要自己写一份，或让 Android Studio 自动生成。

如果 Gradle 下载超时，检查 `android/gradle/wrapper/gradle-wrapper.properties` 里的
`networkTimeout`（已调成 120 秒）以及是否需要给 Gradle 配 HTTP 代理。
