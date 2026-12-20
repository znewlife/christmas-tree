// 3D 粒子圣诞树 + 照片挂树场景（Three.js）
import * as THREE from '../vendor/three.module.min.js?v=17';

// 主题：粒子配色 / 树顶星 / 柔光 / 背景 / 极光 / UI 强调色
// 每个主题 6 个颜色角色：0-2 树体主色（暗→亮），3 螺旋光带/彩灯，4 白色亮点，5 暖色点缀
export const THEMES = {
  // 默认主题：对齐参考视频的「深蓝紫极光 + 冷白/淡紫发光树 + 暖色照片」
  starry: {
    name: '星河冷白',
    bodyClass: 'theme-starry',
    palette: [
      [0.24, 0.20, 0.52],   // 深靛紫（暗部粒子/光晕）
      [0.55, 0.46, 0.86],   // 淡紫
      [0.86, 0.78, 0.95],   // 粉白
      [0.35, 0.72, 1.00],   // 冰蓝光带
      [0.92, 0.94, 1.00],   // 冷白亮星
      [1.00, 0.62, 0.52],   // 珊瑚暖色点缀
    ],
    glow: 0x3a3580,
    star: 0xe6f0ff,
    snow: 0xe4efff,
    dust: [0xcfe4ff],
    aurora: [0x5b9bff, 0x7ae2ff, 0x6f8cff],
    nebula: [0x6a4dff, 0x3f7cff, 0xb055ff, 0x56d5ff, 0xff7ab8],
    bg: ['#1b1d46', '#0b0c1f', '#05050c'],
    css: { gold: '#d9e3ff', goldStrong: '#8fb7ff' },
  },
  rose: {
    name: '粉白浪漫',
    bodyClass: 'theme-rose',
    palette: [
      [0.55, 0.16, 0.36],
      [0.95, 0.30, 0.58],
      [1.00, 0.74, 0.86],
      [1.00, 0.84, 0.55],
      [1.00, 0.96, 0.92],
      [1.00, 0.55, 0.60],
    ],
    glow: 0x6b1d46,
    star: 0xffd7e6,
    snow: 0xffe9f2,
    dust: [0xffd9ec],
    aurora: [0xff5b9d, 0xff9ecb, 0x9a5bff],
    nebula: [0xff5b9d, 0xc85bff, 0xff9ecb, 0xffc07a, 0x8f6bff],
    bg: ['#3a1b3d', '#1a0f26', '#07050c'],
    css: { gold: '#ffd0e2', goldStrong: '#ffa8c8' },
  },
  emerald: {
    name: '经典绿金',
    bodyClass: 'theme-emerald',
    palette: [
      [0.04, 0.48, 0.30],
      [0.08, 0.78, 0.44],
      [0.42, 1.00, 0.70],
      [1.00, 0.78, 0.36],
      [1.00, 0.95, 0.82],
      [1.00, 0.52, 0.30],
    ],
    glow: 0x0f7f57,
    star: 0xffe9b8,
    snow: 0xe6efff,
    dust: [0xffe6b0],
    aurora: [0x1fd18a, 0x4fe6c0, 0x2f7cff],
    nebula: [0x1fd18a, 0x2f9cff, 0x7affc8, 0xffd67a, 0x4fe6c0],
    bg: ['#16233f', '#0a1226', '#04070f'],
    css: { gold: '#ffd98c', goldStrong: '#ffbe5c' },
  },
};

const TAU = Math.PI * 2;
const TREE_H = 7.2;
const TREE_R = 2.55;
const TREE_TURNS = 12.5;
const PHOTO_W = 0.94;
const PHOTO_H = 1.15;

