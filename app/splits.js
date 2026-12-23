/**
 * 训练拆分模板 + 用户自建计划。
 *
 * 训练日 = 一组肌群。条目可以是大类（chest）也可以是细分 target（triceps），
 * 这样「推日」能精确到三头，而不会把二头也带进来。
 *
 * 内置模板只读；用户的计划存在 Store.customSplits，和内置并列出现。
 * 两者的数据结构完全一致，所以训练页 / 训练日页 / 我的页都不用区分来源。
 *
 * 自定义计划多一个 seeds 字段：建计划时挑的备选动作，
 * 进训练日时作为初始草稿写进 picks，之后临场改动不回写计划。
 */
(function (global) {
  'use strict';

  /** 内置模板。不可编辑、不可删除，只能「复制为我的」 */
  var BUILTIN = [
    {
      id: 'ppl',
      name: '三分化 · 推 / 拉 / 腿',
      badge: 'PPL',
      desc: '最主流，每周 3-6 练',
      days: [
        { name: '推日', groups: ['chest', 'shoulder'], targets: ['triceps'] },
        { name: '拉日', groups: ['back'], targets: ['biceps', 'forearms'] },
        { name: '腿日', groups: ['legs', 'core'], targets: [] },
      ],
    },
    {
      id: 'split4',
      name: '四分化 · 胸 / 背 / 腿 / 肩臂',
      badge: '4 分化',
      desc: '每周 4 练，单部位更专注',
      days: [
        { name: '胸日', groups: ['chest'], targets: [] },
        { name: '背日', groups: ['back'], targets: [] },
        { name: '腿日', groups: ['legs'], targets: [] },
        { name: '肩臂日', groups: ['shoulder', 'arms'], targets: [] },
      ],
    },
    {
      id: 'split5',
      name: '五分化 · 胸 / 背 / 腿 / 肩 / 臂',
      badge: '5 分化',
      desc: '高频健身房练法，每周 5 练',
      days: [
        { name: '胸日', groups: ['chest'], targets: [] },
        { name: '背日', groups: ['back'], targets: [] },
        { name: '腿日', groups: ['legs'], targets: [] },
        { name: '肩日', groups: ['shoulder'], targets: [] },
        { name: '手臂日', groups: ['arms'], targets: [] },
      ],
    },
    {
      id: 'ul',
      name: '上下肢分化',
      badge: 'Up/Low',
      desc: '每周 4 练最省时，上下肢各两练',
      days: [
        { name: '上肢', groups: ['chest', 'back', 'shoulder', 'arms'], targets: [] },
        { name: '下肢 + 核心', groups: ['legs', 'core'], targets: [] },
      ],
    },
    {
      id: 'fb',
      name: '全身训练',
      badge: 'Full',
      desc: '每周 2-3 练，入门首选',
      days: [
        { name: '全身', groups: ['chest', 'back', 'legs', 'shoulder', 'core'], targets: [] },
      ],
    },
  ];

  // ── 读取 ────────────────────────────────────────────
  function customs() {
    var arr = global.Store ? global.Store.get('customSplits') : null;
    return Array.isArray(arr) ? arr : [];
  }

  function saveCustoms(arr) {
    global.Store.set('customSplits', arr);
  }

  /** 内置 + 自建，内置在前 */
  function all() {
    return BUILTIN.concat(customs());
  }

  function isBuiltin(id) {
    for (var i = 0; i < BUILTIN.length; i++) if (BUILTIN[i].id === id) return true;
    return false;
  }

  function byId(id) {
    var s = all();
    for (var i = 0; i < s.length; i++) if (s[i].id === id) return s[i];
    return s[0];
  }

  // ── 写 ──────────────────────────────────────────────
  function newId() {
    return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /** 深拷贝一份训练日，保证复制出来的计划跟内置不共享引用 */
  function cloneDays(days) {
    return (days || []).map(function (d) {
      var copy = {
        name: d.name,
        groups: (d.groups || []).slice(),
        targets: (d.targets || []).slice(),
      };
      if (d.seeds) {
        copy.seeds = {};
        Object.keys(d.seeds).forEach(function (k) {
          copy.seeds[k] = d.seeds[k].slice();
        });
      }
      return copy;
    });
  }

  /**
   * 新建计划。
   * @param {object} [from]  给了就从这套模板复制训练日，不给就是空白计划
   * @returns {object} 新计划
   */
  function create(from) {
    return save({
      name: from ? from.name + '（副本）' : '我的训练计划',
      badge: '自定义',
      desc: '',
      custom: true,
      days: from ? cloneDays(from.days) : [{ name: '第 1 天', groups: [], targets: [], seeds: {} }],
    });
  }

  /** 有 id 且已存在就覆盖，否则插入。返回存好的计划 */
  function save(plan) {
    plan.custom = true;
    plan.badge = '自定义';
    // desc 只放训练日名字；「N 个训练日」由展示方自己拼，避免重复
    plan.desc = plan.days.map(function (d) { return d.name; }).join(' / ');
    if (!plan.id) plan.id = newId();

    // 种子只保留「这一天还选着的大类」下的动作，避免改完肌群留下孤儿
    plan.days.forEach(function (d) {
      var seeds = d.seeds || {};
      var kept = {};
      Object.keys(seeds).forEach(function (g) {
        if ((d.groups || []).indexOf(g) === -1) return;
        kept[g] = seeds[g].filter(function (id) {
          var e = global.Q && global.Q.byId[id];
          return !!e && !global.Q.isStretch(e);
        });
      });
      d.seeds = kept;
    });

    var arr = customs();
    var idx = -1;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === plan.id) idx = i;
    if (idx === -1) arr.push(plan);
    else arr[idx] = plan;
    saveCustoms(arr);
    return plan;
  }

  function update(plan) { return save(plan); }

  function remove(id) {
    var arr = customs().filter(function (p) { return p.id !== id; });
    saveCustoms(arr);
  }

  function getCustom(id) {
    var arr = customs();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  // ── 训练日 → target ─────────────────────────────────
  /**
   * 训练日实际覆盖的 target 列表（去重，保持大类声明顺序）。
   * targets 里若已被某个大类包含，不重复出现。
   */
  function dayTargets(day) {
    var out = [];
    var seen = {};
    var GROUPS = (global.Q && global.Q.GROUPS) || {};

    (day.groups || []).forEach(function (g) {
      var def = GROUPS[g];
      if (!def) return;
      def.targets.forEach(function (tg) {
        if (seen[tg]) return;
        seen[tg] = 1;
        out.push({ target: tg, group: g });
      });
    });

    (day.targets || []).forEach(function (tg) {
      if (seen[tg]) return;
      seen[tg] = 1;
      out.push({ target: tg, group: null });
    });

    return out;
  }

  /**
   * 这一天的种子动作（建计划时挑的备选），铺平成动作 id 数组。
   * seeds 按大类分组存，这里不关心分组，直接铺平。
   * 只保留真实存在、且不是拉伸的动作，防止数据集变动后留下脏 id。
   */
  function seedPicks(day) {
    var out = [];
    var seen = {};
    var seeds = day && day.seeds;
    if (!seeds) return out;
    Object.keys(seeds).forEach(function (g) {
      (seeds[g] || []).forEach(function (id) {
        var e = global.Q && global.Q.byId[id];
        if (!e || seen[id]) return;
        if (global.Q.isStretch(e)) return;
        seen[id] = 1;
        out.push(id);
      });
    });
    return out;
  }

  global.BUILTIN_SPLITS = BUILTIN;
  global.SPLITS = BUILTIN;          // 兼容旧引用：只指内置
  global.allSplits = all;
  global.splitById = byId;
  global.isBuiltinSplit = isBuiltin;
  global.dayTargets = dayTargets;
  global.seedPicks = seedPicks;

  global.Plans = {
    all: all,
    customs: customs,
    byId: byId,
    create: create,
    update: update,
    remove: remove,
    getCustom: getCustom,
    isBuiltin: isBuiltin,
    seedPicks: seedPicks,
    dayTargets: dayTargets,
  };
})(typeof window !== 'undefined' ? window : globalThis);
