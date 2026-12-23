/**
 * 查询层：把 196 KB 的精简索引整理成可搜索、可筛选、可推荐的结构。
 * 只做数据运算，不碰 DOM —— 便于在 node 里直接测。
 */
(function (global) {
  'use strict';

  var F = global.EXERCISE_FIELDS;
  var raw = global.EXERCISES;

  // ── 中文映射 ───────────────────────────────────────────
  // 沿用原 index.html 里的词表，补上大类与细分 target。
  var ZH = {
    // 部位（category / body_part 同值）
    'back': '背部', 'cardio': '有氧', 'chest': '胸部',
    'lower arms': '前臂', 'lower legs': '小腿', 'neck': '颈部',
    'shoulders': '肩部', 'upper arms': '上臂', 'upper legs': '大腿', 'waist': '腰部',

    // 器械
    'assisted': '辅助', 'band': '弹力带', 'barbell': '杠铃',
    'body weight': '自重', 'bosu ball': '波速球', 'cable': '绳索',
    'dumbbell': '哑铃', 'elliptical machine': '椭圆机',
    'ez barbell': '曲杠', 'hammer': '锤式', 'kettlebell': '壶铃',
    'leverage machine': '杠杆机', 'medicine ball': '药球',
    'olympic barbell': '奥林匹克杠铃', 'resistance band': '阻力带',
    'roller': '滚轮', 'rope': '跳绳', 'skierg machine': '滑雪机',
    'sled machine': '雪橇机', 'smith machine': '史密斯机',
    'stability ball': '稳定球', 'stationary bike': '固定单车',
    'stepmill machine': '踏步机', 'tire': '轮胎', 'trap bar': '六角杠铃',
    'upper body ergometer': '上肢测力计', 'weighted': '负重',
    'wheel roller': '健腹轮',

    // 目标肌群（细分）
    'abductors': '外展肌', 'abs': '腹肌', 'adductors': '内收肌',
    'biceps': '肱二头肌', 'calves': '腓肠肌',
    'cardiovascular system': '心血管系统', 'delts': '三角肌',
    'forearms': '前臂', 'glutes': '臀肌', 'hamstrings': '腘绳肌',
    'lats': '背阔肌', 'levator scapulae': '肩胛提肌',
    'pectorals': '胸肌', 'quads': '股四头肌',
    'serratus anterior': '前锯肌', 'spine': '脊柱',
    'traps': '斜方肌', 'triceps': '肱三头肌', 'upper back': '上背',

    // 次要肌群（secondary_muscles 里出现的另一种叫法，数据源用词不统一）
    'quadriceps': '股四头肌', 'abdominals': '腹肌', 'lower abs': '下腹',
    'obliques': '腹斜肌', 'hip flexors': '髋屈肌', 'lower back': '下背',
    'rhomboids': '菱形肌', 'trapezius': '斜方肌', 'deltoids': '三角肌',
    'rear deltoids': '三角肌后束', 'brachialis': '肱肌',
    'latissimus dorsi': '背阔肌', 'upper chest': '上胸',
    'rotator cuff': '肩袖', 'sternocleidomastoid': '胸锁乳突肌',
    'grip muscles': '握力肌群', 'inner thighs': '大腿内侧',
    'ankles': '踝部', 'ankle stabilizers': '踝稳定肌', 'feet': '足部',
    'wrists': '腕部', 'wrist flexors': '腕屈肌', 'wrist extensors': '腕伸肌',
    'hands': '手部', 'soleus': '比目鱼肌', 'shins': '小腿前侧',
    'groin': '腹股沟',

    // 肌群大类
    'chest': '胸部', 'shoulder': '肩部', 'arms': '手臂',
    'legs': '腿部', 'core': '核心',
  };
  // chest/shoulders/back 等在上表已出现，大类名单独再覆盖，避免和 category 冲突
  ZH['chest'] = '胸部';
  ZH['shoulder'] = '肩部';
  ZH['arms'] = '手臂';
  ZH['legs'] = '腿部';
  ZH['core'] = '核心';
  ZH['cardio'] = '有氧';

  function t(key) { return ZH[key] || key; }

  // ── 大类 → 细分 target ─────────────────────────────────
  // 已按真实数据核对：每个大类覆盖的动作数见注释。
  var GROUPS = {
    chest:    { label: '胸部',   targets: ['pectorals', 'serratus anterior'] },            // 163
    back:     { label: '背部',   targets: ['lats', 'upper back', 'spine', 'traps'] },       // 203
    shoulder: { label: '肩部',   targets: ['delts', 'levator scapulae'] },                  // 145
    arms:     { label: '手臂',   targets: ['biceps', 'triceps', 'forearms'] },              // 329
    legs:     { label: '腿部',   targets: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] }, // 286
    core:     { label: '核心',   targets: ['abs'] },                                        // 169
    cardio:   { label: '有氧',   targets: ['cardiovascular system'] },                      // 29
  };

  // target → 所属大类（traps 同时在背与肩，取先声明的：背部）
  var TARGET_GROUP = {};
  Object.keys(GROUPS).forEach(function (g) {
    GROUPS[g].targets.forEach(function (tg) {
      if (!TARGET_GROUP[tg]) TARGET_GROUP[tg] = g;
    });
  });

  // ── 动作模式 / 肌肉束 ─────────────────────────────────
  // 数据由 build_patterns.js 生成到 app/patterns.js：
  //   PAT_META.patterns  模式 id → 中文名
  //   PAT_META.heads     target → { zh, heads }
  //   PAT_ITEMS          [[id, pattern, {target: [head,...]}]]
  var PMETA = global.PAT_META || { patterns: {}, heads: {} };
  var PITEMS = global.PAT_ITEMS || [];

  var patOf = {};   // id → pattern
  var headsOf = {}; // id → { target: [head] }
  PITEMS.forEach(function (row) {
    patOf[row[0]] = row[1];
    headsOf[row[0]] = row[2] || {};
  });

  // 挂到每条动作上，便于 UI 直接用（list 建好后再挂，见下方）
  function attachPatterns() {
    list.forEach(function (e) {
      e.pattern = patOf[e.id] || null;
      e.heads = headsOf[e.id] || null;
    });
  }

  /** 模式中文名 */
  function patLabel(p) { return (PMETA.patterns && PMETA.patterns[p]) || p || ''; }

  /** 某条动作的束中文名列表，如 ['前束'] */
  function headLabels(e) {
    if (!e.heads) return [];
    var out = [];
    for (var tgt in e.heads) {
      var def = PMETA.heads[tgt];
      if (!def) continue;
      var hs = e.heads[tgt];
      if (!hs || !hs.length) continue;
      hs.forEach(function (h) {
        var z = def.heads[h];
        if (z) out.push(def.zh + z);   // 三角肌 + 前束
      });
    }
    return out;
  }

  /** 模式分布统计：{ pattern: count } */
  function countByPattern() {
    var out = {};
    list.forEach(function (e) { if (e.pattern) out[e.pattern] = (out[e.pattern] || 0) + 1; });
    return out;
  }

  /** 某 target 的束分布：{ head: count }，key 用 'target:head' */
  function countByHead(target) {
    var out = {};
    list.forEach(function (e) {
      var hs = e.heads && e.heads[target];
      if (!hs) return;
      if (!hs.length) { out['__none'] = (out['__none'] || 0) + 1; return; }
      hs.forEach(function (h) {
        var k = target + ':' + h;
        out[k] = (out[k] || 0) + 1;
      });
    });
    return out;
  }

  /** 按模式筛选（多选为「或」） */
  function byPattern(ids) {
    if (!ids || !ids.length) return list;
    var s = new Set(ids);
    return list.filter(function (e) { return s.has(e.pattern); });
  }

  // ── 建索引 ────────────────────────────────────────────
  var list = raw.map(function (row) {
    var o = {};
    for (var i = 0; i < F.length; i++) o[F[i]] = row[i];
    o.group = TARGET_GROUP[o.target] || null;
    return o;
  });

  var byId = {};
  list.forEach(function (e) { byId[e.id] = e; });

  // list 建好后挂上模式/束
  attachPatterns();

  function norm(v) {
    return String(v || '').normalize('NFKC').toLowerCase().trim();
  }

  // 预建搜索串：英文名 + 中文名 + 部位 + 器械 + 目标 + 大类 + 动作模式 + 肌肉束。
  // 加上模式和束后，"前束""侧平举"这类词也能直接搜到。
  list.forEach(function (e) {
    e._idx = norm([
      e.name, e.name_zh,
      e.category, t(e.category),
      e.equipment, t(e.equipment),
      e.target, t(e.target),
      e.group || '', e.group ? t(e.group) : '',
      patLabel(e.pattern),
      headLabels(e).join(' '),
    ].join(' '));
    e._compact = e._idx.replace(/\s+/g, '');
  });

  // ── 筛选 ──────────────────────────────────────────────
  /**
   * @param {object} opt
   * @param {string}   opt.q         搜索词
   * @param {string[]} opt.groups    大类过滤
   * @param {string[]} opt.targets   细分 target 过滤
   * @param {string[]} opt.patterns  动作模式过滤（多选为「或」）
   * @param {string[]} opt.equipment 器械过滤
   * @param {boolean}  opt.stretchOnly 只看拉伸
   */
  function filter(opt) {
    opt = opt || {};
    var q = norm(opt.q);
    var terms = q.split(/\s+/).filter(Boolean);
    var compact = q.replace(/\s+/g, '');
    var gs = opt.groups && opt.groups.length ? new Set(opt.groups) : null;
    var ts = opt.targets && opt.targets.length ? new Set(opt.targets) : null;
    var ps = opt.patterns && opt.patterns.length ? new Set(opt.patterns) : null;
    var es = opt.equipment && opt.equipment.length ? new Set(opt.equipment) : null;

    return list.filter(function (e) {
      if (opt.stretchOnly && !isStretch(e)) return false;
      if (gs && !gs.has(e.group)) return false;
      if (ts && !ts.has(e.target)) return false;
      if (ps && !ps.has(e.pattern)) return false;
      if (es && !es.has(e.equipment)) return false;
      if (q) {
        var hitTerm = terms.every(function (tm) { return e._idx.indexOf(tm) !== -1; });
        var hitCompact = compact && e._compact.indexOf(compact) !== -1;
        if (!hitTerm && !hitCompact) return false;
      }
      return true;
    });
  }

  // ── 拉伸 ──────────────────────────────────────────────
  // 以 build_patterns.js 判定的 pattern 为准（74 条），它是名称正则的超集：
  // 额外覆盖 "toe touch" "yoga pose" "hamstring" 这类不含 stretch 字样的动作。
  // 名称正则留作兜底，防止 patterns.js 缺失时全盘失效。
  function isStretch(e) {
    if (e.pattern) return e.pattern === 'stretch';
    return /stretch|mobility|flexib|toe touch|yoga|pose/i.test(e.name);
  }

  // ── 替代推荐 ──────────────────────────────────────────
  // 同 target、不同器械 → 候选。排序：自重 → 哑铃 → 绳索 → 其他。
  var EQUIP_RANK = {
    'body weight': 0, 'assisted': 1,
    'dumbbell': 2, 'barbell': 3, 'ez barbell': 4, 'olympic barbell': 5,
    'cable': 6, 'smith machine': 7, 'leverage machine': 8,
  };
  function rankEquip(eq) {
    return eq in EQUIP_RANK ? EQUIP_RANK[eq] : 50;
  }
  /**
   * 找替代动作。
   * @param {string} id     当前动作
   * @param {number} limit  返回条数
   * @returns {{items: object[], degraded: boolean}}
   */
  function alternatives(id, limit) {
    limit = limit || 12;
    var cur = byId[id];
    if (!cur) return { items: [], degraded: false };

    var sameTarget = list.filter(function (e) {
      return e.target === cur.target && e.id !== cur.id && !isStretch(e);
    });

    if (sameTarget.length > 0) {
      sameTarget.sort(function (a, b) {
        var d = rankEquip(a.equipment) - rankEquip(b.equipment);
        if (d) return d;
        return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      });
      return { items: sameTarget.slice(0, limit), degraded: false };
    }

    // 退化：同大类里器械不同的动作
    var sameGroup = list.filter(function (e) {
      return e.group === cur.group && e.id !== cur.id && !isStretch(e);
    });
    sameGroup.sort(function (a, b) {
      return rankEquip(a.equipment) - rankEquip(b.equipment);
    });
    return { items: sameGroup.slice(0, limit), degraded: true };
  }

  // ── 统计 ──────────────────────────────────────────────
  function countByGroup() {
    var out = {};
    Object.keys(GROUPS).forEach(function (g) { out[g] = 0; });
    list.forEach(function (e) { if (e.group) out[e.group]++; });
    return out;
  }

  function count(targetOrId) {
    return list.filter(function (e) { return e.target === (byId[targetOrId] ? byId[targetOrId].target : targetOrId); }).length;
  }

  // ── 导出 ──────────────────────────────────────────────
  global.Q = {
    all: list,
    byId: byId,
    GROUPS: GROUPS,
    TARGET_GROUP: TARGET_GROUP,
    t: t,
    norm: norm,
    filter: filter,
    isStretch: isStretch,
    alternatives: alternatives,
    countByGroup: countByGroup,
    count: count,
    total: list.length,

    // 动作模式 / 肌肉束
    PAT_META: PMETA,
    patLabel: patLabel,
    headLabels: headLabels,
    countByPattern: countByPattern,
    countByHead: countByHead,
    byPattern: byPattern,

    // 训练页用
    rankEquip: rankEquip,
    byTarget: function (target, inclStretch) {
      return list.filter(function (e) {
        if (e.target !== target) return false;
        return inclStretch ? true : !isStretch(e);
      });
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
