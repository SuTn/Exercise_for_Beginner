# 💪 Exercises Dataset — 中文增强版 · 健身指南

<div align="center">

<p>
  <img src="videos/0025-EIeI8Vf.gif" width="110" alt="杠铃卧推" />
  <img src="videos/0043-qXTaZnJ.gif" width="110" alt="杠铃深蹲" />
  <img src="videos/0032-ila4NZS.gif" width="110" alt="杠铃硬拉" />
  <img src="videos/0652-lBDjFxJ.gif" width="110" alt="引体向上" />
  <img src="videos/0294-NbVPDMW.gif" width="110" alt="哑铃二头弯举" />
  <img src="videos/0334-DsgkuIt.gif" width="110" alt="哑铃侧平举" />
</p>

**1,324 个健身动作，每个动作配动画 GIF、180×180 缩略图、肌群与器械分类、10 语种分步说明。附带一个可装到手机的完整训练 App。**

[![Exercises](https://img.shields.io/badge/Exercises-1324-blue?style=flat-square)](data/exercises.json)
[![Animation GIFs](https://img.shields.io/badge/Animation%20GIFs-1324-brightgreen?style=flat-square)](videos/)
[![Thumbnails](https://img.shields.io/badge/Thumbnails-1324-orange?style=flat-square)](images/)
[![Chinese Names](https://img.shields.io/badge/Chinese%20Names-1318%20%28100%25%29-red?style=flat-square)](data/name_zh.json)
[![Languages](https://img.shields.io/badge/Languages-10-green?style=flat-square)](#多语言说明)
[![APK](https://img.shields.io/badge/Android%20APK-34.9%20MB%20%C2%B7%20offline-purple?style=flat-square)](#-手机-app)
[![License](https://img.shields.io/badge/License-MIT%20%2B%20media%20terms-blue?style=flat-square)](LICENSE)

</div>

> **⚠️ 这是 [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) 的 Fork 增强版。**
> 原版**最初包含** `images/` 与 `videos/`，后因版权争议主动移除，并把 `exercises.json` 的 `image`/`gif_url` 置为 `null`。
> 本仓库保留移除前的完整媒体，并在其上做了中文化和一套手机 App。差异见 [DIFFERENCES.md](DIFFERENCES.md)。

---

## 📋 目录

- [快速开始](#-快速开始)
- [仓库里有什么](#-仓库里有什么)
- [手机 App](#-手机-app)
- [数据集 Schema](#-数据集-schema)
- [文件结构](#-文件结构)
- [构建与开发](#构建与开发)
- [统计数据](#-统计数据)
- [使用示例](#-使用示例)
- [中文动作名](#-中文动作名)
- [与原始项目的区别](#-与原始项目的区别)
- [License](#-license)

---

## 🚀 快速开始

**只想看数据？** 打开 [`data/exercises.json`](data/exercises.json) —— 一个 16.6 MB 的 JSON 数组，1324 条记录，无外部依赖。

**想在浏览器里翻动作？**

```bash
node serve.js          # 起在 8080
# 然后打开 http://localhost:8080/          → 手机版 App
#          http://localhost:8080/index.html → 桌面版浏览器
```

`serve.js` 是零依赖的静态服务器（只用 Node 内置模块）。根路径 `/` 指向 `app.html`（手机版），不是 `index.html`。

其实**不用服务器也能看**：直接双击 `index.html` 就行 —— 它把 1324 条数据内嵌在文件里（15.5 MB，所以加载略慢），只额外引用 `data/name_zh.js` 和 `images/`、`videos/`。

**想装到手机上？** 用 `npm run apk` 自己打一个 APK（34.9 MB，完全离线，约 1 分钟）。见 [手机 App](#-手机-app)。

---

## 📦 仓库里有什么

| 内容 | 位置 | 说明 |
|---|---|---|
| 数据集 | [`data/exercises.json`](data/exercises.json) | 1,324 条记录，16.6 MB，15 个字段 |
| 缩略图 | [`images/`](images/) | 1,324 张 180×180 JPG，8.5 MB |
| 动画 GIF | [`videos/`](videos/) | 1,324 个 180×180 GIF，122.8 MB |
| 中文动作名 | [`data/name_zh.json`](data/name_zh.json) | 1,318 条（去重后），100% 覆盖 |
| 动作模式标签 | [`data/patterns.json`](data/patterns.json) | 38 种模式 + 肌肉束细分，90 KB |
| 手机 App 源码 | [`app/`](app/) + [`app.html`](app.html) | 13 个 JS 模块 + 样式，首屏 390 KB |
| 桌面版浏览器 | [`index.html`](index.html) | 单文件、内嵌数据、中文界面 |
| 开发者工具 | [`setup.html`](setup.html) | 生成建表 SQL / API 代码 / LLM 提示词 |
| Android 工程 | [`android/`](android/) | Capacitor 壳，Gradle 8.2.1 |

> APK 是构建产物，**不在仓库里**。要装到手机上，按 [重新打 APK](#重新打-apk) 自己打一个。

> 媒体文件（`images/`、`videos/`）© [Gym visual](https://gymvisual.com/)，经授权以 180×180 分发 —— 见 [NOTICE.md](NOTICE.md)。

---

## 📱 手机 App

`app.html` 是一套完整的训练应用，四个 tab：**动作库 / 训练 / 打卡 / 我的**。

### 两种用法

| 方式 | 怎么用 | 离线 | 独立图标 |
|---|---|---|---|
| **APK** | `npm run apk` 打包后安装 | ✅ 全部 1324 个动作 + 视频都在包内 | ✅ |
| 局域网 | `node serve.js`，手机同 WiFi 打开 `http://<电脑IP>:8080/` | ❌ | ❌ |

局域网模式下没有 Service Worker（`http://` 不是安全上下文），所以不能离线、不能「添加到主屏幕」。装 APK 才能离线。

### APK 特点

- **完全离线** —— 1324 个动作 + 1324 段演示视频都打进包里，飞行模式也能用
- **体积优化** —— 动图从 GIF 转成 H.264 MP4，视频部分 122.78 MB → 17.49 MB（14.2%），整个 APK 34.92 MB
- **返回键正确** —— 详情页按返回是关详情，不会退出 App
- **要求** —— Android 5.1（API 22）以上，targetSdk 34

安装步骤（局域网下载 / 数据线 / 微信传）见 [HOW-TO-VIEW-ON-PHONE.md](HOW-TO-VIEW-ON-PHONE.md)。

### 打卡功能

「打卡」tab 记录每天练了哪套计划的哪个训练日：

- **训练日页底栏** —— 进入任一天，底部常驻「✓ 完成今天训练」；点完变「今天已打卡 · 撤销」。打卡后 `lastDayIndex` 自动进到下一个训练日。
- **月历** —— 固定 6 行 42 格（月首月尾用相邻月份淡显填充），翻月时下方内容不跳。格宽 `minmax(0, 1fr)`，任何屏宽都是正方形。
- **补登** —— 点过去的日期可查看当天记录或按当前训练日补登；未来日期不可点。
- **统计** —— 连续天数 / 本月次数 / 累计次数三格；「我的」页有「已连续打卡 N 天 · 累计 M 次」摘要行，点了跳打卡页。
- **存储** —— `localStorage` 的 `fitguide.v1.checkins`，日期键用**本地时区**的 `YYYY-MM-DD`（不走 `toISOString`，避免 UTC+8 下 00:00 记成前一天）。**卸载或清数据会丢。**

设计细节见 [`docs/superpowers/specs/2026-12-23-daily-checkin-design.md`](docs/superpowers/specs/2026-12-23-daily-checkin-design.md)。

### 内置训练模板（`app/splits.js`）

| 模板 | 训练日 |
|---|---|
| 三分化 · 推 / 拉 / 腿 | 推日 · 拉日 · 腿日 |
| 四分化 · 胸 / 背 / 腿 / 肩臂 | 胸日 · 背日 · 腿日 · 肩臂日 |
| 五分化 · 胸 / 背 / 腿 / 肩 / 臂 | 胸日 · 背日 · 腿日 · 肩日 · 手臂日 |
| 上下肢分化 | 上肢 · 下肢 + 核心 |
| 全身训练 | 全身 |

也可以自建计划。

---

## 🗂 数据集 Schema

`data/exercises.json` 是数组，每条记录 15 个字段。JSON Schema（Draft 2020-12）见 [`data/exercises.schema.json`](data/exercises.schema.json)。

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `string` | 唯一 ID，4 位数字（如 `"0001"`） |
| `name` | `string` | 英文动作名（如 `"3/4 sit-up"`） |
| `category` | `string` | 身体部位分类，10 种（与 `body_part` 在全部 1324 条里**完全相同**） |
| `body_part` | `string` | 目标身体部位 |
| `equipment` | `string` | 所需器械，28 种 |
| `target` | `string` | 主要目标肌肉，19 种 |
| `muscle_group` | `string` | 主要协同肌群 |
| `secondary_muscles` | `array[string]` | 其他参与肌肉 |
| `instructions` | `object` | 10 语种**整段**说明，键为 ISO 639-1 |
| `instruction_steps` | `object` | 10 语种**分步**数组，App 详情页用这个 |
| `media_id` | `string` | 原始媒体引用 ID |
| `image` | `string` | 缩略图路径，如 `images/0001-xxx.jpg` |
| `gif_url` | `string` | 动画 GIF 路径，如 `videos/0001-xxx.gif` |
| `attribution` | `string` | 媒体版权声明 |
| `created_at` | `string` | ISO 8601 时间戳 |

<details>
<summary><b>多语言说明</b>（点开看 10 个语种）</summary>

| 代码 | 语言 |
|---|---|
| `en` | 🇬🇧 English |
| `es` | 🇪🇸 Español |
| `it` | 🇮🇹 Italiano |
| `tr` | 🇹🇷 Türkçe |
| `ru` | 🇷🇺 Русский |
| `zh` | 🇨🇳 中文 |
| `hi` | 🇮🇳 हिन्दी |
| `pl` | 🇵🇱 Polski |
| `ko` | 🇰🇷 한국어 |
| `fr` | 🇫🇷 Français |

</details>

---

## 📂 文件结构

```
exercises-dataset-zh/
├── data/
│   ├── exercises.json           # 完整数据集，1324 条，16.6 MB
│   ├── exercises.schema.json    # JSON Schema (2020-12)
│   ├── name_zh.json             # 中文动作名映射（1318 条）
│   ├── name_zh.js               # 同上，浏览器可直接 <script> 引入
│   └── patterns.json            # 动作模式 + 肌肉束标签（build_patterns.js 生成）
│
├── images/                      # 1324 × 180×180 JPG 缩略图   (© Gym visual)
├── videos/                      # 1324 × 180×180 动画 GIF     (© Gym visual)
│
├── app/                         # 手机版 App 的 13 个模块
│   ├── data.js                  #   精简索引，196 KB（首屏要下的）
│   ├── patterns.js              #   模式 / 肌群 / 拉伸标记，58 KB
│   ├── query.js                 #   检索 / 筛选 / 替代推荐
│   ├── splits.js                #   5 套训练拆分模板 + 自建计划
│   ├── store.js                 #   localStorage 封装
│   ├── ui.js                    #   卡片 / 弹层 / 返回栈
│   ├── library.js               #   动作库页
│   ├── train.js                 #   训练页
│   ├── plan.js                  #   训练日页
│   ├── checkin.js               #   打卡页 + 月历
│   ├── me.js                    #   我的页
│   ├── app.js                   #   入口装配
│   ├── style.css                #   样式，29 KB
│   └── detail/                  #   1324 个详情 JSON，点开才加载（共 5.4 MB，平均 4.2 KB）
│
├── app.html                     # 手机版入口（PWA / APK 共用）
├── index.html                   # 桌面版动作库浏览器（单文件，内嵌数据）
├── setup.html                   # 开发者设置向导（建表 SQL / API 代码 / LLM 提示词）
├── manifest.webmanifest         # PWA 清单
├── sw.js                        # Service Worker（离线壳）
│
├── android/                     # Capacitor Android 工程（Gradle 8.2.1）
├── capacitor.config.json        # Capacitor 配置
│
├── build_zh.js                  # 生成 data/name_zh.json（读 all_names.txt）
├── build_patterns.js            # 生成 data/patterns.json + app/patterns.js
├── build_app_data.js            # 生成 app/data.js + app/detail/*.json
├── build_icons.js               # 生成 PWA 图标 icons/*.png
├── build_mobile_icons.js        # 生成 Android 各密度图标 + 启动图
├── build_mobile_media.js        # GIF → MP4 批量转码（需要 ffmpeg）
├── build_mobile_web.js          # 组装 APK 用的 Web 资源到 _build/web
├── serve.js                     # 零依赖局域网服务器
│
├── check_zh.js                  # 中文名覆盖率自检
├── check_patterns.js            # patterns 自检
├── all_names.txt                # 1324 个英文动作名（build_zh.js 的输入）
│
├── icons/                       # PWA 图标
├── docs/                        # 设计文档
├── HOW-TO-VIEW-ON-PHONE.md      # 手机上查看 / 安装说明
├── PLAN-mobile-app.md           # 手机版改造方案（含完工回填）
├── DIFFERENCES.md               # 与原始项目的详细差异
├── NOTICE.md                    # 媒体版权归属
├── LICENSE
└── README.md
```

> `_build/`（打包中间产物）、`android/app/build/`、`android/.gradle/`、`node_modules/`、`*.apk`
> 都是本地生成物，已写进 `.gitignore`，不进仓库。

---

## 构建与开发

### 环境要求

| 用途 | 需要 |
|---|---|
| 看数据 / 跑服务器 | Node.js（`serve.js` 零依赖） |
| 重新生成数据产物 | Node.js |
| 打包 APK | Node.js 18+、JDK 17、Android SDK（minSdk 22 / targetSdk 34） |
| GIF → MP4 转码 | ffmpeg（或用 `FFMPEG_PATH` 指定路径） |

开发时的实际版本：Node v24.14.0、JDK 17.0.6、Gradle 8.2.1、Capacitor 6.2.4。

### 数据产物（改数据后要跑）

```bash
node build_patterns.js    # data/patterns.json + app/patterns.js
node build_app_data.js    # app/data.js + app/detail/*.json
```

`build_app_data.js` 会先删掉 `app/detail/` 再重建 1324 个文件。首屏只加载 `app/data.js`（196 KB），点开某个动作才 fetch 对应的 `detail/<id>.json`。

### 重新打 APK

**一条命令**（首次先 `npm install`）：

```bash
npm run apk
```

它依次做：`build:all`（GIF→MP4 增量转码 + 组装 `_build/web`）→ `cap:sync` →
`apk:compile`（gradlew assembleDebug）→ 拷产物到根目录 `fitguide.apk` 并打印 SHA256。

分步执行时对应 `npm run build:all` / `npm run cap:sync` / `npm run apk:compile` / `node build_mobile_apk.js`。

首次跑需要配好 `JAVA_HOME`（JDK 17）和 `ANDROID_HOME`（Android SDK）。
如果 Gradle 下载依赖要走 HTTP 代理，把 `systemProp.http.proxyHost` 等写进
`%USERPROFILE%\.gradle\gradle.properties`（用户级），**不要**写进仓库里的
`android/gradle.properties`。

`package.json` 里有对应的快捷脚本：

```bash
npm run build:all    # = build_mobile_media.js && build_mobile_web.js
npm run cap:sync
npm run apk
```

> **注意**：`build_mobile_web.js` 会**改写** `app/app.js` 里的 `registerSW()` 调用，插入 `isNativeShell()` 判断（壳里跳过 Service Worker）。这个注入发生在构建期，源文件 `app/app.js` 里没有。要改这段逻辑得改 `build_mobile_web.js:102-116`，不是改源文件。

### 自检脚本

```bash
node check_zh.js          # 中文名覆盖：应输出「未翻译词条 0 个」
node check_patterns.js    # 模式标签分布：应输出 1324 条全部有模式
```

---

## 📊 统计数据

| 指标 | 数量 |
|---|---|
| 总动作数 | **1,324** |
| 不重复英文动作名 | 1,318（6 组同名） |
| 中文动作名翻译 | **1,318**（100% 覆盖） |
| 动画 GIF | **1,324**（122.8 MB） |
| 缩略图 | **1,324**（8.5 MB） |
| 说明语言数 | **10** |
| 不同目标肌肉 (`target`) | 19 |
| 不同器械 | 28 |
| 动作模式 | 38 |

### 按身体部位分类

| 部位 | 数量 | | 部位 | 数量 |
|---|---:|---|---|---:|
| 上臂 upper arms | 292 | | 肩部 shoulders | 143 |
| 大腿 upper legs | 227 | | 小腿 lower legs | 59 |
| 背部 back | 203 | | 前臂 lower arms | 37 |
| 腰部 waist | 169 | | 有氧 cardio | 29 |
| 胸部 chest | 163 | | 颈部 neck | 2 |

### 按器械分类（28 种，列出前 12）

| 器械 | 数量 | | 器械 | 数量 |
|---|---:|---|---|---:|
| body weight 自重 | 325 | | stability ball | 28 |
| dumbbell 哑铃 | 294 | | ez barbell 曲杠 | 23 |
| cable 绳索 | 157 | | assisted 助力 | 15 |
| barbell 杠铃 | 154 | | sled machine | 15 |
| leverage machine 杠杆机 | 81 | | medicine ball | 13 |
| band 弹力带 | 54 | | rope 绳 | 10 |
| smith machine 史密斯机 | 48 | | 其余 16 种合计 | 68 |
| kettlebell 壶铃 | 41 | | | |
| weighted 负重 | 36 | | | |

---

## 🚀 使用示例

### Python — 加载与筛选

```python
import json

with open("data/exercises.json", encoding="utf-8") as f:
    exercises = json.load(f)

print(f"总动作数: {len(exercises)}")                    # 1324

chest = [ex for ex in exercises if ex["category"] == "chest"]
print(f"胸部动作: {len(chest)}")                        # 163

bodyweight = [ex for ex in exercises if ex["equipment"] == "body weight"]
print(f"自重动作: {len(bodyweight)}")                   # 325

# 多语言说明
ex = exercises[0]
print(ex["name"])                        # 3/4 sit-up
print(ex["instructions"]["zh"][:30])     # 平躺，膝盖弯曲，双脚平放在地上。
print(ex["instruction_steps"]["zh"])     # ['平躺…', '将双手放在脑后…', …]
```

### JavaScript / Node.js

```js
const exercises = require("./data/exercises.json");

const byCategory = exercises.reduce((acc, ex) => {
  (acc[ex.category] ??= []).push(ex);
  return acc;
}, {});
for (const [cat, list] of Object.entries(byCategory)) {
  console.log(`${cat.padEnd(14)} ${list.length}`);
}

// 按器械找替代动作
const alternatives = exercises.filter(
  (ex) => ex.target === "pectorals" && ex.equipment === "dumbbell"
);
```

### 中文动作名

```js
const nameZh = require("./data/name_zh.json");
nameZh["barbell bench press"];   // "杠铃 卧推"
```

浏览器里（`index.html` 就是这么用的）：

```html
<script src="data/name_zh.js"></script>
<script>
  window.NAME_ZH["barbell bench press"];   // "杠铃 卧推"
</script>
```

---

## 🀄 中文动作名

### 生成方式

`build_zh.js` 读 `all_names.txt`（1324 个英文名），用**术语组合**翻译，输出 `data/name_zh.json` 和 `data/name_zh.js`：

```bash
node build_zh.js
```

翻译策略：

- **固定词组直译** —— `barbell` → 杠铃，`dumbbell` → 哑铃，`bench press` → 卧推
- **身体部位** —— `biceps` → 肱二头肌，`triceps` → 肱三头肌，`pectoralis` → 胸肌
- **动作类型** —— `curl` → 弯举，`raise` → 抬举/平举，`fly` → 飞鸟，`squat` → 深蹲
- **方向姿态** —— `incline` → 上斜，`decline` → 下斜，`seated` → 坐姿，`lying` → 仰卧
- **复合名称** —— 按中文语序重新组合

### 覆盖率

1324 条记录对应 1318 个不重复英文名（6 组同名），全部 1318 个都有中文翻译。`node check_zh.js` 会验证这一点。

> 译名由术语表机械组合生成，通顺度不如人工。发现不准确欢迎提 PR。

---

## 🆚 与原始项目的区别

| 项目 | 原始仓库 | 本仓库 |
|---|---|---|
| `images/` | ⚠️ 曾包含，后因版权争议移除 | ✅ 保留，1,324 张 |
| `videos/` | ⚠️ 曾包含，后因版权争议移除 | ✅ 保留，1,324 个 |
| `image` / `gif_url` 字段 | ⚠️ 已置 `null` | ✅ 保留原始路径 |
| `index.html` | 英文界面 | ✅ 重构为中文界面 |
| `setup.html` | 英文开发者工具 | ✅ 重构为中文界面 |
| 中文动作名 | ❌ | ✅ 1,318 条，100% 覆盖 |
| `data/patterns.json` | ❌ | ✅ 38 种动作模式 + 肌肉束标签 |
| 手机 App（`app/` + `app.html`） | ❌ | ✅ 动作库 / 训练 / 打卡 / 我的 |
| Android APK | ❌ | ✅ 完全离线，34.9 MB |
| 原始 `exercises.json` 记录 | ✅ 1,324 条 | ✅ 1,324 条，内容未改 |

`index.html` 相对原版只改动了 4 处：`sled 45в°` 的 `в°` 笔误改成 `°`（西里尔字母误入）。数据一条没增删。

详细差异见 [DIFFERENCES.md](DIFFERENCES.md)。

---

## 📄 License

- **代码、工具、数据集结构、说明文字** —— [MIT License](LICENSE)
- **动作媒体（图片 & GIF）© [Gym visual](https://gymvisual.com/)** —— 经授权以 180×180 在此分发，详见 [NOTICE.md](NOTICE.md)。请保留 `© Gym visual — https://gymvisual.com/` 的版权声明。二次使用受 [Gym visual 条款](https://gymvisual.com/content/3-terms-and-conditions-of-use) 约束，复用前请自行取得授权。
- **中文动作名翻译**（`name_zh.json` / `name_zh.js`）—— 本项目新增，同样 MIT。
- 本仓库**不主张**对底层动作内容或媒体的所有权。

---

## 🙏 致谢

- **原始数据集** —— [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)
- **数据来源** —— ExerciseDB v1 by AscendAPI
- **动作媒体** —— © [Gym visual](https://gymvisual.com/)
