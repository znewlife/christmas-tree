// 页面交互主逻辑：照片、手势、触摸、音乐、保存画面
import { TreeScene, THEMES } from './tree-scene.js?v=28';
import { Fireworks } from './fireworks.js?v=28';
import { initGestureCache, gestureCacheDebug } from './gesture-cache.js?v=28';

const $ = (sel) => document.querySelector(sel);

const canvas = $('#scene');
const video = $('#camera');
const overlay = $('#cameraOverlay');
const cameraBox = $('#cameraBox');
const statusEl = $('#status');
const statusText = $('#statusText');
const guideGather = $('#guideGather');
const guideScatter = $('#guideScatter');
const guideWall = $('#guideWall');
const guideWallHint = guideWall.querySelector('small');
const btnGesture = $('#btnGesture');
const btnUpload = $('#btnUpload');
const btnAuto = $('#btnAuto');
const btnMusic = $('#btnMusic');
const btnFireworks = $('#btnFireworks');
const btnTheme = $('#btnTheme');
const btnSave = $('#btnSave');
const btnHide = $('#btnHide');
const btnResetPhotos = $('#btnResetPhotos');
const fileInput = $('#fileInput');
const shotModal = $('#shotModal');
const shotImage = $('#shotImage');
const shotDownload = $('#shotDownload');
const hintToast = $('#hintToast');
const cameraTag = $('#cameraTag');
const gestureAim = $('#gestureAim');
const inlineVideoWrap = $('#inlineVideoWrap');
const inlineVideo = $('#inlineVideo');
const inlineVideoClose = $('#inlineVideoClose');
const inlineVideoCaption = $('#inlineVideoCaption');
const inlineVideoPlay = $('#inlineVideoPlay');
const wishLine = $('#wishLine');
const wishText = $('#wishText');
const wishModal = $('#wishModal');
const wishInput = $('#wishInput');
const wishCount = $('#wishCount');

const lowPower = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
const scene = new TreeScene(canvas, { lowPower });
const fireworks = new Fireworks($('#fireworks'), { lowPower });
const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
let hand = null; // MediaPipe 相关模块等到点「开启手势」时再按需加载
let uiHidden = false;
let hintTimer = 0;

/* ------------------------------------------------------------------ */
/* 隐藏 / 显示界面控件                                                 */
/* ------------------------------------------------------------------ */
function setUiHidden(hidden) {
  uiHidden = !!hidden;
  document.body.classList.toggle('ui-hidden', uiHidden);
  clearTimeout(hintTimer);
  if (uiHidden) {
    hintToast.classList.add('show');
    hintTimer = setTimeout(() => hintToast.classList.remove('show'), 2600);
  } else {
    hintToast.classList.remove('show');
  }
}

btnHide.addEventListener('click', () => setUiHidden(true));

/* ------------------------------------------------------------------ */
/* 状态提示                                                            */
/* ------------------------------------------------------------------ */
let statusLockUntil = 0;

function setStatus(text, { error = false, lock = 0 } = {}) {
  statusText.textContent = text;
  statusEl.classList.toggle('error', !!error);
  if (lock) statusLockUntil = performance.now() + lock;
}

/* ------------------------------------------------------------------ */
/* Merry Christmas 下方的祝福语                                        */
/* ------------------------------------------------------------------ */
const WISH_KEY = 'ct3d.wish.v1';
let wishValue = '';

function loadWish() {
  try {
    return (localStorage.getItem(WISH_KEY) || '').slice(0, 30);
  } catch (err) {
    return '';
  }
}

function saveWish(text) {
  try {
    if (text) localStorage.setItem(WISH_KEY, text);
    else localStorage.removeItem(WISH_KEY);
  } catch (err) {
    /* ignore */
  }
}

function renderWish(text, animate = true) {
  wishValue = (text || '').trim();
  const hasText = !!wishValue;
  wishLine.classList.toggle('placeholder', !hasText);
  wishLine.classList.toggle('has-text', hasText);
  wishLine.setAttribute('aria-label', hasText ? '编辑祝福语：' + wishValue : '添加祝福语');
  wishText.innerHTML = '';
  if (!hasText) {
    wishText.textContent = '＋ 点击添加祝福语';
    return;
  }
  if (!animate) {
    wishText.textContent = wishValue;
    return;
  }
  // 逐字淡入上浮
  Array.from(wishValue).forEach((ch, i) => {
    const span = document.createElement('span');
    span.className = 'ch';
    span.textContent = ch === ' ' ? '\u00a0' : ch;
    span.style.setProperty('--d', `${i * 55}ms`);
    wishText.appendChild(span);
  });
  // 重新触发整体呼吸微光
  wishLine.style.animation = 'none';
  void wishLine.offsetWidth;
  wishLine.style.animation = '';
}

function updateWishCount() {
  wishCount.textContent = String(Array.from(wishInput.value).length);
}

function openWishEditor() {
  wishInput.value = wishValue;
  updateWishCount();
  wishModal.hidden = false;
  setTimeout(() => {
    try {
      wishInput.focus({ preventScroll: true });
    } catch (err) {
      wishInput.focus();
    }
  }, 60);
}

function closeWishEditor() {
  wishModal.hidden = true;
}

function commitWish(raw) {
  const val = Array.from((raw || '').trim()).slice(0, 30).join('');
  saveWish(val);
  renderWish(val, true);
  closeWishEditor();
  setStatus(val ? '祝福语已更新' : '祝福语已清空', { lock: 1600 });
}

wishLine.addEventListener('click', openWishEditor);
wishInput.addEventListener('input', updateWishCount);
wishInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    commitWish(wishInput.value);
  } else if (e.key === 'Escape') {
    closeWishEditor();
  }
});
$('#wishSave').addEventListener('click', () => commitWish(wishInput.value));
$('#wishCancel').addEventListener('click', closeWishEditor);
$('#wishClear').addEventListener('click', () => {
  wishInput.value = '';
  updateWishCount();
  try {
    wishInput.focus();
  } catch (err) {
    /* ignore */
  }
});
wishModal.addEventListener('click', (e) => {
  if (e.target === wishModal) closeWishEditor();
});

