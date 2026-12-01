/* ============================================================
   极光玻璃 · 新标签页  newtab.js
   无框架、无构建。所有数据存本地（chrome.storage.local / localStorage）
   ============================================================ */
(() => {
  'use strict';

  /* ---------------- 图标库（线性玻璃风格 SVG） ---------------- */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6l4.6 4.6"/>',
    play: '<path d="M9.2 6.6l8.2 5.4-8.2 5.4z"/>',
    chat: '<path d="M4.8 6.6h14.4v9.2h-7.6l-4.4 3.4v-3.4h-2.4z"/>',
    heart: '<path d="M12 19.2s-6.8-4.2-6.8-8.6a3.7 3.7 0 0 1 6.8-2.2 3.7 3.7 0 0 1 6.8 2.2c0 4.4-6.8 8.6-6.8 8.6z"/>',
    bag: '<path d="M6.2 8.4h11.6l1.1 11.2H5.1z"/><path d="M9.1 8.4V7a2.9 2.9 0 0 1 5.8 0v1.4"/>',
    plane: '<path d="M20.2 3.8L3.8 10.4l6.4 2.6 2.6 6.4z"/><path d="M10.2 13l4.6-4.6"/>',
    music: '<circle cx="7.4" cy="16.9" r="2.3"/><circle cx="16.9" cy="15" r="2.3"/><path d="M9.7 16.9V6.6l9.5-2.1v10.5"/>',
    code: '<path d="M8.4 8.2L4.4 12l4 3.8M15.6 8.2l4 3.8-4 3.8M13.4 5.6l-2.8 12.8"/>',
    doc: '<path d="M6.4 4.4h7.4l3.8 3.8v11.4H6.4z"/><path d="M13.8 4.6v3.8h3.6M9 12.2h6M9 15.2h4.4"/>',
    pen: '<path d="M5.2 18.6l1-4.4 9.2-9.2a1.8 1.8 0 0 1 2.6 2.6l-9.2 9.2z"/><path d="M4.6 20.4h14.8"/>',
    spark: '<path d="M12 4.2l1.8 5.9 5.9 1.8-5.9 1.8-1.8 5.9-1.8-5.9L4.2 12l5.9-1.8z"/><path d="M18.4 16.2v3.2M16.8 17.8h3.2"/>',
    mail: '<path d="M4.4 7.4h15.2v9.4H4.4z"/><path d="M4.7 7.9L12 13.3l7.3-5.4"/>',
    globe: '<circle cx="12" cy="12" r="7.8"/><path d="M4.4 12h15.2M12 4.2c4.2 4.7 4.2 11 0 15.6M12 4.2c-4.2 4.7-4.2 11 0 15.6"/>',
    cloud: '<path d="M7 17.6a3.4 3.4 0 0 1 .3-6.8 4.7 4.7 0 0 1 9 1 3 3 0 0 1-.5 5.8z"/>',
    map: '<path d="M12 20s6-5.6 6-10a6 6 0 1 0-12 0c0 4.4 6 10 6 10z"/><circle cx="12" cy="10" r="2.2"/>',
    cal: '<rect x="4.4" y="5.4" width="15.2" height="13.8" rx="2"/><path d="M4.7 9.6h14.6M8.6 3.9v3M15.4 3.9v3"/>',
    note: '<path d="M5.4 4.4h13.2v15.2H5.4z"/><path d="M8.6 8.9h6.8M8.6 12.4h6.8M8.6 15.9h4.2"/>',
    cam: '<rect x="4.4" y="7" width="15.2" height="10.4" rx="2.6"/><circle cx="12" cy="12.2" r="2.9"/><path d="M9.2 6.9l1-1.8h3.6l1 1.8"/>',
    game: '<rect x="4" y="7.4" width="16" height="9.2" rx="4.1"/><path d="M9.2 10.4v3.2M7.6 12h3.2M15.6 11.2v1.7M14.8 12h1.7"/>',
    star: '<path d="M12.0 4.4 L13.94 9.33 L19.23 9.65 L15.14 13.02 L16.47 18.15 L12.0 15.3 L7.53 18.15 L8.86 13.02 L4.77 9.65 L10.06 9.33 Z"/>',
    book: '<path d="M5 5.4h6.4v14H5z"/><path d="M11.4 5.4H17.8v14h-6.4"/><path d="M7.6 8.8h1.8M7.6 12h1.8"/>',
    branch: '<circle cx="7.2" cy="6.6" r="1.9"/><circle cx="7.2" cy="17.4" r="1.9"/><circle cx="17" cy="10.8" r="1.9"/><path d="M7.2 8.5v6.9M9.1 10.8h5.9"/>',
    folder: '<path d="M4.6 7.2h5l1.6 2h8.2v9.4H4.6z"/>',
    link: '<path d="M10 13.9a3.7 3.7 0 0 0 5.2 0l2.4-2.4a3.7 3.7 0 0 0-5.2-5.2l-1 1"/><path d="M14 10.1a3.7 3.7 0 0 0-5.2 0l-2.4 2.4a3.7 3.7 0 0 0 5.2 5.2l1-1"/>',
    translate: '<path d="M4.4 6.2h8M8.4 6.2v2c0 3.2-1.7 5.6-4.2 7M6 9.8c1 2.6 3 4.2 6 4.7"/><path d="M12.6 18l3.6-9.2 3.6 9.2M13.9 15h4.6"/>',
    film: '<rect x="4.4" y="5.6" width="15.2" height="12.8" rx="2"/><path d="M8 5.8v12.4M16 5.8v12.4M4.6 9.6h14.8M4.6 14.4h14.8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };

  const COLORS = ['#00AEEC', '#7C6CF6', '#8CE3C9', '#FF6B81', '#FF9F45', '#FFD262', '#4C8DFF', '#B48BFF', '#E6E6E6', '#5FD3A0'];

  /* ---------------- 默认数据 ---------------- */
  const DEFAULT_APPS = [
    { n: '哔哩哔哩', u: 'https://www.bilibili.com', i: 'play', c: '#00AEEC', g: '常用', k: ['b站', 'bilibili', '哔哩'] },
    { n: '知乎', u: 'https://www.zhihu.com', i: 'chat', c: '#0084FF', g: '常用', k: ['zhihu'] },
    { n: '微博', u: 'https://weibo.com', i: 'star', c: '#E6162D', g: '常用', k: ['weibo'] },
    { n: '小红书', u: 'https://www.xiaohongshu.com', i: 'heart', c: '#FF2442', g: '常用', k: ['xhs', 'red'] },
    { n: '淘宝', u: 'https://www.taobao.com', i: 'bag', c: '#FF5000', g: '常用', k: ['taobao'] },
    { n: '京东', u: 'https://www.jd.com', i: 'bag', c: '#E1251B', g: '常用', k: ['jd', 'jingdong'] },
    { n: '飞书', u: 'https://www.feishu.cn', i: 'plane', c: '#3370FF', g: '常用', k: ['feishu', 'lark'] },
    { n: '网易云音乐', u: 'https://music.163.com', i: 'music', c: '#C20C0C', g: '常用', k: ['网易云', 'music'] },
    { n: 'GitHub', u: 'https://github.com', i: 'branch', c: '#A6B0BC', g: '工具', k: ['gh', 'github'] },
    { n: 'Notion', u: 'https://www.notion.so', i: 'doc', c: '#E6E6E6', g: '工具', k: [] },
    { n: 'Figma', u: 'https://www.figma.com', i: 'pen', c: '#A259FF', g: '工具', k: ['设计'] },
    { n: '豆包', u: 'https://www.doubao.com', i: 'spark', c: '#7C6CF6', g: '工具', k: ['doubao', 'ai'] },
    { n: '高德地图', u: 'https://www.amap.com', i: 'map', c: '#0091FF', g: '工具', k: ['地图', 'amap'] },
    { n: 'YouTube', u: 'https://www.youtube.com', i: 'play', c: '#FF3B30', g: '影音', k: ['油管', 'yt'] },
    { n: 'Spotify', u: 'https://open.spotify.com', i: 'music', c: '#1DB954', g: '影音', k: [] },
    { n: '豆瓣', u: 'https://www.douban.com', i: 'book', c: '#2E963B', g: '影音', k: ['douban', '豆瓣电影'] },
    { n: 'MDN', u: 'https://developer.mozilla.org', i: 'book', c: '#7FB2FF', g: '学习', k: ['文档'] },
    { n: '掘金', u: 'https://juejin.cn', i: 'code', c: '#1E80FF', g: '学习', k: ['juejin'] },
    { n: '维基百科', u: 'https://zh.wikipedia.org', i: 'globe', c: '#C9C9C9', g: '学习', k: ['wiki'] },
    { n: '少数派', u: 'https://sspai.com', i: 'star', c: '#D13C3C', g: '学习', k: ['sspai'] }
  ];

  /* 精选网址库：只参与搜索直达，不占图标位 */
  const HOT_SITES = [
    ['百度', 'https://www.baidu.com', 'search', '#4E6EF2', '百度搜索'],
    ['必应', 'https://www.bing.com', 'search', '#0F8CFF', ''],
    ['Google', 'https://www.google.com', 'search', '#4285F4', '谷歌'],
    ['天猫', 'https://www.tmall.com', 'bag', '#FF0036', ''],
    ['拼多多', 'https://www.pinduoduo.com', 'bag', '#E22E26', 'pdd'],
    ['美团', 'https://www.meituan.com', 'bag', '#FFD100', '外卖'],
    ['饿了么', 'https://www.ele.me', 'bag', '#0085FF', '外卖'],
    ['大众点评', 'https://www.dianping.com', 'star', '#FF6633', ''],
    ['12306', 'https://www.12306.cn', 'plane', '#2B7BD8', '火车票 高铁'],
    ['携程', 'https://www.ctrip.com', 'plane', '#1B6FD8', '机票 酒店'],
    ['飞猪', 'https://www.fliggy.com', 'plane', '#FF6A00', ''],
    ['爱奇艺', 'https://www.iqiyi.com', 'film', '#00BE06', ''],
    ['腾讯视频', 'https://v.qq.com', 'film', '#FF7E00', ''],
    ['优酷', 'https://www.youku.com', 'film', '#1F7BF2', ''],
    ['芒果TV', 'https://www.mgtv.com', 'film', '#FF6600', ''],
    ['QQ音乐', 'https://y.qq.com', 'music', '#31C27C', ''],
    ['喜马拉雅', 'https://www.ximalaya.com', 'music', '#F86442', '播客'],
    ['微信读书', 'https://weread.qq.com', 'book', '#3B7CFF', ''],
    ['语雀', 'https://www.yuque.com', 'doc', '#00B96B', '笔记'],
    ['腾讯文档', 'https://docs.qq.com', 'doc', '#2E7DF6', ''],
    ['石墨文档', 'https://shimo.im', 'doc', '#1496E0', ''],
    ['阿里云', 'https://www.aliyun.com', 'cloud', '#FF6A00', ''],
    ['腾讯云', 'https://cloud.tencent.com', 'cloud', '#00A3FF', ''],
    ['Stack Overflow', 'https://stackoverflow.com', 'code', '#F48024', 'so'],
    ['npm', 'https://www.npmjs.com', 'code', '#CB3837', ''],
    ['PyPI', 'https://pypi.org', 'code', '#3775A9', ''],
    ['arXiv', 'https://arxiv.org', 'doc', '#B31B1B', '论文'],
    ['36氪', 'https://36kr.com', 'star', '#5B5BEF', ''],
    ['虎嗅', 'https://www.huxiu.com', 'star', '#E22C2C', ''],
    ['机器之心', 'https://www.jiqizhixin.com', 'spark', '#7C6CF6', 'ai'],
    ['什么值得买', 'https://www.smzdm.com', 'bag', '#FF6A00', ''],
    ['丁香医生', 'https://dxy.com', 'heart', '#00A6A7', ''],
    ['BOSS直聘', 'https://www.zhipin.com', 'chat', '#00BEBE', '招聘'],
    ['Airbnb', 'https://www.airbnb.cn', 'globe', '#FF5A5F', ''],
    ['Booking', 'https://www.booking.com', 'globe', '#003580', ''],
    ['DeepL 翻译', 'https://www.deepl.com', 'translate', '#0F2B46', '翻译'],
    ['X', 'https://x.com', 'globe', '#E6E6E6', '推特 twitter'],
    ['Reddit', 'https://www.reddit.com', 'chat', '#FF4500', ''],
    ['Discord', 'https://discord.com', 'chat', '#5865F2', ''],
    ['Steam', 'https://store.steampowered.com', 'game', '#1B2838', '游戏']
  ].map(([n, u, i, c, k]) => ({ n, u, i, c, g: '精选', k: k ? [k] : [] }));

  // 只保留必应与百度两种搜索
  const ENGINES = {
    bing: q => 'https://www.bing.com/search?q=' + encodeURIComponent(q),
    baidu: q => 'https://www.baidu.com/s?wd=' + encodeURIComponent(q)
  };

  const CITY_COORDS = {
    '成都': [30.66, 104.07], '北京': [39.90, 116.41], '上海': [31.23, 121.47],
    '深圳': [22.54, 114.06], '广州': [23.13, 113.26], '杭州': [30.27, 120.15],
    '重庆': [29.56, 106.55], '武汉': [30.59, 114.31], '西安': [34.26, 108.94],
    '南京': [32.06, 118.80], '苏州': [31.30, 120.60], '天津': [39.13, 117.20],
    '长沙': [28.23, 112.94], '青岛': [36.07, 120.38], '厦门': [24.48, 118.09],
    '昆明': [25.04, 102.71], '大连': [38.91, 121.61], '郑州': [34.75, 113.63]
  };

  const WCODE = {
    0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '雾凇',
    51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '冻雨', 57: '冻雨',
    61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒',
    80: '阵雨', 81: '阵雨', 82: '强阵雨', 85: '阵雪', 86: '阵雪',
    95: '雷阵雨', 96: '雷暴冰雹', 99: '雷暴冰雹'
  };

  const DEFAULT_SETTINGS = {
    wall: 'silk', customWall: '', wallRandom: false, iconStyle: 'smartisan', theme: 'light',
    bingDaily: false, bing: null, iconSource: 'glyph',
    dim: 55, wallBlur: 0, icon: 64, radius: 18, blur: 26,
    widgets: true, dock: true, engine: 'bing', city: '成都', bookmarks: false
  };

  /* ---------------- 本地存储适配 ---------------- */
  const KEY = 'aurora-glass-v1';
  const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  const store = {
    async get() {
      if (hasChromeStorage) {
        return await new Promise(res => chrome.storage.local.get(KEY, o => res(o[KEY] || null)));
      }
      try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
    },
    async set(data) {
      if (hasChromeStorage) {
        return await new Promise(res => chrome.storage.local.set({ [KEY]: data }, res));
      }
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 容量超限 */ }
    }
  };

  /* ---------------- 状态 ---------------- */
  const state = {
    settings: { ...DEFAULT_SETTINGS },
    apps: [],
    note: '',
    group: '全部',
    editingId: null,
    ctxId: null,
  };

  const $ = s => document.querySelector(s);
  const el = {
    clock: $('#clock'), dateText: $('#dateText'), lunarText: $('#lunarText'), weekText: $('#weekText'),
    searchWrap: $('#searchWrap'), searchBox: $('#searchBox'), searchInput: $('#searchInput'),

    widgets: $('#widgets'), appGrid: $('#appGrid'), tabs: $('#tabs'), empty: $('#emptyTips'),
    dock: $('#dock'), bgWall: $('#bgWall'), bgDim: $('#bgDim'),
    drawer: $('#drawer'), drawerMask: $('#drawerMask'),
    calGrid: $('#calGrid'), calTitle: $('#calTitle'),
    noteInput: $('#noteInput'), noteHint: $('#noteHint'),
    temp: $('#temp'), cond: $('#cond'), weatherMeta: $('#weatherMeta'),
    weatherBars: $('#weatherBars'), weatherHours: $('#weatherHours'), weatherFoot: $('#weatherFoot'), cityName: $('#cityName'),
    ctx: $('#ctxMenu'), modalMask: $('#modalMask'), modalTitle: $('#modalTitle'),
    appName: $('#appName'), appUrl: $('#appUrl'), appGroup: $('#appGroup'),
    iconPicker: $('#iconPicker'), colorPicker: $('#colorPicker'), previewTile: $('#previewTile'),
    btnDeleteApp: $('#btnDeleteApp'), btnSaveApp: $('#btnSaveApp'), toast: $('#toast')
  };

  /* ---------------- 小工具 ---------------- */
  let toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    requestAnimationFrame(() => el.toast.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
      setTimeout(() => { el.toast.hidden = true; }, 260);
    }, 1800);
  }

  function iconSvg(id) {
    return '<svg viewBox="0 0 24 24">' + (ICONS[id] || ICONS.globe) + '</svg>';
  }

  function uid() {
    return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  }

  function normalizeUrl(u) {
    u = (u || '').trim();
    if (!u) return '';
    if (/^\w+:\/\//.test(u)) return u;
    return 'https://' + u.replace(/^\/+/, '');
  }

  function openUrl(u) { window.location.href = u; }

  /* ---------------- 持久化 ---------------- */
  let saveTimer = null;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      store.set({ settings: state.settings, apps: state.apps, note: state.note });
    }, 220);
  }

  async function load() {
    const data = await store.get();
    if (data) {
      state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
      if (!ENGINES[state.settings.engine]) state.settings.engine = 'bing';
      // 已有配置但还没选过图标风格：升级到「锤子拟物」一次（之后可自由切换）
      if (data.settings && !data.settings.iconStylePicked) {
        if (data.settings.iconStyle === 'skeuo' || !data.settings.iconStyle) {
          state.settings.iconStyle = 'smartisan';
        }
        state.settings.iconStylePicked = true;
        persist();
      }
      // 老用户第一次升级：默认给到亮色玻璃 + 丝带壁纸（之后可自由切换）
      if (data.settings && !('theme' in data.settings)) {
        state.settings.theme = 'light';
        if (!data.settings.customWall && !data.settings.bingDaily &&
            ['aurora', 'nebula', 'city', 'flow'].includes(state.settings.wall)) {
          state.settings.wall = 'silk';
        }
        persist();
      }
      state.apps = Array.isArray(data.apps) && data.apps.length
        ? data.apps
        : DEFAULT_APPS.map(a => ({ id: uid(), name: a.n, url: a.u, icon: a.i, tint: a.c, group: a.g, keys: a.k }));
      state.note = data.note || '';
    } else {
      state.settings = { ...DEFAULT_SETTINGS };
      state.apps = DEFAULT_APPS.map(a => ({ id: uid(), name: a.n, url: a.u, icon: a.i, tint: a.c, group: a.g, keys: a.k }));
      state.note = '';
      persist();
    }
  }

  /* ---------------- 时钟与日期 ---------------- */
  let lunarFmt = null;
  try {
    lunarFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' });
  } catch (e) { lunarFmt = null; }


  /* 农历：月名 + 中文日名（初一…三十），用于月历每格 */
  const LUNAR_DAY_CN = ['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十',
    '十一','十二','十三','十四','十五','十六','十七','十八','十九','二十',
    '廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];
  function lunarOf(date) {
    if (!lunarFmt) return null;
    try {
      const parts = lunarFmt.formatToParts(date);
      const month = (parts.find(p => p.type === 'month') || {}).value || '';
      const dayNum = parseInt((parts.find(p => p.type === 'day') || {}).value, 10);
      if (!month || !dayNum) return null;
      return { month, dayNum, dayText: LUNAR_DAY_CN[dayNum - 1] || '' };
    } catch (e) { return null; }
  }

  let lastMinute = -1;
  function tick() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    el.clock.textContent = `${hh}:${mm}:${ss}`;
    if (d.getMinutes() !== lastMinute) {
      lastMinute = d.getMinutes();
      el.dateText.textContent = `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
      el.weekText.textContent = '星期' + '日一二三四五六'[d.getDay()];
      if (lunarFmt) {
        try { el.lunarText.textContent = '农历 ' + lunarFmt.format(d); }
        catch (e) { el.lunarText.textContent = ''; }
      }
      renderCalendar();
    }
  }

  /* ---------------- 设置应用 ---------------- */
  const WALL_IMAGES = {
    silk: 'assets/wall-silk.jpg',
    aurora: 'assets/wall-aurora.jpg',
    nebula: 'assets/wall-nebula.jpg',
    dawn: 'assets/wall-dawn.jpg',
    city: 'assets/wall-city.jpg',
    ink: 'assets/wall-ink.jpg',
    flow: 'assets/wall-flow.jpg'
  };

  /* 判断色值深浅：浅色底用深色图标线条 */
  function isLightColor(hex) {
    const m = /^#?([a-f0-9]{6})$/i.exec(hex || '');
    if (!m) return false;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 195;
  }

  function applySettings() {
    const s = state.settings;
    document.body.style.setProperty('--dim', (s.dim / 100).toFixed(2));
    document.body.style.setProperty('--wall-blur', s.wallBlur + 'px');
    document.body.style.setProperty('--icon', s.icon + 'px');
    document.body.style.setProperty('--tile-radius', s.radius + 'px');
    document.body.style.setProperty('--blur', s.blur + 'px');

    const bingOn = !!(s.bingDaily && s.bing && s.bing.url);
    const wallImg = bingOn ? s.bing.url : (s.customWall || WALL_IMAGES[s.wall] || WALL_IMAGES.aurora);
    el.bgWall.style.backgroundImage = `url("${wallImg}")`;
    el.bgWall.style.backgroundSize = 'cover';

    el.widgets.classList.toggle('is-hidden', !s.widgets);
    el.dock.classList.toggle('is-hidden', !s.dock);

    // 抽屉控件回填
    $('#rngDim').value = s.dim; $('#valDim').textContent = s.dim;
    $('#rngWallBlur').value = s.wallBlur; $('#valWallBlur').textContent = s.wallBlur;
    $('#rngIcon').value = s.icon; $('#valIcon').textContent = s.icon;
    $('#rngRadius').value = s.radius; $('#valRadius').textContent = s.radius;
    $('#rngBlur').value = s.blur; $('#valBlur').textContent = s.blur;
    $('#chkWidgets').checked = s.widgets;
    $('#chkDock').checked = s.dock;
    $('#selEngine').value = s.engine;
    document.querySelectorAll('#engineSwitch .eng-btn').forEach(b => b.classList.toggle('is-on', b.dataset.engine === s.engine));
    $('#inpCity').value = s.city;
    $('#chkBookmarks').checked = !!s.bookmarks;
    el.cityName.textContent = s.city;

    const themeLight = s.theme !== 'dark';
    document.body.classList.toggle('theme-light', themeLight);
    // 亮色主题配深色内置壁纸时，壁纸上的文字转白，保证可读
    const darkWalls = ['aurora', 'nebula', 'city'];
    // 必应/自定义照片壁纸明暗不可控，统一按深色壁纸处理（文字转白）
    const darkWall = themeLight && (bingOn || !!s.customWall || darkWalls.includes(s.wall));
    document.body.classList.toggle('dark-wall', darkWall);
    document.body.classList.toggle('style-skeuo', s.iconStyle === 'skeuo');
    document.body.classList.toggle('style-smartisan', s.iconStyle === 'smartisan');
    document.querySelectorAll('#themeSeg .seg-btn').forEach(b => b.classList.toggle('is-on', b.dataset.theme === (s.theme || 'light')));
    document.body.classList.toggle('light-wall', !s.customWall && !bingOn && (s.wall === 'ink' || s.wall === 'dawn'));
    document.body.classList.toggle('bing-wall', bingOn);
    document.querySelectorAll('.seg-btn[data-wall]').forEach(b => b.classList.toggle('is-on', b.dataset.wall === s.wall && !s.customWall && !bingOn));
    document.querySelectorAll('.wall-item[data-wall]').forEach(b => b.classList.toggle('is-on', b.dataset.wall === s.wall && !s.customWall && !bingOn));
    const uploadTile = document.querySelector('.wall-item.upload');
    if (uploadTile) uploadTile.classList.toggle('is-on', !!s.customWall && !bingOn);
    document.querySelectorAll('#iconStyleSeg .seg-btn').forEach(b => b.classList.toggle('is-on', b.dataset.style === s.iconStyle));
    $('#chkWallRandom').checked = !!s.wallRandom;
    $('#inpWallUrl').value = s.customWall && /^https?:/i.test(s.customWall) ? s.customWall : '';
    $('#chkBingDaily').checked = !!s.bingDaily;
    document.querySelectorAll('#iconSourceSeg .seg-btn').forEach(b => b.classList.toggle('is-on', b.dataset.source === s.iconSource));
    renderBingInfo();
    renderFavNote();
  }

  /* ---------------- 应用网格 ---------------- */
  function groups() {
    const list = [];
    state.apps.forEach(a => { if (a.group && !list.includes(a.group)) list.push(a.group); });
    return ['全部', ...list];
  }

  function renderTabs() {
    el.tabs.innerHTML = groups().map(g =>
      `<button class="tab${g === state.group ? ' is-on' : ''}" data-group="${escapeHtml(g)}">${escapeHtml(g)}</button>`
    ).join('');
    el.tabs.querySelectorAll('.tab').forEach(btn => {
      btn.addEventListener('click', () => { state.group = btn.dataset.group; renderTabs(); renderApps(); });
    });
  }

  function appTile(app) {
    const useFav = state.settings.iconSource === 'favicon' && !!app.favicon;
    return `<div class="tile" draggable="true" data-id="${app.id}" tabindex="0" title="${escapeHtml(app.name)}">
      <div class="tile-icon${useFav ? ' has-fav' : ''}" style="--tint:${app.tint || '#7fe0cf'};--glyph:${isLightColor(app.tint) ? '#1d2733' : '#ffffff'}">
        ${useFav ? `<img class="fav-img" src="${app.favicon}" alt="">` : ''}
        <span class="tile-glyph">${iconSvg(app.icon)}</span>
      </div>
      <span class="tile-name">${escapeHtml(app.name)}</span>
    </div>`;
  }

  function renderApps() {
    const list = state.group === '全部' ? state.apps : state.apps.filter(a => a.group === state.group);
    el.appGrid.innerHTML = list.map(appTile).join('');
    el.empty.hidden = list.length > 0;

    el.appGrid.querySelectorAll('.tile[data-id]').forEach(tile => {
      const id = tile.dataset.id;
      const app = state.apps.find(a => a.id === id);
      tile.addEventListener('click', () => openUrl(app.url));
      tile.addEventListener('keydown', e => { if (e.key === 'Enter') openUrl(app.url); });
      tile.addEventListener('contextmenu', e => openCtx(e, id));
      tile.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/plain', id);
        e.dataTransfer.effectAllowed = 'move';
        tile.classList.add('is-dragging');
      });
      tile.addEventListener('dragend', () => tile.classList.remove('is-dragging'));
      tile.addEventListener('dragover', e => { e.preventDefault(); tile.classList.add('is-over'); });
      tile.addEventListener('dragleave', () => tile.classList.remove('is-over'));
      tile.addEventListener('drop', e => {
        e.preventDefault();
        tile.classList.remove('is-over');
        reorder(e.dataTransfer.getData('text/plain'), id);
      });
    });

  }

  function reorder(fromId, toId) {
    if (!fromId || fromId === toId) return;
    const from = state.apps.findIndex(a => a.id === fromId);
    const to = state.apps.findIndex(a => a.id === toId);
    if (from < 0 || to < 0) return;
    const [item] = state.apps.splice(from, 1);
    state.apps.splice(to, 0, item);
    persist(); renderApps();
  }

  /* ---------------- 图标右键菜单 ---------------- */
  function openCtx(e, id) {
    e.preventDefault();
    state.ctxId = id;
    el.ctx.hidden = false;
    const w = 140, h = 132;
    el.ctx.style.left = Math.min(e.clientX, window.innerWidth - w - 12) + 'px';
    el.ctx.style.top = Math.min(e.clientY, window.innerHeight - h - 12) + 'px';
  }
  function closeCtx() { el.ctx.hidden = true; state.ctxId = null; }

  el.ctx.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      const id = state.ctxId;
      const app = state.apps.find(a => a.id === id);
      closeCtx();
      if (!app) return;
      if (act === 'open') openUrl(app.url);
      if (act === 'edit') openModal(app);
      if (act === 'remove') {
        state.apps = state.apps.filter(a => a.id !== id);
        persist(); renderApps(); renderDock(); toast('已删除「' + app.name + '」');
      }
    });
  });

  /* ---------------- 添加 / 编辑弹窗 ---------------- */
  let draft = { icon: 'globe', tint: COLORS[0] };

  function buildPickers() {
    el.iconPicker.innerHTML = Object.keys(ICONS).map(k =>
      `<button class="icon-opt" data-icon="${k}" title="${k}">${iconSvg(k)}</button>`
    ).join('');
    el.colorPicker.innerHTML = COLORS.map(c =>
      `<button class="color-opt" data-color="${c}" style="background:${c}"></button>`
    ).join('');

    el.iconPicker.querySelectorAll('.icon-opt').forEach(b => {
      b.addEventListener('click', () => { draft.icon = b.dataset.icon; syncPickers(); });
    });
    el.colorPicker.querySelectorAll('.color-opt').forEach(b => {
      b.addEventListener('click', () => { draft.tint = b.dataset.color; syncPickers(); });
    });
  }

  function syncPickers() {
    el.iconPicker.querySelectorAll('.icon-opt').forEach(b => b.classList.toggle('is-on', b.dataset.icon === draft.icon));
    el.colorPicker.querySelectorAll('.color-opt').forEach(b => b.classList.toggle('is-on', b.dataset.color === draft.tint));
    el.previewTile.style.setProperty('--tint', draft.tint);
    el.previewTile.style.setProperty('--glyph', isLightColor(draft.tint) ? '#1d2733' : '#ffffff');
    el.previewTile.querySelector('.tile-glyph').innerHTML = iconSvg(draft.icon);
  }

  function openModal(app) {
    state.editingId = app ? app.id : null;
    draft = { icon: app ? app.icon : 'globe', tint: app ? app.tint : COLORS[Math.floor(Math.random() * COLORS.length)] };
    el.modalTitle.textContent = app ? '编辑图标' : '添加图标';
    el.appName.value = app ? app.name : '';
    el.appUrl.value = app ? app.url : '';
    el.appGroup.value = app ? app.group : (state.group === '全部' ? '常用' : state.group);
    el.btnDeleteApp.hidden = !app;
    // 分组候选
    const dl = $('#groupList');
    dl.innerHTML = groups().filter(g => g !== '全部').map(g => `<option value="${escapeHtml(g)}"></option>`).join('');
    syncPickers();
    el.modalMask.hidden = false;
    setTimeout(() => el.appName.focus(), 60);
  }
  function closeModal() { el.modalMask.hidden = true; state.editingId = null; }

  el.btnSaveApp.addEventListener('click', () => {
    const name = el.appName.value.trim() || '未命名';
    const url = normalizeUrl(el.appUrl.value);
    if (!url) { toast('请填写网址'); el.appUrl.focus(); return; }
    const group = el.appGroup.value.trim() || '常用';
    if (state.editingId) {
      const app = state.apps.find(a => a.id === state.editingId);
      if (app) Object.assign(app, { name, url, icon: draft.icon, tint: draft.tint, group });
    } else {
      state.apps.push({ id: uid(), name, url, icon: draft.icon, tint: draft.tint, group, keys: [] });
      state.group = '全部';
    }
    persist(); renderTabs(); renderApps(); renderDock(); closeModal(); toast('已保存');
  });

  el.btnDeleteApp.addEventListener('click', () => {
    state.apps = state.apps.filter(a => a.id !== state.editingId);
    persist(); renderTabs(); renderApps(); renderDock(); closeModal(); toast('已删除');
  });

  $('#btnModalClose').addEventListener('click', closeModal);
  $('#btnCancelApp').addEventListener('click', closeModal);
  el.modalMask.addEventListener('click', e => { if (e.target === el.modalMask) closeModal(); });
  $('#btnAddApp').addEventListener('click', () => openModal(null));

  /* ---------------- 底部 Dock ---------------- */
  function renderDock() {
    const favs = state.apps.slice(0, 6);
    el.dock.innerHTML = favs.map(a => {
      const useFav = state.settings.iconSource === 'favicon' && !!a.favicon;
      return `<a class="dock-item${useFav ? ' has-fav' : ''}" href="${escapeHtml(a.url)}" title="${escapeHtml(a.name)}">
        ${useFav ? `<img class="fav-img" src="${a.favicon}" alt="">` : ''}
        ${iconSvg(a.icon)}
        <span class="dock-label">${escapeHtml(a.name)}</span>
      </a>`;
    }).join('') +
      `<span class="dock-sep"></span>
       <button class="dock-item" id="dockSettings" title="设置">${iconSvg('plus')}<span class="dock-label">添加 / 设置</span></button>`;
    const btn = document.getElementById('dockSettings');
    if (btn) btn.addEventListener('click', openDrawer);
  }

  /* ---------------- 搜索 ---------------- */
  function buildIndex() {
    const items = state.apps.map(a => ({ name: a.name, url: a.url, icon: a.icon, tint: a.tint, keys: a.keys || [], tag: '我的' }));
    HOT_SITES.forEach(s => items.push({ name: s.n, url: s.u, icon: s.i, tint: s.c, keys: s.k, tag: '' }));

    // 书签（需授权）
    if (state.settings.bookmarks && typeof chrome !== 'undefined' && chrome.bookmarks) {
      try {
        chrome.bookmarks.getTree(tree => {
          const walk = nodes => nodes.forEach(n => {
            if (n.url) items.push({ name: n.title || n.url, url: n.url, icon: 'link', tint: '#8FE9D6', keys: [], tag: '书签' });
            if (n.children) walk(n.children);
          });
          walk(tree);
        });
      } catch (e) { /* ignore */ }
    }
    // 常用站点（topSites）
    if (typeof chrome !== 'undefined' && chrome.topSites) {
      try {
        chrome.topSites.get(list => {
          list.slice(0, 30).forEach(t => {
            const host = (() => { try { return new URL(t.url).hostname.replace(/^www\./, ''); } catch (e) { return t.url; } })();
            if (!items.some(x => x.url === t.url)) {
              items.push({ name: t.title || host, url: t.url, icon: 'globe', tint: '#8FE9D6', keys: [], tag: '常去' });
            }
          });
        });
      } catch (e) { /* ignore */ }
    }
    return items;
  }

  let index = [];
  function refreshIndex() { index = buildIndex(); }

  function searchItems(q) {
    q = q.trim().toLowerCase();
    if (!q) {
      return state.apps.slice(0, 8).map(a => ({ name: a.name, url: a.url, icon: a.icon, tint: a.tint, tag: '常用' }));
    }
    const scored = [];
    index.forEach(it => {
      const name = it.name.toLowerCase();
      const url = it.url.toLowerCase();
      let score = -1;
      if (name === q) score = 100;
      else if (name.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 60;
      else if ((it.keys || []).some(k => k.toLowerCase().includes(q))) score = 55;
      else if (url.includes(q)) score = 40;
      if (score > 0) scored.push({ ...it, score });
    });
    scored.sort((a, b) => b.score - a.score);
    // 去重
    const seen = new Set();
    return scored.filter(x => {
      const k = x.url.replace(/\/$/, '');
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).slice(0, 8);
  }

  function looksLikeUrl(q) {
    return /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(q.trim()) && !q.includes(' ');
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function engineName() {
    return { bing: '必应', baidu: '百度' }[state.settings.engine] || '必应';
  }

  function doSearch() {
    const q = el.searchInput.value.trim();
    if (!q) return;
    if (looksLikeUrl(q)) { openUrl(normalizeUrl(q)); return; }
    openUrl((ENGINES[state.settings.engine] || ENGINES.bing)(q));
  }

  el.searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); doSearch(); }
    else if (e.key === 'Escape') { el.searchInput.blur(); }
  });

  // 搜索栏内的必应 / 百度切换
  document.querySelectorAll('#engineSwitch .eng-btn').forEach(b => b.addEventListener('click', () => {
    state.settings.engine = b.dataset.engine;
    persist();
    applySettings();
    el.searchInput.focus();
  }));

  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === '/' && !typing) { e.preventDefault(); el.searchInput.focus(); el.searchInput.select(); return; }
    if (e.key === 'Escape') {
      if (!el.modalMask.hidden) closeModal();
      else if (el.drawer.classList.contains('open')) closeDrawer();
      else closeCtx();
    }
  });

  /* ---------------- 日历 ---------------- */
  let viewYear, viewMonth;
  function renderCalendar() {
    const now = new Date();
    if (viewYear === undefined) { viewYear = now.getFullYear(); viewMonth = now.getMonth(); }
    el.calTitle.textContent = `${viewYear} 年 ${viewMonth + 1} 月`;

    const first = new Date(viewYear, viewMonth, 1);
    const startPad = (first.getDay() + 6) % 7; // 周一为第一天
    const days = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevDays = new Date(viewYear, viewMonth, 0).getDate();

    let cells = '';
    for (let i = startPad - 1; i >= 0; i--) cells += `<span class="cal-cell dim"><b>${prevDays - i}</b></span>`;
    for (let d = 1; d <= days; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      const isToday = d === now.getDate() && viewMonth === now.getMonth() && viewYear === now.getFullYear();
      const dayIdx = dt.getDay();
      const cls = 'cal-cell' + (isToday ? ' today' : '') + (dayIdx === 0 || dayIdx === 6 ? ' weekend' : '');
      const lu = lunarOf(dt);
      // 农历初一显示月名（如「十月」/「闰二月」），其余显示日名（初二…三十）
      const luText = lu ? (lu.dayNum === 1 ? lu.month : lu.dayText) : '';
      const tip = lu ? `农历 ${lu.month}${lu.dayText}` : '';
      cells += `<span class="${cls}" title="${tip}"><b>${d}</b>${luText ? `<i class="cal-lunar">${luText}</i>` : ''}</span>`;
    }
    const total = Math.ceil((startPad + days) / 7) * 7;
    for (let d = 1; d <= total - startPad - days; d++) cells += `<span class="cal-cell dim"><b>${d}</b></span>`;
    el.calGrid.innerHTML = cells;
  }

  $('#calPrev').addEventListener('click', () => {
    viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } renderCalendar();
  });
  $('#calNext').addEventListener('click', () => {
    viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } renderCalendar();
  });

  /* ---------------- 便签 ---------------- */
  function bindNote() {
    el.noteInput.value = state.note;
    let t = null;
    el.noteInput.addEventListener('input', () => {
      state.note = el.noteInput.value;
      persist();
      el.noteHint.textContent = '输入中…';
      el.noteHint.classList.remove('flash');
      clearTimeout(t);
      t = setTimeout(() => {
        el.noteHint.textContent = '已保存';
        el.noteHint.classList.add('flash');
        setTimeout(() => el.noteHint.classList.remove('flash'), 900);
      }, 600);
    });
  }

  /* ---------------- 天气 ---------------- */
  let weatherBusy = false;

  async function geocode(city) {
    if (CITY_COORDS[city]) return CITY_COORDS[city];
    try {
      const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' +
        encodeURIComponent(city) + '&count=1&language=zh&format=json', { cache: 'no-store' });
      const j = await r.json();
      if (j.results && j.results[0]) return [j.results[0].latitude, j.results[0].longitude];
    } catch (e) { /* ignore */ }
    return CITY_COORDS['成都'];
  }

  // 天气码 → 拟物图标类型
  function wKind(code) {
    if (code === 0 || code === 1) return 'sun';
    if (code === 2) return 'suncloud';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if (code >= 95) return 'thunder';
    return 'cloud';
  }
  const WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function renderWeather(data) {
    if (!data) return;
    el.temp.textContent = Math.round(data.temp);
    el.cond.textContent = data.cond;
    el.weatherMeta.textContent = `湿度 ${data.humidity}% · 风 ${data.wind} km/h`;
    const hours = data.hourly || [];
    el.weatherHours.innerHTML = hours.map(h => `<div class="whour"><div class="wh-t">${h.h}</div><div class="wh-v">${Math.round(h.t)}°</div></div>`).join('');
    const days = data.daily || [];
    el.weatherBars.innerHTML = days.map(d => {
      const k = wKind(d.code);
      return `<div class="wday">
        <div class="wd-lbl">${d.label}</div>
        <span class="wico t-${k}" aria-hidden="true"></span>
        <div class="wd-temp"><b>${Math.round(d.max)}°</b><em>${Math.round(d.min)}°</em></div>
      </div>`;
    }).join('');
    el.weatherFoot.textContent = `数据来源 Open-Meteo · ${data.updated} 更新`;
  }

  function demoWeather() {
    const now = new Date().getHours();
    const base = [12, 11, 10, 9, 9, 10, 12, 14, 16, 18, 20, 21, 22, 22, 21, 20, 18, 17, 16, 15, 14, 13, 12, 12];
    const demoCodes = [2, 1, 61, 3, 0];
    const demoMax = [21, 23, 18, 20, 22];
    const demoMin = [16, 17, 14, 15, 16];
    renderWeather({
      temp: 16, cond: '多云', humidity: 62, wind: 9.4,
      hourly: [0, 1, 2, 3, 4].map(k => ({ h: String((now + k) % 24).padStart(2, '0') + ':00', t: base[(now + k) % 24] })),
      daily: demoCodes.map((c, i) => {
        const d = new Date(); d.setDate(d.getDate() + i);
        return {
          label: i === 0 ? '今天' : (i === 1 ? '明天' : WEEK_CN[d.getDay()]),
          code: c, max: demoMax[i], min: demoMin[i]
        };
      }),
      updated: '示例数据'
    });
    el.weatherFoot.textContent = '天气接口未连接，显示示例数据';
  }

  async function loadWeather() {
    if (weatherBusy) return;
    weatherBusy = true;
    try {
      const [lat, lon] = await geocode(state.settings.city);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m' +
        '&hourly=temperature_2m' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
        '&forecast_days=5&timezone=auto';
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) throw new Error('weather http ' + r.status);
      const j = await r.json();
      const cur = j.current;
      const dly = j.daily || {};
      const hly = j.hourly || {};
      const nowIdx = (() => {
        const t = (hly.time || []).findIndex(x => new Date(x).getTime() >= Date.now() - 3600 * 1000);
        return t < 0 ? 0 : t;
      })();
      const hourly = (hly.temperature_2m || []).slice(nowIdx, nowIdx + 5).map((t, i) => ({
        h: (hly.time[nowIdx + i] || '').slice(11, 16),
        t: t
      }));
      const daily = (dly.time || []).slice(0, 5).map((t, i) => {
        const d = new Date(t);
        return {
          label: i === 0 ? '今天' : (i === 1 ? '明天' : WEEK_CN[d.getDay()]),
          code: (dly.weather_code || [])[i],
          max: (dly.temperature_2m_max || [])[i],
          min: (dly.temperature_2m_min || [])[i]
        };
      });
      renderWeather({
        temp: cur.temperature_2m,
        cond: WCODE[cur.weather_code] || '未知',
        humidity: Math.round(cur.relative_humidity_2m),
        wind: Math.round(cur.wind_speed_10m * 10) / 10,
        hourly,
        daily,
        updated: new Date().toTimeString().slice(0, 5)
      });
      el.weatherFoot.textContent = `数据来源 Open-Meteo · ${new Date().toTimeString().slice(0, 5)} 更新`;
    } catch (e) {
      demoWeather();
    } finally {
      weatherBusy = false;
    }
  }

  $('#weatherRefresh').addEventListener('click', () => { toast('正在刷新天气…'); loadWeather(); });

  /* ---------------- 必应每日一图 ---------------- */
  let bingBusy = false;

  function renderBingInfo() {
    const b = state.settings.bing;
    const box = $('#bingPreview');
    if (!box) return;
    const show = !!(b && b.url);
    box.hidden = !show;
    if (!show) return;
    $('#bingThumb').style.backgroundImage = `url("${b.url}")`;
    $('#bingTitle').textContent = b.title || '今日必应壁纸';
    $('#bingCopy').textContent = b.copyright || '';
  }

  async function loadBingWall(force) {
    const stamp = (() => {
      const d = new Date();
      return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    })();
    const cache = state.settings.bing;
    if (!force && cache && cache.fetched === stamp && cache.url) { renderBingInfo(); return; }
    if (bingBusy) return;
    bingBusy = true;
    try {
      const endpoints = [
        'https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN',
        'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN'
      ];
      let data = null;
      for (const ep of endpoints) {
        try {
          const r = await fetch(ep, { cache: 'no-store', credentials: 'omit' });
          if (!r.ok) continue;
          const json = await r.json();
          if (json && json.images && json.images[0]) { data = json.images[0]; break; }
        } catch (e) { /* 下一个源 */ }
      }
      if (!data || !data.url) throw new Error('bing unavailable');
      const abs = data.url.startsWith('http') ? data.url : 'https://www.bing.com' + data.url;
      state.settings.bing = {
        url: abs,
        title: data.title || '',
        copyright: data.copyright || '',
        fetched: stamp
      };
      persist(); applySettings();
      toast('已换用今日必应壁纸');
    } catch (e) {
      if (!state.settings.bing || !state.settings.bing.url) {
        state.settings.bingDaily = false;
        persist(); applySettings();
        toast('必应壁纸获取失败（需要联网），已恢复内置壁纸');
      } else {
        toast('必应壁纸更新失败，继续使用上次的图');
      }
    } finally { bingBusy = false; }
  }

  /* ---------------- 真实网站图标（favicon） ---------------- */
  let favBusy = false;

  function renderFavNote() {
    const note = $('#favNote');
    if (!note) return;
    const got = state.apps.filter(a => a.favicon).length;
    const total = state.apps.length;
    note.textContent = got ? `已导入 ${got} / ${total} 个站点图标。` : '尚未导入真实图标。';
    const btn = $('#btnFetchFav');
    if (btn && !favBusy) btn.textContent = got ? '重新抓取' : '开始抓取';
  }

  function fetchWithTimeout(url, ms) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms || 8000);
    return fetch(url, { signal: ctl.signal, credentials: 'omit', cache: 'no-store' })
      .finally(() => clearTimeout(timer));
  }

  function iconLinksFromHtml(html, baseUrl) {
    const out = [];
    (html.match(/<link\s[^>]*>/gi) || []).forEach(tag => {
      if (!/rel\s*=\s*["']?[^"'>]*icon/i.test(tag)) return;
      const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag);
      if (!href) return;
      let score = 0;
      const sizes = /sizes\s*=\s*["']?([^"'>]+)/i.exec(tag);
      if (sizes) score = Math.max.apply(null, (sizes[1].match(/\d+/g) || ['0']).map(Number));
      if (/apple-touch-icon/i.test(tag)) score += 12;
      try { out.push({ url: new URL(href[1], baseUrl).href, score }); } catch (e) { /* ignore */ }
    });
    out.sort((a, b) => b.score - a.score);
    return Array.from(new Set(out.map(o => o.url)));
  }

  async function iconToDataUrl(url) {
    const r = await fetchWithTimeout(url, 8000);
    if (!r.ok) throw new Error('icon http ' + r.status);
    const blob = await r.blob();
    if (blob.size > 400 * 1024) throw new Error('icon too large');
    const obj = URL.createObjectURL(blob);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error('icon decode failed'));
        i.src = obj;
      });
      const S = 128;
      const cv = document.createElement('canvas');
      cv.width = S; cv.height = S;
      const ctx = cv.getContext('2d');
      const k = Math.min(S / img.width, S / img.height);
      const w = img.width * k, h = img.height * k;
      ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      return cv.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(obj);
    }
  }

  async function resolveFavicon(pageUrl) {
    const base = new URL(pageUrl);
    const candidates = [];
    try {
      const r = await fetchWithTimeout(base.href, 7000);
      if (r.ok) {
        const html = await r.text();
        candidates.push.apply(candidates, iconLinksFromHtml(html, base.href));
      }
    } catch (e) { /* 首页可能取不到，继续用 /favicon.ico */ }
    candidates.push(base.origin + '/favicon.ico');
    const tried = [];
    for (const c of candidates) {
      if (!c || tried.includes(c)) continue;
      tried.push(c);
      try { return await iconToDataUrl(c); } catch (e) { /* 换下一个 */ }
      if (tried.length >= 4) break;
    }
    return null;
  }

  async function importFavicons() {
    if (favBusy) return;
    if (typeof chrome === 'undefined' || !chrome.permissions) {
      toast('导入真实图标需要在浏览器扩展中运行');
      return;
    }
    const origins = Array.from(new Set(state.apps.map(a => {
      try { return new URL(a.url).origin + '/*'; } catch (e) { return null; }
    }).filter(Boolean)));
    let granted = false;
    try {
      granted = await new Promise(res => chrome.permissions.request({ origins }, res));
    } catch (e) { granted = false; }
    if (!granted) { toast('未授权站点，无法抓取图标'); return; }

    favBusy = true;
    const btn = $('#btnFetchFav');
    btn.disabled = true;
    let ok = 0;
    const total = state.apps.length;
    for (let i = 0; i < state.apps.length; i++) {
      const app = state.apps[i];
      if (!app.favicon) {
        btn.textContent = `抓取中 ${i + 1}/${total}`;
        try {
          const data = await resolveFavicon(app.url);
          if (data) { app.favicon = data; ok++; }
        } catch (e) { /* 跳过 */ }
      } else {
        ok++;
      }
      $('#favNote').textContent = `已导入 ${ok} / ${total} 个站点图标 · 正在处理「${app.name}」`;
      if (i % 2 === 1) await new Promise(r => setTimeout(r, 40));
    }
    state.settings.iconSource = 'favicon';
    persist();
    applySettings();
    renderApps();
    renderDock();
    favBusy = false;
    btn.disabled = false;
    renderFavNote();
    toast(ok ? `已导入 ${ok} 个站点图标` : '没有抓到图标，请检查网络或站点');
  }

  /* ---------------- 设置抽屉 ---------------- */
  function openDrawer() {
    el.drawer.classList.add('open');
    el.drawer.setAttribute('aria-hidden', 'false');
    el.drawerMask.hidden = false;
    requestAnimationFrame(() => el.drawerMask.classList.add('show'));
  }
  function closeDrawer() {
    el.drawer.classList.remove('open');
    el.drawer.setAttribute('aria-hidden', 'true');
    el.drawerMask.classList.remove('show');
    setTimeout(() => { el.drawerMask.hidden = true; }, 300);
  }

  $('#btnSettings').addEventListener('click', openDrawer);
  $('#btnCloseDrawer').addEventListener('click', closeDrawer);
  el.drawerMask.addEventListener('click', closeDrawer);

  function setWall(name) {
    state.settings.wall = name;
    state.settings.customWall = '';
    persist(); applySettings();
  }
  document.querySelectorAll('.seg-btn[data-wall]').forEach(b => b.addEventListener('click', () => setWall(b.dataset.wall)));
  document.querySelectorAll('.wall-item[data-wall]').forEach(b => b.addEventListener('click', () => setWall(b.dataset.wall)));

  $('#wallRandomBtn').addEventListener('click', () => {
    const keys = Object.keys(WALL_IMAGES).filter(k => k !== state.settings.wall);
    setWall(keys[Math.floor(Math.random() * keys.length)]);
    toast('换了一张壁纸');
  });

  document.querySelectorAll('#themeSeg .seg-btn').forEach(b => b.addEventListener('click', () => {
    state.settings.theme = b.dataset.theme;
    if (b.dataset.theme === 'light' && !state.settings.customWall && !state.settings.bingDaily &&
        ['aurora', 'nebula', 'city', 'flow'].includes(state.settings.wall)) {
      state.settings.wall = 'silk';
      toast('已切到亮色玻璃，并换成丝带壁纸');
    }
    persist();
    applySettings();
  }));

  document.querySelectorAll('#iconStyleSeg .seg-btn').forEach(b => b.addEventListener('click', () => {
    state.settings.iconStyle = b.dataset.style;
    state.settings.iconStylePicked = true;
    persist(); applySettings();
    toast(b.dataset.style === 'skeuo' ? '已切换：拟物化图标' : '已切换：毛玻璃图标');
  }));

  $('#inpWallUrl').addEventListener('change', e => {
    const v = e.target.value.trim();
    if (!v) return;
    if (!/^https?:\/\//i.test(v)) { toast('请填写 http(s) 开头的图片链接'); return; }
    state.settings.customWall = v;
    persist(); applySettings(); toast('壁纸已更换');
  });

  $('#chkBingDaily').addEventListener('change', e => {
    state.settings.bingDaily = e.target.checked;
    persist();
    if (e.target.checked) {
      applySettings();
      toast('正在获取今日必应壁纸…');
      loadBingWall(false);
    } else {
      applySettings();
      toast('已关闭，恢复内置壁纸');
    }
  });

  $('#bingRefresh').addEventListener('click', () => {
    toast('正在刷新必应壁纸…');
    loadBingWall(true);
  });

  $('#btnFetchFav').addEventListener('click', importFavicons);

  document.querySelectorAll('#iconSourceSeg .seg-btn').forEach(b => b.addEventListener('click', () => {
    state.settings.iconSource = b.dataset.source;
    persist(); applySettings(); renderApps(); renderDock();
    if (b.dataset.source === 'favicon' && !state.apps.some(a => a.favicon)) {
      toast('还没有真实图标，先点「开始抓取」');
    } else {
      toast(b.dataset.source === 'favicon' ? '已切换为真实网站图标' : '已切换为绘制图标');
    }
  }));

  $('#chkWallRandom').addEventListener('change', e => {
    state.settings.wallRandom = e.target.checked;
    persist();
    toast(e.target.checked ? '每次打开随机换壁纸' : '已关闭随机壁纸');
  });

  function bindRange(id, key, valId) {
    const r = $('#' + id);
    r.addEventListener('input', () => {
      state.settings[key] = Number(r.value);
      $('#' + valId).textContent = r.value;
      applySettings(); persist();
    });
  }
  bindRange('rngDim', 'dim', 'valDim');
  bindRange('rngWallBlur', 'wallBlur', 'valWallBlur');
  bindRange('rngIcon', 'icon', 'valIcon');
  bindRange('rngRadius', 'radius', 'valRadius');
  bindRange('rngBlur', 'blur', 'valBlur');

  $('#chkWidgets').addEventListener('change', e => { state.settings.widgets = e.target.checked; applySettings(); persist(); });
  $('#chkDock').addEventListener('change', e => { state.settings.dock = e.target.checked; applySettings(); persist(); });

  $('#selEngine').addEventListener('change', e => { state.settings.engine = e.target.value; persist(); });
  $('#inpCity').addEventListener('change', e => {
    const v = e.target.value.trim();
    if (!v) return;
    state.settings.city = v; el.cityName.textContent = v; persist(); loadWeather();
  });

  $('#wallFile').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { toast('图片请小于 3MB'); return; }
    const fr = new FileReader();
    fr.onload = () => {
      state.settings.customWall = String(fr.result);
      e.target.value = '';
      persist(); applySettings(); toast('壁纸已更换');
    };
    fr.readAsDataURL(file);
  });

  $('#chkBookmarks').addEventListener('change', async e => {
    const want = e.target.checked;
    if (want) {
      if (typeof chrome === 'undefined' || !chrome.permissions) {
        e.target.checked = false; toast('仅在浏览器扩展环境中可用'); return;
      }
      try {
        const granted = await new Promise(res => chrome.permissions.request({ permissions: ['bookmarks'] }, res));
        if (!granted) { e.target.checked = false; toast('未获得书签权限'); return; }
      } catch (err) {
        e.target.checked = false; toast('权限请求失败'); return;
      }
    }
    state.settings.bookmarks = want;
    persist(); refreshIndex(); toast(want ? '已开启书签搜索' : '已关闭书签搜索');
  });

  /* 数据导入导出 */
  $('#btnExport').addEventListener('click', () => {
    const data = JSON.stringify({ settings: state.settings, apps: state.apps, note: state.note }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'aurora-glass-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('配置已导出');
  });

  $('#btnImport').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          const d = JSON.parse(String(fr.result));
          if (d.settings) state.settings = { ...DEFAULT_SETTINGS, ...d.settings };
          if (d.settings && !ENGINES[state.settings.engine]) state.settings.engine = 'bing';
          if (Array.isArray(d.apps)) state.apps = d.apps;
          if (typeof d.note === 'string') { state.note = d.note; el.noteInput.value = d.note; }
          persist(); applySettings(); renderTabs(); renderApps(); renderDock(); refreshIndex();
          toast('配置已导入');
        } catch (err) { toast('文件格式不正确'); }
      };
      fr.readAsText(f);
    });
    input.click();
  });

  $('#btnReset').addEventListener('click', () => {
    if (!confirm('确定恢复默认？当前图标与便签会被清空。')) return;
    state.settings = { ...DEFAULT_SETTINGS };
    state.apps = DEFAULT_APPS.map(a => ({ id: uid(), name: a.n, url: a.u, icon: a.i, tint: a.c, group: a.g, keys: a.k }));
    state.note = '';
    el.noteInput.value = '';
    persist(); applySettings(); renderTabs(); renderApps(); renderDock(); refreshIndex();
    toast('已恢复默认');
  });

  /* ---------------- 启动 ---------------- */
  async function init() {
    await load();
    if (state.settings.wallRandom && !state.settings.customWall) {
      const keys = Object.keys(WALL_IMAGES).filter(k => k !== state.settings.wall);
      state.settings.wall = keys[Math.floor(Math.random() * keys.length)];
      persist();
    }
    applySettings();
    buildPickers();
    renderTabs();
    renderApps();
    renderDock();
    bindNote();
    tick();
    setInterval(tick, 1000);
    refreshIndex();
    loadWeather();
    if (state.settings.bingDaily) loadBingWall(false);

    // 点击空白处关闭右键菜单
    document.addEventListener('click', () => { if (!el.ctx.hidden) closeCtx(); });
    window.addEventListener('resize', () => { if (!el.ctx.hidden) closeCtx(); });

    // 每次进入新标签页时，稍后刷新一次索引进度（书签/topSites 异步返回）
    setTimeout(refreshIndex, 800);
  }

  init();
})();
