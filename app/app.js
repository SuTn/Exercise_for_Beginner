/**
 * 应用入口：tab 切换 + Service Worker 注册。
 *
 * 历史返回全部交给 UI 那一层的层栈（见 app/ui.js）。这里不再单独
 * 监听 popstate —— 之前这里也挂了一个，和 UI 的监听器抢同一次返回，
 * 表现为「点添加后弹层不关、页面却回到训练页」。
 */
(function () {
  'use strict';

  var $ = UI.$;

  function bindTabs() {
    UI.$$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        // 切 tab 等于放弃上层页面/弹层，一次退干净
        UI.closeAll();
        UI.showView(tab.dataset.view);
        if (tab.dataset.view === 'train') Train.renderTrain();
        if (tab.dataset.view === 'checkin') Checkin.render({ resetMonth: true });
        if (tab.dataset.view === 'me') Me.render();
      });
    });

    $('#btn-all').addEventListener('click', function () {
      UI.closeAll();
      UI.showView('list');
    });
  }

  // ── SW ───────────────────────────────────────────────
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    // 只在 https 或 localhost 下注册；局域网 http 访问时浏览器不允许
    var secure = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!secure) return;
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {
      /* 注册失败不影响使用，只是没法离线 */
    });
  }

  function boot() {
    UI.init();
    bindTabs();
    Library.boot();
    Train.boot();
    Plan.boot();
    Checkin.boot();
    Me.boot();
    UI.showView('list');
    registerSW();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