/* ------------------------------------------------------------------ */
/* 默认占位照片（可被上传的照片替换）                                   */
/* ------------------------------------------------------------------ */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePlaceholder(index) {
  const S = 480;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry32(index * 7919 + 13);
  const skies = [
    ['#16324f', '#0b132b', '#f6c37a'],
    ['#2b2357', '#120f2e', '#ffd9a0'],
    ['#1a3d46', '#0a1a22', '#fff1c9'],
    ['#3b2748', '#160f26', '#ffcf93'],
    ['#213a5a', '#0b1226', '#e8c9a0'],
    ['#123c3a', '#081b1e', '#f3d79c'],
  ];
  const [c1, c2, accent] = skies[index % skies.length];

  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, c1);
  bg.addColorStop(1, c2);
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);

  // 星星
  for (let i = 0; i < 70; i++) {
    g.globalAlpha = 0.25 + rnd() * 0.7;
    g.fillStyle = rnd() > 0.8 ? accent : '#fff8ea';
    g.beginPath();
    g.arc(rnd() * S, rnd() * S * 0.66, rnd() * 1.8 + 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // 雪地
  const hill = g.createLinearGradient(0, S * 0.72, 0, S);
  hill.addColorStop(0, 'rgba(230,238,255,0.16)');
  hill.addColorStop(1, 'rgba(230,238,255,0.05)');
  g.fillStyle = hill;
  g.beginPath();
  g.moveTo(0, S * 0.8);
  g.quadraticCurveTo(S * 0.3, S * 0.7, S * 0.58, S * 0.8);
  g.quadraticCurveTo(S * 0.82, S * 0.88, S, S * 0.78);
  g.lineTo(S, S);
  g.lineTo(0, S);
  g.closePath();
  g.fill();

  const motif = index % 6;
  g.save();
  g.translate(S / 2, S * 0.52);

  if (motif === 0 || motif === 5) {
    // 圣诞树
    g.shadowColor = accent;
    g.shadowBlur = 26;
    g.fillStyle = accent;
    g.beginPath();
    g.arc(0, -118, 8, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
    const layers = 4;
    for (let k = 0; k < layers; k++) {
      const w = 44 + k * 25;
      const yTop = -100 + k * 44;
      g.fillStyle = k % 2 ? '#1f8a63' : '#176f52';
      g.beginPath();
      g.moveTo(0, yTop - 48);
      g.lineTo(w, yTop + 36);
      g.lineTo(-w, yTop + 36);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#3a2a1c';
    g.fillRect(-9, 76, 18, 30);
    // 彩灯
    const lights = ['#ffd98c', '#ff9d7a', '#b9f2ff', '#fff6d8'];
    for (let k = 0; k < 16; k++) {
      const t = k / 16;
      const y = -70 + t * 140;
      const spread = 22 + t * 78;
      g.fillStyle = lights[k % lights.length];
      g.beginPath();
      g.arc((rnd() - 0.5) * 2 * spread, y, 3.4, 0, Math.PI * 2);
      g.fill();
    }
  } else if (motif === 1) {
    // 月亮 + 小屋
    g.fillStyle = '#ffe8b0';
    g.shadowColor = '#ffdf9c';
    g.shadowBlur = 30;
    g.beginPath();
    g.arc(-52, -92, 34, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#241a2f';
    g.beginPath();
    g.moveTo(-22, 60);
    g.lineTo(-22, 4);
    g.lineTo(22, -24);
    g.lineTo(66, 4);
    g.lineTo(66, 60);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffcf7a';
    g.fillRect(0, 16, 16, 18);
    g.fillRect(36, 16, 16, 18);
    g.fillStyle = '#e8eefc';
    g.fillRect(28, 40, 14, 20);
  } else if (motif === 2) {
    // 雪人
    g.fillStyle = '#f2f6ff';
    g.beginPath();
    g.arc(0, 44, 46, 0, Math.PI * 2);
    g.arc(0, -16, 32, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff1d6';
    g.beginPath();
    g.arc(0, -76, 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ff9d5c';
    g.beginPath();
    g.moveTo(0, -76);
    g.lineTo(26, -68);
    g.lineTo(0, -64);
    g.closePath();
    g.fill();
    g.fillStyle = '#20233a';
    g.beginPath();
    g.arc(-8, -82, 3, 0, Math.PI * 2);
    g.arc(8, -82, 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d94f4f';
    g.fillRect(-24, -52, 48, 9);
    g.fillStyle = accent;
    g.beginPath();
    g.arc(0, 12, 4, 0, Math.PI * 2);
    g.arc(0, 34, 4, 0, Math.PI * 2);
    g.fill();
  } else if (motif === 3) {
    // 礼物盒
    const boxes = [
      [-70, 20, 64, 58, '#b8474c', '#ffd98c'],
      [6, 30, 56, 48, '#2f6b7a', '#ffe6b0'],
      [-30, -30, 52, 50, '#6b4a8c', '#ffd0a0'],
    ];
    for (const [x, y, w, h, col, ribbon] of boxes) {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect(x, y, w, 5);
      g.fillStyle = ribbon;
      g.fillRect(x + w / 2 - 5, y, 10, h);
      g.fillRect(x, y + h / 2 - 4, w, 8);
      g.beginPath();
      g.arc(x + w / 2, y, 10, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f8e6c8';
    for (let k = 0; k < 18; k++) {
      g.globalAlpha = 0.5 + rnd() * 0.5;
      g.beginPath();
      g.arc((rnd() - 0.5) * 300, -40 + rnd() * 160, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  } else if (motif === 4) {
    // 爱心与光
    g.shadowColor = accent;
    g.shadowBlur = 42;
    g.fillStyle = '#ffd2c2';
    g.beginPath();
    g.moveTo(0, 68);
    g.bezierCurveTo(-112, -6, -60, -104, 0, -42);
    g.bezierCurveTo(60, -104, 112, -6, 0, 68);
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, -20, 96, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();

  // 飘雪
  for (let i = 0; i < 60; i++) {
    g.globalAlpha = 0.25 + rnd() * 0.65;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(rnd() * S, rnd() * S, rnd() * 2.6 + 0.5, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  return c.toDataURL('image/jpeg', 0.8);
}

/* ------------------------------------------------------------------ */
/* 照片加载 / 上传                                                     */
/* ------------------------------------------------------------------ */
const STORAGE_KEY = 'ct3d.photos.v1';
const MAX_PHOTOS = 10;
const CAPTIONS = [
  'Winter lights',
  'Warm wishes',
  'Snowy night',
  'Little joys',
  'December',
  'Our memory',
  'Stars & you',
  'Home for Christmas',
  'Snowfall',
  'The best gift',
];

// 媒体项：{ type: 'image', src: dataURL } 或 { type: 'video', src: blobURL, cover: dataURL }
// 只有图片会存进 localStorage，视频只保留在本次会话内存里
let mediaItems = [];
let usingDefaultPhotos = true;

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

function loadSavedPhotos() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (Array.isArray(arr) && arr.length) return arr.filter((x) => typeof x === 'string').slice(0, MAX_PHOTOS);
  } catch (err) {
    /* ignore */
  }
  return null;
}

function makeDefaultItems() {
  return Array.from({ length: 6 }, (_, i) => ({ type: 'image', src: makePlaceholder(i) }));
}

function revokeVideoUrls(items) {
  for (const it of items || []) {
    if (it && it.type === 'video' && it.src && it.src.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(it.src);
      } catch (err) {
        /* ignore */
      }
    }
  }
}

function savePhotos() {
  if (usingDefaultPhotos) return;
  try {
    const images = mediaItems.filter((it) => it.type === 'image').map((it) => it.src);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(images));
  } catch (err) {
    // 隐私模式或超出配额时忽略：照片仍保留在内存里
  }
}

async function refreshPhotos() {
  await scene.loadPhotos(
    mediaItems.map((it, i) => ({
      src: it.type === 'video' ? it.cover : it.src,
      video: it.type === 'video',
      videoSrc: it.type === 'video' ? it.src : '',
      caption:
        it.caption ||
        (it.type === 'video' ? 'Video memory' : CAPTIONS[i % CAPTIONS.length]),
    }))
  );
}

async function initPhotos() {
  const saved = loadSavedPhotos();
  if (saved && saved.length) {
    mediaItems = saved.map((src, i) => ({
      type: 'image',
      src,
      caption: CAPTIONS[i % CAPTIONS.length],
    }));
    usingDefaultPhotos = false;
  } else {
    mediaItems = makeDefaultItems();
    usingDefaultPhotos = true;
  }
  await refreshPhotos();
}

async function fileToPhotoDataURL(file) {
  const dataURL = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('读取照片失败'));
    fr.readAsDataURL(file);
  });
  const img = await loadImage(dataURL);
  const max = 420;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f0e6';
  g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.78);
}

// 视频：不动文件本身，只生成一个封面（给拍立得贴图用），返回 blobURL 供点击播放
async function fileToVideoItem(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      const ok = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const fail = () => {
        if (!settled) {
          settled = true;
          reject(new Error('视频读取失败'));
        }
      };
      video.addEventListener('loadedmetadata', ok, { once: true });
      video.addEventListener('loadeddata', ok, { once: true });
      video.addEventListener('canplay', ok, { once: true });
      video.addEventListener('error', fail, { once: true });
      setTimeout(() => {
        if (!settled && video.readyState >= 1) {
          settled = true;
          resolve();
        } else {
          fail();
        }
      }, 8000);
      video.load();
    });

    // 跳到靠前的位置再截帧，尽量避开开头的黑帧
    const duration = video.duration && isFinite(video.duration) ? video.duration : 1;
    const target = Math.min(0.15, duration * 0.05);
    if (target > 0.005) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (!done) {
            done = true;
            resolve();
          }
        };
        video.addEventListener('seeked', finish, { once: true });
        try {
          video.currentTime = target;
        } catch (err) {
          finish();
        }
        setTimeout(finish, 1200);
      });
    }

    // 部分移动端浏览器首帧就绪较慢，最多再等 2 秒
    if (video.readyState < 2) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (!done) {
            done = true;
            resolve();
          }
        };
        video.addEventListener('loadeddata', finish, { once: true });
        video.addEventListener('seeked', finish, { once: true });
        setTimeout(finish, 2000);
      });
    }

    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const maxSide = 480;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(vw * scale));
    c.height = Math.max(1, Math.round(vh * scale));
    let drew = false;
    if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
      try {
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
        drew = true;
      } catch (err) {
        /* 截帧失败时用占位封面 */
      }
    }
    if (!drew) {
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, c.width, c.height);
      grad.addColorStop(0, '#1b2248');
      grad.addColorStop(1, '#0a0d1c');
      g.fillStyle = grad;
      g.fillRect(0, 0, c.width, c.height);
    }
    const cover = c.toDataURL('image/jpeg', 0.82);
    return { type: 'video', src: url, cover, caption: 'Video memory' };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  } finally {
    video.removeAttribute('src');
    try {
      video.load();
    } catch (err) {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* 视频：选中后在卡片位置直接播放（不弹全屏）；👍 手势也能触发          */
/* ------------------------------------------------------------------ */
const THUMB_HOLD = 0.4;       // 👍 保持约 0.4 秒（窗口内多数帧识别为竖拇指即触发）
const THUMB_WINDOW = 0.45;    // 👍 判定滑动窗口（秒），允许中途短暂抖动
const THUMB_REARM = 0.6;      // 触发后需要离开 👍 多久才能再次触发
let inlineVideoPhoto = null;

function updateInlineVideoUI() {
  const active = !!inlineVideoPhoto;
  const playing = active && !inlineVideo.paused && !inlineVideo.ended;
  if (inlineVideoPlay) {
    inlineVideoPlay.hidden = !active || playing;
    if (active) inlineVideoPlay.textContent = inlineVideo.ended ? '↻' : '▶';
  }
  if (inlineVideoCaption) {
    inlineVideoCaption.textContent = !active
      ? 'Video memory'
      : playing
        ? 'Video memory'
        : inlineVideo.ended
          ? '已播完 · 点 ▶ 重播'
          : '点 ▶ 或比 👍 播放';
  }
}

function teardownInlineVideo() {
  if (!inlineVideoPhoto) return;
  inlineVideoPhoto = null;
  try {
    inlineVideo.pause();
  } catch (err) {
    /* ignore */
  }
  inlineVideo.removeAttribute('src');
  inlineVideo.removeAttribute('poster');
  try {
    inlineVideo.load();
  } catch (err) {
    /* ignore */
  }
  inlineVideoWrap.hidden = true;
  scene.setInlineVideoActive(false);
  updateInlineVideoUI();
}

function playInlineVideo() {
  if (!inlineVideoPhoto) return;
  if (!inlineVideo.paused && !inlineVideo.ended) return;
  try {
    if (inlineVideo.ended) inlineVideo.currentTime = 0;
  } catch (err) {
    /* ignore */
  }
  inlineVideo.muted = false;
  const p = inlineVideo.play();
  if (p && p.catch) {
    p.catch(() => {
      // 手势触发时没有浏览器用户手势，带声音播放可能被自动播放策略拦截：
      // 先静音播放，再提示用户点视频开启声音
      inlineVideo.muted = true;
      const p2 = inlineVideo.play();
      if (p2 && p2.catch) {
        p2.catch(() => {
          inlineVideo.muted = false;
          setStatus('浏览器需要点一下视频画面才能播放，点一下即可', { lock: 3500 });
        });
      } else {
        setStatus('已静音播放 · 点视频画面里的音量开启声音', { lock: 3800 });
      }
    });
  }
}

function syncInlineVideo({ autoplay = false } = {}) {
  const p = scene.selected;
  const wanted = !!(p && p.isVideo);
  if (!wanted) {
    teardownInlineVideo();
    return;
  }
  if (inlineVideoPhoto !== p) {
    if (inlineVideoPhoto) {
      try {
        inlineVideo.pause();
      } catch (err) {
        /* ignore */
      }
    }
    inlineVideoPhoto = p;
    try {
      inlineVideo.pause();
    } catch (err) {
      /* ignore */
    }
    inlineVideo.muted = false;
    inlineVideo.src = p.videoSrc;
    inlineVideo.poster = p.url || '';
    inlineVideo.load();
    inlineVideoWrap.hidden = false;
    scene.setInlineVideoActive(true);
    updateInlineVideoUI();
  }
  const rect = scene.selectedScreenRect();
  if (rect) {
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const margin = 12;
    let bottomLimit = vh - margin;
    let rightLimit = vw - margin;
    const guide = document.querySelector('.guide');
    if (guide) {
      const gr = guide.getBoundingClientRect();
      if (gr.height > 0) {
        // 底部横排玩法面板：尽量把视频放在面板上方；右侧玩法面板：让出右侧
        if (gr.top > vh * 0.4 && gr.left < vw * 0.4 && gr.right > vw * 0.6) {
          const candidate = Math.min(bottomLimit, gr.top - 8);
          if (candidate - margin >= 200) bottomLimit = candidate;
        } else if (gr.left > vw * 0.55) {
          rightLimit = Math.min(rightLimit, gr.left - 8);
        }
      }
    }
    const maxW = Math.max(120, rightLimit - margin);
    const topMargin = Math.min(110, vh * 0.12);
    const maxH = Math.min(Math.max(160, bottomLimit - topMargin), vh * 0.6);
    const fit = Math.min(1, maxW / rect.width, maxH / rect.height);
    const w = rect.width * fit;
    const h = rect.height * fit;
    let left = rect.x + (rect.width - w) / 2;
    let top = rect.y + (rect.height - h) / 2;
    left = Math.max(margin, Math.min(vw - margin - w, left));
    top = Math.max(topMargin, Math.min(vh - margin - h, top));
    if (top + h > bottomLimit) top = Math.max(topMargin, bottomLimit - h);
    inlineVideoWrap.style.left = `${left.toFixed(1)}px`;
    inlineVideoWrap.style.top = `${top.toFixed(1)}px`;
    inlineVideoWrap.style.width = `${w.toFixed(1)}px`;
    inlineVideoWrap.style.height = `${h.toFixed(1)}px`;
    if (inlineVideoCaption) {
      inlineVideoCaption.style.fontSize = `${Math.max(9, w * 0.045).toFixed(1)}px`;
    }
  }
  if (autoplay) playInlineVideo();
}

function handlePhotoClick(idx) {
  const cur = scene.photos.indexOf(scene.selected);
  const p = scene.photos[idx];
  if (cur === idx) {
    if (p && p.isVideo) {
      // 再次点击已选中的视频：暂停 / 继续
      if (inlineVideoPhoto === p && !inlineVideo.paused) inlineVideo.pause();
      else playInlineVideo();
      return;
    }
    scene.clearSelection();
    syncInlineVideo();
    return;
  }
  scene.selectIndex(idx);
  syncInlineVideo();
  if (p && p.isVideo) {
    // 点开视频只先选中，不自动播放；由 ▶ 或 👍 开始播放
    setStatus(`已选中视频 · 点 ▶ 或比 👍 保持 ${THUMB_HOLD} 秒播放`, { lock: 2600 });
  }
}

function triggerThumbsUp() {
  const p = scene.selected;
  if (p && p.isVideo) {
    syncInlineVideo();
    if (inlineVideo.paused || inlineVideo.ended) {
      playInlineVideo();
      setStatus(`👍 已确认 · 播放视频（保持 ${THUMB_HOLD} 秒）`, { lock: 2000 });
    } else {
      // Q2-A：👍 只负责播放；正在播放时不做任何操作
      setStatus('👍 已确认 · 视频正在播放', { lock: 1600 });
    }
  } else {
    setStatus(`👍 先点开一个视频，再比 👍 保持 ${THUMB_HOLD} 秒播放`, { lock: 2400 });
  }
}

inlineVideo.addEventListener('play', () => {
  updateInlineVideoUI();
  if (inlineVideo.muted) {
    setStatus('▶ 已静音播放 · 点视频画面里的音量图标开启声音', { lock: 3800 });
  } else {
    setStatus('▶ 视频正在播放', { lock: 1600 });
  }
});
inlineVideo.addEventListener('volumechange', () => {
  if (!inlineVideo.paused && !inlineVideo.muted) {
    updateInlineVideoUI();
    setStatus('🔊 声音已开启', { lock: 1400 });
  }
});
inlineVideo.addEventListener('pause', () => {
  updateInlineVideoUI();
  if (inlineVideoPhoto && !inlineVideo.ended) {
    setStatus(`视频已暂停 · 点 ▶ 或比 👍 保持 ${THUMB_HOLD} 秒继续`, { lock: 1800 });
  }
});
inlineVideo.addEventListener('ended', () => {
  updateInlineVideoUI();
  if (inlineVideoPhoto) {
    setStatus(`视频播放结束 · 点 ▶ 或比 👍 保持 ${THUMB_HOLD} 秒重播`, { lock: 2000 });
  }
});
if (inlineVideoPlay) {
  inlineVideoPlay.addEventListener('click', (e) => {
    e.stopPropagation();
    playInlineVideo();
  });
}
inlineVideoClose.addEventListener('click', (e) => {
  e.stopPropagation();
  scene.clearSelection();
  syncInlineVideo();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && inlineVideoPhoto) {
    scene.clearSelection();
    syncInlineVideo();
  }
});

btnUpload.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async () => {
  const files = Array.from(fileInput.files || []).filter(
    (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
  );
  fileInput.value = '';
  if (!files.length) return;
  setStatus('正在处理照片/视频…', { lock: 4000 });
  const newItems = [];
  for (const file of files.slice(0, MAX_PHOTOS)) {
    try {
      if (file.type.startsWith('video/')) {
        newItems.push(await fileToVideoItem(file));
      } else {
        const src = await fileToPhotoDataURL(file);
        newItems.push({ type: 'image', src });
      }
    } catch (err) {
      console.warn('skip media', err);
    }
  }
  if (!newItems.length) {
    setStatus('没有读取到有效的照片或视频', { error: true, lock: 3000 });
    return;
  }
  const vidCount = newItems.filter((it) => it.type === 'video').length;
  const imgCount = newItems.length - vidCount;
  if (usingDefaultPhotos) {
    revokeVideoUrls(mediaItems);
    mediaItems = newItems;
    usingDefaultPhotos = false;
  } else {
    const combined = [...mediaItems, ...newItems];
    const dropped = combined.length > MAX_PHOTOS ? combined.slice(0, combined.length - MAX_PHOTOS) : [];
    revokeVideoUrls(dropped);
    mediaItems = combined.slice(-MAX_PHOTOS);
  }
  savePhotos();
  await refreshPhotos();
  const parts = [];
  if (imgCount) parts.push(`${imgCount} 张照片`);
  if (vidCount) parts.push(`${vidCount} 个视频`);
  setStatus(
    `已挂上 ${parts.join('、')} · 点一下放大，视频可播放${vidCount ? '（视频刷新后不保留）' : ''}`,
    { lock: 3600 }
  );
});

btnResetPhotos.addEventListener('click', async () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    /* ignore */
  }
  revokeVideoUrls(mediaItems);
  usingDefaultPhotos = true;
  mediaItems = makeDefaultItems();
  await refreshPhotos();
  setStatus('已恢复默认照片', { lock: 2500 });
});

