// 妙搭小站 - Service Worker
// 缓存分层：
//   1) ASSETS（壳层）：所有页面 + 共享样式/脚本/图标 + 书库索引，install 时预缓存，保证首次装完即可离线打开任意页面；
//      体积预算 2200KB（tools/audit_static.mjs 校验）。大体积低频资源不进此表：
//      书库阅读器 biquge.html + biquge.js（230KB，正文本就运行时缓存，壳层离线无意义）、
//      cet4.html（87KB，仅学习板块链入）、icon-512.png（安装时浏览器按 manifest 直接拉取）；
//   2) 运行时缓存：分书正文 novels_content_*.js（三国演义 1.7MB 只在真正阅读时才加载）、peerjs.min.js（联机才用）、apps/shot-*.png（下载页配图）
//      等低频大资源不进预缓存，首次真正用到时再写入缓存，避免首访白下 2MB+；
//   3) TTS_CACHE：离线语音模型单独存放，跨版本保留。
const CACHE_NAME = 'miaoda-station-v62';
// 离线语音引擎/模型独立缓存（体积约 45MB，跨 SW 版本长期保留，不随主缓存清理）
const TTS_CACHE = 'biquge-tts-v1';
const ASSETS = [
  'index.html',
  'terms.html',
  'privacy.html',
  'qipai-notice.js',
  'apps.html',
  'go.html',
  'chess.html',
  'xiangqi.html',
  'intchess.html',
  'gomoku.html',
  'reversi.html',
  'checkers.html',
  'junqi.html',
  'animals.html',
  'snake.html',
  'fun.html',
  'airplane.html',
  'hrd.html',
  'sudoku.html',
  'nonogram.html',
  'slitherlink.html',
  'calc24.html',
  'guessnum.html',
  'pomodoro.html',
  'tool-random.html',
  'tool-convert.html',
  'tool-password.html',
  'wordcard.html',
  'stats.html',
  'daily.html',
  'sokoban.html',
  '2048.html',
  'minesweeper.html',
  'jump.html',
  'tetris.html',
  'breakout.html',
  'memory.html',
  'mole.html',
  'dino.html',
  'pong.html',
  'shogi.html',
  'draughts.html',
  'hashi.html',
  'nurikabe.html',
  'akari.html',
  'lianliankan.html',
  'p15.html',
  'drawboard.html',
  'whitenoise.html',
  'backup.html',
  'chess-hub.html',
  'puzzle-hub.html',
  'casual-hub.html',
  'tools-hub.html',
  'cards-hub.html',
  'klondike.html',
  'spider.html',
  'doudizhu.html',
  'uno.html',
  'learn-hub.html',
  'arithmetic.html',
  'typing.html',
  'audio-hub.html',
  'eartraining.html',
  'metronome.html',
  'musicbox.html',
  'rhythm.html',
  'create-hub.html',
  'pixelart.html',
  'pet.html',
  'mahjong-hub.html',
  'mahjong.html',
  'mahjong-sichuan.html',
  'mahjong-guangdong.html',
  'mahjong-guobiao.html',
  'mahjong-hongkong.html',
  'mahjong-taiwan.html',
  'mahjong-japan.html',
  'mahjong-guangxi.html',
  'zhajinhua.html',
  'cardtrain.html',
  'account.html',
  'fx.css',
  'fx.js',
  'novels_index.js',
  'assets/ink-gold-banner.webp',
  'sounds.js',
  'rank.js',
  'net.js',
  'manifest.json',
  'rules/mahjong-core.js',
  'icon_chess_192.webp',
  'icon_puzzle_192.webp',
  'icon_casual_192.webp',
  'icon_cards_192.webp',
  'icon_mahjong_192.webp',
  'icon_learn_192.webp',
  'icon_music_192.webp',
  'icon_create_192.webp',
  'icon_tools_192.webp',
  'icon_jingshua_192.webp',
  'icon_jingsuo_192.webp',
  'icon_jingyao_192.webp',
  'icon-192.png',
  'favicon.ico'
];

// 每批并发数：88 个请求同时打出去会在手机端造成带宽争抢和内存峰值
const PRECACHE_CONCURRENCY = 6;

// 主缓存只 open 一次，后续 fetch 复用同一个 Promise，避免每次请求重复 caches.open 开销
let mainCacheP = null;
function openMainCache() {
  if (!mainCacheP) mainCacheP = caches.open(CACHE_NAME);
  return mainCacheP;
}

