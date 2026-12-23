# 手机训练 App 改造方案

> 目标：把现有的静态动作库，改造成手机上可安装、以「今天练什么」为入口的训练 App。
> 状态：**已完工**。PWA 与 Android APK 均已交付，安装包在根目录 `fitguide.apk`。

---

## 0. 完工回填：方案与实际实现的差异

这份文档是最初的设计稿，实施过程中有几处偏离。**以本节为准**，正文保留原始设计意图供追溯。

| 项目 | 方案原文 | 实际实现 |
|---|---|---|
| 入口文件 | `index.html` 改造成 App 壳 | 新建 `app.html` 作入口，`index.html` 保留为「数据集展示页」（仅随数据修了 4 处 `в°` 乱码） |
| 样式文件 | `app/app.css` | **`app/style.css`**（29.4 KB） |
| 拉伸模块 | `app/stretch.js` | **不存在**。改用构建期生成的 `app/patterns.js`（动作模式 + 肌群细分 + 拉伸标记） |
| 拉伸识别 | 新建 `is_stretch` 字段 | `Q.isStretch(e)`：优先看 `e.pattern === 'stretch'`，回退匹配名称正则。共 **74** 个拉伸动作（方案里估的是 57） |
| 首屏体积 | 16.3 MB → 约 250 KB | `index.html` **15.53 MB** → `app.html` + 14 个壳文件共 **390.2 KB** |
| APK 媒体策略 | 不打包，运行时联网加载 + 缓存 | **全部打包**：1324 个 GIF 转成 H.264 MP4（122.78 MB → 17.49 MB）后直接进 APK，实现完全离线 |
| 训练记录 | 首版不做 | 首版就做了：`app/checkin.js` 打卡 + 月历 + 连续天数，数据存 `localStorage` |
| 器械替代推荐 | 同 target 不同器械 | 已实现，`Q.alternatives()`，详情页底部「换一个器械」 |
| 分发 | 未定 | debug 签名 APK，`com.devillmy.fitguide`，minSdk 22 / targetSdk 34 |

---

## 1. 已确认的决策

| 决策项 | 结论 |
|---|---|
| 训练拆分 | 内置 5 套模板（3/4/5 分化 + 上下肢 + 全身）+ 可自定义，详见 §3.4。**已实现**：`ppl` / `split4` / `split5` / `ul` / `fb` |
| 首屏 | 今日训练优先：选拆分 → 选训练日 → 看该日肌群与可选动作 |
| 等器械痛点 | 同目标肌肉 + 不同器械的替代推荐 |
| 训练记录 | 原计划**首版不做**。**实际首版就做了打卡**（日期点亮 / 月历 / 连续天数 / 补登），逐组重量·次数仍未做 |
| 拉伸 | 原计划用现有 57 个打标 + 补齐缺口。**实际只打标不补写**，识别到 74 个拉伸动作；缺拉伸的 target 由 UI 容忍候选为空 |
| 交付 | PWA 先行，验证后打包 APK —— **两条都已交付** |
| 离线 | 原计划「动图按需加载并缓存」。**实际改为完全离线**：GIF→MP4（122.78 MB → 17.49 MB）后全部打进 APK |
| 肌肉群粒度 | 大类入口（胸/背/肩/腿/手臂/核心）+ 展开细分 target |
| 训练日模型 | 训练日 = 一组肌群集合，动作当场现选 |
| 数据存储 | 浏览器本地存储（localStorage / IndexedDB） |
| APK 工具链 | 原计划 PWA 验证后再装 —— **已装**：Android SDK（build-tools 34.0.0）+ Gradle 8.2.1 + Capacitor 6.2.4 |
| 拉伸时机 | 训练页底部「放松拉伸」区，按当天肌群自动推荐 |

---

## 2. 数据事实（已核验，约束方案）