/* ------------------------------------------------------------------ */
/* 聚成一棵树 / 散成星河                                                */
/* ------------------------------------------------------------------ */
let activeMorph = -1;
let activeWall = null;

function updateMorphUI() {
  const target = scene.targetProgress;
  if (target !== activeMorph) {
    activeMorph = target;
    guideGather.classList.toggle('active', target === 0);
    guideScatter.classList.toggle('active', target === 1);
  }
  if (scene.wallMode !== activeWall) {
    activeWall = scene.wallMode;
    guideWall.classList.toggle('active', activeWall);
    guideWall.disabled = activeWall; // 打开后按钮失效，只能再比一次 ✌️ 收起
    if (guideWallHint) {
      guideWallHint.textContent = activeWall ? '再比一次 ✌️ 收起' : '手指比 V · 或点击这里';
    }
  }
}

for (const btn of [guideGather, guideScatter]) {
  btn.addEventListener('click', () => {
    scene.setMorph(Number(btn.dataset.morph));
  });
}

guideWall.addEventListener('click', () => {
  if (scene.wallMode) return; // 打开后按钮无效，只能再比一次 ✌️ 收起
  scene.setPhotoWall(true);
  setStatus('✌️ 照片墙已打开 · 再比一次 ✌️ 收起', { lock: 1800 });
});

