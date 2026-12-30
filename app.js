/* 德扑练习 H5 —— 微信可用性与传播验证页 */
(function () {
  'use strict';

  // ---------- 牌与牌型判定 ----------
  var SUITS = ['s', 'h', 'd', 'c'];
  var SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
  var RN = { 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  var CAT = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺'];
  var BASE = Math.pow(15, 5);

  function newDeck() {
    var d = [];
    SUITS.forEach(function (s) { for (var r = 2; r <= 14; r++) d.push({ r: r, s: s }); });
    for (var i = d.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = d[i]; d[i] = d[j]; d[j] = t;
    }
    return d;
  }

  // 5 张牌打分：牌型 * 15^5 + 踢脚
  function score5(cs) {
    var r = cs.map(function (c) { return c.r; }).sort(function (a, b) { return b - a; });
    var flush = cs.every(function (c) { return c.s === cs[0].s; });
    var cnt = {};
    r.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; });
    var g = Object.keys(cnt).map(function (k) { return [+k, cnt[k]]; })
      .sort(function (a, b) { return b[1] - a[1] || b[0] - a[0]; });
    var straightHigh = 0;
    if (g.length === 5) {
      if (r[0] - r[4] === 4) straightHigh = r[0];
      else if (r[0] === 14 && r[1] === 5) straightHigh = 5; // A2345
    }
    var cat;
    if (straightHigh && flush) cat = 8;
    else if (g[0][1] === 4) cat = 7;
    else if (g[0][1] === 3 && g[1][1] === 2) cat = 6;
    else if (flush) cat = 5;
    else if (straightHigh) cat = 4;
    else if (g[0][1] === 3) cat = 3;
    else if (g[0][1] === 2 && g[1][1] === 2) cat = 2;
    else if (g[0][1] === 2) cat = 1;
    else cat = 0;
    var tb = straightHigh ? [straightHigh] : g.map(function (x) { return x[0]; });
    var s = cat;
    for (var i = 0; i < 5; i++) s = s * 15 + (tb[i] || 0);
    return s;
  }

  // 7 张取最好 5 张
  function best7(cs) {
    var best = -1;
    for (var a = 0; a < 7; a++) for (var b = a + 1; b < 7; b++) {
      var five = [];
      for (var k = 0; k < 7; k++) if (k !== a && k !== b) five.push(cs[k]);
      var s = score5(five);
      if (s > best) best = s;
    }
    return best;
  }
  function catName(score) { return CAT[Math.floor(score / BASE)]; }

  // 蒙特卡洛：对手手牌未知时我的胜率
  function equity(me, board, deck, iters) {
    var win = 0, tie = 0;
    for (var it = 0; it < iters; it++) {
      var pool = deck.slice();
      var pick = function () { return pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; };
      var opp = [pick(), pick()];
      var b = board.slice();
      while (b.length < 5) b.push(pick());
      var m = best7(me.concat(b)), o = best7(opp.concat(b));
      if (m > o) win++; else if (m === o) tie++;
    }
    return (win + tie / 2) / iters;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { score5: score5, best7: best7, catName: catName, equity: equity };
  }
  if (typeof document === 'undefined') return;

  // ---------- 工具 ----------
  function $(id) { return document.getElementById(id); }
  function track(cat, action, label) {
    try { window._hmt && window._hmt.push(['_trackEvent', cat, action, label || '']); } catch (e) {}
  }
  function qs(name) {
    var m = location.search.match(new RegExp('[?&]' + name + '=([^&]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }
  function copyText(text, cb) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); cb(ok);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { cb(true); }, fallback);
    } else fallback();
  }

  // ---------- 传播追踪 ----------
  var uid = store('uid');
  if (!uid) { uid = Math.random().toString(36).slice(2, 8); store('uid', uid); }
  var inFrom = qs('from') || 'direct';
  var inGen = parseInt(qs('g'), 10) || 0;          // 0 = 直接访问（种子），1 = 被种子邀请，2+ = 二次传播
  var storedGen = store('gen');
  var myGen = storedGen !== null ? (parseInt(storedGen, 10) || 0) : inGen; // 以第一次进入时的代数为准
  if (storedGen === null) store('gen', String(inGen));
  if (inFrom === uid) { inFrom = 'self'; inGen = myGen; } // 自己刷新页面，不算新访问来源
  var inviteUrl = location.origin + location.pathname + '?from=' + uid + '&g=' + (myGen + 1);
  track('arrive', 'gen' + inGen, inFrom);
  // 把当前地址改成“我的邀请链接”，这样通过右上角菜单分享也会带上我的 ID（iOS 微信可能仍分享原始链接）
  try { history.replaceState(null, '', inviteUrl); } catch (e) {}

  // ---------- 诊断信息 ----------
  var ua = navigator.userAgent;
  var diag = [
    ['页面域名', location.host],
    ['是否微信内', /MicroMessenger/i.test(ua) ? '是' : '否'],
    ['微信版本', (ua.match(/MicroMessenger\/([\d.]+)/i) || [])[1] || '-'],
    ['小程序 web-view', window.__wxjs_environment === 'miniprogram' ? '是' : '否'],
    ['系统', /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : '其他'],
    ['屏幕', innerWidth + 'x' + innerHeight + ' @' + (window.devicePixelRatio || 1) + 'x'],
    ['触摸', 'ontouchstart' in window ? '支持' : '不支持'],
    ['本地存储', store('uid') ? '可用' : '不可用'],
    ['WebSocket', 'WebSocket' in window ? '支持' : '不支持'],
    ['音频', (window.AudioContext || window.webkitAudioContext) ? '支持' : '不支持'],
    ['剪贴板 API', navigator.clipboard ? '支持' : '不支持（会用兼容方式）'],
    ['来源 / 代数', inFrom + ' / g' + inGen],
    ['我的 ID / 代数', uid + ' / g' + myGen],
    ['加载耗时', '-'],
    ['UA', ua]
  ];
  function renderDiag() {
    $('diag').innerHTML = diag.map(function (d) {
      var cls = /^(是|支持|可用)$/.test(d[1]) ? 'ok' : /^(不支持|不可用)/.test(d[1]) ? 'bad' : '';
      return '<tr><td>' + d[0] + '</td><td class="' + cls + '">' + d[1] + '</td></tr>';
    }).join('');
  }
  window.addEventListener('load', function () {
    setTimeout(function () {
      var t = window.performance && performance.timing;
      if (t && t.loadEventEnd) { diag[13][1] = (t.loadEventEnd - t.navigationStart) + ' ms'; renderDiag(); }
    }, 0);
  });
  renderDiag();
  $('btnCopyDiag').onclick = function () {
    var text = diag.map(function (d) { return d[0] + '：' + d[1]; }).join('\n') + '\n时间：' + new Date().toLocaleString();
    copyText(text, function (ok) { alert(ok ? '已复制，粘贴发给测试负责人即可' : '复制失败，请截图发送'); });
  };

  // ---------- 游戏 ----------
  var st = { deck: [], me: [], ai: [], board: [], stage: -1 };
  var stats = JSON.parse(store('stats') || 'null') || { hands: 0, win: 0, lose: 0, goodFold: 0, badFold: 0 };
  var LABELS = ['看翻牌', '看转牌', '看河牌', '摊牌', '再来一局'];

  function cardHTML(c, hidden) {
    if (!c) return '<div class="card slot"></div>';
    if (hidden) return '<div class="card back"></div>';
    var red = c.s === 'h' || c.s === 'd';
    return '<div class="card' + (red ? ' red' : '') + '">' + (RN[c.r] || c.r) + '<span>' + SYM[c.s] + '</span></div>';
  }
  function render(showAi) {
    $('ai').innerHTML = cardHTML(st.ai[0], !showAi) + cardHTML(st.ai[1], !showAi);
    var b = '';
    for (var i = 0; i < 5; i++) b += cardHTML(st.board[i]);
    $('board').innerHTML = b;
    $('me').innerHTML = cardHTML(st.me[0]) + cardHTML(st.me[1]);
    ['hands', 'win', 'lose', 'goodFold', 'badFold'].forEach(function (k) {
      $('s' + k.charAt(0).toUpperCase() + k.slice(1)).textContent = stats[k];
    });
  }
  function showEquity() {
    if (st.stage >= 4) return;
    var e = equity(st.me, st.board, st.deck, st.stage === 0 ? 600 : 1000);
    $('eq').innerHTML = '你的胜率约 <b>' + Math.round(e * 100) + '%</b>';
  }
  function saveStats() { store('stats', JSON.stringify(stats)); }

  function deal() {
    st.deck = newDeck();
    st.me = [st.deck.pop(), st.deck.pop()];
    st.ai = [st.deck.pop(), st.deck.pop()];
    st.board = [];
    st.stage = 0;
    // 计算胜率时 AI 的牌对我未知：放回候选牌堆
    $('msg').textContent = '跟下去还是弃牌？';
    $('btnGo').textContent = LABELS[0];
    $('btnFold').disabled = false;
    render(false);
    setTimeout(showEquityUnknown, 30);
  }
  // 胜率计算时把 AI 的手牌视为未知
  function showEquityUnknown() {
    var saved = st.deck;
    st.deck = saved.concat(st.ai);
    showEquity();
    st.deck = saved;
  }
  function showdown(folded) {
    while (st.board.length < 5) st.board.push(st.deck.pop());
    var m = best7(st.me.concat(st.board)), o = best7(st.ai.concat(st.board));
    var res = m > o ? 1 : m < o ? -1 : 0;
    var desc = '你：' + catName(m) + ' ｜ AI：' + catName(o);
    stats.hands++;
    if (folded) {
      if (res > 0) { stats.badFold++; $('msg').textContent = '😱 弃掉了一手赢牌！' + desc; }
      else { stats.goodFold++; $('msg').textContent = '👍 弃得好！' + desc; }
      track('play', 'fold', res > 0 ? 'bad' : 'good');
    } else {
      if (res > 0) stats.win++; else if (res < 0) stats.lose++;
      $('msg').textContent = (res > 0 ? '🎉 你赢了！' : res < 0 ? '💀 你输了。' : '🤝 平分。') + desc;
      track('play', 'showdown', res > 0 ? 'win' : res < 0 ? 'lose' : 'tie');
    }
    saveStats();
    st.stage = 4;
    $('eq').textContent = '';
    $('btnGo').textContent = LABELS[4];
    $('btnFold').disabled = true;
    render(true);
  }

  $('btnGo').onclick = function () {
    if (st.stage === -1 || st.stage === 4) { deal(); if (stats.hands === 0) track('play', 'first_hand'); return; }
    if (st.stage === 3) { showdown(false); return; }
    var n = st.stage === 0 ? 3 : 1;
    for (var i = 0; i < n; i++) st.board.push(st.deck.pop());
    st.stage++;
    $('btnGo').textContent = LABELS[st.stage];
    render(false);
    setTimeout(showEquityUnknown, 30);
  };
  $('btnFold').onclick = function () { if (st.stage >= 0 && st.stage < 4) showdown(true); };

  // ---------- 邀请 ----------
  var isWx = /MicroMessenger/i.test(ua);
  $('btnInvite').onclick = function () {
    track('share', 'click_invite', 'g' + myGen);
    var text = '我在德扑练习里打 AI，正确弃牌 ' + stats.goodFold + ' 次，你来试试？' + inviteUrl;
    copyText(text, function (ok) {
      $('maskTip').innerHTML = (ok ? '✅ 邀请文案和链接已复制，可直接粘贴到微信聊天/群里。<br>' : '') +
        (isWx ? '也可以点右上角 ··· 直接转发本页。' : '请在微信中打开本页后转发。');
      $('mask').style.display = 'block';
    });
  };
  $('btnCloseMask').onclick = function () { $('mask').style.display = 'none'; };

  render(false);
})();