> 本节数字是**改造前**对原始数据的普查，保留作为设计依据。动作总数、`body_part`
> 10 类、`target` 19 个、器械 28 种 —— 这几项都已复核无误。
> 但「拉伸 57 个」这个数是**当时估错的**：按名称正则实测是 **67 个**，
> 后来按 `pattern` 字段重算是 **74 个**（多出的 7 个是名称不含 stretch 但属于拉伸的动作）。
> 因此 §3.7 的「补 5 个缺口 target」也没有按原计划执行，见 §3.7 的说明。

- 动作总数 **1,324**；`body_part` 仅 10 类；`target` 共 **19** 个精细肌肉
- 器械 **28** 种；**平均每个 target 有 9.5 种器械变体** → 替代推荐数据充足
- 器械变体最少的 target：levator scapulae(1)、abductors(3)、adductors(4)、serratus anterior(4)
  → 这 4 个肌肉的「换动作」候选很少，UI 需容忍候选为空
- 拉伸类动作（名称匹配 stretch/mobility/flexib）实测 **67 个**，按 target 分布：
  glutes 15、calves 9、lats 9、hamstrings 8、quads 5、pectorals 5、abs 3、triceps 3、
  spine 3、adductors 2、levator scapulae 2、delts 1、forearms 1、upper back 1
  - 设计稿当时写的是「57 个」，且分布也不准（glutes 记成 11、abs 记成 1、hamstrings 记成 6…）。
    以上是复核后的真实值，合计 67。
- **完全缺少拉伸动作的 target（5 个）**：`biceps`、`traps`、`serratus anterior`、`abductors`、`cardiovascular system`
- `body_part` 分布：upper arms 292、upper legs 227、back 203、waist 169、chest 163、shoulders 143、lower legs 59、lower arms 37、cardio 29、neck 2

---

## 3. 架构

### 3.1 现状问题

改造前 `index.html` **15.53 MB**，因为 1,324 条动作的完整 10 语言说明全部内联在文件里（`index.html:987`）。
手机上首屏要下载并解析 15 MB，这是体验最大瓶颈，必须先拆。

> 完工后：`index.html` 结构完全没动，仍是 1,682 行 / 15.53 MB 的自包含展示页，
> App 走新建的 `app.html`，首屏降到 **390 KB**。唯一改动是跟着 `exercises.json` 一起
> 修了那 4 处 `sled 45в° ...` 的乱码（`в°` → `°`），全文只少 4 个字节，记录数和
> `"zh"` / `instruction_steps` 出现次数前后完全一致。

### 3.2 目标结构

```
exercises-dataset-zh/
├── app.html                # 训练 App 主入口（壳）
├── index.html              # 数据集展示页，保留（仅修 4 处 в° 乱码）
├── manifest.webmanifest    # PWA 清单
├── sw.js                   # Service Worker
├── icons/                  # 192/512/maskable 图标
├── app/
│   ├── data.js             # 精简索引：数组元组，8 字段（196 KB）  ← 首屏
│   ├── patterns.js         # 动作模式 + 肌群细分 + 拉伸标记（58 KB）← 首屏
│   ├── query.js            # 检索、筛选、替代推荐、isStretch（13 KB）← 首屏
│   ├── splits.js           # 内置 5 套模板 + 用户自建计划（8 KB）   ← 首屏
│   ├── store.js            # 本地存储封装（3 KB）                  ← 首屏
│   ├── ui.js               # 卡片、弹层、返回栈（16 KB）           ← 首屏
│   ├── library.js          # 动作库页（7 KB）                      ← 首屏
│   ├── train.js            # 训练页（16 KB）                       ← 首屏
│   ├── plan.js             # 训练日页（17 KB）                     ← 首屏
│   ├── checkin.js          # 打卡页 + 月历（15 KB）                ← 首屏
│   ├── me.js               # 我的页（5 KB）                        ← 首屏
│   ├── app.js              # 入口装配：tab 切换、原生壳判定（2 KB）← 首屏
│   ├── style.css           # 样式，沿用原设计 token（29 KB）        ← 首屏
│   └── detail/             # 1324 个动作的完整说明 JSON，按需加载（fetch）
├── data/
│   └── exercises.json      # 原数据保留（构建 app/detail/*.json 的源）
└── images/ videos/         # 媒体保持不变（APK 里换成 mp4，见 §3.10）
```