/* ------------------------------------------------------------------ */
/* 拖动旋转 / 点击照片                                                  */
/* ------------------------------------------------------------------ */
let drag = null;

canvas.addEventListener('pointerdown', (e) => {
  if (drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, moved: 0 };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {
    /* ignore */
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.lastX;
  drag.lastX = e.clientX;
  drag.moved += Math.abs(dx) + Math.abs(e.clientY - drag.y);
  drag.y = e.clientY;
  if (Math.abs(dx) > 0) scene.addRotation(dx * 0.0052);
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (d.moved < 9) {
    if (uiHidden) {
      // 界面隐藏时，轻点屏幕先恢复所有按钮，不误触照片
      setUiHidden(false);
      return;
    }
    const idx = scene.pickAt(e.clientX, e.clientY, lowPower ? 58 : 66);
    if (idx >= 0) {
      handlePhotoClick(idx);
    } else if (scene.selected) {
      scene.clearSelection();
      syncInlineVideo();
    }
  }
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', (e) => {
  if (drag && e.pointerId === drag.id) drag = null;
});

/* ------------------------------------------------------------------ */
/* 手势                                                                */
/* ------------------------------------------------------------------ */
let gestureOn = false;
let prevGesture = 'none';
let lastGestureUi = 0;
let peaceArmed = true;   // 比耶手势需要稳定保持一小段时间才触发，避免抖动
let peaceHoldTime = 0;
let peaceGapTime = 0;
let thumbArmed = true;   // 👍 手势：需保持 THUMB_HOLD 秒才触发，并有冷却时间
let thumbHoldTime = 0;
let thumbGapTime = 0;
let thumbConfirmUntil = 0;

// ===== 全局手势稳定状态机 =====
// 所有手势都必须“准确且稳定保持”指定时长后才确认触发；换手势的过渡过程不触发任何效果。
const GESTURE_HOLD = {
  fist: 0.28,
  open: 0.28,
  pinch: 0.22,
  peace: 0.36,
  thumbsUp: THUMB_HOLD,
};
const GESTURE_RELEASE = 0.18; // 离开已确认手势多久视为松开
const PINCH_RELEASE = 0.22;   // 捏合松开稍等，防抖
const LOST_RELEASE = 0.26;    // 手离开画面多久视为松开
const HAND_QUIET = 0.3;       // 手刚进入画面后的静默期（秒），防止伸进来时误触发
const THUMB_MIN_SPAN = 0.32;  // 👍 判定窗口至少覆盖的时长（秒）
const THUMB_RATIO = 0.55;     // 👍 判定窗口内竖拇指帧的最低占比
const CONFIRM_HINT = {
  fist: '✊ 握拳',
  open: '🖐 张开',
  pinch: '🤏 捏合',
  peace: '✌️ 比耶',
  thumbsUp: '👍 点赞',
};
let gRaw = 'none';        // 最新原始识别结果（尚未确认）
let gRawSince = 0;        // 当前原始识别结果开始的时间
let gCommitted = 'none';  // 已确认生效的手势
let gLostSince = 0;       // 手离开画面的起始时间
let lastApplyAt = 0;
let handPresentSince = 0; // 手最近一次进入画面的时间（静默期用）
let wasPresent = false;
let videoFocusPrev = false; // 上一帧是否处于「视频模式」（选中视频）
let thumbSamples = [];    // 👍 滑动窗口采样：{ t, ok, w }
let thumbLeaveSince = 0;
let thumbRatio = 0;
let thumbSpan = 0;
let aimX = 0;
let aimY = 0;
let aimActive = false;
let aimTarget = -1;
let aimRefX = null; // 手进入画面静默期结束时的掌心位置（镜像坐标），作为瞄准中心
let aimRefY = null;
const AIM_HALF_X = 0.13; // 掌心左右移动 ±0.13 即可覆盖整个屏幕（小范围移动选照片）
const AIM_HALF_Y = 0.14; // 掌心上下移动 ±0.14 覆盖整个屏幕

function clearThumbWindow() {
  thumbSamples = [];
  thumbRatio = 0;
  thumbSpan = 0;
  thumbLeaveSince = 0;
}

function hideGestureAim() {
  aimTarget = -1;
  aimActive = false;
  if (gestureAim && !gestureAim.hidden) gestureAim.hidden = true;
}

function gestureAimRadius() {
  const rect = scene.canvas.getBoundingClientRect();
  const w = rect.width || window.innerWidth;
  const h = rect.height || window.innerHeight;
  return Math.min(98, Math.max(56, Math.min(w, h) * 0.125));
}

// 掌心瞄准：以手进入画面时的位置为中心，小范围移动即可映射到整个屏幕；
// 低延迟平滑并吸附最近照片；返回目标照片下标（-1 表示附近没有照片，可正常转动圣诞树）
function updateGestureAim(present, quiet, videoMode, raw, dt) {
  if (!gestureAim) return -1;
  const canShow =
    gestureOn &&
    hand &&
    present &&
    !quiet &&
    !videoMode &&
    gCommitted !== 'pinch' &&
    gCommitted !== 'peace' &&
    gCommitted !== 'thumbsUp' &&
    raw !== 'peace' &&
    raw !== 'thumbsUp';
  if (!canShow) {
    hideGestureAim();
    return -1;
  }
  const rect = scene.canvas.getBoundingClientRect();
  const w = rect.width || window.innerWidth;
  const h = rect.height || window.innerHeight;
  // 取景框画面是镜像的：掌心原始 x 取反。相对进入画面时的中心做高灵敏度映射
  const mx = 1 - hand.palmX;
  const my = hand.palmY;
  const rx = aimRefX == null ? 0.5 : aimRefX;
  const ry = aimRefY == null ? 0.5 : aimRefY;
  const u = Math.max(0, Math.min(1, 0.5 + (mx - rx) / (2 * AIM_HALF_X)));
  const v = Math.max(0, Math.min(1, 0.5 + (my - ry) / (2 * AIM_HALF_Y)));
  const tx = rect.left + u * w;
  const ty = rect.top + v * h;
  if (!aimActive) {
    aimX = tx;
    aimY = ty;
    aimActive = true;
  } else {
    // 时间常数约 15ms 的低延迟平滑：跟手快，同时压住少量抖动
    const step = Math.max(0.008, Math.min(0.05, dt || 0.016));
    const k = 1 - Math.exp(-step * 70);
    aimX += (tx - aimX) * k;
    aimY += (ty - aimY) * k;
  }
  const target = scene.pickAt(aimX, aimY, gestureAimRadius());
  aimTarget = target;
  let cx = aimX;
  let cy = aimY;
  if (target >= 0) {
    const center = scene.photoScreenCenter(target);
    if (center) {
      cx = center.x;
      cy = center.y;
    }
  }
  gestureAim.hidden = false;
  gestureAim.classList.toggle('on-target', target >= 0);
  gestureAim.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
  return target;
}

function resetGestureMachine(now = performance.now()) {
  gRaw = 'none';
  gRawSince = now;
  gCommitted = 'none';
  gLostSince = 0;
  lastApplyAt = now;
  lastGestureUi = 0;
  thumbConfirmUntil = 0;
  thumbArmed = true;
  thumbHoldTime = 0;
  thumbGapTime = 0;
  handPresentSince = now;
  wasPresent = false;
  videoFocusPrev = !!(scene.selected && scene.selected.isVideo);
  clearThumbWindow();
  aimRefX = null;
  aimRefY = null;
  hideGestureAim();
}

function gestureErrorMessage(err) {
  const name = (err && err.name) || '';
  const msg = (err && err.message) || '';
  if (isWeChat) {
    return '微信内置浏览器可能无法使用摄像头 · 点右上角 ··· 选择「在浏览器中打开」；触摸操作仍可用';
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '摄像头权限被拒绝 · 请在浏览器地址栏 / 设置里允许摄像头后重试（点地址栏左侧图标或 Safari 设置 → 网站设置）';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '没有找到摄像头 · 可以用手指拖动和点击照片继续玩';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '摄像头被其他应用占用 · 关掉占用它的应用后重试';
  }
  if (name === 'AbortError') {
    return '摄像头启动超时 · 请重试；若仍失败请检查是否被其他应用占用';
  }
  if (!window.isSecureContext) {
    return '当前页面不是 HTTPS，浏览器不允许调用摄像头 · 请用 https 链接打开';
  }
  const low = msg.toLowerCase();
  if (
    low.includes('模型下载失败') ||
    low.includes('fetch') ||
    low.includes('network') ||
    low.includes('load failed') ||
    low.includes('abort') ||
    low.includes('timeout') ||
    low.includes('超时')
  ) {
    return '手势资源加载失败（首次需加载约 16MB 模型与引擎）· 请检查网络后点「开启手势」重试；触摸操作仍可用';
  }
  if (low.includes('webgl') || low.includes('wasm') || low.includes('初始化')) {
    return '当前浏览器手势引擎初始化失败 · 可换 Safari / Chrome 再试；触摸操作仍可用';
  }
  return `手势启动失败：${msg || '未知错误'} · 触摸操作仍可用`;
}

async function enableGesture() {
  btnGesture.disabled = true;
  btnGesture.textContent = '⏳ 准备中…';
  cameraBox.hidden = false;
  statusLockUntil = 0;
  try {
    if (!hand) {
      const { HandController } = await import('./gestures.js?v=28');
      hand = new HandController({
        video,
        overlay,
        onFatal: (err) => {
          console.error('[gesture] fatal', err);
          const wasOn = gestureOn;
          gestureOn = false;
          prevGesture = 'none';
          resetGestureMachine(performance.now());
          cameraBox.hidden = true;
          btnGesture.textContent = '✋ 开启手势';
          btnGesture.classList.remove('on');
          if (hand) hand.stop();
          scene.clearSelection();
          if (wasOn) {
            setStatus('手势识别中断 · 点「✋ 开启手势」重新开启；触摸操作仍可用', {
              error: true,
              lock: 6000,
            });
          }
        },
      });
      if (new URLSearchParams(location.search).has('debug')) window.__ctHand = hand;
    }
    setStatus('正在打开摄像头并加载手势模型…');
    await hand.start((info) => {
      if (!info) return;
      if (info.stage === 'model') {
        setStatus(info.percent ? `正在下载手势模型 ${info.percent}%…` : '正在下载手势模型…');
      } else if (info.stage === 'engine') {
        setStatus('正在初始化手势识别…');
      } else if (info.stage === 'fallback') {
        setStatus('正在切换到兼容模式…');
      }
    });
    gestureOn = true;
    prevGesture = 'none';
    peaceArmed = true;
    peaceHoldTime = 0;
    peaceGapTime = 0;
    resetGestureMachine(performance.now());
    btnGesture.textContent = '✋ 手势已开启';
    btnGesture.classList.add('on');
    setStatus('移动手掌瞄准照片、捏合拿起 · 握拳聚树 / 张掌散开 / 比耶照片墙 / 👍 播视频', { lock: 2200 });
  } catch (err) {
    console.error(err);
    if (hand) hand.stop();
    cameraBox.hidden = true;
    btnGesture.textContent = '✋ 开启手势';
    btnGesture.classList.remove('on');
    setStatus(gestureErrorMessage(err), { error: true, lock: 8000 });
  } finally {
    btnGesture.disabled = false;
  }
}

function disableGesture() {
  if (hand) hand.stop();
  gestureOn = false;
  prevGesture = 'none';
  peaceArmed = true;
  peaceHoldTime = 0;
  peaceGapTime = 0;
  resetGestureMachine(performance.now());
  cameraBox.hidden = true;
  btnGesture.textContent = '✋ 开启手势';
  btnGesture.classList.remove('on');
  scene.clearSelection();
  setStatus('手势已关闭 · 拖动画面转动，点击照片查看');
}

btnGesture.addEventListener('click', () => {
  if (gestureOn) disableGesture();
  else enableGesture();
});

function applyGesture(now, dt) {
  if (!hand) return;
  hand.update(now);

  const videoMode = !!(scene.selected && scene.selected.isVideo);

  // 页面切后台/长时间掉帧后恢复：重新计时，避免回来瞬间触发
  if (now - lastApplyAt > 400) {
    if (gCommitted === 'pinch') scene.clearSelection();
    gCommitted = 'none';
    gRaw = 'none';
    gRawSince = now;
    gLostSince = 0;
    clearThumbWindow();
    wasPresent = false;
    thumbArmed = true;
    hideGestureAim();
    aimRefX = null;
    aimRefY = null;
  }
  lastApplyAt = now;

  // 进入 / 离开「视频模式」（选中视频）时重置状态，避免切换瞬间触发别的手势
  if (videoMode !== videoFocusPrev) {
    videoFocusPrev = videoMode;
    gCommitted = 'none';
    gRaw = 'none';
    gRawSince = now;
    gLostSince = 0;
    thumbConfirmUntil = 0;
    thumbArmed = true;
    clearThumbWindow();
    lastGestureUi = 0;
    hideGestureAim();
  }

  const present = hand.present;
  if (present && !wasPresent) {
    // 手刚进入画面：0.3 秒静默期，防止伸进取景框的过渡动作误触发
    handPresentSince = now;
    clearThumbWindow();
    thumbArmed = true;
    gRaw = 'none';
    gRawSince = now;
    aimRefX = null;
    aimRefY = null;
    hideGestureAim();
  }
  wasPresent = present;

  const quiet = present && (now - handPresentSince) / 1000 < HAND_QUIET;
  // 静默期里记录手自然停放的位置，作为之后小范围瞄准的中心
  if (present && quiet) {
    aimRefX = 1 - hand.palmX;
    aimRefY = hand.palmY;
  }
  const raw = present ? (quiet ? 'none' : hand.state) : 'none';
  const thumbsSignal = present && !quiet && !!hand.thumbsUp;

  if (raw !== gRaw) {
    gRaw = raw;
    gRawSince = now;
    if (raw === 'none') gLostSince = now;
  }
  if (present) gLostSince = 0;
  const heldSec = (now - gRawSince) / 1000;

  // 掌心瞄准（🤏 自由选照片）：靠近照片时只瞄准，不响应手掌转动
  const aimNow = updateGestureAim(present, quiet, videoMode, raw, dt);

  // 👍 滑动窗口：最近约 0.45 秒里多数帧识别为竖大拇指就触发，中途抖一下不会清零
  if (present && !quiet) {
    const step = Math.max(0.001, Math.min(0.06, dt || 0.016));
    thumbSamples.push({ t: now, ok: thumbsSignal, w: step });
  }
  const cutoff = now - THUMB_WINDOW * 1000;
  while (thumbSamples.length && thumbSamples[0].t < cutoff) thumbSamples.shift();
  let totalW = 0;
  let okW = 0;
  for (const s of thumbSamples) {
    totalW += s.w;
    if (s.ok) okW += s.w;
  }
  thumbRatio = totalW > 0 ? okW / totalW : 0;
  thumbSpan = thumbSamples.length ? (now - thumbSamples[0].t) / 1000 : 0;
  thumbHoldTime = Math.min(THUMB_HOLD, thumbSpan);
  thumbGapTime = thumbArmed ? 0 : (thumbLeaveSince ? (now - thumbLeaveSince) / 1000 : 0);

  // 1) 已确认手势的松开判定（松开时不触发新效果，只做收尾）
  if (gCommitted !== 'none') {
    const leaveSec = gCommitted === 'pinch' ? PINCH_RELEASE : GESTURE_RELEASE;
    const shouldRelease = present
      ? raw !== gCommitted && heldSec >= leaveSec
      : gLostSince > 0 && (now - gLostSince) / 1000 >= LOST_RELEASE;
    if (shouldRelease) {
      const ended = gCommitted;
      gCommitted = 'none';
      if (ended === 'pinch' && !videoMode) scene.clearSelection();
    }
  }

  // 👍 触发后需离开该手势一段时间才重新武装
  if (!thumbArmed) {
    if (present && !thumbsSignal) {
      if (!thumbLeaveSince) thumbLeaveSince = now;
      else if ((now - thumbLeaveSince) / 1000 >= THUMB_REARM) {
        thumbArmed = true;
        thumbLeaveSince = 0;
        clearThumbWindow();
      }
    } else {
      thumbLeaveSince = 0;
    }
  }

  // 2) 确认触发
  //    👍 用窗口多数判定；选中视频时其他手势全部让路，避免抢走选中的视频或改场景
  const thumbTrigger =
    present &&
    !quiet &&
    thumbArmed &&
    thumbSpan >= THUMB_MIN_SPAN &&
    thumbRatio >= THUMB_RATIO;

  if (thumbTrigger) {
    thumbArmed = false;
    thumbLeaveSince = 0;
    thumbConfirmUntil = now + 1400;
    gCommitted = 'thumbsUp';
    triggerThumbsUp();
  } else if (
    !videoMode &&
    present &&
    !quiet &&
    raw !== 'none' &&
    raw !== 'thumbsUp' &&
    raw !== gCommitted &&
    heldSec >= (GESTURE_HOLD[raw] || 0.3)
  ) {
    const g = raw;
    if (gCommitted === 'pinch' && g !== 'pinch') scene.clearSelection();
    gCommitted = g;
    if (g === 'fist') {
      scene.setMorph(0);
      setStatus('✊ 握拳 · 聚成一棵树', { lock: 1400 });
    } else if (g === 'open') {
      scene.setMorph(1);
      setStatus('🖐 张开手掌 · 散成星河', { lock: 1400 });
    } else if (g === 'pinch') {
      let idx = aimNow;
      if (idx < 0 && aimActive) idx = scene.pickAt(aimX, aimY, gestureAimRadius() * 1.25);
      if (idx >= 0) {
        scene.selectIndex(idx);
        setStatus('🤏 已拿起照片 · 松开手指放回', { lock: 1400 });
      } else {
        setStatus('🤏 把手掌移到照片上再捏合（对准时会出现金色瞄准圈）', { lock: 2200 });
      }
    } else if (g === 'peace') {
      scene.setPhotoWall(!scene.wallMode);
      setStatus(
        scene.wallMode ? '✌️ 比耶 · 照片墙已打开（再比一次收起）' : '✌️ 比耶 · 照片墙已收起',
        { lock: 1600 }
      );
    }
  }

  // 3) 转动：只在手势稳定、且不处于确认/切换过程中才响应掌心移动
  const canRotate = videoMode
    ? present && !quiet && heldSec >= 0.12 && raw !== 'thumbsUp' && raw !== 'pinch'
    : present &&
      !quiet &&
      heldSec >= 0.12 &&
      raw === gCommitted &&
      raw !== 'pinch' &&
      raw !== 'peace' &&
      raw !== 'thumbsUp' &&
      aimTarget < 0;
  if (canRotate && hand.prevPalmX !== null) {
    const delta = -hand.deltaX;
    if (Math.abs(delta) < 0.18) scene.addRotation(delta * 4.8);
  }

  // 4) 摄像头角标 + 状态栏（节流刷新）
  if (now - lastGestureUi > 140) {
    lastGestureUi = now;
    const badgeMap = {
      fist: '✊ 握拳',
      open: '🖐 张开',
      pinch: '🤏 捏合',
      peace: '✌️ 比耶',
      thumbsUp: '👍 点赞',
    };
    const thumbProgress = `👍 保持 ${Math.min(THUMB_HOLD, thumbSpan).toFixed(1)}/${THUMB_HOLD}s`;
    const thumbShowing = thumbsSignal || (thumbRatio >= 0.28 && thumbSpan > 0.1);
    if (cameraTag) {
      if (!present) cameraTag.textContent = '把手放进取景框';
      else if (quiet) cameraTag.textContent = '识别中…';
      else if (videoMode) {
        if (gCommitted === 'thumbsUp') cameraTag.textContent = '👍 已确认';
        else if (thumbShowing) cameraTag.textContent = thumbProgress;
        else cameraTag.textContent = '🎬 视频模式';
      } else if (thumbShowing) {
        cameraTag.textContent = gCommitted === 'thumbsUp' ? '👍 已确认' : thumbProgress;
      } else if (raw === 'none' && aimTarget >= 0) {
        cameraTag.textContent = '🎯 已对准照片';
      } else if (raw !== 'none' && raw !== gCommitted) {
        cameraTag.textContent = `${badgeMap[raw] || '✋'} 确认中…`;
      } else {
        cameraTag.textContent = badgeMap[raw] || '✋ 识别中';
      }
    }
    if (now < statusLockUntil) return;
    if (!present) {
      setStatus('把手放进取景框里，手心对着摄像头');
    } else if (quiet) {
      setStatus('正在识别手势…');
    } else if (thumbShowing) {
      if (scene.selected && scene.selected.isVideo) {
        setStatus(
          gCommitted === 'thumbsUp'
            ? '👍 已确认 · 播放视频'
            : `👍 保持 ${THUMB_HOLD} 秒，保持住即播放视频`
        );
      } else {
        setStatus(`👍 先点开一个视频，再比 👍 保持 ${THUMB_HOLD} 秒播放`);
      }
    } else if (videoMode) {
      setStatus(`视频已选中 · 点 ▶ 或比 👍 保持 ${THUMB_HOLD} 秒播放（其他手势暂时让路）`);
    } else if (raw !== 'none' && raw !== gCommitted) {
      setStatus(`正在确认 ${CONFIRM_HINT[raw] || '手势'}… 保持一下才触发`);
    } else if (raw === 'pinch') {
      setStatus('🤏 已拿起照片 · 松开手指放回树上');
    } else if (raw === 'fist') {
      setStatus('✊ 握拳 · 聚成一棵树');
    } else if (raw === 'open') {
      setStatus('🖐 张开手掌 · 散成星河');
    } else if (raw === 'peace') {
      setStatus(scene.wallMode ? '✌️ 照片墙已打开 · 再比一次收起' : '✌️ 比耶 · 照片墙');
    } else if (raw === 'none' && aimTarget >= 0) {
      setStatus('🤏 已对准照片 · 捏合拿起（松开手指放回）');
    } else {
      setStatus('✋ 移动手掌转动 · 握拳聚树 / 张掌散开 / 捏合照 / 比耶照片墙 / 👍 播视频');
    }
  }
}

/* ------------------------------------------------------------------ */
/* 自动转动 / 音乐 / 保存                                               */
/* ------------------------------------------------------------------ */
btnAuto.addEventListener('click', () => {
  scene.autoRotate = !scene.autoRotate;
  btnAuto.classList.toggle('on', scene.autoRotate);
  btnAuto.textContent = scene.autoRotate ? '↻ 自动转动' : '↻ 已暂停转动';
});

/* ------------------------------------------------------------------ */
/* 主题切换                                                            */
/* ------------------------------------------------------------------ */
const THEME_ORDER = ['starry', 'rose', 'emerald'];
const THEME_KEY = 'ct3d.theme.v2';
const THEME_ALIASES = { ice: 'starry' };

function applyTheme(key, { save = true } = {}) {
  key = THEME_ALIASES[key] || key;
  if (!THEMES[key]) key = 'starry';
  scene.setTheme(key);
  fireworks.setTheme(key);
  for (const k of THEME_ORDER) document.body.classList.remove(THEMES[k].bodyClass);
  document.body.classList.add(THEMES[key].bodyClass);
  document.documentElement.style.setProperty('--gold', THEMES[key].css.gold);
  document.documentElement.style.setProperty('--gold-strong', THEMES[key].css.goldStrong);
  btnTheme.textContent = `🎨 ${THEMES[key].name}`;
  if (save) {
    try {
      localStorage.setItem(THEME_KEY, key);
    } catch (err) {
      /* ignore */
    }
  }
  return key;
}

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY) || 'starry';
    const key = THEME_ALIASES[saved] || saved;
    return THEMES[key] ? key : 'starry';
  } catch (err) {
    return 'starry';
  }
}

