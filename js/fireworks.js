// 全屏烟花：独立的 2D Canvas 覆盖层，手机 / iPad / 电脑都按视口自动缩放
const TAU = Math.PI * 2;

const PALETTES = {
  starry: [
    [226, 240, 255],
    [165, 196, 255],
    [120, 220, 255],
    [198, 178, 255],
    [255, 176, 160],
  ],
  emerald: [
    [255, 216, 140],
    [255, 245, 225],
    [255, 88, 102],
    [92, 236, 148],
    [255, 130, 190],
  ],
  rose: [
    [255, 172, 208],
    [255, 118, 168],
    [255, 226, 238],
    [255, 214, 146],
    [196, 160, 255],
  ],
  ice: [
    [150, 216, 255],
    [112, 184, 255],
    [226, 246, 255],
    [255, 240, 202],
    [176, 164, 255],
  ],
};

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const mixWhite = (c, t) => [
  Math.round(c[0] + (255 - c[0]) * t),
  Math.round(c[1] + (255 - c[1]) * t),
  Math.round(c[2] + (255 - c[2]) * t),
];

export class Fireworks {
  constructor(canvas, { lowPower = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lowPower = lowPower;
    this.themeKey = 'starry';
    this.active = false;
    this.rockets = [];
    this.particles = [];
    this.flashes = [];
    this.raf = 0;
    this.last = 0;
    this.nextLaunch = 0;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.scale = 100;
    this.gravity = 500;
    this.maxParticles = lowPower ? 700 : 1500;
    this.fadeRate = lowPower ? 7.5 : 4.4;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (this.active || this.rockets.length || this.particles.length)) {
        this._kick();
      }
    });
    this.resize();
  }

  get running() {
    return this.active;
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.5 : 2);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 烟花爆炸半径参考屏幕尺寸：手机不至于太小，大屏不至于太大
    this.scale = Math.min(Math.max(w, h) * 0.16, Math.min(w, h) * 0.38);
    this.gravity = h * 0.62;
  }

  setTheme(key) {
    if (key === 'ice') key = 'starry';
    this.themeKey = PALETTES[key] ? key : 'starry';
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.launchBurst = 2; // 点一下立刻先放两发
    this.nextLaunch = 0.16;
    this.last = 0;
    this._kick();
  }

  stop() {
    this.active = false;
    // 关闭时不再等新烟花升起：剩余火箭取消，已炸开的火星快速淡出
    this.rockets.length = 0;
    this.flashes.length = 0;
    for (const p of this.particles) {
      p.maxLife = Math.min(p.maxLife, p.life + rnd(0.2, 0.45));
    }
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
    return this.active;
  }

  _kick() {
    if (this.raf) return;
    this.last = 0;
    this.raf = requestAnimationFrame((t) => this._frame(t));
  }

  _launch() {
    if (this.particles.length > this.maxParticles * 0.85) return;
    const w = this.w;
    const h = this.h;
    const g = this.gravity;
    const rocketGravity = g * 3.2; // 火箭升空更快，点击后不到 1 秒就炸开
    const startY = h + 10;
    const targetY = rnd(h * 0.14, h * 0.56);
    const vy = -Math.sqrt(2 * rocketGravity * (startY - targetY));
    const pal = PALETTES[this.themeKey];
    this.rockets.push({
      x: rnd(w * 0.1, w * 0.9),
      y: startY,
      vx: rnd(-w * 0.03, w * 0.03),
      vy,
      gravity: rocketGravity,
      targetY,
      color: mixWhite(pick(pal), rnd(0, 0.3)),
      trail: [],
      type: Math.random() < 0.3 ? 'ring' : 'burst',
    });
  }

  _explode(r) {
    const pal = PALETTES[this.themeKey];
    const base = r.color;
    const secondary = mixWhite(pick(pal), rnd(0, 0.15));
    const count = Math.round(this.lowPower ? rnd(38, 62) : rnd(60, 100));
    // 速度基准 × 阻尼后的扩散距离 ≈ scale
    const speedBase = this.scale * rnd(1.5, 2.05);
    const isRing = r.type === 'ring';
    for (let i = 0; i < count; i++) {
      const angle = isRing
        ? (i / count) * TAU + rnd(-0.05, 0.05)
        : rnd(0, TAU);
      const power = isRing
        ? speedBase * rnd(0.86, 1.02)
        : speedBase * Math.sqrt(Math.random()) * rnd(0.8, 1.08);
      const col = i % 3 === 0 ? secondary : base;
      this.particles.push({
        x: r.x,
        y: r.y,
        px: r.x,
        py: r.y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        life: 0,
        maxLife: rnd(0.9, 1.7),
        size: (this.lowPower ? 1.5 : 1.9) * rnd(0.7, 1.35),
        r: col[0],
        g: col[1],
        b: col[2],
        drag: 1.8,
        gravity: this.gravity * rnd(0.14, 0.24),
        twinkle: rnd(0, TAU),
      });
    }
    if (this.particles.length > this.maxParticles) {
      this.particles.splice(0, this.particles.length - this.maxParticles);
    }
    this.flashes.push({
      x: r.x,
      y: r.y,
      life: 0,
      maxLife: 0.2,
      radius: this.scale * 0.55,
      r: base[0],
      g: base[1],
      b: base[2],
    });
  }

  _update(dt) {
    if (this.active) {
      if (this.launchBurst > 0) {
        this._launch();
        this.launchBurst -= 1;
        this.nextLaunch = rnd(0.12, 0.28);
      } else {
        this.nextLaunch -= dt;
        if (this.nextLaunch <= 0) {
          this._launch();
          this.nextLaunch = this.lowPower ? rnd(0.5, 0.95) : rnd(0.34, 0.72);
        }
      }
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.trail.push(r.x, r.y);
      if (r.trail.length > 24) r.trail.splice(0, 2);
      r.x += r.vx * dt;
      r.vy += r.gravity * dt;
      r.y += r.vy * dt;
      if (r.y <= r.targetY || r.vy >= 0) {
        this.rockets.splice(i, 1);
        this._explode(r);
      }
    }

    const decay = Math.exp(-1.8 * dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      p.vx *= decay;
      p.vy = p.vy * decay + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life += dt;
      if (f.life >= f.maxLife) this.flashes.splice(i, 1);
    }
  }

  _draw(dt) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    // 用 destination-out 逐帧淡出上一帧，留下拖尾且保持背景透明
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${(1 - Math.exp(-this.fadeRate * dt)).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const r of this.rockets) {
      const t = r.trail;
      const n = t.length / 2;
      if (n > 1) {
        ctx.beginPath();
        ctx.moveTo(t[0], t[1]);
        for (let i = 1; i < n; i++) ctx.lineTo(t[i * 2], t[i * 2 + 1]);
        ctx.lineTo(r.x, r.y);
        ctx.strokeStyle = `rgba(${r.color[0]},${r.color[1]},${r.color[2]},0.55)`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(${r.color[0]},${r.color[1]},${r.color[2]},0.95)`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.2, 0, TAU);
      ctx.fill();
    }

    for (const f of this.flashes) {
      const k = 1 - f.life / f.maxLife;
      ctx.fillStyle = `rgba(${f.r},${f.g},${f.b},${(k * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * (0.55 + (1 - k) * 0.65), 0, TAU);
      ctx.fill();
    }

    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const fade = (1 - t) * (1 - t * 0.35);
      const tw = 0.72 + 0.28 * Math.sin(p.life * 30 + p.twinkle);
      const a = Math.max(0, Math.min(1, fade * tw));
      if (a <= 0.01) continue;
      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.55 + fade * 0.55), 0, TAU);
      ctx.fill();
      // 亮芯
      ctx.fillStyle = `rgba(255,255,255,${(a * 0.45).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.4, 0, TAU);
      ctx.fill();
    }
  }

  _frame(now) {
    this.raf = 0;
    if (!this.last) this.last = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;

    this._update(dt);
    this._draw(dt);

    if (this.active || this.rockets.length || this.particles.length || this.flashes.length) {
      if (document.hidden) this.last = 0;
      this.raf = requestAnimationFrame((t) => this._frame(t));
    } else {
      this.ctx.clearRect(0, 0, this.w, this.h);
    }
  }
}