**关键拆分**：首屏只加载 `data.js` 等 14 个壳文件（共 390.2 KB）；点开某动作详情时才 `fetch('app/detail/<id>.json')`。
首屏体积 **15.53 MB → 390 KB**。

### 3.3 页面与流程

```
首页（今日训练）
  ├─ 当前拆分卡片：三分化 / 四分化 / 自定义
  ├─ 训练日选择：Day1 推 / Day2 拉 / Day3 腿 …
  └─ 进入训练日
        ↓
训练日页
  ├─ 今日肌群（大类 chips）：胸 · 肩 · 三头
  │    └─ 点大类展开细分 target（pecs / delts / triceps）
  ├─ 每个肌群下的动作列表
  │    ├─ 卡片显示缩略图 + 中文名 + 器械标签
  │    └─ 「换一个」按钮 → 同 target 不同器械候选
  ├─ 动作详情：动图（按需加载）+ 分步说明 + 目标/协同肌肉
  └─ 底部「放松拉伸」区：按今日肌群自动列出拉伸动作 + 建议时长
```

### 3.4 内置拆分模板（5 套）

每个训练日 = 一组肌群。**肌群项可以是大类（如 `chest`），也可以是细分 target（如 `triceps`）**，
这样推日能精确到"三头"而不会把二头也带进来。动作量已按现有数据核验，最少的训练日也有 145 个动作可选。

**① 三分化 · 推 / 拉 / 腿（PPL）** — 最主流，适合每周 3-6 练

| 训练日 | 肌群 | 可选动作数 |
|---|---|---|
| Day 1 推（胸 · 肩 · 三头） | `chest`, `shoulder`, `triceps` | 449 |
| Day 2 拉（背 · 二头） | `back`, `biceps`, `forearms` | 391 |
| Day 3 腿 + 核心 | `legs`, `core` | 455 |

**② 四分化 · 胸 / 背 / 腿 / 肩**

| 训练日 | 肌群 | 可选动作数 |
|---|---|---|
| Day 1 胸 | `chest` | 163 |
| Day 2 背 | `back` | 203 |
| Day 3 腿 | `legs` | 286 |
| Day 4 肩 + 手臂 | `shoulder`, `arms` | 474 |

**③ 五分化 · 胸 / 背 / 腿 / 肩 / 手臂** — 高频健身房练法

| 训练日 | 肌群 | 可选动作数 |
|---|---|---|
| Day 1 胸 | `chest` | 163 |
| Day 2 背 | `back` | 203 |
| Day 3 腿 | `legs` | 286 |
| Day 4 肩 | `shoulder` | 145 |
| Day 5 手臂 | `arms` | 329 |

**④ 上下肢分化（Upper / Lower）** — 每周 4 练最省时

| 训练日 | 肌群 | 可选动作数 |
|---|---|---|
| Day 1 上肢 | `chest`, `back`, `shoulder`, `arms` | 840 |
| Day 2 下肢 + 核心 | `legs`, `core` | 455 |

**⑤ 全身（Full Body）** — 每周 2-3 练的入门方案

| 训练日 | 肌群 | 可选动作数 |
|---|---|---|
| Day 1 全身 | `chest`, `back`, `legs`, `shoulder`, `core` | 966 |

