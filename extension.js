'use strict';

/**
 * DeepSeek 提示词优化器（后台版）
 * --------------------------------------------
 * 交互方式（不占用聊天对话框）：
 *  1. 命令面板：DeepSeek: 优化提示词 —— 优化当前选中文本或手动输入的提示词。
 *  2. 后台通过 HTTPS JSON 调用 DeepSeek API（/chat/completions）自行完成优化，
 *     不经过 VS Code 聊天界面，不注册任何聊天参与者，不占用对话框。
 *  3. 收到返回结果后自动复制到剪贴板，并自动打开聊天对话框，直接 Ctrl+V 粘贴即可。
 *
 * 说明：本扩展为纯 JavaScript 编写，无需编译，无需安装任何 npm 依赖。
 */

const vscode = require('vscode');
const https = require('https');

const COMMAND_OPTIMIZE = 'deepseekOptimizer.optimizePrompt';
const COMMAND_OPTIMIZE_CHAT_INPUT = 'deepseekOptimizer.optimizeChatInput';
const COMMAND_COPY = 'deepseekOptimizer.copyResult';
const COMMAND_INSERT = 'deepseekOptimizer.insertResult';

const DEFAULT_SYSTEM_PROMPT = `你是一位专业的提示词（Prompt）优化专家。
你的任务是把用户给出的原始需求改写成一条高质量、结构清晰、可执行的提示词，用于发给 AI 编程助手（如 GitHub Copilot、DeepSeek 等）。
优化时请遵循以下原则：
1. 明确角色、目标、上下文、约束、输出格式。
2. 补充关键细节与上下文，使 AI 更容易理解意图。
3. 使用清晰的分段、编号或 Markdown 结构。
4. 保持语言与原始需求一致（用户用什么语言，你就用什么语言输出）。
5. 只输出优化后的提示词本身，不要输出任何解释、前言或评论。`;

/** 最近一次优化结果，供复制/插入命令使用 */
let lastResult = '';

/** 插件入口 */
function activate(context) {
	const subscriptions = context.subscriptions;

	// ---------- 1. 优化提示词主命令（命令面板调用，后台执行，不占用对话框） ----------
	subscriptions.push(vscode.commands.registerCommand(COMMAND_OPTIMIZE, async (...args) => {
		const prompt = await resolvePrompt(args);
		if (!prompt) {
			vscode.window.showWarningMessage('未找到要优化的提示词。请选中一段文本，或手动输入。');
			return;
		}
		await optimizeInBackground(prompt);
	}));

	// ---------- 1.1 优化聊天输入框内容（读取输入框 → 后台优化 → 直接写回输入框） ----------
	// 由聊天输入框下方的「优化」按钮或命令面板触发。
	subscriptions.push(vscode.commands.registerCommand(COMMAND_OPTIMIZE_CHAT_INPUT, async () => {
		await optimizeChatInputInPlace();
	}));

	// ---------- 2. 复制优化结果 ----------
	subscriptions.push(vscode.commands.registerCommand(COMMAND_COPY, async (text) => {
		const value = (typeof text === 'string' && text.trim()) ? text : lastResult;
		if (!value) {
			vscode.window.showWarningMessage('暂无可复制的内容。');
			return;
		}
		await vscode.env.clipboard.writeText(value);
		vscode.window.showInformationMessage('已复制优化后的提示词');
	}));

	// ---------- 3. 插入优化结果到当前编辑器 ----------
	subscriptions.push(vscode.commands.registerCommand(COMMAND_INSERT, async (text) => {
		const value = (typeof text === 'string' && text.trim()) ? text : lastResult;
		if (!value) {
			vscode.window.showWarningMessage('暂无可插入的内容。');
			return;
		}
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			vscode.window.showWarningMessage('没有打开的编辑器，无法插入。');
			return;
		}
		await editor.edit((editBuilder) => editBuilder.insert(editor.selection.active, value));
	}));
}

/** 从命令参数中解析出要优化的提示词，取不到则回退到选中文本 / 手动输入 */
async function resolvePrompt(args) {
	for (const arg of args) {
		if (typeof arg === 'string' && arg.trim()) {
			return arg.trim();
		}
		if (arg && typeof arg === 'object') {
			// ChatResponseActionHandlerContext.request.prompt
			if (arg.request && typeof arg.request.prompt === 'string' && arg.request.prompt.trim()) {
				return arg.request.prompt.trim();
			}
			if (typeof arg.prompt === 'string' && arg.prompt.trim()) {
				return arg.prompt.trim();
			}
		}
	}

	// 回退 1：当前选中文本
	const editor = vscode.window.activeTextEditor;
	if (editor && editor.selection && !editor.selection.isEmpty) {
		return editor.document.getText(editor.selection).trim();
	}

	// 回退 2：手动输入
	const input = await vscode.window.showInputBox({
		prompt: '输入要优化的提示词',
		placeHolder: '例如：帮我写一个登录功能',
		ignoreFocusOut: true
	});
	return (input || '').trim();
}

