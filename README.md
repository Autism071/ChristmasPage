# 🎄 3D 极光手势圣诞树（Gesture Christmas Tree）

一个基于 **Three.js + MediaPipe HandLandmarker** 打造的交互式 3D 极光冬夜圣诞树网页应用。支持通过**摄像头手势**控制圣诞树聚散与照片聚焦，并内置完整的**个性化定制系统**（祝福语、照片相册、背景音乐、主题配色均可随时更换），纯前端运行，打包部署后可直接发送链接给对方在电脑、iPad 或手机上体验。

---

## ✨ 功能亮点

- **极光冬夜 3D 场景**：动态流动的极光幕布（GLSL Shader）、闪烁星空、雪山松林剪影、飘雪粒子与地面暖光倒影。
- **精细实体 + 星河双形态 3D 圣诞树**：由 9 层雕塑感云杉树冠、720 簇下垂松针与枝梢覆雪、木质树干、红绒金边树裙、螺旋金色珠链花环、立体暖光小灯泡、金属彩球、红丝绒蝴蝶结、小金星、双层树顶金星及 3D 礼物盒构成，在**饱满实体圣诞树**与**梦幻星河散开形态**之间丝滑变形。
- **实时手势识别（本地离线模型）**：内置 MediaPipe 手部关键点 WASM 与模型文件，无需翻墙即可秒开识别：
  - ✊ **握拳**：所有粒子、礼物盒与照片汇聚成圣诞树
  - 🖐 **张开手掌**：整棵树散开成漂浮星河，移动手掌可顺滑旋转视角
  - 🤏 **捏合（大拇指 + 食指）**：拉近并高亮聚焦展示拍立得照片（每次重新捏合自动切换下一张）
- **高度可自定义**：
  - **祝福语可手动修改**：支持页面实时编辑标题、顶部标签与祝福语，自动保存至浏览器，也可一键导出配置文件。
  - **照片可自由切换与更换**：内置 6 张冬日示例图，支持在页面中添加多张、单张替换、改标题、删除、点击聚焦查看，也支持直接替换 `public/photos/` 目录永久定制。
  - **背景音乐可切换与上传**：内置 3 首离线八音盒圣诞曲目，支持上一首/下一首/音量调节、上传本地 MP3/WAV/OGG 音乐，也支持放入 `public/music/` 永久内置。
- **无摄像头兜底交互**：没有摄像头或拒绝权限时，依然可以通过**鼠标拖拽旋转、滚轮缩放、点击照片、底部按钮或键盘快捷键**完整体验。

---

## 🛠️ 技术栈与环境配置

### 技术选型
| 模块 | 技术方案 | 说明 |
| --- | --- | --- |
| 构建工具 | Vite 6 | 启动快、打包轻量、纯静态部署 |
| 3D 渲染 | Three.js + UnrealBloomPass | 立体云杉圣诞树、极光 Shader 与梦幻泛光 |
| 手势识别 | `@mediapipe/tasks-vision` | 浏览器本地 21 点手部关键点识别 |
| 背景音乐 | Web Audio API + HTMLAudio | 内置离线八音盒 + 自定义音频播放 |
| 本机隐私存储 | IndexedDB + localStorage | 访客照片与本地音乐纯本机持久保存，服务器 0 占用 |

### 本地环境要求
1. **Node.js**：`v18.0.0` 及以上（推荐 LTS，本项目在 `Node v24.16.0` + `npm 11.13.0` 下验证通过）
2. **现代浏览器**：Chrome 100+ / Edge 100+ / Safari 16+（支持 WebGL2 与 WebRTC 摄像头）
3. **摄像头（可选）**：用于手势控制；非 `localhost` 访问（例如局域网 IP 或发给别人打开）时，浏览器强制要求 **HTTPS** 协议才能调用摄像头。

---

## 📁 目录结构