> 说明：`cardio`（29 个）不进任何模板的固定训练日，但作为可选项出现在肌群选择里。
> 用户可在任一模板基础上增删训练日、增删肌群，改动存为 `customSplits`。
>
> **表里的数字口径**：按 §3.5 的 target 映射取并集，**含拉伸动作**。已逐项复核，
> 除全身日外全部与实测一致 —— 全身日原稿写的 786 是错的，实际 **966**
> （`chest 163 + back 203 + legs 286 + shoulder 145 + core 169`，五类两两无重叠，
> 相加即并集）。若排除拉伸动作，全身日是 896。

### 3.5 肌群大类映射

`大类 → target[]` 的映射表（新建，非现有数据，已按真实动作数核验）：

| 大类 | 包含 target | 动作数 |
|---|---|---|
| 胸 chest | pectorals, serratus anterior | 163 |
| 背 back | lats, upper back, spine, traps | 203 |
| 肩 shoulder | delts, levator scapulae | 145 |
| 腿 legs | quads, hamstrings, glutes, calves, adductors, abductors | 286 |
| 手臂 arms | biceps, triceps, forearms | 329 |
| 核心 core | abs | 169 |
| 有氧 cardio | cardiovascular system | 29 |

细分展开示例：点「胸」→ 胸大肌(163) / 前锯肌(见 chest 子集)；点「手臂」→ 二头(151) · 三头(141) · 前臂(37)。

> **已实现**，就在 `app/query.js` 的 `GROUPS` 常量里，与本表逐行一致。另生成
> `TARGET_GROUP` 反向索引（target → 大类）；`traps` 同时在背与肩的列表里，
> 取先声明者 → 归「背部」。

### 3.6 替代推荐规则

同 `target` 且 `equipment` 不同 → 候选。排序：body weight → dumbbell → cable → 其他。
候选为空时（如 levator scapulae 仅 1 种器械）退化为同 `muscle_group` 的相近动作，并提示"该肌肉可选动作较少"。

> **已实现**：`Q.alternatives(id, limit)` 返回 `{ items, degraded }`。实际行为比原稿简单一点：
> 同 `target` 的候选**不排除同器械**（同一台器械换个握法也算一个选择），按
> `rankEquip()` 排序（自重 → 哑铃 → 绳索 → 其他），同名再按字母序。
> 候选为空才退化到同 `group`，此时 `degraded = true`，UI 显示提示语。
> 拉伸动作一律排除。

### 3.7 拉伸补齐

1. 给现有拉伸动作打 pattern = `stretch`（实际识别到 **74 个**，方案里估的是 57）
2. 为缺失的 5 个 target 补拉伸条目（biceps、traps、serratus anterior、abductors 各补 1-2 条；cardio 不补，改为"有氧后全身放松"）—— **未执行**，见下方说明
3. 每条补 `duration_sec`（建议保持时长）
4. 存为 `app/patterns.js`（构建期由 `build_patterns.js` 生成），不修改原始 `exercises.json`
5. **补的内容与原有内容一视同仁，不标注来源、不区分样式**

> 完工后：只做了第 1 项和第 4 项 —— 拉伸靠 `pattern` 字段标记，**没有**补写额外条目，
> 也没有 `duration_sec`（时长由 UI 给建议值）。
>
> 为什么第 2 项没做：用 `pattern` 口径复核后，缺拉伸的 target 确实是 5 个
> （`abductors` / `biceps` / `cardiovascular system` / `serratus anterior` / `traps`），
> 但这几块肌肉各自的全部动作数本来就少（levator scapulae 只有 2 个、还全是拉伸），
> 造几条"biceps 拉伸"塞进数据集会污染原始数据、也没法验证动作质量。
> 改成了运行时兜底：`train.js` 的 `renderStretch` 在当天某块肌肉没有拉伸时，
> 自动用**同一大类下**其它 target 的拉伸补齐（详见 §4 第二期的补充说明）。
> 所以**没有往数据集里塞人造拉伸条目**。
>
> `exercises.json` 不是完全零改动 —— 只修了一处编码错误：4 条 `sled 45в° ...`
> 的 `в°` 改成 `°`（U+00B0）。这不是新增内容，是修原数据里的乱码。

