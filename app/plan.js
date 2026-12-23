/**
 * 我的训练计划：拆分选择弹层 + 计划编辑页。
 *
 * 编辑页是一个独立视图（不是弹层），因为一个计划里要放「名字 + 多个训练日 +
 * 每天若干肌群 + 每天若干备选动作」，弹层高度装不下。
 *
 * 改动即时写进 localStorage（没有「保存」按钮）：手机上弹层里丢一次输入
 * 是很难受的事，宁可每次操作都存。页头右边那个「完成」只负责返回。
 */
(function (global) {
  'use strict';

  var $ = UI.$, $$ = UI.$$, el = UI.el;

  var editing = null;      // 正在编辑的计划对象（和 Store 里的同一份引用）
  var pushed = false;      // 编辑页是否已占一层历史
  var pendingEditor = null; // 等弹层收起后再打开的计划 id
  var returnView = 'train'; // 编辑页退回来该回到哪个 tab

  // ── 拆分选择弹层 ─────────────────────────────────────
  /**
   * @param {Function} onPicked 选完（含复制/删除后）通知调用方重绘
   */
  function openSplitPicker(onPicked) {
    UI.openCustomSheet('训练计划', function (body) {
      drawSplitPicker(body, onPicked);
    }, function () {
      // 从弹层里直接进了编辑页：先等这层收干净，再切视图，
      // 否则弹层会盖在编辑页上面（而且返回键的层数会对不上）
      if (pendingEditor) {
        var id = pendingEditor;
        pendingEditor = null;
        openEditorNow(id);
        return;
      }
      if (onPicked) onPicked();
    });
  }

  function drawSplitPicker(body, onPicked) {
    body.innerHTML = '';
    var cur = Store.get('activeSplit');

    // 新建 / 从模板复制 两个入口
    var actions = el('div', 'plan-actions');
    var bNew = el('button', 'plan-btn', '＋ 新建空白计划');
    bNew.addEventListener('click', function () {
      var plan = Plans.create(null);
      Store.set('activeSplit', plan.id);
      Store.set('lastDayIndex', 0);
      // 先收起弹层，onClose 里再开编辑页
      pendingEditor = plan.id;
      UI.closeTop();
    });
    actions.appendChild(bNew);
    body.appendChild(actions);

    var builtin = global.BUILTIN_SPLITS;
    var custom = Plans.customs();

    body.appendChild(el('div', 'detail-label', '内置模板'));
    var l1 = el('div', 'picker-list');
    builtin.forEach(function (s) {
      l1.appendChild(splitRow(s, true, cur, onPicked));
    });
    body.appendChild(l1);

    body.appendChild(el('div', 'detail-label', '我的计划 (' + custom.length + ')'));
    if (!custom.length) {
      var empty = el('div', 'empty');
      empty.appendChild(el('p', null, '还没有自己的计划。'));
      empty.appendChild(el('p', null, '点上面的「新建空白计划」，或在内置模板上点「复制」。'));
      body.appendChild(empty);
      return;
    }
    var l2 = el('div', 'picker-list');
    custom.forEach(function (s) {
      l2.appendChild(splitRow(s, false, cur, onPicked));
    });
    body.appendChild(l2);
  }

  function splitRow(s, builtin, cur, onPicked) {
    var row = el('div', 'alt-item plan-row' + (s.id === cur ? ' picked' : ''));

    var info = el('div', 'split-info');
    info.appendChild(el('div', 'split-name', s.name));
    info.appendChild(el('div', 'split-desc',
      s.days.length + ' 个训练日 · ' + (s.desc || s.days.map(function (d) {
        return d.name;
      }).join(' / '))));
    row.appendChild(info);

    var btns = el('div', 'plan-row-btns');

    if (builtin) {
      var copy = el('button', 'plan-mini', '复制');
      copy.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var plan = Plans.create(s);
        Store.set('activeSplit', plan.id);
        Store.set('lastDayIndex', 0);
        pendingEditor = plan.id;
        UI.closeTop();
      });
      btns.appendChild(copy);
    } else {
      var edit = el('button', 'plan-mini', '编辑');
      edit.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openEditor(s.id);
      });
      btns.appendChild(edit);

      var del = el('button', 'plan-mini danger', '删除');
      del.addEventListener('click', function (ev) {
        ev.stopPropagation();
        confirmDelete(s, onPicked);
      });
      btns.appendChild(del);
    }
    row.appendChild(btns);

    if (s.id === cur) {
      row.appendChild(el('span', 'tag accent', '当前'));
    } else {
      row.addEventListener('click', function () {
        Store.set('activeSplit', s.id);
        Store.set('lastDayIndex', 0);
        UI.closeTop();     // 重绘交给 onClose
      });
    }
    return row;
  }

  function confirmDelete(plan, onPicked) {
    UI.openCustomSheet('删除计划', function (body) {
      body.innerHTML = '';
      body.appendChild(el('div', 'plan-note',
        '「' + plan.name + '」和它的 ' + plan.days.length + ' 个训练日会被删掉。已选的动作记录不影响。'));
      var row = el('div', 'plan-actions');
      var cancel = el('button', 'plan-btn', '取消');
      cancel.addEventListener('click', function () { UI.closeTop(); });
      var ok = el('button', 'plan-btn danger', '确认删除');
      ok.addEventListener('click', function () {
        Plans.remove(plan.id);
        // 删的正好是当前计划：退回第一套内置，否则训练页会指向一个不存在的 id
        if (Store.get('activeSplit') === plan.id) {
          Store.set('activeSplit', global.BUILTIN_SPLITS[0].id);
          Store.set('lastDayIndex', 0);
        }
        UI.closeAll();
        if (onPicked) onPicked();
      });
      row.appendChild(cancel);
      row.appendChild(ok);
      body.appendChild(row);
    });
  }

  // ── 计划编辑页 ───────────────────────────────────────
  /**
   * 打开计划编辑页。若当前还压着弹层（从「训练计划」弹层里点进来），
   * 先记下要开哪个，等弹层收起后由 onClose 再开 —— 否则弹层会盖住编辑页，
   * 而且多占一层历史，返回键要按两次才退得出来。
   */
  function openEditor(planId) {
    if (UI.isSheetOpen()) {
      pendingEditor = planId;
      UI.closeTop();
      return;
    }
    openEditorNow(planId);
  }

  function openEditorNow(planId) {
    var plan = Plans.getCustom(planId);
    if (!plan) return;          // 内置模板不可编辑，只能复制
    editing = plan;
    renderEditor();
    returnView = (UI.currentView && UI.currentView()) || 'train';
    UI.showView('plan');
    if (!pushed) {
      pushed = true;
      UI.pushView(function () {
        pushed = false;
        editing = null;
        UI.showView(returnView);
        if (returnView === 'train' && global.Train) Train.renderTrain();
        if (returnView === 'me' && global.Me) Me.render();
      });
    }
  }

  function closeEditor() {
    if (pushed) UI.closeTop();     // onPop 里负责切回原视图
    else UI.showView(returnView);
  }

  function persist() {
    if (!editing) return;
    editing = Plans.update(editing);
  }

  function renderEditor() {
    var body = $('#plan-body');
    body.innerHTML = '';
    if (!editing) return;

    // 计划名
    var nameWrap = el('div', 'plan-field');
    nameWrap.appendChild(el('div', 'detail-label', '计划名称'));
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'plan-input';
    nameInput.value = editing.name;
    nameInput.placeholder = '例如：周一三五 推拉腿';
    nameInput.maxLength = 24;
    nameInput.addEventListener('input', UI.debounce(function () {
      editing.name = nameInput.value.trim() || '我的训练计划';
      persist();
      $('#plan-sub').textContent = editing.days.length + ' 个训练日';
    }, 300));
    nameWrap.appendChild(nameInput);
    body.appendChild(nameWrap);

    $('#plan-name').textContent = '编辑计划';
    $('#plan-sub').textContent = editing.days.length + ' 个训练日';

    body.appendChild(el('div', 'detail-label', '训练日'));
    editing.days.forEach(function (day, i) {
      body.appendChild(dayCard(day, i));
    });

    var addDay = el('button', 'plan-btn wide', '＋ 添加训练日');
    addDay.addEventListener('click', function () {
      editing.days.push({
        name: '第 ' + (editing.days.length + 1) + ' 天',
        groups: [],
        targets: [],
        seeds: {},
      });
      persist();
      renderEditor();
    });
    body.appendChild(addDay);

    body.appendChild(el('div', 'plan-note',
      '肌群决定这天练哪些部位；备选动作是给这天预排的动作，进训练日会先铺出来，' +
      '到时候加、换、删都不会改回这里。'));
  }

  function dayCard(day, i) {
    var card = el('div', 'plan-day');

    // 头：序号 + 名字输入 + 删除
    var head = el('div', 'plan-day-head');
    head.appendChild(el('span', 'plan-day-idx', String(i + 1)));

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'plan-input flat';
    nameInput.value = day.name;
    nameInput.maxLength = 12;
    nameInput.addEventListener('input', UI.debounce(function () {
      day.name = nameInput.value.trim() || ('第 ' + (i + 1) + ' 天');
      persist();
    }, 300));
    head.appendChild(nameInput);

    var del = el('button', 'plan-mini danger', '删除');
    del.addEventListener('click', function () {
      if (editing.days.length <= 1) {
        toast('至少保留一个训练日');
        return;
      }
      editing.days.splice(i, 1);
      persist();
      renderEditor();
    });
    head.appendChild(del);
    card.appendChild(head);

    // 肌群（只到大类）
    card.appendChild(el('div', 'plan-label', '练哪些部位'));
    var chips = el('div', 'chip-row wrap plan-chips');
    Object.keys(Q.GROUPS).forEach(function (g) {
      var on = day.groups.indexOf(g) !== -1;
      var chip = el('button', 'chip' + (on ? ' active' : ''), Q.GROUPS[g].label);
      chip.addEventListener('click', function () {
        var at = day.groups.indexOf(g);
        if (at === -1) day.groups.push(g);
        else day.groups.splice(at, 1);
        persist();
        renderEditor();     // 肌群变了，动作区要跟着重算
      });
      chips.appendChild(chip);
    });
    card.appendChild(chips);

    // 备选动作
    var picked = Plans.seedPicks(day);
    card.appendChild(el('div', 'plan-label', '备选动作' + (picked.length ? ' (' + picked.length + ')' : '')));

    if (!picked.length) {
      card.appendChild(el('div', 'plan-hint', '还没排动作。可以先只选部位，练的时候再挑。'));
    } else {
      var list = el('div', 'plan-seeds');
      picked.forEach(function (id) {
        var e = Q.byId[id];
        if (!e) return;
        var row = el('div', 'alt-item');
        var info = el('div', 'picker-info');
        var nm = el('div', 'picker-name', e.name_zh || e.name);
        nm.dataset.id = id;      // 点名字看详情
        info.appendChild(nm);
        info.appendChild(el('div', 'picker-meta', Q.t(e.target) + ' · ' + Q.t(e.equipment)));
        row.appendChild(info);

        var rm = el('button', 'plan-mini danger', '移除');
        rm.addEventListener('click', function (ev) {
          ev.stopPropagation();
          removeSeed(day, id);
          persist();
          renderEditor();
        });
        row.appendChild(rm);
        list.appendChild(row);
      });
      card.appendChild(list);
    }

    var add = el('button', 'plan-mini add', '＋ 挑动作');
    add.addEventListener('click', function () {
      openSeedPicker(day);
    });
    card.appendChild(add);

    return card;
  }

  /** 从某天的种子里摘掉一个动作（seeds 按大类分组存） */
  function removeSeed(day, id) {
    var seeds = day.seeds || {};
    Object.keys(seeds).forEach(function (g) {
      var at = seeds[g].indexOf(id);
      if (at !== -1) seeds[g].splice(at, 1);
      if (!seeds[g].length) delete seeds[g];
    });
  }

  function addSeed(day, e) {
    var g = Q.TARGET_GROUP[e.target];
    if (!g) return false;
    // 选了别的部位的动作，就把那个部位一起加进来，不然这条动作会无处安放
    if (day.groups.indexOf(g) === -1) day.groups.push(g);
    day.seeds = day.seeds || {};
    var arr = day.seeds[g] || (day.seeds[g] = []);
    if (arr.indexOf(e.id) !== -1) return false;
    arr.push(e.id);
    return true;
  }

  // ── 备选动作挑选弹层 ─────────────────────────────────
  function openSeedPicker(day) {
    var picked = Plans.seedPicks(day);

    UI.openCustomSheet('挑备选动作', function (body) {
      body.innerHTML = '';

      var search = el('div', 'picker-search');
      var input = document.createElement('input');
      input.type = 'search';
      input.placeholder = '搜索全部 ' + Q.total + ' 个动作';
      input.autocomplete = 'off';
      search.appendChild(input);
      body.appendChild(search);

      var tip = el('div', 'plan-hint', '已选 ' + picked.length + ' 个。点「添加」放进备选，再点一次移出。');
      body.appendChild(tip);

      var listWrap = el('div', 'picker-list');
      body.appendChild(listWrap);

      function draw(q) {
        listWrap.innerHTML = '';
        var terms = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
        var shown = 0;

        // 有关键词就搜全库；没关键词只列当天部位的，避免一屏 1324 条
        var pool = terms.length ? Q.all.slice() : Q.all.filter(function (e) {
          var g = Q.TARGET_GROUP[e.target];
          return day.groups.indexOf(g) !== -1;
        });
        // 没搜索时按「器械越易得越靠前」排，和训练日的选动作弹层一致
        if (!terms.length) {
          pool.sort(function (a, b) {
            var d = Q.rankEquip(a.equipment) - Q.rankEquip(b.equipment);
            if (d) return d;
            return a.name < b.name ? -1 : 1;
          });
        }

        pool.forEach(function (e) {
          if (Q.isStretch(e)) return;
          if (terms.length) {
            var hay = (e.name + ' ' + (e.name_zh || '') + ' ' + e.equipment + ' ' +
              Q.t(e.equipment) + ' ' + Q.t(e.target)).toLowerCase();
            if (!terms.every(function (tm) { return hay.indexOf(tm) !== -1; })) return;
          }
          if (shown >= 80) return;
          shown++;
          listWrap.appendChild(seedRow(e, day, drawn));
        });

        if (!shown) {
          listWrap.appendChild(el('div', 'empty',
            terms.length ? '没有匹配的动作' : '这天还没选部位。先搜动作，或者回去勾几个部位。'));
        }
      }

      function drawn() {
        picked = Plans.seedPicks(day);
        persist();
        tip.textContent = '已选 ' + picked.length + ' 个。点「添加」放进备选，再点一次移出。';
        renderEditor();
      }

      input.addEventListener('input', UI.debounce(function () { draw(input.value); }, 150));
      draw('');

      // 点名字看详情（叠一层，返回回到这里）
      listWrap.addEventListener('click', function (ev) {
        var nm = ev.target.closest('.picker-name');
        if (!nm || !nm.dataset.id) return;
        ev.stopPropagation();
        UI.openSheet(nm.dataset.id);
      });

      // 打开时若一个部位都没选，直接把焦点给搜索框，省一次点击
      if (!day.groups.length) setTimeout(function () { input.focus(); }, 250);
    });
  }

  function seedRow(e, day, onChange) {
    var inSeed = Plans.seedPicks(day).indexOf(e.id) !== -1;
    var row = el('div', 'alt-item');
    var info = el('div', 'picker-info');
    var nm = el('div', 'picker-name', e.name_zh || e.name);
    nm.dataset.id = e.id;
    info.appendChild(nm);
    info.appendChild(el('div', 'picker-meta',
      Q.t(e.target) + ' · ' + Q.t(e.equipment) + ' · ' + Q.patLabel(e.pattern)));
    row.appendChild(info);

    var btn = el('button', 'picker-add' + (inSeed ? ' ghost' : ''), inSeed ? '移出' : '添加');
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (inSeed) removeSeed(day, e.id);
      else addSeed(day, e);
      onChange();
      // 就地换按钮文案，避免整屏重绘导致滚动位置跳动
      inSeed = !inSeed;
      btn.textContent = inSeed ? '移出' : '添加';
      btn.classList.toggle('ghost', inSeed);
      row.classList.toggle('picked', inSeed);
    });
    row.appendChild(btn);
    if (inSeed) row.classList.add('picked');
    return row;
  }

  // ── 小工具 ───────────────────────────────────────────
  // 提示条统一走 UI.toast，别在这里再养一个计时器
  var toast = UI.toast;

  function boot() {
    var back = $('#plan-back');
    if (back) back.addEventListener('click', closeEditor);
    var done = $('#plan-done');
    if (done) done.addEventListener('click', closeEditor);
  }

  global.Plan = {
    boot: boot,
    openSplitPicker: openSplitPicker,
    openEditor: openEditor,
    closeEditor: closeEditor,
  };
})(typeof window !== 'undefined' ? window : globalThis);