btnTheme.addEventListener('click', () => {
  const cur = scene.themeKey;
  const next = THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1) % THEME_ORDER.length];
  applyTheme(next);
  setStatus(`已切换主题：${THEMES[next].name}`, { lock: 1600 });
});

/* ------------------------------------------------------------------ */
/* 音乐：网页内播放（网易云链接 / 本机音频），或唤起音乐 App             */
/* ------------------------------------------------------------------ */
const musicModal = $('#musicModal');
const musicAudio = $('#musicAudio');
const musicTrack = $('#musicTrack');
const musicFileInput = $('#musicFileInput');
const musicAppTip = $('#musicAppTip');
const musicWebFallback = $('#musicWebFallback');
const musicLinkInput = $('#musicLinkInput');
const musicMsg = $('#musicMsg');
const MUSIC_KEY = 'ct3d.music.v1';
const DEFAULT_MUSIC = {
  type: 'netease',
  id: '3470428157',
  title: '落单恋人 · 冰城之子Moyu',
};
const AUTOPLAY_EVENTS = ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'];
let autoplayPending = false; // 等待用户第一次点击/触摸后开始播放
let autoplayArmed = false;
let autoplayTrying = false;
const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const isMobileDevice = isIOS || isAndroid;
let musicPanelOpen = false;
let musicUrl = '';
let musicName = '';
let musicKind = ''; // 'local' | 'netease' | 'direct'