/**
 * 后台调用 DeepSeek 优化提示词（不占用聊天对话框）：
 *  1. 后台通过 HTTPS JSON 调用 API 完成优化；
 *  2. 收到结果后自动复制到剪贴板；
 *  3. 自动打开聊天对话框（可配置关闭），方便直接 Ctrl+V 粘贴。
 */
async function optimizeInBackground(prompt) {
	let optimized;
	try {
		optimized = await vscode.window.withProgress(
			{ location: vscode.ProgressLocation.Notification, title: 'DeepSeek 正在后台优化提示词…', cancellable: false },
			() => optimizePrompt(prompt)
		);
	} catch (err) {
		vscode.window.showErrorMessage('DeepSeek 优化失败：' + safeMessage(err));
		if (isApiKeyMissing(err)) {
			vscode.commands.executeCommand('workbench.action.openSettings', 'deepseekOptimizer.apiKey');
		}
		return;
	}

	lastResult = optimized;

	// 1) 自动复制到剪贴板
	await vscode.env.clipboard.writeText(optimized);

	// 2) 自动打开聊天对话框（可配置，默认开启）
	const cfg = vscode.workspace.getConfiguration('deepseekOptimizer');
	if (cfg.get('autoOpenChat', true)) {
		try {
			await vscode.commands.executeCommand('workbench.action.chat.open');
		} catch { /* 部分 VS Code 版本无此命令，忽略 */ }
	}

	// 3) 通知提示，用户直接在对话框 Ctrl+V 粘贴即可
	const detail = optimized.length > 300 ? optimized.slice(0, 300) + '…' : optimized;
	const action = await vscode.window.showInformationMessage('✅ 优化完成，已自动复制到剪贴板，请粘贴到对话框', {
		modal: false,
		detail
	}, '打开聊天对话框', '插入到编辑器');

	if (action === '打开聊天对话框') {
		try {
			await vscode.commands.executeCommand('workbench.action.chat.open');
		} catch { /* 忽略 */ }
	} else if (action === '插入到编辑器') {
		const editor = vscode.window.activeTextEditor;
		if (editor) {
			await editor.edit((editBuilder) => editBuilder.insert(editor.selection.active, optimized));
		} else {
			vscode.window.showWarningMessage('没有打开的编辑器，无法插入。');
		}
	}
}

/**
 * 读取聊天输入框的当前文本。
 * 聊天输入框本质是一个 CodeEditor，这里通过稳定命令实现读写：
 * 聚焦输入框 → 全选 → 复制 → 从剪贴板读回（随后恢复用户原剪贴板）。
 */
async function getChatInputText() {
	const savedClipboard = await vscode.env.clipboard.readText();
	try {
		await vscode.commands.executeCommand('workbench.action.chat.focusInput');
		await vscode.commands.executeCommand('editor.action.selectAll');
		await vscode.commands.executeCommand('editor.action.clipboardCopyAction');
		const text = await vscode.env.clipboard.readText();
		return (text || '').trim();
	} finally {
		await vscode.env.clipboard.writeText(savedClipboard);
	}
}

/** 把文本写入聊天输入框（替换原有内容），完成后恢复用户原剪贴板 */
async function setChatInputText(text) {
	const savedClipboard = await vscode.env.clipboard.readText();
	try {
		await vscode.env.clipboard.writeText(text);
		await vscode.commands.executeCommand('workbench.action.chat.focusInput');
		await vscode.commands.executeCommand('editor.action.selectAll');
		await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
	} finally {
		await vscode.env.clipboard.writeText(savedClipboard);
	}
}

/**
 * 一键优化聊天输入框内容：
 *  1. 读取输入框当前文本；
 *  2. 后台通过 HTTPS JSON 调用 DeepSeek API 优化（不占用对话框）；
 *  3. 优化结果直接替换回输入框，按 Enter 即可发送。
 */
