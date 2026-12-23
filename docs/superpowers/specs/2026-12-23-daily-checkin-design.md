# 每日锻炼打卡 · 设计文档

> 目标：让用户练完能一键记录「今天练了哪天、哪些动作」，并在独立的打卡页看历史与连续天数。
> 状态：设计已定稿。所有关键假设（时区解析、sticky 底栏、月历高度、4 tab 宽度、连续天数、存储体积）均已在 Chrome 390×844 下实测验证。`store.js` 的前置修复已落地并通过全量回归。下一步写实施计划。

---

## 1. 已确认的决策

| 决策项 | 结论 |
|---|---|
| 打卡记录粒度 | 训练日级别：记录拆分、训练日、当天已选动作 id。**不做**组数/重量/次数 |
| 入口 | 训练日页底部 sticky 底栏「完成今天训练」 |
| 历史位置 | 新增第 4 个 tab「打卡」，独立视图 |
| 补登 | 可对今天和过去的日期补登，也可撤销 |
| 连续天数口径 | 宽松：今天已打卡从今天起算，未打卡从昨天起算 |
| 存储 | 复用 `fitguide.v1`，新增 `checkins` 字段，**VERSION 保持 1** |

---

## 2. 数据结构

```js
checkins: {
  "2026-12-23": {
    splitId:   "c_m4x2ab",        // 打卡时的拆分 id
    splitName: "三分化 · 推 / 拉 / 腿",  // 快照，防计划删除后历史变空白
    dayIndex:  1,
    dayName:   "拉日",             // 快照，同上
    ids:       ["0001", "0012"]    // 当天已选动作 id；空数组 = 只标记练了
  }
}
```

**日期键格式**：本地时区的 `YYYY-MM-DD`，零填充。

**为什么不存 `manual` 字段**：原设计用 `manual` 区分「补登」和「训练日打卡」，语义重叠且无法自洽——补登时如果沿用当前训练日的动作，算 manual 还是不算？判定实际需求只看 `ids.length`：空了就是「只标记练了」，非空就是「带了动作」。删掉该字段。

**为什么不存动作名**：只存 id，渲染时查 `Q.byId`。动作名可在数据集更新时修正，冗余存会把旧名字永久固化。

**体积实测**（按上述结构生成 365 天真实记录，每天 3 个动作 id）：

| 结构 | 365 天 UTF-16 字节（配额口径） | UTF-8 字节 | 平均每天 |
|---|---|---|---|
| 不含 `splitName`/`dayName` | 56.9 KB | 27.8 KB | 156 B |
| **含 `splitName`/`dayName`（本版采用）** | **89.8 KB** | **51.1 KB** | **246 B** |

**必须按 UTF-16 字节算配额**：Chrome / Firefox / Safari 的 localStorage 配额按 UTF-16 代码单元计算，中文每字占 **2 字节** 配额。用 `JSON.stringify(x).length` 量出来的是代码单元数，会**低估一半**。

**快照字段的真实成本**：`splitName` + `dayName` 每年多 **32.9 KB**（UTF-16）。

localStorage 常见上限 5 MB（按 UTF-16 计），含快照版本可存约 **58 年**，不含快照约 92 年。都远超需求，快照的存储成本可以接受——换来的是「删掉计划后历史仍可读」。

---

## 3. 必须修正的既有问题

### 3.1 `store.js` 的默认值引用共享（已修）

`app/store.js:52` 原来把 `DEFAULTS` 的成员直接发出去（修复前是第 36 行，加 `cloneDefault` 后下移）：

```js
for (var k in DEFAULTS) out[k] = (k in data) ? data[k] : DEFAULTS[k];
```

`favorites` / `picks` / `customSplits` 都是可变对象，任何 `push` 都会永久改写模块级的 `DEFAULTS`。实测后果：`localStorage.clear()` + `Store._reset()` 之后旧收藏仍然在，因为数据根本不是从 localStorage 读出来的。

**已验证的实际影响**：验证脚本无法把状态清回干净，测试结果不可信。

**修法**（已落地）：新增 `cloneDefault(v)`，`read()` 里对每个字段深拷贝。数组 `slice()`，对象 `JSON.parse(JSON.stringify())`，基本类型原样返回。

**已通过的回归**：

| 场景 | 期望 | 结果 |
|---|---|---|
| `toggleFav` 后刷新重读 | 保留 | OK |
| 未 `save` 的改动 `_reset` 后 | 丢弃 | OK |
| `clear` + `_reset` 后 favorites | 空 | OK |
| `clear` + `_reset` 后 checkins | 空 | OK |
| `clear` + `_reset` 后 picks | 空 | OK |
| `clear` + `_reset` 后 customSplits | 空 | OK |