if (musicAppTip) {
  musicAppTip.textContent = isMobileDevice
    ? '手机会打开对应 App（没跳转就手动打开）；选好歌后切回本页面，音乐会继续播放。'
    : '电脑会尝试调用已安装的桌面客户端；没安装或没反应的话，用下面的网页版。选好歌后切回本页面继续播放。';
}
if (musicWebFallback) musicWebFallback.hidden = isMobileDevice;

function syncMusicButton() {
  const playing = !musicAudio.paused && !musicAudio.ended && !!musicAudio.src;
  btnMusic.classList.toggle('on', musicPanelOpen || playing);
}

function setMusicMsg(text, { error = false } = {}) {
  if (!musicMsg) return;
  if (!text) {
    musicMsg.hidden = true;
    musicMsg.textContent = '';
    musicMsg.classList.remove('error');
    return;
  }
  musicMsg.hidden = false;
  musicMsg.textContent = text;
  musicMsg.classList.toggle('error', !!error);
}

function disarmAutoplay() {
  if (!autoplayArmed) return;
  autoplayArmed = false;
  for (const ev of AUTOPLAY_EVENTS) {
    window.removeEventListener(ev, onAutoplayGesture, true);
  }
}

function armAutoplay() {
  if (autoplayArmed) return;
  autoplayArmed = true;
  for (const ev of AUTOPLAY_EVENTS) {
    window.addEventListener(ev, onAutoplayGesture, { capture: true, passive: true });
  }
}

