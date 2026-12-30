/* 德扑练习 v2 —— 共享引擎：牌型判定、范围、胜率、题目生成、通用 UI 工具 */
(function (G) {
  'use strict';

  // ================= 基础 =================
  var SYM = ['♠', '♥', '♦', '♣'];
  var RN = { 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  var CAT = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺'];
  var B5 = 759375; // 15^5

  // 可复现的随机数（mulberry32），保证同一个种子在任何手机上出同样的题
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ri(R, n) { return Math.floor(R() * n); }
  function pick(R, arr) { return arr[ri(R, arr.length)]; }

  function fullDeck() {
    var d = [];
    for (var s = 0; s < 4; s++) for (var r = 2; r <= 14; r++) d.push({ r: r, s: s });
    return d;
  }
  function same(a, b) { return a.r === b.r && a.s === b.s; }
  function hasCard(list, c) { for (var i = 0; i < list.length; i++) if (same(list[i], c)) return true; return false; }
  function without(deck, dead) { return deck.filter(function (c) { return !hasCard(dead, c); }); }
  function draw(R, deck, n) { // 从 deck 中随机抽 n 张（会修改 deck）
    var out = [];
    for (var i = 0; i < n; i++) out.push(deck.splice(ri(R, deck.length), 1)[0]);
    return out;
  }
  function cardStr(c) { return (RN[c.r] || c.r) + SYM[c.s]; }

  // ================= 牌型判定（5~7 张，快速版） =================
  function enc(cat, arr) { var s = cat; for (var i = 0; i < 5; i++) s = s * 15 + (arr[i] || 0); return s; }
  function straightHigh(m) {
    if (m & (1 << 14)) m |= 2; // A 当 1 用
    for (var h = 14; h >= 5; h--) { var need = 31 << (h - 4); if ((m & need) === need) return h; }
    return 0;
  }
  function evalHand(cs) {
    var cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var sc = [0, 0, 0, 0], sm = [0, 0, 0, 0], mask = 0, i, r;
    for (i = 0; i < cs.length; i++) { var c = cs[i]; cnt[c.r]++; sc[c.s]++; sm[c.s] |= 1 << c.r; mask |= 1 << c.r; }
    var fs = -1;
    for (i = 0; i < 4; i++) if (sc[i] >= 5) fs = i;
    if (fs >= 0) { var sf = straightHigh(sm[fs]); if (sf) return enc(8, [sf]); }
    var quad = 0, trips = [], pairs = [], singles = [];
    for (r = 14; r >= 2; r--) {
      if (cnt[r] === 4) quad = r; else if (cnt[r] === 3) trips.push(r);
      else if (cnt[r] === 2) pairs.push(r); else if (cnt[r] === 1) singles.push(r);
    }
    if (quad) { var k = 0; for (r = 14; r >= 2; r--) if (r !== quad && cnt[r]) { k = r; break; } return enc(7, [quad, k]); }
    if (trips.length && (trips.length > 1 || pairs.length)) return enc(6, [trips[0], Math.max(trips[1] || 0, pairs[0] || 0)]);
    if (fs >= 0) { var top = []; for (r = 14; r >= 2 && top.length < 5; r--) if (sm[fs] & (1 << r)) top.push(r); return enc(5, top); }
    var st = straightHigh(mask); if (st) return enc(4, [st]);
    if (trips.length) return enc(3, [trips[0], singles[0], singles[1]]);
    if (pairs.length >= 2) return enc(2, [pairs[0], pairs[1], Math.max(pairs[2] || 0, singles[0] || 0)]);
    if (pairs.length === 1) return enc(1, [pairs[0], singles[0], singles[1], singles[2]]);
    return enc(0, singles.slice(0, 5));
  }
  function catOf(score) { return Math.floor(score / B5); }
  function catName(score) { return CAT[catOf(score)]; }

  // ================= 起手牌范围（Chen 公式排序） =================
  function chen(a, b) {
    function cv(r) { return r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2; }
    var hi = Math.max(a.r, b.r), lo = Math.min(a.r, b.r), s = cv(hi);
    if (hi === lo) return Math.max(s * 2, 5);
    if (a.s === b.s) s += 2;
    var gap = hi - lo - 1;
    s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
    if (gap <= 1 && hi < 12) s += 1;
    return Math.ceil(s);
  }
  var _combos = null;
  function allCombos() {
    if (_combos) return _combos;
    var d = fullDeck(), list = [];
    for (var i = 0; i < 52; i++) for (var j = i + 1; j < 52; j++) {
      var a = d[i], b = d[j];
      var hi = Math.max(a.r, b.r), lo = Math.min(a.r, b.r);
      list.push({ c: [a, b], k: chen(a, b) * 1e6 + hi * 1e4 + lo * 100 + (a.s === b.s ? 10 : 0), idx: list.length });
    }
    list.sort(function (x, y) { return y.k - x.k || x.idx - y.idx; }); // 带唯一次序，保证各设备一致
    _combos = list.map(function (x) { return x.c; });
    return _combos;
  }
  var RANGES = [
    { id: 0, name: '很紧', p: 0.10, desc: '只玩前 10% 的强牌' },
    { id: 1, name: '偏紧', p: 0.22, desc: '玩前 22% 的起手牌' },
    { id: 2, name: '偏松', p: 0.40, desc: '玩前 40% 的起手牌' },
    { id: 3, name: '随便玩', p: 1.00, desc: '任意两张都可能' }
  ];
  function rangeCombos(rangeId) {
    var all = allCombos();
    return all.slice(0, Math.round(all.length * RANGES[rangeId].p));
  }

  // ================= 胜率（蒙特卡洛，对手在某个范围内） =================
  function equity(hero, board, rangeId, iters, R) {
    var dead = hero.concat(board);
    var combos = rangeCombos(rangeId).filter(function (c) { return !hasCard(dead, c[0]) && !hasCard(dead, c[1]); });
    var rem = without(fullDeck(), dead);
    var need = 5 - board.length, win = 0, tie = 0;
    for (var it = 0; it < iters; it++) {
      var v = combos[ri(R, combos.length)];
      var b = board.slice(), used = [];
      while (b.length < 5) {
        var idx = ri(R, rem.length), c = rem[idx];
        if (same(c, v[0]) || same(c, v[1]) || used.indexOf(idx) >= 0) continue;
        used.push(idx); b.push(c);
      }
      var h = evalHand(hero.concat(b)), o = evalHand(v.concat(b));
      if (h > o) win++; else if (h === o) tie++;
    }
    return (win + tie / 2) / iters;
  }

  // ================= 题目：底池赔率决策（跟 / 弃） =================
  var STREETS = [{ n: 3, name: '翻牌' }, { n: 4, name: '转牌' }, { n: 5, name: '河牌' }];
  var BETS = [0.33, 0.5, 0.75, 1, 1.5];
  function genSpot(seed) {
    var R = rng(seed);
    for (var tries = 0; tries < 40; tries++) {
      var deck = fullDeck();
      var hero = draw(R, deck, 2);
      var st = pick(R, STREETS);
      var board = draw(R, deck, st.n);
      var rangeId = ri(R, 4);
      var pot = 4 + ri(R, 14) * 2;               // 4 ~ 30 BB
      var bet = Math.max(1, Math.round(pot * pick(R, BETS)));
      var need = bet / (pot + 2 * bet);
      var quick = equity(hero, board, rangeId, 200, R);
      var d = Math.abs(quick - need);
      var close = d > 0.03 && d < 0.2;
      if (!close && R() > 0.15 && tries < 39) continue; // 多数题目选在“需要想一想”的区间
      var eq = equity(hero, board, rangeId, 1200, R);
      var diff = eq - need;
      var ans = Math.abs(diff) < 0.025 ? 'either' : diff > 0 ? 'c' : 'f';
      // 揭晓用：随机抽一手对手实际牌并发完公共牌
      var dead = hero.concat(board);
      var combos = rangeCombos(rangeId).filter(function (c) { return !hasCard(dead, c[0]) && !hasCard(dead, c[1]); });
      var villain = pick(R, combos);
      var rest = without(deck, villain);
      var runout = board.concat(draw(R, rest, 5 - board.length));
      var hs = evalHand(hero.concat(runout)), vs = evalHand(villain.concat(runout));
      return {
        hero: hero, board: board, street: st.name, rangeId: rangeId, pot: pot, bet: bet,
        need: need, eq: eq, ans: ans, evCall: eq * (pot + 2 * bet) - bet,
        villain: villain, runout: runout, heroCat: catName(hs), villCat: catName(vs),
        result: hs > vs ? 1 : hs < vs ? -1 : 0
      };
    }
  }
  function judgeSpot(sp, choice) { // choice: 'c' | 'f'
    var ok = sp.ans === 'either' || sp.ans === choice;
    var evLoss = ok ? 0 : Math.abs(sp.evCall);
    return { ok: ok, edge: sp.ans === 'either', evLoss: evLoss };
  }

  // ================= 题目：谁的牌大 =================
  function genShowdown(seed) {
    var R = rng(seed);
    for (var t = 0; t < 60; t++) {
      var deck = fullDeck();
      var a = draw(R, deck, 2), b = draw(R, deck, 2), board = draw(R, deck, 5);
      var sa = evalHand(a.concat(board)), sb = evalHand(b.concat(board));
      var tricky = catOf(sa) === catOf(sb) || catOf(sa) >= 4 || catOf(sb) >= 4;
      if (!tricky && t < 59) continue;
      return { a: a, b: b, board: board, ans: sa > sb ? 'A' : sa < sb ? 'B' : 'T', catA: catName(sa), catB: catName(sb) };
    }
  }

  // ================= 题目：胜率估算 =================
  var EQ_BUCKETS = [{ lo: 0, hi: 0.3, label: '低于 30%' }, { lo: 0.3, hi: 0.5, label: '30% ~ 50%' },
    { lo: 0.5, hi: 0.7, label: '50% ~ 70%' }, { lo: 0.7, hi: 1.01, label: '高于 70%' }];
  function genEstimate(seed) {
    var R = rng(seed);
    var deck = fullDeck();
    var hero = draw(R, deck, 2), board = draw(R, deck, 3);
    var eq = equity(hero, board, 3, 1500, R);
    var ans = 0;
    for (var i = 0; i < EQ_BUCKETS.length; i++) if (eq >= EQ_BUCKETS[i].lo && eq < EQ_BUCKETS[i].hi) ans = i;
    return { hero: hero, board: board, eq: eq, ans: ans };
  }

  // ================= 通用 UI 工具 =================
  function $(id) { return document.getElementById(id); }
  function cardHTML(c, opt) {
    opt = opt || {};
    if (!c) return '<div class="card slot"></div>';
    if (opt.hidden) return '<div class="card back"></div>';
    var red = c.s === 1 || c.s === 2;
    return '<div class="card' + (red ? ' red' : '') + (opt.dim ? ' dim' : '') + (opt.small ? ' sm' : '') + '">' +
      (RN[c.r] || c.r) + '<span>' + SYM[c.s] + '</span></div>';
  }
  function cardsHTML(list, slots, opt) {
    var h = '';
    for (var i = 0; i < (slots || list.length); i++) h += cardHTML(list[i], opt);
    return h;
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }
  function qs(name) {
    var m = location.search.match(new RegExp('[?&]' + name + '=([^&]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }
  function track(cat, action, label) {
    try { G._hmt && G._hmt.push(['_trackEvent', cat, action, label || '']); } catch (e) {}
  }
  function copyText(text, cb) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); cb && cb(ok);
    }
    if (navigator.clipboard && G.isSecureContext) navigator.clipboard.writeText(text).then(function () { cb && cb(true); }, fallback);
    else fallback();
  }

  // 传播追踪：from = 谁邀请的，g = 第几代
  var Track = (function () {
    if (typeof document === 'undefined') return null;
    var uid = store('uid');
    if (!uid) { uid = Math.random().toString(36).slice(2, 8); store('uid', uid); }
    var inFrom = qs('from') || 'direct', inGen = parseInt(qs('g'), 10) || 0;
    var sg = store('gen');
    var myGen = sg !== null ? (parseInt(sg, 10) || 0) : inGen;
    if (sg === null) store('gen', String(inGen));
    if (inFrom === uid) { inFrom = 'self'; inGen = myGen; }
    track('arrive', 'gen' + inGen, inFrom + '@' + location.pathname.split('/').pop());
    return {
      uid: uid, gen: myGen,
      q: function () { return 'from=' + uid + '&g=' + (myGen + 1); },
      url: function (page, extra) {
        var base = location.origin + location.pathname.replace(/[^/]*$/, '') + page;
        return base + '?' + (extra ? extra + '&' : '') + 'from=' + uid + '&g=' + (myGen + 1);
      }
    };
  })();

  // 海报：返回 dataURL。opts: {title, big, sub, lines[], grid[], gridLabel, name, url, cta}
  function makePoster(opts) {
    var W = 750, H = 1180, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    var bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d4a36'); bg.addColorStop(1, '#062619');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.textAlign = 'center'; x.fillStyle = '#fff';
    var F = '-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    x.font = 'bold 40px ' + F; x.fillText('♠ ' + opts.title + ' ♥', W / 2, 90);
    if (opts.name) { x.font = '28px ' + F; x.globalAlpha = 0.8; x.fillText(opts.name, W / 2, 140); x.globalAlpha = 1; }
    x.fillStyle = '#ffd54a'; x.font = 'bold 120px ' + F; x.fillText(opts.big, W / 2, 290);
    x.fillStyle = '#fff'; x.font = 'bold 34px ' + F; x.fillText(opts.sub || '', W / 2, 350);
    var y = 420;
    x.font = '28px ' + F; x.globalAlpha = 0.9;
    (opts.lines || []).forEach(function (l) { x.fillText(l, W / 2, y); y += 46; });
    x.globalAlpha = 1;
    if (opts.grid && opts.grid.length) {
      y += 10;
      if (opts.gridLabel) { x.font = '24px ' + F; x.globalAlpha = 0.7; x.fillText(opts.gridLabel, W / 2, y); x.globalAlpha = 1; y += 20; }
      var sz = 44, gap = 10, per = Math.min(opts.grid.length, 10);
      var rows = Math.ceil(opts.grid.length / per);
      var gx = (W - (per * sz + (per - 1) * gap)) / 2;
      var COL = { ok: '#43b581', edge: '#e0b02a', bad: '#e05252' };
      opts.grid.forEach(function (g, i) {
        x.fillStyle = COL[g] || '#555';
        var cx = gx + (i % per) * (sz + gap), cy = y + Math.floor(i / per) * (sz + gap);
        x.fillRect(cx, cy, sz, sz);
      });
      y += rows * (sz + gap) + 20;
    }
    // 二维码
    var qy = y + 30, qsz = 260;
    x.fillStyle = '#fff'; x.fillRect(W / 2 - qsz / 2 - 16, qy - 16, qsz + 32, qsz + 32);
    if (G.qrcode && opts.url) {
      var qr = G.qrcode(0, 'M'); qr.addData(opts.url); qr.make();
      var n = qr.getModuleCount(), cell = qsz / n;
      x.fillStyle = '#000';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++)
        if (qr.isDark(r, c)) x.fillRect(W / 2 - qsz / 2 + c * cell, qy + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
    x.fillStyle = '#fff'; x.font = 'bold 30px ' + F;
    x.fillText(opts.cta || '长按识别二维码，来挑战我', W / 2, qy + qsz + 70);
    x.font = '22px ' + F; x.globalAlpha = 0.5;
    x.fillText('纯练习 · 无筹码 · 无充值', W / 2, qy + qsz + 110);
    // 按内容高度裁剪，去掉底部空白
    var out = document.createElement('canvas');
    out.width = W; out.height = Math.min(H, qy + qsz + 150);
    out.getContext('2d').drawImage(cv, 0, 0);
    return out.toDataURL('image/png');
  }
  function showPoster(dataUrl) {
    var m = $('posterMask');
    if (!m) {
      m = document.createElement('div'); m.id = 'posterMask'; m.className = 'mask';
      m.innerHTML = '<div class="tip">👇 长按图片保存，发到群或朋友圈</div><img id="posterImg" alt="海报"><button id="posterClose">关闭</button>';
      document.body.appendChild(m);
      $('posterClose').onclick = function () { m.style.display = 'none'; };
    }
    $('posterImg').src = dataUrl;
    m.style.display = 'block';
  }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var P = {
    rng: rng, fullDeck: fullDeck, evalHand: evalHand, catName: catName, catOf: catOf, cardStr: cardStr,
    RANGES: RANGES, rangeCombos: rangeCombos, equity: equity,
    genSpot: genSpot, judgeSpot: judgeSpot, genShowdown: genShowdown, genEstimate: genEstimate, EQ_BUCKETS: EQ_BUCKETS,
    $: $, cardHTML: cardHTML, cardsHTML: cardsHTML, store: store, qs: qs, track: track, copyText: copyText,
    Track: Track, makePoster: makePoster, showPoster: showPoster, pct: pct, esc: esc
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
  G.Poker = P;
})(typeof window !== 'undefined' ? window : this);