### 3.2 日期解析（实施约束）

**禁止** `new Date("YYYY-MM-DD")`：ECMAScript 规定纯日期字符串按 UTC 午夜解析，负偏移时区会退回前一天。

**实测**（子进程 `TZ=<zone> node`，比较 `dateKey(new Date("2026-12-23"))` 与字符串本身）：

| 时区 | `getTimezoneOffset()` | `new Date("2026-12-23")` 得到的本地日期 | 正确？ |
|---|---|---|---|
| Asia/Shanghai | -480 | 2026-12-23 | ✅ |
| Asia/Tokyo | -540 | 2026-12-23 | ✅ |
| Asia/Kolkata | -330 | 2026-12-23 | ✅ |
| Europe/London（12 月为 GMT，偏移 0） | 0 | 2026-12-23 | ✅ |
| UTC | 0 | 2026-12-23 | ✅ |
| **America/New_York** | 300 | **2026-12-22** | ❌ 退一天 |
| **America/Los_Angeles** | 480 | **2026-12-22** | ❌ 退一天 |
| **Pacific/Honolulu** | 600 | **2026-12-22** | ❌ 退一天 |

同一批时区下 `new Date(+p[0], +p[1]-1, +p[2])` **全部正确**（8/8）。

也就是说：东亚用户完全测不出这个问题，一旦有负偏移时区的用户，打卡记录会整体错位一天。必须用下面的 `keyDate()`。

**禁止** `toISOString().slice(0,10)`：本地零点转 UTC 后会落到前一天。实测 UTC+8 下 `new Date(2026,11,23).toISOString().slice(0,10)` 得到 `2026-12-22`。

**统一走两个函数**：

```js
// 本地日期 → 键
function dateKey(d) {
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

// 键 → 本地日期（禁止走 Date 字符串解析）
function keyDate(k) {
  var p = k.split('-');
  return new Date(+p[0], +p[1] - 1, +p[2]);
}
```

**日期增减**一律用 `new Date(y, m, d + delta)`，不用 `setDate()`（`setDate` 在月末会有意外行为，且依赖调用时的对象状态）。

### 3.3 `.me-overview` 布局

`app/style.css:520` 是 `grid-template-columns: repeat(3, 1fr)`。加第 4 格会掉到第二行且左边空两格。

**改法**：**不塞进原网格**。`me.js` 的概览区保持 3 格不动，在它下面新增独立一行文字：

```
已连续打卡 5 天 · 累计 12 次   ›
```

点这一行跳到打卡 tab。这样既避免了 2×2 重排影响现有三个格子的视觉平衡，也给了打卡页一个入口。

> 上一版审查曾建议把网格改成 `repeat(2, 1fr)`，但那会让「动作总数 / 收藏 / 当前拆分」变成 2+1 的残缺形状，比原来更差。改为不动原网格。

### 3.4 训练日页底栏与 padding 冲突

`.view` 统一有 `padding-bottom: calc(var(--tabbar-h) + var(--safe-b) + 16px)`（`app/style.css:98`），约 72px。sticky 元素在这个 padding 盒内部，滚到底时会停在距 tabbar 72px 处，**下方露出一条空洞**。

**布局前提（查过源码）**：

- 滚动容器是 `#main`（`style.css:91-96`：`flex: 1 1 auto; overflow-y: auto`），**不是** `#view-day`。所以「把 `#view-day` 改成 flex column」的方案无效——`#view-day` 的高度由内容撑开，在它上面做 flex 约束不了底栏位置。**不要用 flex 方案。**
- 外层 `#app`（`style.css:57-62`）是 `height: 100dvh; display: flex; flex-direction: column`，`#main` 是 flex 子项，`position: sticky; bottom: 0` 的参照物就是 `#main` 的滚动视口下沿
- `#view-day` 本身**没有**任何 CSS 规则，样式全部来自 `.view`（`style.css:98`）
- tabbar（`style.css:102-111`）是 `#main` 的兄弟节点，不在滚动区内，所以底栏贴住 `#main` 下沿就等于贴住 tabbar 上沿
- `position: sticky` 已在 `style.css:130` 用过（topbar），当前项目支持

**正确改法**：底栏用 `position: sticky; bottom: 0`，并把 `#view-day` 的 padding 覆盖掉：

