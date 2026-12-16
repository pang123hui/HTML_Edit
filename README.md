<div align="center">

# HTML_Edit

**零后端、单文件、沙盒隔离的 AI 单文件 HTML 可视化微调工作台**

*A lightweight, zero-backend WYSIWYG workbench for polishing single-file AI-generated HTML slides, infographics, and landing pages — and exporting clean, unpolluted single-file HTML.*

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Zero Backend](https://img.shields.io/badge/Backend-Zero%20%E7%BA%AF%E5%89%8D%E7%AB%AF-10b981)
![Single File](https://img.shields.io/badge/Dist-Single%20HTML%20File-2563eb)
[![Release](https://img.shields.io/github/v/release/pang123hui/HTML_Edit?label=Release&color=1f5eff)](https://github.com/pang123hui/HTML_Edit/releases/latest)
[![CI & Pages](https://github.com/pang123hui/HTML_Edit/actions/workflows/ci-pages.yml/badge.svg)](https://github.com/pang123hui/HTML_Edit/actions/workflows/ci-pages.yml)

**[在线体验 Live Demo](https://pang123hui.github.io/HTML_Edit/)** · **[下载 v0.2.0 离线单文件版](https://github.com/pang123hui/HTML_Edit/releases/latest)** · **[版本发布记录 Releases](https://github.com/pang123hui/HTML_Edit/releases)**

<br />

![HTML_Edit 主工作台](docs/images/editor-workspace.png)

</div>

---

## 最新更新（v0.2.0）

- **双击行内格式条**：选中局部文字即可加粗（`B`）、斜体（`I`）、局部改色（`A`）或一键清除格式，并完整接入原位撤销/重做。
- **外观、层级与排版增强**：右侧面板新增**字间距**、**圆角**、**透明度**、**`z-index` 与一键置顶**；顶栏分页指示实时展示 `1 / 3` 当前页码。
- **缩放舞台精准补偿**：支持对带 `transform: scale(...)` 的外部幻灯片舞台自动换算拖拽偏移与 8 向缩放尺寸。
- **快捷插文本与一键复制源码**：悬浮工具栏新增 `+ 文本` 快捷插入，顶栏支持一键「复制源码」导出纯净 HTML。
- **防丢与导出保护**：导出时完整保留原页面未编辑过的 `contenteditable` 区域；存在未保存改动时关闭页面或切换文档均会二次确认，并新增 GitHub Actions 自动测试 + Pages 在线部署流水线。

---

## 为什么需要 HTML_Edit？

AI 工具非常擅长一键生成精美的单文件 HTML 网页、演示文稿与信息图，但只要想**改两个错别字、把多行大标题拉宽合并成一行、微调卡片边距或换张本地图片**，往往就会陷入两难：

| 传统做法 | 痛点 | HTML_Edit 的解决方式 |
| --- | --- | --- |
| 继续让 AI 对话返工 | 耗时慢、易破坏原有已调好的排版与动效 | 画布所见即所得，双击改字、拖拽微调、毫秒生效 |
| 浏览器 `Ctrl+S` 保存网页 | 会生成杂乱的 `_files` 文件夹且夹带脏 DOM | 纯净单文件导出，图片自动转 Base64 内嵌 |
| 手改代码或 DevTools 调试 | 改完不能直接落盘，需要来回定位源码位置 | 零污染剥离全部编辑器标记，支持直写覆盖原文件 |

---

## 核心功能亮点

### 1. 沙盒隔离导入与多页演示导航
- **多种导入方式**：支持本地 `.html`/`.htm` 文件打开、源码粘贴弹窗、任意位置拖拽文件导入（穿透 `iframe` 且防遮罩卡死），以及内置 3 页分页示例一键体验。
- **通用翻页调度**：顶栏「上一页 / 下一页」（含多页实时页码指示 `1 / 13`）与鼠标滚轮无缝适配 Reveal.js、键盘驱动 PPT、原生翻页按钮、`transform` 轨道滑移及纵/横向滚动容器，并在长页内优先保留局部容器原生滚动。
- **未保存防丢与返回首页**：顶栏「返回」与品牌 Logo 一键回到欢迎页；存在未保存改动时，关闭/刷新标签页（`beforeunload`）或打开/拖入/粘贴新文档均自动弹窗确认保护。

![HTML_Edit 欢迎首页](docs/images/welcome-home.png)

### 2. 所见即所得微调、行内格式与 8 向自由拉宽
- **双击改字与行内格式条**：在任意文本元素上双击进入 `contenteditable` 编辑，浮动格式条支持选中局部文字**加粗（B）、斜体（I）、局部改色（A）与清除格式**；粘贴自动转为纯文本、失焦自动提交。
- **8 向自由缩放与缩放舞台补偿**：选中框提供 8 个边缘/角点缩放手柄（按住 `Shift` 等比缩放），并在右侧面板提供「尺寸 (px)」精确输入与「自适应」重置；自动突破原网页 `max-width`、Flex 压缩与 `inline` 约束，并在 `transform: scale(...)` 缩放舞台下自动补偿鼠标位移与尺寸换算。
- **像素级拖拽与快捷插入**：按住元素或悬浮栏「拖动」手柄微调位置（`Shift` 锁定水平/垂直轴），支持方向键 `1px` / `Shift+方向键` `10px` 精调，以及父级选中、同级上移/下移、复制（自动 `id` 去重）、`+ 文本` 插入新段落与删除。

![双击改字与行内格式条](docs/images/inline-format.png)

![8 向拉宽合并多行大标题](docs/images/resize-merge-lines.png)

### 3. 实时属性面板与原位增量撤销重做
- **实时样式联动**：基于 `getComputedStyle` 实时同步字号（`px`/`rem`）、字重、行高、**字间距**、文字对齐、**圆角**、**透明度**、**层级 (`z-index` / 一键置顶)**、前景/背景色（含透明切换）、Padding/Margin 滑块与四向输入、宽高尺寸、XY 偏移，以及 `<img>` 地址替换或本地图片转 Base64 内嵌。
- **原位增量撤销/重做（`Ctrl+Z` / `Ctrl+Y`）**：基于细粒度 DOM 命令栈（`CommandHistory`）原位修补 `attr` / `html` / `move` / `insert` / `remove`，**绝不重写 `body.innerHTML`**，完整保留第三方网页自带 `<script>` 运行状态、异步进场动画与 `<canvas>` 绘图内容。
- **零污染导出与一键复制源码**：导出前在克隆树中彻底剥离编辑态注入属性与样式并精准保留页面原有 `contenteditable` 属性；支持一键「**复制源码**」、下载独立单文件 HTML 或通过 File System Access API 覆写原文件。

---

## 工作原理与零污染导出架构

```mermaid
flowchart LR
  Input["外部单文件 HTML（本地文件 / 拖拽 / 粘贴）"] --> Sandbox["同源 iframe 沙盒加载"]
  Sandbox --> Bridge["iframeBridge 事件桥接（悬停 / 点选 / 改字 / 滚轮 / 拖放）"]
  Bridge --> Overlay["宿主独立覆盖层（选中框 / 8向手柄 / 悬浮工具栏）"]
  Bridge --> Inspector["右侧属性与尺寸面板"]
  Overlay --> CmdStack["CommandHistory 原位增量命令栈（Ctrl+Z / Ctrl+Y）"]
  Inspector --> CmdStack
  CmdStack --> Clean["serializer 克隆树脱敏（剥离全部编辑器标记）"]
  Clean --> Export["导出纯净单文件 HTML / 覆写原文件"]
```

---

## 快速上手

### 方式一：离线直接打开（无需安装环境）
克隆仓库或下载后，直接用现代浏览器（Chrome / Edge / Safari / Firefox）双击打开根目录的 [`index.html`](index.html)（`file://` 协议会自动跳转到独立单文件产物 [`dist/index.html`](dist/index.html)）即可离线使用。

### 方式二：本地开发与构建

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev

# 构建独立单文件产物 dist/index.html 并自动执行全量单元测试 + 真实浏览器 E2E 门禁
npm run build

# 仅执行 Vite 单文件打包（跳过测试门禁）
npm run build:bundle
```

---

## 自动化测试与构建门禁

每次运行 `npm run build` 都会在生成 `dist/index.html` 后自动串行执行全部回归检查（任一环节失败即阻断构建）：

```bash
npm test          # 运行 Vitest 单元、产物完整性与架构红线门禁（9 文件）
npm run test:e2e  # 驱动无头 Edge/Chrome 对 dist/index.html 执行真实全链路 E2E（17 场景）
npm run test:all  # 依次运行单元测试与真实浏览器 E2E
```

- **架构红线门禁（[`tests/architectureGuard.test.js`](tests/architectureGuard.test.js)）**：自动扫描源码禁止整树重写 `body/documentElement.innerHTML`，并限制所有 `.js`/`.mjs`/`.css` 文件单文件 `≤ 800` 行。
- **高复杂度 E2E 夹具矩阵（[`tests/e2e/fixtures.mjs`](tests/e2e/fixtures.mjs)）**：覆盖异步进场动画 + `<canvas>` + 键盘切页 PPT、动态 SVG/Canvas 图表、嵌套局部滚动 + 原生绝对定位元素、多行标题拉宽合行、`transform: scale` 缩放舞台、行内格式编辑与源码复制等 17 个真实复杂场景。
- **CI 持续集成与 Pages 自动发布（[`.github/workflows/ci-pages.yml`](.github/workflows/ci-pages.yml)）**：每次推送 `main` 自动执行单文件打包、Vitest 全部用例与无头 Chromium E2E，全部通过后自动更新 GitHub Pages 在线体验站点。

---

## 多远端双向同步

仓库内置 [`scripts/sync-remotes.mjs`](scripts/sync-remotes.mjs)，用于在多个 Git 远端（如内网工作仓库与 GitHub 公开仓库）之间保持提交双向同步：

```bash
# 一键拉取并合并所有可达远端更新，再同步推送至所有可达远端（自动跳过不可达远端）
npm run sync
```

> 若配置了 `origin` 双 `pushurl`，日常直接执行 `git push` 也会同时推送至两个远端仓库。

---

## 快捷键速查

| 快捷键 | 功能说明 |
| --- | --- |
| `Ctrl/Cmd + Z` | 原位撤销上一步编辑（焦点在数字/滑块/下拉属性控件时同样生效） |
| `Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z` | 重做上一步已撤销的编辑 |
| `Ctrl/Cmd + S` | 直接覆写保存原文件（支持的浏览器）或导出纯净单文件 HTML |
| `方向键` / `Shift + 方向键` | 选中元素按 `1px` / `10px` 像素级微调位置 |
| `Shift + 拖拽` | 移动位置时锁定水平/垂直单轴；拉动角点手柄时锁定原始宽高比 |
| `Delete` / `Backspace` | 删除当前选中元素（非文本编辑状态下） |
| `Escape` | 取消拖拽/缩放、退出拖放遮罩、提交文本编辑或取消元素选中 |

---

## 浏览器兼容性

- **全平台导入与导出**：兼容所有现代桌面浏览器（Chrome、Edge、Firefox、Safari），基于 `FileReader` 与 `Blob` 下载零后端完成读写。
- **一键覆盖保存原文件**：在基于 Chromium 的桌面浏览器（Edge、Chrome）上支持通过 [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API) 直接写回原本地文件。

---

## 项目目录结构

```text
HTML_Edit/
├── index.html                   # 开发入口与 file:// 协议自动跳转页
├── package.json                 # 脚本与构建/测试/同步门禁配置
├── vite.config.js               # Vite + vite-plugin-singlefile 配置
├── dist/
│   └── index.html               # 打包后的零依赖单文件工作台产物
├── docs/
│   └── images/                  # README 高清运行截图
├── scripts/
│   └── sync-remotes.mjs         # 多远端双向同步脚本
├── src/
│   ├── main.js                  # 宿主主控、状态协同与全局快捷键
│   ├── core/
│   │   ├── domActions.js        # DOM 层级、偏移与 8 向尺寸读写纯函数
│   │   ├── fileIO.js            # 文件读写、拖拽判定与 Base64 图片转码
│   │   ├── history.js           # CommandHistory 原位增量命令栈
│   │   ├── iframeBridge.js      # 沙盒交互、滚轮翻页与拖放转发桥接
│   │   ├── overlayPosition.js   # 覆盖层坐标投影与浮窗避让算法
│   │   ├── serializer.js        # 零污染克隆序列化清理器
│   │   ├── slideNav.js          # 通用多页演示文档翻页调度器
│   │   └── transformSession.js  # 拖拽偏移与边缘缩放指针会话管理
│   ├── samples/
│   │   └── demoDeck.js          # 内置 3 页分页示例演示文稿
│   ├── styles/
│   │   ├── tokens.css           # 设计令牌
│   │   ├── editor.css           # 顶栏、画布与覆盖层样式
│   │   └── inspector.css        # 右侧属性面板与行内格式条样式
│   └── ui/
│       ├── breadcrumbView.js    # 底部 DOM 层级面包屑
│       ├── inspectorView.js     # 右侧属性与尺寸微调面板
│       ├── overlayView.js       # 独立高亮框与 8 向手柄控制器
│       ├── pasteModal.js        # 源码粘贴弹窗
│       └── toast.js             # 轻量提示条
└── tests/                       # Vitest 单元测试 + 架构门禁 + Playwright E2E
```

---

## 开源协议

本项目基于 [MIT License](https://opensource.org/licenses/MIT) 开源。
