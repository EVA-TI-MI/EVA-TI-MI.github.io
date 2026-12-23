/* ===== 妙搭小站 · 账号与排行榜客户端 rank.js =====
 * 后端地址优先级：localStorage.miaodaApiBase > PUBLIC_API 常量 > 本机/局域网自动探测。
 * 公网后端部署后，把下面 PUBLIC_API 填成后端地址（HTTPS）即可。
 * 用法：<script src="rank.js"></script>
 *   window.RANK.isAuthed() / login() / logout() / register() / report(game,score,meta)
 * 登录后每 60s 自动扫描 localStorage 中全部游戏的最佳成绩并补录到后端。
 */
(function () {
  'use strict';
  var PUBLIC_API = 'https://43-167-156-115.sslip.io:8443'; // 东京轻量服务器 nginx HTTPS 反代
  var API = 'http://127.0.0.1:5000';
  // 公网静态版且未配置任何后端地址时，直接判定为“后端未启用”：
  // 不再向 127.0.0.1:5000 发请求（公网访客必然 ERR_CONNECTION_REFUSED），
  // 账号/排行榜走降级提示，本地成绩不受影响。
  var BACKEND_ENABLED = true;
  var UNAVAILABLE_MSG = '公网静态版未启用账号后端，排行榜仅在本机/局域网部署时可用';
  try {
    var savedBase = localStorage.getItem('miaodaApiBase');
    if (savedBase) {
      API = savedBase;
    } else if (PUBLIC_API) {
      API = PUBLIC_API;
    } else {
      var host = location.hostname;
      // 仅当页面通过局域网 IP 打开（如手机访问本机电脑）时，自动指向同一主机的后端；
      // 公网域名/IP 不自动拼接 :5000，避免生成无效地址。
      var isLan = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
      var isLocal = (host === '' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1');
      if (isLan) API = location.protocol + '//' + host + ':5000';
      if (!isLan && !isLocal) BACKEND_ENABLED = false;
    }
  } catch (e) {}
  var TOKEN_KEY = 'miaodaToken', USER_KEY = 'miaodaUser';
  var warned = false;

  function isSecureTransport() {
    try {
      var u = new URL(API);
      var h = (u.hostname || '').toLowerCase();
      return u.protocol === 'https:' || h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]';
    } catch (e) {
      return false;
    }
  }
  var INSECURE_MSG = '账号功能需要 HTTPS 或仅在本机使用；局域网 HTTP 已禁用登录/注册';
  function isSensitivePath(path) {
    return /^\/api\/(register|login|logout|me|score|scores-batch)(\/|$)/.test(path);
  }

  function warnOnce() {
    if (!warned) { warned = true; console.warn('[排行榜] 后端未启动或不可达：请在本机运行 server/start.bat'); }
  }
  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function getUser() { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { return null; } }
  function api(path, opts) {
    if (!BACKEND_ENABLED) {
      return Promise.resolve({ ok: false, msg: UNAVAILABLE_MSG });
    }
    if (isSensitivePath(path) && !isSecureTransport()) {
      return Promise.resolve({ ok: false, msg: INSECURE_MSG });
    }
    opts = opts || {};
    opts.headers = opts.headers || {};
    var t = getToken();
    if (t) opts.headers['Authorization'] = 'Bearer ' + t;
    return fetch(API + path, opts).then(function (r) { return r.json(); }).catch(function () { warnOnce(); return { ok: false, msg: '后端不可达' }; });
  }

  /* 各游戏本地最佳成绩键：
   *  {game, key, parse} parse: 'num' 直接数值 / 'jsonMin' JSON对象取最小值（时长/步数越小越好）
   */
  var GAME_KEYS = [
    { game: '2048', key: 'miaoda2048BestV43', parse: 'num' },
    { game: 'minesweeper', key: 'miaodaMineBestV43', parse: 'num' },
    { game: 'tetris', key: 'miaodaTetrisBestV44', parse: 'num' },
    { game: 'breakout', key: 'miaodaBreakoutBestV44', parse: 'num' },
    { game: 'mole', key: 'miaodaMoleBestV44', parse: 'num' },
    { game: 'jump', key: 'miaodaJumpBestV43', parse: 'num' },
    { game: 'dino', key: 'miaodaDinoBestV44', parse: 'num' },
    { game: 'pong', key: 'miaodaPongBestV44', parse: 'num' },
    { game: 'memory', key: 'miaodaMemoryBestV44', parse: 'jsonMin' },
    { game: 'lianliankan', key: 'miaodaLianlianBestV47', parse: 'jsonMin' },
    { game: 'sudoku', key: 'miaodaSudokuBestV42', parse: 'jsonMin' },
    { game: 'hrd', key: 'miaodaHrdBestV42', parse: 'jsonMin' },
    { game: 'sokoban', key: 'miaodaSokobanBestV43', parse: 'num' },
    { game: 'nonogram', key: 'miaodaNonogramBestV46', parse: 'jsonMin' },
    { game: 'slitherlink', key: 'miaodaSlitherBestV46', parse: 'jsonMin' },
    { game: 'hashi', key: 'miaodaHashiBestV47', parse: 'jsonMin' },
    { game: 'nurikabe', key: 'miaodaNurikabeBestV47', parse: 'jsonMin' },
    { game: 'akari', key: 'miaodaAkariBestV47', parse: 'jsonMin' },
    { game: 'calc24', key: 'miaodaCalc24BestV46', parse: 'num' },
    { game: 'guessnum', key: 'miaodaGuessNumBestV46', parse: 'num' },
    { game: 'p15', key: 'miaodaP15BestV47', parse: 'num' },
    { game: 'reversi', key: 'miaodaReversiBestV45', parse: 'num' },
    { game: 'junqi', key: 'miaodaJunqiBestV45', parse: 'num' },
    { game: 'checkers', key: 'miaodaCheckersBestV45', parse: 'jsonMin' },
    { game: 'animals', key: 'miaodaAnimalsBestV45', parse: 'num' }
  ];
  var SNAKE_KEY = 'neonSnakeHighScore'; // 腾蛇按用户带后缀 neonSnakeHighScore_<username>

  function readLocal(key, parse) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null || raw === '') return null;
      if (parse === 'jsonMin') {
        var o = JSON.parse(raw);
        var vals = Object.keys(o).map(function (k) { return parseInt(o[k], 10); }).filter(function (v) { return isFinite(v); });
        if (!vals.length) return null;
        return Math.min.apply(null, vals);
      }
      var n = parseInt(raw, 10);
      return isFinite(n) ? n : null;
    } catch (e) { return null; }
  }

  var RANK = {
    apiBase: API,
    available: BACKEND_ENABLED,
    isAuthed: function () { return BACKEND_ENABLED && !!getToken() && isSecureTransport(); },
    getUser: getUser,

    register: function (username, password, nickname) {
      return api('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: username, password: password, nickname: nickname }) })
        .then(function (d) { if (d.ok) RANK._setAuth(d); return d; });
    },
    login: function (username, password) {
      return api('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: username, password: password }) })
        .then(function (d) { if (d.ok) RANK._setAuth(d); return d; });
    },
    logout: function () {
      var t = getToken();
      localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY);
      // 绝不把 Bearer token 发到 HTTP 局域网地址
      if (t && BACKEND_ENABLED && isSecureTransport()) { try { fetch(API + '/api/logout', { method: 'POST', headers: { 'Authorization': 'Bearer ' + t } }); } catch (e) {} }
    },
    _setAuth: function (d) {
      try {
        localStorage.setItem(TOKEN_KEY, d.token);
        localStorage.setItem(USER_KEY, JSON.stringify({ username: d.username, nickname: d.nickname }));
      } catch (e) {}
    },

    /* 上报一条成绩（未登录/后端不可达时静默跳过，本地成绩不受影响） */
    report: function (game, score, meta) {
      if (!RANK.isAuthed()) return;
      if (!isFinite(score)) return;
      api('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: game, score: Math.round(score), meta: meta || '' }) });
    },

    /* 扫描本地全部游戏最佳成绩补录到后端（登录后自动调用/定时）
     * 本地去重：记录已成功上报的 (用户, 游戏) → 分数，只有新增/变化的成绩才发请求，
     * 并附带幂等 client_id，后端 (user, game, client_id) 唯一，重复补录不会重复入库。 */
    syncLocalBest: function () {
      if (!RANK.isAuthed()) return;
      var u = getUser();
      var uname = (u && u.username) ? u.username : '';
      var synced = {};
      try { synced = JSON.parse(localStorage.getItem('miaodaScoreSynced') || '{}') || {}; } catch (e) { synced = {}; }
      var payload = [];
      function pushItem(g, v) {
        var k = uname + ':' + g;
        if (synced[k] !== undefined && String(synced[k]) === String(v)) return;
        payload.push({ game: g, score: v, client_id: (g + ':' + v).slice(0, 64) });
      }
      for (var i = 0; i < GAME_KEYS.length; i++) {
        var g = GAME_KEYS[i];
        var v = readLocal(g.key, g.parse);
        if (v !== null && v > 0) pushItem(g.game, v);
      }
      if (u && u.username) {
        var sv = readLocal(SNAKE_KEY + '_' + u.username, 'num');
        if (sv === null) sv = readLocal(SNAKE_KEY, 'num');
        if (sv !== null && sv > 0) pushItem('snake', sv);
      }
      if (!payload.length) return;
      api('/api/scores-batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: payload }) })
        .then(function (d) {
          if (!d || !d.ok) return;
          var next = {};
          try { next = JSON.parse(localStorage.getItem('miaodaScoreSynced') || '{}') || {}; } catch (e) { next = {}; }
          for (var j = 0; j < payload.length; j++) next[uname + ':' + payload[j].game] = payload[j].score;
          try { localStorage.setItem('miaodaScoreSynced', JSON.stringify(next)); } catch (e) {}
        });
    }
  };

  /* 登录后每 60s 自动补录一次本地成绩。
   * 只在页面可见时同步：后台标签页跳过，避免多标签堆积 60s 定时器空转耗电/无谓网络请求；
   * 用 setTimeout 链式调度，且保留句柄，便于页面卸载时清理。 */
  var syncTimer = null;
  function scheduleSync() {
    if (document.hidden || !RANK.isAuthed()) {
      syncTimer = setTimeout(scheduleSync, 60000);
      return;
    }
    RANK.syncLocalBest();
    syncTimer = setTimeout(scheduleSync, 60000);
  }
  function startSync() { if (!syncTimer) scheduleSync(); }
  function stopSync() { if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopSync(); else startSync();
  });
  window.addEventListener('pagehide', stopSync);
  // 从 bfcache 返回时 pagehide 已停表，需重新启动轮询
  window.addEventListener('pageshow', function (e) { if (e.persisted) startSync(); });
  window.addEventListener('beforeunload', stopSync);
  startSync();

  window.RANK = RANK;
})();
