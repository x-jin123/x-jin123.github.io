/* ============================================================
   X-jin · main.js
   1 常量与默认值      2 存储与工具      3 设置应用
   4 时钟             5 搜索            6 侧边栏
   7 图标网格          8 小组件          9 Dock
   10 设置面板绑定     11 账号           12 备份与重置     13 启动
   ============================================================ */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad = n => String(n).padStart(2, '0');
  const DB_KEY = 'xjin-nav-v2';

  /* ---------------- 0. 存储层 ----------------
     装成扩展时走 chrome.storage.local：它属于扩展自己的存储，清「Cookie 和其他网站数据」不会丢；
     直接双击 index.html（file://）时没有 chrome.storage，退回 localStorage，功能一样只是没那么抗清缓存。
     读取全部走内存镜像 MEM，所以上层代码仍是同步取值；写入先进镜像再异步落盘（chrome.storage 是异步 API）。
     旧版存在 localStorage 里的数据不自动搬过来——需要旧数据时用设置里的「导入 / 一键还原」。 */
  const HAS_CHROME_STORE = (() => {
    try { return !!(typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local); } catch (e) { return false; }
  })();
  const MEM = Object.create(null);
  const STORE_KEYS = [DB_KEY, 'xjin-icon-memo', 'xjin-icon-shape3', 'xjin-icon-shape4', 'xjin-bing', 'xjin-bk-opts'];
  /* 存档在 localStorage 里再放一份镜像：chrome.storage 偶发读超时 / 扩展刚重载时回调不回来，
     以前会当成「没有存档」直接落一份默认值，表现就是「每次开新标签设置全被重置」。 */
  const LS_MIRROR = DB_KEY + '-ls';

  function memGet(k) { return (k in MEM) ? MEM[k] : null; }

  let persistChain = Promise.resolve();
  function persistKey(k, v) {
    if (HAS_CHROME_STORE) {
      persistChain = persistChain.then(() => new Promise(res => {
        try {
          if (v === null) chrome.storage.local.remove(k, () => res());
          else chrome.storage.local.set({ [k]: v }, () => res());
        } catch (e) { res(); }
      })).catch(() => {});
    } else {
      try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {}
    }
  }
  function memSet(k, v) { MEM[k] = v; persistKey(k, v); }
  function memDel(k) { delete MEM[k]; persistKey(k, null); }

  /* 启动时一次性把几个键读进镜像；扩展里首开且为空就保持默认（不搬旧数据） */
  async function storeLoad() {
    if (HAS_CHROME_STORE) {
      /* 扩展被重载过（context invalidated）时回调可能永远不回来：加个超时兜底，别让整页卡在加载态 */
      const read = new Promise(res => {
        try { chrome.storage.local.get(STORE_KEYS, r => res(r || {})); } catch (e) { res({}); }
      });
      const timeout = new Promise(res => setTimeout(() => res({}), 1500));
      const o = await Promise.race([read, timeout]);
      STORE_KEYS.forEach(k => { MEM[k] = (o[k] === undefined) ? null : o[k]; });
    } else {
      STORE_KEYS.forEach(k => {
        try { MEM[k] = localStorage.getItem(k); } catch (e) { MEM[k] = null; }
      });
    }
  }

  /* ---------------- 1. 常量与默认值 ---------------- */

  const ENGINES = [
    { id: 'all',      name: '综合搜索',   url: 'https://www.baidu.com/s?wd=%s',   icon: 'https://www.baidu.com/favicon.ico' },
    { id: 'bing',     name: '必应',       url: 'https://www.bing.com/search?q=%s', icon: 'https://www.bing.com/favicon.ico' },
    { id: 'baidu',    name: '百度',       url: 'https://www.baidu.com/s?wd=%s',   icon: 'https://www.baidu.com/favicon.ico' },
    { id: 'google',   name: '谷歌',       url: 'https://www.google.com/search?q=%s', icon: 'https://www.google.com/favicon.ico' },
    { id: 'sogou',    name: '搜狗',       url: 'https://www.sogou.com/web?query=%s', icon: 'https://www.sogou.com/favicon.ico' },
    { id: 'zhihu',    name: '知乎',       url: 'https://www.zhihu.com/search?type=content&q=%s', icon: 'https://www.zhihu.com/favicon.ico' },
    { id: 'bilibili', name: '哔哩哔哩',   url: 'https://search.bilibili.com/all?keyword=%s', icon: 'https://www.bilibili.com/favicon.ico' },
    { id: 'taobao',   name: '淘宝',       url: 'https://s.taobao.com/search?q=%s', icon: 'https://www.taobao.com/favicon.ico' },
    { id: 'douyin',   name: '抖音',       url: 'https://www.douyin.com/search/%s', icon: 'https://www.douyin.com/favicon.ico' }
  ];
  const engineOf = id => {
    const c = (state.set && state.set.search && state.set.search.custom) || [];
    return ENGINES.find(e => e.id === id) || c.find(e => e.id === id) || ENGINES[1];
  };
  /* 内置 + 自己加的，按 id 去重（自己加的覆盖内置同名 id 不会发生，但顺序上排后面） */
  const allEngines = () => {
    const c = (state.set && state.set.search && state.set.search.custom) || [];
    return ENGINES.concat(c);
  };
  /* 自定义引擎没填图标时，用它的域名去取 favicon */
  function engineIcon(e) {
    if (!e) return '';
    if (e.icon) return e.icon;
    try { return 'https://' + new URL(String(e.url || '').replace('%s', '')).host + '/favicon.ico'; }
    catch (err) { return ''; }
  }
  function engineIcoHTML(e, cls) {
    const src = engineIcon(e);
    const ch = esc(String(e && e.name ? e.name : '?').slice(0, 1));
    return '<span class="' + (cls || 'm-ico') + '">' +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" data-eng-ico="1">' : '') +
      '<b class="ico-fb on">' + ch + '</b></span>';
  }
  /* 首字先顶上，图标真加载出来了再让位；404 就一直是首字，不会出现破图 */
  function fixEngineIcons(root) {
    const done = img => {
      const fb = img.parentNode && img.parentNode.querySelector('.ico-fb');
      if (fb) fb.classList.remove('on');
      img.hidden = false;
    };
    const fail = img => {
      img.hidden = true;
      const fb = img.parentNode && img.parentNode.querySelector('.ico-fb');
      if (fb) fb.classList.add('on');
    };
    $$('img[data-eng-ico]', root || document).forEach(img => {
      if (img.dataset.engBound) return;
      img.dataset.engBound = '1';
      img.addEventListener('load', () => done(img));
      img.addEventListener('error', () => fail(img));
      if (img.complete) {
        if (img.naturalWidth > 0) done(img); else fail(img);
      }
    });
  }

  /* file 写上真实文件名：晨雾那张是 png，早先按 .jpg 拼路径会 404（切过去就是黑屏） */
  const WALLS = [
    { id: 'standard', name: '标准', file: 'wall-standard.png' },
    { id: 'aurora', name: '极光', file: 'wall-aurora.jpg' },
    { id: 'nebula', name: '星云', file: 'wall-nebula.jpg' },
    { id: 'dawn',   name: '晨雾', file: 'wall-dawn.png' },
    { id: 'city',   name: '夜景', file: 'wall-city.jpg' },
    { id: 'ink',    name: '水墨', file: 'wall-ink.jpg' },
    { id: 'flow',   name: '流体', file: 'wall-flow.jpg' },
    { id: 'silk',   name: '丝带', file: 'wall-silk.jpg' }
  ];
  const wallFile = id => {
    const w = WALLS.filter(x => x.id === id)[0];
    return 'assets/' + (w && w.file ? w.file : 'wall-' + id + '.jpg');
  };

  /* 自己的壁纸文件夹：assets/wallpapers/ 里放图，清单由 tools\更新壁纸清单.bat 生成（list.json）。
     浏览器不让网页列目录，所以用清单文件代替；file:// 下读不到 json 就当作没有这个文件夹。 */
  const WALL_DIR = 'assets/wallpapers/';
  let WALL_FOLDER = [];
  function loadWallFolder() {
    return fetch(WALL_DIR + 'list.json?t=' + Date.now())
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        const files = j && (Array.isArray(j) ? j : j.files);
        WALL_FOLDER = (files || [])
          .map(n => String(n))
          .filter(n => /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(n) && n !== 'weather-sky.jpg' && n.charAt(0) !== '_');
      })
      .catch(() => { WALL_FOLDER = []; });
  }

  /* 直接读文件夹（Chrome/Edge 86+ 的文件系统访问接口）：选一次 assets\wallpapers，
     之后这里能列目录、上传的图也直接写进去，不用再跑 bat 生成清单。句柄存在 IndexedDB 里。 */
  const WALL_FS = { handle: null, items: [] };
  const WALL_IMG_RE = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
  const fsSupported = () => typeof window.showDirectoryPicker === 'function';
  const wallFsUrl = name => {
    const it = WALL_FS.items.filter(i => i.name === name)[0];
    return it ? it.url : '';
  };
  /* theme.custom 里可能是 'fs:文件名'（文件夹里的图），取地址时换成 blob URL */
  const resolveWall = v => {
    const s = String(v || '');
    return s.indexOf('fs:') === 0 ? wallFsUrl(s.slice(3)) : s;
  };

  function fsDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('xjin-fs', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('handles'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  function fsGet(key) {
    return fsDb().then(db => new Promise((res, rej) => {
      const tx = db.transaction('handles', 'readonly');
      const q = tx.objectStore('handles').get(key);
      q.onsuccess = () => res(q.result || null);
      q.onerror = () => rej(q.error);
    })).catch(() => null);
  }
  function fsPut(key, val) {
    return fsDb().then(db => new Promise((res, rej) => {
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(val, key);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    })).catch(() => false);
  }

  async function scanWallFolder(handle) {
    const h = handle || WALL_FS.handle;
    if (!h) return 0;
    WALL_FS.items.forEach(i => { try { URL.revokeObjectURL(i.url); } catch (e) {} });
    WALL_FS.items = [];
    try {
      for await (const ent of h.entries()) {
        const name = ent[0], fh = ent[1];
        if (!fh || fh.kind !== 'file' || !WALL_IMG_RE.test(name)) continue;
        const f = await fh.getFile();
        WALL_FS.items.push({ name: name, url: URL.createObjectURL(f) });
      }
    } catch (e) { /* 权限被收回或浏览器不支持，就当空 */ }
    WALL_FS.items.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
    return WALL_FS.items.length;
  }

  async function initWallFolder() {
    if (!fsSupported()) return;
    const h = await fsGet('wallDir');
    if (!h) return;
    WALL_FS.handle = h;
    try {
      if (await h.queryPermission({ mode: 'readwrite' }) === 'granted') await scanWallFolder(h);
    } catch (e) {}
  }

  const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
  /* 下班卡片可选字体（只用系统里普遍存在的几类） */
  const OFF_FONTS = {
    system: 'inherit',
    sans: '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    serif: '"Songti SC", "SimSun", Georgia, serif',
    mono: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace',
    round: '"PingFang SC", "Yuanti SC", "Microsoft YaHei UI", system-ui, sans-serif'
  };
  const LUNAR_DAY = ['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十',
    '十一','十二','十三','十四','十五','十六','十七','十八','十九','二十',
    '廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];

  const DEFAULTS = {
    open: { icon: 'blank', result: 'blank', wheel: true },
    search: {
      show: true, width: 60, height: 46, radius: 23, opacity: 0.5,
      placeholder: '只言片语，可寻万物',
      engine: 'bing',
      list: ['all', 'bing', 'baidu', 'google', 'sogou', 'zhihu', 'bilibili', 'taobao', 'douyin'],
      /* 自己加的搜索引擎：{ id, name, url（用 %s 代表关键词）, icon（可空） } */
      custom: []
    },
    icon: { style: 'real', size: 60, radius: 14, gap: 24, colGap: 24, perRow: 8, fixedPerRow: true, name: true, nameSize: 12, maxWidth: 1350, opacity: 1 },
    clock: { size: 70, weight: '400', font: 'serif', color: 'auto', fg: '', showSec: true, h24: true, lunar: true, week: true, migr24: true },
    theme: { mode: 'standard', wall: 'standard', custom: '', dim: 40, blur: 0, glass: 26, randomWall: false, bing: false, cardTone: 60, cardAlpha: 0.4, stdGray: 20 },
    layout: { minimal: false, yiyan: false, widgets: true, widgetsHomeOnly: true, lock: false },
    sidebar: {
      side: 'left', mode: 'icon', attach: 'docked', autoHide: false, remember: true,
      iconSize: 28, itemGap: 4, width: 54, bgAlpha: 0, bgColor: '#ffffff', radius: 6
    },
    widget: {
      order: ['weather', 'calendar', 'memo', 'offwork'],
      weather: { on: true, city: '珠海', look: { custom: false, font: 'system', fg: '', num: '', numSize: 0, bg: '', radius: null, alpha: 1, w: 0, h: 164 } },
      calendar: { on: true, weekStart: '1', look: { custom: false, font: 'system', fg: '', num: '', numSize: 0, bg: '', radius: null, alpha: 1, w: 0, h: 164 } },
      memo: { on: true, look: { custom: false, font: 'system', fg: '', num: '', numSize: 0, bg: '', radius: null, alpha: 1, w: 0, h: 164 } },
      offwork: {
        on: true, workStart: '09:00', workEnd: '18:00', days: [1, 2, 3, 4, 5],
        payday: 15, salary: 12000, hname: '春节', hdate: '2027-02-06',
        bg: '#1b2330', fg: '#dfe6f2', num: '#ffffff', numSize: 34, font: 'system', radius: 18, custom: false,
        w: 0, h: 164
      }
    },
    dock: { show: true, attach: 'docked', size: 38, gap: 14, bgAlpha: 0, bgColor: '#ffffff', name: false, alpha: 0.9 }
  };

  /* ---------------- 云端账号（Cloudflare Pages + D1 + KV） ----------------
     只有部署成网页版（public/ + functions/）时，页面里才会先注入 window.XJIN_CLOUD='/api'；
     扩展 / file:// 打开时这个值不存在，继续走本地账号，两边互不影响。
     分工：D1 存用户和设置正文，KV 存会话（30 天）和一份设置热缓存。 */
  const CLOUD_BASE = (function () {
    let v = '';
    try { v = String(localStorage.getItem('xjin-cloud-base') || '').trim(); } catch (e) {}
    if (!v) {
      /* 同域部署（Cloudflare Pages 直接从 Git 构建）：接口就在自己身上 */
      if (/\.pages\.dev$/i.test(location.hostname)) v = '/api';
      else v = String(window.XJIN_CLOUD || '').trim();
    }
    if (!v || !/^https?:/i.test(location.protocol)) return '';
    try { return new URL(v, location.origin).href.replace(/\/+$/, ''); } catch (e) { return ''; }
  })();
  const cloudOn = function () { return !!CLOUD_BASE; };
  const TOKEN_KEY = 'xjin-cloud-token';
  function cloudToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setCloudToken(t) {
    try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }
  async function api(path, opts) {
    opts = opts || {};
    /* 统一用 text/plain + token 走 query：这两种都属于浏览器的"简单请求"，
       不会先发一次 OPTIONS 预检，跨域时能省掉一个来回（这条线一个来回要好几秒） */
    const headers = { 'content-type': 'text/plain;charset=UTF-8' };
    let url = CLOUD_BASE + path;
    if (opts.auth !== false) {
      const t = cloudToken();
      if (t) url += (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + encodeURIComponent(t);
    }
    const req = {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body == null ? undefined : JSON.stringify(opts.body),
      credentials: 'omit',
      cache: 'no-store'
    };
    /* 部分网络到 pages.dev 的握手会偶发卡住：单次最多等 10 秒，网络类错误最多试 3 次 */
    const tries = opts.tries || 3;
    let last = null;
    for (let i = 0; i < tries; i++) {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 10000) : 0;
      try {
        const res = await fetch(url, ctl ? Object.assign({ signal: ctl.signal }, req) : req);
        clearTimeout(timer);
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (!res.ok) {
          const err = new Error((data && data.error) || ('网络错误 ' + res.status));
          err.status = res.status;
          throw err;
        }
        return data || {};
      } catch (e) {
        clearTimeout(timer);
        last = e;
        if (e && e.status >= 400 && e.status < 500) throw e;  // 服务端明确回错，重试没意义
        if (i < tries - 1) await new Promise(function (r) { setTimeout(r, 700 + i * 800); });
      }
    }
    const err = new Error('云端暂时连不上，请稍后重试');
    err.status = 0;
    err.cause = last;
    throw err;
  }

  /* 要同步的东西：设置 + 分组 + 图标 + Dock + 备忘 */
  function syncPayload() {
    return {
      set: state.set, groups: state.groups, apps: state.apps,
      dock: state.dock, notes: state.notes, active: state.active
    };
  }
  let pushTimer = 0, pushFail = 0, lastPushed = '';
  /* cloudSynced：这一份数据确认和云端对上了才允许上传。
     没对上就推，会用本机旧数据把云端盖掉（网络抖动时最容易踩）。
     lastPushed：内容没变就不发，省掉一次好几秒的往返。 */
  let cloudSynced = false, cloudFreshAt = 0;
  /* 只有用户真的动过（点/拖/改设置）才允许上传：
     页面启动时的一堆自动保存不该往云端打，这条线一个来回要好几秒 */
  let userActedAt = 0;
  try {
    const markActed = function () { userActedAt = Date.now(); };
    document.addEventListener('pointerdown', markActed, true);
    document.addEventListener('keydown', markActed, true);
    document.addEventListener('change', markActed, true);
  } catch (e) {}
  function pushCloud() {
    if (!cloudOn() || !state.session || !state.session.cloud) return;
    if (!cloudSynced) return;
    if (Date.now() - cloudFreshAt < 2000) return;   /* 刚把云端那份铺下来，没必要回推 */
    if (Date.now() - userActedAt > 120000) return;  /* 两分钟内没动过，是程序自己在刷，不推 */
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      const body = syncPayload();
      const sig = JSON.stringify(body);
      if (sig === lastPushed) return;
      api('/settings', { method: 'PUT', body: body }).then(function () {
        pushFail = 0;
        lastPushed = sig;
      }).catch(function (e) {
        if (e && e.status === 401) { setCloudToken(''); return; }
        if (pushFail < 5) { pushFail++; setTimeout(pushCloud, 2500 * pushFail); }  /* 网络抖动：退避重发 */
      });
    }, 900);
  }
  function adoptCloud(d) {
    if (!d || typeof d !== 'object') return false;
    ['set', 'groups', 'apps', 'dock', 'notes'].forEach(function (k) {
      if (d[k] != null) state[k] = d[k];
    });
    normalizeState();
    return true;
  }
  function refreshAll() {
    apply();
    reflect();
    renderSidebar();
    renderGrid();
    renderDock();
    renderWidgets();
    renderEngineMenu();
    syncUiAxis();
    fitGrid();
  }

  const DEFAULT_GROUPS = [
    { id: 'home', name: '主页', fixed: true, icon: 'home' },
    { id: 'fav', name: '收藏', fixed: true, icon: 'star' },
    { id: 'ai', name: 'AI 工具', icon: 'ai' },
    { id: 'media', name: '影音', icon: 'play' },
    { id: 'tool', name: '工具箱', icon: 'tool' }
  ];

  const DEFAULT_APPS = [
    { name: '百度', url: 'https://www.baidu.com', group: 'home' },
    { name: '哔哩哔哩', url: 'https://www.bilibili.com', group: 'home' },
    { name: '知乎', url: 'https://www.zhihu.com', group: 'home' },
    { name: '淘宝', url: 'https://www.taobao.com', group: 'home' },
    { name: '京东', url: 'https://www.jd.com', group: 'home' },
    { name: '微博', url: 'https://weibo.com', group: 'home' },
    { name: '豆瓣', url: 'https://www.douban.com', group: 'home' },
    { name: '网易云音乐', url: 'https://music.163.com', group: 'home' },
    { name: '小红书', url: 'https://www.xiaohongshu.com', group: 'home' },
    { name: '爱奇艺', url: 'https://www.iqiyi.com', group: 'home' },
    { name: '腾讯视频', url: 'https://v.qq.com', group: 'home' },
    { name: '少数派', url: 'https://sspai.com', group: 'home' },

    { name: '豆包', url: 'https://www.doubao.com', group: 'ai' },
    { name: 'DeepSeek', url: 'https://chat.deepseek.com', group: 'ai' },
    { name: '通义', url: 'https://tongyi.aliyun.com', group: 'ai' },
    { name: 'Kimi', url: 'https://kimi.moonshot.cn', group: 'ai' },
    { name: '文心一言', url: 'https://yiyan.baidu.com', group: 'ai' },
    { name: '即梦', url: 'https://jimeng.jianying.com', group: 'ai' },

    { name: '优酷', url: 'https://www.youku.com', group: 'media' },
    { name: '芒果TV', url: 'https://www.mgtv.com', group: 'media' },
    { name: '斗鱼', url: 'https://www.douyu.com', group: 'media' },
    { name: '虎牙', url: 'https://www.huya.com', group: 'media' },
    { name: '网易云', url: 'https://music.163.com', group: 'media' },
    { name: 'QQ音乐', url: 'https://y.qq.com', group: 'media' },

    { name: 'GitHub', url: 'https://github.com', group: 'tool' },
    { name: '百度网盘', url: 'https://pan.baidu.com', group: 'tool' },
    { name: '有道翻译', url: 'https://fanyi.youdao.com', group: 'tool' },
    { name: '高德地图', url: 'https://www.amap.com', group: 'tool' },
    { name: '12306', url: 'https://www.12306.cn', group: 'tool' },
    { name: '淘宝联盟', url: 'https://pub.alimama.com', group: 'tool' }
  ];

  /* v2.6.7：照用户给的分组截图（参考 itab）补的分组与站点。
     只在本地还没有这些分组 / 还没有这个网址时补一次，绝不覆盖用户已经改过的数据。 */
  const SEED_GROUPS = [
    { id: 'code', name: '编程', icon: 'code' },
    { id: 'design', name: '设计', icon: 'design.png' },
    { id: 'product', name: '产品', icon: 'work' },
    { id: 'fun', name: '摸鱼', icon: 'game' },
    { id: 'music', name: '音乐', icon: 'music' },
    { id: 'mail', name: '邮箱', icon: 'chat' }
  ];

  const SEED_APPS = [
    /* 编程 */
    { group: 'code', name: 'Apifox', url: 'https://apifox.com' },
    { group: 'code', name: 'GitHub', url: 'https://github.com' },
    { group: 'code', name: 'V2EX', url: 'https://www.v2ex.com' },
    { group: 'code', name: 'React', url: 'https://react.dev' },
    { group: 'code', name: 'Java 学习', url: 'https://www.runoob.com/java/java-tutorial.html' },
    { group: 'code', name: '码云 Gitee', url: 'https://gitee.com' },
    { group: 'code', name: 'CSDN', url: 'https://www.csdn.net' },
    { group: 'code', name: 'w3school', url: 'https://www.w3school.com.cn' },
    { group: 'code', name: 'Stack Overflow', url: 'https://stackoverflow.com' },
    { group: 'code', name: '掘金', url: 'https://juejin.cn' },
    { group: 'code', name: '力扣', url: 'https://leetcode.cn' },
    { group: 'code', name: 'Vue2', url: 'https://v2.cn.vuejs.org' },
    { group: 'code', name: 'Arco Design', url: 'https://arco.design' },
    { group: 'code', name: 'Ant Design', url: 'https://ant.design' },
    { group: 'code', name: '开源中国', url: 'https://www.oschina.net' },
    { group: 'code', name: '极客时间', url: 'https://time.geekbang.org' },
    { group: 'code', name: '开发者搜索', url: 'https://kaifa.baidu.com' },
    /* 设计 */
    { group: 'design', name: '稿定设计', url: 'https://www.gaoding.com' },
    { group: 'design', name: '即时设计', url: 'https://js.design' },
    { group: 'design', name: '花瓣', url: 'https://huaban.com' },
    { group: 'design', name: '站酷', url: 'https://www.zcool.com.cn' },
    { group: 'design', name: 'Dribbble', url: 'https://dribbble.com' },
    { group: 'design', name: '美图设计室', url: 'https://www.x-design.com' },
    { group: 'design', name: '大作', url: 'https://www.bigbigwork.com' },
    { group: 'design', name: '昵图网', url: 'https://www.nipic.com' },
    { group: 'design', name: 'Unsplash', url: 'https://unsplash.com' },
    { group: 'design', name: 'TinyPNG', url: 'https://tinypng.com' },
    { group: 'design', name: 'Iconfont', url: 'https://www.iconfont.cn' },
    { group: 'design', name: '中国色', url: 'http://zhongguose.com' },
    { group: 'design', name: '千图网', url: 'https://www.58pic.com' },
    { group: 'design', name: '包图网', url: 'https://ibaotu.com' },
    { group: 'design', name: '奇迹秀', url: 'https://www.qijishow.com' },
    { group: 'design', name: '字由', url: 'https://www.hellofont.cn' },
    /* 产品 */
    { group: 'product', name: 'FlowUs', url: 'https://flowus.cn' },
    { group: 'product', name: 'Notion', url: 'https://www.notion.so' },
    { group: 'product', name: 'uTools', url: 'https://u.tools' },
    { group: 'product', name: '秘塔写作猫', url: 'https://xiezuocat.com' },
    { group: 'product', name: '石墨文档', url: 'https://shimo.im' },
    { group: 'product', name: '36氪', url: 'https://36kr.com' },
    { group: 'product', name: '知犀思维导图', url: 'https://www.zhixi.com' },
    { group: 'product', name: '少数派', url: 'https://sspai.com' },
    { group: 'product', name: 'iSlide', url: 'https://www.islide.cc' },
    { group: 'product', name: 'boardmix', url: 'https://boardmix.cn' },
    { group: 'product', name: '即时工具', url: 'https://www.67tool.com' },
    { group: 'product', name: '人人都是产品经理', url: 'https://www.woshipm.com' },
    /* AI */
    { group: 'ai', name: '豆包', url: 'https://www.doubao.com' },
    { group: 'ai', name: 'DeepSeek', url: 'https://chat.deepseek.com' },
    { group: 'ai', name: '秘塔 AI 搜索', url: 'https://metaso.cn' },
    { group: 'ai', name: 'Kimi', url: 'https://kimi.moonshot.cn' },
    { group: 'ai', name: 'ChatExcel', url: 'https://chatexcel.com' },
    { group: 'ai', name: '博思 AIPPT', url: 'https://pptgo.cn' },
    { group: 'ai', name: 'AI 工具集', url: 'https://ai-bot.cn' },
    { group: 'ai', name: '即梦 AI', url: 'https://jimeng.jianying.com' },
    { group: 'ai', name: 'mindshow', url: 'https://www.mindshow.fun' },
    { group: 'ai', name: '智谱清言', url: 'https://chatglm.cn' },
    { group: 'ai', name: '扣子', url: 'https://www.coze.cn' },
    { group: 'ai', name: 'Trae', url: 'https://www.trae.com.cn' },
    { group: 'ai', name: '讯飞星火', url: 'https://xinghuo.xfyun.cn' },
    { group: 'ai', name: '文心一格', url: 'https://yige.baidu.com' },
    { group: 'ai', name: '飞书妙记', url: 'https://www.feishu.cn/product/minutes' },
    /* 摸鱼 */
    { group: 'fun', name: '小红书', url: 'https://www.xiaohongshu.com' },
    { group: 'fun', name: '新浪微博', url: 'https://weibo.com' },
    { group: 'fun', name: '爱奇艺', url: 'https://www.iqiyi.com' },
    { group: 'fun', name: '今日热榜', url: 'https://tophub.today' },
    { group: 'fun', name: '优酷', url: 'https://www.youku.com' },
    { group: 'fun', name: '腾讯视频', url: 'https://v.qq.com' },
    { group: 'fun', name: 'Bilibili', url: 'https://www.bilibili.com' },
    { group: 'fun', name: '知乎', url: 'https://www.zhihu.com' },
    { group: 'fun', name: 'Steam', url: 'https://store.steampowered.com' },
    { group: 'fun', name: '抖音', url: 'https://www.douyin.com' },
    { group: 'fun', name: '4399 小游戏', url: 'https://www.4399.com' },
    { group: 'fun', name: '虎牙直播', url: 'https://www.huya.com' },
    { group: 'fun', name: '斗鱼', url: 'https://www.douyu.com' },
    { group: 'fun', name: '番茄小说', url: 'https://fanqienovel.com' },
    { group: 'fun', name: '豆瓣', url: 'https://www.douban.com' },
    { group: 'fun', name: '什么值得买', url: 'https://www.smzdm.com' },
    { group: 'fun', name: '微信读书', url: 'https://weread.qq.com' },
    { group: 'fun', name: '阿里巴巴', url: 'https://www.1688.com' },
    /* 音乐 */
    { group: 'music', name: '网易云音乐', url: 'https://music.163.com' },
    { group: 'music', name: 'QQ 音乐', url: 'https://y.qq.com' },
    { group: 'music', name: '酷狗音乐', url: 'https://www.kugou.com' },
    { group: 'music', name: '咪咕音乐', url: 'https://music.migu.cn' },
    /* 邮箱 */
    { group: 'mail', name: 'Outlook', url: 'https://outlook.live.com/mail/' },
    { group: 'mail', name: '阿里个人邮箱', url: 'https://mail.aliyun.com/' },
    { group: 'mail', name: 'yeah.net', url: 'https://mail.yeah.net/' }
  ];

  const DEFAULT_DOCK = [
    { name: '主页', type: 'home', url: 'home/index.html', icon: 'home.svg' },
    { name: 'QQ', url: 'https://im.qq.com/', icon: 'qq.svg' },
    { name: '邮箱', url: 'https://mail.qq.com/', icon: 'mail.svg' },
    { name: 'GitHub', url: 'https://github.com/', icon: 'github.svg' },
    { name: 'Gitee', url: 'https://gitee.com/', icon: 'gitee.svg' },
    { name: '酷安', url: 'https://www.coolapk.com/', icon: 'coolapk.svg' }
  ];

  /* ---------------- 2. 存储与工具 ---------------- */

  const state = {
    set: clone(DEFAULTS),
    groups: clone(DEFAULT_GROUPS),
    apps: [],
    dock: clone(DEFAULT_DOCK),
    notes: [],
    users: [],
    session: null,
    active: 'home'
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }

  function mergeDeep(base, patch) {
    if (!patch || typeof patch !== 'object') return base;
    Object.keys(patch).forEach(k => {
      const v = patch[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
        base[k] = mergeDeep(base[k], v);
      } else if (v !== undefined) {
        base[k] = v;
      }
    });
    return base;
  }

  function load() {
    // 先铺一份默认数据，再用本地存档逐项覆盖（存档缺字段时不会留下空洞）
    state.apps = DEFAULT_APPS.map((a, i) => ({
      id: 'app' + i, group: a.group, name: a.name, url: a.url, fav: false, icon: ''
    }));
    state.notes = [{
      id: uid(), text: '', title: '新备忘录',
      created: Date.now(), updated: Date.now()
    }];

    let raw = null;
    try { raw = memGet(DB_KEY); } catch (e) { raw = null; }
    /* 兜底：主存储读不到（chrome.storage 超时 / 回调不回来）就用 localStorage 镜像；
       两份都在就比较时间戳，新的赢，避免旧镜像把新设置盖回去。 */
    let mirror = null;
    try { mirror = localStorage.getItem(LS_MIRROR); } catch (e) { mirror = null; }
    const stampOf = s => { try { const o = JSON.parse(s || 'null'); return (o && o.at) || 0; } catch (e) { return 0; } };
    if (!raw && mirror) raw = mirror;
    else if (raw && mirror && stampOf(mirror) > stampOf(raw)) raw = mirror;
    if (!raw) { normalizeState(); return; }
    try {
      const d = JSON.parse(raw);
      /* 镜像/主存储里就是上次完整的设置：这次不再套默认值把用户的项冲掉 */
      if (d.set) state.set = mergeDeep(clone(DEFAULTS), d.set);
      if (Array.isArray(d.groups) && d.groups.length) state.groups = d.groups;
      if (Array.isArray(d.apps)) state.apps = d.apps;
      if (Array.isArray(d.dock) && d.dock.length) state.dock = d.dock;
      if (Array.isArray(d.notes) && d.notes.length) state.notes = d.notes;
      if (Array.isArray(d.users)) state.users = d.users;
      if (d.session) state.session = d.session;
      if (d.active) state.active = d.active;
      if (state.set.sidebar.remember === false) state.active = 'home';
    } catch (e) { /* 解析失败就用默认 */ }
    normalizeState();
    save();
  }

  /* 存档可能是旧版本、也可能是删过分组之后存的：这里统一把孤儿数据归位，避免中栏空白 */
  function normalizeState() {
    const ids = new Set(state.groups.map(g => g.id));
    if (!ids.has('home')) state.groups.unshift({ id: 'home', name: '主页', fixed: true, icon: 'home' });
    if (!ids.has('fav')) state.groups.splice(1, 0, { id: 'fav', name: '收藏', fixed: true, icon: 'star' });
    /* v2.6.7：照分组截图补的分组与站点，只补一次；网址已存在的跳过，用户删掉/改过的不动。
       放在归位之前，存档里 active 指向新分组时才不会被改回主页 */
    if (!state.set.layout.seed267) {
      state.set.layout.seed267 = true;
      SEED_GROUPS.forEach(g => {
        if (!state.groups.some(x => x.id === g.id)) state.groups.push(clone(g));
      });
      const have = new Set(state.apps.map(a => normUrl(a.url)));
      SEED_APPS.forEach(a => {
        const u = normUrl(a.url);
        if (!u || have.has(u)) return;
        have.add(u);
        state.apps.push({ id: uid(), group: a.group, name: a.name, url: a.url, fav: false, icon: '' });
      });
    }
    state.apps.forEach(a => {
      if (!a.id) a.id = uid();
      if (!a.group || !state.groups.some(g => g.id === a.group)) a.group = 'home';
      if (a.fav == null) a.fav = false;
    });
    /* id 撞车（反复导入同一份备份）会让拖动、删除错位，这里补一遍唯一 id */
    const seenId = new Set();
    state.apps.forEach(a => {
      if (seenId.has(a.id)) a.id = uid();
      seenId.add(a.id);
    });
    if (!state.groups.some(g => g.id === state.active)) state.active = 'home';
    if (!Array.isArray(state.notes) || !state.notes.length) {
      state.notes = [{ id: uid(), text: '', title: '新备忘录', created: Date.now(), updated: Date.now() }];
    }
    if (!Array.isArray(state.dock)) state.dock = clone(DEFAULT_DOCK);
    /* v2.4.0：大时间默认改成金色衬线，老存档只迁一次 */
    const ck = state.set.clock;
    if (!ck.migr24) {
      ck.migr24 = true;
      if (!ck.font || ck.font === 'system') ck.font = 'serif';
      if (ck.color === 'white') ck.color = 'auto';
    }
    /* v2.6.8：默认主题改成「标准 + wall-standard 背景」。老存档只在"还停在旧默认值"时才跟着改，
       用户自己挑过的主题/壁纸一律不动 —— 迁移不能顺手把该保留的设置一起覆盖掉。 */
    const th = state.set.theme;
    if (!th.migrStd) {
      th.migrStd = true;
      if (!th.mode || th.mode === 'light') th.mode = 'standard';
      if (!th.custom && (!th.wall || th.wall === 'aurora')) th.wall = 'standard';
    }
    /* v2.6.8：侧栏默认 28px 图标 / 0 间距 / 6px 圆角；还是老默认值（22 / 4 / 12）的存档跟过来 */
    const sb = state.set.sidebar;
    if (!sb.migr28) {
      sb.migr28 = true;
      if (Number(sb.iconSize) === 22) sb.iconSize = 28;
      if (Number(sb.itemGap) === 4) sb.itemGap = 0;
      if (Number(sb.radius) === 12) sb.radius = 6;
    }
    /* v2.7.0：侧栏默认值按设置截图定稿（28px / 间距 4 / 圆角 6 / 栏宽 54）。
       同样只改"还停在旧默认值"的项：间距还是 0、栏宽还是 64 的才跟过来，手动调过的不动。 */
    if (!sb.migr29) {
      sb.migr29 = true;
      if (Number(sb.itemGap) === 0) sb.itemGap = 4;
      if (Number(sb.width) === 64) sb.width = 54;
    }
    /* v2.6.7：分组与站点补给见上方 normalizeState 开头（一次性） */
    /* v2.9.0：标准主题的默认灰度从 0 改成 20。只有「还停在 0（旧默认值）或没设过」的存档跟过来，
       自己拖到别的灰度的不动。 */
    if (!th.migrGray20) {
      th.migrGray20 = true;
      const g = Number(th.stdGray);
      if (!g || isNaN(g)) th.stdGray = 20;
    }
    /* v2.9.0：卡片位置锁定开关（默认锁着，跟以前一样不能拖；关掉才能拖卡片换位置） */
    /* v2.9.8：卡片默认可以拖（含拖进图标区占格）；想锁住到「布局 → 锁定卡片位置」打开。
       老存档里默认是锁着的，统一放开一次，之后按用户的开关走 */
    if (state.set.layout.lockCards == null) state.set.layout.lockCards = false;
    if (!state.set.layout.migrCardDrag) {
      state.set.layout.migrCardDrag = true;
      state.set.layout.lockCards = false;
    }
    /* v2.9.8：打开方式默认改成「新标签页打开」。老存档里还停在旧默认值（self）的跟过来，
       自己手动选了「当前页打开」的……旧值跟默认值长得一样，分不出来，所以只迁这一次，之后按用户选择走 */
    const op = state.set.open;
    if (!op.migrBlank) {
      op.migrBlank = true;
      if (!op.icon || op.icon === 'self') op.icon = 'blank';
      if (!op.result || op.result === 'self') op.result = 'blank';
    }
    if (!Array.isArray(state.set.widget.order) || !state.set.widget.order.length) {
      state.set.widget.order = ['weather', 'calendar', 'memo', 'offwork'];
    }
    /* v2.9.8：卡片可以拖进图标区，占格记在这里（kind → { slot, w, h }），没记就待在顶部那行 */
    if (!state.set.widget.park || typeof state.set.widget.park !== 'object') state.set.widget.park = {};
  }

  function normUrl(u) {
    return String(u || '').trim().replace(/\/+$/, '').toLowerCase();
  }

  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, 120);
  }
  function writeNow() {
    try {
      const payload = JSON.stringify({
        set: state.set, groups: state.groups, apps: state.apps,
        dock: state.dock, notes: state.notes, users: state.users,
        session: state.session, active: state.active,
        at: Date.now()
      });
      memSet(DB_KEY, payload);
      /* 同步写一份 localStorage 镜像，chrome.storage 读不到时靠它兜底 */
      try { localStorage.setItem(LS_MIRROR, payload); } catch (e) { /* 配额满就只留主存储 */ }
      pushCloud();                          /* 登录了云端账号就顺手推上去（防抖 900ms） */
    } catch (e) { /* 配额满时静默 */ }
  }

  /* 要刷新页面前先落盘：chrome.storage 是异步的，写完就 reload 会被打断 */
  async function reloadNow(skipWrite) {
    clearTimeout(saveTimer);
    if (!skipWrite) writeNow();
    try { await persistChain; } catch (e) {}
    location.reload();
  }

  const get = path => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), state.set);
  function setPath(path, val) {
    const ks = path.split('.');
    let o = state.set;
    for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]]) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
    save();
    apply();
    // 影响小组件内容的项要重建卡片，外观类（颜色/字号）只用 CSS 变量就够了
    if (WIDGET_RERENDER.indexOf(path) > -1) {
      renderWidgets();
      if (path === 'widget.weather.city') loadWeather(true);
    }
  }

  /* 这些设置改完要重建小组件，立刻生效，不用刷新页面 */
  const WIDGET_RERENDER = [
    'widget.weather.on', 'widget.weather.city', 'widget.calendar.on', 'widget.calendar.weekStart',
    'widget.memo.on', 'widget.offwork.on', 'widget.offwork.workStart', 'widget.offwork.workEnd',
    'widget.offwork.days', 'widget.offwork.payday', 'widget.offwork.salary',
    'widget.offwork.hname', 'widget.offwork.hdate'
  ];

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add('in'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove('in');
      setTimeout(() => { t.hidden = true; }, 220);
    }, 1800);
  }

  function openUrl(url, where) {
    if (!url) return;
    const target = where === 'blank' ? '_blank' : '_self';
    if (target === '_blank') window.open(url, '_blank', 'noopener');
    else window.location.href = url;
  }

  const hostOf = url => {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  };
  const faviconOf = url => {
    try { return new URL(url).origin + '/favicon.ico'; } catch (e) { return ''; }
  };

  /* 图标优先用 assets/icons/apps/<域名>.png（128px 高清），没有就退回站点 favicon。
     想给某个站点换更清楚的图标，把 128px 的 png 按域名丢进那个文件夹即可。
     新收藏的站点第一次会试几个地址，哪张能显示就记进 ICON_MEMO（localStorage），
     以后打开直接用记下的那张，不再重复探测（浏览器本身也会命中磁盘缓存）。 */
  const ICON_MEMO_KEY = 'xjin-icon-memo';
  let iconMemo = {};
  function loadIconMemo() {
    try { iconMemo = JSON.parse(memGet(ICON_MEMO_KEY) || '{}') || {}; } catch (e) { iconMemo = {}; }
  }
  let iconMemoTimer = 0;
  function saveIconMemo() {
    clearTimeout(iconMemoTimer);
    iconMemoTimer = setTimeout(function () {
      try { memSet(ICON_MEMO_KEY, JSON.stringify(iconMemo)); } catch (e) {}
    }, 300);
  }
  function setIconMemo(host, src) {
    if (!host || !src) return;
    if (/^(assets\/|data:|blob:)/.test(src)) return;   // 本地文件 / 内嵌图不用记
    if (iconMemo[host] === src) return;
    const keys = Object.keys(iconMemo);
    if (keys.length > 400 && !iconMemo[host]) delete iconMemo[keys[0]];
    iconMemo[host] = src;
    saveIconMemo();
  }

  /* 图标怎么摆，回到 2.05 那套：每张图都坐在同样大小的圆角方块里，外轮廓才统一。
     fill  = 图本身就是满幅方块（京东、豆瓣、淘宝、芒果TV…）→ 透明底 + 铺满整格，靠 --grid-radius 裁圆角
     inset = 透明底 / 圆形 / 多边（掘金、力扣、Vue、React…）→ 垫一层派生浅色底 + 缩到 84% 居中
     名单里没有的新图标：加载时用 canvas 量一遍不透明像素占比自动归类，结果记本地。 */
  /* 形状名单分两层：
     第一层 assets/js/icon-shapes.js（脚本按本地图标的 alpha 覆盖率离线算好，页面加载前就有）；
     第二层就是下面这份手工名单，优先级更高，专门修个别判定不对的（比如明明是圆标却被算成方块）。
     这样页面运行时根本不用再读像素 —— 也就没有"跨域 canvas 读不到 → 全被当白底"的老问题。 */
  const ICON_SHAPE = Object.assign({}, (window.XJIN_ICON_SHAPE || {}), {
    /* 方形图：图本身就是一块满幅的彩色方块 → 铺满 100%、透明底、靠圆角裁（无白边无留白） */
    'account.microsoft.com': 'fill', 'amap.com': 'fill', 'bilibili.com': 'fill', 'cloudflare.com': 'fill',
    'douban.com': 'fill', 'doubao.com': 'fill', 'fanyi.youdao.com': 'fill', 'filehelper.weixin.qq.com': 'fill',
    'iqiyi.com': 'fill', 'jd.com': 'fill', 'jimeng.jianying.com': 'fill', 'kafan.cn': 'fill',
    'kimi.moonshot.cn': 'fill', 'mgtv.com': 'fill', 'taobao.com': 'fill',
    'xiaohongshu.com': 'fill', 'zhihu.com': 'fill',
    /* 圆形 / 裸标：一颗圆标或一个字形，垫微透白底 + 缩到 84% 居中 */
    'baidu.com': 'inset', 'yiyan.baidu.com': 'inset', 'chat.deepseek.com': 'inset', 'pub.alimama.com': 'inset',
    'douyu.com': 'inset', 'huya.com': 'inset', 'music.163.com': 'inset', 'sspai.com': 'inset',
    'v.qq.com': 'inset', 'youku.com': 'inset', 'weibo.com': 'inset', 'y.qq.com': 'inset',
    /* 只有一枚裸标、底是透明的（抓来的 favicon 也照这条走）：垫白底缩 84% 才看得清 */
    'github.com': 'inset', 'react.dev': 'inset', 'dribbble.com': 'inset',
    'unsplash.com': 'inset', 'v2ex.com': 'inset',
    /* 这俩抓不到本地图（站点把 favicon 拦了），只能走远程 favicon；它们都是透明底裸标，按 inset 走 */
    'v2.cn.vuejs.org': 'inset', 'cn.vuejs.org': 'inset', 'vuejs.org': 'inset', 'w3school.com.cn': 'inset'
  });

  /* 同一个站点的不同子域共用一张本地图：卡饭有 bbs.、微软登录在 login.*、微信文件传输常写成 wx.qq.com */
  const ICON_HOST_ALIAS = {
    'bbs.kafan.cn': 'kafan.cn',
    'login.live.com': 'account.microsoft.com',
    'login.microsoftonline.com': 'account.microsoft.com',
    'account.live.com': 'account.microsoft.com',
    'signup.live.com': 'account.microsoft.com',
    'wx.qq.com': 'filehelper.weixin.qq.com',
    'web.weixin.qq.com': 'filehelper.weixin.qq.com'
  };

  /* 一个域名可能对应哪几个本地图文件名：别名 → 原名 → 去掉 www./bbs./login. 之类的 → 主域 */
  function localIconNames(host) {
    const out = [];
    const push = h => { if (h && out.indexOf(h) === -1) out.push(h); };
    if (ICON_HOST_ALIAS[host]) push(ICON_HOST_ALIAS[host]);
    push(host);
    const bare = String(host || '').replace(/^(www|m|bbs|wap|login|signup|account|passport|web)\./i, '');
    push(bare);
    const parts = bare.split('.');
    if (parts.length > 2) push(parts.slice(-2).join('.'));
    return out;
  }

  /* 量出来的形状记本地，下次直接套，不再重复算 */
  const SHAPE_MEMO_KEY = 'xjin-icon-shape4';
  let shapeMemo = {};
  function loadShapeMemo() {
    try { shapeMemo = JSON.parse(memGet(SHAPE_MEMO_KEY) || '{}') || {}; } catch (e) { shapeMemo = {}; }
  }
  function saveShapeMemo() {
    try { memSet(SHAPE_MEMO_KEY, JSON.stringify(shapeMemo)); } catch (e) {}
  }
  function shapeOf(host, src) {
    const h = ICON_HOST_ALIAS[host] || host;
    if (ICON_SHAPE[h]) return ICON_SHAPE[h];
    const k = h || src || '';
    return shapeMemo[k] || '';
  }

  /* 「编辑图标 → 图标颜色」里那排色点（参照联想新标签的配色） */
  const ICO_COLORS = ['#3b7cff', '#ffb020', '#ff5a5f', '#8a6a52', '#8fbf4a', '#1f4fd8',
    '#b08a4a', '#6d3f36', '#d33a2c', '#14377a', '#0f9bb0', '#a8d8a8'];

  function appIconSrc(app) {
    const list = iconCandidates(app);
    return list.length ? list[0] : '';
  }

  /* 依次尝试的图标地址：本地高清 png（含子域别名）→ 上次记住的 → favicon.im 大图 → 站点 favicon */
  function iconCandidates(app) {
    if (app.iconMode === 'letter') return [];   // 用户明确选了「文字图标」
    const v = String(app.icon || '').trim();
    if (v) return [v];                        // 手动指定过，就不再探测
    const host = hostOf(app.url);
    if (!host) return [];
    const list = localIconNames(host).map(n => withVer('assets/icons/apps/' + n + '.png'));
    const memo = iconMemo[host];
    if (memo && memo.indexOf('assets/icons/apps/') === -1) list.push(memo);
    list.push('https://favicon.im/' + host + '?larger=true');
    const own = faviconOf(app.url);
    if (own) list.push(own);
    return list.filter(Boolean);
  }

  function hueOf(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }

  /* 「指定每行数量」关掉后：按窗口宽度能排几列就排几列，图标自己流动换行。
     宽度取「中栏上限」和「当前窗口」里小的那个，减掉 .stage-inner 左右各 28px 内边距。 */
  function autoCols(s) {
    const ic = s.icon || {};
    const size = Number(ic.size) || 60;
    const colGap = Number(ic.colGap) || 0;
    const maxW = Number(ic.maxWidth) || 1350;
    const avail = Math.min(maxW, window.innerWidth || 1440) - 56;
    const per = size + 6 + colGap;                       /* 一列占：图标 + 6px 余量 + 列间距 */
    return Math.max(4, Math.min(20, Math.floor((avail + colGap) / per)));
  }

  /* 自由排布：窗口一变就按新宽度重算列数（指定每行数量时什么都不做） */
  function syncCols() {
    if (state.set.icon.fixedPerRow !== false) return;
    document.documentElement.style.setProperty('--grid-cols', autoCols(state.set));
  }

  /* v2.9.0：以前这里会在「一行放不下」时自动把行距压到 2px、图标尺寸压小 16px，
     结果行间距滑块拖到最大也看不出变化（主页 98 个图标必然放不下，永远被压回 2）。
     现在尺寸和间距一律听设置，放不下就让中栏自己滚动（滚动条本来就隐藏），不再偷偷改值。 */
  function fitGrid() {
    const grid = document.getElementById('grid');
    if (!grid) return;
    grid.style.removeProperty('--grid-gap');
    grid.style.removeProperty('--grid-size');
    syncFreeRows();
    fitSpans();
  }

  /* 自由排布时给行一个固定高度：不然整行空着的那一行会塌成 0 高，
     「拖下去留空」就看不出来了。行高取现有图标里最矮的那个（都是同款）。 */
  function syncFreeRows() {
    const grid = document.getElementById('grid');
    if (!grid) return;
    if (!freeMode()) { grid.style.removeProperty('grid-auto-rows'); return; }
    const tiles = $$('.tile[data-id]', grid);
    let h = 0;
    tiles.forEach(t => {
      const v = t.getBoundingClientRect().height;
      if (v > 1 && (!h || v < h)) h = v;
    });
    if (!h) return;
    grid.style.gridAutoRows = Math.round(h) + 'px';
  }

  /* 占格图标（2×1 / 1×2 / 2×2 / 4×2）跟格子严格对齐，全部按实测算：
     · 宽：跨几列就正好压住那几列图标的左右边
     · 高：整块正好等于「几行格子 + 行间距」，名字照旧在最下面一行，
       图标用 flex 把剩下的高度吃满 —— 所以上边齐第一行图标、下边齐最后一行图标
     · 图标大小 / 行距 / 列距一改，fitGrid() 会重新调这里算一遍 */
  function fitSpans() {
    const grid = $('#grid');
    if (!grid) return;
    const tiles = $$('.tile', grid);
    if (!tiles.length) return;
    const one = tiles.find(t => !t.classList.contains('is-span') && !t.classList.contains('tile-add')) ||
      tiles.find(t => !t.classList.contains('tile-add'));
    if (!one) return;
    const cs = getComputedStyle(grid);
    const cg = parseFloat(cs.columnGap) || 0;
    const rg = parseFloat(cs.rowGap) || 0;
    const tracks = String(cs.gridTemplateColumns || '').trim().split(/\s+/).map(parseFloat).filter(n => !isNaN(n));
    const cellW = tracks[0] || 0;
    const size = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--grid-size')) || 60;
    const rowH = one.getBoundingClientRect().height;
    if (!cellW || !rowH) return;
    const inset = Math.max(0, (cellW - size) / 2);   /* 1×1 图标在格子里左右留的白，跨格照抄 */
    /* 名字那一行的高度、上下内边距、图标与名字的间距，全部照 1×1 的来，
       这样跨格图标框正好把「几行格子」填满，上边齐第一行、下边齐最后一行 */
    const ocs = getComputedStyle(one);
    const nameEl = one.querySelector('.tile-name');
    const nameH = nameEl ? nameEl.getBoundingClientRect().height : 0;
    const padY = (parseFloat(ocs.paddingTop) || 0) + (parseFloat(ocs.paddingBottom) || 0);
    const gapY = parseFloat(ocs.rowGap) || 0;

    tiles.forEach(t => {
      if (!t.classList.contains('is-span')) {
        t.style.removeProperty('--span-w');
        t.style.removeProperty('--span-h');
        return;
      }
      const tw = Math.max(1, Math.min(4, parseInt(t.style.getPropertyValue('--tw'), 10) || 1));
      const th = Math.max(1, Math.min(2, parseInt(t.style.getPropertyValue('--th'), 10) || 1));
      const w = tw * cellW + (tw - 1) * cg - inset * 2;
      const h = th * rowH + (th - 1) * rg - padY - gapY - nameH;
      t.style.setProperty('--span-w', Math.max(24, Math.round(w)) + 'px');
      t.style.setProperty('--span-h', Math.max(24, Math.round(h)) + 'px');
    });
  }

  /* 时钟、一言、Dock 用同一条中轴线 */
  function syncUiAxis() {
    const c = document.querySelector('.clock-time');
    if (!c) return;
    const r = c.getBoundingClientRect();
    if (!r.width) return;
    document.documentElement.style.setProperty('--ui-cx', Math.round(r.left + r.width / 2) + 'px');
    syncSidebarTop();
    syncDockHeight();
  }

  /* 下栏高度全程实测，不写死任何数字：
     · --dock-h    Dock 实际多高（图标放大、显示名称、挤成两排、窗口变窄，全是量出来的）
     · --dock-space 中栏底部要给 Dock 留的空：吸附式 Dock 在流里自己占位，留固定气口；
                   悬浮式 Dock 脱离文档流，必须按它的实际高度留空，否则最后一行图标会钻到它底下
     · --yiyan-h  一言的高度：没开一言就是 0，开了才把内容区往上收（不想让它白占位） */
  function syncDockHeight() {
    const d = document.getElementById('dock');
    if (!d) return;
    const st = document.documentElement.style;
    const h = d.hidden ? 0 : Math.round(d.getBoundingClientRect().height);
    st.setProperty('--dock-h', h + 'px');
    /* 下栏是钉在底部的，中栏底部必须按它实际多高留空（两排就留两排的空）；
       Dock 关掉时留 60px 常规气口 */
    st.setProperty('--dock-space', (h ? h + 34 : 60) + 'px');
    syncYiyanHeight();
  }

  function syncYiyanHeight() {
    const st = document.documentElement.style;
    const y = document.querySelector('.yiyan');
    if (!y || document.body.classList.contains('minimal')) { st.setProperty('--yiyan-h', '0px'); return; }
    const h = Math.round(y.getBoundingClientRect().height);
    st.setProperty('--yiyan-h', (h ? h + 16 : 0) + 'px');
  }

  /* 侧边栏第一项跟搜索框在同一条水平中线上 */
  function syncSidebarTop() {
    const sb = document.querySelector('.sidebar');
    const se = document.querySelector('.search');
    const first = document.querySelector('#sbList .sb-item');
    if (!sb || !se || !first) return;
    const sbTop = sb.getBoundingClientRect().top;
    const seR = se.getBoundingClientRect();
    if (!seR.height || !first.offsetHeight) return;
    const base = parseFloat(getComputedStyle(sb).paddingTop) || 0;
    const want = seR.top + seR.height / 2 - sbTop - first.offsetHeight / 2 - base;
    document.documentElement.style.setProperty('--sb-top', Math.max(0, Math.round(want)) + 'px');
  }

  /* ---------------- 3. 设置应用 ---------------- */

  /* 下班卡的默认宽度 262（2.05 那版的值），拖过宽度才固定成拖出来的像素 */
  function applyOffSize() {
    const ow = state.set.widget.offwork;
    const card = $('.w-card[data-w="offwork"]');
    if (!card) return;
    const baseW = 262;
    const fixed = ow.w && Math.abs(ow.w - baseW) > 1;
    card.style.setProperty('--w-base', baseW + 'px');
    if (fixed) card.style.setProperty('--w-w', ow.w + 'px');
    else card.style.removeProperty('--w-w');
    card.classList.toggle('is-fixed', !!fixed);
    card.style.setProperty('--w-h', (ow.h || 164) + 'px');
  }

  /* 卡片（小组件条）什么时候出现：总开关关掉就永远不出现；
     「只在主页显示」开着时，切到别的分组自动收起，回到主页再出来。 */
  function syncWidgets() {
    const l = state.set.layout || {};
    const homeOnly = l.widgetsHomeOnly !== false;
    const show = !!l.widgets && !(homeOnly && state.active !== 'home');
    const box = $('#widgets');
    if (!box) return;
    box.hidden = !show;
    document.body.classList.toggle('widgets-hidden', !show);
  }

  /* ---------------- 3.5 起屏快照 ----------------
     chrome.storage 是异步的，页面第一帧必然早于它返回；以前 CSS 里还写死了一张 wall-aurora 兜底，
     于是标准主题开新标签会"先闪极光图 → 再切浅色"。现在每次改设置都把首屏要用的几项同步写进
     localStorage（xjin-boot），index.html <head> 里那段内联脚本同步读它，先把主题、底色、壁纸画好，
     主脚本 later 接管时值是一样的，视觉上就没有那一下跳。 */
  const BOOT_KEY = 'xjin-boot';
  function bootWallOf(t) {
    if (t.mode === 'standard') return '';
    const w = resolveWall(t.custom) || wallFile(t.wall || 'aurora');
    return w || '';
  }
  function writeBootCache(s) {
    try {
      const t = s.theme || {};
      const g = Math.max(0, Math.min(100, Number(t.stdGray == null ? 0 : t.stdGray)));
      const snap = {
        mode: t.mode || 'standard',
        stdL: (100 - g * 0.78).toFixed(1) + '%',
        wall: bootWallOf(t),
        dim: Number(t.dim == null ? 40 : t.dim) / 100,
        blur: Number(t.blur || 0),
        ver: ASSET_VER
      };
      const txt = JSON.stringify(snap);
      if (localStorage.getItem(BOOT_KEY) !== txt) localStorage.setItem(BOOT_KEY, txt);
    } catch (e) {}
  }

  /* 网络请求排到首屏画完之后再做：天气、必应每日一图都不该跟第一帧抢带宽 */
  const whenIdle = fn => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => { try { fn(); } catch (e) {} }, { timeout: 1500 });
    else setTimeout(() => { try { fn(); } catch (e) {} }, 320);
  };

  function apply() {
    const s = state.set;
    const r = document.documentElement;

    r.dataset.theme = s.theme.mode;
    const st = r.style;
    /* 标准主题的底色：0 = 纯白，100 ≈ 22% 深灰（亮度 100%→22%，中间线性） */
    const grayV = Math.max(0, Math.min(100, Number(s.theme.stdGray == null ? 0 : s.theme.stdGray)));
    const stdL = 100 - grayV * 0.78;
    st.setProperty('--std-l', stdL.toFixed(1) + '%');
    /* 底色亮（>= 55%）时文字改用深色，白字白影在浅底上等于没有 */
    r.dataset.stdTone = stdL >= 55 ? 'light' : 'dark';
    /* 起屏快照：下次开新标签时由 index.html 头部那段内联脚本先读它把主题/底色/壁纸画好，
       页面脚本再慢慢接管 —— 这样就不会出现"先闪一张别的壁纸再切回来" */
    writeBootCache(s);
    r.dataset.sb = s.sidebar.side;
    r.dataset.sbMode = s.sidebar.mode;
    r.dataset.sbAttach = s.sidebar.attach;
    r.dataset.iconStyle = s.icon.style;
    r.dataset.iconName = s.icon.name ? '1' : '0';
    r.dataset.dockAttach = s.dock.attach;
    r.dataset.dockName = s.dock.name ? '1' : '0';
    if (s.sidebar.autoHide) r.dataset.sbHide = '1'; else delete r.dataset.sbHide;
    r.dataset.gridLock = s.layout.lock ? '1' : '0';
    r.dataset.cardLock = s.layout.lockCards === false ? '0' : '1';
    r.dataset.fixedPerRow = s.icon.fixedPerRow === false ? '0' : '1';

    st.setProperty('--sb-w', s.sidebar.width + 'px');
    st.setProperty('--sb-icon', s.sidebar.iconSize + 'px');
    st.setProperty('--sb-item-gap', s.sidebar.itemGap + 'px');
    st.setProperty('--sb-radius', (s.sidebar.radius == null ? 12 : s.sidebar.radius) + 'px');
    st.setProperty('--sb-bg', rgba(s.sidebar.bgColor, s.sidebar.bgAlpha));
    st.setProperty('--sb-line', s.sidebar.bgAlpha > 0.04 ? rgba(s.sidebar.bgColor, Math.min(1, s.sidebar.bgAlpha + 0.18)) : 'transparent');
    st.setProperty('--sb-blur', s.sidebar.bgAlpha > 0.04 ? 'blur(' + s.theme.glass + 'px)' : 'none');
    st.setProperty('--grid-size', s.icon.size + 'px');
    st.setProperty('--grid-radius', s.icon.radius + 'px');
    st.setProperty('--grid-gap', s.icon.gap + 'px');
    st.setProperty('--grid-col-gap', s.icon.colGap + 'px');
    st.setProperty('--grid-cols', s.icon.fixedPerRow === false ? autoCols(s) : s.icon.perRow);
    st.setProperty('--grid-max', s.icon.maxWidth + 'px');
    st.setProperty('--grid-op', s.icon.opacity);
    st.setProperty('--name-size', s.icon.nameSize + 'px');
    st.setProperty('--clock-size', s.clock.size + 'px');
    st.setProperty('--clock-weight', s.clock.weight);
    /* 自动金色：浅底（标准主题灰度小）上 #e9c17c 会发虚，换成深一档的金 */
    const autoGold = (s.theme.mode === 'standard' && stdL >= 55) ? '#b8862f' : '#e9c17c';
    st.setProperty('--clock-color', s.clock.fg || (s.clock.color === 'dark' ? '#181c22' : autoGold));
    st.setProperty('--clock-font', fontStack(s.clock.font));
    st.setProperty('--search-w', s.search.width + '%');
    st.setProperty('--search-h', s.search.height + 'px');
    st.setProperty('--search-r', s.search.radius + 'px');
    st.setProperty('--search-a', s.search.opacity);
    st.setProperty('--dock-size', s.dock.size + 'px');
    st.setProperty('--dock-gap', s.dock.gap + 'px');
    st.setProperty('--dock-bg', rgba(s.dock.bgColor, s.dock.bgAlpha));
    st.setProperty('--dock-line', s.dock.bgAlpha > 0.04 ? rgba(s.dock.bgColor, Math.min(1, s.dock.bgAlpha + 0.18)) : 'transparent');
    st.setProperty('--dock-blur', s.dock.bgAlpha > 0.04 ? 'blur(' + s.theme.glass + 'px)' : 'none');
    st.setProperty('--dock-alpha', String(s.dock.alpha == null ? 0.9 : s.dock.alpha));

    // 下班还有：外观
    const ow = s.widget.offwork;
    const offA = (ow.alpha == null ? 1 : Number(ow.alpha));
    const offBase = ow.bg || '#1b2330';
    st.setProperty('--off-bg', offA < 1
      ? 'rgba(' + (rgbStr(offBase) || themeCardRgb()) + ',' + offA.toFixed(2) + ')'
      : offBase);
    st.setProperty('--off-fg', ow.fg || contrastOn(ow.bg) || '#dfe6f2');
    st.setProperty('--off-num', ow.num || contrastOn(ow.bg) || '#ffffff');
    st.setProperty('--off-size', (ow.numSize || 30) + 'px');
    st.setProperty('--off-radius', (ow.radius == null ? 18 : ow.radius) + 'px');
    st.setProperty('--off-font', OFF_FONTS[ow.font] || 'inherit');
    /* 卡片尺寸：宽度没手动拖过就走 2.05 的默认宽度，拖过之后才固定成那条像素值 */
    applyOffSize();
    document.documentElement.dataset.offCustom = ow.custom ? '1' : '0';
    st.setProperty('--dim', (s.theme.dim / 100).toFixed(2));
    st.setProperty('--wall-blur', s.theme.blur + 'px');
    st.setProperty('--glass', s.theme.glass + 'px');

    /* 标准主题：卡片底色从白到灰自己调，再叠一层不透明度（默认 40%），壁纸能透上来 */
    if (s.theme.mode === 'standard') {
      const tone = Math.max(0, Math.min(100, Number(s.theme.cardTone == null ? 60 : s.theme.cardTone)));
      /* 40% 只是默认值，不是下限：0 表示整张卡全透明，只留文字 */
      const a = Math.max(0, Math.min(1, Number(s.theme.cardAlpha == null ? 0.4 : s.theme.cardAlpha)));
      const base = 255 - Math.round(tone / 100 * 76);            /* 255 纯白 → 179 灰 */
      st.setProperty('--card', 'rgba(' + base + ',' + (base + 3) + ',' + (base + 8) + ',' + a.toFixed(2) + ')');
      /* 拖到全透明时连描边一起收掉，不然只剩一个空框 */
      st.setProperty('--card-line', a <= 0.02 ? 'transparent' : 'rgba(15,20,30,' + (0.10 * Math.min(1, a * 2)).toFixed(2) + ')');
      /* --card-solid 是弹窗/菜单/提示的底：别跟着卡片底色一起变灰，固定在近白才看得清 */
      st.setProperty('--card-solid', '#fbfcfd');
    } else {
      st.removeProperty('--card');
      st.removeProperty('--card-line');
      st.removeProperty('--card-solid');
    }

    // 壁纸（转成绝对地址，避免被样式表目录解析）
    const wall = resolveWall(s.theme.custom) || wallFile(s.theme.wall || 'aurora');
    let wallUrl = wall;
    try { wallUrl = new URL(wall, location.href).href; } catch (e) { wallUrl = wall; }
    st.setProperty('--wall', 'url("' + wallUrl + '")');

    // 搜索显示
    $('#search').hidden = !s.search.show;
    $('#seInput').placeholder = s.search.placeholder || '只言片语，可寻万物';

    // 时钟显示
    $('#lunarText').hidden = !s.clock.lunar;
    $('#weekText').hidden = !s.clock.week;
    $$('.clock-sub .dot').forEach((d, i) => {
      if (i === 0) d.hidden = false;
      else d.hidden = !s.clock.week;
    });

    // 布局
    document.body.classList.toggle('minimal', !!s.layout.minimal);
    $('#dock').hidden = !s.dock.show;
    syncWidgets();
    ensureYiyan();

    // 动态主题
    syncDynamic(s.theme.mode === 'dynamic');

    reflect();
    syncUiAxis();
    if (typeof fitGrid === 'function') fitGrid();
  }

  /* 颜色 + 透明度 → rgba() */
  function rgba(hex, alpha) {
    const a = Math.max(0, Math.min(1, Number(alpha)));
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#ffffff');
    if (!m) return 'rgba(255,255,255,' + a + ')';
    return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')';
  }

  /* 动态背景：按需加载 assets/dynamic/sakura.js，切走就停 */
  let dynOn = false;
  function syncDynamic(on) {
    const cv = $('#sakura');
    if (!cv) return;
    if (on) {
      if (window.XjinSakura) {
        if (!dynOn) { dynOn = window.XjinSakura.start(cv) !== false; }
        return;
      }
      if (window.__xjinSakuraLoading) return;
      window.__xjinSakuraLoading = true;
      const sc = document.createElement('script');
      sc.src = withVer('assets/dynamic/sakura.js');
      sc.onload = () => {
        window.__xjinSakuraLoading = false;
        if (state.set.theme.mode === 'dynamic' && window.XjinSakura) {
          dynOn = window.XjinSakura.start(cv) !== false;
        }
      };
      sc.onerror = () => { window.__xjinSakuraLoading = false; };
      document.head.appendChild(sc);
    } else if (dynOn && window.XjinSakura) {
      window.XjinSakura.stop();
      dynOn = false;
    }
  }

  function fontStack(f) {
    if (f === 'harmony') return '"HarmonyOS Sans SC","HarmonyOS Sans","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    if (f === 'serif') return 'Georgia,"Songti SC","SimSun",serif';
    if (f === 'mono') return 'ui-monospace,"SF Mono",Consolas,"Courier New",monospace';
    return '-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  }

  /* ---------------- 4. 时钟 ---------------- */

  let lunarFmt = null, lunarMonthFmt = null, lunarDayFmt = null;
  try {
    lunarFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' });
    lunarMonthFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long' });
    lunarDayFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { day: 'numeric' });
  } catch (e) { lunarFmt = null; }

  const MONTH_ALIAS = { '十一月': '冬月', '十二月': '腊月' };

  function lunarOf(date) {
    if (!lunarFmt) return null;
    try {
      const parts = lunarFmt.formatToParts(date);
      const rawMonth = (parts.find(p => p.type === 'month') || {}).value || '';
      const dayNum = parseInt((parts.find(p => p.type === 'day') || {}).value, 10);
      if (!rawMonth) return null;
      const month = MONTH_ALIAS[rawMonth] || rawMonth;
      const dayText = LUNAR_DAY[dayNum - 1] || '';
      const mn = (rawMonth.match(/([正一二三四五六七八九十]+)月/) || [])[1] || '';
      const CN_NUM = { 正: 1, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
      return {
        month, dayNum, dayText, text: month + dayText,
        monthNum: CN_NUM[mn] || 0, leap: rawMonth.indexOf('闰') === 0
      };
    } catch (e) { return null; }
  }

  /* ---------------- 4.1 黄历小工具（日历弹窗用） ---------------- */

  const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const SX = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
  const CN_DIGIT = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

  /* 儒略日 → 干支日；1900-01-31 起算，(JDN+49)%60 与常见万年历一致 */
  function jdnOf(d) {
    const y0 = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    const a = Math.floor((14 - m) / 12), y = y0 + 4800 - a, mm = m + 12 * a - 3;
    return day + Math.floor((153 * mm + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  }
  function ganZhiDay(d) {
    const i = ((jdnOf(d) + 49) % 60 + 60) % 60;
    return { idx: i, gan: GAN[i % 10], zhi: ZHI[i % 12] };
  }
  function ganZhiYear(y) {                     // 农历年干支（按年份近似，农历年内不变）
    const i = ((y - 4) % 60 + 60) % 60;
    return GAN[i % 10] + ZHI[i % 12];
  }

  /* 二十四节气：寿星通用公式（1900–2100 可用），顺序从小寒起 */
  const TERM_NAMES = ['小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
    '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'];
  const TERM_C = [5.4055, 20.12, 3.87, 18.73, 5.63, 20.646, 4.81, 20.1, 5.52, 21.04, 5.678, 21.37,
    7.108, 22.83, 7.5, 23.13, 7.646, 23.042, 8.318, 23.438, 7.438, 22.36, 7.18, 21.94];
  const TERM_MONTH = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11];

  const termCache = {};
  function solarTermsOf(year) {
    if (termCache[year]) return termCache[year];
    const Y = year % 100;
    const out = TERM_NAMES.map((name, i) => {
      let day = Math.floor(Y * 0.2422 + TERM_C[i]) - Math.floor((Y - 1) / 4);
      if (year < 2000) day = Math.floor((Y + 100) * 0.2422 + TERM_C[i]) - Math.floor((Y - 1) / 4);
      return { name, m: TERM_MONTH[i], d: day, i };
    });
    termCache[year] = out;
    return out;
  }
  function termAt(date) {                      // 当天是不是节气
    const y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
    const hit = solarTermsOf(y).find(t => t.m === m && t.d === d);
    return hit ? hit.name : '';
  }

  /* 十二「节」定月建：立春→寅，惊蛰→卯 …… 小寒→丑 */
  const JIE_ZHI = { '立春': 2, '惊蛰': 3, '清明': 4, '立夏': 5, '芒种': 6, '小暑': 7, '立秋': 8, '白露': 9, '寒露': 10, '立冬': 11, '大雪': 0, '小寒': 1 };
  function monthZhiOf(date) {
    const cands = [];
    [-1, 0].forEach(dy => {
      const y = date.getFullYear() + dy;
      solarTermsOf(y).forEach(t => { if (JIE_ZHI[t.name] !== undefined) cands.push({ date: new Date(y, t.m, t.d), zhi: JIE_ZHI[t.name] }); });
    });
    const cur = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    let best = null;
    cands.forEach(c => { if (c.date <= cur && (!best || c.date > best.date)) best = c; });
    return best ? best.zhi : 0;
  }

  /* 建除十二神：宜忌按日支与月建的关系查表 */
  const JIANCHU = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
  const JIANCHU_YI = [
    '出行、上任、会友、上书、见工', '除服、疗病、出行、扫舍、入宅', '祭祀、祈福、开市、交易、立券',
    '修饰垣墙、平治道涂、祭祀', '冠笄、嫁娶、订盟、纳采、入宅', '祭祀、祈福、捕捉、纳财',
    '破屋、坏垣、求医、治病', '安床、祭祀、祈福、求嗣、冠笄、伐木、架马、动土、开池、开厕、结网、入殓、除服、成服',
    '开市、交易、立券、嫁娶、入宅', '纳财、收账、进人口、纳畜', '开市、交易、出行、求财、入学', '筑堤、埋穴、补垣、塞穴'
  ];
  const JIANCHU_JI = [
    '动土、开仓、出货财、安葬', '求财、开市、嫁娶', '服药、栽种、安葬', '开市、求财、栽种',
    '诉讼、出行、移徙', '开市、求财、出火', '嫁娶、开市、动土', '安门、栽种、作灶、治病',
    '诉讼、破土', '出行、开市、安葬', '安葬、破土', '开市、出行、求医'
  ];

  /* 七十二候：每个节气三候 */
  const HOU = {
    '立春': ['东风解冻', '蛰虫始振', '鱼陟负冰'], '雨水': ['獭祭鱼', '候雁北', '草木萌动'],
    '惊蛰': ['桃始华', '仓庚鸣', '鹰化为鸠'], '春分': ['玄鸟至', '雷乃发声', '始电'],
    '清明': ['桐始华', '田鼠化为鴽', '虹始见'], '谷雨': ['萍始生', '鸣鸠拂其羽', '戴胜降于桑'],
    '立夏': ['蝼蝈鸣', '蚯蚓出', '王瓜生'], '小满': ['苦菜秀', '靡草死', '麦秋至'],
    '芒种': ['螳螂生', '鵙始鸣', '反舌无声'], '夏至': ['鹿角解', '蜩始鸣', '半夏生'],
    '小暑': ['温风至', '蟋蟀居壁', '鹰始挚'], '大暑': ['腐草为萤', '土润溽暑', '大雨时行'],
    '立秋': ['凉风至', '白露降', '寒蝉鸣'], '处暑': ['鹰乃祭鸟', '天地始肃', '禾乃登'],
    '白露': ['鸿雁来', '玄鸟归', '群鸟养羞'], '秋分': ['雷始收声', '蛰虫坯户', '水始涸'],
    '寒露': ['鸿雁来宾', '雀入大水为蛤', '菊有黄华'], '霜降': ['豺乃祭兽', '草木黄落', '蛰虫咸俯'],
    '立冬': ['水始冰', '地始冻', '雉入大水为蜃'], '小雪': ['虹藏不见', '天气上升地气下降', '闭塞而成冬'],
    '大雪': ['鹖鴠不鸣', '虎始交', '荔挺出'], '冬至': ['蚯蚓结', '麋角解', '水泉动'],
    '小寒': ['雁北乡', '鹊始巢', '雉始雊'], '大寒': ['鸡始乳', '征鸟厉疾', '水泽腹坚']
  };

  const FEST_SOLAR = {
    '1-1': '元旦', '2-14': '情人节', '3-8': '妇女节', '3-12': '植树节', '4-1': '愚人节',
    '5-1': '劳动节', '5-4': '青年节', '6-1': '儿童节', '7-1': '建党节', '8-1': '建军节',
    '9-10': '教师节', '10-1': '国庆节', '11-11': '光棍节', '12-24': '平安夜', '12-25': '圣诞节'
  };
  const FEST_LUNAR = {
    '1-1': '春节', '1-15': '元宵节', '2-2': '龙抬头', '5-5': '端午节', '7-7': '七夕',
    '7-15': '中元节', '8-15': '中秋节', '9-9': '重阳节', '12-8': '腊八节', '12-23': '小年'
  };

  function festOf(date, lu) {
    const s = FEST_SOLAR[(date.getMonth() + 1) + '-' + date.getDate()];
    if (s) return s;
    if (lu && lu.monthNum) {
      const k = lu.monthNum + '-' + lu.dayNum;
      if (FEST_LUNAR[k]) return FEST_LUNAR[k];
    }
    return '';
  }

  function zodiacOf(date) {
    const m = date.getMonth() + 1, d = date.getDate();
    const T = [
      [1, 20, '水瓶'], [2, 19, '双鱼'], [3, 21, '白羊'], [4, 20, '金牛'], [5, 21, '双子'], [6, 22, '巨蟹'],
      [7, 23, '狮子'], [8, 23, '处女'], [9, 23, '天秤'], [10, 24, '天蝎'], [11, 23, '射手'], [12, 22, '摩羯']
    ];
    for (let i = 0; i < T.length; i++) {
      if (m === T[i][0] && d >= T[i][1]) return T[i][2] + '座';
    }
    const prev = T[(m - 2 + 12) % 12];
    return prev[2] + '座';
  }

  function moonPhase(dayNum) {
    if (dayNum === 1) return '朔月';
    if (dayNum <= 6) return '蛾眉新月';
    if (dayNum <= 9) return '上弦月';
    if (dayNum <= 14) return '盈凸月';
    if (dayNum <= 17) return '望月';
    if (dayNum <= 22) return '亏凸月';
    if (dayNum <= 24) return '下弦月';
    return '残月';
  }

  /* 当前处于哪个节气、第几候 */
  function houOf(date) {
    const y = date.getFullYear();
    const all = [];
    [-1, 0].forEach(dy => solarTermsOf(y + dy).forEach(t => all.push({ name: t.name, date: new Date(y + dy, t.m, t.d) })));
    all.sort((a, b) => a.date - b.date);
    const cur = new Date(y, date.getMonth(), date.getDate());
    let idx = -1;
    all.forEach((t, i) => { if (t.date <= cur) idx = i; });
    if (idx < 0) return '';
    const off = Math.floor((cur - all[idx].date) / 86400000);
    const list = HOU[all[idx].name];
    if (!list) return '';
    return list[Math.min(2, Math.floor(off / 5))] || '';
  }

  /* 神煞方位：按日干查表（阳贵/阴贵取天乙贵人的两支） */
  const SHEN = {
    甲: ['东北', '西南', '正北', '东南', '东北'], 乙: ['西北', '正北', '西南', '东南', '东北'],
    丙: ['西南', '正西', '正北', '正东', '西南'], 丁: ['正南', '正西', '正北', '正东', '西南'],
    戊: ['东南', '东北', '西南', '正北', '正北'], 己: ['东北', '正北', '西南', '正北', '正北'],
    庚: ['西北', '西南', '东北', '西南', '正东'], 辛: ['西南', '东北', '正南', '西南', '正东'],
    壬: ['正南', '正东', '正北', '西北', '正南'], 癸: ['东南', '正东', '正北', '西北', '正南']
  };
  /* 返回 { xi, yang, yin, fu, cai } */
  function shenOf(gan) {
    const a = SHEN[gan] || SHEN['甲'];
    return { xi: a[0], yang: a[1], yin: a[2], fu: a[3], cai: a[4] };
  }

  let lastMin = -1;
  function tick(force) {
    const d = new Date();
    const s = state.set.clock;
    const hh = d.getHours(), mm = d.getMinutes(), ss = d.getSeconds();
    let time;
    if (s.h24) {
      time = pad(hh) + ':' + pad(mm) + (s.showSec ? ':' + pad(ss) : '');
    } else {
      const h12 = hh % 12 || 12;
      time = h12 + ':' + pad(mm) + (s.showSec ? ':' + pad(ss) : '') + (hh < 12 ? ' AM' : ' PM');
    }
    $('#clockTime').textContent = time;

    if (force || d.getMinutes() !== lastMin) {
      lastMin = d.getMinutes();
      $('#dateText').textContent = d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
      $('#weekText').textContent = '星期' + WEEK_CN[d.getDay()];
      const lu = lunarOf(d);
      $('#lunarText').textContent = lu ? lu.text : '';
      renderCalendarCard();
    }
    updateOffwork();
  }

  /* ---------------- 5. 搜索 ---------------- */

  function renderEngineMenu() {
    const list = state.set.search.list;
    const menu = $('#seMenu');
    menu.innerHTML = list.map((id, i) => {
      const e = engineOf(id);
      return '<button type="button" data-engine="' + id + '" class="' + (state.set.search.engine === id ? 'is-on' : '') + '">' +
        engineIcoHTML(e) +
        '<span>' + esc(e.name) + '</span><span class="m-key">' + (i + 1) + '</span></button>';
    }).join('') +
      '<button type="button" class="se-add" data-engine-add="1">' +
      '<span class="m-ico m-ico-add">＋</span><span>添加搜索引擎</span><span class="m-key">设置</span></button>';
    fixEngineIcons(menu);
  }

  function syncEngineIcon() {
    const e = engineOf(state.set.search.engine);
    const src = engineIcon(e);
    const ch = esc(String(e.name || '?').slice(0, 1));
    $('#seIco').innerHTML = src
      ? '<img src="' + esc(src) + '" alt="" data-eng-ico="1"><b class="ico-fb on">' + ch + '</b>'
      : '<b class="ico-fb on">' + ch + '</b>';
    fixEngineIcons($('#seIco'));
  }

  function bindSearch() {
    const input = $('#seInput');
    const menu = $('#seMenu');

    $('#seBtn').addEventListener('click', e => {
      e.stopPropagation();
      const open = !menu.hidden;
      if (open) { menu.hidden = true; return; }
      renderEngineMenu();
      menu.hidden = false;
    });

    menu.addEventListener('click', e => {
      if (e.target.closest('[data-engine-add]')) {
        menu.hidden = true;
        openPanel('search');
        setTimeout(modalEngine, 60);
        return;
      }
      const b = e.target.closest('button[data-engine]');
      if (!b) return;
      setPath('search.engine', b.dataset.engine);
      syncEngineIcon();
      menu.hidden = true;
      input.focus();
    });

    document.addEventListener('click', () => { menu.hidden = true; });

    $('#seGo').addEventListener('click', doSearch);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); doSearch(); }
    });

    syncEngineIcon();
  }

  function doSearch() {
    const q = $('#seInput').value.trim();
    if (!q) { $('#seInput').focus(); return; }
    const isUrl = /^(https?:\/\/)/i.test(q) || (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q) && !/\s/.test(q));
    const url = isUrl ? (/^https?:\/\//i.test(q) ? q : 'https://' + q)
      : engineOf(state.set.search.engine).url.replace(/%s/g, encodeURIComponent(q));
    openUrl(url, state.set.open.result === 'blank' ? 'blank' : 'self');
  }

  /* ---------------- 5.9 老内核兼容（Chrome 72 一类） ----------------
     旧版内核既不认 flex 的 gap，也没有 backdrop-filter：
     前者用 margin 补齐（视觉与 gap 一致），后者交给 CSS 的 html.legacy 降级。 */
  const GAP_NEEDS_FIX = (() => {
    try {
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;left:-9999px;top:0;display:flex;gap:10px';
      box.innerHTML = '<i style="display:block;width:10px;height:10px"></i><i style="display:block;width:10px;height:10px"></i>';
      document.body.appendChild(box);
      const ok = box.children[1].offsetLeft >= 19;
      box.parentNode.removeChild(box);
      return !ok;
    } catch (e) { return false; }
  })();
  if (!(window.CSS && CSS.supports && CSS.supports('inset', '0'))) {
    document.documentElement.classList.add('legacy');
  }

  let gapTimer = 0;
  function gapFix(root) {
    if (!GAP_NEEDS_FIX) return;
    const scope = root === document || !root ? document.body : root;
    if (!scope) return;
    clearTimeout(gapTimer);
    gapTimer = setTimeout(() => {
      const nodes = [scope].concat([].slice.call(scope.querySelectorAll('*')));
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        const cs = getComputedStyle(el);
        const d = cs.display;
        if (d !== 'flex' && d !== 'inline-flex') continue;
        const cg = parseFloat(cs.columnGap) || 0;
        const rg = parseFloat(cs.rowGap) || 0;
        if (!cg && !rg) continue;
        const kids = [].slice.call(el.children);
        if (kids.length < 2) continue;
        /* 先清掉自己补的 margin，量真实排版 */
        for (let k = 0; k < kids.length; k++) {
          kids[k].style.marginLeft = '';
          kids[k].style.marginTop = '';
        }
        const column = (cs.flexDirection || 'row').indexOf('column') === 0;
        const baseTop = kids[0].offsetTop;
        const tops = kids.map(k => k.offsetTop);
        for (let k = 1; k < kids.length; k++) {
          if (column) { kids[k].style.marginTop = rg + 'px'; }
          else if (tops[k] !== baseTop && rg) { kids[k].style.marginTop = rg + 'px'; }
          else if (cg) { kids[k].style.marginLeft = cg + 'px'; }
        }
      }
    }, 40);
  }

  /* ---------------- 6. 侧边栏 ---------------- */

  /* 侧边栏图标：全部来自 assets/icons/sidebar/，往文件夹里加 svg / png 就能用 */
  const SIDEBAR_ICONS = [
    'home', 'star', 'folder', 'heart', 'link', 'image',
    'ai', 'code', 'cloud', 'tool', 'work', 'book',
    'play', 'video', 'music', 'game', 'shop', 'chat',
    'news', 'plus',
    /* v2.6.6 新增（png，透明底白线）—— 带扩展名，避免被补成 .svg */
    'film.png', 'design.png', 'travel.png', 'shield.png', 'planet.png', 'fan.png',
    'gift.png', 'medal.png', 'school.png', 'compass.png', 'monitor.png', 'coffee.png',
    'user.png'
  ];
  const SB_FALLBACK = { home: 'home', fav: 'star', ai: 'ai', media: 'play', tool: 'tool' };
  /* 图标资源版本号：改了 assets 里的图标就拧一下这里，避免浏览器拿缓存 */
  const ASSET_VER = '53';
  function withVer(url) {
    if (!url) return url;
    if (/^(https?:|data:|blob:)/i.test(url)) return url;
    return url + (url.indexOf('?') > -1 ? '&' : '?') + 'v=' + ASSET_VER;
  }
  const sbIconOf = g => (g && g.icon) || SB_FALLBACK[g && g.id] || 'folder';
  const sbIconUrl = g => {
    const v = String(sbIconOf(g) || 'folder').trim();
    if (/^(https?:|data:|blob:)/.test(v)) return v;
    if (v.indexOf('assets/') === 0) return withVer(v);
    /* svg 和 png 都认：没写扩展名时按 .svg 补 */
    return withVer('assets/icons/sidebar/' + (/\.(svg|png|webp|jpe?g)$/i.test(v) ? v : v + '.svg'));
  };

  /* Dock 图标：来自 assets/icons/dock/ */
  const DOCK_ICONS = ['home', 'qq', 'mail', 'github', 'gitee', 'coolapk', 'money_receiving_QR_code', 'baidu', 'bilibili', 'zhihu', 'taobao', 'music163'];

  function groupCount(id) {
    if (id === 'fav') return state.apps.filter(a => a.fav).length;
    return state.apps.filter(a => a.group === id).length;
  }

  function renderSidebar() {
    const list = $('#sbList');
    const items = state.groups.map(g => {
      const on = state.active === g.id;
      /* 分组按钮不写 title：图标模式下有 .sb-tip 自定义提示，两个提示会叠在一起 */
      return '<button class="sb-item' + (on ? ' is-on' : '') + '" type="button" data-group="' + g.id + '" data-name="' + esc(g.name) + '">' +
        '<span class="sb-ico"><img src="' + sbIconUrl(g) + '" alt=""></span>' +
        '<span class="sb-text">' + esc(g.name) + '</span></button>';
    }).join('');
    list.innerHTML = items;
    list.scrollTop = 0;
    syncSidebarTop();
  }

  /* 图标选择器：侧边栏分组与 Dock 共用 */
  function openIconPicker(opt) {
    const kind = opt.kind === 'dock' ? 'dock' : 'sidebar';
    const list = kind === 'dock' ? DOCK_ICONS : SIDEBAR_ICONS;
    let sel = opt.icon != null ? opt.icon : (kind === 'dock' ? '' : 'folder');

    const cellHTML = f => {
      const on = sel === f;
      const inner = kind === 'dock'
        ? '<span class="ic-dock"><img src="' + withVer('assets/icons/dock/' + f + '.svg') + '" alt=""></span>'
        : '<span class="sb-ico"><img src="' + sbIconUrl({ icon: f, id: '' }) + '" alt=""></span>';
      return '<button class="ip-cell' + (on ? ' is-on' : '') + '" type="button" data-file="' + f + '" title="' + f + '">' + inner + '</button>';
    };

    $('#modal').innerHTML =
      '<div class="m-head"><span class="m-title">' + esc(opt.title || '选择图标') + '</span>' +
      '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="m-body"><div class="icon-pick' + (kind === 'sidebar' ? ' is-compact' : '') + '">' +
      '<div class="ip-grid">' +
      (kind === 'dock' ? '<button class="ip-cell' + (sel === '' ? ' is-on' : '') + '" type="button" data-file="" title="用网站 favicon"><span class="ip-ph">站点</span></button>' : '') +
      list.map(cellHTML).join('') +
      '</div>' +
      (kind === 'sidebar'
        ? '<label class="grp-field"><span>名称</span>' +
            '<input class="ip-name" id="ipName" maxlength="12" placeholder="分组名称" value="' + esc(opt.name || '') + '"></label>' +
          '<input class="ip-name ip-file" id="ipFile" maxlength="60" placeholder="自定义图标文件名（可留空）">' +
          '<div class="grp-actions">' +
            '<button class="btn primary" id="ipOk" type="button">' + esc(opt.okText || '保存') + '</button>' +
            '<button class="btn" data-close="1" type="button">取消</button>' +
          '</div>' +
          (opt.onDelete ? '<button class="btn danger grp-del" id="ipDel" type="button">删除这个分组</button>' : '')
        : '<input class="ip-name ip-file" id="ipFile" maxlength="60" placeholder="或直接填自定义图标文件名，如 bilibili.svg">' +
          '<div class="ip-foot"><button class="btn primary btn-block" id="ipOk" type="button">' + esc(opt.okText || '确定') + '</button></div>') +
      '</div></div>';

    showModal();
    $('#modal').classList.add(kind === 'sidebar' ? 'w-xs' : 'w-sm');
    $('#modal').onclick = e => {
      if (e.target.closest('[data-close]')) { closeModal(); return; }
      const c = e.target.closest('[data-file]');
      if (c) {
        sel = c.dataset.file;
        $$('.ip-cell', $('#modal')).forEach(x => x.classList.toggle('is-on', x.dataset.file === sel));
        return;
      }
      if (e.target.closest('#ipDel')) {
        if (opt.onDelete) opt.onDelete();
        return;
      }
      if (e.target.closest('#ipOk')) {
        const nm = $('#ipName');
        const fl = $('#ipFile');
        let picked = sel;
        if (fl && fl.value.trim()) {
          picked = fl.value.trim().replace(/^.*[\\\/]/, '');
          if (!/\.(svg|png|webp|jpe?g)$/i.test(picked)) picked += '.svg';
        }
        opt.onOk(picked, nm ? nm.value.trim() : '');
      }
    };
    const nm = $('#ipName');
    if (nm) setTimeout(() => nm.focus(), 60);
  }

  function bindSidebar() {
    $('#sbList').addEventListener('click', e => {
      const b = e.target.closest('[data-group]');
      if (!b) return;
      switchGroupTo(b.dataset.group);
    });

    // 拖图标到侧边栏 = 换分组
    const list = $('#sbList');
    list.addEventListener('dragover', e => {
      const b = e.target.closest('[data-group]');
      if (!b) return;
      e.preventDefault();
      b.classList.add('is-drop');
    });
    list.addEventListener('dragleave', e => {
      const b = e.target.closest('[data-group]');
      if (b) b.classList.remove('is-drop');
    });
    list.addEventListener('drop', e => {
      const b = e.target.closest('[data-group]');
      if (!b) return;
      e.preventDefault();
      b.classList.remove('is-drop');
      const id = dragId;
      if (!id) return;
      const app = state.apps.find(a => a.id === id);
      if (!app) return;
      const g = b.dataset.group;
      if (g === 'fav') app.fav = true;
      else if (g !== 'home') app.group = g;
      else app.group = 'home';
      save(); renderSidebar(); renderGrid(); toast('已移动到「' + groupName(g) + '」');
    });

    // 图标模式：悬停出浮动提示（独立定位，不被滚动容器裁掉）
    const tip = document.createElement('div');
    tip.className = 'sb-tip';
    document.body.appendChild(tip);
    list.addEventListener('mouseover', e => {
      if (document.documentElement.dataset.sbMode !== 'icon') return;
      const b = e.target.closest('[data-group]');
      if (!b) return;
      const label = b.querySelector('.sb-text');
      if (!label) return;
      tip.textContent = label.textContent;
      tip.classList.add('in');
      const r = b.getBoundingClientRect();
      const tw = tip.offsetWidth;
      const onRight = document.documentElement.dataset.sb === 'right';
      tip.style.top = (r.top + r.height / 2 - 14) + 'px';
      tip.style.left = (onRight ? r.left - tw - 10 : r.right + 10) + 'px';
    });
    list.addEventListener('mouseout', e => {
      if (e.target.closest('[data-group]')) tip.classList.remove('in');
    });

    $('#sbAdd').addEventListener('click', () => {
      openIconPicker({
        kind: 'sidebar', icon: 'folder', name: '', title: '新建分组', okText: '创建',
        onOk: (icon, name) => {
          if (!name) { toast('给分组起个名字'); return; }
          const id = 'g' + uid();
          state.groups.push({ id, name: name.slice(0, 12), icon: icon || 'folder' });
          save(); closeModal(); renderSidebar(); switchGroupTo(id);
          toast('已添加「' + name.slice(0, 12) + '」');
        }
      });
    });

    // 右键已有分组：换图标 / 改名
    $('#sbList').addEventListener('contextmenu', e => {
      const b = e.target.closest('[data-group]');
      if (!b) return;
      e.preventDefault();
      const g = state.groups.find(x => x.id === b.dataset.group);
      if (!g) return;
      openIconPicker({
        kind: 'sidebar', icon: sbIconOf(g), name: g.name, title: '分组图标', okText: '保存',
        onOk: (icon, name) => {
          if (!name) { toast('名字不能为空'); return; }
          g.icon = icon || 'folder';
          g.name = name.slice(0, 12);
          save(); closeModal(); renderSidebar(); toast('已更新');
        },
        onDelete: (!g.fixed && g.id !== 'home' && g.id !== 'fav') ? () => {
          if (!confirm('删除分组「' + g.name + '」？里面的图标会回到「主页」，不会丢。')) return;
          state.apps.forEach(a => { if (a.group === g.id) a.group = 'home'; });
          state.groups = state.groups.filter(x => x.id !== g.id);
          if (state.active === g.id) state.active = 'home';
          save(); closeModal(); renderSidebar(); renderGrid();
          toast('已删除「' + g.name + '」');
        } : null
      });
    });

    // 自动隐藏：靠边热区唤出
    const trig = document.createElement('div');
    trig.className = 'sb-trigger';
    document.body.appendChild(trig);
    trig.addEventListener('mouseenter', () => document.documentElement.classList.add('sb-open'));
    $('#sidebar').addEventListener('mouseleave', () => document.documentElement.classList.remove('sb-open'));
  }

  const groupName = id => (state.groups.find(g => g.id === id) || {}).name || '';

  let wheelLock = 0;
  function switchGroupTo(id) {
    if (!id || id === state.active) return;
    if (!state.groups.some(g => g.id === id)) return;
    state.active = id;
    save();
    const inner = $('.stage-inner');
    if (inner) inner.scrollTop = 0;          /* 换组回到顶部，免得停在上一个组的滚动位置 */
    renderSidebar();
    renderGrid(true);
    syncWidgets();
    /* 首次进某个分组时卡片可能是「没渲染就被藏起来」的状态，回到主页要补一次 */
    const wbox = $('#widgets');
    if (wbox && !wbox.hidden && !wbox.children.length) renderWidgets();
  }

  function stepGroup(dir) {
    const ids = state.groups.map(g => g.id);
    let i = ids.indexOf(state.active);
    if (i < 0) i = 0;
    i = (i + dir + ids.length) % ids.length;
    switchGroupTo(ids[i]);
  }

  function bindWheel() {
    const stage = $('#stage');
    stage.addEventListener('wheel', e => {
      if (!state.set.open.wheel) return;
      if (document.body.classList.contains('minimal') || document.body.classList.contains('focus-mode')) return;
      const inner = $('.stage-inner');
      const canScroll = inner.scrollHeight - inner.clientHeight > 4;
      const atTop = inner.scrollTop <= 0;
      const atBottom = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 2;
      if (canScroll && ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop))) return;
      if (Math.abs(e.deltaY) < 10) return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelLock < 420) return;
      wheelLock = now;
      stepGroup(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  }

  /* ---------------- 7. 图标网格 ---------------- */

  let dragId = null;

  function appsOf(group) {
    if (group === 'fav') return state.apps.filter(a => a.fav);
    /* 主页 = 全部分组的图标一起摆（按分组顺序排，组内保持原顺序）。
       以前主页只显示"没分组的 + home 组的"，加了分组之后主页就空了。 */
    if (group === 'home') {
      const rank = new Map(state.groups.map((g, i) => [g.id, i]));
      const rankOf = a => (rank.has(a.group) ? rank.get(a.group) : 998);
      return state.apps.slice().sort((a, b) => rankOf(a) - rankOf(b));
    }
    return state.apps.filter(a => a.group === group);
  }

  /* ---------------- 自由排布：格子定位 ----------------
     关掉「指定每行数量」以后，每个图标有自己的格子号 slot（0 起，按行铺开）：
       · 拖到哪个格子就写哪个号，图标钉在那儿不动；
       · 被拖走的那个格子就空着，后面的图标不会自动往前补；
       · 「每行数量」打开时 slot 全部忽略，回到原来的顺序排布。 */
  function freeMode() { return state.set.icon.fixedPerRow === false; }

  function freeCols() {
    const v = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--grid-cols'), 10);
    return Math.max(1, v || 8);
  }

  /* 网格几何：列位置取 grid-template-columns 的真实轨道（居中摆放也能算准），
     行距取现有图标顶边的间隔，行号按“离哪一行最近”对齐 */
  function freeGeom() {
    const grid = $('#grid');
    const gr = grid.getBoundingClientRect();
    const cs = getComputedStyle(grid);
    const cg = parseFloat(cs.columnGap) || 0;
    const rg = parseFloat(cs.rowGap) || 0;
    const tracks = String(cs.gridTemplateColumns || '').trim().split(/\s+/).map(parseFloat).filter(n => !isNaN(n));
    const n = Math.max(1, tracks.length || freeCols());
    const w = tracks[0] || 60;
    const colX = [];
    for (let i = 0; i < n; i++) colX.push(i * (w + cg) + w / 2);
    const tops = [];
    $$('.tile[data-id]', grid).forEach(t => {
      const top = t.getBoundingClientRect().top - gr.top;
      if (!tops.some(v => Math.abs(v - top) < 2)) tops.push(top);
    });
    tops.sort((a, b) => a - b);
    const any = $('.tile', grid);
    const h = any ? any.getBoundingClientRect().height : 60;
    return { gr: gr, cols: n, colX: colX, tops: tops, rowPitch: Math.max(1, tops.length > 1 ? tops[1] - tops[0] : h + rg) };
  }

  function colAt(g, x) {
    const cx = x - g.gr.left;
    let c = 0, best = 1e9;
    g.colX.forEach((v, i) => { const d = Math.abs(v - cx); if (d < best) { best = d; c = i; } });
    return c;
  }

  /* 行号：按行距一路算下去，允许超出已有图标的最后一行 ——
     以前这里是「离已有哪一行最近」，指针挪到空白处永远只回最后一行，
     于是往下拖时目标格总被最后一排占着，看起来就是「拖不下去」 */
  function rowAt(g, y) {
    const cy = y - g.gr.top;
    if (g.tops.length > 1) {
      return Math.max(0, Math.round((cy - g.tops[0]) / g.rowPitch));
    }
    return Math.max(0, Math.floor(cy / g.rowPitch));
  }

  function slotFromPoint(x, y) {
    const g = freeGeom();
    const c = colAt(g, x);
    const r = rowAt(g, y);
    return { c: c, r: r, slot: r * g.cols + c };
  }

  function spanOf(app) {
    return {
      w: Math.max(1, Math.min(4, Number(app && app.w) || 1)),
      h: Math.max(1, Math.min(2, Number(app && app.h) || 1))
    };
  }

  /* 自由排布下的落点：先把所有图标现在占的格子记下来，再按指针所在格子重新钉。
     拖的可能是图标，也可能是「＋添加」（id = '__add'，位置存在 set.icon.addSlot）。 */
  function freeDrop(e, id) {
    const isAdd = id === '__add';
    const app = isAdd ? null : state.apps.find(a => a.id === id);
    if (!isAdd && !app) return;
    const grid = $('#grid');
    const g = freeGeom();
    const cols = g.cols;

    /* 先把还没记格子的图标，按它现在实际呆的位置换算成格子号 */
    $$('.tile[data-id]', grid).forEach(t => {
      const a = state.apps.find(x => x.id === t.dataset.id);
      if (!a || typeof a.slot === 'number') return;
      const r = t.getBoundingClientRect();
      a.slot = rowAt(g, r.top + r.height / 2) * cols + colAt(g, r.left + r.width / 2);
    });

    /* 「＋添加」现在钉在第几格（没记过就按它渲染的位置量） */
    let addCur = typeof state.set.icon.addSlot === 'number' ? state.set.icon.addSlot : -1;
    const addTile = $('.tile[data-add]', grid);
    if (addCur < 0 && addTile) {
      const r = addTile.getBoundingClientRect();
      addCur = rowAt(g, r.top + r.height / 2) * cols + colAt(g, r.left + r.width / 2);
    }

    const want = isAdd ? { w: 1, h: 1 } : spanOf(app);
    const from = isAdd ? addCur : (typeof app.slot === 'number' ? app.slot : -1);

    /* 占用表：图标 + 「＋添加」，被拖的那个先空出来 */
    const occ = {};
    const mark = (slot, s) => {
      for (let dy = 0; dy < s.h; dy++) {
        for (let dx = 0; dx < s.w; dx++) occ[slot + dy * cols + dx] = 1;
      }
    };
    appsOf(state.active).forEach(a => {
      if (typeof a.slot !== 'number') return;
      if (!isAdd && a.id === id) return;
      mark(a.slot, spanOf(a));
    });
    /* 拖进图标区的卡片也占着格子，不能让图标压上去 */
    parkedCards().forEach(c => mark(c.slot, { w: c.w, h: c.h }));
    if (!isAdd && addCur >= 0) mark(addCur, { w: 1, h: 1 });

    const freeAt = s => {
      if (s < 0) return false;
      const c = s % cols;
      if (c + want.w > cols) return false;
      for (let dy = 0; dy < want.h; dy++) {
        for (let dx = 0; dx < want.w; dx++) if (occ[s + dy * cols + dx]) return false;
      }
      return true;
    };

    /* 在空白处松手时，最多往下让几行（留出空行本身就是要的，但不能一拖就飞出十几行） */
    let maxRow = 0;
    Object.keys(occ).forEach(k => { const r = Math.floor(Number(k) / cols); if (r > maxRow) maxRow = r; });
    const p = slotFromPoint(e.clientX, e.clientY);
    let slot = Math.max(0, Math.min(p.r, maxRow + 4)) * cols + p.c;

    if (!freeAt(slot)) {
      /* 目标格子正好是一个同样大小的图标：俩换位，最符合直觉 */
      const swap = appsOf(state.active).find(a => {
        if (typeof a.slot !== 'number' || a.slot !== slot) return false;
        if (!isAdd && a.id === id) return false;
        const s = spanOf(a);
        return s.w === want.w && s.h === want.h && from >= 0;
      });
      if (swap) {
        swap.slot = from;
      } else if (!isAdd && addCur === slot && want.w === 1 && want.h === 1 && from >= 0) {
        /* 落在「＋添加」身上：图标占这一格，「＋」去它原来的位置 */
        state.set.icon.addSlot = from;
      } else {
        /* 占着的是别的东西（大图标 / 一格里挤了多个）：就近找空位，绝不叠在一起 */
        let step = 1, found = -1;
        while (step <= cols * 60 && found < 0) {
          if (freeAt(slot + step)) found = slot + step;
          else if (freeAt(slot - step)) found = slot - step;
          step++;
        }
        if (found >= 0) slot = found;
      }
    }
    if (isAdd) state.set.icon.addSlot = slot;
    else app.slot = slot;
    save();
    renderGrid();
    toast('位置已记住：第 ' + (Math.floor(slot / cols) + 1) + ' 行第 ' + (slot % cols + 1) + ' 列');
  }

  function tileHTML(app) {
    const autoLetter = (app.name || hostOf(app.url) || '?').trim().charAt(0).toUpperCase();
    const custom = app.iconMode === 'letter' && app.iconText ? String(app.iconText).slice(0, 2) : '';
    const letter = custom || autoLetter;
    const cands = iconCandidates(app);
    const src = cands[0] || '';
    const rest = cands.slice(1).join('|');
    const hue = hueOf(app.name + app.url);
    const host = hostOf(app.url);
    const remote = /^https?:/i.test(src);
    const shape = shapeOf(host, src);      /* 名单里写了形状的（本地图 / 远程 favicon 都算）直接照办 */
    let cls = 'tile-ico';
    if (!src) cls += ' is-letter';
    if (letter.length > 1) cls += ' is-2c';
    if (shape === 'fill') cls += ' is-fill';          /* 方形：铺满 100%，不垫白底、不留边 */
    else if (shape === 'inset') cls += ' is-inset';   /* 圆形 / 透明标：垫白底、缩 84% */
    else if (remote) cls += ' is-remote';             /* 临时抓的 favicon：先铺满透明底，别套白圈 */
    else cls += ' is-auto';                           /* 本地图还没量过，等加载完现场判断 */
    const bg = String(app.bg || '').trim();
    /* 透明底 / 圆形 / 多边图标：垫一层按站点固定派生的彩色底（同一站点每次都同色，不是每次刷新乱跳） */
    const iHue = (hue * 5 + 137) % 360;
    const boxStyle = '--brand-a:hsl(' + hue + ',72%,62%);--brand-b:hsl(' + ((hue + 36) % 360) + ',66%,46%)' +
      ';--ico-tile:hsl(' + iHue + ',52%,80%)' +
      (bg ? ';background:' + bg : '');
    /* 占格：1×1 原始大小，2×1 宽翻倍，1×2 高翻倍，2×2、4×2 照 itab 那套 */
    const tw = Math.max(1, Math.min(4, Number(app.w) || 1));
    const th = Math.max(1, Math.min(2, Number(app.h) || 1));
    const span = (tw > 1 || th > 1) ? ' is-span' : '';
    /* 自由排布（关掉「指定每行数量」）时，图标按自己的格子号 slot 钉在固定位置：
       拖到哪就钉在哪，让出来的格子一直空着，后面的图标不会往前补位 */
    let slotStyle = '';
    if (freeMode() && typeof app.slot === 'number' && app.slot >= 0) {
      const cols = freeCols();
      const c = (app.slot % cols) + 1;
      const r = Math.floor(app.slot / cols) + 1;
      slotStyle = ';grid-column:' + c + ' / span ' + Math.min(tw, cols - c + 1) + ';grid-row:' + r + ' / span ' + th;
    }
    return '<button class="tile' + (app.fav ? ' is-fav' : '') + span + '" type="button" data-id="' + app.id + '" draggable="true" title="' + esc(app.name || '') + '" style="--tw:' + tw + ';--th:' + th + slotStyle + '">' +
      '<span class="' + cls + '" data-letter="' + esc(letter) + '" data-bg="' + (bg ? '1' : '') + '" style="' + boxStyle + '">' +
      ((span && src) ? '<i class="ico-bg" style="background-image:url(&quot;' + esc(src) + '&quot;)"></i>' : '') +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" data-host="' + esc(hostOf(app.url)) + '" data-fb="' + esc(rest) + '">' : esc(letter)) +
      '</span>' +
      '<span class="tile-name">' + esc(app.name || hostOf(app.url)) + '</span></button>';
  }

  function renderGrid(animate) {
    const grid = $('#grid');
    const list = appsOf(state.active);
    const empty = $('#gridEmpty');
    /* 拖进图标区的卡片也要算进占格：图标不许压到卡片上 */
    const cards = parkedCards();

    /* 自由排布：没记过格子的图标按「顺序找第一个放得下的空位」落座，
       占格大的（2×1 / 2×2 / 4×2）会占满自己那几格，后面的不会叠上来；
       记过位置的照旧钉着，故意留空的格子也不会被补 */
    let addSlot = null;
    if (freeMode()) {
      const cols = freeCols();
      const occ = {};
      const mark = (s, sp) => {
        for (let dy = 0; dy < sp.h; dy++) {
          for (let dx = 0; dx < sp.w; dx++) occ[s + dy * cols + dx] = 1;
        }
      };
      const fits = (s, sp) => {
        if (s < 0) return false;
        if ((s % cols) + sp.w > cols) return false;
        for (let dy = 0; dy < sp.h; dy++) {
          for (let dx = 0; dx < sp.w; dx++) if (occ[s + dy * cols + dx]) return false;
        }
        return true;
      };
      const firstFree = (from, sp) => {
        let s = Math.max(0, from), guard = 0;
        while (!fits(s, sp) && guard++ < 5000) s++;
        return s;
      };
      cards.forEach(c => mark(c.slot, { w: c.w, h: c.h }));
      /* 从某个格子往两边找最近的空位（卡片变宽、两个图标挤到一格时靠它让位） */
      const nearestFree = (from, sp) => {
        let step = 0;
        while (step <= cols * 160) {
          if (fits(from - step, sp)) return from - step;
          if (fits(from + step, sp)) return from + step;
          step++;
        }
        return firstFree(from, sp);
      };
      let cursor = 0;
      list.forEach(a => {
        const sp = spanOf(a);
        const had = typeof a.slot === 'number';
        let s = had ? a.slot : cursor;
        /* 记过位置但被卡片/别的图标压住了：就近挪开，绝不让图标骑在卡片上 */
        if (!fits(s, sp)) s = nearestFree(Math.max(0, s), sp);
        a.slot = s;
        mark(s, sp);
        cursor = Math.max(cursor, s + sp.w);
      });
      /* 「＋添加」：用户拖过就钉在他放的地方（除非那格被占了），否则接在最后 */
      const one = { w: 1, h: 1 };
      if (typeof state.set.icon.addSlot === 'number' && fits(state.set.icon.addSlot, one)) {
        addSlot = state.set.icon.addSlot;
      } else {
        addSlot = firstFree(cursor, one);
      }
    }

    /* 「＋添加」也是一个格子：自由排布时它有自己的格子号 `set.icon.addSlot`，
       可以拖，拖到哪就钉在哪，图标跟它也能互相换位。
       「指定每行数量」打开时还是照旧挤在最后一行末尾。 */
    let addStyle = '';
    if (freeMode() && typeof addSlot === 'number') {
      const cols = freeCols();
      addStyle = ' style="grid-column:' + ((addSlot % cols) + 1) + ';grid-row:' + (Math.floor(addSlot / cols) + 1) + '"';
    }
    grid.innerHTML = cards.map(cardTileHTML).join('') + list.map(tileHTML).join('') +
      '<button class="tile tile-add" type="button" data-add="1" draggable="true" title="添加图标（可拖动位置）"' + addStyle + '>' +
      '<span class="tile-ico"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>' +
      '<span class="tile-name">添加</span></button>';

    empty.hidden = list.length > 0 || cards.length > 0;
    bindTileImages(grid);
    fitGrid();

    if (animate) {
      grid.style.transition = 'opacity .18s, transform .18s';
      grid.style.opacity = '0';
      grid.style.transform = 'translateY(8px)';
      requestAnimationFrame(() => {
        grid.style.opacity = '1';
        grid.style.transform = 'none';
      });
    }
  }

  function bindTileImages(scope) {
    $$('img', scope).forEach(img => {
      img.addEventListener('load', () => {      /* 记住这个站点用哪张图能显示 */
        const src = img.getAttribute('src') || '';
        setIconMemo(img.dataset.host || '', src);
        const box = img.closest('.tile-ico');
        if (!box) return;
        const remote = /^https?:/i.test(src);
        if (remote && !box.classList.contains('is-fill') && !box.classList.contains('is-inset')) {
          /* 跨域 favicon（favicon.im）取不到像素 —— canvas 一读就 taint 报错。
             以前这里会走 detectShape → 报错 → 兜底成 inset，于是方形图标全被套了一圈白边。
             读不到就别猜：一律铺满 + 透明底，靠 --grid-radius 裁圆角；
             确实需要白底 84% 的裸标，写进 ICON_SHAPE 名单（tileHTML 里已经给好 class）。 */
          box.classList.remove('is-auto', 'is-inset');
          box.classList.add('is-remote');
          return;
        }
        box.classList.toggle('is-remote', remote);
        if (box.classList.contains('is-auto')) detectShape(img, box);   /* 本地图：现场量一次 */
      });
      img.addEventListener('error', () => {
        const box = img.closest('.tile-ico');
        if (!box) return;
        const rest = (img.dataset.fb || '').split('|').filter(Boolean);
        if (rest.length) {                     /* 还有备选地址，挨个往下试 */
          img.dataset.fb = rest.slice(1).join('|');
          img.src = rest[0];
          return;
        }
        box.classList.add('is-letter');
        box.textContent = box.dataset.letter || '?';
      });
    });
  }

  /* 量一张图「铺不铺满」：内容外框顶到四边、面积也够大 → 当方形（铺满、不加白底、靠圆角裁）；
     否则当圆形 / 小图形（垫微透白底、缩到 84% 居中）。圆形面积只有 0.78，不会被误判成方形。
     背景被用户单独设过色时不动，尊重手动设置。 */
  function detectShape(img, box) {
    const host = img.dataset.host || '';
    let shape = '';
    try {
      const S = 40, cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, S, S);
      const d = cx.getImageData(0, 0, S, S).data;
      let op = 0, minX = S, maxX = -1, minY = S, maxY = -1;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          if (d[(y * S + x) * 4 + 3] > 24) {
            op++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (op) {
        const cov = op / (S * S);
        const bw = (maxX - minX + 1) / S;
        const bh = (maxY - minY + 1) / S;
        shape = (cov >= 0.92 || (bw >= 0.90 && bh >= 0.90 && cov >= 0.86)) ? 'fill' : 'inset';
      }
    } catch (e) { shape = ''; }                 // canvas 被 taint / file:// 读不到像素
    /* 量不出形状时按「铺满」处理：宁可方形图贴边，也不要给不知道是什么的图套一圈白边 */
    if (!shape) shape = 'fill';
    box.classList.remove('is-auto');
    box.classList.add(shape === 'fill' ? 'is-fill' : 'is-inset');
    if (!box.dataset.bg) box.style.removeProperty('background');   // 没手动设色才接管底色
    if (host && shape) { shapeMemo[host] = shape; saveShapeMemo(); }
  }

  /* 自由排布拖动时的虚线落点：让「拖到哪就占哪」看得见 */
  let slotGhost = null;
  function freeGhost(e) {
    const grid = $('#grid');
    const app = dragId === '__add' ? null : state.apps.find(a => a.id === dragId);
    if (!grid || (dragId !== '__add' && !app)) return;
    const cols = freeCols();
    const p = slotFromPoint(e.clientX, e.clientY);
    const s = app ? spanOf(app) : { w: 1, h: 1 };
    if (!slotGhost) {
      slotGhost = document.createElement('div');
      slotGhost.className = 'slot-ghost';
      grid.appendChild(slotGhost);
    }
    slotGhost.style.gridColumn = (p.c + 1) + ' / span ' + Math.min(s.w, cols - p.c);
    slotGhost.style.gridRow = (p.r + 1) + ' / span ' + s.h;
  }
  function killGhost() {
    if (slotGhost && slotGhost.parentNode) slotGhost.parentNode.removeChild(slotGhost);
    slotGhost = null;
  }

  /* 卡片拖进网格时的虚线落点：按卡片要占的几格来画（跟图标那套同一个框） */
  function cardGhostShow(e, kind) {
    const grid = $('#grid');
    if (!grid) return;
    const cols = freeCols();
    const p = slotFromPoint(e.clientX, e.clientY);
    const sp = cardSpanOf(kind);
    if (!slotGhost) {
      slotGhost = document.createElement('div');
      slotGhost.className = 'slot-ghost';
      grid.appendChild(slotGhost);
    }
    slotGhost.style.gridColumn = (p.c + 1) + ' / span ' + Math.max(1, Math.min(sp.w, cols - p.c));
    slotGhost.style.gridRow = (p.r + 1) + ' / span ' + sp.h;
  }

  /* 卡片默认占几格：拿它现在在顶部那行的像素大小，除以「一个图标格 + 间距」往上取整。
     也就是说卡片的 1×1 就是一个图标格，跟图标同一把尺子 */
  function cardSpanOf(kind) {
    const park = state.set.widget.park && state.set.widget.park[kind];
    if (park && park.w && park.h) {
      return { w: Math.max(1, Math.min(8, Number(park.w))), h: Math.max(1, Math.min(4, Number(park.h))) };
    }
    const m = cellMetrics();
    const el = $('.w-card[data-w="' + kind + '"]');
    const r = el ? el.getBoundingClientRect() : { width: 262, height: 164 };
    const cols = freeCols();
    return {
      w: Math.max(1, Math.min(8, cols, Math.ceil((r.width + m.cg / 2) / m.pitchX))),
      h: Math.max(1, Math.min(4, Math.ceil((r.height + m.rg / 2) / m.pitchY)))
    };
  }

  /* 把卡片钉到指针所在的格子：空着就占，被占就往最近的空位挪 */
  function parkCard(kind, x, y) {
    const cols = freeCols();
    const sp = cardSpanOf(kind);
    const p = slotFromPoint(x, y);
    const occ = {};
    const mark = (slot, s) => {
      for (let dy = 0; dy < s.h; dy++) {
        for (let dx = 0; dx < s.w; dx++) occ[slot + dy * cols + dx] = 1;
      }
    };
    appsOf(state.active).forEach(a => { if (typeof a.slot === 'number') mark(a.slot, spanOf(a)); });
    parkedCards().forEach(c => { if (c.kind !== kind) mark(c.slot, { w: c.w, h: c.h }); });
    if (typeof state.set.icon.addSlot === 'number') mark(state.set.icon.addSlot, { w: 1, h: 1 });

    const fits = s => {
      if (s < 0) return false;
      if ((s % cols) + sp.w > cols) return false;
      for (let dy = 0; dy < sp.h; dy++) {
        for (let dx = 0; dx < sp.w; dx++) if (occ[s + dy * cols + dx]) return false;
      }
      return true;
    };
    let slot = Math.max(0, p.r) * cols + p.c;
    if (!fits(slot)) {
      let step = 1, found = -1;
      while (step <= cols * 80 && found < 0) {
        if (fits(slot + step)) found = slot + step;
        else if (fits(slot - step)) found = slot - step;
        step++;
      }
      if (found < 0) { toast('附近没有放得下的空位，先挪开几个图标'); return; }
      slot = found;
    }
    if (!state.set.widget.park) state.set.widget.park = {};
    state.set.widget.park[kind] = { slot: slot, w: sp.w, h: sp.h };
    save();
    renderWidgets();
    renderGrid();
    toast('卡片已放进图标区：占 ' + sp.w + '×' + sp.h + ' 格（拖右下角可改大小）');
  }

  function bindGrid() {
    const grid = $('#grid');

    grid.addEventListener('click', e => {
      const add = e.target.closest('[data-add]');
      if (add) { openAppEditor(null); return; }
      /* 拖进图标区的卡片：点一下开它的设置，别当成图标去打开网址 */
      const wcard = e.target.closest('.w-card');
      if (wcard && !e.target.closest('[data-grip]')) { openWidgetModal(wcard.dataset.w); return; }
      const tile = e.target.closest('.tile[data-id]');
      if (!tile) return;
      const app = state.apps.find(a => a.id === tile.dataset.id);
      if (!app) return;
      openUrl(app.url, state.set.open.icon === 'blank' ? 'blank' : 'self');
    });

    grid.addEventListener('contextmenu', e => {
      const wcard = e.target.closest('.w-card');
      if (wcard) {
        e.preventDefault();
        showOffCtx(wcard.getBoundingClientRect(), wcard.dataset.w);
        return;
      }
      const tile = e.target.closest('.tile[data-id]');
      if (!tile) return;
      e.preventDefault();
      ctxTarget = tile.dataset.id;
      fillCtxMove(ctxTarget);
      fillCtxSpans(ctxTarget);
      const m = $('#ctxMenu');
      m.hidden = false;
      /* 菜单高度不固定（展开分组清单会变高），按实际尺寸夹一下，别掉到屏幕外面 */
      const w = m.offsetWidth || 140, h = m.offsetHeight || 170;
      const x = Math.max(8, Math.min(e.clientX, window.innerWidth - w - 8));
      const y = Math.max(8, Math.min(e.clientY, window.innerHeight - h - 8));
      m.style.left = x + 'px';
      m.style.top = y + 'px';
    });

    // 拖拽排序
    grid.addEventListener('dragstart', e => {
      const tile = e.target.closest('.tile');
      if (!tile) return;
      const isAdd = tile.hasAttribute('data-add');
      if (isAdd && !freeMode()) { e.preventDefault(); return; }   /* 每行定死时「＋」不参与拖动 */
      if (state.set.layout.lock) { e.preventDefault(); return; }   /* 自由布局关掉＝锁住位置 */
      dragId = isAdd ? '__add' : tile.dataset.id;
      tile.classList.add('is-drag');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragId); } catch (err) {}
    });
    grid.addEventListener('dragend', e => {
      const tile = e.target.closest('.tile');
      if (tile) tile.classList.remove('is-drag');
      killGhost();
      dragId = null;
    });
    // 拖拽排序：鼠标落在哪个图标附近，就插到它前/后
    const clearDrop = () => $$('.tile', grid).forEach(t => { t.classList.remove('is-over', 'drop-l', 'drop-r'); });
    const dropAt = e => {                      // 返回「插到第几个之前」（不含被拖的那个）
      const tiles = $$('.tile[data-id]', grid).filter(t => t.dataset.id !== dragId);
      if (!tiles.length) return 0;
      let best = 0, bestD = Infinity;
      tiles.forEach((t, i) => {
        const r = t.getBoundingClientRect();
        const dx = Math.abs(e.clientX - (r.left + r.width / 2));
        const dy = Math.abs(e.clientY - (r.top + r.height / 2));
        const d = dy * 2.4 + dx;               // 先看行、再看列
        if (d < bestD) { bestD = d; best = i; }
      });
      const r = tiles[best].getBoundingClientRect();
      return best + (e.clientX > r.left + r.width / 2 ? 1 : 0);
    };

    /* 拖放的接收面是整个中栏（.stage），不是网格也不是 .stage-inner ——
       网格只有内容那么高；.stage-inner 的高度也等于内容高度（max-height 只是上限），
       所以指针挪到最后一行下面的空白处时，事件根本落不到它们身上，
       表现就是「只能在有图标的那一行里挪、往下拖不动」。.stage 撑满整列，空白处也收得到。 */
    const dropZone = $('.stage') || $('.stage-inner') || grid;
    dropZone.addEventListener('dragover', e => {
      if (!dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clearDrop();
      /* 自由排布：只看「指针在哪个格子」，画一个虚线落点 */
      if (freeMode()) { freeGhost(e); return; }
      const idx = dropAt(e);
      const tiles = $$('.tile[data-id]', grid).filter(t => t.dataset.id !== dragId);
      const ref = tiles[Math.min(idx, tiles.length - 1)];
      if (ref) ref.classList.add(idx < tiles.length ? 'drop-l' : 'drop-r');
    });
    dropZone.addEventListener('dragleave', e => {
      if (!dropZone.contains(e.relatedTarget)) { clearDrop(); killGhost(); }
    });
    dropZone.addEventListener('drop', e => {
      if (!dragId) return;
      e.preventDefault();
      clearDrop();
      killGhost();
      /* 自由排布：拖到哪就钉在哪，空出来的格子留着；其余情况还是原来的「插入到第几个」 */
      if (freeMode()) { const id = dragId; dragId = null; freeDrop(e, id); return; }
      const idx = dropAt(e);
      moveAppTo(dragId, idx);
      dragId = null;
    });

    /* 卡片右下角的拖角：拖着改它占几格（1 格 = 一个图标格），松手记住 */
    grid.addEventListener('pointerdown', e => {
      const grip = e.target.closest('[data-grip]');
      if (!grip || !freeMode()) return;
      const kind = grip.dataset.grip;
      const tile = grip.closest('.tile-card');
      const park = state.set.widget.park;
      if (!tile || !park || !park[kind]) return;
      e.preventDefault();
      e.stopPropagation();
      const cur = park[kind];
      const cols = freeCols();
      const col0 = (cur.slot % cols) + 1;
      const row0 = Math.floor(cur.slot / cols) + 1;
      const m = cellMetrics();
      const r = tile.getBoundingClientRect();
      let w = Math.max(1, Number(cur.w) || 1), h = Math.max(1, Number(cur.h) || 1);
      tile.classList.add('is-resizing');
      const move = ev => {
        w = Math.max(1, Math.min(Math.min(8, cols - col0 + 1), Math.round((ev.clientX - r.left + m.cg) / m.pitchX)));
        h = Math.max(1, Math.min(4, Math.round((ev.clientY - r.top + m.rg) / m.pitchY)));
        tile.style.gridColumn = col0 + ' / span ' + w;
        tile.style.gridRow = row0 + ' / span ' + h;
        tile.dataset.cw = w;
        tile.dataset.ch = h;
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        tile.classList.remove('is-resizing');
        cur.w = w;
        cur.h = h;
        save();
        renderGrid();
        toast('卡片占格：' + w + '×' + h);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
  }

  /* 把某个图标挪到当前分组的第 idx 个位置（跨组拖进来也算） */
  function moveAppTo(id, idx) {
    const app = state.apps.find(a => a.id === id);
    if (!app) return;
    const g = state.active;
    const list = appsOf(g).filter(a => a.id !== id);
    idx = Math.max(0, Math.min(idx, list.length));

    if (g === 'fav') {
      /* 收藏是个筛选视图：只重排 state.apps 里被收藏那些的先后，不动它们的分组 */
      const before = list[idx - 1], after = list[idx];
      const i = state.apps.indexOf(app);
      if (i > -1) state.apps.splice(i, 1);
      let at = state.apps.length;
      if (before) at = state.apps.indexOf(before) + 1;
      else if (after) at = state.apps.indexOf(after);
      state.apps.splice(Math.max(0, at), 0, app);
    } else if (app.group !== g) {
      const before = list[idx - 1], after = list[idx];
      app.group = g;
      const i = state.apps.indexOf(app);
      if (i > -1) state.apps.splice(i, 1);
      let at = state.apps.length;
      if (before) at = state.apps.indexOf(before) + 1;
      else if (after) at = state.apps.indexOf(after);
      state.apps.splice(Math.max(0, at), 0, app);
    } else {
      /* 同组：按视图顺序把这一组的格子依次填回去（主页也包含没写 group 的老数据） */
      list.splice(idx, 0, app);
      const inView = a => (g === 'home' ? (a.group === 'home' || !a.group) : a.group === g);
      let k = 0;
      state.apps = state.apps.map(a => (inView(a) ? list[k++] : a));
    }
    save(); renderGrid(); renderSidebar();
  }

  let ctxTarget = null;
  /* 右键菜单里的「移动到分组」列表：按当前分组标一下，点一下就搬过去 */
  function fillCtxMove(appId) {
    const box = $('#ctxMove');
    if (!box) return;
    const app = state.apps.find(a => a.id === appId);
    const cur = app ? (app.group || 'home') : '';
    box.innerHTML = state.groups.filter(g => g.id !== 'fav').map(g =>
      '<button type="button" data-mv="' + g.id + '"' + (g.id === cur ? ' class="is-on"' : '') + '>' +
      esc(g.name) + '</button>').join('');
    box.hidden = true;
  }

  /* 右键菜单里的「布局」占格：高亮当前那颗，点一下就换 */
  function fillCtxSpans(appId) {
    const box = $('#ctxSpans');
    if (!box) return;
    const app = state.apps.find(a => a.id === appId);
    const w = Math.max(1, Math.min(4, Number(app && app.w) || 1));
    const h = Math.max(1, Math.min(2, Number(app && app.h) || 1));
    const cur = w + 'x' + h;
    $$('button', box).forEach(b => b.classList.toggle('is-on', b.dataset.span === cur));
  }

  function bindCtx() {
    const m = $('#ctxMenu');
    document.addEventListener('click', e => { if (!e.target.closest('#ctxMenu')) m.hidden = true; });
    m.addEventListener('click', e => {
      const sp = e.target.closest('[data-span]');
      if (sp) {
        const app = state.apps.find(a => a.id === ctxTarget);
        if (!app) return;
        const v = String(sp.dataset.span || '1x1').split('x');
        app.w = Math.max(1, Math.min(4, Number(v[0]) || 1));
        app.h = Math.max(1, Math.min(2, Number(v[1]) || 1));
        m.hidden = true;
        save(); renderGrid();
        toast('布局：' + app.w + '×' + app.h);
        return;
      }
      const mv = e.target.closest('[data-mv]');
      if (mv) {
        const app = state.apps.find(a => a.id === ctxTarget);
        if (!app) return;
        app.group = mv.dataset.mv;
        m.hidden = true;
        save(); renderSidebar(); renderGrid();
        toast('已移动到「' + groupName(app.group) + '」');
        return;
      }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const app = state.apps.find(a => a.id === ctxTarget);
      const act = b.dataset.act;
      if (act === 'move') {                       /* 就地展开分组清单，不另开弹窗 */
        const box = $('#ctxMove');
        if (box) {
          box.hidden = !box.hidden;
          if (!box.hidden) {                    /* 展开后变高，超出屏幕就往上顶 */
            const r = m.getBoundingClientRect();
            if (r.bottom > window.innerHeight - 8) {
              m.style.top = Math.max(8, window.innerHeight - m.offsetHeight - 8) + 'px';
            }
          }
        }
        return;
      }
      m.hidden = true;
      if (!app) return;
      if (act === 'open') openUrl(app.url, state.set.open.icon === 'blank' ? 'blank' : 'self');
      if (act === 'edit') openAppEditor(app);
      if (act === 'fav') {
        app.fav = !app.fav;
        save(); renderSidebar(); renderGrid();
        toast(app.fav ? '已收藏' : '已取消收藏');
      }
      if (act === 'remove') {
        state.apps = state.apps.filter(a => a.id !== app.id);
        save(); renderSidebar(); renderGrid();
        toast('已删除');
      }
    });
  }

  /* 空白处右键：不弹浏览器那个原生菜单，改成自己的入口（照 itab） */
  function bindBgMenu() {
    const m = $('#bgMenu');
    if (!m) return;
    const openEl = e => {
      const free = !state.set.layout.lock;              /* 自由布局默认是开的 */
      const st = $('[data-bm-free]', m);
      if (st) { st.textContent = free ? '已开' : '已锁'; st.classList.toggle('off', !free); }
      m.hidden = false;
      const w = m.offsetWidth, h = m.offsetHeight;
      m.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - w - 8)) + 'px';
      m.style.top = Math.max(8, Math.min(e.clientY, window.innerHeight - h - 8)) + 'px';
    };
    document.addEventListener('contextmenu', e => {
      if (e.defaultPrevented) return;
      const t = e.target;
      if (t.closest('.tile, .w-card, .clock, #sidebar, #panel, #dock, #modalMask, #ctxMenu, #offCtx, #seMenu, #bgMenu')) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((t.tagName || '').toUpperCase())) return;
      e.preventDefault();
      openEl(e);
    });
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-bm]');
      if (!b) return;
      const act = b.dataset.bm;
      m.hidden = true;
      if (act === 'add') { openAppEditor(null); return; }
      if (act === 'free') {
        setPath('layout.lock', !state.set.layout.lock);
        toast(state.set.layout.lock ? '图标已锁定，拖不动了' : '自由布局已开，可以随意拖动图标');
        return;
      }
      if (act === 'wall') { openPanel('theme'); return; }
      if (act === 'find') { const i = $('#seInput'); if (i) { i.focus(); i.select(); } return; }
      if (act === 'backup') { const b2 = $('#btnBkSave'); if (b2) b2.click(); return; }
      if (act === 'set') { openPanel('open'); return; }
    });
    document.addEventListener('click', e => {
      if (m.hidden) return;
      if (e.target.closest('#bgMenu')) return;
      m.hidden = true;
    });
    window.addEventListener('resize', () => { m.hidden = true; });
    window.addEventListener('wheel', () => { m.hidden = true; }, { passive: true });
    document.addEventListener('scroll', () => { m.hidden = true; }, true);
  }

  /* 图标编辑弹窗 */
  function openAppEditor(app) {
    const isNew = !app;
    const groups = state.groups.filter(g => g.id !== 'fav');
    const cur = app || { name: '', url: '', group: state.active === 'fav' ? 'home' : state.active, fav: false, icon: '' };
    $('#modal').innerHTML =
      '<div class="m-head"><span class="m-title">' + (isNew ? '添加图标' : '编辑图标') + '</span>' +
      '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="m-body">' +
      '<div class="form-row row-in"><span>地址</span>' +
      '<div class="row-ctl"><input id="fUrl" type="text" placeholder="https://www.bilibili.com" value="' + esc(cur.url) + '">' +
      '<button class="btn sm" id="fFetch" type="button">获取图标</button></div></div>' +
      '<div class="form-row row-in"><span>名称</span><input id="fName" type="text" placeholder="如：哔哩哔哩" value="' + esc(cur.name) + '"></div>' +
      '<div class="form-row row-in"><span>图标颜色</span><div class="bg-pick">' +
      ICO_COLORS.map(c => '<button type="button" class="bg-dot" data-bg="' + c + '" style="background:' + c + '" title="' + c + '"></button>').join('') +
      '<button type="button" class="bg-dot dot-none" data-bg="transparent" title="透明（跟随壁纸）"></button>' +
      '<label class="dot-custom" title="自定义颜色"><input type="color" id="fBg" class="color-in" value="' + esc(normHex(cur.bg)) + '"></label>' +
      '</div></div>' +
      '<div class="form-row row-in" id="rowText" hidden><span>图标文字</span><input id="fText" type="text" maxlength="2" placeholder="请输入图标文字（1–2 个字）" value="' + esc(cur.iconText || '') + '"></div>' +
      '<div class="icon-modes">' +
      '<button type="button" class="ip-card" data-mode="auto"><span class="ip-box" id="ipAuto"></span><span class="ip-cap">当前图标</span></button>' +
      '<button type="button" class="ip-card" data-mode="letter"><span class="ip-box" id="ipLetter"></span><span class="ip-cap">文字图标</span></button>' +
      '<button type="button" class="ip-card" data-mode="upload"><span class="ip-box ip-up"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><span class="ip-cap">上传</span></button>' +
      '</div>' +
      '<input id="fFile" type="file" accept="image/*" hidden>' +
      '<div class="form-2"><div class="form-row"><span>分组</span><select id="fGroup">' +
      groups.map(g => '<option value="' + g.id + '"' + (g.id === cur.group ? ' selected' : '') + '>' + g.name + '</option>').join('') +
      '</select></div><div class="form-row"><span>收藏</span><select id="fFav">' +
      '<option value="0"' + (!cur.fav ? ' selected' : '') + '>不收藏</option>' +
      '<option value="1"' + (cur.fav ? ' selected' : '') + '>收藏</option></select></div></div>' +
      '<div class="form-row"><span>图标地址<em style="font-style:normal;color:var(--txt-3)"> 留空自动取（高清优先，取到会记住）</em></span><input id="fIcon" type="text" placeholder="https://.../logo.png" value="' + esc(cur.icon || '') + '"></div>' +
      '</div>' +
      '<div class="m-foot">' +
      (isNew ? '' : '<button class="btn danger" id="fDel" type="button">删除</button>') +
      '<span style="flex:1"></span>' +
      '<button class="btn" data-close="1" type="button">取消</button>' +
      '<button class="btn primary" id="fSave" type="button">保存</button></div>';

    showModal();

    /* 颜色 + 图标来源（当前图标 / 文字图标 / 上传） */
    let bgChoice = String(cur.bg || '');
    let iconMode = cur.iconMode || (String(cur.icon || '').trim() ? 'custom' : 'auto');
    let iconVal = String(cur.icon || '').trim();
    let iconText = String(cur.iconText || '').trim();
    const bgIn = $('#fBg');

    const autoLetter = () => {
      const n = $('#fName').value.trim() || hostOf($('#fUrl').value.trim());
      return n ? n.charAt(0).toUpperCase() : '';
    };
    /* 文字图标：优先用用户填的「图标文字」（1–2 字），没填就用名字首字 */
    const letterNow = () => iconText || autoLetter();
    const curSrc = () => {
      if (iconVal) return iconVal;
      return iconCandidates({ url: $('#fUrl').value.trim(), name: $('#fName').value.trim(), icon: '' })[0] || '';
    };
    const paint = () => {
      const bg = bgChoice === 'transparent' ? 'transparent' : (bgChoice || '#fff');
      $$('.ip-box:not(.ip-up)', $('#modal')).forEach(b => { b.style.background = bg; });
      const src = curSrc();
      const box = $('#ipAuto');
      box.innerHTML = src ? '<img src="' + src + '" alt="">' : '';
      if (!src) box.textContent = letterNow();
      const im = box.querySelector('img');
      if (im) im.addEventListener('error', () => { box.innerHTML = ''; box.textContent = letterNow(); });
      $('#ipLetter').textContent = letterNow();
      $('#fIcon').value = iconVal;
      /* 「图标文字」只在选了文字图标时才出现 */
      $('#rowText').hidden = iconMode !== 'letter';
      $$('.bg-pick [data-bg]', $('#modal')).forEach(b => b.classList.toggle('is-on', b.dataset.bg === bgChoice));
      const dc = $('.dot-custom', $('#modal'));       /* 一定限定在弹窗里，别抓到外面的同名元素 */
      if (dc) dc.classList.toggle('is-on', !!bgChoice && bgChoice !== 'transparent');
      const active = iconMode === 'letter' ? 'letter' : (/^data:/.test(iconVal) ? 'upload' : 'auto');
      $$('.ip-card', $('#modal')).forEach(c => c.classList.toggle('is-on', c.dataset.mode === active));
    };
    paint();

    $$('.bg-pick [data-bg]', $('#modal')).forEach(btn => btn.addEventListener('click', () => {
      bgChoice = btn.dataset.bg;
      if (bgChoice !== 'transparent') bgIn.value = bgChoice;
      paint();
    }));
    bgIn.addEventListener('input', () => { bgChoice = bgIn.value; paint(); });
    $('#fName').addEventListener('input', paint);
    $('#fUrl').addEventListener('input', paint);
    $('#fIcon').addEventListener('input', () => { iconVal = $('#fIcon').value.trim(); paint(); });
    $('#fText').addEventListener('input', () => { iconText = $('#fText').value.trim(); paint(); });

    $$('.ip-card').forEach(card => card.addEventListener('click', () => {
      const mode = card.dataset.mode;
      if (mode === 'upload') { $('#fFile').click(); return; }
      iconMode = mode; iconVal = '';
      paint();
    }));

    /* 上传：读进来裁成方形、缩到 256px 再存，免得撑爆 localStorage */
    $('#fFile').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const S = 256, cv = document.createElement('canvas');
          cv.width = cv.height = S;
          const cx = cv.getContext('2d');
          const side = Math.min(img.width, img.height);
          cx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
          iconVal = cv.toDataURL('image/png');
          iconMode = 'custom';
          paint();
          toast('已上传图标');
        };
        img.onerror = () => toast('这个文件读不了');
        img.src = fr.result;
      };
      fr.readAsDataURL(f);
    });

    /* 获取图标：按当前网址重抓一张，取到就钉住 */
    $('#fFetch').addEventListener('click', () => {
      const url = $('#fUrl').value.trim();
      const h = hostOf(url);
      if (!url) { toast('先填网址'); return; }
      if (!h) { toast('网址认不出来'); return; }
      const tries = ['https://favicon.im/' + h + '?larger=true', faviconOf(url)].filter(Boolean);
      const btn = $('#fFetch');
      btn.textContent = '获取中…';
      const next = i => {
        if (i >= tries.length) { btn.textContent = '获取图标'; toast('没取到，可在下面手动填图标地址'); return; }
        const probe = new Image();
        probe.onload = () => {
          iconVal = tries[i]; iconMode = 'custom';
          btn.textContent = '获取图标';
          paint(); toast('已取到图标');
        };
        probe.onerror = () => next(i + 1);
        probe.src = tries[i];
      };
      next(0);
    });

    modalOn('click', e => {
      if (e.target.closest('[data-close]')) closeModal();
    });

    $('#fSave').addEventListener('click', () => {
      let url = $('#fUrl').value.trim();
      if (!url) { toast('网址不能为空'); return; }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      const name = $('#fName').value.trim() || hostOf(url);
      const data = {
        name, url,
        group: state.groups.some(g => g.id === $('#fGroup').value) ? $('#fGroup').value : 'home',
        fav: $('#fFav').value === '1',
        icon: iconVal,
        iconMode,
        iconText,
        bg: bgChoice
      };
      if (isNew) {
        state.apps.push(Object.assign({ id: uid() }, data));
      } else {
        Object.assign(app, data);
      }
      save(); renderSidebar(); renderGrid(); closeModal();
      toast(isNew ? '已添加' : '已保存');
    });

    if (!isNew) {
      $('#fDel').addEventListener('click', () => {
        state.apps = state.apps.filter(a => a.id !== app.id);
        save(); renderSidebar(); renderGrid(); closeModal();
        toast('已删除');
      });
    }
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* 只给 <input type=color> 用的规整色值，其它一律回落白色 */
  const normHex = v => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : '#ffffff';

  /* ---------------- 8. 小组件 ---------------- */

  const WMO = {
    0: '晴', 1: '晴间多云', 2: '多云', 3: '阴',
    45: '雾', 48: '雾凇',
    51: '小毛雨', 53: '毛毛雨', 55: '大毛雨',
    56: '冻毛雨', 57: '冻毛雨',
    61: '小雨', 63: '中雨', 65: '大雨',
    66: '冻雨', 67: '冻雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒',
    80: '阵雨', 81: '强阵雨', 82: '暴雨',
    85: '阵雪', 86: '强阵雪',
    95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '雷暴伴冰雹'
  };
  const wmoText = c => WMO[c] || '—';
  const wmoIcon = c => {
    if (c === 0) return '☀️';
    if (c === 1) return '🌤️';
    if (c === 2) return '⛅';
    if (c === 3) return '☁️';
    if (c === 45 || c === 48) return '🌫️';
    if (c >= 51 && c <= 57) return '🌦️';
    if (c >= 61 && c <= 67) return '🌧️';
    if (c >= 71 && c <= 77) return '🌨️';
    if (c >= 80 && c <= 82) return '🌧️';
    if (c >= 85 && c <= 86) return '🌨️';
    if (c >= 95) return '⛈️';
    return '🌡️';
  };

  let weatherData = null;
  let weatherAt = 0;
  let weatherBusy = false;

  /* 一张卡片的按钮本体：顶部那行和「拖进图标区」时都复用这段，两处长得一模一样 */
  function cardBtnHTML(k) {
    const w = state.set.widget;
    if (!w[k] || w[k].on === false) return '';
    if (k === 'weather') {
      return '<button class="w-card weather" type="button" data-w="weather" draggable="true" data-span="' + (lookOf('weather').span || '1x1') + '">' +
        '<div class="w-head"><span class="w-city">' + esc(w.weather.city || '珠海') + '</span>' +
        '<span class="w-cond" id="wCond">加载中</span></div>' +
        '<div class="w-temp"><b id="wTemp">--</b><i>°</i></div>' +
        '<div class="w-range" id="wRange">最低 --° 最高 --°</div>' +
        '<div class="w-days" id="wDays"></div></button>';
    }
    if (k === 'calendar') {
      return '<button class="w-card calendar" type="button" data-w="calendar" id="calCard" draggable="true" data-span="' +
        (lookOf('calendar').span || '1x1') + '">' + calendarCardInner() + '</button>';
    }
    if (k === 'memo') return memoCardHTML();
    return '<button class="w-card offwork" type="button" data-w="offwork" draggable="true" data-span="' +
      (lookOf('offwork').span || '1x1') + '">' +
      '<div class="off-top"><span>下班还有</span><span>' + esc(w.offwork.workEnd) + '</span></div>' +
      '<div class="off-time" id="offTime">--:--:--</div>' +
      '<div class="off-cells" id="offCells"></div></button>';
  }

  /* 已经拖进图标区的卡片：只在主页、且小组件总开关开着时算数（其余分组还是待在顶部那行） */
  const CARD_KINDS = ['weather', 'calendar', 'memo', 'offwork'];
  function parkedCards() {
    const w = state.set.widget || {};
    const l = state.set.layout || {};
    const park = (l.widgets && state.active === 'home' && w.park) ? w.park : {};
    return CARD_KINDS.filter(k => park[k] && typeof park[k].slot === 'number' && w[k] && w[k].on !== false)
      .map(k => ({
        kind: k,
        slot: Math.max(0, Math.floor(park[k].slot)),
        w: Math.max(1, Math.min(8, Number(park[k].w) || 3)),
        h: Math.max(1, Math.min(4, Number(park[k].h) || 2))
      }));
  }

  /* 格子尺寸（卡片占格、拖角改大小都用这套：1×1 = 一个图标格） */
  function cellMetrics() {
    const grid = $('#grid');
    const cs = getComputedStyle(grid);
    const tracks = String(cs.gridTemplateColumns || '').trim().split(/\s+/).map(parseFloat).filter(n => !isNaN(n));
    const cw = tracks[0] || 66;
    const cg = parseFloat(cs.columnGap) || 0;
    const rg = parseFloat(cs.rowGap) || 0;
    const one = $('.tile[data-id]:not(.is-span)', grid);
    let rh = one ? one.getBoundingClientRect().height : 0;
    if (!rh) rh = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--grid-size')) || 60) + 26;
    return { cw: cw, cg: cg, rg: rg, rh: rh, pitchX: cw + cg, pitchY: rh + rg };
  }

  /* 卡片在网格里的样子：外框是格子，里面就是那张卡，右下角一个拖角 */
  function cardTileHTML(c) {
    const cols = freeCols();
    let pos;
    if (freeMode()) {
      const col = (c.slot % cols) + 1;
      pos = 'grid-column:' + col + ' / span ' + Math.min(c.w, cols - col + 1) + ';grid-row:' + (Math.floor(c.slot / cols) + 1) + ' / span ' + c.h;
    } else {
      pos = '';
    }
    return '<div class="tile-card" data-card="' + c.kind + '" data-cw="' + c.w + '" data-ch="' + c.h + '"' +
      ' style="--tw:' + c.w + ';--th:' + c.h + (pos ? ';' + pos : '') + '">' +
      cardBtnHTML(c.kind) +
      '<span class="tile-grip" data-grip="' + c.kind + '" title="拖右下角调整卡片占格"></span></div>';
  }

  function renderWidgets() {
    const w = state.set.widget;
    const wrap = $('#widgets');
    const homeOnly = state.set.layout.widgetsHomeOnly !== false;
    wrap.hidden = !state.set.layout.widgets || (homeOnly && state.active !== 'home');
    if (wrap.hidden) return;

    /* 卡片顺序听 state.set.widget.order（拖卡片换位置后写在这里），缺的按默认顺序补齐 */
    const ALL = ['weather', 'calendar', 'memo', 'offwork'];
    const order = (Array.isArray(w.order) ? w.order : []).filter(k => ALL.indexOf(k) > -1);
    ALL.forEach(k => { if (order.indexOf(k) < 0) order.push(k); });
    w.order = order;

    /* 拖进图标区的那几张不再出现在顶部这行；全拖走了这一行就整个收起来，不留一条空带 */
    const parked = parkedCards().map(c => c.kind);
    const rowKinds = order.filter(k => parked.indexOf(k) < 0);
    wrap.innerHTML = rowKinds.map(cardBtnHTML).join('');
    if (!wrap.innerHTML.trim()) { wrap.hidden = true; return; }

    offCellsKey = '';                        /* 卡片重建了，四格要重新画一遍 */
    updateOffwork();
    applyLooks();                            /* 卡片重建后把自定义外观再刷上去 */
    if (w.weather.on) whenIdle(() => loadWeather(false));
  }

  // 卡片点击只绑一次（容器常驻，内容会重建）
  function bindWidgets() {
    $('#widgets').addEventListener('click', e => {
      const card = e.target.closest('[data-w]');
      if (!card) return;
      openWidgetModal(card.dataset.w);
    });
    // 右键任意小组件卡片：就地改字体、颜色、字号、背景（和「下班还有」那张一样的面板）
    $('#widgets').addEventListener('contextmenu', e => {
      const card = e.target.closest('[data-w]');
      if (!card) return;
      e.preventDefault();
      showOffCtx(card.getBoundingClientRect(), card.dataset.w);
    });

    /* v2.9.0：卡片拖动换位置；v2.9.8 起还能拖进图标区占格。
       「布局 → 锁定卡片位置」打开时拖不动（跟图标那套一个口径）。
       卡片行（#widgets）和图标区（.stage）是兄弟节点，所以拖动源挂在整个文档上 */
    let cardDrag = '';
    const overGrid = e => {
      const grid = $('#grid');
      if (!grid) return false;
      const gr = grid.getBoundingClientRect();
      return e.clientY >= gr.top - 6;
    };
    document.addEventListener('dragstart', e => {
      if (e.target.closest('[data-grip]')) { e.preventDefault(); return; }   /* 拖角是改占格，不是搬卡片 */
      const card = e.target.closest('.w-card');
      if (!card) return;
      if (state.set.layout.lockCards !== false) { e.preventDefault(); return; }
      cardDrag = card.dataset.w;
      card.classList.add('is-drag');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', 'card:' + cardDrag); } catch (err) {}
    });
    document.addEventListener('dragend', e => {
      $$('.w-card').forEach(c => c.classList.remove('drop-l', 'drop-r', 'is-drag'));
      killGhost();
      cardDrag = '';
    });
    /* 卡片拖到图标区：画虚线占格（跟图标那套一个样子），松手就钉进格子 */
    document.addEventListener('dragover', e => {
      if (!cardDrag) return;
      if (e.target.closest('#widgets')) return;              /* 顶部那行：交给下面的行内换位 */
      if (!freeMode() || !overGrid(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      cardGhostShow(e, cardDrag);
    });
    document.addEventListener('drop', e => {
      if (!cardDrag) return;
      if (e.target.closest('#widgets')) return;
      const kind = cardDrag;
      if (!freeMode() || !overGrid(e)) { cardDrag = ''; killGhost(); return; }
      e.preventDefault();
      cardDrag = '';
      killGhost();
      const gr = $('#grid').getBoundingClientRect();
      /* 丢在图标区上方（卡片行、时钟那块）：从网格里取出来，回到顶部那行 */
      if (e.clientY < gr.top - 6) {
        if (state.set.widget.park && state.set.widget.park[kind]) {
          delete state.set.widget.park[kind];
          save(); renderWidgets(); renderGrid();
          toast('卡片已回到顶部');
        }
        return;
      }
      parkCard(kind, e.clientX, e.clientY);
    });
    $('#widgets').addEventListener('dragover', e => {
      if (!cardDrag) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      $$('.w-card', $('#widgets')).forEach(c => c.classList.remove('drop-l', 'drop-r'));
      const over = e.target.closest('[data-w]');
      if (!over || over.dataset.w === cardDrag) return;
      const r = over.getBoundingClientRect();
      over.classList.add(e.clientX > r.left + r.width / 2 ? 'drop-r' : 'drop-l');
    });
    $('#widgets').addEventListener('drop', e => {
      if (!cardDrag) return;
      e.preventDefault();
      const over = e.target.closest('[data-w]');
      const from = cardDrag;
      cardDrag = '';
      $$('.w-card', $('#widgets')).forEach(c => c.classList.remove('drop-l', 'drop-r', 'is-drag'));
      /* 从图标区拖回来：卡片回到顶部那行（顺序保持在原位） */
      if (state.set.widget.park && state.set.widget.park[from]) {
        delete state.set.widget.park[from];
        save(); renderWidgets(); renderGrid();
        toast('卡片已回到顶部');
        return;
      }
      if (!over || over.dataset.w === from) return;
      const r = over.getBoundingClientRect();
      const after = e.clientX > r.left + r.width / 2;
      const order = state.set.widget.order.slice().filter(k => k !== from);
      let at = order.indexOf(over.dataset.w);
      if (at < 0) at = order.length;
      order.splice(after ? at + 1 : at, 0, from);
      state.set.widget.order = order;
      save();
      renderWidgets();
      toast('卡片顺序已保存');
    });

    // 大时钟也能就地调：点一下（或右键）出面板，改字体、颜色、字号
    const clockEl = $('.clock');
    if (clockEl) {
      clockEl.title = '点击调整字体、颜色、字号';
      /* 贴时间数字本身的右边（不是整行容器的右边），别压在秒上 */
      const clockAnchor = () => {
        const t = $('#clockTime') || clockEl;
        try {
          const r = document.createRange();
          r.selectNodeContents(t);
          const b = r.getBoundingClientRect();
          if (b.width > 20) return b;
        } catch (err) { /* 取不到就退回元素框 */ }
        return t.getBoundingClientRect();
      };
      clockEl.addEventListener('contextmenu', e => {
        e.preventDefault();
        showOffCtx(clockAnchor(), 'clock', 28);
      });
      clockEl.addEventListener('click', e => {
        if (e.target.closest('a,button,input,select')) return;
        showOffCtx(clockAnchor(), 'clock', 28);
      });
    }
  }

  function calendarCardInner() {
    const d = new Date();
    const lu = lunarOf(d);
    const doy = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);
    const week = weekOfYear(d);
    // 年月做卡片顶部红条，日期居中
    return '<div class="cal-head">' + d.getFullYear() + '年' + (d.getMonth() + 1) + '月</div>' +
      '<div class="cal-body">' +
      '<div class="cal-day">' + d.getDate() + '</div>' +
      '<div class="cal-sub">第' + doy + '天 第' + week + '周</div>' +
      '<div class="cal-lunar">' + (lu ? lu.text : '') + ' 周' + WEEK_CN[d.getDay()] + '</div>' +
      '</div>';
  }

  function renderCalendarCard() {
    const card = $('#calCard');
    if (!card) return;
    card.innerHTML = calendarCardInner();
  }

  function weekOfYear(d) {
    const start = new Date(d.getFullYear(), 0, 1);
    const days = Math.floor((d - start) / 86400000);
    return Math.ceil((days + start.getDay() + 1) / 7);
  }

  function memoCardHTML() {
    const list = state.notes.slice().sort((a, b) => b.updated - a.updated);
    const rows = list.slice(0, 3).map(n => {
      const t = (n.text || '').split('\n')[0].trim();
      return '<div class="memo-item">' + esc(t || '（空）') + '</div>';
    }).join('') || '<div class="memo-empty">点开写点什么</div>';
    return '<button class="w-card memo" type="button" data-w="memo" draggable="true" data-span="' +
      (lookOf('memo').span || '1x1') + '">' +
      '<div class="memo-top">备忘录<span>' + list.length + ' 条</span></div>' +
      '<div class="memo-list">' + rows + '</div></button>';
  }

  /* 只换备忘录这一张卡：写东西时不用把天气/日历/下班全重建一遍 */
  function refreshMemoCard() {
    const old = $('.w-card.memo');
    if (!old) { renderWidgets(); return; }
    const box = document.createElement('div');
    box.innerHTML = memoCardHTML();
    old.replaceWith(box.firstElementChild);
  }

  let offCellsKey = '';
  function updateOffwork() {
    const t = $('#offTime');
    if (!t) return;
    const cfg = state.set.widget.offwork;
    const now = new Date();
    const day = now.getDay();
    const isWork = (cfg.days || []).map(Number).includes(day);

    const [sh, sm] = (cfg.workStart || '09:00').split(':').map(Number);
    const [eh, em] = (cfg.workEnd || '18:00').split(':').map(Number);
    const start = new Date(now); start.setHours(sh || 0, sm || 0, 0, 0);
    const end = new Date(now); end.setHours(eh || 0, em || 0, 0, 0);
    const span = end - start;
    const badRange = !(span > 0);                 /* 下班时间早于上班时间：当成已下班，别算出负数 */

    let diff = 0, over = false;
    if (!isWork) { over = true; }
    else if (badRange) { over = true; }
    else if (now < start) { diff = 0; }
    else if (now >= end) { over = true; }
    else diff = Math.floor((end - now) / 1000);

    if (over) {
      t.classList.add('is-over');
      t.textContent = isWork ? (badRange ? '时间设置有误' : '已下班，辛苦了') : '今天休息';
    } else {
      t.classList.remove('is-over');
      const h = Math.floor(diff / 3600), m = Math.floor((diff % 3600) / 60), s = diff % 60;
      t.textContent = pad(h) + ':' + pad(m) + ':' + pad(s);
    }

    /* 下面四格按天变化，不用每秒重建 */
    const payday = Math.max(1, Math.min(28, Number(cfg.payday) || 15));
    const key = [day, now.getHours() * 60 + now.getMinutes(), payday, cfg.salary, cfg.hname, cfg.hdate,
      isWork ? 1 : 0, over ? 1 : 0].join('|');
    if (key === offCellsKey) return;
    offCellsKey = key;

    const cells = [];
    let pd = new Date(now.getFullYear(), now.getMonth(), payday);
    if (pd < new Date(now.getFullYear(), now.getMonth(), now.getDate())) pd = new Date(now.getFullYear(), now.getMonth() + 1, payday);
    cells.push({ k: '发薪', v: daysBetween(now, pd) + '天' });

    const fri = (5 - day + 7) % 7;
    cells.push({ k: '周五', v: fri + '天' });

    if (cfg.hdate) {
      const hd = new Date(cfg.hdate + 'T00:00:00');
      const left = Math.ceil((hd - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
      cells.push({ k: (cfg.hname || '节假日'), v: left >= 0 ? left + '天' : '已过' });
    }

    let earned = 0;
    if (isWork && !badRange && now > start) {
      const salary = Number(cfg.salary) || 0;
      const daily = salary / 21.75;
      const p = Math.min(1, (now - start) / span);
      earned = Math.round(daily * p);
    }
    cells.push({ k: '今天赚了', v: earned.toLocaleString('zh-CN') + ' ¥' });

    const box = $('#offCells');
    if (box) box.innerHTML = cells.map(c => '<span class="off-cell"><b>' + esc(c.v) + '</b>' + esc(c.k) + '</span>').join('');
  }

  function daysBetween(a, b) {
    const d1 = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    const d2 = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.max(0, Math.round((d2 - d1) / 86400000));
  }

  /* 天气请求 */
  // 常用城市坐标：Open-Meteo 的地名检索对中文城市不稳（搜「珠海」会命中山东同名村），先查内置表
  const CITY_DB = {
    '珠海': [22.271, 113.577], '北京': [39.904, 116.407], '上海': [31.230, 121.474],
    '广州': [23.129, 113.264], '深圳': [22.543, 114.058], '杭州': [30.274, 120.155],
    '南京': [32.060, 118.796], '苏州': [31.299, 120.585], '成都': [30.573, 104.067],
    '武汉': [30.593, 114.305], '西安': [34.341, 108.940], '重庆': [29.563, 106.551],
    '天津': [39.085, 117.200], '长沙': [28.228, 112.939], '郑州': [34.746, 113.625],
    '青岛': [36.067, 120.383], '济南': [36.651, 117.120], '合肥': [31.821, 117.227],
    '福州': [26.074, 119.297], '厦门': [24.480, 118.089], '南昌': [28.682, 115.858],
    '昆明': [25.038, 102.718], '贵阳': [26.647, 106.630], '南宁': [22.817, 108.367],
    '海口': [20.044, 110.199], '三亚': [18.253, 109.512], '太原': [37.870, 112.549],
    '石家庄': [38.042, 114.515], '沈阳': [41.805, 123.431], '大连': [38.914, 121.615],
    '长春': [43.817, 125.324], '哈尔滨': [45.803, 126.535], '兰州': [36.061, 103.834],
    '西宁': [36.617, 101.778], '银川': [38.487, 106.231], '乌鲁木齐': [43.826, 87.617],
    '呼和浩特': [40.842, 111.750], '拉萨': [29.652, 91.172], '香港': [22.319, 114.169],
    '澳门': [22.199, 113.544], '台北': [25.033, 121.565], '东莞': [23.021, 113.752],
    '佛山': [23.022, 113.122], '中山': [22.517, 113.393], '惠州': [23.111, 114.416],
    '江门': [22.578, 113.081], '汕头': [23.354, 116.682], '温州': [27.994, 120.699],
    '宁波': [29.868, 121.544], '无锡': [31.491, 120.312], '常州': [31.811, 119.974],
    '徐州': [34.205, 117.284], '烟台': [37.464, 121.448], '潍坊': [36.706, 119.162]
  };

  function builtinCity(city) {
    const key = String(city || '').replace(/市$/, '').trim();
    const v = CITY_DB[key];
    return v ? { latitude: v[0], longitude: v[1], name: key } : null;
  }

  async function loadWeather(force) {
    if (weatherBusy) return;
    if (!force && weatherData && Date.now() - weatherAt < 10 * 60 * 1000) { paintWeather(); return; }
    weatherBusy = true;
    const city = state.set.widget.weather.city || '珠海';
    try {
      let hit = builtinCity(city);
      if (!hit) {
        const g = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=10&language=zh&format=json&name=' + encodeURIComponent(city)).then(r => r.json());
        const all = (g && g.results) || [];
        const cn = all.filter(x => x.country_code === 'CN' || /中国/.test(x.country || ''));
        const pool = (cn.length ? cn : all).slice().sort((a, b) => (b.population || 0) - (a.population || 0));
        hit = pool[0];
      }
      if (!hit) throw new Error('city');
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + hit.latitude + '&longitude=' + hit.longitude +
        '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max' +
        '&timezone=auto&forecast_days=8';
      const w = await fetch(url).then(r => r.json());
      weatherData = {
        city: hit.name || city,
        cur: w.current,
        daily: w.daily
      };
      weatherAt = Date.now();
      paintWeather();
    } catch (e) {
      paintWeather(true);
    } finally {
      weatherBusy = false;
    }
  }

  function paintWeather(failed) {
    const cond = $('#wCond');
    if (!cond) return;
    if (!weatherData) {
      if (failed) cond.textContent = '天气获取失败';
      return;
    }
    const d = weatherData.daily;
    const c = weatherData.cur;
    cond.textContent = wmoText(c.weather_code);
    $('#wTemp').textContent = Math.round(c.temperature_2m);
    $('#wRange').textContent = '最低 ' + Math.round(d.temperature_2m_min[0]) + '° 最高 ' + Math.round(d.temperature_2m_max[0]) + '°';
    const days = [];
    /* 一整星期：明天起连排 7 天，别只画到周四 */
    for (let i = 1; i <= 7; i++) {
      if (!d.time[i]) break;
      const dt = new Date(d.time[i] + 'T00:00:00');
      const label = i === 1 ? '明天' : '周' + WEEK_CN[dt.getDay()];
      days.push('<span class="w-day" title="' + wmoText(d.weather_code[i]) + ' ' + Math.round(d.temperature_2m_max[i]) + '°/' + Math.round(d.temperature_2m_min[i]) + '°">' + label + '<i>' + wmoIcon(d.weather_code[i]) + '</i>' +
        '<b>' + Math.round(d.temperature_2m_max[i]) + '°</b></span>');
    }
    $('#wDays').innerHTML = days.join('');
  }

  /* 小组件弹窗 */
  function openWidgetModal(type) {
    if (type === 'weather') return modalWeather();
    if (type === 'calendar') return modalCalendar();
    if (type === 'memo') return modalMemo();
    if (type === 'offwork') return modalOffwork();
  }

  function modalWeather() {
    if (!weatherData) { loadWeather(true); }
    const body = () => {
      if (!weatherData) return '<p class="pane-note">天气加载中…</p>';
      const d = weatherData.daily, c = weatherData.cur;
      const days = d.time.map((t, i) => {
        const dt = new Date(t + 'T00:00:00');
        const label = i === 0 ? '今天' : '周' + WEEK_CN[dt.getDay()];
        return '<div class="wx-day' + (i === 0 ? ' is-today' : '') + '">' +
          '<b>' + label + '</b><div class="wx-r">' + t.slice(5) + '</div>' +
          '<div class="wx-t">' + wmoText(d.weather_code[i]) + '</div>' +
          '<div class="wx-r">' + Math.round(d.temperature_2m_min[i]) + '° / ' + Math.round(d.temperature_2m_max[i]) + '°</div>' +
          '<div class="wx-w">风 ' + Math.round(d.wind_speed_10m_max[i]) + ' km/h</div></div>';
      }).join('');
      return '<div class="wx-week">' + days + '</div>' +
        '<div class="wx-meta">' +
        '<span class="wx-chip">当前 ' + Math.round(c.temperature_2m) + '°</span>' +
        '<span class="wx-chip">' + wmoText(c.weather_code) + '</span>' +
        '<span class="wx-chip">湿度 ' + c.relative_humidity_2m + '%</span>' +
        '<span class="wx-chip">风速 ' + Math.round(c.wind_speed_10m) + ' km/h</span>' +
        '<span class="wx-chip">' + esc(weatherData.city) + '</span></div>' +
        '<div class="wx-src">数据来源 Open-Meteo</div>';
    };
    $('#modal').innerHTML = '<div class="m-head"><span class="m-title">' + esc(state.set.widget.weather.city) + ' · 7 日天气</span>' +
      '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="m-body" id="wxBody">' + body() + '</div>';
    showModal();
    const t = setInterval(() => { const b = $('#wxBody'); if (!b) { clearInterval(t); return; } b.innerHTML = body(); }, 1200);
    loadWeather(true).then(() => { const b = $('#wxBody'); if (b) b.innerHTML = body(); });
  }

  let calView = null;
  let calSel = null;                       // 选中的那一天（Date）
  function modalCalendar() {
    const now = new Date();
    calView = { y: now.getFullYear(), m: now.getMonth() };
    calSel = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const cnYear = y => String(y).split('').map(c => CN_DIGIT[+c]).join('');

    /* 右侧详情：照联想新标签的黄历排法 */
    const sideHTML = () => {
      const d = calSel;
      const lu = lunarOf(d);
      const gz = ganZhiDay(d);
      const gzY = ganZhiYear(d.getFullYear());
      const term = termAt(d);
      const fest = festOf(d, lu);
      const mz = monthZhiOf(d);
      const jcIdx = ((gz.zhi ? ZHI.indexOf(gz.zhi) : 0) - mz + 12) % 12;
      const shen = shenOf(ganZhiDay(d).gan);
      const dayNum = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
      const sx = SX[((d.getFullYear() - 4) % 12 + 12) % 12];
      const tag = (k, v, cls) => v ? '<span class="cl-tag ' + (cls || '') + '"><i>' + k + '</i>' + esc(v) + '</span>' : '';
      return '<div class="cl-sel-date">' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
          ' 周' + WEEK_CN[d.getDay()] + '</div>' +
        '<div class="cl-big">' + d.getDate() + '</div>' +
        '<div class="cl-lunar">' + (lu ? cnYear(d.getFullYear()) + '年' + lu.month + lu.dayText : '') + '</div>' +
        '<div class="cl-gz">' + gzY + sx + '年</div>' +
        '<div class="cl-wk">本年第' + weekOfYear(d) + '周 · 第' + dayNum + '天</div>' +
        '<div class="cl-tags">' + tag('生肖', sx) + tag('星座', zodiacOf(d)) + tag('节日', term || fest, 'is-red') + '</div>' +
        '<div class="cl-yj"><span class="yj-b is-yi">宜</span><span class="yj-t">' + JIANCHU_YI[jcIdx] + '</span></div>' +
        '<div class="cl-yj"><span class="yj-b is-ji">忌</span><span class="yj-t">' + JIANCHU_JI[jcIdx] + '</span></div>' +
        '<div class="cl-tags cl-tags-2">' + tag('月相', lu ? moonPhase(lu.dayNum) : '') + tag('物候', houOf(d)) + '</div>' +
        '<div class="cl-shen">' +
          '<div>喜神方位：' + shen.xi + '</div><div>阳贵神：' + shen.yang + '</div>' +
          '<div>阴贵神：' + shen.yin + '</div><div>福神：' + shen.fu + '</div><div>财神：' + shen.cai + '</div>' +
        '</div>';
    };

    const body = () => {
      const first = new Date(calView.y, calView.m, 1);
      const startDow = Number(state.set.widget.calendar.weekStart) === 0 ? first.getDay() : (first.getDay() + 6) % 7;
      const daysInMonth = new Date(calView.y, calView.m + 1, 0).getDate();
      const prevDays = new Date(calView.y, calView.m, 0).getDate();
      const cells = [];
      const total = Math.ceil((startDow + daysInMonth) / 7) * 7;
      for (let i = 0; i < total; i++) {
        let dd, out = false;
        if (i < startDow) { dd = new Date(calView.y, calView.m - 1, prevDays - startDow + i + 1); out = true; }
        else if (i >= startDow + daysInMonth) { dd = new Date(calView.y, calView.m + 1, i - startDow - daysInMonth + 1); out = true; }
        else dd = new Date(calView.y, calView.m, i - startDow + 1);
        const lu = lunarOf(dd);
        const term = termAt(dd);
        const fest = festOf(dd, lu);
        const isToday = dd.toDateString() === now.toDateString();
        const isSel = calSel && dd.toDateString() === calSel.toDateString();
        const dow = dd.getDay();
        const sub2 = term || fest;
        cells.push('<button class="cl-cell' + (out ? ' out' : '') + (isToday ? ' today' : '') +
          (isSel ? ' is-sel' : '') + ((dow === 0 || dow === 6) ? ' weekend' : '') +
          '" type="button" data-day="' + dd.getFullYear() + '-' + (dd.getMonth() + 1) + '-' + dd.getDate() + '">' +
          '<b>' + pad(dd.getDate()) + '</b>' +
          (lu ? '<span class="cl-l1">' + (lu.dayNum === 1 ? lu.month : lu.dayText) + '</span>' : '') +
          (sub2 ? '<span class="cl-l2">' + sub2 + '</span>' : '') +
          '</button>');
      }
      const weekHead = (Number(state.set.widget.calendar.weekStart) === 0 ? ['日', '一', '二', '三', '四', '五', '六'] : ['一', '二', '三', '四', '五', '六', '日'])
        .map(w => '<span>' + w + '</span>').join('');

      const yOpts = [];
      for (let y = calView.y - 5; y <= calView.y + 6; y++) yOpts.push('<option value="' + y + '"' + (y === calView.y ? ' selected' : '') + '>' + y + '</option>');
      const mOpts = [];
      for (let m = 1; m <= 12; m++) mOpts.push('<option value="' + m + '"' + (m === calView.m + 1 ? ' selected' : '') + '>' + m + '</option>');
      return '<div class="cal2">' +
        '<div class="cal2-l">' +
          '<div class="cal2-bar">' +
            '<select class="cal2-sel" id="calY">' + yOpts.join('') + '</select>' +
            '<select class="cal2-sel" id="calM">' + mOpts.join('') + '</select>' +
            '<button class="cal-nav-btn" data-cal="-1" type="button"><svg viewBox="0 0 24 24"><path d="M14.5 6.5l-5 5.5 5 5.5"/></svg></button>' +
            '<button class="cal-nav-btn" data-cal="1" type="button"><svg viewBox="0 0 24 24"><path d="M9.5 6.5l5 5.5-5 5.5"/></svg></button>' +
            '<button class="cal2-today" data-cal-today="1" type="button">今天</button>' +
          '</div>' +
          '<div class="cl-week">' + weekHead + '</div>' +
          '<div class="cl-grid">' + cells.join('') + '</div>' +
        '</div>' +
        '<div class="cal2-r" id="calSide">' + sideHTML() + '</div>' +
        '</div>';
    };

    $('#modal').innerHTML = '<div class="m-head"><span class="m-title">日历 · 黄历</span>' +
      '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="m-body" id="calBody">' + body() + '</div>';
    $('#modal').classList.add('w-lg');
    showModal();

    const redraw = () => { $('#calBody').innerHTML = body(); };

    modalOn('click', e => {
      const nav = e.target.closest('[data-cal]');
      if (nav) {
        calView.m += Number(nav.dataset.cal);
        if (calView.m < 0) { calView.m = 11; calView.y--; }
        if (calView.m > 11) { calView.m = 0; calView.y++; }
        redraw();
        return;
      }
      if (e.target.closest('[data-cal-today]')) {
        calView = { y: now.getFullYear(), m: now.getMonth() };
        calSel = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        redraw();
        return;
      }
      const cell = e.target.closest('[data-day]');
      if (cell) {
        const p = cell.dataset.day.split('-').map(Number);
        calSel = new Date(p[0], p[1] - 1, p[2]);
        $$('.cl-cell', $('#calBody')).forEach(c => c.classList.toggle('is-sel', c === cell));
        $('#calSide').innerHTML = sideHTML();
      }
    });
    modalOn('change', e => {
      if (e.target.id === 'calY') { calView.y = Number(e.target.value); redraw(); }
      if (e.target.id === 'calM') { calView.m = Number(e.target.value) - 1; redraw(); }
    });
  }

  let memoSel = null;
  function modalMemo() {
    const list = state.notes.slice().sort((a, b) => b.updated - a.updated);
    if (!list.length) {
      state.notes.push({ id: uid(), text: '', created: Date.now(), updated: Date.now() });
    }
    memoSel = (state.notes.slice().sort((a, b) => b.updated - a.updated)[0] || {}).id;

    const draw = () => {
      const notes = state.notes.slice().sort((a, b) => b.updated - a.updated);
      const cur = state.notes.find(n => n.id === memoSel) || notes[0];
      if (!cur) return;
      memoSel = cur.id;
      const title = (cur.text || '').split('\n')[0].trim() || '新备忘录';
      $('#modal').innerHTML =
        '<div class="m-head"><span class="m-title">备忘录</span>' +
        '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
        '<div class="m-body memo-wrap"><div class="memo-side">' +
        '<button class="memo-new" id="memoNew" type="button">＋ 新建</button>' +
        '<div class="memo-items">' + notes.map(n => {
          const t = (n.text || '').split('\n')[0].trim() || '新备忘录';
          return '<button class="memo-row' + (n.id === memoSel ? ' is-on' : '') + '" data-note="' + n.id + '" type="button">' +
            esc(t.slice(0, 16)) + '<i>' + fmtTime(n.updated) + '</i></button>';
        }).join('') + '</div></div>' +
        '<div class="memo-edit"><textarea id="memoText" placeholder="写点什么，自动保存…">' + esc(cur.text || '') + '</textarea>' +
        '<div class="memo-meta"><span>最后编辑 ' + fmtTime(cur.updated) + '</span><button class="btn danger" id="memoDel" type="button">删除这条</button></div>' +
        '</div></div>';
    };
    draw();
    showModal();

    modalOn('click', e => {
      const n = e.target.closest('[data-note]');
      if (n) { memoSel = n.dataset.note; draw(); return; }
      if (e.target.closest('#memoNew')) {
        const note = { id: uid(), text: '', created: Date.now(), updated: Date.now() };
        state.notes.push(note); memoSel = note.id; save(); draw(); refreshMemoCard(); return;
      }
      if (e.target.closest('#memoDel')) {
        state.notes = state.notes.filter(x => x.id !== memoSel);
        if (!state.notes.length) state.notes.push({ id: uid(), text: '', created: Date.now(), updated: Date.now() });
        memoSel = state.notes[0].id;
        save(); draw(); refreshMemoCard(); toast('已删除'); return;
      }
    });
    modalOn('input', e => {
      if (e.target.id !== 'memoText') return;
      const cur = state.notes.find(n => n.id === memoSel);
      if (!cur) return;
      cur.text = e.target.value;
      cur.updated = Date.now();
      save();
      const row = $('.memo-row.is-on i');
      if (row) row.textContent = fmtTime(cur.updated);
      refreshMemoCard();
    });
  }

  const fmtTime = ts => {
    const d = new Date(ts);
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };

  function modalOffwork() {
    const c = state.set.widget.offwork;
    const days = [1, 2, 3, 4, 5, 6, 0];
    const labels = { 1: '周一', 2: '周二', 3: '周三', 4: '周四', 5: '周五', 6: '周六', 0: '周日' };
    $('#modal').innerHTML =
      '<div class="m-head"><span class="m-title">下班倒计时</span>' +
      '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="m-body">' +
      '<div class="off-grid">' +
      '<label class="off-field">上班时间<input type="time" id="oStart" value="' + c.workStart + '"></label>' +
      '<label class="off-field">下班时间<input type="time" id="oEnd" value="' + c.workEnd + '"></label>' +
      '<label class="off-field">发薪日<input type="number" id="oPay" min="1" max="28" value="' + c.payday + '"></label>' +
      '<label class="off-field">月薪<input type="number" id="oSalary" min="0" step="500" value="' + c.salary + '"></label>' +
      '<label class="off-field">节假日名称<input type="text" id="oHName" value="' + esc(c.hname) + '"></label>' +
      '<label class="off-field">节假日日期<input type="date" id="oHDate" value="' + c.hdate + '"></label>' +
      '</div>' +
      '<div style="margin:16px 0 8px;font-size:12px;color:var(--txt-2)">工作日</div>' +
      '<div class="chips" id="oDays">' + days.map(d =>
        '<button class="chip' + ((c.days || []).map(Number).includes(d) ? ' is-on' : '') + '" data-day="' + d + '" type="button">' + labels[d] + '</button>'
      ).join('') + '</div>' +
      '</div>' +
      '<div class="m-foot"><button class="btn" data-close="1" type="button">取消</button>' +
      '<button class="btn primary" id="oSave" type="button">完成</button></div>';
    showModal();

    const picked = new Set((c.days || []).map(Number));
    modalOn('click', e => {
      const b = e.target.closest('[data-day]');
      if (!b) return;
      const d = Number(b.dataset.day);
      if (picked.has(d)) { picked.delete(d); b.classList.remove('is-on'); }
      else { picked.add(d); b.classList.add('is-on'); }
    });

    $('#oSave').addEventListener('click', () => {
      const patch = {
        workStart: $('#oStart').value || '09:00',
        workEnd: $('#oEnd').value || '18:00',
        payday: Number($('#oPay').value) || 15,
        salary: Number($('#oSalary').value) || 0,
        hname: $('#oHName').value.trim() || '节假日',
        hdate: $('#oHDate').value || c.hdate,
        days: Array.from(picked)
      };
      Object.assign(state.set.widget.offwork, patch);
      save(); closeModal(); renderWidgets(); reflect(); toast('已保存');
    });
  }

  /* ---- 小组件卡片：右键直接调外观（字体 / 文字色 / 时间色 / 字号 / 背景色 / 圆角） ---- */
  let offCtxEl = null;
  let offCtxKind = 'offwork';
  const OFF_LABELS = { system: '系统', sans: '黑体', serif: '宋体', mono: '等宽', round: '圆体' };
  const WLOOK_BASE = { custom: false, font: 'system', fg: '', num: '', numSize: 0, bg: '', radius: null, alpha: 1, w: 0, h: 0 };
  const CLOCK_LABELS = { system: '系统', harmony: 'HarmonyOS', serif: '衬线', mono: '等宽' };
  /* base = 卡片默认宽度（老版本的不等宽口径），hBase = 默认高度；右键面板里可以自由调 */
  const WLOOK_META = {
    offwork: { name: '下班卡片外观', num: '时间颜色', size: '时间字号', min: 22, max: 54, def: 34, more: '时间与工作日…', base: 262, hBase: 164 },
    weather: { name: '天气卡片外观', num: '温度颜色', size: '温度字号', min: 22, max: 64, def: 34, more: '城市与天气…', base: 252, hBase: 164 },
    calendar: { name: '日历卡片外观', num: '日期颜色', size: '日期字号', min: 24, max: 56, def: 44, more: '日历设置…', base: 164, hBase: 164 },
    memo: { name: '备忘录卡片外观', more: '备忘录设置…', base: 196, hBase: 164 },
    clock: { name: '时间外观', num: '', size: '字号', min: 40, max: 120, def: 70, more: '更多时间设置…', noRadius: true, noAlpha: true, noSize: true, fonts: CLOCK_LABELS }
  };

  /* 每张卡的外观都存在自己的配置里；下班卡沿用最早那套扁平字段，老数据不用迁移 */
  function lookOf(kind) {
    if (kind === 'offwork') {
      const o = state.set.widget.offwork;
      return { custom: !!o.custom, font: o.font || 'system', fg: o.fg || '', num: o.num || '',
        numSize: o.numSize || 0, bg: o.bg || '', radius: (o.radius == null ? null : o.radius),
        alpha: (o.alpha == null ? 1 : o.alpha), w: (o.w || 262), h: (o.h || 164) };
    }
    if (kind === 'clock') {
      const c = state.set.clock;
      return Object.assign({}, WLOOK_BASE, { custom: !!c.fg, font: c.font || 'system', fg: c.fg || '', numSize: c.size || WLOOK_META.clock.def });
    }
    const l = (state.set.widget[kind] && state.set.widget[kind].look) || {};
    return Object.assign({}, WLOOK_BASE, l);
  }

  function lookSet(patch) {
    const kind = offCtxKind;
    if (kind === 'offwork') {
      const o = state.set.widget.offwork;
      Object.assign(o, patch);
      /* 只改尺寸/布局不算改外观，别把整张卡标成「自定义」 */
      if (!('custom' in patch) && !('span' in patch) && !('w' in patch) && !('h' in patch)) o.custom = true;
      document.documentElement.dataset.offCustom = o.custom ? '1' : '0';
      save(); apply();
    } else if (kind === 'clock') {
      const c = state.set.clock;
      if (patch.custom === false) { c.fg = ''; c.color = 'auto'; }
      else {
        if (patch.font) c.font = patch.font;
        if (patch.fg) c.fg = patch.fg;
        if (patch.numSize) c.size = patch.numSize;
      }
      save(); apply(); reflect();
    } else {
      const w = state.set.widget[kind];
      if (!w.look) w.look = Object.assign({}, WLOOK_BASE);
      Object.assign(w.look, patch);
      if (!('custom' in patch) && !('span' in patch) && !('w' in patch) && !('h' in patch)) w.look.custom = true;
      save(); applyLooks();
    }
    offCtxSync();
  }

  /* 只换了背景色没换文字色时，按背景明暗自动配一个能看清的字色，免得白字糊在浅底上 */
  function contrastOn(hex) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return '';
    let s = m[1];
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1b2430' : '#ffffff';
  }

  /* #rrggbb → "r,g,b"（拼 rgba() 用） */
  function rgbStr(hex) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return '';
    let s = m[1];
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)).join(',');
  }
  /* 主题自带的卡片底色：只调透明度、不改颜色时，用它的 RGB 还原同一层底色 */
  function themeCardRgb() {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--card') || '';
    const m = /rgba?\(([^)]+)\)/.exec(v);
    if (m) {
      const p = m[1].split(',').map(x => x.trim());
      if (p.length >= 3) return p.slice(0, 3).join(',');
    }
    return '255,255,255';
  }
  /* 透明度 1 → 用原色（不碰 alpha）；<1 → 换成同色半透明，壁纸能透上来 */
  function bgWithAlpha(hex, alpha) {
    const a = (alpha == null ? 1 : Number(alpha));
    const rgb = rgbStr(hex) || themeCardRgb();
    if (a >= 1) return hex || ('rgba(' + rgb + ',1)');
    return 'rgba(' + rgb + ',' + a.toFixed(2) + ')';
  }

  /* 卡片是重建出来的，所以外观要单独往 DOM 上刷一遍内联变量：改色不用重建卡片 */
  function applyLooks() {
    ['weather', 'calendar', 'memo'].forEach(kind => {
      const card = $('.w-card[data-w="' + kind + '"]');
      if (!card) return;
      const l = lookOf(kind);
      const st = card.style;
      ['--w-bg', '--w-fg', '--w-num', '--w-size', '--w-radius', '--w-alpha', '--w-w', '--w-base', '--w-h'].forEach(v => st.removeProperty(v));
      st.background = ''; st.color = ''; st.borderRadius = ''; st.fontFamily = '';
      card.classList.remove('has-alpha');
      card.classList.toggle('has-look', !!l.custom);
      /* 尺寸跟着卡片走，跟「跟随主题」无关：宽按比例铺开（拖过就固定）、高各自设 */
      const meta = WLOOK_META[kind] || {};
      const baseW = meta.base || 210;
      const fixedW = l.w && Math.abs(l.w - baseW) > 1;
      st.setProperty('--w-base', baseW + 'px');
      if (fixedW) st.setProperty('--w-w', l.w + 'px');
      card.classList.toggle('is-fixed', !!fixedW);
      st.setProperty('--w-h', (l.h || meta.hBase || 164) + 'px');
      if (!l.custom) return;
      const alpha = (l.alpha == null ? 1 : Number(l.alpha));
      if (kind === 'weather') {
        /* 有自定义底色就不玩照片那层，直接铺 rgba；没底色才让照片自己变淡 */
        if (l.bg) {
          st.background = bgWithAlpha(l.bg, alpha);
        } else if (alpha < 1) {
          card.classList.add('has-alpha');
          st.setProperty('--w-alpha', alpha);
        }
      } else if (l.bg || alpha < 1) {
        st.background = bgWithAlpha(l.bg, alpha);
      }
      const fg = l.fg || (l.bg ? contrastOn(l.bg) : '');
      if (fg) st.color = fg;
      if (l.num) st.setProperty('--w-num', l.num);
      if (l.numSize) st.setProperty('--w-size', l.numSize + 'px');
      if (l.radius != null) st.borderRadius = l.radius + 'px';
      st.fontFamily = OFF_FONTS[l.font] || '';
    });
    applyOffSize();
  }

  function hideOffCtx() { if (offCtxEl) offCtxEl.hidden = true; }

  function offCtxSync() {
    if (!offCtxEl) return;
    const l = lookOf(offCtxKind);
    const meta = WLOOK_META[offCtxKind] || WLOOK_META.offwork;
    const fs = $('[data-off-fontsel]', offCtxEl);
    if (fs) fs.value = l.font || 'system';
    ['fg', 'num', 'bg'].forEach(k => {
      const v = String(l[k] || '').toLowerCase();
      $$('[data-ck="' + k + '"]', offCtxEl).forEach(b => b.classList.toggle('is-on', String(b.dataset.cv || '').toLowerCase() === v));
    });
    const sz = $('[data-off-size]', offCtxEl), szv = $('[data-off-size-v]', offCtxEl);
    if (sz) sz.value = l.numSize || meta.def;
    if (szv) szv.textContent = (l.numSize || meta.def) + 'px';
    const rd = $('[data-off-radius]', offCtxEl), rdv = $('[data-off-radius-v]', offCtxEl);
    if (rd) rd.value = (l.radius == null ? 18 : l.radius);
    if (rdv) rdv.textContent = (l.radius == null ? 18 : l.radius) + 'px';
    const th = $('[data-off-theme]', offCtxEl);
    if (th) th.classList.toggle('is-on', !l.custom);
    const al = $('[data-off-alpha]', offCtxEl), alv = $('[data-off-alpha-v]', offCtxEl);
    if (al) al.value = Math.round((l.alpha == null ? 1 : l.alpha) * 100);
    if (alv) alv.textContent = Math.round((l.alpha == null ? 1 : l.alpha) * 100) + '%';
    const wEl = $('[data-off-w]', offCtxEl), wv = $('[data-off-w-v]', offCtxEl);
    const baseW = meta.base || 210;
    const wVal = (l.w && Math.abs(l.w - baseW) > 1) ? l.w : baseW;
    if (wEl) wEl.value = wVal;
    if (wv) wv.textContent = wVal + 'px';
    const hEl = $('[data-off-h]', offCtxEl), hv = $('[data-off-h-v]', offCtxEl);
    const hVal = l.h || meta.hBase || 164;
    if (hEl) hEl.value = hVal;
    if (hv) hv.textContent = hVal + 'px';
    /* 布局 pills：卡片还在顶部那行时按宽高反推几倍；已经拖进图标区时直接读它的占格 */
    if (!meta.noSize) {
      const pk = state.set.widget.park && state.set.widget.park[offCtxKind];
      let cur = '';
      if (pk && pk.w && pk.h) {
        cur = Number(pk.w) + 'x' + Number(pk.h);
      } else {
        const hb = meta.hBase || 164, gg = 14;
        const mw = Math.max(1, Math.round((wVal + gg) / (baseW + gg)));
        const mh = Math.max(1, Math.round((hVal + gg) / (hb + gg)));
        const near = (a, b) => Math.abs(a - b) <= 2;
        if (near(wVal, baseW * mw + gg * (mw - 1)) && near(hVal, hb * mh + gg * (mh - 1))) cur = mw + 'x' + mh;
      }
      $$('[data-off-span]', offCtxEl).forEach(b => b.classList.toggle('is-on', b.dataset.offSpan === cur));
    }
  }

  function buildOffCtx() {
    const meta = WLOOK_META[offCtxKind] || WLOOK_META.offwork;
    const hasNum = !!meta.num;
    const hasRadius = !meta.noRadius;
    const fontLabels = meta.fonts || OFF_LABELS;
    const el = document.createElement('div');
    el.id = 'offCtx';
    el.className = 'ctx off-ctx';
    el.hidden = true;
    const dots = key => ICO_COLORS.map(c =>
      '<button type="button" class="bg-dot" data-ck="' + key + '" data-cv="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"></button>'
    ).join('') + '<label class="dot-custom" title="自定义颜色"><input type="color" class="color-in" data-ckc="' + key + '" value="#ffffff"></label>';
    el.innerHTML =
      '<div class="oct-t">' + meta.name + '</div>' +
      '<div class="oct-row"><span>字体</span><select class="oct-sel" data-off-fontsel>' +
        Object.keys(fontLabels).map(k => '<option value="' + k + '">' + fontLabels[k] + '</option>').join('') +
      '</select></div>' +
      '<div class="oct-row oct-col"><span>文字颜色</span><div class="bg-pick">' + dots('fg') + '</div></div>' +
      (hasNum ? '<div class="oct-row oct-col"><span>' + meta.num + '</span><div class="bg-pick">' + dots('num') + '</div></div>' : '') +
      (hasRadius ? '<div class="oct-row oct-col"><span>背景色</span><div class="bg-pick">' + dots('bg') + '</div></div>' : '') +
      (meta.size ? '<div class="oct-row"><span>' + meta.size + '</span><input type="range" min="' + meta.min + '" max="' + meta.max + '" step="' + (meta.step || 1) + '" data-off-size><b data-off-size-v></b></div>' : '') +
      (hasRadius ? '<div class="oct-row"><span>圆角</span><input type="range" min="0" max="30" step="1" data-off-radius><b data-off-radius-v></b></div>' : '') +
      (meta.noAlpha ? '' : '<div class="oct-row"><span>透明度</span><input type="range" min="0" max="100" step="1" data-off-alpha><b data-off-alpha-v></b></div>') +
      (meta.noSize ? '' :
        '<div class="oct-row oct-col"><span>布局</span><div class="span-pick">' +
          [['1x1', '1×1'], ['2x1', '2×1'], ['1x2', '1×2'], ['2x2', '2×2'], ['4x2', '4×2']].map(p =>
            '<button type="button" class="span-btn" data-off-span="' + p[0] + '">' + p[1] + '</button>').join('') +
        '</div></div>' +
        '<div class="oct-row"><span class="oct-w">宽度</span><input type="range" min="140" max="520" step="4" data-off-w><b data-off-w-v></b></div>' +
        '<div class="oct-row"><span class="oct-w">高度</span><input type="range" min="110" max="420" step="4" data-off-h><b data-off-h-v></b></div>' +
        '<div class="oct-hint">拖进图标区后，这几个按钮改的是「占几格」，1×1 = 一个图标格</div>') +
      '<div class="oct-foot"><button type="button" data-off-theme>跟随主题</button><button type="button" data-off-more>' + meta.more + '</button></div>';

    el.addEventListener('click', e => {
      const d = e.target.closest('[data-cv]');
      if (d) { const o = {}; o[d.dataset.ck] = d.dataset.cv; lookSet(o); return; }
      const sb = e.target.closest('[data-off-span]');
      if (sb) {                              /* 卡片占格 */
        const v = String(sb.dataset.offSpan || '1x1').split('x');
        const mw = Math.max(1, Number(v[0]) || 1), mh = Math.max(1, Number(v[1]) || 1);
        const pk = state.set.widget.park && state.set.widget.park[offCtxKind];
        if (pk) {                            /* 已经在图标区：这里改的是「占几格」，1×1 = 一个图标格 */
          pk.w = mw;
          pk.h = mh;
          save();
          renderGrid();
          offCtxSync();
          return;
        }
        /* 还在顶部那行：按原始宽高成倍放大，间隙按 14 补 */
        const mm = WLOOK_META[offCtxKind] || WLOOK_META.offwork;
        const base = mm.base || 210, hb = mm.hBase || 164, gg = 14;
        lookSet({ span: mw + 'x' + mh, w: base * mw + gg * (mw - 1), h: hb * mh + gg * (mh - 1) });
        return;
      }
      if (e.target.closest('[data-off-theme]')) { lookSet({ custom: false }); return; }
      if (e.target.closest('[data-off-more]')) {
        hideOffCtx();
        if (offCtxKind === 'offwork') { modalOffwork(); return; }
        openPanel('widget');
        return;
      }
    });
    el.addEventListener('change', e => {
      if (e.target.hasAttribute('data-off-fontsel')) lookSet({ font: e.target.value });
    });
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.ckc) { const o = {}; o[t.dataset.ckc] = t.value; lookSet(o); return; }
      if (t.hasAttribute('data-off-size')) { lookSet({ numSize: Number(t.value) }); return; }
      if (t.hasAttribute('data-off-radius')) { lookSet({ radius: Number(t.value) }); return; }
      if (t.hasAttribute('data-off-w')) { lookSet({ w: Number(t.value) }); return; }
      if (t.hasAttribute('data-off-h')) { lookSet({ h: Number(t.value) }); return; }
      if (t.hasAttribute('data-off-alpha')) { lookSet({ alpha: Number(t.value) / 100 }); return; }
    });
    document.body.appendChild(el);
    offCtxEl = el;
  }

  function showOffCtx(rect, kind, gap) {
    kind = WLOOK_META[kind] ? kind : 'offwork';
    const g = gap == null ? 10 : gap;
    if (offCtxEl && offCtxKind !== kind) { offCtxEl.remove(); offCtxEl = null; }
    offCtxKind = kind;
    if (!offCtxEl) buildOffCtx();
    offCtxEl.hidden = false;
    offCtxSync();
    const w = offCtxEl.offsetWidth, h = offCtxEl.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    /* 优先贴在卡片右侧，右边放不下就翻到左侧，别把卡片本身糊住 */
    let x = rect.right + g;
    if (x + w > vw - 8) x = rect.left - w - g;
    if (x < 8) x = Math.max(8, Math.min(vw - w - 8, rect.left));
    const y = Math.max(8, Math.min(rect.top, vh - h - 8));
    offCtxEl.style.left = Math.round(x) + 'px';
    offCtxEl.style.top = Math.round(y) + 'px';
  }

  function bindOffCtx() {
    document.addEventListener('click', e => {
      if (!offCtxEl || offCtxEl.hidden) return;
      /* 点面板本身、点时钟、点小组件卡都不算「点空白」，否则刚打开就被自己关掉 */
      if (e.target.closest('#offCtx') || e.target.closest('.clock') || e.target.closest('[data-w]')) return;
      hideOffCtx();
    });
    window.addEventListener('resize', hideOffCtx);
  }

  /* ---------------- 9. Dock ---------------- */

  /* 站点 → dock 文件夹里的同款圆盘图标（没手动指定图标时自动套用） */
  const DOCK_PRESETS = {
    'baidu.com': 'baidu.svg',
    'bilibili.com': 'bilibili.svg',
    'zhihu.com': 'zhihu.svg',
    'taobao.com': 'taobao.svg',
    'music.163.com': 'music163.svg'
  };

  function dockIconUrl(item) {
    const v = String(item.icon || '').trim();
    if (/^(https?:|data:|blob:)/.test(v)) return v;
    if (v) {
      if (v.indexOf('assets/') === 0) return withVer(v);
      return withVer('assets/icons/dock/' + v.replace(/^\/+/, ''));
    }
    if (item.type === 'home') return withVer('assets/icons/dock/home.svg');
    const preset = DOCK_PRESETS[hostOf(item.url || '')];
    if (preset) return withVer('assets/icons/dock/' + preset);
    return faviconOf(item.url || '');
  }

  function dockItemHTML(item, i) {
    const src = dockIconUrl(item);
    /* 不再给 title：悬停时 .dock-name 已经弹一个自定义提示，再来个系统 tooltip 就是两个 */
    return '<button class="dock-item" type="button" data-dock="' + i + '" data-name="' + esc(item.name) + '">' +
      '<img src="' + src + '" alt="">' +
      '<span class="dock-name">' + esc(item.name) + '</span></button>';
  }

  function renderDock() {
    const dock = $('#dock');
    dock.innerHTML = state.dock.map(dockItemHTML).join('');
    syncDockHeight();
    setTimeout(() => {
      $$('.dock-item img', dock).forEach(img => {
        img.addEventListener('error', () => {
          const b = img.closest('.dock-item');
          if (!b) return;
          img.remove();
          b.classList.add('is-letter');
          b.insertAdjacentHTML('afterbegin', '<span>' + (b.dataset.name || '?').charAt(0).toUpperCase() + '</span>');
        }, { once: true });
      });
    }, 0);

    dock.onclick = e => {
      const b = e.target.closest('[data-dock]');
      if (!b) return;
      const item = state.dock[Number(b.dataset.dock)];
      if (!item) return;
      if (item.type === 'home') { openUrl(item.url || 'home/index.html', 'self'); return; }
      openUrl(item.url, state.set.open.icon === 'blank' ? 'blank' : 'self');
    };
  }

  /* ---------------- 10. 设置面板 ---------------- */

  const VAL_SUFFIX = {
    'search.width': v => v + '%',
    'search.height': v => v + 'px',
    'search.radius': v => v + 'px',
    'icon.size': v => v + 'px',
    'icon.radius': v => v + 'px',
    'icon.gap': v => v + 'px',
    'icon.colGap': v => v + 'px',
    'icon.perRow': v => v + ' 个',
    'icon.nameSize': v => v + 'px',
    'icon.maxWidth': v => v + 'px',
    'clock.size': v => v + 'px',
    'theme.dim': v => v + '%',
    'theme.blur': v => v + 'px',
    'theme.glass': v => v + 'px',
    'theme.cardTone': v => Math.round(v * 1) + '',
    'theme.cardAlpha': v => Math.round(v * 100) + '%',
    'sidebar.width': v => v + 'px',
    'sidebar.iconSize': v => v + 'px',
    'sidebar.itemGap': v => v + 'px',
    'sidebar.radius': v => v + 'px',
    'sidebar.bgAlpha': v => Math.round(v * 100) + '%',
    'dock.size': v => v + 'px',
    'dock.gap': v => v + 'px',
    'dock.bgAlpha': v => Math.round(v * 100) + '%',
    'dock.alpha': v => Math.round(v * 100) + '%',
    'widget.offwork.numSize': v => v + 'px',
    'widget.offwork.radius': v => v + 'px'
  };

  function reflect() {
    const s = state.set;
    $$('[data-range]').forEach(inp => {
      const v = get(inp.dataset.range);
      if (v != null && document.activeElement !== inp) inp.value = v;
    });
    $$('.row-val[data-val]').forEach(el => {
      const p = el.dataset.val;
      if (!p) return;
      const v = get(p);
      const f = VAL_SUFFIX[p];
      el.textContent = f ? f(v) : v;
    });
    $$('[data-check]').forEach(c => { c.checked = !!get(c.dataset.check); });
    $$('[data-input]').forEach(i => {
      const v = get(i.dataset.input);
      if (v != null && document.activeElement !== i) i.value = v;
    });
    $$('[data-seg]').forEach(seg => {
      const v = String(get(seg.dataset.seg));
      $$('button', seg).forEach(b => b.classList.toggle('is-on', String(b.dataset.val) === v));
    });
    $$('[data-seg-btn]').forEach(b => {
      b.classList.toggle('is-on', String(get(b.dataset.segBtn)) === String(b.dataset.val));
    });
    $$('#wallGrid .wall-item[data-wall]').forEach(b => {
      b.classList.toggle('is-on', b.dataset.wall === s.theme.wall && !s.theme.custom);
    });
    $$('#wallGrid .wall-item[data-fwall]').forEach(b => {
      b.classList.toggle('is-on', !!s.theme.custom && s.theme.custom === WALL_DIR + encodeURIComponent(b.dataset.fwall));
    });
    $$('#wallGrid .wall-item[data-fwall-fs]').forEach(b => {
      b.classList.toggle('is-on', s.theme.custom === 'fs:' + b.dataset.fwallFs);
    });
    // 引擎列表
    renderEngineList();
    renderEngineSelect();
    renderDockList();
    renderWorkDays();
    $('#accLine').textContent = state.session
      ? ('已登录 · ' + state.session.name)
      : (cloudOn() ? '未登录 · 云端账号' : '未登录 · 本地账号');
    $('#btnAccount').hidden = !!state.session;
    $('#btnLogout').hidden = !state.session;
    $('#loginDot').hidden = !state.session;
    lockGuest();
  }

  function onPanelInput(e) {
    const t = e.target;
    if (t.dataset.range) {
      const v = Number(t.value);
      setPath(t.dataset.range, v);
      return;
    }
    if (t.dataset.check) { setPath(t.dataset.check, t.checked); return; }
    if (t.dataset.input) {
      let v = t.value;
      if (t.type === 'number' || t.type === 'range') v = Number(v);
      setPath(t.dataset.input, v);
      /* 换默认引擎时，搜索框左边的图标和下拉菜单要跟着换 */
      if (t.dataset.input === 'search.engine') { syncEngineIcon(); renderEngineMenu(); }
      return;
    }
  }

  function bindPanel() {
    $('#btnSettings').addEventListener('click', () => openPanel('open'));
    $('#btnClosePanel').addEventListener('click', closePanel);
    $('#mask').addEventListener('click', () => { closePanel(); closeModal(); });

    $('#panelNav').addEventListener('click', e => {
      const b = e.target.closest('[data-pane]');
      if (!b) return;
      openPane(b.dataset.pane);
    });

    const panes = $('#panelPanes');
    panes.addEventListener('input', onPanelInput);
    panes.addEventListener('change', onPanelInput);

    panes.addEventListener('click', e => {
      const segBtn = e.target.closest('[data-seg] button');
      if (segBtn) {
        const p = segBtn.closest('[data-seg]').dataset.seg;
        /* 时钟颜色在设置里选「白色/深色」时，清掉右键面板里挑的自定义色，两边不打架 */
        if (p === 'clock.color') state.set.clock.fg = '';
        setPath(p, segBtn.dataset.val);
        return;
      }
      const sbtn = e.target.closest('[data-seg-btn]');
      if (sbtn) { setPath(sbtn.dataset.segBtn, sbtn.dataset.val); return; }
    });

    // 壁纸
    $('#wallGrid').addEventListener('click', e => {
      if (!requireLogin()) return;
      const b = e.target.closest('[data-wall]');
      if (b) {
        state.set.theme.custom = '';
        setPath('theme.wall', b.dataset.wall);
        return;
      }
      const fb = e.target.closest('[data-fwall]');
      if (fb) {
        state.set.theme.custom = WALL_DIR + encodeURIComponent(fb.dataset.fwall);
        save(); apply(); reflect();
        toast('壁纸已换成文件夹里的「' + fb.dataset.fwall.replace(/\.[^.]+$/, '') + '」');
        return;
      }
      const ffs = e.target.closest('[data-fwall-fs]');
      if (ffs) {
        state.set.theme.custom = 'fs:' + ffs.dataset.fwallFs;
        save(); apply(); reflect();
        toast('壁纸已换成「' + ffs.dataset.fwallFs.replace(/\.[^.]+$/, '') + '」');
        return;
      }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      if (act.dataset.act === 'upload') $('#wallFile').click();
      if (act.dataset.act === 'random') {
        const pick = WALLS[Math.floor(Math.random() * WALLS.length)];
        state.set.theme.custom = '';
        setPath('theme.wall', pick.id);
        toast('换成了「' + pick.name + '」');
      }
    });

    const file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*'; file.id = 'wallFile'; file.hidden = true;
    document.body.appendChild(file);
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      /* 选过壁纸文件夹：直接把图写进去，以后重开还在，也能自己往里拖图 */
      if (WALL_FS.handle) {
        try {
          const fh = await WALL_FS.handle.getFileHandle(f.name, { create: true });
          const wr = await fh.createWritable();
          await wr.write(f);
          await wr.close();
          await scanWallFolder();
          state.set.theme.custom = 'fs:' + f.name;
          save(); apply(); renderWallGrid(); reflect();
          file.value = '';
          toast('已存进壁纸文件夹并换上');
          return;
        } catch (err) { /* 没权限就退回内置存法 */ }
      }
      const reader = new FileReader();
      reader.onload = () => {
        state.set.theme.custom = String(reader.result);
        save(); apply(); toast('壁纸已更换');
      };
      reader.readAsDataURL(f);
    });

    $('#inpWallUrl').addEventListener('change', e => {
      const u = e.target.value.trim();
      if (!u) return;
      state.set.theme.custom = u;
      save(); apply(); toast('壁纸已更换');
    });

    // 壁纸文件夹：浏览器不让网页唤起资源管理器，所以给「选择文件夹」（直接读目录）+「复制路径」+「刷新」
    const wallDirPath = (() => {
      try {
        if (location.protocol === 'file:') {
          const p = decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, '$1').replace(/[\\\/][^\\\/]*$/, '');
          if (p) return p + '\\assets\\wallpapers';
        }
      } catch (e) {}
      return 'D:\\00\\00\\X-jin导航\\assets\\wallpapers';
    })();
    const bwd = $('#btnWallDir');
    if (bwd) bwd.addEventListener('click', () => {
      const done = () => toast('文件夹路径已复制，粘到资源管理器地址栏就能打开');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(wallDirPath).then(done, () => toast(wallDirPath));
        } else throw 0;
      } catch (err) {
        const ta = document.createElement('textarea');
        ta.value = wallDirPath; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e2) { toast(wallDirPath); }
        document.body.removeChild(ta);
      }
    });
    const bwr = $('#btnWallRefresh');
    if (bwr) bwr.addEventListener('click', async () => {
      if (WALL_FS.handle) {
        let p = 'granted';
        try {
          p = await WALL_FS.handle.queryPermission({ mode: 'readwrite' });
          if (p !== 'granted') p = await WALL_FS.handle.requestPermission({ mode: 'readwrite' });
        } catch (e) { p = 'denied'; }
        if (p === 'granted') {
          const n = await scanWallFolder();
          renderWallGrid(); reflect();
          toast(n ? ('文件夹里读到 ' + n + ' 张图') : '文件夹里还没有图片');
          return;
        }
        toast('没拿到文件夹权限，点「选择文件夹」重选一次');
        return;
      }
      loadWallFolder().then(() => {
        renderWallGrid(); reflect();
        toast(WALL_FOLDER.length
          ? ('清单里读到 ' + WALL_FOLDER.length + ' 张图')
          : '还没读到图：点「选择文件夹」直接读 assets\\wallpapers 更省事');
      });
    });
    const bwp = $('#btnWallPick');
    if (bwp) bwp.addEventListener('click', async () => {
      if (!fsSupported()) { toast('这个浏览器不支持选文件夹，用「复制路径」手动放图'); return; }
      if (!requireLogin()) return;
      try {
        /* 选过一次之后就从这个文件夹开始（startIn），不用每次从「文档」一层层找 */
        const opt = { id: 'xjin-wallpapers', mode: 'readwrite' };
        const last = WALL_FS.handle || await fsGet('wallDir');
        if (last) { try { opt.startIn = last; } catch (e2) {} }
        const h = await window.showDirectoryPicker(opt);
        WALL_FS.handle = h;
        await fsPut('wallDir', h);
        const n = await scanWallFolder(h);
        renderWallGrid(); reflect(); apply();
        toast(n ? ('已连上文件夹，读到 ' + n + ' 张图') : '文件夹已连上，但里面还没有图片');
      } catch (e) {
        if (!e || e.name !== 'AbortError') toast('没选成文件夹：' + ((e && (e.message || e.name)) || '未知原因'));
      }
    });

    $('#btnResetLayout').addEventListener('click', () => {
      if (!requireLogin()) return;
      Object.assign(state.set.icon, clone(DEFAULTS.icon));
      save(); apply(); toast('图标布局已重置');
    });

    /* ---------------- 导出 / 导入 / 备份文件夹 ---------------- */
    const BK_OPT_KEY = 'xjin-bk-opts';
    const bkChk = $('#chkBkSession');
    try {
      const o = JSON.parse(memGet(BK_OPT_KEY) || '{}') || {};
      if (bkChk) bkChk.checked = !!o.session;
    } catch (e) {}
    const includeSession = () => !!(bkChk && bkChk.checked);
    if (bkChk) bkChk.addEventListener('change', () => {
      try { memSet(BK_OPT_KEY, JSON.stringify({ session: bkChk.checked })); } catch (e) {}
    });

    /* 一份完整快照：设置、图标分组、Dock、备忘录、图标缓存；账号和登录态按开关决定带不带 */
    function snapshot() {
      const d = {
        set: state.set, groups: state.groups, apps: state.apps, dock: state.dock,
        notes: state.notes, icons: iconMemo, shapes: shapeMemo,
        active: state.active,
        at: new Date().toISOString(), ver: ASSET_VER
      };
      if (includeSession()) { d.users = state.users; d.session = state.session; }
      return d;
    }

    function applySnapshot(d) {
      if (d.set) state.set = mergeDeep(clone(DEFAULTS), d.set);
      if (Array.isArray(d.groups)) state.groups = d.groups;
      if (Array.isArray(d.apps)) state.apps = d.apps;
      if (Array.isArray(d.dock)) state.dock = d.dock;
      if (Array.isArray(d.notes)) state.notes = d.notes;
      if (Array.isArray(d.users)) state.users = d.users;
      if (d.session !== undefined) state.session = d.session;
      if (d.active) state.active = d.active;
      if (d.icons && typeof d.icons === 'object') {      /* 图标地址表一起恢复，换机器不用重新探测 */
        iconMemo = Object.assign({}, d.icons);
        try { memSet(ICON_MEMO_KEY, JSON.stringify(iconMemo)); } catch (e) {}
      }
      if (d.shapes && typeof d.shapes === 'object') {
        shapeMemo = Object.assign({}, d.shapes);
        try { memSet(SHAPE_MEMO_KEY, JSON.stringify(shapeMemo)); } catch (e) {}
      }
      normalizeState();                                 /* 备份可能来自别的版本：孤儿数据先归位 */
      writeNow();
    }

    $('#btnExport').addEventListener('click', () => {
      const data = JSON.stringify(snapshot(), null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'xjin-nav-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(includeSession() ? '已导出（含登录状态）' : '已导出');
    });

    $('#btnImport').addEventListener('click', () => $('#fileImport').click());
    $('#fileImport').addEventListener('change', e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(String(r.result));
          applySnapshot(d);
          reloadNow();
        } catch (err) { toast('文件格式不对'); }
      };
      r.readAsText(f);
    });

    /* 备份文件夹：用 File System Access API 绑定一次目录，之后写/读都不用再选 */
    const FS_DB = 'xjin-fs', FS_STORE = 'kv', BK_DIR_KEY = 'backupDir';
    const BK_MAIN = 'xjin-nav-backup.json';
    function fsOpen() {
      return new Promise((res, rej) => {
        const r = indexedDB.open(FS_DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(FS_STORE)) r.result.createObjectStore(FS_STORE); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    async function fsGet(k) {
      const db = await fsOpen();
      return new Promise((res, rej) => {
        const q = db.transaction(FS_STORE, 'readonly').objectStore(FS_STORE).get(k);
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
    }
    async function fsSet(k, v) {
      const db = await fsOpen();
      return new Promise((res, rej) => {
        const tx = db.transaction(FS_STORE, 'readwrite');
        tx.objectStore(FS_STORE).put(v, k);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    }

    const bkLabel = $('#bkDirLabel');
    function showBkDir(name) {
      if (!bkLabel) return;
      bkLabel.textContent = name ? ('已绑定：' + name) : '还没选，点右边选一次（建议选项目下的 backup 文件夹）';
    }

    /* 浏览器不给目录权限时，这块功能直接说明原因，不让用户白点 */
    const canDir = !!window.showDirectoryPicker && location.protocol !== 'file:';
    if (!canDir) {
      const card = $('#bkFolderCard');
      if (card) {
        $$('button, input', card).forEach(b => { b.disabled = true; });
        if (bkLabel) {
          bkLabel.textContent = location.protocol === 'file:'
            ? '本地文件方式打开时浏览器不给写文件夹：装成扩展（或开本地服务）后可用，也可以先用上面的「导出 JSON」'
            : '当前浏览器不支持写文件夹，请换 Chrome / Edge，或用上面的「导出 JSON」';
        }
      }
    } else {
      fsGet(BK_DIR_KEY).then(h => { if (h) showBkDir(h.name); }).catch(() => {});
    }

    /* 每次调用都重新协商权限：浏览器可能在上次会话后把授权收回 */
    let dirWhy = '';
    async function getDir(mode) {
      dirWhy = '';
      const h = await fsGet(BK_DIR_KEY).catch(() => null);
      if (!h) { dirWhy = 'none'; return null; }
      const opt = { mode: mode };
      try {
        if ((await h.queryPermission(opt)) === 'granted') return h;
        if ((await h.requestPermission(opt)) === 'granted') return h;
        dirWhy = 'denied';
      } catch (e) { dirWhy = 'denied'; }
      return null;
    }
    function dirHint() {
      return dirWhy === 'denied' ? '文件夹授权被浏览器收回了，点一次「选择文件夹」重新授权' : '先点「选择文件夹」绑定一次';
    }

    $('#btnBkPick').addEventListener('click', async () => {
      if (!canDir) return;
      try {
        const h = await window.showDirectoryPicker({ id: 'xjin-backup', mode: 'readwrite', startIn: 'desktop' });
        await fsSet(BK_DIR_KEY, h);
        showBkDir(h.name);
        toast('已绑定备份文件夹：' + h.name);
      } catch (e) { /* 用户取消 */ }
    });

    function stampName() {
      const d = new Date(), p = n => String(n).padStart(2, '0');
      return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
    }
    async function writeText(dir, name, text) {
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(text);
      await w.close();
    }

    $('#btnBkSave').addEventListener('click', async () => {
      if (!canDir) return;
      try {
        let dir = await getDir('readwrite');
        if (!dir) { toast(dirHint()); return; }
        const json = JSON.stringify(snapshot(), null, 2);
        await writeText(dir, BK_MAIN, json);                       /* 固定名，一键还原读它 */
        await writeText(dir, 'xjin-nav-backup-' + stampName() + '.json', json);
        /* 带时间的只留最近 8 份，别把文件夹堆满 */
        const list = [];
        for await (const [name, h] of dir.entries()) {
          if (h.kind === 'file' && /^xjin-nav-backup-\d{8}-\d{4}\.json$/.test(name)) list.push(name);
        }
        list.sort();
        for (const n of list.slice(0, Math.max(0, list.length - 8))) {
          try { await dir.removeEntry(n); } catch (e) {}
        }
        toast('已备份到「' + dir.name + '」');
      } catch (e) { toast('备份失败：' + (e && e.name === 'NotAllowedError' ? '没有写入权限' : '请重试')); }
    });

    $('#btnBkRestore').addEventListener('click', async () => {
      if (!canDir) return;
      try {
        const dir = await getDir('readwrite');
        if (!dir) { toast(dirHint()); return; }
        let file = null;
        try { file = await (await dir.getFileHandle(BK_MAIN)).getFile(); } catch (e) {}
        if (!file) {                                    /* 没有固定名就找最新的带时间戳的 */
          const names = [];
          for await (const [name, h] of dir.entries()) {
            if (h.kind === 'file' && /^xjin-nav-backup.*\.json$/.test(name)) names.push(name);
          }
          names.sort();
          const last = names[names.length - 1];
          if (last) file = await (await dir.getFileHandle(last)).getFile();
        }
        if (!file) { toast('文件夹里还没有备份'); return; }
        const d = JSON.parse(await file.text());
        const when = d.at ? new Date(d.at).toLocaleString() : file.name;
        if (!confirm('用「' + when + '」这份备份覆盖当前数据？（当前设置会被替换）')) return;
        applySnapshot(d);
        reloadNow();
      } catch (e) { toast('还原失败：备份文件读不出来'); }
    });

    $('#btnResetSettings').addEventListener('click', () => {
      if (!confirm('重置所有设置？图标与备忘录会保留。')) return;
      state.set = clone(DEFAULTS);
      reloadNow();
    });
    $('#btnResetAll').addEventListener('click', () => {
      if (!confirm('清空全部数据（图标、分组、备忘录、设置）？')) return;
      memDel(DB_KEY);
      memDel(ICON_MEMO_KEY);
    memDel(SHAPE_MEMO_KEY);
        reloadNow(true);   /* 删完就别再把内存里的旧数据写回去 */
    });

    $('#btnDockAdd').addEventListener('click', () => {
      if (!requireLogin()) return;
      const name = prompt('名称', '新项目');
      if (!name) return;
      const url = prompt('网址', 'https://');
      if (!url) return;
      state.dock.push({ name: name.trim(), url: url.trim() });
      save(); renderDock(); reflect();
    });

    /* ---- 常用站点 / 书签 → 图标 ----
       装成扩展才有这两个接口；都是点了才读，不做任何自动导入。
       权限：topSites 随扩展安装授予；bookmarks 是可选权限，点的时候才弹授权。
       导入的图标 icon 留空，交给自动探测（本地 png → favicon.im → 站点 favicon）。 */
    const hasExtApi = name => { try { return typeof chrome !== 'undefined' && !!chrome[name]; } catch (e) { return false; } };
    /* 「在不在扩展里」只看 runtime.id：扩展里才有；双击 index.html（file://）没有 */
    const inExt = () => { try { return typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };

    function addImported(list) {
      const seen = new Set(state.apps.map(a => hostOf(a.url)).filter(Boolean));
      const into = (state.active === 'fav' || !state.groups.some(g => g.id === state.active)) ? 'home' : state.active;
      let n = 0;
      list.forEach(it => {
        const url = String(it.url || '').trim();
        if (!/^https?:/i.test(url)) return;
        const host = hostOf(url);
        if (!host || seen.has(host)) return;
        seen.add(host);
        state.apps.push({
          id: uid(), group: into, name: String(it.name || host).trim().slice(0, 16) || host,
          url: url, fav: false, icon: '', iconMode: 'auto', iconText: '', bg: ''
        });
        n++;
      });
      if (n) { save(); renderGrid(); renderSidebar(); }
      return n;
    }

    $('#btnImportTop').addEventListener('click', () => {
      if (!requireLogin()) return;
      if (!inExt()) { toast('装成扩展后才能读常用站点'); return; }
      if (!hasExtApi('topSites')) { toast('这个浏览器不支持读常用站点'); return; }
      try {
        chrome.topSites.get(list => {
          const arr = (list || []).slice(0, 40).map(s => ({ name: s.title, url: s.url }));
          const n = addImported(arr);
          toast(n ? '已导入 ' + n + ' 个常用站点' : '没有新的常用站点可导入');
        });
      } catch (e) { toast('读取常用站点失败'); }
    });

    $('#btnImportBm').addEventListener('click', () => {
      if (!requireLogin()) return;
      /* 判断「在不在扩展里」只能看 chrome.runtime.id。
         之前用 chrome.bookmarks 判空是错的：bookmarks 是可选权限，没授权时它本来就是 undefined，
         于是装成扩展也会被误报成「装成扩展后才能读书签」。 */
      if (!inExt()) { toast('装成扩展后才能读书签'); return; }

      const readTree = () => {
        if (!hasExtApi('bookmarks')) { toast('权限已给，刷新一下这个页面再点导入'); return; }
        try {
          chrome.bookmarks.getTree(tree => {
            if (chrome.runtime && chrome.runtime.lastError) { toast('读书签失败：' + chrome.runtime.lastError.message); return; }
            const out = [];
            (function walk(nodes) {
              (nodes || []).forEach(nd => {
                if (nd.url) out.push({ name: nd.title, url: nd.url });
                if (nd.children) walk(nd.children);
              });
            })(tree || []);
            const n = addImported(out);
            toast(n ? '已导入 ' + n + ' 个书签' : '书签里的站点都已经在图标里了');
          });
        } catch (e) { toast('读书签失败'); }
      };

      try {
        /* 必须在点击的同一帧里发起申请（中间不要再插 contains 之类的异步查询，
           否则会丢掉「用户点了」这个前提，浏览器直接拒绝弹授权）。
           已授权时 request 会静默回 true，不会重复弹窗。 */
        if (chrome.permissions && chrome.permissions.request) {
          chrome.permissions.request({ permissions: ['bookmarks'] }, ok => {
            if (!ok) { toast('没拿到书签权限，功能没打开'); return; }
            readTree();
          });
        } else if (hasExtApi('bookmarks')) {
          readTree();
        } else {
          toast('这个浏览器不支持读书签');
        }
      } catch (e) { toast('读书签失败'); }
    });

    // 面板内的账号按钮
    $('#btnAccount').addEventListener('click', () => openLogin());
    $('#btnLogout').addEventListener('click', () => {
      const wasCloud = cloudOn() && state.session && state.session.cloud;
      if (wasCloud) {
        api('/logout', { method: 'POST' }).catch(() => {});
        setCloudToken('');
      }
      cloudSynced = false;
      state.session = null;
      /* 没登录 = 默认界面：把设置恢复成默认值（图标、分组这些自己的数据留着） */
      if (wasCloud) {
        state.set = JSON.parse(JSON.stringify(DEFAULTS));
        normalizeState();
        save();
        refreshAll();
        lockGuest();
      }
      save(); reflect(); toast('已退出');
    });
  }

  function renderEngineList() {
    const box = $('#engineList');
    if (!box) return;
    const list = state.set.search.list;
    const custom = state.set.search.custom || [];
    const isCustom = id => custom.some(c => c.id === id);
    const off = allEngines().filter(e => list.indexOf(e.id) < 0).map(e => e.id);
    const all = list.concat(off);
    box.innerHTML = all.map(id => {
      const e = engineOf(id);
      const on = list.indexOf(id) > -1;
      const canUp = on && list.indexOf(id) > 0;
      const canDown = on && list.indexOf(id) < list.length - 1;
      const mine = isCustom(id);
      return '<div class="eng-row' + (mine ? ' is-mine' : '') + '">' +
        engineIcoHTML(e, 'eng-ico') +
        '<span class="eng-name">' + esc(e.name) + '</span>' +
        '<span class="eng-mv">' +
        '<button type="button" data-eng-up="' + id + '"' + (canUp ? '' : ' disabled style="opacity:.25"') + '><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>' +
        '<button type="button" data-eng-down="' + id + '"' + (canDown ? '' : ' disabled style="opacity:.25"') + '><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>' +
        '</span>' +
        (mine ? '<button class="eng-del" type="button" data-eng-edit="' + id + '" title="修改"><svg viewBox="0 0 24 24"><path d="M4.6 19.4l.9-3.9L15.6 5.4l2.9 2.9L8.4 18.4z"/><path d="M14.2 6.8l2.9 2.9"/></svg></button>' : '') +
        (mine ? '<button class="eng-del" type="button" data-eng-del="' + id + '" title="删除"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' : '') +
        '<label class="sw"><input type="checkbox" data-eng="' + id + '"' + (on ? ' checked' : '') + '><i></i></label>' +
        '</div>';
    }).join('') +
      '<button class="eng-new" type="button" data-eng-new="1"><span class="m-ico m-ico-add">＋</span>添加搜索引擎</button>';
    fixEngineIcons(box);

    box.onclick = e => {
      if (e.target.closest('[data-eng-new]')) { modalEngine(); return; }
      const edit = e.target.closest('[data-eng-edit]');
      if (edit) { modalEngine(edit.dataset.engEdit); return; }
      const del = e.target.closest('[data-eng-del]');
      if (del) {
        if (!requireLogin()) return;
        const id = del.dataset.engDel;
        const en = engineOf(id);
        if (!confirm('删除自定义搜索引擎「' + en.name + '」？')) return;
        state.set.search.custom = (state.set.search.custom || []).filter(c => c.id !== id);
        state.set.search.list = state.set.search.list.filter(x => x !== id);
        if (state.set.search.engine === id) {
          state.set.search.engine = state.set.search.list[0] || 'bing';
        }
        save(); apply(); renderEngineList(); renderEngineMenu(); syncEngineIcon(); renderEngineSelect();
        toast('已删除');
        return;
      }
      const up = e.target.closest('[data-eng-up]');
      const down = e.target.closest('[data-eng-down]');
      if (!up && !down) return;
      const id = (up || down).dataset[up ? 'engUp' : 'engDown'];
      if (!requireLogin()) return;
      const arr = state.set.search.list.slice();
      const i = arr.indexOf(id);
      if (i < 0) return;
      const j = up ? i - 1 : i + 1;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      state.set.search.list = arr;
      save(); apply(); renderEngineList(); renderEngineMenu();
    };
    box.onchange = e => {
      const cb = e.target.closest('[data-eng]');
      if (!cb) return;
      const id = cb.dataset.eng;
      if (!requireLogin()) { cb.checked = !cb.checked; return; }
      const arr = state.set.search.list.filter(x => x !== id);
      if (cb.checked) arr.push(id);
      state.set.search.list = arr;
      if (arr.indexOf(state.set.search.engine) < 0 && arr.length) state.set.search.engine = arr[0];
      save(); apply(); syncEngineIcon(); renderEngineMenu(); renderEngineSelect();
    };
  }

  /* 「默认搜索引擎」下拉：内置 + 自己加的，只列已勾选的 */
  function renderEngineSelect() {
    const sel = $('#selEngine');
    if (!sel) return;
    const list = state.set.search.list;
    const cur = state.set.search.engine;
    sel.innerHTML = list.map(id => {
      const e = engineOf(id);
      return '<option value="' + id + '">' + esc(e.name) + '</option>';
    }).join('');
    sel.value = list.indexOf(cur) > -1 ? cur : (list[0] || '');
  }

  /* 添加 / 修改自定义搜索引擎 */
  function modalEngine(id) {
    const custom = state.set.search.custom || [];
    const isEdit = !!id;
    const c = isEdit ? (custom.filter(x => x.id === id)[0] || {}) : { name: '', url: '', icon: '' };
    $('#modal').innerHTML =
      '<div class="m-head"><span class="m-title">' + (isEdit ? '修改搜索引擎' : '添加搜索引擎') + '</span>' +
      '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="m-body">' +
      '<label class="ef-field">名称<input id="egName" type="text" maxlength="20" placeholder="例如：维基百科" value="' + esc(c.name || '') + '"></label>' +
      '<label class="ef-field">搜索地址<em>把关键词换成 %s，例如 https://zh.wikipedia.org/w/index.php?search=%s</em>' +
      '<input id="egUrl" type="text" spellcheck="false" placeholder="https://example.com/search?q=%s" value="' + esc(c.url || '') + '"></label>' +
      '<label class="ef-field">图标地址<em>可留空，自动取该网站 favicon</em>' +
      '<input id="egIcon" type="text" spellcheck="false" placeholder="https://example.com/favicon.ico" value="' + esc(c.icon || '') + '"></label>' +
      '<p class="m-hint">' + (isEdit ? '改完保存，勾选状态和排序都保留。' : '添加后会自动勾进搜索栏的下拉菜单，并成为当前使用的引擎。') + '</p>' +
      '</div>' +
      '<div class="m-foot"><button class="btn" data-close="1" type="button">取消</button>' +
      '<button class="btn primary" type="button" id="egSave">保存</button></div>';
    showModal();
    $('#modal').classList.add('w-sm');
    setTimeout(() => { const n = $('#egName'); if (n) n.focus(); }, 30);

    const saveEg = () => {
      const name = ($('#egName').value || '').trim();
      let url = ($('#egUrl').value || '').trim();
      const icon = ($('#egIcon').value || '').trim();
      if (!name) { toast('给引擎起个名字'); $('#egName').focus(); return; }
      const dup = allEngines().filter(x => x.id !== id && String(x.name || '').trim() === name)[0];
      if (dup) { toast('「' + name + '」已经有了，换个名字'); $('#egName').focus(); return; }
      if (!url) { toast('填一下搜索地址'); $('#egUrl').focus(); return; }
      if (url.indexOf('%s') < 0) {
        toast('地址里要有 %s 占位，例如 …?q=%s');
        $('#egUrl').focus();
        return;
      }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      if (isEdit) {
        Object.assign(c, { name: name, url: url, icon: icon });
      } else {
        const nid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        state.set.search.custom = custom.concat([{ id: nid, name: name, url: url, icon: icon }]);
        if (state.set.search.list.indexOf(nid) < 0) state.set.search.list = state.set.search.list.concat([nid]);
        state.set.search.engine = nid;
      }
      save(); apply(); renderEngineList(); renderEngineMenu(); syncEngineIcon(); renderEngineSelect(); closeModal();
      toast(isEdit ? '已保存' : ('已添加「' + name + '」'));
    };
    $('#egSave').addEventListener('click', saveEg);
    ['egName', 'egUrl', 'egIcon'].forEach(k => {
      const el = document.getElementById(k);
      if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveEg(); } });
    });
  }

  function renderDockList() {
    const box = $('#dockList');
    if (!box) return;
    box.innerHTML = state.dock.map((d, i) => {
      const src = dockIconUrl(d);
      return '<div class="dock-row" data-i="' + i + '">' +
        '<span class="di"><img src="' + src + '" alt="">' + '</span>' +
        '<span class="dt">' + esc(d.name) + '</span>' +
        '<button class="dic" type="button" data-ico="' + i + '" title="换图标"><svg viewBox="0 0 24 24"><rect x="3.6" y="4.6" width="16.8" height="14.8" rx="2.2"/><path d="M4.4 17.6 9.8 12l3.6 3.6 4.6-2.6 2.4 2.6"/></svg></button>' +
        '<button class="dx" type="button" data-del="' + i + '" title="移除"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
        '</div>';
    }).join('');
    box.onclick = e => {
      const ico = e.target.closest('[data-ico]');
      if (ico) {
        const d = state.dock[Number(ico.dataset.ico)];
        if (!d) return;
        openIconPicker({
          kind: 'dock', icon: d.icon || '', title: 'Dock 图标', okText: '保存',
          onOk: f => {
            d.icon = f;
            save(); closeModal(); renderDock(); renderDockList();
            toast(f ? '图标已更换' : '已改用网站图标');
          }
        });
        return;
      }
      const b = e.target.closest('[data-del]');
      if (!b) return;
      if (!requireLogin()) return;
      state.dock.splice(Number(b.dataset.del), 1);
      save(); renderDock(); reflect();
    };
  }

  function renderWorkDays() {
    const box = $('#workDays');
    if (!box) return;
    const labels = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 0: '日' };
    const on = (state.set.widget.offwork.days || []).map(Number);
    box.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d =>
      '<button class="chip' + (on.includes(d) ? ' is-on' : '') + '" type="button" data-wd="' + d + '">' + labels[d] + '</button>'
    ).join('');
    box.onclick = e => {
      const b = e.target.closest('[data-wd]');
      if (!b) return;
      if (!requireLogin()) return;
      const d = Number(b.dataset.wd);
      const arr = (state.set.widget.offwork.days || []).map(Number);
      const i = arr.indexOf(d);
      if (i >= 0) arr.splice(i, 1); else arr.push(d);
      state.set.widget.offwork.days = arr.sort((a, b2) => (a === 0 ? 7 : a) - (b2 === 0 ? 7 : b2));
      save(); renderWorkDays(); renderWidgets();
    };
  }

  function renderWallGrid() {
    const box = $('#wallGrid');
    if (!box) return;
    box.innerHTML = WALLS.map(w =>
      '<button class="wall-item" type="button" data-wall="' + w.id + '" style="background-image:url(' + wallFile(w.id) + ')"><span>' + w.name + '</span></button>'
    ).join('') +
      WALL_FS.items.map(it => {
        const cap = it.name.replace(/\.[^.]+$/, '');
        return '<button class="wall-item" type="button" data-fwall-fs="' + esc(it.name) + '" title="' + esc(it.name) + '" style="background-image:url(' + it.url + ')"><span>' + esc(cap) + '</span></button>';
      }).join('') +
      WALL_FOLDER.map(n => {
        const cap = n.replace(/\.[^.]+$/, '');
        return '<button class="wall-item" type="button" data-fwall="' + esc(n) + '" title="' + esc(n) + '" style="background-image:url(' + WALL_DIR + encodeURIComponent(n) + ')"><span>' + esc(cap) + '</span></button>';
      }).join('') +
      '<button class="wall-item act" type="button" data-act="upload"><svg viewBox="0 0 24 24"><path d="M12 16.5V5.5M7.8 9.2 12 5l4.2 4.2"/><path d="M5 15.5v3h14v-3"/></svg><span>上传</span></button>' +
      '<button class="wall-item act" type="button" data-act="random"><svg viewBox="0 0 24 24"><path d="M4.5 7.5h3.4l2.4 2.8M19.5 7.5h-3.5l-9 9M15 15.5h4.5M17.8 5.6l1.9 1.9-1.9 1.9"/></svg><span>随机</span></button>';
  }

  function openPanel(pane) {
    $('#mask').hidden = false;
    const panel = $('#panel');
    panel.hidden = false;
    document.body.classList.add('panel-open');
    requestAnimationFrame(() => panel.classList.add('in'));
    if (pane) openPane(pane);
    reflect();
  }
  function closePanel() {
    const panel = $('#panel');
    panel.classList.remove('in');
    document.body.classList.remove('panel-open');
    $('#mask').hidden = true;
    setTimeout(() => { panel.hidden = true; }, 240);
  }
  function openPane(id) {
    $$('.pn-item').forEach(b => b.classList.toggle('is-on', b.dataset.pane === id));
    $$('.pane').forEach(p => p.classList.toggle('is-on', p.dataset.pane === id));
  }

  /* v2.9.3：回到 v2.8.0 的口径 —— 未登录只能看，登录后才能改。
     requireLogin()：任何「改设置」的动作在未登录时先弹登录框，并放弃这次操作。
     lockGuest()：未登录时把设置面板里的控件全部 disabled，并在面板顶部挂一条
                 「登录本地账号后才能修改设置与添加收藏。［去登录］」的提示条。
     只留三类例外（纯本地自有数据，不涉及账号）：
       #btnExport 导出配置、#btnBkPick 选备份文件夹、#btnBkSave 一键备份
       以及账号卡片里的「登录 / 注册」「退出登录」 */
  function requireLogin() {
    if (state.session) return true;
    openLogin();
    return false;
  }

  const GUEST_FREE = ['btnExport', 'btnBkPick', 'btnBkSave', 'btnAccount', 'btnLogout'];

  function lockGuest() {
    const locked = !state.session;
    const panes = $('#panelPanes');
    if (!panes) return;
    panes.classList.toggle('is-locked', locked);
    $$('.pane', panes).forEach(p => {
      $$('input, select, textarea, .seg button, .btn', p).forEach(c => {
        if (GUEST_FREE.indexOf(c.id) > -1) return;
        if (c.closest('.account-card')) return;
        c.disabled = locked;
      });
    });
    let tip = $('#authTip');
    if (locked && !tip) {
      tip = document.createElement('div');
      tip.id = 'authTip';
      tip.className = 'auth-tip';
      tip.innerHTML = (cloudOn() ? '登录后才能修改设置与添加收藏。' : '登录本地账号后才能修改设置与添加收藏。') + '<button type="button" id="authTipBtn">去登录</button>';
      panes.prepend(tip);
    }
    if (tip) tip.hidden = !locked;
  }

  /* ---------------- 11. 账号 ---------------- */

  function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function openLogin(mode) {
    let tab = 'login';
    const cloud = cloudOn();
    const draw = () => {
      $('#modal').innerHTML =
        '<div class="m-head"><span class="m-title">' + (cloud ? '账号' : '本地账号') + '</span>' +
        '<button class="icon-btn" data-close="1" type="button"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
        '<div class="m-body">' +
        '<div class="login-tabs"><button data-tab="login" class="' + (tab === 'login' ? 'is-on' : '') + '" type="button">登录</button>' +
        '<button data-tab="reg" class="' + (tab === 'reg' ? 'is-on' : '') + '" type="button">注册</button></div>' +
        '<div class="form-row"><span>用户名</span><input id="lgUser" type="text" autocomplete="username" placeholder="给自己起个名字"></div>' +
        '<div class="form-row"><span>密码</span><input id="lgPass" type="password" autocomplete="current-password" placeholder="' + (cloud ? '至少 6 位' : '至少 4 位') + '"></div>' +
        (tab === 'reg' ? '<div class="form-row"><span>确认密码</span><input id="lgPass2" type="password" placeholder="再输一次"></div>' : '') +
        '<p class="login-note">' + (cloud
          ? '账号存在云端（Cloudflare D1），设置也会跟着保存；换台电脑登录这个账号，布局和设置能接着用。不登录就是默认界面，不改任何东西。'
          : '账号只存在这台电脑的浏览器里，不上传任何服务器。登录后可添加收藏、保存设置。') + '</p>' +
        '</div>' +
        '<div class="m-foot"><button class="btn primary" id="lgGo" type="button">' + (tab === 'login' ? '登录' : '注册') + '</button></div>';
      showModal();
    };
    draw();

    modalOn('click', e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; draw(); return; }
      if (e.target.closest('#lgGo')) submit();
    });
    modalOn('keydown', e => { if (e.key === 'Enter') submit(); });

    function submit() {
      const gu = $('#lgUser');
      if (!gu) return;                        /* 弹窗已经关了就别再跑（keydown 监听会留在 #modal 上） */
      const name = (gu.value || '').trim();
      const pass = $('#lgPass').value || '';
      if (name.length < 1) { toast('先填用户名'); return; }
      if (pass.length < (cloud ? 6 : 4)) { toast('密码至少 ' + (cloud ? 6 : 4) + ' 位'); return; }

      /* 网页版：走云端注册 / 登录，成功后把云端那份设置拉下来铺上 */
      if (cloud) {
        if (tab === 'reg') {
          if (pass !== $('#lgPass2').value) { toast('两次密码不一致'); return; }
        }
        const btn = $('#lgGo');
        if (btn) { btn.disabled = true; btn.textContent = '请稍候…'; }
        const req = tab === 'reg'
          ? api('/register', { method: 'POST', body: { name: name, pass: pass }, auth: false })
          : api('/login', { method: 'POST', body: { name: name, pass: pass }, auth: false });
        req.then(function (r) {
          setCloudToken(r.token || '');
          state.session = { name: r.name || name, cloud: true };
          const had = adoptCloud(r.settings);
          cloudSynced = true;
          cloudFreshAt = had ? Date.now() : 0;   /* 新号要把现在这套布局存上去，别被"刚同步"挡住 */
          lastPushed = had ? JSON.stringify(syncPayload()) : '';
          save();
          closeModal();
          refreshAll();
          lockGuest();
          if (!had && tab === 'reg') pushCloud();     /* 新号：把现在这套布局一起存上去 */
          toast(tab === 'reg' ? '注册成功，已登录' : '欢迎回来，' + (r.name || name));
        }).catch(function (e) {
          toast((e && e.message) || '登录失败');
          if (btn) { btn.disabled = false; btn.textContent = tab === 'login' ? '登录' : '注册'; }
        });
        return;
      }

      const h = hash(name + '::' + pass);
      if (tab === 'reg') {
        if (pass !== $('#lgPass2').value) { toast('两次密码不一致'); return; }
        if (state.users.some(u => u.name === name)) { toast('这个用户名已经注册过'); return; }
        state.users.push({ name, hash: h, at: Date.now() });
        state.session = { name };
        save(); closeModal(); reflect(); renderWidgets();
        toast('注册成功，已登录');
        return;
      }
      const u = state.users.find(x => x.name === name);
      if (!u) { toast('没有这个账号，先注册'); return; }
      if (u.hash !== h) { toast('密码不对'); return; }
      state.session = { name };
      save(); closeModal(); reflect();
      toast('欢迎回来，' + name);
    }
  }

  /* ---------------- 12. 弹窗与快捷键 ---------------- */

  /* 弹窗内交互统一走 modalOn：同类事件只保留最后一次绑定，避免多次打开累积监听 */
  const modalBinds = {};
  function modalOn(type, fn) {
    if (modalBinds[type]) $('#modal').removeEventListener(type, modalBinds[type]);
    modalBinds[type] = fn;
    $('#modal').addEventListener(type, fn);
  }

  function showModal() {
    $('#modal').className = 'modal';
    $('#modalMask').hidden = false;
    $('#modalMask').onclick = e => { if (e.target.id === 'modalMask') closeModal(); };
    $('#modal').onclick = e => { if (e.target.closest('[data-close]')) closeModal(); };
  }
  function closeModal() {
    $('#modalMask').hidden = true;
    $('#modal').innerHTML = '';
  }

  function bindTopRight() {
    /* 登录框万一在某台机器上炸了，别表现为「点了没反应」，直接把错因弹出来 */
    const safeLogin = () => {
      try { openLogin(); }
      catch (err) { toast('打开登录框失败：' + ((err && err.message) || err)); }
    };
    $('#btnLogin').addEventListener('click', () => {
      if (state.session) { openPanel('backup'); return; }
      safeLogin();
    });

    /* 「去登录」按钮在面板锁态里可能被重建，用事件委托兜一层，永远点得动 */
    $('#panelPanes').addEventListener('click', e => {
      if (e.target.closest('#authTipBtn')) { e.preventDefault(); safeLogin(); }
    });

    const pop = $('#keysPop');
    $('#btnKeys').addEventListener('click', e => {
      e.stopPropagation();
      pop.hidden = !pop.hidden;
    });
    document.addEventListener('click', e => {
      if (!pop.hidden && !e.target.closest('#keysPop') && !e.target.closest('#btnKeys')) pop.hidden = true;
    });

    $('#btnFocus').addEventListener('click', () => {
      document.body.classList.toggle('focus-mode');
      toast(document.body.classList.contains('focus-mode') ? '已进入专注模式，Esc 退出' : '已恢复');
    });
  }

  function bindKeys() {
    document.addEventListener('keydown', e => {
      const el = document.activeElement || {};
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '');
      if (e.key === 'Escape') {
        if (!$('#modalMask').hidden) { closeModal(); return; }
        if (!$('#panel').hidden) { closePanel(); return; }
        if (!$('#seMenu').hidden) { $('#seMenu').hidden = true; return; }
        if (!$('#ctxMenu').hidden) { $('#ctxMenu').hidden = true; return; }
        hideOffCtx();
        if (document.body.classList.contains('focus-mode')) { document.body.classList.remove('focus-mode'); return; }
      }
      /* 上下键切换搜索引擎：只在搜索框里生效（以前这里误判了 typing，永远进不来） */
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && el === $('#seInput')) {
        e.preventDefault();
        const list = state.set.search.list.slice();
        if (!list.length) return;
        let i = list.indexOf(state.set.search.engine);
        i = (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        setPath('search.engine', list[i]);
        syncEngineIcon();
        return;
      }
      if (e.key === '/' && !typing) { e.preventDefault(); $('#seInput').focus(); return; }
      if (e.ctrlKey && !e.shiftKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 's') { e.preventDefault(); openPanel('open'); return; }
        if (k === 'g' || k === ',') { e.preventDefault(); openPanel('theme'); return; }
        if (k === 'h') { e.preventDefault(); document.body.classList.toggle('focus-mode'); return; }
        if (k === 'f') { e.preventDefault(); const i = $('#seInput'); if (i) { i.focus(); i.select(); } return; }
      }
    });
  }

  function ensureYiyan() {
    let y = $('.yiyan');
    if (!state.set.layout.yiyan) {
      if (y) y.remove();
      syncYiyanHeight();      /* 关掉一言立刻把占位还回来 */
      return;
    }
    if (!y) {
      y = document.createElement('div');
      y.className = 'yiyan';
      y.textContent = '「 心之所向，素履以往。 」';
      document.body.appendChild(y);
    }
    syncYiyanHeight();        /* 开了才量高度、才占位 */
  }

  /* ---------------- 13. 启动 ---------------- */

  async function init() {
    /* 有脚本错误别静默吞掉：弹一次提示，省得在某个浏览器里「点了没反应」却查不出原因 */
    let errShown = false;
    window.addEventListener('error', ev => {
      if (errShown) return;
      errShown = true;
      try { toast('脚本出错：' + (ev.message || '')); } catch (e) { /* 忽略 */ }
    });

    /* 存储是异步的（扩展里走 chrome.storage.local），先把镜像读进来再渲染 */
    await storeLoad();
    loadIconMemo();
  loadShapeMemo();
      load();
    /* 壁纸文件夹清单是网络请求，异步补上，不拖慢首屏 */
    loadWallFolder().then(() => { renderWallGrid(); reflect(); });
    /* 以前选过壁纸文件夹（权限还在）就直接列目录，不用再靠 list.json */
    initWallFolder().then(() => {
      if (WALL_FS.items.length) { renderWallGrid(); reflect(); apply(); }
    });
    renderWallGrid();
    apply();
    renderSidebar();
    renderGrid();
    renderDock();
    renderWidgets();
    bindWidgets();
    bindOffCtx();
    bindSearch();
    bindSidebar();
    bindGrid();
    bindCtx();
    bindBgMenu();
    bindPanel();
    bindTopRight();
    bindKeys();
    bindWheel();
    renderEngineMenu();

    /* 云端账号：本地还留着 token 就验一下，验过把云端那份设置铺上来；
       只有服务端明确回 401（token 过期 / 换域名）才清 token 当没登录。
       网络抖动导致的失败保留 token，隔 8 秒自动再验两次，别把登录态误删。 */
    var verifyCloud = function (left) {
      if (!cloudOn() || !cloudToken()) return;
      api('/me').then(function (r) {
        state.session = { name: r.name, cloud: true };
        /* /me 已经把设置一起带回来了，不用再单独请求一次 */
        if (r.settings) adoptCloud(r.settings);
        cloudSynced = true;
        cloudFreshAt = Date.now();
        lastPushed = JSON.stringify(syncPayload());
      }).then(function () {
        refreshAll();
        reflect();
      }).catch(function (e) {
        if (e && e.status === 401) { setCloudToken(''); state.session = null; reflect(); return; }
        /* 网络抖动：先保留登录态（设置照常能改、能排队上传），后台隔 6 秒再验 */
        if (left > 0) setTimeout(function () { verifyCloud(left - 1); }, 6000);
      });
    };
    if (cloudOn() && cloudToken()) {
      /* 有 token 就先当作已登录，异步校验再补上用户名 / 404 时才登出，避免网络一抖就掉登录 */
      state.session = { name: (state.session && state.session.name) || '', cloud: true };
      verifyCloud(3);
    }

    /* 首屏自己对齐一次：别指望 window.load 一定在 init 之后来 */
    syncUiAxis();
    fitGrid();

    /* 关标签/切走时把最后一次改动落盘（save 有 120ms 防抖） */
    const flush = () => { clearTimeout(saveTimer); writeNow(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

    // 窗口尺寸变化：中轴与网格重新适配（自由排布时每行几列也跟着宽度变）
    let rzTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rzTimer);
      rzTimer = setTimeout(() => { syncUiAxis(); fitGrid(); syncCols(); }, 160);
    });
    window.addEventListener('load', () => { syncUiAxis(); fitGrid(); syncCols(); });

    /* Dock 一变（换行成两排、图标调大、显隐切换、加删项目）立刻重量高度，不靠定时器猜 */
    const dockEl = document.getElementById('dock');
    if (dockEl && window.ResizeObserver) {
      const ro = new ResizeObserver(() => syncDockHeight());
      ro.observe(dockEl);
      dockEl._dockRO = ro;
    }

    // 时钟
    tick(true);
    setInterval(tick, 1000);

    // 每次打开随机壁纸
    if (state.set.theme.randomWall && !state.set.theme.custom) {
      const pick = WALLS[Math.floor(Math.random() * WALLS.length)];
      state.set.theme.wall = pick.id;
      apply();
    }
    // 必应每日一图（排到首屏之后，别和第一帧抢网络）
    if (state.set.theme.bing) whenIdle(loadBing);

    // 设置面板底部显示版本号：两个浏览器里数字不一样，就说明其中一个跑的是旧缓存
    const vl = $('#verLine');
    if (vl) vl.textContent = 'X-jin v2.9.8 · 资源 ' + ASSET_VER;

    /* 老内核补 flex gap；页面有重绘（换图标、改设置、切分组）也跟着补一次 */
    gapFix(document.body);
    if (GAP_NEEDS_FIX && window.MutationObserver) {
      let moTimer = 0;
      new MutationObserver(() => {
        clearTimeout(moTimer);
        moTimer = setTimeout(() => gapFix(document.body), 120);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  async function loadBing() {
    try {
      const cache = JSON.parse(memGet('xjin-bing') || 'null');
      const today = new Date().toDateString();
      if (cache && cache.day === today && cache.url) {
        state.set.theme.custom = cache.url;
        apply();
        return;
      }
      const j = await fetch('https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN').then(r => r.json());
      const img = j && j.images && j.images[0];
      if (!img) return;
      const url = 'https://cn.bing.com' + img.url;
      memSet('xjin-bing', JSON.stringify({ day: today, url }));
      state.set.theme.custom = url;
      apply();
    } catch (e) { /* 离线时忽略 */ }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