```text
pjc1/
├── index.html                  # 页面结构（HUD 界面、定制抽屉、摄像头预览窗）
├── package.json                # 依赖与启动脚本
├── vite.config.js              # Vite 打包配置（已配置相对路径 base: './'）
├── README.md                   # 本文档
├── public/
│   ├── config.json             # 默认配置文件（祝福语、默认照片列表、自定义音乐列表）
│   ├── photos/                 # 存放预设/永久照片的目录
│   ├── music/                  # 存放永久自定义背景音乐的目录（mp3/wav/ogg）
│   └── mediapipe/              # 本地离线手势模型与 WASM 文件
│       ├── hand_landmarker.task
│       └── wasm/
└── src/
    ├── main.js                 # 应用主入口，串联场景、手势、音乐与 UI
    ├── style.css               # 玻璃拟态 UI 样式与移动端适配
    ├── config/
    │   ├── defaultConfig.js    # 配置读取、主题色板、图片压缩与配置合并
    │   └── localMediaStore.js  # 浏览器 IndexedDB 本机持久化（照片与音乐不存服务器）
    ├── scene/
    │   ├── ChristmasScene.js   # Three.js 场景、泛光后处理与视角控制
    │   ├── Environment.js      # 极光 Shader、星空、雪山、松林与飘雪
    │   ├── TreeSystem.js       # 实体云杉圣诞树（枝叶/花环/灯串/彩球/蝴蝶结/礼物盒）与变形引擎
    │   └── PhotoGallery.js     # 3D 拍立得相框、动态换图与聚焦动画
    ├── interaction/
    │   └── GestureController.js # MediaPipe 摄像头采集与手势分类器
    ├── audio/
    │   └── MusicManager.js     # 内置八音盒旋律与本地音频播放管理
    └── ui/
        └── UIManager.js        # 交互面板、自定义抽屉与轻提示控制
```

---

## 🚀 快速开始

### 1. 安装依赖
如果你已经在当前项目目录中完成初始化，可直接跳到第 2 步。如需重新安装依赖：

```powershell
cd D:\Agent\christmas\pjc1
npm install --registry=https://registry.npmmirror.com
```

> 使用国内镜像 `npmmirror` 可避免默认源网络超时。

### 2. 本地开发运行

```powershell
npm run dev
```

启动后终端会显示本地地址（通常为 `http://localhost:5173`），用 Chrome 或 Edge 打开即可。

### 3. 打包生产版本（用于部署分享）

```powershell
npm run build
```

打包后的静态文件位于 `dist/` 目录，可先在本地预览打包效果：

```powershell
npm run preview
```

---

## 🖐 操作与交互说明

### 1. 摄像头手势控制
点击左上角 **「📷 开启手势」** 并允许摄像头权限，右下角会出现带手部骨架的预览小窗：

| 手势动作 | 识别提示 | 触发效果 |
| --- | --- | --- |
| ✊ **握拳**（五指收拢） | `✊ 握拳 · 圣诞树` | 粒子、礼物盒与相片汇聚成圣诞树 |
| 🖐 **张开手掌**（手指舒展） | `🖐 张掌 · 散开星河` | 圣诞树散开成漂浮星河，左右/上下移动手掌可旋转视角 |
| 🤏 **捏合**（大拇指与食指指尖相触，其余手指自然舒展） | `🤏 捏合 · 聚焦照片` | 将一张拍立得照片拉近放大到屏幕中央并亮起暖金光晕；松开后再次捏合会自动切换到下一张 |

> **识别小技巧**：手部距离摄像头约 `30cm ~ 70cm`、光线均匀且手掌完整入镜时识别最稳。

### 2. 鼠标 / 触控与快捷键操作
即使不开摄像头，也可以随时体验全部效果：

- **鼠标左键拖拽 / 单指滑动**：自由旋转 3D 视角
- **鼠标滚轮 / 手机双指捏合**：拉近 / 拉远镜头
- **直接点击 3D 场景中的照片卡片**：聚焦放大该照片（点击空白处返回星河）
- **左下角按钮**：一键切换「握拳·圣诞树 / 张掌·星河散开 / 捏合·聚焦照片」
- **键盘快捷键**：
  - `1`：汇聚成圣诞树
  - `2`：散开成星河
  - `3`：聚焦照片（重复按切换下一张）
  - `Space`（空格）：在圣诞树与星河之间来回切换
  - `←` / `→`：切换上一张 / 下一张聚焦照片
  - `M`：播放 / 暂停背景音乐
  - `H`：隐藏 / 显示所有界面按钮（适合录屏、拍照或纯粹欣赏）
  - `Esc`：关闭设置抽屉或退出照片聚焦

---

