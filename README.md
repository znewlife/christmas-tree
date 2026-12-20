# 🎄 星光圣诞树 · 3D 粒子照片树

一个可以直接在 iPad / 电脑浏览器打开的手势交互 3D 粒子圣诞树：
几万颗粒子聚成一棵会发光的圣诞树，散开成星河；上传自己的照片挂到树上；
打开摄像头后，可以用手势聚树、散星河、拿照片、转动圣诞树。

视频同款风格：`Merry Christmas`、聚成一棵树 / 散成星河 / 照片墙 / 拿起照片 / 转动。

## 功能

- **3D 粒子圣诞树**：Three.js + 自定义着色器，约 1.6 万（平板）/ 2.8 万（电脑）粒子；默认「星河冷白」主题对齐参考视频：深蓝紫夜空 + 左右蓝青极光帘幕 + 冷白/淡紫发光树 + 暖色照片；粒子带柔光内核、十字星芒、双频闪烁、缓慢摇曳，背景固定为**银黑 + 浅蓝银河**（斜跨画面的银白/浅蓝银河带 + 黑色暗尘带 + 银灰与浅蓝星云 + 星点 + 大颗虚化光斑 + 偶尔划过的流星，缓慢漂移呼吸），**不随主题/树粒子颜色变化**；树体粒子、树顶星、柔光、界面强调色仍随三套主题切换
- **定制祝福语**：点击 Merry Christmas 下方的「＋ 点击添加祝福语」输入最多 30 字，文字显示在标题下方（宋体 + 金色柔光，逐字淡入上浮 + 呼吸微光），保存在本机浏览器，导出 PNG 时也会带上
- **照片/视频挂树**：上传本地照片或视频（最多 10 个媒体项）。照片自动压缩并保存在本机浏览器；视频取第一帧做封面、中间带播放标记，**点开视频后直接在卡片位置播放（带声音和进度条，不弹全屏）**，也可在选中视频后比 👍 直接播放；视频只保留在本次会话内存里，刷新后需要重新上传
- **摄像头手势**（MediaPipe HandLandmarker，本地推理，画面不上传）：
  - ✊ 握拳 → 聚成一棵树
  - 🖐 张开手掌 → 散成星河
  - ✌️ 比耶 → 所有照片飞到镜头前排成一排照片墙，**再比一次 ✌️ 才能收起**（握拳/张掌/聚树/散星河按钮都不会收起照片墙；玩法面板里的「照片墙」按钮只能打开，打开后失效）
  - 🤏 拇指食指捏合 → 依次拿起照片，松开收回
  - ✋ 左右移动手掌 → 转动圣诞树
  - 👍 竖起大拇指 → 已点开/选中视频时直接播放该视频（未选中视频会提示先点开一个视频）
- **触摸 / 鼠标兜底**：单指拖动旋转、点击照片放大、点右侧面板切换聚树 / 散开，不开启摄像头也能玩
- **主题切换**：星河冷白（默认，视频同款）/ 粉白浪漫 / 经典绿金 3 套主题（各自配色 + 极光颜色 + 粒子、树顶星、柔光、背景、界面强调色一起换），选择记在本机浏览器（旧版冰蓝会自动映射到星河冷白）
- **音乐选择**：点工具栏「♪ 音乐」打开音乐面板，不再内置合成旋律。想边看网页边听歌，可在网页内播放，暂停客户端或切回网页都不受影响：（1）粘贴**网易云歌曲分享链接 / 歌曲 ID**，页面用网易云公开外链音频播放（非 VIP、无版权限制歌曲可用，VIP/版权受限会提示失败）；也支持音频文件直链；（2）从设备选择本机音频文件（MP3 / M4A / WAV 等），原生播放器 + 默认循环。QQ 音乐没有公开网页音频地址，暂不支持链接网页内播放；面板仍可一键唤起 **网易云音乐 / QQ 音乐** 客户端（手机/iPad 用 `orpheus://`、`qqmusic://`；电脑尝试唤起桌面客户端，没装可用网页版入口）在后台播放。受浏览器沙盒和版权保护限制，网页不能读取客户端曲库或抓取客户端正在播放的音频
- **全屏烟花**：点工具栏「🎆 烟花」在整个屏幕上绽放多轮彩色烟花（手机 / iPad / 电脑自适应，随配色主题变化），再点一次关闭；烟花覆盖层不挡触摸，隐藏界面后仍可继续放烟花
- **保存画面**：导出带背景和标题的 PNG，iPad 上长按图片即可存进相册
- **手势启动优化**：点「开启手势」时摄像头与模型并行加载，显示模型下载进度；下载失败自动重试 3 次，GPU 初始化超时自动退回 CPU 并重试；失败时给出明确原因（权限/占用/网络/浏览器），再次点击即可重试；运行中连续检测异常会自动停止并提示重新开启
- **手势模型预缓存**：打开网页首屏稳定后约 1.2 秒，非微信浏览器会在后台预下载手部模型与 MediaPipe 引擎（约 17.6MB）并存入 Service Worker Cache Storage，之后点「开启手势」直接用本地缓存，不再等下载（GitHub Pages 普通缓存只有 10 分钟，Cache Storage 可长期保留）；微信内、系统省流量模式不预取；首次下载失败不影响使用，点击按钮时仍会实时加载并自动重试
- **微信内提示**：检测到微信内置浏览器时在顶部提示「在浏览器中打开」，触摸操作完整可用
- **首屏轻量**：首屏只加载 Three.js 和页面代码（不到 1MB）；手势模块在需要时加载，模型与 wasm 延迟到首屏稳定后后台预取，不阻塞首屏渲染
- **隐藏界面**：点工具栏「👁 隐藏界面」会隐藏所有按钮和操作面板（包括它自己），画面只留场景和标题；轻点屏幕任意位置即可恢复全部按钮

