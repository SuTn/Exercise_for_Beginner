/**
 * 公共 UI：DOM 工具、动作卡片、弹层栈、图片懒加载、视图切换。
 *
 * 历史栈只有这一处监听 popstate，所有「一层」都由这里推：
 *   训练日页  → sheet:false 的层
 *   任何弹层  → sheet:true 的层
 * 一次 pushState 对应一层，返回键一次只退一层，退到栈空才真正关闭。
 * 以前 ui.js 和 app.js 各挂一个 popstate，点「添加」后弹层没关、
 * 页面却先跳回训练页，就是两个监听器抢同一次返回导致的。
 */
(function (global) {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, a); }, ms);
    };
  }

  // ── 提示条 ───────────────────────────────────────────
  // 全局共用一个 #toast 节点，连续触发时重置计时，避免两条消息互相截断。
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  function imgUrl(e) { return e.image; }
  function gifUrl(e) { return e.gif_url; }

  // ── 视图切换 ─────────────────────────────────────────
  // list / train / me 对应 tabbar；day 是训练日二级页，tab 仍高亮「训练」。
  var currentView = 'list';

  function showView(name) {
    currentView = name;
    $$('.view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + name);
    });
    // day / plan 是训练 tab 下的二级页，底部高亮仍留在「训练」
    var tabFor = (name === 'day' || name === 'plan') ? 'train' : name;
    $$('.tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.view === tabFor);
    });
    var main = $('#main');
    if (main) main.scrollTop = 0;
    global.scrollTo(0, 0);
  }

  function currentViewName() { return currentView; }

  // ── 图片懒加载 ───────────────────────────────────────
  var imgObserver;
  function observeImages() {
    if (!imgObserver) {
      imgObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var img = en.target;
          imgObserver.unobserve(img);
          if (!img.dataset.src) return;
          img.src = img.dataset.src;
          img.addEventListener('load', function () { img.classList.add('loaded'); }, { once: true });
          img.addEventListener('error', function () { img.remove(); }, { once: true });
        });
      }, { rootMargin: '400px' });
    }
    $$('.card-thumb img, .fav-thumb img').forEach(function (img) {
      if (img.dataset.observed) return;
      img.dataset.observed = '1';
      imgObserver.observe(img);
    });
  }

  // ── 动作卡片 ─────────────────────────────────────────
  function makeCard(e, opt) {
    opt = opt || {};
    var card = el('div', 'card');
    card.dataset.id = e.id;

    var thumb = el('div', 'card-thumb');
    var img = document.createElement('img');
    img.dataset.src = imgUrl(e);
    img.alt = '';
    img.loading = 'lazy';
    thumb.appendChild(img);

    var body = el('div', 'card-body');
    body.appendChild(el('div', 'card-name', e.name_zh || e.name));

    var meta = el('div', 'card-meta');
    meta.appendChild(el('span', 'tag', Q.t(e.equipment)));
    meta.appendChild(el('span', 'tag', Q.t(e.target)));
    if (e.pattern && e.pattern !== 'stretch' && e.pattern !== 'other') {
      meta.appendChild(el('span', 'tag pattern', Q.patLabel(e.pattern)));
    }
    if (Q.isStretch(e)) meta.appendChild(el('span', 'tag accent', '拉伸'));
    body.appendChild(meta);

    if (opt.showHeads !== false) {
      var hs = e.heads && e.heads[e.target];
      if (hs && hs.length) {
        var def = Q.PAT_META.heads[e.target];
        if (def) {
          var hl = el('div', 'card-heads');
          hs.forEach(function (h) {
            var z = def.heads[h];
            if (z) hl.appendChild(el('span', 'card-head', def.zh + z));
          });
          body.appendChild(hl);
        }
      }
    }

    card.appendChild(thumb);
    card.appendChild(body);

    if (opt.actionText) {
      var act = el('button', 'card-action', opt.actionText);
      act.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (opt.onAction) opt.onAction(ev);
      });
      card.appendChild(act);
    } else {
      card.appendChild(el('span', 'card-chevron', '›'));
    }
    return card;
  }

  // ── 层栈 ─────────────────────────────────────────────
  var overlayEl, sheetEl, sheetBodyEl, sheetTitleEl, sheetFavEl;
  var detailCache = {};
  var layers = [];        // [{sheet, paint, onClose}]
  var resetting = 0;      // closeAll 之后要吞掉的 popstate 次数

  function ensureEls() {
    if (sheetEl) return;
    overlayEl = $('#overlay');
    sheetEl = $('#sheet');
    sheetBodyEl = $('#sheet-body');
    sheetTitleEl = $('#sheet-title');
    sheetFavEl = $('#sheet-fav');
    overlayEl.addEventListener('click', closeTop);
    $('.sheet-close').addEventListener('click', closeTop);
    sheetFavEl.addEventListener('click', function () {
      var top = topSheet();
      if (!top || top.kind !== 'exercise') return;
      Store.toggleFav(top.id);
      syncFav();
    });
    sheetBodyEl.addEventListener('click', function (ev) {
      var row = ev.target.closest('.alt-item');
      if (!row || !row.dataset.id) return;
      var top = topSheet();
      // 详情页里的「换一个器械」：替换当前层，不叠新层
      if (top && top.kind === 'exercise') replaceTopSheet(makeExerciseLayer(row.dataset.id));
    });
    global.addEventListener('popstate', onPop);
  }

  /** 收藏按钮只在动作详情里出现，其它弹层（选动作、换拆分）隐藏 */
  function syncFav() {
    if (!sheetFavEl) return;
    var s = topSheet();
    var isEx = !!(s && s.kind === 'exercise' && Q.byId[s.id]);
    sheetFavEl.hidden = !isEx;
    if (!isEx) return;
    var on = Store.isFav(s.id);
    sheetFavEl.classList.toggle('on', on);
    sheetFavEl.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function topSheet() {
    for (var i = layers.length - 1; i >= 0; i--) {
      if (layers[i].sheet) return layers[i];
    }
    return null;
  }

  function openDom() {
    overlayEl.classList.add('open');
    sheetEl.classList.add('open');
    document.body.classList.add('no-scroll');
  }

  function closeDom() {
    overlayEl.classList.remove('open');
    sheetEl.classList.remove('open');
    document.body.classList.remove('no-scroll');
  }

  function sync() {
    var s = topSheet();
    if (!s) { closeDom(); return; }
    openDom();
    syncFav();
    s.paint(s);
  }

  function pushLayer(layer) {
    ensureEls();
    layers.push(layer);
    history.pushState({ d: layers.length }, '');
    sync();
  }

  /** 用户主动退一层：一层一条历史，直接 back 即可 */
  function closeTop() {
    if (!layers.length) return;
    history.back();
  }

  /** 一次退光（切 tab、点「全部」用） */
  function closeAll() {
    var n = layers.length;
    if (!n) return;
    resetting += n;
    history.go(-n);
    // 逐层回调，否则训练日页的「已占一层」标记会残留，
    // 下次进训练日就不再推历史，返回键直接退出 App。
    layers.slice().reverse().forEach(function (l) {
      if (l && l.onClose) l.onClose();
    });
    layers = [];
    closeDom();
  }

  function onPop() {
    if (resetting > 0) { resetting--; return; }
    if (!layers.length) return;
    var l = layers.pop();
    if (l && l.onClose) l.onClose();
    sync();
  }

  function replaceTopSheet(layer) {
    if (!layers.length) return;
    layers[layers.length - 1] = layer;
    history.replaceState({ d: layers.length }, '');
    sync();
  }

  // ── 动作详情 ─────────────────────────────────────────
  function makeExerciseLayer(id) {
    return { sheet: true, kind: 'exercise', id: id, paint: paintExercise };
  }

  function openSheet(id) {
    if (!Q.byId[id]) return;
    pushLayer(makeExerciseLayer(id));
  }

  function openCustomSheet(title, build, onClose) {
    pushLayer({
      sheet: true, kind: 'custom', title: title, build: build, onClose: onClose,
      paint: paintCustom,
    });
  }

  function paintCustom(l) {
    sheetTitleEl.textContent = l.title;
    sheetBodyEl.innerHTML = '';
    sheetBodyEl.scrollTop = 0;
    l.build(sheetBodyEl);
  }

  function fetchDetail(id) {
    if (detailCache[id]) return Promise.resolve(detailCache[id]);
    return fetch('app/detail/' + id + '.json', { cache: 'force-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('detail ' + id + ' ' + r.status);
        return r.json();
      })
      .then(function (d) { detailCache[id] = d; return d; });
  }

  function paintExercise(layer) {
    var e = Q.byId[layer.id];
    if (!e) return;
    sheetTitleEl.textContent = e.name_zh || e.name;
    sheetBodyEl.scrollTop = 0;
    sheetBodyEl.innerHTML = '<div class="spinner"></div>';
    var want = layer.id;
    fetchDetail(want).then(function (d) {
      if (topSheet() !== layer) return;
      renderExercise(sheetBodyEl, e, d);
    }).catch(function () {
      if (topSheet() !== layer) return;
      sheetBodyEl.innerHTML = '<div class="empty"><p>说明加载失败，请检查网络</p></div>';
    });
  }

  /**
   * 详情页顶部媒体。
   *
   * 浏览器版拿的是 .gif，APK 版拿的是 .mp4（构建时把 1324 个 GIF 转成了 H.264，
   * 体积降到 14%，打包进安装包才合理）。两种都支持：
   *   - 图片先立刻显示首帧（已有缓存，瞬间出）
   *   - 动图/视频加载好再顶上去，加载失败就留在静态首帧
   * 判断依据是扩展名，不需要构建时再改这段逻辑。
   */
  function isVideoUrl(url) {
    return /\.(mp4|webm|m4v)$/i.test(url || '');
  }

  function renderMedia(media, e) {
    var spin = el('div', 'media-spinner');

    var still = document.createElement('img');
    still.alt = e.name_zh || e.name;
    still.src = imgUrl(e);
    still.addEventListener('load', function () { still.classList.add('loaded'); }, { once: true });

    var animUrl = gifUrl(e);
    media.appendChild(spin);
    media.appendChild(still);

    if (isVideoUrl(animUrl)) {
      var video = document.createElement('video');
      video.className = 'detail-motion';
      video.src = animUrl;
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.preload = 'auto';
      video.addEventListener('canplay', function () {
        video.classList.add('loaded');
        spin.remove();
        var p = video.play();
        if (p && p.catch) p.catch(function () { /* 自动播放被拦，留首帧 */ });
      }, { once: true });
      video.addEventListener('error', function () { spin.remove(); }, { once: true });
      media.appendChild(video);
      return;
    }

    // 浏览器版：GIF 加载完再替换
    var pre = new Image();
    pre.addEventListener('load', function () {
      still.src = animUrl;
      spin.remove();
    }, { once: true });
    pre.addEventListener('error', function () { spin.remove(); }, { once: true });
    pre.src = animUrl;
  }

  function renderExercise(body, e, d) {
    body.innerHTML = '';

    var media = el('div', 'detail-media');
    renderMedia(media, e);
    body.appendChild(media);

    var meta = el('div', 'meta-grid');
    [['部位', Q.t(e.category)], ['器械', Q.t(e.equipment)], ['目标', Q.t(e.target)]]
      .forEach(function (pair) {
        var item = el('div', 'meta-item');
        item.appendChild(el('div', 'meta-label', pair[0]));
        item.appendChild(el('div', 'meta-value', pair[1]));
        meta.appendChild(item);
      });
    body.appendChild(meta);

    var pat = e.pattern && Q.patLabel(e.pattern);
    var hl = Q.headLabels(e);
    if (pat || hl.length) {
      var row = el('div', 'pattern-row');
      if (pat) row.appendChild(el('span', 'pattern-badge', pat));
      hl.forEach(function (h) { row.appendChild(el('span', 'head-badge', h)); });
      body.appendChild(el('div', 'detail-label', '动作类型 / 主练肌束'));
      body.appendChild(row);
    }

    // 数据源里 delts / deltoids 都译作「三角肌」，按中文名去重
    var muscles = el('div', 'muscle-row');
    var seenMuscle = {};
    var tgtZh = Q.t(e.target);
    seenMuscle[tgtZh] = 1;
    muscles.appendChild(el('span', 'muscle-tag primary', tgtZh));
    (d.x || []).forEach(function (m) {
      var z = Q.t(m);
      if (seenMuscle[z]) return;
      seenMuscle[z] = 1;
      muscles.appendChild(el('span', 'muscle-tag', z));
    });
    if (muscles.childNodes.length > 1) {
      body.appendChild(el('div', 'detail-label', '参与肌群'));
      body.appendChild(muscles);
    }

    var steps = (d.s && (d.s.zh || d.s.en)) || [];
    if (steps.length) {
      body.appendChild(el('div', 'detail-label', '动作步骤'));
      var ol = el('div', 'steps');
      steps.forEach(function (s, i) {
        var r = el('div', 'step');
        r.appendChild(el('span', 'step-num', String(i + 1)));
        r.appendChild(el('span', 'step-text', s));
        ol.appendChild(r);
      });
      body.appendChild(ol);
    }

    var alt = Q.alternatives(e.id, 8);
    if (alt.items.length) {
      body.appendChild(el('div', 'detail-label', '换一个器械'));
      if (alt.degraded) {
        body.appendChild(el('div', 'hint', '这块肌肉可选动作很少，下面是同部位的其他动作'));
      }
      var list = el('div', 'alt-list');
      alt.items.forEach(function (a) {
        var row = el('div', 'alt-item');
        row.dataset.id = a.id;
        row.appendChild(el('span', 'alt-name', a.name_zh || a.name));
        row.appendChild(el('span', 'tag', Q.t(a.equipment)));
        list.appendChild(row);
      });
      body.appendChild(list);
    }
  }

  /**
   * 非弹层的「一层」：训练日页这类二级页面。不开弹层，只占一条历史，
   * 返回时回调 onPop，由调用方切回上一级视图。
   */
  function pushView(onPop) {
    ensureEls();
    layers.push({ sheet: false, kind: 'view', onClose: onPop });
    history.pushState({ d: layers.length }, '');
  }

  function hasView() {
    return layers.some(function (l) { return l.kind === 'view'; });
  }

  function isSheetOpen() { return topSheet() !== null; }

  function init() {
    ensureEls();
  }

  global.UI = {
    $: $, $$: $$, el: el, debounce: debounce, toast: toast,
    imgUrl: imgUrl, gifUrl: gifUrl,
    showView: showView,
    currentView: currentViewName,
    observeImages: observeImages,
    makeCard: makeCard,
    openSheet: openSheet,
    openCustomSheet: openCustomSheet,
    replaceTopSheet: replaceTopSheet,
    pushView: pushView,
    hasView: hasView,
    closeTop: closeTop,
    closeAll: closeAll,
    isSheetOpen: isSheetOpen,
    depth: function () { return layers.length; },
    init: init,
  };
})(typeof window !== 'undefined' ? window : globalThis);
