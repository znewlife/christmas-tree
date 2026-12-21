// 摄像头 + MediaPipe HandLandmarker 手势识别（全部在浏览器本地运行）
import { FilesetResolver, HandLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';

// FilesetResolver 会拼成 `${WASM_URL}/vision_wasm_internal.js`，不能带末尾斜杠
const WASM_URL = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
const MODEL_URL = new URL('../assets/hand_landmarker.task', import.meta.url).href;

const DEFAULT_ASPECT = 4 / 3;

function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message || '超时')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

// 下载手部模型（7.5MB）：支持进度回调、超时与重试，尽量走浏览器缓存
async function fetchModelBuffer(onProgress) {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      // 首次用默认缓存；失败重试时带参数绕过可能被缓存的失败响应
      const reqUrl =
        attempt === 0
          ? MODEL_URL
          : MODEL_URL + '?retry=' + attempt + '&t=' + Date.now();
      const res = await fetch(reqUrl, {
        signal: ctrl.signal,
        cache: attempt === 0 ? 'default' : 'reload',
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const total = Number(res.headers.get('content-length')) || 0;
      let buf;
      if (res.body && res.body.getReader) {
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;
        let lastTick = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          if (onProgress && total) {
            const now = Date.now();
            if (now - lastTick > 120 || received === total) {
              lastTick = now;
              onProgress({ stage: 'model', percent: Math.min(99, Math.round((received / total) * 100)) });
            }
          }
        }
        buf = new Uint8Array(received);
        let off = 0;
        for (const c of chunks) {
          buf.set(c, off);
          off += c.length;
        }
      } else {
        buf = new Uint8Array(await res.arrayBuffer());
      }
      if (!buf.byteLength) throw new Error('模型文件为空');
      clearTimeout(timer);
      return buf;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw new Error('模型下载失败：' + ((lastErr && lastErr.message) || '网络错误'));
}

// 在 b 点量 a-b-c 的夹角（度）：180° 表示伸直，0° 表示完全折回
function angleAt(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const len = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (len < 1e-8) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / len));
  return (Math.acos(cos) * 180) / Math.PI;
}

export class HandController {
  constructor({ video, overlay, onLandmarks, onFatal } = {}) {
    this.video = video;
    this.overlay = overlay;
    this.onLandmarks = onLandmarks;
    this.onFatal = onFatal;

    this.landmarker = null;
    this.stream = null;
    this.running = false;
    this.loading = false;
    this._initPromise = null;
    this.delegate = null;
    this.detectErrorCount = 0;
    this.aspect = DEFAULT_ASPECT;

    this.lastVideoTime = -1;
    this.lastDetectAt = 0;
    this.lastSeenAt = 0;

    // 对外的识别状态
    this.state = 'none';       // none | fist | open | pinch | peace | thumbsUp
    this.thumbsUp = false;     // 当前帧是否满足竖大拇指（不受其他手势优先级影响）
    this.present = false;
    this.palmX = 0.5;          // 平滑后的掌心 x（原始视频坐标）
    this.palmY = 0.5;
    this.prevPalmX = null;     // 上一帧掌心 x，用于旋转
    this.deltaX = 0;           // 本帧掌心横向位移（未乘系数）
    this.confidence = 0;

    // 捏合的滞回
    this.pinchActive = false;
    this.pinchDist = 1;

    this._ctx = overlay ? overlay.getContext('2d') : null;
  }