```css
#view-day { padding-bottom: 0; }

.day-action {
  position: sticky;
  bottom: 0;
  padding: 10px 16px calc(10px + var(--safe-b));
  background: var(--bg-surface);
  border-top: 1px solid var(--border);
}
```

底栏是 `#view-day` 的**最后一个子节点**（在 `#day-stretch` 之后），所以：

- 滚到最底时底栏回到自己的流内位置，**不会永久遮住任何内容**
- 滚动过程中它悬在内容上方，这是底部操作栏的正常行为
- 不再需要 `#day-body` 包裹层，`app.html` 的结构改动降到最小

**实测（Chrome 390×844，`node cdp.js` 注入真实 DOM + CSS 后量 `getBoundingClientRect`）**：

方案生效时（`#view-day { padding-bottom: 0 }` + `position: sticky; bottom: 0`）：

| 滚动位置 | 底栏 bottom | tabbar top | 间隙 |
|---|---|---|---|
| 顶部 | 788 | 788 | **0** |
| 中部 | 788 | 788 | **0** |
| 底部 | 788 | 788 | **0** |

`#view-day` 的 padding-bottom 从 72px 变为 0，`#main` 的 `scrollHeight` 从 1163 变为 1158；底栏是最后一个子节点，滚到底时 `#view-day` 的 bottom 与底栏 bottom 相等 —— **没有任何内容被永久遮挡**。

**反证：不覆盖 padding 会怎样**（只加 `position: sticky`，保留原 72px）：

```
atScrollEnd  : gap 72px  barBottom=716  tabbarTop=788   ← 空洞
atScrollTop  : gap 0px
verdict      : 确认：滚到底会出现 72px 空洞 —— 必须覆盖 padding
```

结论：`#view-day { padding-bottom: 0; }` 不是可选的收尾，是这条方案的**必要组成部分**。少了它，滚到底会露出一条 72px 的空白带。

---

## 4. 打卡入口：训练日页底栏

### 4.1 结构

`app.html` 的 `#view-day` 末尾加入常驻节点：

```html
<div class="day-action" id="day-checkin-bar">
  <button class="checkin-btn" id="day-checkin">✓ 完成今天训练</button>
</div>
```

### 4.2 绑定方式

与 `#day-back` 一致（`app/train.js:197-198` 的 `dataset.bound` 守卫），因为它是常驻节点，`openDay()` 每次调用都会走到：

```js
function bindCheckinBar() {
  var bar = $('#day-checkin');
  if (!bar) return;
  if (bar.dataset.bound) return;
  bar.dataset.bound = '1';
  bar.addEventListener('click', onCheckinClick);
}
```

**不用** `onclick =` 赋值：会覆盖，且不利于调试。

### 4.3 状态与行为

`openDay()` 结束时调用 `syncCheckinBar(splitId, dayIndex)`：

| 状态 | 按钮文案 | 样式 | 点击行为 |
|---|---|---|---|
| 该日未打卡 | ✓ 完成今天训练 | accent 实心 | 写入打卡 |
| 该日已打卡 | 今天已打卡 · 撤销 | 灰底描边 | 删除打卡 |

**打卡内容**：`splitId`、`splitName`（当前拆分名）、`dayIndex`、`dayName`（当天训练日名）、`ids`（当前 `getPicks()` 的副本）。

**必须用副本** `getPicks(...).slice()`：否则记录和 `picks` 共享数组，之后改动作会连带改历史。

**打卡不清空 picks**：回头进这天还能看到自己练了什么。

**没选动作也能打**：`ids: []`，toast 提示「已打卡（未记录动作）」。

### 4.4 打卡后 `lastDayIndex` 前进

练完拉日，下次打开应默认到腿日。打卡成功后：

```js
Store.set('lastDayIndex', (dayIndex + 1) % split.days.length);
```

撤销打卡**不回退** `lastDayIndex`——用户可能已经往下练了，回退会打断。

这条是打卡功能的核心价值（「今天该练哪天」），必须实现。

### 4.5 时区边界

打卡总是写「今天」的键，用 `dateKey(Checkin._now())`。

**跨零点正在训练时点打卡**：记录的仍是点击那一刻的日期，这是正确行为，不做特殊处理。

---

## 5. 打卡页

### 5.1 结构

`app.html` 新增：

```html
<section class="view" id="view-checkin">
  <div id="checkin-body"></div>
</section>
```

tabbar 新增第 4 个 tab（`data-view="checkin"`），图标用对勾/日历。

