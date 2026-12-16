# RECENT

> 跨机续接索引（≤12 条 FIFO，日期倒序）。

## 最近完成

- **2026-12-16**：初始化 **HTML_Edit** 仓库并推送首个完整版本至 `origin/main`（`git@192.168.8.160:hui.pang/html_edit.git`）：包含零后端单文件 HTML 沙盒导入、双击改字、像素级鼠标拖拽与方向键微调、顶栏上下页通用翻页导航、右侧属性实时调节、50 步撤销重做栈、零污染导出及单文件打包产物 `dist/index.html`（Vitest 5 文件 23 条单测全绿）。

## 进行中·待办

- 暂无活跃待办项。

## 关键决策与口径

- **保留 `dist/index.html` 入库**：根目录 `index.html` 在 `file://` 协议直接双击时会自动重定向到 `./dist/index.html`，因此随源码一并追踪单文件打包产物（约 91 KB），确保跨机克隆后无需先构建即可直接离线双击打开使用。
- **非破坏性位置微调**：对 `position: static` 元素拖拽微调时写入 `position: relative` 与整数像素 `left/top`，不破坏周围文档流；导出前通过克隆树清理全部 `data-htmledit-*` 与 `htmledit-*` 标记。

## 机器与环境注意

- **本机（ATECH202401068）**：Node `v24.15.0`、npm `11.12.1`；Git 已配置 `hui.pang` 与 SSH 访问 `git@192.168.8.160:hui.pang/html_edit.git`。
