# GitHub Copilot 仓库指令

本仓库是一个 **VS Code 扩展**（DeepSeek 提示词优化器，纯 JavaScript 零依赖）。

当用户要求"安装 / 使用 / 调试"本插件时：

1. 先读取根目录的 **`AGENTS.md`**，按其中「帮助用户安装」章节操作（推荐复制到 `%USERPROFILE%\.vscode\extensions\deepseek-prompt-optimizer` 并 `Developer: Reload Window`）。
2. 安装后提醒用户配置 `deepseekOptimizer.apiKey`（或环境变量 `DEEPSEEK_API_KEY`）。
3. 修改代码后需重新复制到扩展目录并重载窗口才生效。
4. 保持项目"纯 JS、零依赖、无需编译"的约定，不要引入 npm 依赖或构建步骤。