### 3.8 本地存储结构

实际实现（`app/store.js`，单一 key `fitguide.v1`）：

```js
{
  version: 1,
  activeSplit: 'ppl',      // ppl | split4 | split5 | ul | fb（自定义用其 id）
  lastDayIndex: 0,         // 上次练到第几天；打卡后自动 +1（取模训练日数）
  favorites: [],           // 收藏的动作 id
  picks: {},               // 训练日已选动作：{ 'ppl:0': ['0001', ...] }
  customSplits: [],        // 用户自建计划，结构见 splits.js
  checkins: {}             // 打卡：键是本地时区 YYYY-MM-DD，值见下
}
```

`checkins` 的一天是（`checkin.js:83` `recordFor`）：

```js
{
  splitId: 'ppl',
  splitName: '三分化 · 推 / 拉 / 腿',
  dayIndex: 0,
  dayName: '推日',
  ids: ['0001', '0032']     // 当天的 picks 副本（必须 slice，否则改 picks 会连带改历史）
}
```

日期键用本地时区拼 `YYYY-MM-DD`，**不走 `toISOString`** —— 否则 UTC+8 的 00:00–08:00
会被记成前一天。

与原设计稿的差异（四处）：

| 项目 | 原稿 | 实际 |
|---|---|---|
| `activeSplit` 取值 | `ppl` / `ppl4` / `ppl5` / `ul` / `fb` / `custom` | `ppl` / `split4` / `split5` / `ul` / `fb`，自定义直接用其 id（无 `custom` 这个字面量） |
| `picks` | 稿里没有 | **新增**：记录每个训练日当场选了什么动作，键是 `splitId:dayIndex` |
| `checkins` | 稿里没有 | **新增**：打卡记录，键是本地时区的 `YYYY-MM-DD` |
| `logs` | 稿里有（二版） | **未实现** —— 逐组重量/次数仍待做 |

> `lastDayIndex` 是实现了的：`checkin.js:176` 打卡时 `Store.set('lastDayIndex', next)`，
> `next = (dayIndex + 1) % split.days.length`；`train.js:93` 用它高亮「当前训练日」。
>
> 另注：`DEFAULTS` 是模块级唯一对象，`read()` 必须深拷贝它（`store.js` 的 `cloneDefault`），
> 否则写出去的是默认值本身的引用，改动会"记住"但永远不落盘。

### 3.9 PWA 要点

- `manifest.webmanifest`：`display: standalone`、`theme_color #ff4f00`、`background_color #f4f4f5`、192/512 + maskable 图标
- `sw.js` 三种策略（`VERSION = 'v9'`，两个缓存桶 `shell-v9` / `media-v9`）：
  - **壳与 `app/*`、`data.js`、`app/detail/*.json`：network-first** —— 联网时永远拿最新，
    失败才回退缓存。原稿写的是 cache-first，实际反过来做了，理由是开发期改代码能立刻生效、
    不至于被旧缓存卡住；代价是离线首次打开必须已经联网加载过。
  - `images/`、`videos/`：**stale-while-revalidate**，先给缓存再后台更新，只缓存用户真看过的
  - 版本号变更时 `activate` 会删掉 `shell-v9` / `media-v9` 以外的所有旧缓存
- 安全区适配：`env(safe-area-inset-bottom)`，避免 iPhone 底部弹层被小白条遮挡
- **返回键/侧滑返回**：打开弹层/抽屉时 `history.pushState`，`popstate` 时关闭 —— 已实现
  （`app/ui.js:218` `pushLayer` / `:246` `onPop` / `:232` `closeAll`；Android 上另配了
  `OnBackPressedCallback`）

  ```java
  // android/app/src/main/java/com/devillmy/fitguide/MainActivity.java:31-43
  getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
      @Override public void handleOnBackPressed() {
          WebView webView = getBridge() != null ? getBridge().getWebView() : null;
          if (webView != null && webView.canGoBack()) {
              webView.goBack();          // 退一层，popstate 让 ui.js 关掉弹层
          } else {
              setEnabled(false);         // 首屏再按才真正退出
              getOnBackPressedDispatcher().onBackPressed();
          }
      }
  });
  ```

  注意用的是 `webView.goBack()`（不是 `history.back()`）—— `goBack()` 同样会触发
  `popstate`，但走的是 WebView 自己的历史栈，与 `pushState` 推入的层一一对应。