## 🎨 个性化定制指南（祝福语 / 照片 / 音乐）

本项目同时支持**「页面内实时修改」**和**「修改项目文件永久生效（发给对方直接看到）」**两种方式。

### 一、修改祝福语与主题配色

#### 方式 A：页面内直接修改（最快捷）
1. 点击左上角 **「✨ 自定义内容」**，默认进入 **「祝福与主题」** 标签页。
2. 直接修改 **顶部小标签**、**主标题** 和 **专属祝福语**（也可点击下方的快捷祝福模板），左上角画面会实时同步更新。
3. 在下方选择喜欢的圣诞树配色：**经典暖金**、**冰雪极光** 或 **玫瑰星光**。
4. 所有改动会自动保存到当前浏览器缓存中，刷新页面不会丢失。

#### 方式 B：永久写进项目（打包发给 TA 前推荐）
打开 `public/config.json`，直接修改对应字段：

```json
{
  "badge": "For You · 专属极光圣诞",
  "title": "Merry Christmas",
  "blessing": "愿年年岁岁，岁岁常安，圣诞快乐 ✨",
  "theme": "classic"
}
```

> `theme` 可选值：`"classic"`（经典暖金）、`"aurora"`（冰雪极光）、`"rose"`（玫瑰星光）。
> 你也可以先在网页里调好效果，再点击设置面板底部的 **「导出 config.json」**，用导出的文件覆盖 `public/config.json`。

---

### 二、更换与切换照片

#### 方式 A：页面内实时上传、替换、删除
1. 点击 **「✨ 自定义内容」 → 「照片相册」**。
2. **添加新照片**：点击 **「＋ 添加新照片（可多选）」** 一次选择多张本地图片（JPG / PNG / WebP 等）。
3. **单独替换某张图**：在照片列表中点击对应卡片的 **「替换图片」** 即可替换该位置的图片。
4. **修改拍立得底部文字**：直接在缩略图右侧的输入框里修改标题，失去焦点后 3D 相框底部的文字会自动重绘。
5. **切换/预览照片**：
   - 点击卡片的 **「聚焦查看」** 或直接点缩略图；
   - 聚焦时使用屏幕下方的 **「◀ 上一张 / 下一张 ▶」** 按钮、键盘 `← / →` 或反复做 **捏合手势** 轮流切换。
6. 点击 **「恢复示例图」** 可随时回到内置的 6 张冬日插画。

> 🔒 **纯本机隐私存储说明（服务器 0 占用）**：页面内添加或替换的照片会以压缩 Blob 形式保存在**访客自己设备的浏览器 IndexedDB** 中，**全程不会上传到你的服务器**。可轻松容纳数十张高清照片，刷新页面不丢失，且每位访客的数据完全隔离。如果你是站点管理员、想让所有新访客首次打开就看到特定照片，请使用下面的**方式 B**。

#### 方式 B：永久替换照片（分享链接给别人必看）
1. 将你的照片（如 `1.jpg`、`2.jpg`、`3.png`）复制到 `public/photos/` 目录中。
2. 编辑 `public/config.json` 中的 `photos` 数组：

```json
"photos": [
  { "id": "p1", "title": "我们的第一张合影", "src": "./photos/1.jpg" },
  { "id": "p2", "title": "一起看的雪", "src": "./photos/2.jpg" },
  { "id": "p3", "title": "圣诞快乐", "src": "./photos/3.png" }
]
```

3. 如之前在本地浏览器测试修改过配置，可在面板点击 **「恢复默认设置」** 清除本地旧缓存，即可加载最新的 `public/config.json`。

---

### 三、切换与更换背景音乐

#### 方式 A：页面内切歌与上传本地音乐
1. **快捷控制**：点击左上角 **「🎵 播放音乐」** 开始播放，点击旁边的 **「⏭」** 可快速切换下一首。
2. **音乐管理面板**：点击 **「✨ 自定义内容」 → 「背景音乐」**：
   - 可在内置的 3 首离线八音盒曲目之间自由点击切换（*We Wish You a Merry Christmas*、*铃儿响叮当*、*平安夜*）；
   - 拖动滑块调节音量；
   - 点击 **「＋ 添加本地音乐 (MP3 / WAV / OGG)」** 选择电脑或手机里的任意歌曲，上传后会自动加入歌单、立即播放，并保存在**本机浏览器 IndexedDB** 中（**不上传服务器**，刷新后依然保留，点击右侧 `✕` 可移除）。