  async init(onProgress) {
    if (this.landmarker) return;
    if (this._initPromise) return this._initPromise;
    this.loading = true;
    this._initPromise = (async () => {
      try {
        onProgress?.({ stage: 'model', percent: 0 });
        // 先把模型下载到内存 buffer（可重试、可显示进度），避免 MediaPipe 内部加载失败无从重试
        const modelBuffer = await fetchModelBuffer((p) => onProgress?.(p));
        if (!this.landmarker) {
          onProgress?.({ stage: 'engine' });
          const vision = await FilesetResolver.forVisionTasks(WASM_URL);
          const makeOptions = (delegate) => ({
            baseOptions: { modelAssetBuffer: modelBuffer, delegate },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
          // GPU 优先（加超时防止卡死），不行就退回 CPU，最多再重试一次
          let lastErr = null;
          const plan = [
            { delegate: 'GPU', timeout: 9000 },
            { delegate: 'CPU', timeout: 22000 },
            { delegate: 'CPU', timeout: 22000 },
          ];
          for (const step of plan) {
            try {
              if (step.delegate === 'CPU' && lastErr) onProgress?.({ stage: 'fallback' });
              this.landmarker = await withTimeout(
                HandLandmarker.createFromOptions(vision, makeOptions(step.delegate)),
                step.timeout,
                '手势引擎初始化超时'
              );
              this.delegate = step.delegate;
              break;
            } catch (err) {
              lastErr = err;
              console.warn('[gesture] init failed:', step.delegate, err);
              if (step.delegate === 'CPU' && step !== plan[1]) {
                await new Promise((r) => setTimeout(r, 600));
              }
            }
          }
          if (!this.landmarker) throw lastErr || new Error('手势引擎初始化失败');
        }
        this.detectErrorCount = 0;
      } finally {
        this.loading = false;
        this._initPromise = null;
      }
    })();
    return this._initPromise;
  }

  async startCamera(onProgress) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('浏览器不支持摄像头，或页面不是 HTTPS');
    }
    const attempts = [
      {
        audio: false,
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
      },
      { audio: false, video: { facingMode: { ideal: 'user' } } },
    ];
    let stream = null;
    let lastErr = null;
    for (const constraints of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastErr = err;
        const name = err && err.name;
        if (name === 'OverconstrainedError' || name === 'TypeError' || name === 'NotSupportedError') {
          continue;
        }
        throw err;
      }
    }
    if (!stream) throw lastErr || new Error('摄像头启动失败');
    this.stream = stream;
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    try {
      await this.video.play();
    } catch (err) {
      // iOS 偶尔在数据就绪前 play() 会抛 AbortError，稍等重试一次
      if (err && err.name === 'AbortError') {
        await new Promise((resolve) => {
          const done = () => resolve();
          this.video.addEventListener('loadedmetadata', done, { once: true });
          setTimeout(done, 800);
        });
        await this.video.play();
      } else {
        throw err;
      }
    }
    if (this.video.videoWidth && this.video.videoHeight) {
      this.aspect = this.video.videoWidth / this.video.videoHeight;
    }
    const track = this.stream.getVideoTracks && this.stream.getVideoTracks()[0];
    if (track) {
      track.addEventListener('ended', () => {
        if (this.running) {
          this.running = false;
          this.onFatal?.(new Error('摄像头已断开'));
        }
      });
    }
    this.lastVideoTime = -1;
  }

  async start(onProgress) {
    // 摄像头权限与模型下载并行，缩短整体等待时间
    try {
      await Promise.all([this.startCamera(onProgress), this.init(onProgress)]);
    } catch (err) {
      this.stop();
      throw err;
    }
    this.running = true;
  }

  stop() {
    this.running = false;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.video.srcObject = null;
    this.present = false;
    this.state = 'none';
    this.thumbsUp = false;
    this.prevPalmX = null;
    this.pinchActive = false;
  }

  // 每帧调用；检测节流到约 30fps
  update(now) {
    this.deltaX = 0;
    if (!this.running || !this.landmarker || !this.video) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.video.readyState < 2) return;
    if (now - this.lastDetectAt < 16) return;
    if (this.video.currentTime === this.lastVideoTime) return;
    this.lastDetectAt = now;
    this.lastVideoTime = this.video.currentTime;

    let result;
    try {
      result = this.landmarker.detectForVideo(this.video, now);
      this.detectErrorCount = 0;
    } catch (err) {
      this.detectErrorCount += 1;
      if (this.detectErrorCount >= 12) {
        this.running = false;
        this.present = false;
        this.state = 'none';
        this.onFatal?.(err);
      }
      return;
    }
    const landmarks = result && result.landmarks && result.landmarks[0];
    if (this.video.videoWidth && this.video.videoHeight) {
      this.aspect = this.video.videoWidth / this.video.videoHeight;
    }

    if (!landmarks) {
      if (now - this.lastSeenAt > 350) {
        this.present = false;
        this.state = 'none';
        this.thumbsUp = false;
        this.prevPalmX = null;
        this.pinchActive = false;
        this.pinchDist = 1;
      }
      this._drawOverlay(null);
      return;
    }

    this.lastSeenAt = now;
    this.present = true;
    this._analyze(landmarks, this.aspect);
    this._drawOverlay(landmarks);
  }

  _analyze(lm, aspect = DEFAULT_ASPECT) {
    // 把 MediaPipe 的归一化坐标按视频宽高比拉成等比坐标，
    // 否则 4:3 / 竖屏画面会把手指角度和距离算歪
    const a = aspect || DEFAULT_ASPECT;
    const pts = lm.map((p) => ({ x: p.x * a, y: p.y }));
    const d = (i, j) => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);

    const scale = Math.max(0.02, d(0, 9));

    // 四指在近端指节（PIP）的弯曲角度：越接近 180° 越直，越小越弯
    const fingers = [
      [5, 6, 8],   // 食指 MCP-PIP-TIP
      [9, 10, 12], // 中指
      [13, 14, 16],// 无名指
      [17, 18, 20],// 小指
    ];
    const curl = fingers.map(([mcp, pip, tip]) =>
      angleAt(pts[mcp], pts[pip], pts[tip])
    );
    const extArr = curl.map((deg) => deg > 140);
    const extended = extArr.filter(Boolean).length;

    // 比耶 ✌️：食指中指伸直，无名指小指收拢（用角度判断，不受手指长短/透视影响）
    const peace = extArr[0] && extArr[1] && !extArr[2] && !extArr[3];

    // 捏合：拇指尖到食指尖的距离（按手掌大小归一化）
    const thumbIndex = d(4, 8) / scale;
    this.pinchDist = thumbIndex;

    // 食指指尖要伸到食指指根之外才算捏合，避免握拳时拇指食指贴近误判
    const indexOut = d(8, 0) > d(5, 0) * 0.94;

    // 竖大拇指 👍：四指收拢（对食指做一点弯曲容差）、拇指伸直并与手掌方向大致一致且朝上，
    // 同时远离食指根部（区别于握拳）；用相对方向判断，手稍微歪一点也能识别
    const thumbCurl = angleAt(pts[2], pts[3], pts[4]);
    const thumbTipUp = (pts[2].y - pts[4].y) / scale;
    const thumbAboveWrist = (pts[0].y - pts[4].y) / scale;
    const thumbAway = d(4, 5) / scale;
    const thumbSpan = d(4, 17) / scale;
    const thumbLen = d(2, 4) / scale;
    const fingersCurled = curl.map((deg) => deg < 150);
    const thumbsUpFingers =
      fingersCurled[0] &&
      (Number(fingersCurled[1]) + Number(fingersCurled[2]) + Number(fingersCurled[3]) >= 2);
    const palmX = pts[9].x - pts[0].x;
    const palmY = pts[9].y - pts[0].y;
    const thumbX = pts[4].x - pts[2].x;
    const thumbY = pts[4].y - pts[2].y;
    const thumbAlign =
      (palmX * thumbX + palmY * thumbY) /
      ((Math.hypot(palmX, palmY) || 1) * (Math.hypot(thumbX, thumbY) || 1));
    const thumbsUp =
      !peace &&
      thumbsUpFingers &&
      thumbCurl > 118 &&
      thumbLen > 0.46 &&
      thumbTipUp > 0.18 &&
      thumbAboveWrist > 0.6 &&
      thumbAway > 0.42 &&
      thumbSpan > 0.58 &&
      thumbAlign > 0.25 &&
      !(thumbIndex < 0.4 && indexOut);

    // 捏合滞回
    if (peace || thumbsUp) {
      this.pinchActive = false;
    } else if (this.pinchActive) {
      if (thumbIndex > 0.58 || !indexOut) this.pinchActive = false;
    } else if (thumbIndex < 0.4 && indexOut) {
      this.pinchActive = true;
    }

    // 掌心位置（原始归一化坐标），轻微平滑后用于旋转
    let px = 0;
    let py = 0;
    const ids = [0, 5, 9, 13, 17];
    for (const id of ids) {
      px += lm[id].x;
      py += lm[id].y;
    }
    px /= ids.length;
    py /= ids.length;
    const freshPalm = this.prevPalmX === null;
    this.palmX = freshPalm ? px : this.palmX + (px - this.palmX) * 0.82;
    this.palmY = freshPalm ? py : this.palmY + (py - this.palmY) * 0.82;
    if (!freshPalm) {
      this.deltaX = this.palmX - this.prevPalmX;
    }
    this.prevPalmX = this.palmX;

    if (peace) this.state = 'peace';
    else if (thumbsUp) this.state = 'thumbsUp';
    else if (this.pinchActive) this.state = 'pinch';
    else if (extended >= 3) this.state = 'open';
    else if (extended <= 1) this.state = 'fist';
    else this.state = 'none';
    this.thumbsUp = thumbsUp;

    this.debug = {
      curl: curl.map((v) => Math.round(v)),
      thumbIndex: +thumbIndex.toFixed(2),
      extended,
      thumbsUp,
      thumbCurl: Math.round(thumbCurl),
      thumbTipUp: +thumbTipUp.toFixed(2),
      thumbAlign: +thumbAlign.toFixed(2),
      thumbLen: +thumbLen.toFixed(2),
    };
    this.confidence = 1;
  }

  _drawOverlay(landmarks) {
    const canvas = this.overlay;
    if (!canvas || !this._ctx) return;
    const ctx = this._ctx;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;

    const links = [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [0, 5], [5, 6], [6, 7], [7, 8],
      [5, 9], [9, 10], [10, 11], [11, 12],
      [9, 13], [13, 14], [14, 15], [15, 16],
      [13, 17], [17, 18], [18, 19], [19, 20],
      [0, 17],
    ];
    ctx.strokeStyle = 'rgba(255,224,160,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of links) {
      // 镜像绘制，与前置摄像头预览一致
      ctx.moveTo((1 - landmarks[a].x) * w, landmarks[a].y * h);
      ctx.lineTo((1 - landmarks[b].x) * w, landmarks[b].y * h);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const p of landmarks) {
      ctx.beginPath();
      ctx.arc((1 - p.x) * w, p.y * h, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
