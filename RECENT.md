# RECENT

> 跨机续接索引（≤12 条 FIFO，日期倒序）。

## 最近完成

- **2026-12-16**：建立“Vitest 单元/产物完整性校验（8 文件 39 条）+ 真实 Edge 浏览器全链路 E2E（[`tests/e2e/run-e2e.mjs`](tests/e2e/run-e2e.mjs) 10 场景）”自动化回归体系，并绑定至 `npm run build`（每次构建 `dist/index.html` 后自动执行 `npm run test:all`）；顺手修复 `inspectorView` 取消选中未重置父级按钮禁用及 `toast` 容器断连复用隐患。
- **2026-12-16**：修复顶栏上下页翻页、鼠标滚轮翻页、文档返回首页入口与已加载文档时拖拽文件遮罩卡死/导入编辑模式闭环（`slideNav` 单次键事件派发/原生按钮探测/轨道签名/`overflow: hidden` 内部滚动容器/连续翻页状态跟踪；`iframeBridge` 滚轮翻页桥接与内部文件拖放拦截转发；新增顶栏「返回」与品牌首页按钮、3 页分页示例页 `demoDeck.js` 及窗口级防卡死拖放处理）。
- **2026-12-16**：初始化 **HTML_Edit** 仓库并推送首个完整版本至 `origin/main`（`git@192.168.8.160:hui.pang/html_edit.git`）：包含零后端单文件 HTML 沙盒导入、双击改字、像素级鼠标拖拽与方向键微调、顶栏上下页通用翻页导航、右侧属性实时调节、50 步撤销重做栈、零污染导出及单文件打包产物 `dist/index.html`（Vitest 5 文件 23 条单测全绿）。

## 进行中·待办

- 暂无活跃待办项。

## 关键决策与口径

- **保留 `dist/index.html` 入库**：根目录 `index.html` 在 `file://` 协议直接双击时会自动重定向到 `./dist/index.html`，因此随源码一并追踪单文件打包产物（约 91 KB），确保跨机克隆后无需先构建即可直接离线双击打开使用。
- **非破坏性位置微调**：对 `position: static` 元素拖拽微调时写入 `position: relative` 与整数像素 `left/top`，不破坏周围文档流；导出前通过克隆树清理全部 `data-htmledit-*` 与 `htmledit-*` 标记。

## 机器与环境注意

- **本机（DESKTOP-L4J0D5N）**：Node `v24.16.0`、npm `11.13.0`；已安装 `node_modules`（含 `playwright-core`），复用本机 Edge 无头执行 `npm test`、`npm run test:e2e` 与 `npm run build` 全链门禁。
- **本机（ATECH202401068）**：Node `v24.15.0`、npm `11.12.1`；Git 已配置 `hui.pang` 与 SSH 访问 `git@192.168.8.160:hui.pang/html_edit.git`。
