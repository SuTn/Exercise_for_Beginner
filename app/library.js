/**
 * 动作库视图：搜索 + 大类/细分/模式筛选 + 列表 + 详情。
 */
(function () {
  'use strict';

  var PAGE = 40;
  var state = {
    q: '',
    groups: [],
    targets: [],
    showTargetsFor: null,
    patterns: [],
    rendered: PAGE,
    list: [],
  };

  var $ = UI.$, $$ = UI.$$, el = UI.el;

  var listEl, countEl, searchEl, chipsEl, subChipsEl, patternChipsEl;

  function buildChips() {
    chipsEl.innerHTML = '';
    var counts = Q.countByGroup();

    var all = el('button', 'chip' + (state.groups.length === 0 ? ' active' : ''), '全部');
    all.dataset.group = '';
    chipsEl.appendChild(all);

    Object.keys(Q.GROUPS).forEach(function (g) {
      if (!counts[g]) return;
      var label = Q.GROUPS[g].label;
      var chip = el('button', 'chip' + (state.groups[0] === g ? ' active' : ''), label + ' ' + counts[g]);
      chip.dataset.group = g;
      chipsEl.appendChild(chip);
    });

    scrollActiveIntoView(chipsEl);
  }

  // 横向 chip 行：把 active 那个滚到可视区
  function scrollActiveIntoView(row) {
    if (!row) return;
    var act = row.querySelector('.chip.active');
    if (!act) return;
    requestAnimationFrame(function () {
      var left = act.offsetLeft - row.clientWidth / 2 + act.offsetWidth / 2;
      row.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    });
  }

  function buildSubChips() {
    if (!subChipsEl) return;
    var g = state.showTargetsFor;
    subChipsEl.innerHTML = '';
    if (!g) { subChipsEl.classList.add('hidden'); return; }
    subChipsEl.classList.remove('hidden');

    Q.GROUPS[g].targets.forEach(function (tg) {
      var n = Q.all.filter(function (e) { return e.target === tg; }).length;
      if (!n) return;
      var chip = el('button', 'chip' + (state.targets[0] === tg ? ' active' : ''), Q.t(tg) + ' ' + n);
      chip.dataset.target = tg;
      subChipsEl.appendChild(chip);
    });
  }

  // 动作模式 chips：按当前大类/细分收窄后出现，多选为「或」
  var PAT_ORDER = [
    'h_push', 'fly', 'v_push', 'lateral_raise', 'front_raise', 'rear_fly', 'upright_row',
    'v_pull', 'h_pull', 'pullover', 'shrug', 'hyper',
    'curl', 'tri_ext', 'wrist',
    'squat', 'hinge', 'lunge', 'leg_ext', 'leg_curl', 'calf_raise',
    'hip_abduct', 'hip_adduct', 'hip_ext', 'hip_rot', 'bridge', 'plyo', 'olympic', 'carry',
    'crunch', 'leg_raise', 'rotation', 'side_bend', 'plank',
    'scapular', 'cardio', 'stretch',
  ];

  function buildPatternChips() {
    if (!patternChipsEl) return;
    patternChipsEl.innerHTML = '';

    if (!state.groups.length && !state.q) {
      patternChipsEl.classList.add('hidden');
      return;
    }

    var base = Q.filter({ q: state.q, groups: state.groups, targets: state.targets });
    var counts = {};
    base.forEach(function (e) { if (e.pattern) counts[e.pattern] = (counts[e.pattern] || 0) + 1; });

    var keys = PAT_ORDER.filter(function (p) { return counts[p]; });
    if (keys.length < 2) { patternChipsEl.classList.add('hidden'); return; }

    patternChipsEl.classList.remove('hidden');

    var all = el('button', 'chip' + (state.patterns.length === 0 ? ' active' : ''), '全部动作类型');
    all.dataset.pattern = '';
    patternChipsEl.appendChild(all);

    keys.forEach(function (p) {
      var on = state.patterns.indexOf(p) !== -1;
      var chip = el('button', 'chip' + (on ? ' active' : ''), Q.patLabel(p) + ' ' + counts[p]);
      chip.dataset.pattern = p;
      patternChipsEl.appendChild(chip);
    });
  }

  function apply() {
    state.list = Q.filter({
      q: state.q,
      groups: state.groups,
      targets: state.targets,
      patterns: state.patterns,
    });
    state.rendered = PAGE;
    renderList();
    countEl.textContent = state.list.length + ' 个动作';
  }

  function renderList() {
    listEl.innerHTML = '';

    if (!state.list.length) {
      var empty = el('div', 'empty');
      empty.appendChild(el('div', 'empty-icon', '🔍'));
      empty.appendChild(el('p', null, '没找到匹配的动作'));
      listEl.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    state.list.slice(0, state.rendered).forEach(function (e) {
      frag.appendChild(UI.makeCard(e));
    });
    listEl.appendChild(frag);
    UI.observeImages();

    if (state.list.length > state.rendered) {
      var more = el('button', 'load-more',
        '显示更多（还有 ' + (state.list.length - state.rendered) + ' 个）');
      more.addEventListener('click', function () {
        state.rendered += PAGE;
        renderList();
      });
      listEl.appendChild(more);
    }
  }

  function bind() {
    var onSearch = UI.debounce(function () {
      state.q = searchEl.value;
      $('.search-clear').classList.toggle('visible', state.q.length > 0);
      state.patterns = [];
      buildPatternChips();
      apply();
    }, 180);
    searchEl.addEventListener('input', onSearch);

    $('.search-clear').addEventListener('click', function () {
      searchEl.value = '';
      state.q = '';
      state.patterns = [];
      $('.search-clear').classList.remove('visible');
      buildPatternChips();
      apply();
      searchEl.focus();
    });

    chipsEl.addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-group]');
      if (!chip) return;
      var g = chip.dataset.group;

      if (g === '' || state.groups[0] === g) {
        state.groups = [];
        state.targets = [];
        state.showTargetsFor = null;
      } else {
        state.groups = [g];
        state.targets = [];
        state.showTargetsFor = Q.GROUPS[g].targets.length > 1 ? g : null;
      }
      state.patterns = [];
      buildChips();
      buildSubChips();
      buildPatternChips();
      apply();
    });

    subChipsEl.addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-target]');
      if (!chip) return;
      var tg = chip.dataset.target;
      state.targets = state.targets[0] === tg ? [] : [tg];
      state.patterns = [];
      buildSubChips();
      buildPatternChips();
      apply();
    });

    patternChipsEl.addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-pattern]');
      if (!chip) return;
      var p = chip.dataset.pattern;
      if (p === '') {
        state.patterns = [];
      } else {
        var i = state.patterns.indexOf(p);
        if (i === -1) state.patterns.push(p);
        else state.patterns.splice(i, 1);
      }
      buildPatternChips();
      apply();
    });

    listEl.addEventListener('click', function (ev) {
      var card = ev.target.closest('.card');
      if (card) UI.openSheet(card.dataset.id);
    });
  }

  function boot() {
    listEl = $('#list');
    countEl = $('#count');
    searchEl = $('#search');
    chipsEl = $('#chips');
    subChipsEl = $('#subchips');
    patternChipsEl = $('#patternchips');

    buildChips();
    buildSubChips();
    buildPatternChips();
    apply();
    bind();
  }

  window.Library = { boot: boot };
})();
