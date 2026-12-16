# RECENT

> 跨机续接索引（≤12 条 FIFO，日期倒序）。

## 最近完成

- **2026-12-16**：发布 `v0.2.0` 与升级首页图文——修复 `index.html` 在 `file://` 下加载 `/src/main.js` 触发 Linux CI CORS 报错（前置同步跳转并在 build 时剥离）、加固无头/受限上下文剪贴板降级、收紧 1440px 顶栏断点与悬浮栏 `+ 文本` 标签防截断/重复；重拍 4 张 `v0.2.0` 截图升级 [`README.md`](README.md)，推动 CI 与 GitHub Pages 绿灯部署并发布 GitHub Release `v0.2.0`。
- **2026-12-16**：完成 `v0.2.0` 核心功能与架构迭代——拆分 `inspector.css` 与模块化 E2E（`helpers.mjs` / `scenarios-core.mjs` / `scenarios-advanced.mjs`）并清理历史死代码；修复原生 `contenteditable` 导出误删、`transform: scale` 舞台坐标补偿及 `beforeunload`/切换文档脏态防丢保护；新增字间距/圆角/透明度/层级置顶、顶栏多页页码指示、双击行内格式条（加粗/斜体/改色/清除）、悬浮栏 `+ 文本` 与「复制源码」，并新增 GitHub Actions CI + Pages 自动部署工作流。
- **2026-12-16**：发布 GitHub Public 仓库 `pang123hui/HTML_Edit`；截取 3 张真实运行高清图升级简体中文图文首页 [`README.md`](README.md)，脱敏工作区记录并新增双远端一键同步脚本 [`scripts/sync-remotes.mjs`](scripts/sync-remotes.mjs)（`npm run sync`）。
- **2026-12-16**：新增选中框 8 向自由拉宽/拉高（[`src/core/transformSession.js`](src/core/transformSession.js) + [`src/ui/overlayView.js`](src/ui/overlayView.js)）与右侧面板「尺寸 (px)」调节，支持自动解除 `max-width` / Flex 压缩限制以便合并多行文本折行，并完整接入原位撤销重做（含场景 14 E2E 验证）；同时移除实用性较低的「隐藏」按钮及 `hideElement`。
- **2026-12-16**：固化复盘防线——新增 [`tests/architectureGuard.test.js`](tests/architectureGuard.test.js)（禁止 `body/documentElement.innerHTML` 整树覆盖与全仓 `≤ 800` 行门禁）及高复杂度 E2E 夹具矩阵 [`tests/e2e/fixtures.mjs`](tests/e2e/fixtures.mjs)（异步进场动画 + Canvas + 键盘翻页 PPT、动态 SVG+Canvas 图表、嵌套局部滚动与原生绝对定位页，12 组 E2E 覆盖 13 大场景全绿）；同时修复属性面板数字/滑块/下拉控件聚焦时 `Ctrl+Z`/`Ctrl+Y` 直达画布撤销重做。
- **2026-12-16**：将撤销/重做架构由整页 `body.innerHTML` 快照覆盖改造为**原位增量命令栈（`CommandHistory` + `applyEditCommand`）**，彻底解决带动态脚本、异步进场动画或 `<canvas>` 的网页 PPT 在 `Ctrl+Z` 撤销后正文退回空白态的问题，并补齐动态页面原位撤销 E2E 与 `CommandHistory` 单测。
- **2026-12-16**：建立“Vitest 单元/产物完整性校验（8 文件 39 条）+ 真实 Edge 浏览器全链路 E2E（[`tests/e2e/run-e2e.mjs`](tests/e2e/run-e2e.mjs) 10 场景）”自动化回归体系，并绑定至 `npm run build`（每次构建 `dist/index.html` 后自动执行 `npm run test:all`）；顺手修复 `inspectorView` 取消选中未重置父级按钮禁用及 `toast` 容器断连复用隐患。
- **2026-12-16**：修复顶栏上下页翻页、鼠标滚轮翻页、文档返回首页入口与已加载文档时拖拽文件遮罩卡死/导入编辑模式闭环（`slideNav` 单次键事件派发/原生按钮探测/轨道签名/`overflow: hidden` 内部滚动容器/连续翻页状态跟踪；`iframeBridge` 滚轮翻页桥接与内部文件拖放拦截转发；新增顶栏「返回」与品牌首页按钮、3 页分页示例页 `demoDeck.js` 及窗口级防卡死拖放处理）。
- **2026-12-16**：初始化 **HTML_Edit** 仓库并推送首个完整版本至 `origin/main`：包含零后端单文件 HTML 沙盒导入、双击改字、像素级鼠标拖拽与方向键微调、顶栏上下页通用翻页导航、右侧属性实时调节、50 步撤销重做栈、零污染导出及单文件打包产物 `dist/index.html`（Vitest 5 文件 23 条单测全绿）。

## 进行中·待办

- 暂无活跃待办项。

## 关键决策与口径

- **原位增量撤销/重做**：通过 `CommandHistory` 记录 `attr`/`html`/`move`/`insert`/`remove` 细粒度命令并原位修补 DOM，不重写 `body.innerHTML`，完整保留外部网页自带脚本状态、异步动画类名与 `<canvas>` 内容。
- **保留 `dist/index.html` 入库**：根目录 `index.html` 在 `file://` 协议直接双击时会自动重定向到 `./dist/index.html`，因此随源码一并追踪单文件打包产物（约 91 KB），确保跨机克隆后无需先构建即可直接离线双击打开使用。
- **非破坏性位置微调**：对 `position: static` 元素拖拽微调时写入 `position: relative` 与整数像素 `left/top`，不破坏周围文档流；导出前通过克隆树清理全部 `data-htmledit-*` 与 `htmledit-*` 标记。

## 机器与环境注意

- **本机（DESKTOP-L4J0D5N）**：Node `v24.16.0`、npm `11.13.0`；已安装 `node_modules`（含 `playwright-core`），复用本机 Edge 无头执行 `npm test`、`npm run test:e2e` 与 `npm run build` 全链门禁。
- **本机（Work-PC）**：Node `v24.15.0`、npm `11.12.1`；已配置 Git SSH 同步远端。
