/**
 * 训练视图：拆分模板 → 训练日 → 按肌群选动作 → 放松拉伸。
 *
 * 训练日 = 一组 target。每个 target 一个区块，用户在区块里挑动作，
 * 选择结果按「拆分:第几天」存进 localStorage，刷新不丢。
 */
(function () {
  'use strict';

  var $ = UI.$, $$ = UI.$$, el = UI.el;

  var trainEl, dayEl;
  var inDay = false;      // 训练日页是否已占一层历史

  /**
   * 训练日实际可练的 target。
   * 数据里有整块只有拉伸动作的肌肉（肩胛提肌 2 个动作全是拉伸），
   * 列进训练日只会得到「0 个 / 点添加是空列表」，统一在这里筛掉。
   */
  function trainTargets(day) {
    return window.dayTargets(day).filter(function (t) {
      return Q.all.some(function (e) {
        return e.target === t.target && !Q.isStretch(e);
      });
    });
  }

  // ── 训练页（拆分 + 训练日选择） ──────────────────────
  function renderTrain() {
    var splitId = Store.get('activeSplit');
    var split = window.splitById(splitId);
    trainEl.innerHTML = '';

    // 当前拆分卡片
    var card = el('div', 'split-card');
    var head = el('div', 'split-head');
    head.appendChild(el('div', 'split-badge', split.badge));
    var info = el('div', 'split-info');
    info.appendChild(el('div', 'split-name', split.name));
    info.appendChild(el('div', 'split-desc', split.desc));
    head.appendChild(info);
    card.appendChild(head);

    var change = el('button', 'split-change', '更换拆分');
    change.addEventListener('click', openSplitPicker);
    card.appendChild(change);
    trainEl.appendChild(card);

    // 训练日列表
    trainEl.appendChild(el('div', 'detail-label', '选一个训练日'));
    var list = el('div', 'day-list');
    split.days.forEach(function (day, i) {
      list.appendChild(makeDayRow(split, day, i));
    });
    trainEl.appendChild(list);

    // 收藏
    var favs = Store.get('favorites');
    if (favs.length) {
      trainEl.appendChild(el('div', 'detail-label', '我的收藏'));
      var fl = el('div', 'day-fav');
      var n = 0;
      favs.forEach(function (id) {
        var e = Q.byId[id];
        if (!e || n >= 5) return;
        n++;
        fl.appendChild(UI.makeCard(e, { showHeads: false }));
      });
      if (favs.length > 5) {
        fl.appendChild(el('div', 'hint', '还有 ' + (favs.length - 5) + ' 个收藏，在「我的」里看全部'));
      }
      trainEl.appendChild(fl);
    }
  }

  function makeDayRow(split, day, i) {
    // 和训练日页保持一致：只保留有训练动作的肌肉
    var targets = trainTargets(day);
    // 该训练日可选动作总数（去重）
    var seen = {};
    var total = 0;
    targets.forEach(function (t) {
      Q.all.forEach(function (e) {
        if (e.target !== t.target || seen[e.id]) return;
        if (Q.isStretch(e)) return;
        seen[e.id] = 1;
        total++;
      });
    });

    var picked = getPicks(split.id, i);
    var row = el('div', 'day-row');
    if (Store.get('lastDayIndex') === i) row.classList.add('current');

    row.appendChild(el('div', 'day-idx', String(i + 1)));
    var body = el('div', 'day-body');
    body.appendChild(el('div', 'day-title', day.name));
    body.appendChild(el('div', 'day-sub', targets.map(function (t) {
      return Q.t(t.target);
    }).join(' · ') + '   ·   ' + total + ' 个动作'));
    row.appendChild(body);

    if (picked.length) row.appendChild(el('div', 'day-picked', picked.length + ' 已选'));

    row.appendChild(el('span', 'card-chevron', '›'));
    row.addEventListener('click', function () {
      Store.set('lastDayIndex', i);
      openDay(split.id, i);
    });
    return row;
  }

  // ── 选择拆分 ─────────────────────────────────────────
  function openSplitPicker() {
    // 计划选择 / 编辑都在 plan.js 里，这里只负责给它一个重绘回调
    Plan.openSplitPicker(renderTrain);
  }

  // ── 训练日页 ─────────────────────────────────────────
  function getPicks(splitId, dayIndex) {
    var picks = Store.get('picks') || {};
    return picks[splitId + ':' + dayIndex] || [];
  }

  function setPicks(splitId, dayIndex, arr) {
    var picks = Store.get('picks') || {};
    picks[splitId + ':' + dayIndex] = arr;
    Store.set('picks', picks);
  }

  function openDay(splitId, dayIndex) {
    var split = window.splitById(splitId);
    var day = split.days[dayIndex];
    var all = window.dayTargets(day);
    var targets = trainTargets(day);
    var dropped = all.length - targets.length;

    $('#day-name').textContent = day.name;
    $('#day-sub').textContent = split.name + ' · Day ' + (dayIndex + 1);

    seedPicksFor(split, day, dayIndex, targets);

    renderDayTargets(targets);
    renderDaySections(splitId, dayIndex, targets);
    renderStretch(all, dropped > 0);
    renderDayActionBar();
    Checkin.syncBar(splitId, dayIndex);

    UI.showView('day');

    // 训练日页自占一层历史，安卓返回键才会回到训练页而不是退出 App
    if (!inDay) {
      inDay = true;
      UI.pushView(function () {
        inDay = false;
        UI.showView('train');
        renderTrain();
      });
    }
  }

  function closeDay() {
    if (inDay) UI.closeTop();
    else { UI.showView('train'); renderTrain(); }
  }

  /**
   * 自定义计划预排的备选动作，第一次进这天时铺成初始草稿。
   *
   * 「第一次」的判定：这一天还没写过 picks。写过就一律尊重用户临场的选择，
   * 所以删光了再进来不会再被种子填满 —— 计划是模板，不是每次强制重置。
   */
  function seedPicksFor(split, day, dayIndex, targets) {
    if (!split.custom) return;                 // 内置模板没有种子
    var key = split.id + ':' + dayIndex;
    var all = Store.get('picks') || {};
    if (key in all) return;                    // 已经动过，不再铺

    var seeds = window.seedPicks(day);
    if (!seeds.length) return;

    // 只留当天肌群下的（改了肌群但种子没清干净时兜底）
    var okTargets = {};
    targets.forEach(function (t) { okTargets[t.target] = 1; });
    seeds = seeds.filter(function (id) {
      var e = Q.byId[id];
      return e && okTargets[e.target];
    });
    if (!seeds.length) return;

    all[key] = seeds;
    Store.set('picks', all);
  }

  function renderDayActionBar() {
    var bar = $('#day-back');
    if (!bar) return;
    if (bar.dataset.bound) return;
    bar.dataset.bound = '1';
    bar.addEventListener('click', closeDay);
  }

  function renderDayTargets(targets) {
    var row = $('#day-groups');
    row.innerHTML = '';
    targets.forEach(function (t) {
      var chip = el('button', 'chip', Q.t(t.target));
      chip.addEventListener('click', function () {
        var sec = $('.day-section[data-target="' + t.target + '"]');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      row.appendChild(chip);
    });
  }

  function renderDaySections(splitId, dayIndex, targets) {
    var wrap = $('#day-sections');
    wrap.innerHTML = '';
    var picks = getPicks(splitId, dayIndex);

    targets.forEach(function (t) {
      var sec = el('div', 'day-section');
      sec.dataset.target = t.target;

      var all = Q.all.filter(function (e) {
        return e.target === t.target && !Q.isStretch(e);
      });

      var head = el('div', 'section-head');
      head.appendChild(el('span', 'section-title', Q.t(t.target)));
      head.appendChild(el('span', 'section-count', all.length + ' 个'));
      var add = el('button', 'section-add', '+ 添加');
      add.addEventListener('click', function () {
        openPicker(t.target, splitId, dayIndex);
      });
      head.appendChild(add);
      sec.appendChild(head);

      var mine = picks.filter(function (id) {
        var e = Q.byId[id];
        return e && e.target === t.target;
      }).map(function (id) { return Q.byId[id]; });

      if (!mine.length) {
        sec.appendChild(el('div', 'day-empty', '还没选动作，点「+ 添加」挑选'));
      } else {
        mine.forEach(function (e) {
          var card = UI.makeCard(e, {
            actionText: '换',
            onAction: function () { openPicker(t.target, splitId, dayIndex, e.id); },
          });
          // 计划里预排的备选动作会自动铺进来，得给个「移除」的口子，
          // 否则不想要也只能「换」，换到后来还是同一个数量。
          var rm = el('button', 'card-action card-remove', '移除');
          rm.addEventListener('click', function (ev) {
            ev.stopPropagation();
            var left = getPicks(splitId, dayIndex).filter(function (id) { return id !== e.id; });
            setPicks(splitId, dayIndex, left);
            refreshDay(splitId, dayIndex);
          });
          card.appendChild(rm);
          sec.appendChild(card);
        });
      }
      wrap.appendChild(sec);
    });

    // 卡片主体点开详情；「换」按钮已 stopPropagation。
    // #day-sections 是常驻节点，监听只绑一次，否则每次重绘都叠一个。
    if (!wrap.dataset.bound) {
      wrap.dataset.bound = '1';
      wrap.addEventListener('click', function (ev) {
        var card = ev.target.closest('.day-section .card');
        if (!card) return;
        UI.openSheet(card.dataset.id);
      });
    }
    UI.observeImages();
    wrap.appendChild(el('div', 'day-tip',
      '每块肌肉留 2–4 个动作就够。器械被占了就点「换」，不想要了就点「移除」。'));
  }

  // ── 动作选择弹层 ─────────────────────────────────────
  function openPicker(target, splitId, dayIndex, replaceId) {
    var all = Q.all.filter(function (e) {
      return e.target === target && !Q.isStretch(e);
    });
    // 同肌肉优先按器械易得程度排
    all.sort(function (a, b) {
      var d = Q.rankEquip(a.equipment) - Q.rankEquip(b.equipment);
      if (d) return d;
      return a.name < b.name ? -1 : 1;
    });

    UI.openCustomSheet(replaceId ? '换一个动作 · ' + Q.t(target) : '选动作 · ' + Q.t(target),
      function (body) {
        var search = el('div', 'picker-search');
        var input = document.createElement('input');
        input.type = 'search';
        input.placeholder = '在 ' + Q.t(target) + ' 里搜器械或动作名';
        input.autocomplete = 'off';
        search.appendChild(input);
        body.appendChild(search);

        var listWrap = el('div', 'picker-list');
        body.appendChild(listWrap);

        function draw(q) {
          listWrap.innerHTML = '';
          var terms = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
          var shown = 0;
          all.forEach(function (e) {
            if (terms.length) {
              var hay = (e.name + ' ' + (e.name_zh || '') + ' ' + e.equipment + ' ' +
                Q.t(e.equipment)).toLowerCase();
              var ok = terms.every(function (tm) { return hay.indexOf(tm) !== -1; });
              if (!ok) return;
            }
            if (shown >= 60) return;
            shown++;
            listWrap.appendChild(makePickerRow(e, replaceId, target, splitId, dayIndex));
          });
          if (!shown) {
            listWrap.appendChild(el('div', 'empty', '没有匹配的动作'));
          }
        }

        input.addEventListener('input', UI.debounce(function () { draw(input.value); }, 150));
        draw('');

        // 快捷入口：点名字看详情（叠在选动作之上，返回一层回到列表）
        listWrap.addEventListener('click', function (ev) {
          var name = ev.target.closest('.picker-name');
          if (!name || !name.dataset.id) return;
          ev.stopPropagation();
          UI.openSheet(name.dataset.id);
        });
      });
  }

  function makePickerRow(e, replaceId, target, splitId, dayIndex) {
    var row = el('div', 'alt-item');
    var info = el('div', 'picker-info');
    var nm = el('div', 'picker-name', e.name_zh || e.name);
    nm.dataset.id = e.id;
    info.appendChild(nm);
    info.appendChild(el('div', 'picker-meta', Q.t(e.equipment) + ' · ' + Q.patLabel(e.pattern)));
    row.appendChild(info);

    if (e.id === replaceId) {
      row.appendChild(el('span', 'tag accent', '当前'));
      return row;
    }

    var btn = el('button', 'picker-add', replaceId ? '换' : '添加');
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var picks = getPicks(splitId, dayIndex);
      if (replaceId) {
        var i = picks.indexOf(replaceId);
        if (i === -1) picks.push(e.id);
        else picks[i] = e.id;
      } else if (picks.indexOf(e.id) === -1) {
        picks.push(e.id);
      }
      setPicks(splitId, dayIndex, picks);
      UI.closeTop();   // 关掉选动作弹层，回到训练日页
      refreshDay(splitId, dayIndex);
    });
    row.appendChild(btn);
    return row;
  }

  /** 选完动作后重绘当天区块与拉伸（targets 已按「有训练动作」筛过） */
  function refreshDay(splitId, dayIndex) {
    var split = window.splitById(splitId);
    var targets = trainTargets(split.days[dayIndex]);
    renderDaySections(splitId, dayIndex, targets);
    renderStretch(targets, false);
  }

  // ── 放松拉伸 ─────────────────────────────────────────
  /**
   * @param {Array} targets  当天实际有训练动作的 target
   * @param {boolean} diluted 当天有肌肉被筛掉（只有拉伸没有训练动作），提示一下
   */
  function renderStretch(targets, diluted) {
    var wrap = $('#day-stretch');
    wrap.innerHTML = '';

    // 当天肌群的拉伸动作；肌肉没有拉伸动作的，用同大类补齐
    var out = [];
    var used = {};
    targets.forEach(function (t) {
      Q.all.forEach(function (e) {
        if (used[e.id] || !Q.isStretch(e)) return;
        if (e.target === t.target) { used[e.id] = 1; out.push({ e: e, for: t.target }); }
      });
    });

    // 补：当天大类下有拉伸、但这些 target 没有的
    if (out.length < 4) {
      targets.forEach(function (t) {
        if (!t.group) return;
        var def = Q.GROUPS[t.group];
        if (!def) return;
        def.targets.forEach(function (tg) {
          Q.all.forEach(function (e) {
            if (used[e.id] || !Q.isStretch(e) || e.target !== tg) return;
            used[e.id] = 1;
            out.push({ e: e, for: tg });
          });
        });
      });
    }

    if (!out.length) return;

    var head = el('div', 'section-head');
    head.appendChild(el('span', 'section-title', '放松拉伸'));
    head.appendChild(el('span', 'section-count', out.length + ' 个'));
    wrap.appendChild(head);

    var tip = el('div', 'stretch-tip',
      diluted
        ? '这天有肌肉只收录了拉伸动作，已并入下面的拉伸清单。每个动作保持 20–30 秒，不要弹震。'
        : '练完每个拉伸保持 20–30 秒，不要弹震。');
    wrap.appendChild(tip);

    var list = el('div', 'stretch-list');
    out.slice(0, 8).forEach(function (item) {
      var row = el('div', 'alt-item');
      var info = el('div', 'picker-info');
      info.appendChild(el('div', 'picker-name', item.e.name_zh || item.e.name));
      info.appendChild(el('div', 'picker-meta', Q.t(item.e.target)));
      row.appendChild(info);
      row.appendChild(el('span', 'tag', '20–30 秒'));
      row.addEventListener('click', function () { UI.openSheet(item.e.id); });
      list.appendChild(row);
    });
    wrap.appendChild(list);
  }

  // ── 启动 ─────────────────────────────────────────────
  function boot() {
    trainEl = $('#train-body');
    dayEl = $('#view-day');
    renderTrain();
  }

  window.Train = {
    boot: boot,
    renderTrain: renderTrain,
    openDay: openDay,
  };
})();
