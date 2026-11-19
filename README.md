# GitApp Hub (GitHub 开源工具资产与知识库管理看板)

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?logo=windows" alt="Platform" />
  <img src="https://img.shields.io/badge/Desktop-Tauri%20v2-FFC131?logo=tauri" alt="Tauri" />
  <img src="https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Styling-TailwindCSS-38B2AC?logo=tailwind-css" alt="Tailwind" />
  <img src="https://img.shields.io/badge/Build-Vite-646CFF?logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License" />
</p>

---

## 📖 产品背景与解决的痛点

GitHub 上拥有海量优质的开源工具、独立效率小插件与跨平台神器，但长期使用中常常面临以下困扰：
1. **获取与安装繁琐**：每次都要去 Releases 页面在一堆不同系统的附件中挑选适合 Windows x64 的压缩包或安装程序，解压配置极为零散。
2. **工具沉没与遗忘**：安装了数十个工具后，往往忘记当初装过什么、叫什么名字，更想不起来具体核心功能是解决什么问题的。
3. **维护与清理困难**：版本落后无法感知，想要重新安装或者彻底清理时不知从何删起。

**GitApp Hub** 正是为解决这一问题而生——它不仅是一个 Windows 应用下载器，更是您的 **个人开源工具资产看板与 AI 知识画像库**。

---

## ✨ 核心特性

- 🔗 **GitHub URL 一键录入与智能匹配**
  - 支持直接粘贴 GitHub 仓库地址（如 `https://github.com/rustdesk/rustdesk` 或 `ShareX/ShareX`）。
  - 内置启发式评分算法，自动锁定 Windows x64 便携包（优先 `.zip`, 单文件 `.exe`, `.msi`）。
- 🤖 **AI 深度功能知识画像萃取**
  - 自动拉取项目的 Description、Topics 与 README 核心章节。
  - 支持主流大模型引擎深度提炼：**Google Gemini API**、**OpenAI 兼容接口 (支持 DeepSeek/Qwen 等)**、**本地私有化 Ollama**，以及无 Key 时的**纯规则降级展示**。
  - 结构化输出：**【一句话核心功能定位】**、**【3~4项核心功能亮点】**、**【何时唤起它的使用场景】** 以及 **【分类功能标签】**。
- 📊 **三阶段可视化进度条体系**
  - **解析阶段**：实时展示 GitHub API 查询、Release 资产扫描、README 抓取与 AI 画像生成的百分比进度。
  - **下载阶段**：基于 SSE (Server-Sent Events) 字节流推送，实时展示已下载大小、总大小（如 `18.2 MB / 45.6 MB`）与百分比。
  - **部署阶段**：清晰反馈解压释放、主程序自动定位识别全流程。
- 📁 **隔离目录与主程序智能定位**
  - 所有工具集中在统一根目录（默认 `D:\Tools`），每个软件拥有独立子目录。
  - 自动递归嗅探主可执行文件 (`.exe`)，自动剔除卸载与升级助手，保证一键启动精准可靠。
- 🔄 **生命周期管理：一键启动、检查更新与重新安装**
  - **立即启动**：自动处理 Windows UAC 管理员提权与分离启动。
  - **一键重装**：随时重新拉取最新 Release 资产覆盖安装并重新校准程序，同时保留个人使用备忘笔记。
  - **干净卸载**：安全查杀相关进程，彻底清理物理目录与元数据。
- 📌 **无安装包项目画像收录**
  - 对于未发布 Windows 预编译安装包的项目（纯源码、CLI 工具、跨平台脚本等），支持**仅收录功能画像与备忘**，主按钮智能切换为【访问 GitHub】。

---

## 🏗️ 架构与双模运行设计

本项目采用 **双模驱动体系**：
- **Tauri 原生桌面端**：基于 Rust 底座，内存占用低（<40MB），享受 Windows 原生系统调用与强隔离安全保障。
- **Web 开发者模式**：内置 Windows 本地桥接插件（[vite.config.ts](vite.config.ts)），即使在普通浏览器环境（`npm run dev`）下，也能真实调用系统进行流式下载、解压、主程序识别与桌面进程唤起。

```
git-apps/
├── src/                          # 前端源码 (React + TypeScript)
│   ├── components/               # UI 组件 (看板卡片、导入弹窗、详情抽屉、设置中心)
│   ├── services/                 # 核心服务 (GitHub API、AI 画像提炼、Tauri/Web 桥接、本地存储)
│   └── types/                    # TypeScript 数据模型定义
├── src-tauri/                    # Tauri 原生后端 (Rust)
│   ├── src/commands.rs           # 原生指令 (流式下载、Zip解压、UAC分离启动、目录清理)
│   ├── src/main.rs               # Tauri 主入口
│   ├── tauri.conf.json           # Tauri 桌面端配置
│   └── Cargo.toml                # Rust 依赖声明
├── scripts/                      # 工具脚本 (图标生成等)
├── vite.config.ts                # Vite 配置与 Windows 本地桥接中间件
└── package.json                  # Node 依赖与脚本指令
```

---

## 🚀 快速上手与运行

### 1. 安装项目依赖
确保已安装 Node.js (推荐 v18 或更高版本)：
```bash
npm install
```

### 2. 启动前端调试模式 (无需编译 Rust)
几秒内即可在浏览器中体验完整 UI、AI 总结、真实文件下载解压与启动：
```bash
npm run dev
```
打开浏览器访问：`http://localhost:1420`

### 3. 启动 Tauri 桌面端开发环境
需本机已配置 Rust 工具链 (`rustc`, `cargo`)：
```bash
npm run tauri:dev
```

### 4. 打包为 Windows 独立可执行程序
```bash
npm run tauri:build
```
打包生成的可执行文件与安装包将输出至：`src-tauri/target/release/bundle/`。

---

## 🌐 远程 Git 仓库提交与发布指南

若您需要将该项目发布到远程服务器（如 GitHub、Gitee 或私有 Git 服务器），请按以下步骤操作：

### 第一步：在远程服务器创建空白仓库
1. **GitHub / Gitee / GitLab / 私有 Git**：
   - 登录您的 Git 平台，点击 **New Repository (新建仓库)**。
   - 仓库名称填写例如：`gitapp-hub` 或 `git-apps`。
   - **注意**：选择 **Public** 或 **Private**，**不要勾选** "Initialize with README" 或添加任何初始文件（保持为空仓库）。
   - 获取仓库地址，例如：
     - HTTPS: `https://github.com/<your-username>/gitapp-hub.git`
     - SSH: `git@github.com:<your-username>/gitapp-hub.git`

### 第二步：本地初始化并推送到远程
在项目根目录（以管理员身份打开 PowerShell 或终端）：

```bash
cd e:\DevHome\liuwz-workbench\vibe-coding\git-apps

# 1. 初始化本地 Git 仓库
git init

# 2. 确保在主分支 (main)
git checkout -b main

# 3. 添加全部项目文件 (已通过 .gitignore 自动排除 node_modules, target, dist 等大文件)
git add .

# 4. 提交本地首发版本
git commit -m "feat: initial release of GitApp Hub - GitHub open-source tool manager"

# 5. 关联远程服务器仓库 (将下面的 URL 替换为第一步创建的真实远程仓库地址)
git remote add origin https://github.com/<your-username>/gitapp-hub.git

# 6. 推送代码至远程仓库
git push -u origin main
```

---

## 📄 开源许可证

本项目基于 [MIT License](LICENSE) 开源。欢迎 Star、Fork 以及提交 Issue 与 Pull Request！
