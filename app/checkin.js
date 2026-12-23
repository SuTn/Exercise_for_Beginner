/**
 * 每日打卡：记录、月历、统计。
 *
 * 粒度是「训练日」：记下当时用的拆分、训练日、以及已选动作 id 的副本。
 * 不记录组数 / 重量 / 次数 —— 那要求每次进训练日都填表，实际没人坚持。
 *
 * 记录里同时存 splitName / dayName 快照：计划删掉之后，历史仍读得出来。
 *
 * 所有「今天」都走 _now()。测试用 _setNow 注入假时间，不改系统时钟 ——
 * 跨月、跨年、跨零点这些边界否则只能等日历配合。
 */
(function (global) {
  'use strict';

  var $ = UI.$;
  var el = UI.el;

  // ── 时间源 ───────────────────────────────────────────
  var nowFn = function () { return new Date(); };
  function _now() { return nowFn(); }
  function _setNow(fn) {
    nowFn = typeof fn === 'function' ? fn : function () { return new Date(); };
  }

  // ── 日期工具 ─────────────────────────────────────────
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /**
   * 本地时区的 YYYY-MM-DD。
   * 不能用 toISOString().slice(0, 10)：UTC+8 下本地 00:00 会被写成前一天。
   */
  function dateKey(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /**
   * 'YYYY-MM-DD' → 本地零点。
   * 不能用 new Date(str)：那按 UTC 解析，UTC-5 / UTC-8 会把日期退一天。
   */
  function keyDate(key) {
    var p = String(key).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function todayKey() { return dateKey(_now()); }

  var WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function fmtDate(key) {
    var d = keyDate(key);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  // ── 数据读写 ─────────────────────────────────────────
  function all() {
    var c = Store.get('checkins');
    return (c && typeof c === 'object' && !Array.isArray(c)) ? c : {};
  }

  function getDay(key) {
    var c = all();
    return c[key] || null;
  }

  function has(key) { return !!all()[key]; }

  function markDay(key, rec) {
    var c = all();
    c[key] = rec;
    Store.set('checkins', c);
  }

  function unmarkDay(key) {
    var c = all();
    delete c[key];
    Store.set('checkins', c);
  }

  /**
   * 造一条记录：取当前 picks 的**副本**。
   * 必须 slice()，否则记录和 picks 共享同一个数组，之后改动作会连带改历史。
   */
  function recordFor(splitId, dayIndex) {
    var split = global.splitById(splitId);
    var day = split.days[dayIndex];
    var picks = (Store.get('picks') || {})[split.id + ':' + dayIndex] || [];
    return {
      splitId: split.id,
      splitName: split.name,
      dayIndex: dayIndex,
      dayName: day ? day.name : '',
      ids: picks.slice(),
    };
  }

  /** 当前训练日（lastDayIndex）的记录草稿，补登时用 */
  function draftRecord() {
    var split = global.splitById(Store.get('activeSplit'));
    var di = Store.get('lastDayIndex') || 0;
    if (di < 0 || di >= split.days.length) di = 0;
    return recordFor(split.id, di);
  }

  // ── 统计 ─────────────────────────────────────────────
  /**
   * 连续天数。宽松口径：今天没打卡就从昨天起算，免得早上打开显示 0。
   *
   * 逐日回退而不是排序算差：记录最多几百条，性能没意义，
   * 而逐日回退不会因为中间有空洞就算错。
   */
  function streak(tKey, c) {
    c = c || all();
    tKey = tKey || todayKey();
    var d = keyDate(tKey);
    if (!(tKey in c)) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
    var n = 0;
    for (;;) {
      var k = dateKey(d);
      if (!(k in c)) break;
      n++;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
    }
    return n;
  }

  function monthCount(ymKey, c) {
    c = c || all();
    return Object.keys(c).filter(function (k) { return k.indexOf(ymKey) === 0; }).length;
  }

  function totalCount(c) {
    c = c || all();
    return Object.keys(c).length;
  }

  // ── 训练日页底栏 ─────────────────────────────────────
  var barCtx = null;

  function bindBar() {
    var btn = $('#day-checkin');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', onBarClick);
  }

  /** 由 openDay() 调用，把当前拆分 / 训练日交给底栏 */
  function syncBar(splitId, dayIndex) {
    barCtx = { splitId: splitId, dayIndex: dayIndex };
    bindBar();
    var btn = $('#day-checkin');
    if (!btn) return;
    // 一天只留一条记录，所以「今天有没有记录」就是按钮态，不区分练的哪天
    var done = !!getDay(todayKey());
    btn.classList.toggle('done', done);
    btn.textContent = done ? '今天已打卡 · 撤销' : '✓ 完成今天训练';
    btn.setAttribute('aria-pressed', done ? 'true' : 'false');
  }

  function onBarClick() {
    if (!barCtx) return;
    var k = todayKey();

    if (getDay(k)) {
      unmarkDay(k);
      UI.toast('已撤销今天的打卡');
      syncBar(barCtx.splitId, barCtx.dayIndex);
      return;
    }

    var rec = recordFor(barCtx.splitId, barCtx.dayIndex);
    markDay(k, rec);

    // 练完拉到下一天，下次打开就是「今天该练哪天」—— 这是打卡的主要价值
    var split = global.splitById(barCtx.splitId);
    var next = (barCtx.dayIndex + 1) % split.days.length;
    Store.set('lastDayIndex', next);

    UI.toast(rec.ids.length
      ? '已打卡 · 下次练 ' + split.days[next].name
      : '已打卡（未记录动作）');
    syncBar(barCtx.splitId, barCtx.dayIndex);
  }

  // ── 打卡页 ───────────────────────────────────────────
  var cur = null;          // 正在看的月份 {y, m}

  function todayParts() {
    var d = _now();
    return { y: d.getFullYear(), m: d.getMonth() };
  }

  function clampMonth() {
    var t = todayParts();
    if (!cur) cur = { y: t.y, m: t.m };
    // 不能停在未来的月份上
    if (cur.y > t.y || (cur.y === t.y && cur.m > t.m)) cur = { y: t.y, m: t.m };
    return cur;
  }

  function shiftMonth(delta) {
    var m = cur.m + delta;
    var y = cur.y;
    if (m < 0) { m += 12; y--; }
    if (m > 11) { m -= 12; y++; }
    cur = { y: y, m: m };
  }

  function statBox(num, label) {
    var b = el('div', 'stat-box');
    b.appendChild(el('div', 'stat-num', num));
    b.appendChild(el('div', 'stat-label', label));
    return b;
  }

  function buildCal(ym, ymKey, tKey, c) {
    var wrap = el('div', 'cal-wrap');

    var head = el('div', 'cal-head');
    var prev = el('button', 'cal-nav', '‹');
    prev.setAttribute('aria-label', '上个月');
    prev.addEventListener('click', function () { shiftMonth(-1); render(); });
    head.appendChild(prev);
    head.appendChild(el('div', 'cal-title', ym.y + ' 年 ' + (ym.m + 1) + ' 月'));

    var t = todayParts();
    var atNow = (ym.y === t.y && ym.m === t.m);
    var next = el('button', 'cal-nav', '›');
    next.setAttribute('aria-label', '下个月');
    if (atNow) {
      next.disabled = true;
      next.classList.add('off');
    } else {
      next.addEventListener('click', function () { shiftMonth(1); render(); });
    }
    head.appendChild(next);
    wrap.appendChild(head);

    var wk = el('div', 'cal-week');
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) {
      wk.appendChild(el('div', 'cal-wd', w));
    });
    wrap.appendChild(wk);

    var grid = el('div', 'cal-grid');
    var pre = (keyDate(ymKey + '-01').getDay() + 6) % 7;   // 周一起始
    var days = new Date(ym.y, ym.m + 1, 0).getDate();

    // 固定铺满 6 行 42 格：月首月尾用相邻月份的真实日期补，而不是空占位 div。
    // 空占位带 aspect-ratio:1 时没有内在尺寸，浏览器会在
    // 「格宽 ← 行高 ← 格宽」之间打转，最后把整行撑成 128px；补真日期就没这问题，
    // 而且 5 行月不会在底部留一大块空白。
    var total = 42;
    var prevMonth = new Date(ym.y, ym.m - 1, 1);
    var prevDays = new Date(ym.y, ym.m, 0).getDate();

    var todayNum = (tKey.indexOf(ymKey) === 0) ? +tKey.slice(8) : 0;

    for (var idx = 0; idx < total; idx++) {
      var cell = el('div', 'cal-cell');
      var num, key, other = false;

      if (idx < pre) {
        // 上月尾巴
        num = prevDays - pre + idx + 1;
        key = dateKey(new Date(prevMonth.getFullYear(), prevMonth.getMonth(), num));
        other = true;
      } else if (idx < pre + days) {
        num = idx - pre + 1;
        key = ymKey + '-' + pad2(num);
      } else {
        // 下月开头
        num = idx - pre - days + 1;
        key = dateKey(new Date(ym.y, ym.m + 1, num));
        other = true;
      }

      cell.appendChild(el('span', 'cal-num', String(num)));

      if (other) {
        cell.classList.add('other');        // 邻月日期：淡显、不可点
        grid.appendChild(cell);
        continue;
      }

      if (c[key]) cell.classList.add('has');
      if (num === todayNum) cell.classList.add('today');
      if (key > tKey) {
        cell.classList.add('future');       // 未来不可点
      } else {
        cell.dataset.key = key;
        cell.addEventListener('click', onCellClick);
      }
      grid.appendChild(cell);
    }

    wrap.appendChild(grid);
    return wrap;
  }

  function onCellClick(ev) {
    openDaySheet(ev.currentTarget.dataset.key);
  }

  function groupBySplit(ymKey, c) {
    var out = {};
    Object.keys(c).forEach(function (k) {
      if (k.indexOf(ymKey) !== 0) return;
      var name = (c[k] && c[k].splitName) || '未记录拆分';
      out[name] = (out[name] || 0) + 1;
    });
    return out;
  }

  function render(opt) {
    opt = opt || {};
    var body = $('#checkin-body');
    if (!body) return;
    if (opt.resetMonth) cur = null;

    var tKey = todayKey();
    var c = all();
    var ym = clampMonth();
    var ymKey = ym.y + '-' + pad2(ym.m + 1);

    body.innerHTML = '';

    var stats = el('div', 'checkin-stats');
    stats.appendChild(statBox(String(streak(tKey, c)), '连续天数'));
    stats.appendChild(statBox(String(monthCount(ymKey, c)), '本月次数'));
    stats.appendChild(statBox(String(totalCount(c)), '累计次数'));
    body.appendChild(stats);

    body.appendChild(buildCal(ym, ymKey, tKey, c));

    var groups = groupBySplit(ymKey, c);
    var names = Object.keys(groups);
    if (names.length) {
      body.appendChild(el('div', 'detail-label', '本月小结'));
      names.sort(function (a, b) { return groups[b] - groups[a]; });
      var box = el('div', 'ck-summary');
      names.forEach(function (name) {
        var row = el('div', 'ck-sum-row');
        row.appendChild(el('span', 'ck-sum-name', name));
        row.appendChild(el('span', 'ck-sum-num', groups[name] + ' 天'));
        box.appendChild(row);
      });
      body.appendChild(box);
    }

    body.appendChild(el('div', 'ck-foot',
      '打卡记录保存在本机，卸载应用或清除数据会丢失。'));
  }

  // ── 点日期的弹层 ─────────────────────────────────────
  function openDaySheet(key) {
    var rec = getDay(key);
    var title = fmtDate(key) + ' · ' + WD[keyDate(key).getDay()];

    if (rec) { openRecordSheet(key, rec, title); return; }
    openEmptySheet(key, title);
  }

  function openRecordSheet(key, rec, title) {
    UI.openCustomSheet(title, function (body) {
      body.appendChild(el('div', 'ck-sheet-sub',
        (rec.splitName || '未记录拆分') + ' · ' + (rec.dayName || '未记录训练日')));

      var ids = (rec.ids || []).filter(function (id) { return !!Q.byId[id]; });
      if (ids.length) {
        body.appendChild(el('div', 'detail-label', '当天动作 (' + ids.length + ')'));
        var list = el('div', 'alt-list');
        ids.forEach(function (id) {
          var e = Q.byId[id];
          var row = el('div', 'alt-item');
          row.dataset.id = id;
          row.appendChild(el('span', 'alt-name', e.name_zh || e.name));
          row.appendChild(el('span', 'tag', Q.t(e.equipment)));
          row.addEventListener('click', function (ev) {
            ev.stopPropagation();
            UI.openSheet(id);
          });
          list.appendChild(row);
        });
        body.appendChild(list);
      } else {
        body.appendChild(el('div', 'hint', '只标记了练过，没有记录具体动作。'));
      }

      var del = el('button', 'ck-btn danger', '撤销打卡');
      del.addEventListener('click', function () {
        unmarkDay(key);
        UI.closeTop();
        render();
        UI.toast('已撤销 ' + key + ' 的打卡');
      });
      body.appendChild(del);
    });
  }

  function openEmptySheet(key, title) {
    UI.openCustomSheet(title, function (body) {
      var d = draftRecord();
      body.appendChild(el('div', 'hint',
        '补登只能取当前训练日「' + d.dayName + '」已选的动作 —— 过去那天没有独立快照，' +
        '如果中间改过动作，记下来的可能和当时练的不完全一致。'));

      var b1 = el('button', 'ck-btn primary',
        d.ids.length ? '按当前训练日补登（' + d.ids.length + ' 个动作）' : '按当前训练日补登');
      b1.addEventListener('click', function () {
        markDay(key, {
          splitId: d.splitId, splitName: d.splitName,
          dayIndex: d.dayIndex, dayName: d.dayName, ids: d.ids.slice(),
        });
        UI.closeTop();
        render();
        UI.toast('已补登 ' + key);
      });
      body.appendChild(b1);

      var b2 = el('button', 'ck-btn', '只标记练了');
      b2.addEventListener('click', function () {
        markDay(key, {
          splitId: d.splitId, splitName: d.splitName,
          dayIndex: d.dayIndex, dayName: d.dayName, ids: [],
        });
        UI.closeTop();
        render();
        UI.toast('已标记 ' + key);
      });
      body.appendChild(b2);
    });
  }

  // ── 我的页摘要 ───────────────────────────────────────
  function summary() {
    var c = all();
    return { streak: streak(todayKey(), c), total: totalCount(c) };
  }

  // ── 启动 ─────────────────────────────────────────────
  function boot() {
    cur = null;
    bindBar();
    render();
  }

  global.Checkin = {
    boot: boot,
    render: render,
    // 数据
    all: all,
    getDay: getDay,
    has: has,
    markDay: markDay,
    unmarkDay: unmarkDay,
    recordFor: recordFor,
    draftRecord: draftRecord,
    summary: summary,
    // 日期
    dateKey: dateKey,
    keyDate: keyDate,
    todayKey: todayKey,
    // 统计
    streak: streak,
    monthCount: monthCount,
    totalCount: totalCount,
    // 训练日页
    syncBar: syncBar,
    // 测试用
    _now: _now,
    _setNow: _setNow,
  };
})(typeof window !== 'undefined' ? window : globalThis);