> 完工后：**APK（原生壳）里不注册 Service Worker** —— 静态资源已在包内，注册 SW 只会
> 重复占空间。
>
> 这段判定**不在源文件里**，是 `build_mobile_web.js:102-116` 在打包时注入的：
> 先往 `_build/web/app/app.js` 的 `boot()` 前插入
>
> ```js
> function isNativeShell() {
>   return /^(capacitor|file):$/.test(location.protocol) || !!window.Capacitor;
> }
> ```
>
> 再把 `registerSW();` 换成 `if (!isNativeShell()) registerSW();`。所以 `app/app.js`
> （1919 字节，无 Capacitor 字样）与 `_build/web/app/app.js`（2142 字节，有）**故意不一样**，
> 改这一块要改构建脚本而不是源文件。
>
> 实测：`capacitor.config.json` 里 `androidScheme = "https"`，WebView 实际地址是
> `https://localhost`，所以协议那半条匹配不上，真正生效的是 `|| !!window.Capacitor`
> —— Capacitor 6 会在文档开始前注入 `native-bridge.js`，其中无条件执行
> `win.Capacitor = cap`（`node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/JSExport.java:137`、
> `Bridge.java:264` 的 `WebViewCompat.addDocumentStartJavaScript`），所以它一定存在。

### 3.10 APK 阶段（PWA 验证后）

- `npm i -D @capacitor/cli @capacitor/core @capacitor/android`
- `npx cap add android` → `npx cap sync` → Android Studio 或 `gradlew assembleDebug`
- **媒体全部打包**：GIF 先转 H.264 MP4（122.78 MB → 17.49 MB），再连缩略图一起塞进 APK，
  安装包最终 **34.92 MB**，实现完全离线
- 前置依赖：需安装 Android SDK（platform-tools、build-tools、platform 34+）与 JDK 17
- 三个构建脚本（都在项目根目录）：
  - `build_mobile_media.js` — GIF → MP4（ffmpeg，`-crf 20 -preset slow`，`-an` 无音轨）
  - `build_mobile_web.js` — 把 `app.html` + `app/*` + `app/detail/*` + `images/` + `videos/*.mp4`
    拼成 `_build/web/`（3993 个文件，33.93 MB），并把 `gif_url` 全部改写成 `.mp4`
  - `build_mobile_icons.js` — 生成 Android 各密度启动图标
- 打完包：`npx cap sync android` → `cd android && .\gradlew.bat assembleDebug`
  → 产物 `android/app/build/outputs/apk/debug/app-debug.apk`，复制到根目录改名 `fitguide.apk`

> 完整安装与排错步骤见 `HOW-TO-VIEW-ON-PHONE.md`。

---

## 4. 实施顺序

### 第一期：可安装 + 能看（PWA 骨架）
1. 拆出 `app/data.js` 精简索引，新建 `app.html` 作入口（首屏 390 KB）
2. `manifest.webmanifest` + 图标 + `sw.js`
3. 安全区适配 + `popstate` 返回键处理
4. 局域网起静态服务器验证；手机"添加到主屏幕"

**验收**：手机主屏出现图标，全屏打开，首屏 3 秒内可交互，返回键不退出 App

→ **已完成**

### 第二期：训练闭环（核心价值）
5. 肌群大类映射表 + 训练日模型
6. 首页「今日训练」→ 训练日页 → 肌群 chips → 动作列表
7. 替代推荐（同 target 不同器械）
8. 拉伸打标 + 补 5 个缺口 target + 训练后自动推荐

