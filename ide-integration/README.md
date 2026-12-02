# OpenCode IDE Workbench

提供单编辑区、Projects 导航、按需结果预览和布局恢复。仅依赖同一仓库的 OpenCode IDE Chat（`opencode-ide.opencode-ide-chat`）；不依赖独立项目 OpenCode Enhanced UI。

专属启动器开启 `opencode-ide.initializeLayout`，每个工作区首次激活时初始化布局。之后使用 VS Code 自身的布局持久化；通过命令 `OpenCode IDE: Restore Default Layout` 手动恢复。

在文件树右键选择 `OpenCode IDE: Preview in FilePreview`，或通过右侧 FilePreview 添加多个文件。文本、图片、Markdown、静态 HTML 和 PDF 均在右侧，可切换标签或同时预览。Markdown 显示排版后的文档，HTML 显示沙箱中的页面。PDF 使用 LaTeX Workshop 的只读查看器，支持书签、双向 SyncTeX 和保留阅读位置的刷新。

重新打开项目后，FilePreview 会恢复该工作区上次打开的文件标签、顺序和当前选项，并跳过已删除的文件。
