# OpenCode IDE Chat provenance

This directory is ordinary source owned by https://github.com/zhangmeishan/opencode-ide.
It is not a Git submodule and has no remote pointing at the standalone extension.

The initial source was derived from https://github.com/zhangmeishan/opencode-enhanced-ui
at commit `7041ad3f075e20a0cedd3f7c656e047035e94980` (version 0.2.7).
The original MIT license and attribution are retained in LICENSE.

The five-tab OpenCode settings UI was adapted from the standalone extension's
`src/core/open-code-settings.ts` at `d146c41ae824e25d231482b0a35f8c4803631806`.

Standalone extension: `meishan.opencode-enhanced-ui`, namespace `opencode-ui.*`.
IDE extension: `opencode-ide.opencode-ide-chat`, namespace `opencode-ide-chat.*`.
Development, packaging and releases are independent. Do not publish this directory
to the standalone extension's repository or extension identity.
