# DeepSeek 提示词优化器（VS Code 扩展）

> 一键把**聊天输入框**中的内容用 DeepSeek 优化成高质量提示词，并**直接回填输入框**。全程**后台执行，不占用聊天对话框**。

<p align="center">
  <img src="https://img.shields.io/badge/VS%20Code-%5E1.85.0-blue" alt="VS Code"/>
  <img src="https://img.shields.io/badge/language-JavaScript-yellow" alt="JavaScript"/>
  <img src="https://img.shields.io/badge/dependencies-zero-brightgreen" alt="Zero Dependencies"/>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"/>
</p>

## ✨ 特性

| 特性 | 说明 |
| --- | --- |
| 🎯 **一键优化聊天输入框** | 在聊天输入框输入内容，点击输入框下方的 **✦ 优化** 按钮，自动读取 → 后台优化 → **直接回填输入框**，按 `Enter` 即可发送 |
| 🤖 **后台调用，不占用对话框** | 不注册任何聊天参与者（没有 `@deepseek`），后台通过 HTTPS JSON 调用 DeepSeek API（`/chat/completions`），对话框始终留给 Copilot |
| 📋 **自动复制 / 直接回填** | 优化结果直接替换输入框内容；个别版本无法自动写入时自动降级为复制到剪贴板 |
| 🧩 **优化选中文本** | 命令面板可优化当前选中的文本，结果自动复制并打开对话框 |
| 📦 **零依赖纯 JS** | 纯 JavaScript + Node 内置 `https` 模块，无需编译、无需 npm 依赖，拷贝即用 |

## 📦 安装方法（二选一）

### 方法 A：复制到扩展目录（最简单，无需 Node.js）

1. 把整个 `deepseek-prompt-optimizer` 文件夹复制到扩展目录：

   ```powershell
   Copy-Item -Recurse -Force "D:\C#\deepseek-prompt-optimizer" -Destination "$env:USERPROFILE\.vscode\extensions\deepseek-prompt-optimizer"
   ```

   即最终路径为：

   ```
   %USERPROFILE%\.vscode\extensions\deepseek-prompt-optimizer\
   ```

2. 重载窗口：`Ctrl+Shift+P` → **`Developer: Reload Window`**（或重启 VS Code）。

3. 验证：命令面板输入 `DeepSeek`，应能看到本插件的命令。

### 方法 B：打包成 VSIX 安装（需要 Node.js）

```bash
cd D:\C#\deepseek-prompt-optimizer
npx --yes @vscode/vsce package
```

然后扩展面板 → `...` → **Install from VSIX...** 选择生成的 `.vsix` 文件。

> 💡 **给 AI 助手 / Copilot 的安装指引**：本项目包含 [AGENTS.md](AGENTS.md)，任何 AI 编码助手访问本仓库时都会读取它，可直接按其中步骤帮你完成安装、配置与调试。

## 🔑 配置 DeepSeek API Key

插件本身不包含 API Key，需要你自行填写（DeepSeek 官方 Key 在 [platform.deepseek.com](https://platform.deepseek.com) 获取）。

- **方式一（推荐）**：打开 VS Code **设置**，搜索 `deepseekOptimizer.apiKey`，填入你的 Key。
- **方式二**：设置环境变量 `DEEPSEEK_API_KEY` 后重启 VS Code。

### 可配置项

| 设置项 | 默认值 | 说明 |
| --- | --- | --- |
| `deepseekOptimizer.apiKey` | 空 | DeepSeek API Key（留空时读取环境变量 `DEEPSEEK_API_KEY`） |
| `deepseekOptimizer.baseUrl` | `https://api.deepseek.com` | API 基础地址 |
| `deepseekOptimizer.model` | `deepseek-chat` | 使用的模型 |
| `deepseekOptimizer.timeoutMs` | `60000` | 请求超时（毫秒） |
| `deepseekOptimizer.optimizeSystemPrompt` | 内置提示词 | 优化用的系统指令，可自定义 |
| `deepseekOptimizer.autoOpenChat` | `true` | 优化选中文本后自动打开聊天对话框 |

## 🚀 使用指南

### 方式一：一键优化聊天输入框（推荐）

1. 打开聊天对话框（`Ctrl+Alt+I`），在输入框输入要优化的内容，例如：

   ```
   写一个 python 脚本读取 csv 并统计每列平均值
   ```

2. 点击输入框下方的 **✦ 优化** 按钮（或 `Ctrl+Shift+P` → `DeepSeek: 优化聊天输入框内容`）。

3. 插件后台调用 DeepSeek API（**不占用对话框**），片刻后输入框内容被替换为优化后的提示词：

   ```text
   请编写一个 Python 脚本，完成以下任务：
   1. 读取指定的 CSV 文件；
   2. 统计每一列的平均值；
   3. 输出每列名称及对应的平均值。
   要求：
   - 使用 pandas 库；
   - 处理文件不存在、列名为空等异常情况；
   - 输出格式清晰。
   ```

4. 按 `Enter` 直接发送给 Copilot。

### 方式二：优化选中文本

1. 选中要优化的文本（或直接运行命令后手动输入）。
2. `Ctrl+Shift+P` → `DeepSeek: 优化提示词（后台执行，自动复制）`。
3. 结果自动复制到剪贴板并自动打开对话框，`Ctrl+V` 粘贴发送即可。

## ⚙️ 工作原理

由于 VS Code **没有公开 API** 可直接读取/设置聊天输入框，插件采用"**模拟用户操作 + 剪贴板中转**"的方式：

```
读取：聚焦输入框(workbench.action.chat.focusInput) → 全选(selectAll) → 复制(copy) → 读剪贴板
写入：写剪贴板 → 聚焦输入框 → 全选 → 粘贴(paste)    ← 实现"替换"输入框内容
```

- 聊天输入框内部是标准 CodeEditor，标准编辑器命令对它生效；
- 全程 `try/finally` 保存并恢复用户原剪贴板，不破坏用户数据；
- 调用 DeepSeek 使用 Node 内置 `https` 模块 POST `/chat/completions`，零依赖。

## 🗂 项目结构

```
deepseek-prompt-optimizer/
├── package.json      # 插件清单（命令、配置、chat/input/status 按钮）
├── extension.js      # 插件主逻辑（API 调用、读写聊天输入框、命令）
├── README.md         # 本说明
├── AGENTS.md         # 给 AI 助手的安装/调试指引
└── .vscodeignore     # 打包忽略项
```

## ⚠️ 常见问题

- **输入框下方没有「✦ 优化」按钮** → 确认已重载窗口，且 VS Code 版本支持 `chat/input/status` 菜单；也可改用命令面板 `DeepSeek: 优化聊天输入框内容`。
- **点击「优化」提示输入框为空** → 先切换到聊天对话框并在输入框输入内容，再点击按钮。
- **优化后输入框内容没变** → 个别版本无法自动写入，插件会自动改为复制到剪贴板，手动 `Ctrl+V` 粘贴即可。
- **提示「未配置 DeepSeek API Key」** → 按「配置」章节填写 Key。
- **提示「DeepSeek API 错误 (401)」** → Key 错误或已失效，请检查。

## 📄 License

[MIT](LICENSE)
