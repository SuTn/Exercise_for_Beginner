/**
 * 「我的」视图：收藏、当前拆分、数据统计。
 *
 * 首版只读展示 + 收藏管理，训练记录（重量/组数）留给下一版。
 */
(function () {
  'use strict';

  var $ = UI.$, $$ = UI.$$, el = UI.el;

  function render() {
    var bodyEl = $('#me-body');
    bodyEl.innerHTML = '';

    var split = window.splitById(Store.get('activeSplit'));

    // 概览
    var ov = el('div', 'me-overview');
    ov.appendChild(statBox(String(Q.total), '动作总数'));
    ov.appendChild(statBox(String(Store.get('favorites').length), '收藏'));
    ov.appendChild(statBox(split.badge, '当前拆分'));
    bodyEl.appendChild(ov);

    // 打卡摘要：独立一行，不塞进上面 3 格网格（加第 4 格会掉行且左边空两格）
    bodyEl.appendChild(makeCheckinRow());

    // 当前拆分
    bodyEl.appendChild(el('div', 'detail-label', '当前计划'));
    var sc = el('div', 'me-split');
    sc.appendChild(el('div', 'split-name', split.name));
    sc.appendChild(el('div', 'split-desc', split.days.map(function (d) { return d.name; }).join(' → ')));
    bodyEl.appendChild(sc);

    // 我的训练计划
    var mine = Plans.customs();
    bodyEl.appendChild(el('div', 'detail-label', '我的训练计划 (' + mine.length + ')'));
    if (!mine.length) {
      var emptyPlan = el('div', 'empty');
      emptyPlan.appendChild(el('p', null, '还没有自建计划。'));
      emptyPlan.appendChild(el('p', null, '可以新建，也可以从内置模板复制一份再改。'));
      bodyEl.appendChild(emptyPlan);
    } else {
      var pl = el('div', 'fav-list');
      mine.forEach(function (p) {
        var row = el('div', 'alt-item plan-row');
        var info = el('div', 'split-info');
        info.appendChild(el('div', 'split-name', p.name));
        // desc 就是训练日名字串，不再前置「N 个训练日」，免得跟名字重复
        info.appendChild(el('div', 'split-desc',
          p.days.map(function (d) { return d.name; }).join(' / ')));
        row.appendChild(info);
        var go = el('button', 'plan-mini', '编辑');
        go.addEventListener('click', function () { Plan.openEditor(p.id); });
        row.appendChild(go);
        if (p.id === split.id) row.appendChild(el('span', 'tag accent', '当前'));
        pl.appendChild(row);
      });
      bodyEl.appendChild(pl);
    }

    var manage = el('button', 'plan-btn wide', '管理训练计划');
    manage.addEventListener('click', function () {
      Plan.openSplitPicker(render);
    });
    bodyEl.appendChild(manage);

    // 收藏列表
    var favs = Store.get('favorites');
    bodyEl.appendChild(el('div', 'detail-label', '我的收藏 (' + favs.length + ')'));
    if (!favs.length) {
      bodyEl.appendChild(el('div', 'empty',
        '还没有收藏。在动作详情页右上角点心形收藏，练的时候方便找。'));
    } else {
      var list = el('div', 'fav-list');
      favs.forEach(function (id) {
        var e = Q.byId[id];
        if (!e) return;
        list.appendChild(UI.makeCard(e, {
          actionText: '移除',
          onAction: function () {
            Store.toggleFav(id);
            render();
          },
        }));
      });
      bodyEl.appendChild(list);
      UI.observeImages();
    }

    // 关于
    bodyEl.appendChild(el('div', 'detail-label', '关于'));
    var about = el('div', 'me-about');
    about.innerHTML =
      '<p>数据来自 <b>exercises-dataset</b>，动作演示图 © Gym visual。</p>' +
      '<p>共 ' + Q.total + ' 个动作，' + Object.keys(Q.GROUPS).length + ' 个大类，' +
      '19 个精细肌肉，39 种动作模式。</p>' +
      '<p>本版本为训练闭环首版：可选拆分、挑动作、看拉伸，暂不记录重量组数。</p>';
    bodyEl.appendChild(about);
  }

  function statBox(num, label) {
    var b = el('div', 'stat-box');
    b.appendChild(el('div', 'stat-num', num));
    b.appendChild(el('div', 'stat-label', label));
    return b;
  }

  /** 「已连续打卡 5 天 · 累计 12 次 ›」，点整行跳到打卡 tab */
  function makeCheckinRow() {
    var s = Checkin.summary();
    var row = el('button', 'me-checkin');
    var txt = s.streak > 0
      ? '已连续打卡 ' + s.streak + ' 天 · 累计 ' + s.total + ' 次'
      : (s.total > 0 ? '累计打卡 ' + s.total + ' 次' : '还没有打卡记录');
    row.appendChild(el('span', 'me-checkin-text', txt));
    row.appendChild(el('span', 'me-checkin-go', '›'));
    row.addEventListener('click', function () {
      UI.closeAll();
      UI.showView('checkin');
      Checkin.render({ resetMonth: true });
    });
    return row;
  }

  function boot() { render(); }

  window.Me = { boot: boot, render: render };
})();