async function precache(list, cache) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(PRECACHE_CONCURRENCY, list.length) }, async () => {
    while (cursor < list.length) {
      const url = list[cursor++];
      try {
        await cache.add(url);
      } catch (err) {
        // 单个资源失败不影响其余资源，安装继续；发布前由 tools/audit_static.mjs 校验清单
        console.warn('[SW] 预缓存失败:', url, err);
      }
    }
  });
  await Promise.all(workers);
}

self.addEventListener('install', (e) => {
  e.waitUntil(openMainCache().then((cache) => precache(ASSETS, cache)));
  self.skipWaiting();
});

// 允许页面主动通知等待中的新 SW 立即接管（配合前端 controllerchange 平滑刷新）
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          // 保留当前主缓存与离线语音缓存（模型很大，不随版本重下）
          .filter((k) => k !== CACHE_NAME && k !== TTS_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// 判断是否为离线 TTS 引擎/模型资源（根目录 /tts/ 或 /games/tts/ 均命中）
function isTtsResource(url) {
  try {
    const u = new URL(url);
    return u.origin === self.location.origin && u.pathname.includes('/tts/');
  } catch (e) {
    return false;
  }
}
// 前端降级直连标记：?net=1 时完全绕开缓存（规避个别 X5 内核缓存流卡死）
function isNetBypass(url) {
  try { return new URL(url).searchParams.get('net') === '1'; } catch (e) { return false; }
}
// 离线时导航请求的页面兜底：书库只回退到自身，其余页面统一回首页
async function navFallback(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  try {
    if (new URL(req.url).pathname.endsWith('biquge.html')) {
      const b = await caches.match('biquge.html');
      if (b) return b;
    }
  } catch (e) {}
  return (await caches.match('index.html')) || (await caches.match('./'));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  // 只接管同源请求：账号后端（127.0.0.1:5000）、PeerJS 信令、STUN 等跨域请求交还浏览器，
  // 否则后端离线时会被 SW 伪造成 504，前端无法区分“服务没开”和“页面离线”。
  if (url.origin !== self.location.origin) return;

  // 0) APK 安装包：已迁至 GitHub Release 托管，本站不再提供 .apk。
  //    此规则仅作兜底，避免残留 .apk 请求（静刷约 43 MB）写入离线缓存撑爆配额。
  if (url.pathname.toLowerCase().endsWith('.apk')) return;

  // 1) 页面导航（HTML）：网络优先，保证每次打开都是最新版（根治“首次显示旧版、要再刷新一次”）；
  //    断网时才回退缓存，实现离线可开。
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            openMainCache().then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => navFallback(req))
    );
    return;
  }

  // 2) 书库正文分卷：网络优先，保证内容更新立即生效；首次阅读后进入缓存，之后断网可读
  if (/\/novels_content_[^/]*\.js$/.test(url.pathname)) {
    e.respondWith((async () => {
      try {
        const resp = await fetch(req);
        if (resp && resp.ok) {
          const copy = resp.clone();
          openMainCache().then((c) => c.put(req, copy)).catch(() => {});
        }
        return resp;
      } catch (err) {
        const hit = await caches.match(req, { ignoreSearch: true });
        if (hit) return hit;
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  // 3) 离线语音资源
  if (isTtsResource(req.url)) {
    // 前端显式要求绕缓存直连（X5 流式卡死时的兜底通道）
    if (isNetBypass(req.url)) {
      e.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true })));
      return;
    }
    e.respondWith(
      caches.open(TTS_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const resp = await fetch(req);
          if (resp && (resp.ok || resp.type === 'opaque')) {
            try { cache.put(req, resp.clone()); } catch (err) {}
          }
          return resp;
        } catch (err) {
          const fallback = await cache.match(req);
          if (fallback) return fallback;
          throw err;
        }
      })
    );
    return;
  }

  // 4) 其余同源静态资源：缓存优先，未命中走网络并写入缓存
  //    （截图、联机库等低频大资源就靠这一步做“首次使用即缓存”，不占 install 流量）
  e.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === 'basic') {
            const copy = resp.clone();
            openMainCache().then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() =>
          // 离线且未命中缓存时必须返回真正的 Response，不能把 undefined 交给 respondWith
          new Response('', { status: 504, statusText: 'Offline' })
        );
    })
  );
});