function onAutoplayGesture() {
  if (!autoplayPending) {
    disarmAutoplay();
    return;
  }
  tryAutoplayPlay();
}

function tryAutoplayPlay() {
  if (!autoplayPending || autoplayTrying || !musicAudio.src) return;
  autoplayTrying = true;
  let p;
  try {
    p = musicAudio.play();
  } catch (err) {
    autoplayTrying = false;
    return;
  }
  if (!p || !p.then) {
    autoplayTrying = false;
    if (!musicAudio.paused) {
      autoplayPending = false;
      disarmAutoplay();
    }
    return;
  }
  p.then(() => {
    autoplayTrying = false;
    autoplayPending = false;
    disarmAutoplay();
  }).catch((err) => {
    autoplayTrying = false;
    if (autoplayPending && err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
      armAutoplay();
    }
  });
}

function saveMusicSource(entry) {
  try {
    localStorage.setItem(MUSIC_KEY, JSON.stringify(entry));
  } catch (err) {
    /* ignore */
  }
}

function loadMusicSource() {
  try {
    const v = JSON.parse(localStorage.getItem(MUSIC_KEY) || 'null');
    if (v && (v.type === 'netease' || v.type === 'direct')) return v;
  } catch (err) {
    /* ignore */
  }
  return null;
}

function clearMusicSource() {
  try {
    localStorage.removeItem(MUSIC_KEY);
  } catch (err) {
    /* ignore */
  }
}

function releaseLocalUrl() {
  if (musicUrl) {
    URL.revokeObjectURL(musicUrl);
    musicUrl = '';
  }
}

function openMusicPanel() {
  musicModal.hidden = false;
  musicPanelOpen = true;
  syncMusicButton();
  setStatus('音乐面板：在网页里播放，或打开音乐 App 后台播放', { lock: 1800 });
}

function closeMusicPanel() {
  musicModal.hidden = true;
  musicPanelOpen = false;
  syncMusicButton();
}

btnMusic.addEventListener('click', openMusicPanel);
$('#musicClose').addEventListener('click', closeMusicPanel);
musicModal.addEventListener('click', (e) => {
  if (e.target === musicModal) closeMusicPanel();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !musicModal.hidden) closeMusicPanel();
});

function openMusicApp(kind) {
  const apps = {
    netease: { name: '网易云音乐', scheme: 'orpheus://' },
    qq: { name: 'QQ 音乐', scheme: 'qqmusic://' },
  };
  const app = apps[kind];
  if (!app) return;
  autoplayPending = false;
  autoplayTrying = false;
  disarmAutoplay();
  musicAudio.pause();
  if (isWeChat) {
    setStatus('微信内无法直接打开音乐 App · 请点右上角 ··· 选择「在浏览器中打开」', {
      error: true,
      lock: 5000,
    });
    return;
  }
  // 在用户点击里用临时链接唤起客户端（手机 App 或电脑桌面客户端）；
  // 浏览器无法检测是否安装，没安装/没反应时页面停留，可手动打开或用网页版
  try {
    const a = document.createElement('a');
    a.href = app.scheme;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    /* ignore */
  }
  if (isMobileDevice) {
    closeMusicPanel();
    setStatus(`正在打开${app.name}…选好歌后切回本页即可`, { lock: 4500 });
  } else {
    closeMusicPanel();
    setStatus(`正在打开${app.name}客户端…没反应就用面板里的网页版`, { lock: 4500 });
  }
}

$('#musicNetEase').addEventListener('click', () => openMusicApp('netease'));
$('#musicQQ').addEventListener('click', () => openMusicApp('qq'));

function beginAudio(src, { kind, name, persistEntry = null, autoplay = true, gestureFallback = false } = {}) {
  autoplayPending = false;
  autoplayTrying = false;
  disarmAutoplay();
  try {
    musicAudio.pause();
  } catch (err) {
    /* ignore */
  }
  if (kind !== 'local') releaseLocalUrl();
  musicKind = kind;
  musicName = name || '音乐';
  musicTrack.textContent = musicName;
  musicTrack.classList.add('has-track');
  musicAudio.hidden = false;
  musicAudio.loop = true;
  musicAudio.src = src;
  musicAudio.load();
  if (persistEntry) saveMusicSource(persistEntry);
  else if (kind === 'local') clearMusicSource();
  setMusicMsg('');
  if (autoplay) {
    if (gestureFallback) {
      // 首页自动播放：浏览器若拦截，则等用户第一次点击/触摸屏幕时再播
      autoplayPending = true;
      autoplayTrying = true;
      let p;
      try {
        p = musicAudio.play();
      } catch (err) {
        autoplayPending = false;
        autoplayTrying = false;
        return;
      }
      if (p && p.then) {
        p.then(() => {
          autoplayTrying = false;
          autoplayPending = false;
          disarmAutoplay();
        }).catch((err) => {
          autoplayTrying = false;
          if (!autoplayPending) return;
          if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
            armAutoplay();
            setStatus('🎵 点击屏幕任意处即可播放音乐', { lock: 4500 });
            setMusicMsg('浏览器限制自动播放，点一下屏幕或播放器即可开始播放');
          } else {
            autoplayPending = false;
            disarmAutoplay();
          }
        });
      } else {
        autoplayPending = false;
        autoplayTrying = false;
      }
    } else {
      const p = musicAudio.play();
      if (p && p.catch) {
        p.catch(() => {
          if (!musicKind) return; // 已经触发 error 事件，由错误提示接管
          setMusicMsg('已加载音乐，点播放器上的播放键开始播放');
          setStatus('已加载音乐，点播放器上的播放键开始播放', { lock: 2600 });
        });
      }
    }
  }
}

function remoteSrc(entry) {
  return entry.type === 'netease'
    ? `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(entry.id)}.mp3`
    : entry.url;
}

function remoteTitle(entry) {
  if (entry.title) return entry.title;
  return entry.type === 'netease' ? `网易云歌曲 #${entry.id}` : '网络音频';
}

function playRemote(entry, { autoplay = true, persist = true, silent = false, gestureFallback = false } = {}) {
  const name = remoteTitle(entry);
  beginAudio(remoteSrc(entry), {
    kind: entry.type,
    name,
    persistEntry: persist ? entry : null,
    autoplay,
    gestureFallback,
  });
  if (!silent) {
    const tip = `正在网页里播放${entry.type === 'netease' ? '网易云歌曲' : '网络音频'}；如果没声音，点播放器上的播放键。`;
    setMusicMsg(tip);
    setStatus(`正在网页内播放：${name}`, { lock: 2400 });
  }
}

