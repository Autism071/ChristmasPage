# AGENTS.md — AI Agent 自动拉取、定制与部署作业指南

本文件供 AI 编程助手（Antigravity / Cursor / Claude Code / Codex / Windsurf 等）在拉取或打开本仓库后自动读取，确保零踩坑完成安装、局域网运行、个性化定制与服务器部署。

---

## 1. 项目概览
- **项目名称**：3D 星河手势圣诞树（`gesture-christmas-tree`）
- **技术栈**：Vite 6 + 原生 ES Modules + Three.js + `@mediapipe/tasks-vision` + Web Audio API + IndexedDB
- **关键特点**：
  - 纯静态前端项目，**无后端服务**；
  - MediaPipe 手势识别 WASM 与模型文件已内置在 `public/mediapipe/`，**100% 离线可用**；
  - 访客在页面内上传的照片与本地音乐全部保存在访客本机浏览器 **IndexedDB**，**服务器 0 存储**；
  - 进入页面自动播放约 9.8 秒「流星穿梭星河遇见圣诞树」开场动画，并**默认自动开启摄像头手势识别**（无摄像头或非 HTTPS 自动降级为鼠标/触控交互）。

---

## 2. 环境检查与依赖安装
1. 检查 `node -v`（需 `Node.js >= 18`）。
2. 安装依赖时**优先使用国内镜像**避免超时：
   ```bash
   npm install --registry=https://registry.npmmirror.com
   ```
3. 严禁删除 `public/mediapipe/` 下的 `.wasm` 与 `hand_landmarker.task` 文件，否则离线手势识别会失效。

---

## 3. 启动与部署标准流程

### 场景 A：仅在本机电脑预览与体验手势
- 运行：`npm run dev`
- 访问：`http://localhost:5173/`（`localhost` 属于安全上下文，可直接调用摄像头）。

### 场景 B：笔记本/电脑局域网部署（供同一 Wi-Fi 下手机/iPad 连接）
1. **如果需要手机开启摄像头手势（推荐）**：
   - 先打包生产版：`npm run build`
   - 启动局域网 HTTPS 预览：`npm run preview:https`（默认端口 `4173`）；若需热更新调试则用 `npm run dev:https`（端口 `5173`）。
   - 启动后终端会自动过滤代理虚拟网卡并打印 `👉 [推荐] https://<真实局域网IP>:4173/` 横幅。
   - **重要**：向用户汇报连接地址时，务必汇报真实局域网 IP（`192.168.x.x` / `10.x.x.x`），**切勿**汇报 `198.18.x.x`（代理 TUN 虚拟网卡）或 WSL/虚拟机网卡 IP。
2. **防火墙提示（Windows）**：
   - 若手机同 Wi-Fi 下打不开或超时，提示用户以管理员身份在 PowerShell 执行：
     ```powershell
     New-NetFirewallRule -DisplayName "ChristmasTree-Vite-Dev" -Direction Inbound -Protocol TCP -LocalPort 5173,4173 -Action Allow
     ```
3. **手机首次访问自签名 HTTPS 证书提示**：
   - 提醒用户不要在微信/QQ 内置浏览器直接打开，改用系统浏览器（安卓 Chrome/Edge、苹果 Safari），首次点 **「高级 → 继续前往」** 放行自签名证书即可开启摄像头手势。

### 场景 C：部署到用户自己的公网服务器（Linux + Nginx / Caddy）
1. 本地或服务器执行 `npm run build`，生成纯静态目录 `dist/`。
2. 将 `dist/` 全部内容上传至站点根目录（例如 `/var/www/christmas-tree`）。
3. **必须配置 HTTPS**（手机/电脑公网访问摄像头强制要求 HTTPS），且 Nginx 中必须确保：
   - `.wasm` 文件返回 `application/wasm` MIME 类型；
   - 开启 `gzip`（含 `application/wasm`、`image/svg+xml`）；
   - 对 `/mediapipe/` 设置静态缓存提升二次加载速度。
4. 完整 Nginx 与 Caddy 配置模板见 `README.md`。

---

## 4. 帮用户快速个性化定制（祝福语 / 照片 / 音乐）
- **仅访客本人设备生效（不改源码）**：引导用户在网页左上角点 **「✨ 自定义内容」**，改动自动存入本机 `localStorage` + `IndexedDB`。
- **永久写进项目（打包发给特定对象）**：
  1. 修改 `public/config.json` 中的 `badge`、`title`、`blessing`、`theme`（可选 `classic` / `aurora` / `rose`）。
  2. 将用户的照片复制到 `public/photos/`，并更新 `public/config.json` 的 `photos` 数组。
  3. 将用户的音频（`.mp3`/`.wav`/`.ogg`）复制到 `public/music/`，并更新 `public/config.json` 的 `customMusic` 数组。
  4. 修改完毕后重新执行 `npm run build` 验证构建通过。

---

## 5. 修改代码后的验证清单
- 运行 `npm run build` 确认退出码为 `0` 且无构建报错；
- 如修改了 3D 场景或交互逻辑，确认页面加载无控制台错误与 4xx/5xx 资源请求；
- 提醒用户：如果此前在浏览器里手动改过页面内容，修改 `public/config.json` 后需在页面「✨ 自定义内容 → 恢复默认设置」清除旧本机缓存才能加载新默认配置。