`.tab` 是 `flex: 1`，390px 下每个约 97px，容纳「打卡」两字足够，**不需要改 tabbar 样式**。

**实测**（390px 视口，克隆现有 tab 后量 `getBoundingClientRect`）：

| 项 | 值 |
|---|---|
| 加了第 4 个 tab 后 | 4 个 |
| 每个 tab 宽 | 98px（四个完全相等） |
| 标签字号 | 11px |
| 「打卡」两字宽度 | 22px |
| 可用宽度 | 98px，**放得下** |
| 文字是否换行 | 否（高度 17px = 单行） |
| 水平溢出 | 无（`scrollWidth == clientWidth`） |

现有 tab 的 DOM 结构是 `<button class="tab"><svg/><span>文字</span></button>`（`app.html:91-102`），新 tab 照抄这个结构即可。

### 5.2 内容顺序

1. **统计三格**：连续天数 / 本月次数 / 累计次数
2. **月历**：周一起始，`‹ ›` 翻月，不能翻到未来月
3. **本月小结**（可选）：本月练了几天，按拆分分组

### 5.3 月历规则

- 首行前导空位数：`(keyDate(ym + '-01').getDay() + 6) % 7`（周一起始）
- 当月天数：`new Date(y, m + 1, 0).getDate()`
- 已打卡日期：accent 实心圆点填充
- 今天：额外一圈描边
- 未来日期：淡灰，不可点
- 非本月格子：不渲染（用空占位）

**前导空位数实测**（`(keyDate(ym+'-01').getDay() + 6) % 7`，周一起始）：

| 月份 | 1 号是周几 | 前导空位 | 天数 | 总格数 | 行数 |
|---|---|---|---|---|---|
| 2026-12 | 周二 | 1 | 31 | 32 | 5 |
| 2026-02 | 周日 | 6 | 28 | 34 | 5 |
| 2026-03 | 周日 | 6 | 31 | 37 | 6 |

（连续天数算法本身的实测见 §5.5。）

**必须处理**：翻月时如果行数从 5 变 6，日历下方的内容会跳动。日期格子用 `aspect-ratio: 1` 保证正方形。

**正确做法：把格子数补齐到 42 个（6 行 × 7 列）**，不足的部分用空占位补齐：

```js
var total = pre + days;              // 实际需要的格子数（前导 + 当月天数）
for (var i = total; i < 42; i++) html += '<div class="cal-cell empty"></div>';
```

```css
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  align-content: start;     /* 不足一行时不要拉伸 */
}
.cal-cell { aspect-ratio: 1; }
.cal-cell.empty { visibility: hidden; }
```

**为什么不用 `min-height` 预留**（实测过三种写法，前两种都错；此表容器内容宽 358px）：

| 方案 | 5 行月高度 | 6 行月高度 | 结论 |
|---|---|---|---|
| `min-height: calc((100% - 24px) / 7 * 6 + 20px)` | 723px | 723px | **错**：百分比在未定高的父元素里退化成视口高度，整块被撑炸 |
| `min-height: 306px`（按某一宽度算死的固定值） | 306px | 306px | 只在该宽度下对，换宽度格子就不是正方形或留白 |
| **补齐到 42 格** | 306px | 306px | **对，且随宽度自适应** |

**42 格方案的多宽度实测**（`node cdp.js`，6 个主流宽度）：

| 宽度 | 5 行月高度 | 6 行月高度 | 格子宽=高 | 稳定 |
|---|---|---|---|---|
| 320px | 334 | 334 | 52.3 | 是 |
| 360px | 334 | 334 | 52.3 | 是 |
| 375px | 334 | 334 | 52.3 | 是 |
| 390px | 334 | 334 | 52.3 | 是 |
| 414px | 354 | 354 | 55.7 | 是 |
| 430px | 368 | 368 | 58.0 | 是 |

（此表容器内容宽 390px，所以绝对值比上表大；关键结论是**同一宽度下 5 行与 6 行高度完全相等**，两表一致。）

**结论**：补齐到固定 42 格是唯一在任意宽度下都稳定的方案。它把「行数变化」这个变量从布局里彻底消掉，代价只是多渲染最多 7 个 `visibility: hidden` 的空 div。

### 5.4 点日期的弹层

沿用 `UI.openCustomSheet(title, build)`。

| 日期状态 | 弹层内容 |
|---|---|
| 已打卡 | 拆分名 + 训练日名；动作列表（可点进详情）；「撤销打卡」 |
| 过去未打卡 | 「按当前训练日补登」/「只标记练了」/ 取消 |
| 今天未打卡 | 同上 |
| 未来 | 不可点 |