function parseMusicInput(raw) {
  const text = (raw || '').trim();
  if (!text) return { type: 'empty' };
  if (/^\d{5,}$/.test(text)) return { type: 'netease', id: text };
  const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
  const urlStr = urlMatch ? urlMatch[0] : text;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(urlStr) ? urlStr : `https://${urlStr}`);
  } catch (err) {
    return { type: 'invalid' };
  }
  const host = url.hostname.toLowerCase();
  if (host.endsWith('163cn.tv')) return { type: 'netease-short' };
  if (host.endsWith('music.163.com')) {
    const hashQuery = url.hash.includes('?') ? new URLSearchParams(url.hash.split('?')[1]) : null;
    const id =
      url.searchParams.get('id') ||
      (hashQuery && hashQuery.get('id')) ||
      (url.pathname.match(/\/song\/(\d+)/) || [])[1];
    if (id && /^\d+$/.test(id)) return { type: 'netease', id };
    return { type: 'netease-noid' };
  }
  if (host === 'qq.com' || host.endsWith('.qq.com')) return { type: 'qq' };
  if (/\.(mp3|m4a|aac|wav|flac|ogg|opus)(?:$|[?#])/i.test(urlStr)) {
    return { type: 'direct', url: urlStr };
  }
  return { type: 'invalid' };
}

function submitMusicLink() {
  const raw = (musicLinkInput && musicLinkInput.value) || '';
  const parsed = parseMusicInput(raw);
  if (parsed.type === 'empty') {
    setMusicMsg('请先粘贴网易云歌曲分享链接或歌曲 ID', { error: true });
    return;
  }
  if (parsed.type === 'netease') {
    const titleMatch = raw.match(/《([^》]{1,40})》/);
    playRemote({
      type: 'netease',
      id: parsed.id,
      title: titleMatch ? titleMatch[1].trim() : '',
    });
    return;
  }
  if (parsed.type === 'direct') {
    playRemote({ type: 'direct', url: parsed.url });
    return;
  }
  if (parsed.type === 'qq') {
    setMusicMsg(
      'QQ 音乐没有公开的网页音频地址，无法直接在网页里播放；可以选本机音频文件，或点下面的「QQ 音乐」用客户端播放。',
      { error: true }
    );
    return;
  }
  if (parsed.type === 'netease-short') {
    setMusicMsg('这是网易云短链接，请先在浏览器打开后复制完整歌曲链接（或直接填歌曲 ID）', {
      error: true,
    });
    return;
  }
  if (parsed.type === 'netease-noid') {
    setMusicMsg('这个网易云链接里没有歌曲 ID，请在歌曲页面点「分享 → 复制链接」再粘贴', {
      error: true,
    });
    return;
  }
  setMusicMsg('没认出这个链接：请粘贴网易云歌曲分享链接、歌曲 ID 或音频直链', { error: true });
}

if (musicLinkInput) {
  musicLinkInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      submitMusicLink();
    }
  });
}
$('#musicLinkPlay').addEventListener('click', submitMusicLink);

$('#musicPick').addEventListener('click', () => musicFileInput.click());

musicFileInput.addEventListener('change', () => {
  const file = (musicFileInput.files || [])[0];
  musicFileInput.value = '';
  if (!file) return;
  if (
    !file.type.startsWith('audio/') &&
    !/\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(file.name)
  ) {
    setStatus('请选择音频文件（MP3 / M4A / WAV 等）', { error: true, lock: 3000 });
    setMusicMsg('请选择音频文件（MP3 / M4A / WAV 等）', { error: true });
    return;
  }
  releaseLocalUrl();
  musicUrl = URL.createObjectURL(file);
  const name = file.name.replace(/\.[^.]+$/, '') || '本机音乐';
  beginAudio(musicUrl, { kind: 'local', name });
  setStatus(`已选择本机音乐：${musicName}`, { lock: 2400 });
});

musicAudio.addEventListener('play', () => {
  autoplayPending = false;
  autoplayTrying = false;
  disarmAutoplay();
  if (musicMsg && !musicMsg.hidden && /自动播放/.test(musicMsg.textContent || '')) setMusicMsg('');
  syncMusicButton();
  if (musicName) setStatus(`正在网页内播放：${musicName}`, { lock: 1800 });
});
musicAudio.addEventListener('pause', syncMusicButton);
musicAudio.addEventListener('ended', syncMusicButton);
musicAudio.addEventListener('error', () => {
  if (!musicAudio.src) return;
  autoplayPending = false;
  autoplayTrying = false;
  disarmAutoplay();
  const remote = musicKind === 'netease' || musicKind === 'direct';
  const text = remote
    ? '这首歌无法在网页里播放（可能是 VIP、版权受限或链接失效）；可以换一首，或改用本机音频文件。'
    : '这个音频无法在浏览器里播放，请换成 MP3 / M4A / WAV 文件。';
  setStatus(text, { error: true, lock: 5500 });
  setMusicMsg(text, { error: true });
  if (remote) {
    clearMusicSource();
    musicTrack.textContent = `${musicName} · 无法播放`;
    musicTrack.classList.remove('has-track');
  }
  try {
    musicAudio.pause();
  } catch (err) {
    /* ignore */
  }
  musicAudio.hidden = true;
  musicAudio.removeAttribute('src');
  try {
    musicAudio.load();
  } catch (err) {
    /* ignore */
  }
  musicKind = '';
  syncMusicButton();
});

// 打开网页自动播放默认音乐（网易云《落单恋人》）；若用户之前选过其他网页音乐则播放用户选的。
// 浏览器拦截有声自动播放时，会等用户第一次点击/触摸屏幕时再开始播放。
(function initPageMusic() {
  const saved = loadMusicSource();
  let entry = null;
  if (saved && saved.type === 'netease' && /^\d+$/.test(saved.id || '')) {
    entry = saved;
    if (musicLinkInput) musicLinkInput.value = `https://music.163.com/song?id=${saved.id}`;
  } else if (saved && saved.type === 'direct' && saved.url) {
    entry = saved;
    if (musicLinkInput) musicLinkInput.value = saved.url;
  } else {
    entry = DEFAULT_MUSIC;
    if (musicLinkInput) musicLinkInput.value = `https://music.163.com/song?id=${DEFAULT_MUSIC.id}`;
  }
  playRemote(entry, { autoplay: true, persist: false, silent: true, gestureFallback: true });
})();

/* ------------------------------------------------------------------ */
/* 全屏烟花                                                            */
/* ------------------------------------------------------------------ */
btnFireworks.addEventListener('click', () => {
  if (fireworks.running) {
    fireworks.stop();
    btnFireworks.classList.remove('on');
    btnFireworks.textContent = '🎆 烟花';
    setStatus('烟花已关闭', { lock: 1600 });
  } else {
    fireworks.start();
    btnFireworks.classList.add('on');
    btnFireworks.textContent = '🎆 关闭';
    setStatus('🎆 烟花开始 · 再点一次关闭', { lock: 1800 });
  }
});

btnSave.addEventListener('click', () => {
  try {
    setStatus('正在生成画面…', { lock: 1200 });
    const url = scene.exportPNG('Merry Christmas', wishValue);
    shotImage.src = url;
    shotDownload.href = url;
    shotModal.hidden = false;
  } catch (err) {
    console.error(err);
    setStatus('保存失败：' + err.message, { error: true, lock: 3000 });
  }
});

$('#shotClose').addEventListener('click', () => {
  shotModal.hidden = true;
});
shotModal.addEventListener('click', (e) => {
  if (e.target === shotModal) shotModal.hidden = true;
});

/* ------------------------------------------------------------------ */
/* 主循环                                                              */
/* ------------------------------------------------------------------ */
let lastFrame = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000)) || 0;
  lastFrame = now;

  if (gestureOn) applyGesture(now, dt);

  scene.update(dt);
  updateMorphUI();
  syncInlineVideo();
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */
if (new URLSearchParams(location.search).has('debug')) window.__ctScene = scene;
if (new URLSearchParams(location.search).has('debug')) window.__ctFireworks = fireworks;
if (new URLSearchParams(location.search).has('debug')) {
  window.__ctVideo = {
    triggerThumbsUp,
    syncInlineVideo,
    handlePhotoClick,
    thumbState: () => ({
      armed: thumbArmed,
      hold: thumbHoldTime,
      gap: thumbGapTime,
      confirmUntil: thumbConfirmUntil,
      ratio: +thumbRatio.toFixed(2),
      span: +thumbSpan.toFixed(2),
      signal: !!(hand && hand.thumbsUp),
      committed: gCommitted,
      raw: gRaw,
      videoMode: !!(scene.selected && scene.selected.isVideo),
    }),
  };
  window.__ctGestureTest = {
    setHand(h) {
      hand = h;
      resetGestureMachine(performance.now());
    },
    step(now, dt) {
      applyGesture(now, dt);
    },
    state: () => ({
      raw: gRaw,
      committed: gCommitted,
      armed: thumbArmed,
      ratio: +thumbRatio.toFixed(2),
      span: +thumbSpan.toFixed(2),
      videoMode: !!(scene.selected && scene.selected.isVideo),
      aimActive,
      aimTarget,
      aimX: Math.round(aimX),
      aimY: Math.round(aimY),
    }),
  };
}
if (new URLSearchParams(location.search).has('debug')) window.__ctGestureCache = gestureCacheDebug;

applyTheme(loadTheme(), { save: false });
renderWish(loadWish(), false);
initGestureCache();
if (isWeChat) {
  $('#wechatTip').hidden = false;
  document.body.classList.add('has-wechat-tip');
  $('#wechatTipClose').addEventListener('click', () => {
    $('#wechatTip').hidden = true;
    document.body.classList.remove('has-wechat-tip');
  });
}
initPhotos().catch((err) => console.error('photo init failed', err));
requestAnimationFrame(frame);

// WebGL 上下文丢失时给出提示
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  setStatus('图形渲染被系统暂停 · 刷新页面即可恢复', { error: true });
});
