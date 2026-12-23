/**
 * 本地存储封装。
 *
 * 只做三件事：读写带默认值的对象、版本迁移、出错时静默降级
 * （隐私模式下 localStorage 可能直接抛错，不能让它把整个 App 拖垮）。
 */
(function (global) {
  'use strict';

  var KEY = 'fitguide.v1';
  var VERSION = 1;

  var DEFAULTS = {
    version: VERSION,
    activeSplit: 'ppl',      // ppl | split4 | split5 | ul | fb
    lastDayIndex: 0,         // 上次练到第几天
    favorites: [],           // 收藏的动作 id
    hideStretch: false,      // 训练页是否收起拉伸区
    picks: {},               // 训练日已选动作：{ 'ppl:0': ['0001', ...] }
    customSplits: [],        // 用户自建的训练计划，结构见 splits.js
    checkins: {},            // 打卡记录：{ 'YYYY-MM-DD': { splitId, ... } }
  };

  var cache = null;

  /**
   * 拷贝默认值。
   *
   * 必须拷贝：DEFAULTS 是模块级的唯一对象，直接把它的引用发出去，
   * 任何一处 push / 赋值都会永久改写默认值本身。表现为
   * localStorage.clear() + Store._reset() 之后旧收藏还在 —— 因为
   * 那条数据压根不是从 localStorage 读出来的，而是活在 DEFAULTS 里。
   */
  function cloneDefault(v) {
    if (Array.isArray(v)) return v.slice();
    if (v && typeof v === 'object') return JSON.parse(JSON.stringify(v));
    return v;
  }

  function read() {
    if (cache) return cache;
    var raw = null;
    try { raw = global.localStorage.getItem(KEY); } catch (e) { raw = null; }
    var data = null;
    if (raw) {
      try { data = JSON.parse(raw); } catch (e) { data = null; }
    }
    if (!data || typeof data !== 'object') data = {};
    // 补默认值；版本不同就整体保留能对上的字段。
    // 默认值一律深拷贝，不能把 DEFAULTS 的引用发出去（见 cloneDefault）。
    var out = {};
    for (var k in DEFAULTS) out[k] = cloneDefault((k in data) ? data[k] : DEFAULTS[k]);
    out.version = VERSION;
    cache = out;
    return out;
  }

  function save() {
    if (!cache) return;
    try { global.localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* 存不下就算了 */ }
  }

  function get(k) { return read()[k]; }

  function set(k, v) {
    var d = read();
    d[k] = v;
    save();
  }

  /** 收藏切换，返回切换后的状态 */
  function toggleFav(id) {
    var d = read();
    var i = d.favorites.indexOf(id);
    if (i === -1) d.favorites.push(id);
    else d.favorites.splice(i, 1);
    save();
    return i === -1;
  }

  function isFav(id) {
    return read().favorites.indexOf(id) !== -1;
  }

  global.Store = {
    get: get,
    set: set,
    toggleFav: toggleFav,
    isFav: isFav,
    _reset: function () { cache = null; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