## 文件结构

```
christmas-tree-3d/
├── index.html                  页面与 UI
├── css/style.css               样式（含 iPad 竖屏 / 横屏适配）
├── js/main.js                  交互主逻辑（照片、手势、音乐、导出）
├── js/tree-scene.js            Three.js 粒子树 / 星河 / 下雪 / 照片场景
├── js/gestures.js              摄像头 + MediaPipe 手势识别
├── js/gesture-cache.js         手势模型/wasm 后台预取与 Service Worker 注册
├── js/fireworks.js             全屏烟花动画覆盖层（2D Canvas）
├── sw.js                       Service Worker：长期缓存手势模型与 MediaPipe 资源
├── vendor/
│   ├── three.module.min.js     Three.js r160
│   └── mediapipe/              MediaPipe tasks-vision 0.10.14 + wasm
├── assets/hand_landmarker.task 手部关键点模型（7.5MB）
├── .nojekyll                   GitHub Pages 关闭 Jekyll 处理
└── README.md
```

所有依赖（Three.js、MediaPipe wasm、手部模型）都放在仓库里，**不依赖外部 CDN**，国内网络也能正常加载。

## 部署到 GitHub Pages（iPad 用这个）

> 摄像头只在 `https://` 或 `localhost` 下可用。GitHub Pages 免费提供 HTTPS，最适合平板使用。

### 1. 在 GitHub 新建仓库

打开 [github.com/new](https://github.com/new)，仓库名例如 `christmas-tree`，选择 **Public**，不要勾选 README / .gitignore，点 Create repository。

### 2. 把整个文件夹推上去

在存放本项目的电脑上执行（把 `<你的用户名>` 换成你的 GitHub 用户名）：

```bash
cd christmas-tree-3d
git init
git add .
git commit -m "圣诞树"
git branch -M main
git remote add origin https://github.com/<你的用户名>/christmas-tree.git
git push -u origin main
```

如果 `git push` 提示登录，用 GitHub 用户名 + Personal Access Token（在 GitHub → Settings → Developer settings → Personal access tokens 生成），或者直接用 GitHub Desktop 上传整个文件夹。

> 也可以在 GitHub 网页上 Add file → Upload files，把 `christmas-tree-3d` 文件夹里的**所有文件和子文件夹**拖进去（要保持目录结构），再 Commit changes。

### 3. 打开 Pages

仓库页面 → **Settings** → 左侧 **Pages** → Build and deployment：
- Source 选 **Deploy from a branch**
- Branch 选 **main**，目录选 **/ (root)** → **Save**

等 1～2 分钟，页面上方会出现网址：

```
https://<你的用户名>.github.io/christmas-tree/
```

### 4. 在 iPad 上使用

1. 用 Safari 打开上面的网址
2. 点底部 **「✋ 开启手势」** → 允许摄像头
3. 把 iPad 支起来、手放在取景框里即可；如果摄像头权限被拒，到 `设置 → Safari 浏览器 → 摄像头` 里改成「询问」或「允许」
4. 点 **「＋ 上传照片/视频」** 选照片或视频，会自动挂到树上。照片保存在这台设备上（刷新后仍然存在）；视频只保留在本次打开期间，刷新后消失。点开视频封面即可在卡片位置直接带声音播放（不弹全屏），选中视频后比 👍 也能直接播放；再点一次视频可暂停/继续，点卡片右上角 ✕ 或空白处收回。

> 提示：首屏只加载页面和 Three.js（不到 1MB）；手势模型与 wasm（约 17.6MB）会在首屏稳定后由 Service Worker 在后台预下载并长期缓存，下载完成后点「开启手势」无需等待。首次打开或微信内尚未预取时，点「开启手势」会实时加载并显示进度。以后若替换 `assets/hand_landmarker.task` 或 `vendor/mediapipe/wasm/` 里的文件，记得同步递增 `sw.js` 和 `js/gesture-cache.js` 里的 `CACHE_NAME`（如 `ct-gesture-v2`）以清掉旧缓存。

## 本地预览

```bash
cd christmas-tree-3d
python3 -m http.server 8000
```

电脑浏览器打开 <http://localhost:8000>（`localhost` 属于安全环境，摄像头可用）。
平板上不能通过 `http://192.168.x.x:8000` 调用摄像头，平板请用上面的 GitHub Pages 地址。

## 常见问题

**iPad 上点了开启手势没反应 / 提示权限被拒？**
确认地址是 `https://...` 开头；到 iPad 的 `设置 → Safari 浏览器 → 摄像头` 改成「询问」或「允许」，刷新页面再试。仍然不行时，触摸操作（拖动旋转、点击照片、点面板按钮）照常可用。

**卡顿？**
页面会自动按触屏设备降低粒子数（1.3 万）和渲染分辨率（DPR 上限 1.5）。如果仍然卡，可以关掉其他 App，或把 `js/tree-scene.js` 里 `lowPower ? 13000 : 26000` 的数字再调小。

**想改文案 / 日期 / 照片默认图？**
- 标题与副标题、玩法文字：`index.html`
- 默认占位插画：`js/main.js` 的 `makePlaceholder()`
- 主题配色：`js/tree-scene.js` 顶部的 `THEMES`（emerald / rose / ice），在 `js/main.js` 的 `THEME_ORDER` 里增删即可
- 粒子形状：`js/tree-scene.js` 的 `_buildParticles()` 与着色器