**验收**：选"三分化-推日"→ 看到胸/肩/三头 → 点胸 → 列出胸动作 → 对卧推点"换一个"→ 得到哑铃/史密斯版本 → 训练页底部看到胸部拉伸

→ **已完成**

补充：拉伸区的实现（`app/train.js:387` `renderStretch`）比原稿多做了一步 ——
当天某块肌肉一个拉伸动作都没有时，会**用同一大类的其它 target 的拉伸补齐**，
并给出两句不同提示（`diluted` 为真时说明"该肌肉只收录了拉伸动作，已并入下方清单"）。
原稿说的「补 5 个缺口 target」改成了这个运行时兜底，不需要往数据里塞人造条目。

### 第三期：记录与历史（二版）
9. 重量/组数/次数录入 + localStorage 持久化
10. 上次数据自动带入
11. 历史记录页 + 容量/次数趋势

→ **部分完成**：打卡（日期点亮、月历、连续天数、补登）已上线，见 `app/checkin.js`。
重量/组数/次数的逐组记录**未做**，仍是后续项。

### 第四期：APK
12. 安装 Android SDK + Gradle + Capacitor
13. 打 debug APK，真机安装验证
14. 处理媒体在线加载与缓存策略

→ **已完成**（第 13 项的真机安装未做，原因见 `HOW-TO-VIEW-ON-PHONE.md`「一个必须说清楚的限制」：
本机缺硬件虚拟化驱动，模拟器起不来；已用「解包 APK 资源 + 手机尺寸 Chrome + 模拟 Capacitor 注入」等价验证）

---

## 5. 风险与已确认项

| 风险 | 影响 | 应对 |
|---|---|---|
| 公司网络无线/有线隔离 | 手机连不上本机服务器，第一期无法在手机验证 | 实测局域网可通（`node serve.js 8080`） |
| 本机到 GitHub 出网被代理挡（实测 connection refused） | 无法 push，不能走 Pages | 已绕开，改走本地 APK |
| 1,324 个 GIF 共 122 MB | 用户全刷一遍耗流量 | 已转 MP4 压到 17.49 MB 并全部离线打包 |
| Android SDK 未安装 | APK 阶段需数 GB 下载 | 已装好，build-tools 34.0.0 |
| debug 证书签名 | 分发给他人时可能被拦截 | 自用无影响；对外发布需换成正式证书 |

**前端功能已全部实施完毕。** 唯一遗留功能项是 §4 第三期的「重量/组数/次数逐组记录」，
其余风险都已消解或绕过（详见上表「应对」列）。

---

## 6. 交付物清单

| 文件 | 说明 |
|---|---|
| `fitguide.apk` | **34.92 MB**，Android 安装包，完全离线可用 |
| `app.html` | 手机版入口（PWA 与 APK 共用同一份代码） |
| `HOW-TO-VIEW-ON-PHONE.md` | 手机上怎么打开：APK 三种安装方式 + 浏览器局域网访问 + 重新打包步骤 |
| `manifest.webmanifest` / `sw.js` / `icons/` | PWA 三件套，决定「添加到主屏幕」后的表现 |
| `build_mobile_media.js` | GIF → MP4 转码（ffmpeg，`-crf 20 -preset slow`，`-an` 无音轨） |
| `build_mobile_web.js` | 拼装 `_build/web/`，并把 `gif_url` 改写成 `.mp4` |
| `build_mobile_icons.js` | 生成 Android 各密度图标 |
| `capacitor.config.json` / `android/` | Capacitor 6 原生工程 |
| `serve.js` | 零依赖静态服务器，带 Range 支持与 MP4/APK 的 MIME |
| `README.md` | 数据集说明 + 手机版章节 |

APK 的 SHA256 与验收记录见 `HOW-TO-VIEW-ON-PHONE.md` 开头。
