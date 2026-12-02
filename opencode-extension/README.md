# OpenCode IDE Chat

本仓库的聊天扩展，ID：`opencode-ide.opencode-ide-chat`，仅在本项目启动的 code-server 中激活。源码直接由主仓库管理；不是子模块，也不从原 Enhanced UI 仓库加载代码。

提供右侧 OpenCode、Sessions、Todo、Subagents、Modified Files 五标签，常驻新会话/Settings 按钮，以及每工作区 OpenCode 服务管理。

OpenCode 设置页提供模型、供应商、智能体、插件和配置 JSON 五个标签。配置范围默认选中全局，可切换到当前工作区。在供应商标签可删除所选范围中定义的供应商或模型。API Key 由 OpenCode 的凭据存储管理。配置 JSON 仅供查看和复制，会隐藏敏感字段。

从编辑器选区、当前文件或文件树使用 Ask About 命令时，文件引用会插入到聊天草稿最后记录的光标位置。

模型输出中选中的文字可通过右键 **Copy** 或 `Ctrl/Cmd+C` 复制；打开图片预览后可右键复制或保存图片。浏览器拒绝写入剪贴板时会显示提示。

- 配置与命令前缀：`opencode-ide-chat.*`。
- 源码：`src/core`（运行时与命令）、`src/panel`（React 聊天）、`src/sidebar`（侧栏/设置）、`src/bridge`（消息契约）。
- 构建：从主仓库运行 `npm run build`，生成 `artifacts/opencode-ide-chat.vsix`。
- 检查：此目录运行 `bun run check-types`、`bun run lint`、`bun run test`。
- 来源与版权：[ORIGIN.md](ORIGIN.md)、[LICENSE](LICENSE)。

完整安装说明见 [Install.md](../Install.md)，测试命令和已知限制见 [docs/testing.md](../docs/testing.md)。