const rand = (a, b) => a + Math.random() * (b - a);

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function makeSoftDotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAuroraTexture(intensity = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  // 几道竖向柔光柱，叠加成极光帘幕
  for (let k = 0; k < 6; k++) {
    const cx = 256 * (0.12 + 0.15 * k);
    const w = (0.055 + 0.045 * (k % 3)) * 256 * intensity;
    const grad = g.createLinearGradient(cx - w, 0, cx + w, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.50 + 0.18 * (k % 3)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(cx - w, 0, w * 2, 512);
  }
  // 纵向渐隐（上下淡出）
  g.globalCompositeOperation = 'destination-in';
  const vg = g.createLinearGradient(0, 0, 0, 512);
  vg.addColorStop(0, 'rgba(255,255,255,0)');
  vg.addColorStop(0.28, 'rgba(255,255,255,1)');
  vg.addColorStop(0.62, 'rgba(255,255,255,0.9)');
  vg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 256, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNebulaTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  // 由多团柔光叠加成的云状星云
  const blobs = [
    [0.50, 0.50, 0.46, 0.34],
    [0.36, 0.42, 0.28, 0.30],
    [0.64, 0.56, 0.30, 0.28],
    [0.46, 0.66, 0.24, 0.24],
    [0.60, 0.34, 0.22, 0.22],
    [0.52, 0.48, 0.20, 0.30],
  ];
  for (const [px, py, pr, a] of blobs) {
    const grad = g.createRadialGradient(256 * px, 256 * py, 0, 256 * px, 256 * py, 256 * pr);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.55, `rgba(255,255,255,${a * 0.35})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }
  // 边缘渐隐，避免方形硬边
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.72, 'rgba(255,255,255,0.85)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStreakTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.94, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 32);
  g.globalCompositeOperation = 'destination-in';
  const vg = g.createLinearGradient(0, 0, 0, 32);
  vg.addColorStop(0, 'rgba(255,255,255,0)');
  vg.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  vg.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  vg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 256, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const glow = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, 'rgba(255,246,214,0.95)');
  glow.addColorStop(0.22, 'rgba(255,224,150,0.5)');
  glow.addColorStop(0.55, 'rgba(255,204,120,0.14)');
  glow.addColorStop(1, 'rgba(255,204,120,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
  g.translate(128, 128);
  g.shadowColor = 'rgba(255,226,160,0.9)';
  g.shadowBlur = 24;
  g.fillStyle = 'rgba(255,250,232,1)';
  g.beginPath();
  g.moveTo(0, -112);
  g.quadraticCurveTo(12, -12, 112, 0);
  g.quadraticCurveTo(12, 12, 0, 112);
  g.quadraticCurveTo(-12, 12, -112, 0);
  g.quadraticCurveTo(-12, -12, 0, -112);
  g.fill();
  g.shadowBlur = 0;
  g.beginPath();
  g.arc(0, 0, 14, 0, TAU);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 生成拍立得相框纹理（白边 + 下方小字）
function makePolaroidTexture(dataURL, caption, isVideo = false) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const W = 256;
      const H = 312;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');

      // 相框
      const r = 12;
      g.beginPath();
      g.moveTo(r, 0);
      g.arcTo(W, 0, W, H, r);
      g.arcTo(W, H, 0, H, r);
      g.arcTo(0, H, 0, 0, r);
      g.arcTo(0, 0, W, 0, r);
      g.closePath();
      const paper = g.createLinearGradient(0, 0, W, H);
      paper.addColorStop(0, '#fffdf6');
      paper.addColorStop(0.7, '#f6efe0');
      paper.addColorStop(1, '#e9dfcc');
      g.fillStyle = paper;
      g.fill();
      g.save();
      g.clip();

      // 图片区域：cover 裁剪
      const pad = 15;
      const iw = W - pad * 2;
      const ih = 224;
      const scale = Math.max(iw / img.width, ih / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      g.drawImage(img, pad + (iw - dw) / 2, pad + (ih - dh) / 2, dw, dh);

      // 图片内阴影
      g.strokeStyle = 'rgba(60,40,30,0.18)';
      g.lineWidth = 2;
      g.strokeRect(pad, pad, iw, ih);

      // 视频封面：中间画一个播放标记
      if (isVideo) {
        const cx = W / 2;
        const cy = pad + ih / 2;
        g.fillStyle = 'rgba(8, 10, 24, 0.52)';
        g.beginPath();
        g.arc(cx, cy, 38, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 2.5;
        g.stroke();
        g.fillStyle = '#fffdf8';
        g.beginPath();
        g.moveTo(cx - 10, cy - 16);
        g.lineTo(cx + 18, cy);
        g.lineTo(cx - 10, cy + 16);
        g.closePath();
        g.fill();
      }

      // 底部题字
      g.fillStyle = '#8a7768';
      g.font = 'italic 20px Georgia, "Times New Roman", serif';
      g.textBaseline = 'middle';
      g.fillText(caption, pad + 2, H - 38);

      g.fillStyle = '#c0a48a';
      g.font = '11px system-ui, sans-serif';
      g.textAlign = 'right';
      g.fillText('12 · 25', W - pad, H - 38);
      g.restore();

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      resolve(tex);
    };
    img.onerror = reject;
    img.src = dataURL;
  });
}

export class TreeScene {
  constructor(canvas, { lowPower = false } = {}) {
    this.canvas = canvas;
    this.lowPower = lowPower;
    this.isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;

    this.progress = 1;        // 0 = 圣诞树，1 = 星河
    this.targetProgress = 0;  // 打开时从星河聚成树
    this.rotation = 0;
    this.rotationTarget = 0;
    this.autoRotate = true;
    this.paused = false;
    this.time = 0;
    this.themeKey = 'starry';
    this.theme = THEMES.starry;

    this.photos = [];
    this.selected = null;
    this.photoToken = 0;
    this.pickCursor = 0;
    this.wallMode = false; // 照片墙：所有照片在镜头前横排

    this._init();
    this._buildParticles();
    this._buildStars();
    this._buildSnow();
    this._buildExtras();
    this._buildDreamBackground();
    this._buildAurora();
    this._buildDust();
    this._buildBokeh();
    this._buildShootingStars();
    this.setTheme('starry');
    this._bindResize();
    this.resize();
  }

  _init() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.treeGroup = new THREE.Group();
    this.scene.add(this.treeGroup);

    this.camera.position.set(0, 1.0, 11.8);
    this.camera.lookAt(0, 0.25, 0);

    this._frontDir = new THREE.Vector3();
    this._frontPos = new THREE.Vector3();
  }

  _buildParticles() {
    const count = this.lowPower ? 16000 : 28000;
    const tree = new Float32Array(count * 3);
    const galaxy = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const sparkles = new Float32Array(count);

    // 每个粒子记录「角色」(0-2 树体色、3 光带/彩灯、4 白色亮点、5 暖色点缀) 与亮度，切换主题时重算颜色
    const meta = new Float32Array(count * 2);
    const palette = THEMES.starry.palette;
    const pickRole = () => {
      const r = Math.random();
      if (r < 0.30) return 0;
      if (r < 0.58) return 1;
      if (r < 0.76) return 2;
      if (r < 0.86) return 4;
      if (r < 0.94) return 5;
      return 3;
    };

    const tilt = 0.58;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const roll = Math.random();
      let x, y, z, isLight = false;

      if (roll < 0.58) {
        // 螺旋树表面
        const t = (i / count) * 0.94 + Math.random() * 0.06;
        const ang = t * TREE_TURNS * TAU + rand(-0.16, 0.16);
        const r = TREE_R * (1 - t) * rand(0.9, 1.03) + 0.06;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y = -TREE_H / 2 + t * TREE_H + rand(-0.06, 0.06);
      } else if (roll < 0.88) {
        // 树体内部填充
        const t = Math.pow(Math.random(), 0.78);
        const ang = Math.random() * TAU;
        const r = TREE_R * (1 - t) * Math.sqrt(Math.random()) * 0.92;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y = -TREE_H / 2 + t * TREE_H;
      } else {
        // 螺旋光带 / 彩灯
        isLight = true;
        const t = Math.pow(Math.random(), 0.9);
        const ang = t * TREE_TURNS * TAU * 0.85 + 0.6 + rand(-0.08, 0.08);
        const r = TREE_R * (1 - t) * 1.03 + 0.05;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y = -TREE_H / 2 + t * TREE_H;
      }

      tree[i3] = x;
      tree[i3 + 1] = y;
      tree[i3 + 2] = z;

      // 星河（三臂旋涡 + 光晕）
      let gx, gy, gz;
      if (Math.random() < 0.8) {
        const gr = Math.pow(Math.random(), 0.62) * 5.5;
        const arm = (i % 3) * (TAU / 3);
        const ga = arm + gr * 1.05 + rand(-0.42, 0.42);
        gx = Math.cos(ga) * gr + rand(-0.22, 0.22);
        const gz0 = Math.sin(ga) * gr + rand(-0.22, 0.22);
        const gy0 = rand(-0.42, 0.42) * Math.exp(-gr * 0.32);
        gy = gy0 * cosT - gz0 * sinT;
        gz = gy0 * sinT + gz0 * cosT;
      } else {
        const rr = rand(2.4, 6.4);
        const th = Math.random() * TAU;
        const ph = Math.acos(rand(-1, 1));
        gx = Math.sin(ph) * Math.cos(th) * rr;
        gy = Math.cos(ph) * rr * 0.7;
        gz = Math.sin(ph) * Math.sin(th) * rr;
      }
      galaxy[i3] = gx;
      galaxy[i3 + 1] = gy + 0.15;
      galaxy[i3 + 2] = gz;

      // 颜色 & 大小
      let role;
      if (isLight) {
        const rr = Math.random();
        role = rr < 0.6 ? 3 : rr < 0.85 ? 5 : 4;
      } else {
        role = pickRole();
      }
      const bright = rand(0.7, 1.1);
      meta[i * 2] = role;
      meta[i * 2 + 1] = bright;
      const col = palette[role];
      colors[i3] = Math.min(1, col[0] * bright);
      colors[i3 + 1] = Math.min(1, col[1] * bright);
      colors[i3 + 2] = Math.min(1, col[2] * bright);

      // 亮点/十字星芒：少量较大的闪烁粒子
      let sparkle = 0;
      if (role === 4) sparkle = Math.random() < 0.65 ? 1 : 0;
      else if (role === 5) sparkle = Math.random() < 0.35 ? 1 : 0;
      else if (role === 3) sparkle = Math.random() < 0.22 ? 1 : 0;
      else sparkle = Math.random() < 0.015 ? 1 : 0;
      sparkles[i] = sparkle;

      if (sparkle) sizes[i] = rand(1.5, 2.55);
      else if (isLight) sizes[i] = rand(1.0, 1.75);
      else if (role === 4) sizes[i] = rand(0.85, 1.25);
      else sizes[i] = rand(0.38, 0.92);
      phases[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(tree, 3)); // 占位，实际用 aTree
    geo.setAttribute('aTree', new THREE.BufferAttribute(tree, 3));
    geo.setAttribute('aGalaxy', new THREE.BufferAttribute(galaxy, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSparkle', new THREE.BufferAttribute(sparkles, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 12);

    this.pointsMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: this.progress },
        uPixelRatio: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aTree;
        attribute vec3 aGalaxy;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aSparkle;
        uniform float uTime;
        uniform float uProgress;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vSparkle;

        void main() {
          vec3 pos = mix(aTree, aGalaxy, uProgress);

          // 树状态下轻轻摇曳
          float sway = (1.0 - uProgress) * 0.035;
          pos.x += sin(uTime * 0.9 + aPhase * 6.283 + pos.y * 0.8) * sway;
          pos.z += cos(uTime * 0.7 + aPhase * 6.283 + pos.y * 0.8) * sway;

          // 散开时星河流转
          float ang = uProgress * (0.55 + length(pos.xz) * 0.05);
          float c = cos(ang);
          float s = sin(ang);
          pos.xz = mat2(c, -s, s, c) * pos.xz;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;

          // 每颗粒子不同频率的闪烁，叠加更细的呼吸
          float twinkle = 0.5 + 0.5 * sin(uTime * (1.2 + aPhase * 1.8) + aPhase * 6.283);
          float fine = 0.7 + 0.3 * sin(uTime * 2.7 + aPhase * 41.0);
          float shimmer = 0.58 * twinkle + 0.42 * fine;

          gl_PointSize = aSize * uPixelRatio * (76.0 / max(1.0, -mv.z)) * (0.7 + 0.5 * shimmer) * (1.0 + aSparkle * 0.55);

          vColor = aColor * (0.62 + 0.72 * shimmer);
          vSparkle = aSparkle;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vSparkle;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          // 外层柔光 + 内核亮点
          float glow = pow(smoothstep(0.5, 0.0, d), 1.35);
          float core = smoothstep(0.14, 0.0, d);

          // 十字星芒（只给 sparkle 粒子）
          float cross = 0.0;
          if (vSparkle > 0.01) {
            float ax = abs(uv.x);
            float ay = abs(uv.y);
            float fx = smoothstep(0.032, 0.0, ax) * smoothstep(0.48, 0.06, ay);
            float fy = smoothstep(0.032, 0.0, ay) * smoothstep(0.48, 0.06, ax);
            cross = (fx + fy) * vSparkle;
          }

          vec3 col = vColor * (glow * 0.66 + core * 1.2);
          col += vec3(0.94, 0.92, 1.0) * (core * 0.14 + cross * 0.62);
          float alpha = clamp(glow * 0.62 + core * 0.55 + cross * 0.8, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.particleCount = count;
    this.particleMeta = meta;

    const points = new THREE.Points(geo, this.pointsMaterial);
    points.frustumCulled = false;
    points.renderOrder = 1;
    this.treeGroup.add(points);
    this.points = points;
  }

  _buildStars() {
    const count = this.lowPower ? 520 : 860;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const r = rand(18, 42);
      const th = Math.random() * TAU;
      const y = rand(-10, 22);
      const rr = Math.sqrt(Math.max(0, r * r - y * y * 0.4));
      pos[i3] = Math.cos(th) * rr;
      pos[i3 + 1] = y;
      pos[i3 + 2] = Math.sin(th) * rr - 6;
      const tone = Math.random();
      if (tone > 0.88) c.set('#ffcdb0');
      else if (tone > 0.62) c.set('#9fc4ff');
      else if (tone > 0.42) c.set('#cdbcff');
      else c.set('#ffffff');
      const b = rand(0.35, 0.95);
      col[i3] = c.r * b;
      col[i3 + 1] = c.g * b;
      col[i3 + 2] = c.b * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.36,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(geo, mat);
    stars.frustumCulled = false;
    stars.renderOrder = 0;
    this.stars = stars;
    this.scene.add(stars);
  }

  _buildSnow() {
    const count = this.lowPower ? 280 : 500;
    const pos = new Float32Array(count * 3);
    const data = [];
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = rand(-12, 12);
      pos[i3 + 1] = rand(-6, 11);
      pos[i3 + 2] = rand(-9, 4);
      data.push({
        v: rand(0.22, 0.85),
        phase: rand(0, TAU),
        amp: rand(0.1, 0.45),
        x: pos[i3],
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.15,
      map: makeSoftDotTexture(),
      color: 0xe6efff,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const snow = new THREE.Points(geo, mat);
    snow.frustumCulled = false;
    snow.renderOrder = 3;
    this.snow = snow;
    this.snowData = data;
    this.scene.add(snow);
  }

  _buildExtras() {
    // 树身柔光
    const glowMat = new THREE.SpriteMaterial({
      map: makeSoftDotTexture(),
      color: 0x0f7f57,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(0, 0.6, -1.4);
    glow.scale.set(9.5, 10.5, 1);
    glow.renderOrder = 0;
    this.treeGroup.add(glow);
    this.glow = glow;

    // 树顶星
    const starMat = new THREE.SpriteMaterial({
      map: makeStarTexture(),
      color: 0xffe9b8,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const star = new THREE.Sprite(starMat);
    star.position.set(0, TREE_H / 2 + 0.58, 0);
    star.scale.set(1.75, 1.75, 1);
    star.renderOrder = 4;
    this.treeGroup.add(star);
    this.star = star;
  }

  setTheme(key) {
    const theme = THEMES[key] || THEMES.starry;
    this.themeKey = THEMES[key] ? key : 'starry';
    this.theme = theme;

    const colors = this.points.geometry.attributes.aColor;
    const arr = colors.array;
    const meta = this.particleMeta;
    for (let i = 0; i < this.particleCount; i++) {
      const c = theme.palette[meta[i * 2] | 0];
      const b = meta[i * 2 + 1];
      arr[i * 3] = Math.min(1, c[0] * b);
      arr[i * 3 + 1] = Math.min(1, c[1] * b);
      arr[i * 3 + 2] = Math.min(1, c[2] * b);
    }
    colors.needsUpdate = true;

    this.glow.material.color.setHex(theme.glow);
    this.star.material.color.setHex(theme.star);
    this.snow.material.color.setHex(theme.snow);

    if (this.auroraSprites) {
      const aur = theme.aurora || [0x3f7cff, 0x53c9ff, 0x6a4dff];
      for (const sp of this.auroraSprites) {
        sp.material.color.setHex(aur[sp.userData.slot % aur.length] || aur[0]);
      }
    }
    if (this.nebulaSprites) {
      const neb = theme.nebula || [0x6a4dff, 0x3f7cff, 0xb055ff, 0x56d5ff, 0xff7ab8];
      for (const sp of this.nebulaSprites) {
        sp.material.color.setHex(neb[sp.userData.slot % neb.length] || neb[0]);
      }
    }
    if (this.bokeh) {
      const bc = this.bokeh.geometry.attributes.color;
      const barr = bc.array;
      for (let i = 0; i < this.bokehData.length; i++) {
        const c = theme.palette[this.bokehData[i].role] || theme.palette[4];
        barr[i * 3] = c[0];
        barr[i * 3 + 1] = c[1];
        barr[i * 3 + 2] = c[2];
      }
      bc.needsUpdate = true;
    }
    if (this.shootingStars) {
      for (const ss of this.shootingStars) {
        ss.material.color.setHex(theme.star || 0xffffff);
      }
    }
    if (this.dust) {
      const dc = this.dust.geometry.attributes.color;
      const darr = dc.array;
      for (let i = 0; i < this.dustData.length; i++) {
        const c = theme.palette[this.dustData[i].role] || theme.palette[4];
        darr[i * 3] = c[0];
        darr[i * 3 + 1] = c[1];
        darr[i * 3 + 2] = c[2];
      }
      dc.needsUpdate = true;
    }
  }

  // 星云团 + 银河光带：铺在极光和星空后面的大块柔和晕光
  _buildDreamBackground() {
    const tex = makeNebulaTexture();
    const group = new THREE.Group();
    const defs = [
      { x: -4.4, y: 2.8, z: -16, sx: 13, sy: 10, slot: 0, op: 0.30, phase: 0.2, speed: 0.05, rot: 0.30 },
      { x: 4.6, y: 1.4, z: -17, sx: 14, sy: 11, slot: 2, op: 0.28, phase: 2.1, speed: 0.04, rot: -0.42 },
      { x: 0.5, y: -1.8, z: -15, sx: 12, sy: 9, slot: 1, op: 0.22, phase: 4.2, speed: 0.06, rot: 0.12 },
      { x: 6.3, y: 4.5, z: -18, sx: 10, sy: 8, slot: 3, op: 0.20, phase: 1.2, speed: 0.045, rot: -0.2 },
      { x: -6.2, y: 4.3, z: -18, sx: 10, sy: 8, slot: 4, op: 0.18, phase: 3.4, speed: 0.05, rot: 0.24 },
      // 银河光带（拉长旋转的星云团）
      { x: 0.4, y: 2.6, z: -19, sx: 24, sy: 5.2, slot: 1, op: 0.20, phase: 5.0, speed: 0.03, rot: 0.52, band: true },
      { x: -1.2, y: 1.4, z: -19.5, sx: 20, sy: 4.2, slot: 2, op: 0.16, phase: 0.9, speed: 0.026, rot: 0.6, band: true },
    ];
    this.nebulaSprites = [];
    for (const d of defs) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0x6a4dff,
        transparent: true,
        opacity: d.op,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        rotation: d.rot,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(d.x, d.y, d.z);
      sp.scale.set(d.sx, d.sy, 1);
      sp.renderOrder = -2;
      sp.userData = {
        baseX: d.x,
        baseY: d.y,
        baseOp: d.op,
        baseRot: d.rot,
        phase: d.phase,
        speed: d.speed,
        slot: d.slot,
        band: !!d.band,
      };
      group.add(sp);
      this.nebulaSprites.push(sp);
    }
    this.bgGroup = group;
    this.scene.add(group);
  }

  // 大颗虚化光斑（散景），增加景深与梦幻感
  _buildBokeh() {
    const count = this.lowPower ? 42 : 72;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const data = [];
    const roles = [3, 4, 5, 1, 3, 4];
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = rand(-10, 10);
      pos[i3 + 1] = rand(-5, 9);
      pos[i3 + 2] = rand(-8, 1);
      data.push({
        v: rand(0.03, 0.11),
        phase: rand(0, TAU),
        amp: rand(0.6, 1.6),
        x: pos[i3],
        role: roles[i % roles.length],
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.05,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const bokeh = new THREE.Points(geo, mat);
    bokeh.frustumCulled = false;
    bokeh.renderOrder = 0;
    this.bokeh = bokeh;
    this.bokehData = data;
    this.scene.add(bokeh);
  }

  // 偶尔划过的流星
  _buildShootingStars() {
    const tex = makeStreakTexture();
    this.shootingStars = [];
    this.shootingStarStates = [];
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xe6f0ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(0, 0, -13);
      sp.scale.set(2.2, 0.24, 1);
      sp.renderOrder = 0;
      sp.visible = false;
      this.scene.add(sp);
      this.shootingStars.push(sp);
      this.shootingStarStates.push({
        active: false,
        nextAt: 2.5 + i * 5.5 + rand(0, 2.5),
        t: 0,
        dur: 1,
        x0: 0,
        y0: 0,
        x1: 0,
        y1: 0,
      });
    }
  }

  // 极光帘幕（参考视频左右两侧的蓝青色光带）
  _buildAurora() {
    const texA = makeAuroraTexture(1.0);
    const texB = makeAuroraTexture(0.62);
    const defs = [
      { x: -6.9, y: 2.8, z: -10, sx: 9.4, sy: 15, tex: texA, slot: 0, op: 0.9, phase: 0.0, rot: 0.12, speed: 0.22 },
      { x: -8.4, y: 1.2, z: -9, sx: 4.8, sy: 12, tex: texB, slot: 1, op: 0.72, phase: 1.7, rot: -0.10, speed: 0.31 },
      { x: 6.9, y: 2.7, z: -10, sx: 9.4, sy: 15, tex: texA, slot: 2, op: 0.9, phase: 3.1, rot: -0.12, speed: 0.19 },
      { x: 8.4, y: 1.2, z: -9, sx: 4.8, sy: 12, tex: texB, slot: 1, op: 0.7, phase: 4.6, rot: 0.08, speed: 0.27 },
      { x: 0.0, y: 6.0, z: -12, sx: 16, sy: 7, tex: texB, slot: 2, op: 0.45, phase: 2.2, rot: 0.0, speed: 0.12 },
    ];
    const group = new THREE.Group();
    this.auroraSprites = [];
    for (const d of defs) {
      const mat = new THREE.SpriteMaterial({
        map: d.tex,
        color: 0x3f7cff,
        transparent: true,
        opacity: d.op,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        rotation: d.rot,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(d.x, d.y, d.z);
      sp.scale.set(d.sx, d.sy, 1);
      sp.renderOrder = 0;
      sp.userData = {
        baseX: d.x,
        baseY: d.y,
        baseOp: d.op,
        baseRot: d.rot,
        phase: d.phase,
        speed: d.speed,
        slot: d.slot,
      };
      group.add(sp);
      this.auroraSprites.push(sp);
    }
    this.auroraGroup = group;
    this.scene.add(group);
  }

  // 漂浮光尘（参考视频里的大颗柔光散景）
  _buildDust() {
    const count = this.lowPower ? 140 : 260;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const data = [];
    const roles = [4, 3, 4, 5];
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = rand(-11, 11);
      pos[i3 + 1] = rand(-5, 10);
      pos[i3 + 2] = rand(-7, 4);
      data.push({
        v: rand(0.06, 0.24),
        phase: rand(0, TAU),
        amp: rand(0.3, 0.9),
        x: pos[i3],
        role: roles[i % roles.length],
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.55,
      map: makeSoftDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const dust = new THREE.Points(geo, mat);
    dust.frustumCulled = false;
    dust.renderOrder = 2;
    this.dust = dust;
    this.dustData = data;
    this.scene.add(dust);
  }

  _bindResize() {
    const onResize = () => this.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 220));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onResize);
    }
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.5 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;

    const aspect = w / h;
    const dist = aspect < 0.72 ? 15.2 : aspect < 0.95 ? 13.4 : aspect < 1.35 ? 12.2 : 11.6;
    this.camera.position.set(0, 1.05, dist);
    this.camera.lookAt(0, aspect < 0.95 ? -0.1 : 0.2, 0);
    this.camera.updateProjectionMatrix();

    if (this.pointsMaterial) {
      this.pointsMaterial.uniforms.uPixelRatio.value = dpr;
    }
    if (this.auroraGroup) {
      this.auroraGroup.scale.x = aspect < 1 ? Math.max(0.62, aspect / 1.12) : 1;
    }
    if (this.bgGroup) {
      this.bgGroup.scale.x = aspect < 1 ? Math.max(0.68, aspect / 1.04) : 1;
    }
  }

  // ---------- 照片 ----------
  async loadPhotos(rawItems) {
    const token = ++this.photoToken;
    const list = Array.isArray(rawItems) ? rawItems : [];
    const results = await Promise.all(
      list.map((raw) => {
        const item = typeof raw === 'string' ? { src: raw } : raw || {};
        return makePolaroidTexture(
          item.src,
          item.caption || 'Winter lights',
          !!item.video
        )
          .then((tex) => ({ tex, item }))
          .catch(() => null)
      })
    );
    if (token !== this.photoToken) return;

    for (const p of this.photos) {
      this.scene.remove(p.sprite);
      p.sprite.material.map.dispose();
      p.sprite.material.dispose();
    }
    this.photos = [];
    this.selected = null;
    this.pickCursor = 0;

    const items = results.filter(Boolean);
    const n = items.length;

    items.forEach(({ tex, item }, i) => {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        opacity: 0.93,
      });
      const tilt = rand(-0.11, 0.11);
      mat.rotation = tilt;
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(PHOTO_W, PHOTO_H, 1);
      sprite.renderOrder = 2;

      // 沿着螺旋均匀挂在树表面
      const t = 0.14 + 0.78 * ((i + 0.5) / n);
      const ang = t * TREE_TURNS * TAU * 0.42 + Math.PI * 0.45 + (i % 2 ? 0.38 : -0.1);
      const r = TREE_R * (1 - t) * 1.06 + 0.16;
      const basePos = new THREE.Vector3(
        Math.cos(ang) * r,
        -TREE_H / 2 + t * TREE_H,
        Math.sin(ang) * r
      );
      sprite.position.copy(basePos);

      const photo = {
        sprite,
        basePos,
        tilt,
        bobPhase: rand(0, TAU),
        sideOffset: rand(-0.12, 0.12),
        url: item.src,
        isVideo: !!item.video,
        videoSrc: item.video ? item.videoSrc || item.src : '',
      };
      this.photos.push(photo);
      this.scene.add(sprite);
    });
  }

  selectIndex(index) {
    if (index < 0 || index >= this.photos.length) return;
    this.selected = this.photos[index];
  }

  clearSelection() {
    this.selected = null;
  }

  // 捏合手势：依次拿起下一张照片
  pickNext() {
    if (!this.photos.length) return;
    const i = this.pickCursor % this.photos.length;
    this.pickCursor = (i + 1) % this.photos.length;
    this.selected = this.photos[i];
  }

  // 触摸/鼠标：找一个屏幕距离最近的相框
  pickAt(clientX, clientY, radiusPx = 64) {
    if (!this.photos.length) return -1;
    const rect = this.canvas.getBoundingClientRect();
    let best = -1;
    let bestD = radiusPx;
    const v = new THREE.Vector3();
    this.photos.forEach((p, i) => {
      v.copy(p.sprite.position).project(this.camera);
      const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  // ---------- 每帧更新 ----------
  update(dt) {
    dt = Math.min(dt, 0.05);
    if (!this.paused) {
      this.time += dt;

      // 自动缓慢旋转
      if (this.autoRotate) this.rotationTarget += dt * 0.14;
      this.rotation = damp(this.rotation, this.rotationTarget, 4.6, dt);

      // 聚树 / 散开
      this.progress = damp(this.progress, this.targetProgress, 2.4, dt);
      this.pointsMaterial.uniforms.uTime.value = this.time;
      this.pointsMaterial.uniforms.uProgress.value = this.progress;
      this.treeGroup.rotation.y = this.rotation;

      // 顶星呼吸
      const pulse = 1.75 * (1 + 0.09 * Math.sin(this.time * 2.4));
      this.star.scale.set(pulse, pulse, 1);
      const starOpacity = 0.75 + 0.25 * Math.sin(this.time * 2.4 + 0.6);
      this.star.material.opacity = starOpacity;

      // 树身柔光呼吸
      this.glow.material.opacity = 0.34 * (0.82 + 0.18 * Math.sin(this.time * 1.05));

      // 背景星星缓慢转动
      this.stars.rotation.y = this.time * 0.012;

      // 星云团 / 银河缓慢漂移、呼吸
      if (this.nebulaSprites) {
        for (const sp of this.nebulaSprites) {
          const u = sp.userData;
          sp.position.x = u.baseX + Math.sin(this.time * u.speed + u.phase) * (u.band ? 0.5 : 0.9);
          sp.position.y = u.baseY + Math.cos(this.time * u.speed * 0.8 + u.phase) * 0.45;
          sp.material.opacity = u.baseOp * (0.72 + 0.28 * Math.sin(this.time * 0.32 + u.phase));
          sp.material.rotation = u.baseRot + Math.sin(this.time * 0.16 + u.phase) * (u.band ? 0.05 : 0.1);
        }
      }

      // 大颗虚化光斑缓慢上浮
      if (this.bokeh) {
        const bp = this.bokeh.geometry.attributes.position;
        for (let i = 0; i < this.bokehData.length; i++) {
          const d = this.bokehData[i];
          let y = bp.getY(i) + d.v * dt;
          if (y > 9.5) {
            y = -5.2;
            d.x = rand(-10, 10);
            bp.setZ(i, rand(-8, 1));
          }
          bp.setX(i, d.x + Math.sin(this.time * 0.22 + d.phase) * d.amp);
          bp.setY(i, y);
        }
        bp.needsUpdate = true;
      }

      // 流星：偶尔划过
      if (this.shootingStars) {
        for (let i = 0; i < this.shootingStars.length; i++) {
          const sp = this.shootingStars[i];
          const st = this.shootingStarStates[i];
          if (!st.active) {
            if (this.time >= st.nextAt) {
              st.active = true;
              st.t = 0;
              st.dur = rand(0.9, 1.4);
              st.x0 = rand(-8.5, -1);
              st.y0 = rand(3.5, 6.5);
              st.x1 = st.x0 + rand(9, 14);
              st.y1 = st.y0 - rand(3.5, 5.5);
              sp.visible = true;
            }
          } else {
            st.t += dt;
            const p = Math.min(1, st.t / st.dur);
            const e = p * p * (3 - 2 * p);
            sp.position.x = st.x0 + (st.x1 - st.x0) * e;
            sp.position.y = st.y0 + (st.y1 - st.y0) * e;
            sp.material.rotation = Math.atan2(st.y1 - st.y0, st.x1 - st.x0);
            sp.material.opacity = Math.sin(Math.PI * p) * 0.85;
            sp.scale.set(2.6, 0.22, 1);
            if (p >= 1) {
              st.active = false;
              sp.visible = false;
              st.nextAt = this.time + rand(7, 14);
            }
          }
        }
      }

      // 极光帘幕缓慢漂移 / 呼吸
      if (this.auroraSprites) {
        for (const sp of this.auroraSprites) {
          const u = sp.userData;
          sp.position.x = u.baseX + Math.sin(this.time * u.speed + u.phase) * 0.55;
          sp.position.y = u.baseY + Math.cos(this.time * u.speed * 0.7 + u.phase) * 0.35;
          sp.material.opacity = u.baseOp * (0.76 + 0.24 * Math.sin(this.time * 0.5 + u.phase));
          sp.material.rotation = u.baseRot + Math.sin(this.time * 0.24 + u.phase) * 0.06;
        }
      }

      // 漂浮光尘缓慢上升 + 闪烁漂移
      if (this.dust) {
        const dp = this.dust.geometry.attributes.position;
        for (let i = 0; i < this.dustData.length; i++) {
          const d = this.dustData[i];
          let y = dp.getY(i) + d.v * dt;
          if (y > 10.5) {
            y = -5.2;
            d.x = rand(-11, 11);
            dp.setZ(i, rand(-7, 4));
          }
          dp.setX(i, d.x + Math.sin(this.time * 0.35 + d.phase) * d.amp);
          dp.setY(i, y);
        }
        dp.needsUpdate = true;
      }

      // 下雪
      const pos = this.snow.geometry.attributes.position;
      for (let i = 0; i < this.snowData.length; i++) {
        const d = this.snowData[i];
        let y = pos.getY(i) - d.v * dt;
        if (y < -6.2) {
          y = 10.8;
          d.x = rand(-12, 12);
          pos.setZ(i, rand(-9, 4));
        }
        pos.setX(i, d.x + Math.sin(this.time * 0.5 + d.phase) * d.amp);
        pos.setY(i, y);
      }
      pos.needsUpdate = true;

      // 照片位置 / 缩放动画
      if (this.photos.length) {
        const c = Math.cos(this.rotation);
        const s = Math.sin(this.rotation);
        this.camera.getWorldDirection(this._frontDir);
        this._frontPos
          .copy(this.camera.position)
          .addScaledVector(this._frontDir, 3.15);
        this._frontPos.y -= 0.12;

        // 照片墙布局：在镜头前把全部照片横向排成一排，自动按屏幕宽度缩放间距
        let wallCenter = null;
        let wallRight = null;
        let wallSpacing = 0;
        let wallScale = 1;
        if (this.wallMode) {
          const dist = 6.0;
          wallRight = new THREE.Vector3()
            .crossVectors(this._frontDir, this.camera.up)
            .normalize();
          wallCenter = this.camera.position
            .clone()
            .addScaledVector(this._frontDir, dist);
          wallCenter.y -= 0.12;
          const vh =
            2 * Math.tan(((this.camera.fov * Math.PI) / 180) / 2) * dist;
          const vw = vh * this.camera.aspect;
          const n = this.photos.length;
          wallSpacing = Math.min(1.55, (vw * 0.86) / n);
          const photoW = Math.min(1.18, wallSpacing * 0.95);
          wallScale = photoW / PHOTO_W;
        }

        const lambda = 6.5;
        const nPhotos = this.photos.length;
        this.photos.forEach((p, i) => {
          const isSel = p === this.selected;
          let tx, ty, tz, ts, tiltT, op;
          if (isSel) {
            tx = this._frontPos.x + p.sideOffset;
            ty = this._frontPos.y + Math.sin(this.time * 1.4) * 0.02;
            tz = this._frontPos.z;
            ts = 1.62;
            tiltT = 0;
            op = 1;
          } else if (this.wallMode) {
            const off = (i - (nPhotos - 1) / 2) * wallSpacing;
            tx = wallCenter.x + wallRight.x * off;
            ty =
              wallCenter.y +
              wallRight.y * off +
              Math.sin(this.time * 0.9 + p.bobPhase) * 0.02;
            tz = wallCenter.z + wallRight.z * off;
            ts = wallScale;
            tiltT = i % 2 ? 0.035 : -0.035;
            op = 0.97;
          } else {
            tx = p.basePos.x * c + p.basePos.z * s;
            tz = -p.basePos.x * s + p.basePos.z * c;
            ty = p.basePos.y + Math.sin(this.time * 1.1 + p.bobPhase) * 0.055;
            ts = 1;
            tiltT = p.tilt;
            op = 0.93;
          }
          p.sprite.position.x = damp(p.sprite.position.x, tx, lambda, dt);
          p.sprite.position.y = damp(p.sprite.position.y, ty, lambda, dt);
          p.sprite.position.z = damp(p.sprite.position.z, tz, lambda, dt);
          p.sprite.scale.x = damp(p.sprite.scale.x, PHOTO_W * ts, lambda, dt);
          p.sprite.scale.y = damp(p.sprite.scale.y, PHOTO_H * ts, lambda, dt);
          p.sprite.material.rotation = damp(p.sprite.material.rotation, tiltT, lambda, dt);
          p.sprite.material.opacity = damp(p.sprite.material.opacity, op, lambda, dt);
          p.sprite.renderOrder = isSel ? 9 : 2;
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  setMorph(target) {
    this.targetProgress = target;
  }

  setPhotoWall(on) {
    this.wallMode = !!on;
    if (this.wallMode) this.clearSelection();
  }

  addRotation(delta) {
    this.rotationTarget += delta;
  }

  // 导出当前画面（带背景、标题与祝福语）
  exportPNG(title = 'Merry Christmas', subtitle = '') {
    this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const g = out.getContext('2d');
    const W = out.width;
    const H = out.height;

    const themeBg = (this.theme && this.theme.bg) || ['#1a1738', '#0d1026', '#05060f'];
    const bg = g.createRadialGradient(W * 0.52, H * 0.42, 0, W * 0.52, H * 0.42, Math.max(W, H) * 0.85);
    bg.addColorStop(0, themeBg[0]);
    bg.addColorStop(0.45, themeBg[1]);
    bg.addColorStop(1, themeBg[2]);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    g.drawImage(src, 0, 0);

    const scale = Math.min(W, H) / 1000;
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#ffffff';
    g.shadowColor = 'rgba(232,213,255,0.4)';
    g.shadowBlur = 30 * scale;
    g.font = `italic ${Math.round(72 * scale)}px Georgia, "Times New Roman", serif`;
    g.fillText('Merry', W * 0.055, H * 0.28);
    g.fillText('Christmas', W * 0.055, H * 0.28 + 76 * scale);

    g.shadowBlur = 0;
    if (subtitle) {
      const maxW = W * 0.84;
      let fontSize = Math.round(26 * scale);
      g.font = `500 ${fontSize}px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif`;
      while (g.measureText(subtitle).width > maxW && fontSize > 12) {
        fontSize -= 2;
        g.font = `500 ${fontSize}px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif`;
      }
      g.fillStyle = '#ffe7bd';
      g.shadowColor = 'rgba(255, 205, 140, 0.45)';
      g.shadowBlur = 16 * scale;
      g.fillText(subtitle, W * 0.055, H * 0.28 + 76 * scale + Math.round(46 * scale));
      g.shadowBlur = 0;
    }
    return out.toDataURL('image/png');
  }
}
