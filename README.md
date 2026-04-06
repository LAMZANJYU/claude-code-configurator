<p align="center">
  <strong>Claude Code Configurator</strong>
</p>

<p align="center">
  Claude Code 多供应商配置管理桌面工具 —— 一键切换 Anthropic、OpenAI、DeepSeek、Gemini、OpenRouter、Ollama、火山引擎、硅基流动等模型供应商，无需手动编辑配置文件。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-v2-blue" />
  <img src="https://img.shields.io/badge/React-19-61dafb" />
  <img src="https://img.shields.io/badge/Rust-backend-orange" />
  <img src="https://img.shields.io/badge/Python-sidecar-3776ab" />
</p>

---

## 工作原理

Claude Code 使用 Anthropic Messages API 协议通信。要接入非 Anthropic 供应商，需要做协议转换。本工具处理两种场景：

**直连模式**（Anthropic 兼容端点，如智谱 AI）：
```
Claude Code  →  供应商 API
```
直接修改 `~/.claude/settings.json` 中的 `ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_MODEL`。

**代理模式**（其他所有供应商）：
```
Claude Code  →  LiteLLM 代理  →  供应商 API
```
启动本地 Python 代理（FastAPI + litellm），实时翻译 Anthropic Messages API ↔ OpenAI/Gemini 协议，然后将 Claude Code 指向本地代理。

## 支持的供应商

| 供应商 | 协议 | 模式 |
|---|---|---|
| Anthropic（含兼容端点） | Anthropic API | 直连 |
| OpenAI | OpenAI API | 代理 |
| DeepSeek | OpenAI API | 代理 |
| Google Gemini | Gemini API | 代理 |
| OpenRouter | OpenAI API | 代理 |
| Ollama（本地模型） | Ollama API | 代理 |
| 火山引擎（豆包） | OpenAI API | 代理 |
| 硅基流动 | OpenAI API | 代理 |
| 自定义端点 | OpenAI API | 代理 |

## 功能特性

- 电路板 PCB 风格 UI，带动态数据流可视化
- 9 家供应商一键切换
- 配置文件自动读写（`~/.claude/settings.json`）
- LiteLLM 代理生命周期管理（自动启动/停止/健康检查）
- 配置方案保存与快速加载
- 流式响应完整支持（SSE）
- 工具调用（Tool Use）协议转换
- 热更新代理配置（无需重启）

## 快速开始

### 环境要求

- **Node.js** >= 18
- **Rust**（通过 [rustup](https://rustup.rs) 安装）
- **Python** >= 3.10
- **macOS**（主要支持平台；Linux/Windows 理论可用但未测试）

### 安装与运行

```bash
# 克隆项目
git clone https://github.com/user/claude-code-configurator.git
cd claude-code-configurator

# 安装前端依赖
npm install

# 安装 Python 依赖（代理 sidecar）
pip install litellm fastapi uvicorn pydantic

# 开发模式运行
npm run tauri dev
```

### 使用方法

1. 从供应商网格中**选择一个供应商**
2. **输入 API Key**，**选择模型**
3. 点击 **Apply** —— 应用会自动：
   - 停止正在运行的代理
   - 写入配置到 `~/.claude/settings.json`
   - 启动 LiteLLM 代理（如该供应商需要）
   - 健康检查确认代理就绪
4. **启动 Claude Code** —— 自动使用已配置的供应商

可以保存常用配置为**方案（Profile）**，方便快速切换。

## 项目结构

```
claude-code-configurator/
├── src/                          # React 前端
│   ├── components/
│   │   ├── flow/                 # SVG 数据流动画图
│   │   ├── layout/               # 应用外壳
│   │   ├── providers/            # 供应商选择 & 配置表单
│   │   └── dashboard/            # 状态面板
│   ├── data/providers.ts         # 供应商定义（9 家）
│   ├── types/                    # TypeScript 类型
│   └── lib/tauri-api.ts          # Tauri invoke 封装
├── src-tauri/                    # Rust 后端
│   └── src/
│       ├── commands/
│       │   ├── config.rs         # 读写 ~/.claude/settings.json
│       │   ├── sidecar.rs        # LiteLLM 进程生命周期管理
│       │   ├── providers.rs      # 应用供应商配置
│       │   ├── profiles.rs       # 保存/加载配置方案
│       │   └── system.rs         # 端口检测、健康检查
│       └── models/               # Serde 序列化类型
└── src-sidecar/
    └── translator.py             # Anthropic API 协议翻译器（FastAPI + litellm）
```

## 协议翻译器（Sidecar）

`src-sidecar/translator.py` 是一个轻量级 FastAPI 服务：

- 在 `/v1/messages` 接收 Anthropic Messages API 请求
- 转换为 litellm 格式（系统提示、工具调用、流式响应、图片）
- 以 Anthropic SSE 格式流式返回响应
- 通过 `/config` 端点支持热更新配置
- 在 `/v1/messages/count_tokens` 处理 token 计数
- 自动跳过 Claude 专有内容块（thinking、redacted_thinking）再转发给非 Anthropic 供应商

参考了 [1rgs/claude-code-proxy](https://github.com/1rgs/claude-code-proxy) 的架构设计。

## 技术栈

- **前端**：React 19、TypeScript、Tailwind CSS v4、shadcn/ui
- **桌面框架**：Tauri v2（Rust 后端）
- **协议代理**：Python、FastAPI、litellm、Pydantic
- **视觉主题**：电路板 PCB 风格，多层 SVG 动画

## 构建发布

```bash
npm run tauri build
```

产出物位于 `src-tauri/target/release/bundle/`：
- macOS → `.dmg`
- Linux → `.deb` / `.AppImage`
- Windows → `.msi`

## License

MIT
