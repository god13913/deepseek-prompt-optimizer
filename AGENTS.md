# AGENTS.md — 给 AI 编码助手的项目指引

> 你是 AI 编码助手（GitHub Copilot / Claude Code / Codex / Cursor 等）。用户可能请你帮忙安装、配置或调试本 VS Code 扩展。请按本文件操作。

## 这是什么

**DeepSeek 提示词优化器**：一个 VS Code 扩展，把聊天输入框中的内容用 DeepSeek API 优化成高质量提示词后直接回填输入框。**纯 JavaScript、零 npm 依赖、无需编译**，不注册聊天参与者、不占用聊天对话框。

## 帮助用户安装（最重要的任务）

### 方式 A：复制到扩展目录（推荐，无需 Node.js）

```powershell
$dest = Join-Path $env:USERPROFILE '.vscode\extensions\deepseek-prompt-optimizer'
if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
Copy-Item -Recurse -Force "<本项目绝对路径>" -Destination $dest
```

- 本项目绝对路径通常是 `D:\C#\deepseek-prompt-optimizer`。
- 复制后执行 `code --list-extensions | Select-String deepseek-prompt-optimizer` 验证，应输出 `local.deepseek-prompt-optimizer`。
- 然后让用户重载窗口：`Ctrl+Shift+P` → `Developer: Reload Window`（或重启 VS Code）。**必须重载，否则不生效。**

### 方式 B：打包 VSIX（需要 Node.js）

```powershell
cd <本项目绝对路径>
npx --yes @vscode/vsce package
```

生成 `.vsix` 后，让用户：扩展面板 → `...` → `Install from VSIX...` 选择该文件。

### 安装后必须配置 API Key（否则报"未配置"）

1. 打开 VS Code 设置，搜索 `deepseekOptimizer.apiKey`，填入 DeepSeek Key（https://platform.deepseek.com 获取）。
2. 或设置环境变量 `DEEPSEEK_API_KEY` 后重启 VS Code。

## 关键文件

| 文件 | 作用 |
| --- | --- |
| `extension.js` | 插件主逻辑：DeepSeek API 调用、读写聊天输入框、命令注册 |
| `package.json` | 插件清单：命令、配置项、`chat/input/status` 按钮菜单 |
| `README.md` | 面向用户的完整文档 |
| `.vscodeignore` | VSIX 打包忽略项 |

## 常用调试步骤

- **改了代码不生效** → 重新执行方式 A 的复制命令，然后 `Developer: Reload Window`。
- **JS 语法报错** → 直接读取 `extension.js` 检查；项目无依赖，无需 `npm install`。
- **按钮不显示** → 检查 `package.json` 的 `contributes.menus` 里是否有 `chat/input/status`，以及是否已重载窗口。
- **读写聊天输入框** → 插件依赖稳定编辑器命令 `workbench.action.chat.focusInput`、`editor.action.selectAll`、`editor.action.clipboardCopyAction/PasteAction`（聊天输入框是 CodeEditor，这些命令对其生效）。

## 注意事项

- 纯 CommonJS，入口 `./extension.js`，`main` 字段在 `package.json`。
- 不要添加 npm 依赖、不要改为 TypeScript 编译——保持"拷贝即用"是核心卖点。
- 不要注册 `chatParticipants`（用户明确要求不占用聊天对话框）。
- 修改 `package.json` 后必须重载窗口并验证 `code --list-extensions`。