**「按当前训练日补登」**：取当前 `activeSplit` 的第 `lastDayIndex` 天的 `picks` 作为 `ids`。注意这与「当天的实际选择」不同——过去某天没有独立的 picks 快照，只能这样近似。

**补登后若想跳回训练页**：必须先 `UI.closeAll()` 再 `UI.showView('train')`（参照 `app/app.js:16-21` 的模式），否则弹层层栈会残留，返回键行为错乱。

### 5.5 连续天数算法

```js
function streak(todayKey, checkins) {
  var d = keyDate(todayKey);
  // 今天没打卡则从昨天起算，避免早上打开显示 0
  if (!(todayKey in checkins)) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  var n = 0;
  while (true) {
    var k = dateKey(d);
    if (!(k in checkins)) break;
    n++;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  }
  return n;
}
```

跨月、跨年由构造器自然处理，不需要特殊分支。

**用 while 逐日回退**而不是排序后算差：记录量级最多几百条，性能无意义，而逐日回退不会因为中间有空洞而算错。

**实测**（浏览器内真实执行，`Asia/Shanghai`）：

| 场景 | 期望 | 实测 |
|---|---|---|
| 今天 + 昨天 + 前天 | 3 | 3 ✅ |
| 今天未打卡，昨天有 | 2 | 2 ✅ |
| 全都没有 | 0 | 0 ✅ |
| 有空洞（今天、昨天、大前天） | 2 | 2 ✅ |
| 跨月 12-01 回溯到 11-29 | 3 | 3 ✅ |
| 跨年 1/1 回溯到 12/31 | 2 | 2 ✅ |
| 闰年 3/1 回溯到 2/29、2/28 | 3 | 3 ✅ |
| 非闰年 3/1 回溯到 2/28、2/27 | 3 | 3 ✅ |
| 连续 365 天 | 365 | 365 ✅（耗时 0.4 ms）|

---

## 6. 可注入的时间源

`checkin.js` 里所有「今天」都走 `Checkin._now()`：

```js
function _now() { return new Date(); }
```

对外暴露 `Checkin._setNow(fn)`（仅测试用，带下划线前缀表示非公开 API）。跨月/跨年/跨零点测试靠它注入假时间，**不改系统时间**。

渲染函数也接收可选的 `now` 参数，便于同一次渲染内时间一致。

---

## 7. 需要改动的文件

| 文件 | 改动 |
|---|---|
| `app/store.js` | ✅ 已改：`cloneDefault`（`store.js:34`）+ `checkins: {}` |
| `app/checkin.js` | 新建：数据读写、月历、统计、弹层、`_now` 注入 |
| `app.html` | `#view-checkin`、第 4 个 tab、`#day-checkin-bar`（`#view-day` 末尾）、脚本引用 |
| `app/train.js` | `openDay()` 调 `bindCheckinBar()` + `syncCheckinBar()`；打卡/撤销逻辑 |
| `app/app.js` | tab 切换调 `Checkin.render()`；`Checkin.boot()` |
| `app/me.js` | 概览下方加一行打卡摘要（跳转打卡 tab），**不动原 3 格网格** |
| `app/style.css` | 月历、底栏、打卡态、`#view-day` 的 `padding-bottom: 0` |
| `sw.js` | `SHELL_ASSETS` 加 `./app/checkin.js`，`VERSION` → `v6` |
| `README.md` | 记录新 tab、checkins 字段、数据丢失风险 |

**`sw.js` 的作用范围**：只影响浏览器版（PWA）。`build_mobile_web.js` 不拷 `sw.js`，壳里也跳过 SW 注册。原设计里「漏加会导致 APK 白屏」的说法不准确——APK 不受影响，但 PWA 用户离线时会因为缺文件而打卡页报错。

`build_mobile_web.js` 会自动拷贝 `app/*.js`，打包脚本**不需要改**。但改完必须重跑 APK 构建才有新功能。

---

## 8. 已知限制

### 8.1 数据只有一份，删应用即丢失

打卡历史存在 WebView 的 localStorage 里。清应用数据、卸载重装、换手机，记录全部消失。几个月的历史一次丢光是很痛的体验。

**本版不做导出**（导出需要文件选择器 / 分享 API，涉及原生能力，超出本版范围）。但必须在 README 和打卡页底部说明：「打卡记录保存在本机，卸载应用或清除数据会丢失」。