async function optimizeChatInputInPlace() {
	// 1) 读取聊天输入框内容
	const prompt = await getChatInputText();
	if (!prompt) {
		vscode.window.showWarningMessage('聊天输入框为空。请先在对话框中输入要优化的内容，再点击「优化」。');
		return;
	}

	// 2) 后台调用 DeepSeek 优化
	let optimized;
	try {
		optimized = await vscode.window.withProgress(
			{ location: vscode.ProgressLocation.Notification, title: 'DeepSeek 正在后台优化提示词…', cancellable: false },
			() => optimizePrompt(prompt)
		);
	} catch (err) {
		vscode.window.showErrorMessage('DeepSeek 优化失败：' + safeMessage(err));
		if (isApiKeyMissing(err)) {
			vscode.commands.executeCommand('workbench.action.openSettings', 'deepseekOptimizer.apiKey');
		}
		return;
	}

	lastResult = optimized;

	// 3) 优化结果直接替换聊天输入框内容
	try {
		await setChatInputText(optimized);
	} catch (err) {
		// 写入失败时回退：自动复制到剪贴板，提示用户手动粘贴
		await vscode.env.clipboard.writeText(optimized);
		vscode.window.showInformationMessage('✅ 优化完成，已复制到剪贴板（无法自动写入输入框，请手动 Ctrl+V 粘贴）');
		return;
	}

	vscode.window.showInformationMessage('✅ 优化完成，结果已填入对话框，确认后按 Enter 发送');
}

/** 核心：读取配置并调用 DeepSeek API 优化提示词 */
async function optimizePrompt(prompt) {
	const cfg = vscode.workspace.getConfiguration('deepseekOptimizer');
	const apiKey = (cfg.get('apiKey') || process.env.DEEPSEEK_API_KEY || '').trim();
	if (!apiKey) {
		const err = new Error('未配置 DeepSeek API Key');
		err.code = 'NO_API_KEY';
		throw err;
	}

	const baseUrl = (cfg.get('baseUrl') || 'https://api.deepseek.com').trim();
	const model = (cfg.get('model') || 'deepseek-chat').trim();
	const systemPrompt = cfg.get('optimizeSystemPrompt') || DEFAULT_SYSTEM_PROMPT;
	const timeoutMs = cfg.get('timeoutMs') || 60000;

	const messages = [
		{ role: 'system', content: systemPrompt },
		{ role: 'user', content: prompt }
	];

	const content = await callDeepSeek({ apiKey, baseUrl, model, messages, timeoutMs });
	return (content || '').trim();
}

/**
 * 通过 Node 内置 https 模块调用 DeepSeek 的 /chat/completions 接口。
 * 无需任何第三方依赖。
 */
function callDeepSeek({ apiKey, baseUrl, model, messages, timeoutMs }) {
	return new Promise((resolve, reject) => {
		let endpoint;
		try {
			endpoint = new URL(baseUrl);
		} catch (e) {
			return reject(new Error('无效的 baseUrl：' + baseUrl));
		}

		const basePath = endpoint.pathname.endsWith('/')
			? endpoint.pathname.slice(0, -1)
			: endpoint.pathname;
		const path = basePath + '/chat/completions';

		const body = JSON.stringify({
			model,
			messages,
			temperature: 0.7,
			max_tokens: 2000,
			stream: false
		});

		const req = https.request({
			hostname: endpoint.hostname,
			port: endpoint.port || 443,
			path,
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Authorization': 'Bearer ' + apiKey,
				'Content-Length': Buffer.byteLength(body)
			},
			timeout: timeoutMs
		}, (res) => {
			let data = '';
			res.setEncoding('utf8');
			res.on('data', (chunk) => { data += chunk; });
			res.on('end', () => {
				if (res.statusCode >= 200 && res.statusCode < 300) {
					try {
						const json = JSON.parse(data);
						const content = json && json.choices && json.choices[0] &&
							json.choices[0].message && json.choices[0].message.content;
						if (typeof content === 'string') {
							resolve(content);
						} else {
							reject(new Error('DeepSeek 响应中没有内容：' + data.slice(0, 300)));
						}
					} catch (e) {
						reject(new Error('解析 DeepSeek 响应失败：' + e.message));
					}
				} else {
					reject(new Error('DeepSeek API 错误 (' + res.statusCode + ')：' + data.slice(0, 500)));
				}
			});
		});

		req.on('error', (e) => reject(e));
		req.on('timeout', () => {
			req.destroy(new Error('DeepSeek 请求超时'));
		});
		req.write(body);
		req.end();
	});
}

/** 判断是否为“未配置 API Key”错误 */
function isApiKeyMissing(err) {
	return err && err.code === 'NO_API_KEY';
}

/** 安全地取错误消息 */
function safeMessage(err) {
	if (!err) {
		return '未知错误';
	}
	if (err && err.message) {
		return err.message;
	}
	return String(err);
}

function deactivate() { }

module.exports = { activate, deactivate };