#### 方式 B：永久内置自己的背景音乐（发给 TA 自动带歌）
1. 将你的音频文件（推荐 `.mp3`，如 `christmas-song.mp3`）放入 `public/music/` 目录。
2. 在 `public/config.json` 的 `customMusic` 数组中登记：

```json
"customMusic": [
  {
    "id": "my-bgm-1",
    "title": "专属圣诞情歌",
    "src": "./music/christmas-song.mp3"
  }
]
```

> 由于浏览器安全策略限制，打开网页后需用户点击一次 **「播放音乐」**（或任意播放按钮）才会发出声音。

---

## 🌐 部署并发送链接给 TA

由于手机与电脑浏览器调用摄像头强制要求 **HTTPS**，本项目打包后的 `dist/` 是纯静态文件，你可以直接部署到自己的服务器或静态托管平台：

### 方案一：部署到自己的 Linux 服务器（推荐 Nginx / Caddy）

1. **本地构建静态包**：
   ```powershell
   cd D:\Agent\christmas\pjc1
   npm run build
   ```
2. **上传 `dist/` 到服务器**（例如放到 `/var/www/christmas-tree`）：
   ```bash
   scp -r dist/* root@你的服务器IP:/var/www/christmas-tree/
   ```
3. **方式 A：使用 Nginx + HTTPS 证书（如宝塔面板 / Let's Encrypt）**
   在站点 Nginx 配置中加入（**重点：确保 `.wasm` MIME 类型正确并开启压缩与缓存**）：
   ```nginx
   server {
       listen 443 ssl http2;
       server_name tree.yourdomain.com;

       ssl_certificate     /etc/letsencrypt/live/tree.yourdomain.com/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/tree.yourdomain.com/privkey.pem;

       root /var/www/christmas-tree;
       index index.html;

       # 保证 MediaPipe WASM 模型正常加载
       include /etc/nginx/mime.types;
       types {
           application/wasm wasm;
       }

       gzip on;
       gzip_types text/plain text/css application/javascript application/json image/svg+xml application/wasm;

       # 静态模型与图片长缓存，缩短二次打开时间
       location /mediapipe/ {
           expires 30d;
           add_header Cache-Control "public, immutable";
       }

       location / {
           try_files $uri $uri/ /index.html;
       }
   }

   # HTTP 自动跳转 HTTPS
   server {
       listen 80;
       server_name tree.yourdomain.com;
       return 301 https://$host$request_uri;
   }
   ```
4. **方式 B：使用 Caddy（最省心，自动申请续期 HTTPS 证书）**
   只需一个 `Caddyfile`：
   ```caddy
   tree.yourdomain.com {
       root * /var/www/christmas-tree
       encode gzip
       file_server
   }
   ```

> **移动端分享提示**：如果通过微信 / QQ 发送链接，建议附一句「点右上角在系统浏览器（Safari / Chrome）中打开」，避免内置浏览器限制摄像头或音频播放。

### 方案二：免费静态托管（无域名也能用）
- 将打包好的 `dist/` 直接拖入 **Vercel / Netlify / Cloudflare Pages**，自动获得免费 HTTPS 链接即可分享。

---

## ❓ 常见问题排查

1. **点击「开启手势」提示权限被拒绝或无法访问摄像头？**
   - 检查浏览器地址栏左侧图标，确认已允许「摄像头」权限；
   - 确保当前页面是通过 `http://localhost:5173` 或 **`https://`** 域名打开；
   - 确保没有被腾讯会议、OBS 或其他网页占用摄像头。
2. **打开网页后修改了 `public/config.json` 但页面还是旧文字/旧照片？**
   - 页面优先读取你在网页里保存过的本机配置（`localStorage` + `IndexedDB`）；点击 **「✨ 自定义内容」 → 「恢复默认设置」** 即可清空本机缓存并读取最新的 `public/config.json`。
3. **手机或旧电脑觉得稍微有点卡顿？**
   - 代码已针对移动端自动降低粒子数量与像素比；若仍卡顿，可先关闭摄像头小窗或适当缩小浏览器窗口尺寸。