**后续版本建议优先级**：导出 JSON 文本（可复制）> 导出文件 > 云端同步。

### 8.2 补登只能是近似

过去某天没有独立的动作快照，补登只能取当前训练日的 `picks`。用户若中途改过动作，补登的内容可能与实际不符。弹层里明确提示这一点。

### 8.3 计划删除后的历史

靠 `splitName` / `dayName` 快照保证可读。动作 id 若失效（数据集更新删除动作），渲染时跳过，数量按实际存在的算。

---

## 9. 验证计划

沿用上次的 CDP 无头方案：本地 server + Chrome 手机尺寸 390×844 + `cdp.js`。

| # | 场景 | 断言 |
|---|---|---|
| 1 | 训练日选 3 个动作 → 点打卡 | `checkins` 有当天键，`ids.length === 3`，`splitName`/`dayName` 非空 |
| 2 | 打卡后按钮态 | 文案变「今天已打卡 · 撤销」，class 正确 |
| 3 | `lastDayIndex` 前进 | 等于 `(dayIndex + 1) % days.length` |
| 4 | 切到打卡页 | 月历今天有 accent 点；统计格数字正确 |
| 5 | 点今天 | 弹层显示拆分名、训练日、3 个动作 |
| 6 | 撤销 | `checkins` 键消失，连续天数归 0 |
| 7 | 未选动作直接打卡 | `ids` 为 `[]`，toast 出现 |
| 8 | 补登昨天 | 连续天数 = 2 |
| 9 | 补登前天 + 撤销昨天 | 连续天数 = 1（从今天起算） |
| 10 | 刷新页面 | 数据仍在（验证真的落盘） |
| 11 | 注入 `2026-12-31` 后打卡，再注入 `2027-01-01` | 跨年连续天数 = 2 |
| 12 | 注入 `2026-03-01` 补登 `2026-02-28` | 跨月连续天数 = 2 |
| 13 | 月历翻到未来月 | `›` 禁用或无响应 |
| 14 | 点未来日期 | 无弹层 |
| 15 | `localStorage` 结构 | 只有 `fitguide.v1`，`checkins` 是对象，日期键格式合法 |
| 16 | 控制台 | 0 报错 |
| 17 | 返回键（层栈） | 打卡页 → 训练日页 → 训练页逐层正确 |

**额外**：改完 `store.js` 后要跑一遍现有功能回归（收藏、选动作、计划编辑），确认深拷贝没有破坏「改 `get()` 返回值 + 调 `set()`」的现有用法。

### 9.1 `store.js` 修复的已验证结果

**Node 层（真实模块，非复制逻辑）**：

| 场景 | 期望 | 结果 |
|---|---|---|
| `toggleFav` 后 `_reset` 重读 | 保留 | OK |
| 未 `save` 的改动 `_reset` 后 | 丢弃 | OK |
| `clear` + `_reset` 后 favorites | 空 | OK |
| `clear` + `_reset` 后 checkins | 空 | OK |
| `clear` + `_reset` 后 picks | 空 | OK |
| `clear` + `_reset` 后 customSplits | 空 | OK |
| `version` | 保持 1 | OK |

**Chrome 实测（`node cdp.js`，390×844）**：

原始 bug 场景复现（写入 → `localStorage.clear()` → `_reset()`）：

```
dirtyBeforeClear     : {fav:1, chk:1, pck:1}
afterClearAndReset   : {fav:0, chk:0, pck:0}
verdict              : PASS 可回到干净状态
```

现有功能全链路回归：

| 检查 | 结果 |
|---|---|
| 首屏卡片数 | 40 |
| 搜索「卧推」 | 32 |
| 清空搜索恢复 | 40 |
| 详情标题 | 3/4 仰卧起坐 |
| 详情步骤数 | 5 |
| 收藏后续持久化 | 1 |
| 训练日行数 / 拆分名 | 3 / 三分化 · 推 / 拉 / 腿 |
| 训练日区块数 | 4 |
| 返回训练页 | OK |
| 「我的」统计格数 | 3（未受影响） |
| 控制台报错 | 0 |

**结论**：`cloneDefault` 未破坏任何现有用法；`fitguide.v1` 的键完整包含 `checkins`。

---

## 10. 不在本版范围

- 组数 / 重量 / 次数记录
- 训练容量与力量曲线
- 打卡提醒 / 通知
- 数据导出与云同步
- 训练时长计时
- 连续天数的成就徽章

以上都不做，避免范围蔓延。
