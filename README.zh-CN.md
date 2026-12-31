<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>每台服务器，每块屏幕，一个常驻守护的智能体。</strong><br>
  面向代码开发、服务器运维、多机器人协作、桌面操控与 IT 自动化的智能体桌面工作区。
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.pt.md">Português</a>
</p>

<p align="center">
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><img src="https://img.shields.io/github/v/release/BradPerbs/acestes-agent?style=for-the-badge&label=release&labelColor=0a0a0a&color=7C3AED&logo=github" alt="最新版本"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/stargazers"><img src="https://img.shields.io/github/stars/BradPerbs/acestes-agent?style=for-the-badge&labelColor=0a0a0a&color=27272a&logo=github" alt="GitHub Stars"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/releases"><img src="https://img.shields.io/github/downloads/BradPerbs/acestes-agent/total?style=for-the-badge&labelColor=0a0a0a&color=27272a" alt="总下载量"></a>
  <a href="#download"><img src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Windows、macOS 与 Linux"></a>
  <a href="https://tryacestes.com"><img src="https://img.shields.io/badge/Website-tryacestes.com-7C3AED?style=for-the-badge&labelColor=0a0a0a" alt="tryacestes.com"></a>
  <a href="https://cloud.tryacestes.com"><img src="https://img.shields.io/badge/Cloud-cloud.tryacestes.com-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Acestes Cloud"></a>
</p>

<p align="center">
  <a href="https://tryacestes.com">官方网站</a> ·
  <a href="https://cloud.tryacestes.com">Acestes Cloud</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>下载最新版本</strong></a> ·
  <a href="#supported-runtimes">支持的运行时</a> ·
  <a href="#build-from-source">从源码构建</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Acestes Agent 3.5 无边框磨砂深色工作区：内联代码差异、工具调用、已编辑文件卡片、实时速率与缓存统计以及 5 小时用量仪表" width="960">
</p>

---

## 桌面端与云端

- **Acestes 桌面端（免费，Fair-Code）：** 在 Windows、macOS 与 Linux 本地运行，直接接入你已有的 AI 订阅、API 密钥或本地模型，完整操作本地文件、终端、桌面应用与多台设备。
- **Acestes Cloud（[cloud.tryacestes.com](https://cloud.tryacestes.com)）：** 在浏览器中运行同款工作区，内置持久化 Spaceyard 云端桌面、前沿模型与 24/7 聊天机器人；桌面端登录后可同步模型、自定义 API 连接与额度用量。

---

## 核心特性

- **多机器人群聊：** 把多个专职智能体放进同一个房间，支持 `@agent` 与 `@everyone` 提及、引用回复、机器人间任务交接，以及无关成员自动保持静默。
- **共享任务看板与计划编排：** 在 `排队中`、`运行中`、`需你确认`、`已完成` 之间追踪后台任务；支持依赖串联（`create_plan`），前置完成后自动启动下游步骤，支持定时延迟任务与一键审批。
- **章鱼模式与并行工作区：** 在主页即可向不同专职智能体连续派发任务，各自在后台标签页运行；支持对话分支、任务委派与多主机 `fan_out` 批量巡检。
- **代码编辑、内联应用预览与项目侧栏：** 内联差异视图与一键撤销/检查点，聊天内联或分屏停靠实时预览本地开发服务（`localhost`、`*.local` 与 Spaceyard 端口），并在项目侧栏实时查看 Git 改动与待办清单。
- **真实终端与完整资产库：** 基于 [CloudTerm](https://github.com/BradPerbs/cloudterm) 提供 SSH、SFTP、Telnet 与串口会话，支持跳板机、端口转发隧道、代理、PuTTY/MobaXterm 导入、加密保险库、Windows Hello 锁屏、可复用运维手册与智能体文件库（`{{file:name}}`）。
- **持久化记忆与流程图谱：** 基于本地 ONNX MiniLM 向量索引的长期记忆、可检索的历史对话，以及针对桌面应用与网站的自进化操作流程图谱。
- **原生桌面操控与浏览器自动化：** 通过 Windows UI Automation、macOS 辅助功能与编号视觉覆盖层操控真实桌面应用，并配合 Playwright 浏览器自动化与桌面验证码辅助处理。
- **Buddy 语音与屏幕实时标注：** 在屏幕任意位置按住 `Ctrl+Alt`（Windows）或 `Ctrl+S` 语音发号施令，顶部桌面灵动槽实时汇报进度，支持本地语音识别/全双工对话（Whisper、Parakeet、PersonaPlex）、语音播报与屏幕指点/高亮/圈选/箭头标注。
- **188+ 精选连接器与官方 MCP 注册表：** 一键接入 Gmail、Slack、Notion、Linear、GitHub、Stripe、Supabase、Cloudflare、Grafana、Postgres、Docker 等服务，支持实时搜索官方 MCP 注册表并在脱敏环境中安全运行。
- **内联图表与实时指标监控：** 对话中直接渲染 10 种图表（柱状图、折线图、面积图、仪表盘、统计卡、环形图、矩形树图、热力图、可用率条、时间线），并支持 `watch_metric` 实时流式绘制延迟、负载或日志速率。
- **多设备集群（`run_on_device`）：** 通过 Tailscale 或局域网连接你的其他电脑与 Windows 服务器，派发远程任务（远端无模型时自动借用主机模型），并在镜像标签页中实时观看执行过程。
- **定时任务、聊天渠道、钩子与故障自愈：** 支持 Cron、周期、Webhook 与主机离线触发任务，支持 Telegram、Discord、Slack、Matrix 手机端控制与审批，支持工具前后生命周期钩子，以及可选后台看门狗在崩溃或卡死后自动重启并安全恢复中断的对话轮次。
- **兼容你已在用的任意运行时：** Claude Code、Claude Desktop、Codex、Cursor、Antigravity、Muse Code、Grok、Kimi、Mistral Vibe、Qwen Code、OpenCode、Pi、ACP 智能体、本地模型、OpenRouter 或 Acestes Cloud。

<table>
<tr>
<td width="50%" valign="top">

### 多机器人群聊

把专职智能体放进同一个群聊房间。用 `@agent` 或 `@everyone` 点名、引用任意消息回复，让不同机器人接力完成排查、修复与验证。

<img src="./docs/screenshots/group-chats.png" alt="Acestes 多机器人群聊展示 Release squad 通过 @ 提及、引用回复与任务交接协同排障" width="100%">

</td>
<td width="50%" valign="top">

### 共享任务看板与计划

排队执行后台任务，串联多步骤依赖，安排延迟或循环例行任务，仅在需要确认时一键介入审批。

<img src="./docs/screenshots/tasks-board.png" alt="Acestes 任务看板展示 Queued、Running、Needs you 与 Done 四列及底部一键审批栏" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 章鱼模式与多智能体主页

从主页或任意新标签页向不同专职智能体派发指令。每个任务都在后台标签页跨 SSH、远程桌面或整套设备集群并行执行，不打断当前工作。

<img src="./docs/screenshots/octopus.png" alt="Acestes 主页在章鱼模式下通过三个智能体并行执行 SSH、远程桌面与集群审计任务" width="100%">

</td>
<td width="50%" valign="top">

### 188+ 连接器与 MCP 注册表

几秒内接入 Gmail、Slack、Notion、Linear、GitHub、Cloudflare、Grafana、Supabase 等常用工具，或实时搜索官方 MCP 注册表并自动注入加密凭据。

<img src="./docs/screenshots/connectors.png" alt="Acestes 连接器目录展示生产力、开发、数据与运维工具的一键 MCP 集成" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 原生桌面操控

通过 UI Automation 与编号覆盖层直接读取真实桌面应用，在事件查看器、管理控制台和传统 Windows 工具中精准点击与输入。

<img src="./docs/screenshots/computer-use.png" alt="Acestes 通过编号 UI Automation 覆盖层操作 Windows 事件查看器" width="100%">

</td>
<td width="50%" valign="top">

### Buddy 语音与桌面灵动槽

按住快捷键即可在屏幕任意位置语音发指令。桌面顶部灵动槽实时追踪进度、改动前询问确认、绘制屏幕标注并语音播报总结。

<img src="./docs/screenshots/voice.png" alt="Acestes 桌面灵动槽在管理 Windows 服务时请求确认" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 多设备集群与管理

通过 Tailscale 或局域网连接你的其他电脑和 Windows 服务器。用 `run_on_device` 移交任务，并在本地镜像标签页实时观看远程智能体操作。

<img src="./docs/screenshots/devices.png" alt="Acestes 设置中的 Devices 页面展示已连接的 Tailscale 集群设备（3.5.7）" width="100%">

</td>
<td width="50%" valign="top">

### 随时随地发消息

通过 Telegram、Discord、Slack 或 Matrix 联系你的桌面智能体（云端另支持 Teams、WhatsApp、Google Chat 与 Webhook），在手机上直接审批命令并查看状态。

<img src="./docs/screenshots/channels.png" alt="Acestes 聊天渠道面板展示 Telegram、Slack、Discord、Matrix 及一键审批流程" width="100%">

</td>
</tr>
</table>

---

## 支持的沙盒与代码执行

除了内置可选的**本地加固 Docker 容器沙盒**（只读根文件系统、移除 Linux 特权、可选断网隔离与授权目录挂载）外，Acestes 还原生集成了以下四类沙盒执行引擎：

<table>
<tr>
<td width="50%" align="center" valign="top">
  <a href="https://spaceyard.dev/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/spaceyard-dark.svg">
      <img src="docs/brand/spaceyard-light.svg" alt="Spaceyard" height="32">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://spaceyard.dev/">Spaceyard</a></strong><br>
  Linux 与 Windows 云端桌面，支持侧滑实时画面、原生文件工具与 HTTPS 端口预览。<br>
  <a href="https://spaceyard.dev/">spaceyard.dev</a>
</td>
<td width="50%" align="center" valign="top">
  <a href="https://microsandbox.dev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/microsandbox-dark.svg">
      <img src="docs/brand/microsandbox-light.svg" alt="Microsandbox" height="30">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://microsandbox.dev">Microsandbox</a></strong><br>
  通过统一引擎接入硬件隔离的本地 microVM 与 Microsandbox Cloud 虚拟机，安全执行命令与代码。<br>
  <a href="https://microsandbox.dev">microsandbox.dev</a>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="https://www.judge0.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/judge0-dark.svg">
      <img src="docs/brand/judge0-light.svg" alt="Judge0" height="28">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://www.judge0.com">Judge0</a></strong><br>
  自带密钥，通过自托管 Judge0 CE/Extra 或 RapidAPI 在 60+ 种编程语言中沙盒运行代码。<br>
  <a href="https://www.judge0.com">judge0.com</a>
</td>
<td width="50%" align="center" valign="top">
  <a href="https://wasmer.io/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/wasmer-dark.svg">
      <img src="docs/brand/wasmer-light.svg" alt="Wasmer" height="28">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://wasmer.io/">Wasmer</a></strong><br>
  免配置的便携式 WebAssembly/WASIX 沙盒，支持通过内置 SDK 或本地 CLI 组合运行 Python、EdgeJS、PHP 与 Bash。<br>
  <a href="https://wasmer.io/">wasmer.io</a>
</td>
</tr>
</table>

---

## 内置安全护栏

- **自主权由你掌控：** 为每个智能体、后台任务或定时任务单独选择 **每次询问**、**仅工作区内** 或 **Yolo 模式**，并可直接封禁 `rm -rf` 等危险命令。
- **透明审批卡片：** 所有受控命令、文件修改或服务器操作执行前都会弹出审批卡片，清晰展示完整命令、目标主机或内联差异。
- **单向加密密钥：** API 密钥、密码和 SSH 私钥加密存放在操作系统钥匙串中，执行时以 `{{secret:name}}` 占位符注入，绝不会以明文进入对话记录、标题或日志。
- **智能体隔离与生命周期钩子：** 每个智能体拥有独立的记忆、资产库、授权目录和脱敏 MCP 环境，并可跨所有运行时挂载工具前后与任务起止钩子。

---

<a id="supported-runtimes"></a>

## 支持的运行时

Acestes 直接驱动你电脑上已经安装并登录的编码智能体，将它们的原生工具统一到同一套界面与审批流程之下。每个运行时都支持多账号切换，并在输入框顶部与用量页面实时展示 5 小时与每周额度。

| 运行时 | 提供商 / 来源 |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acestes-dark.png"><img src="docs/logos/acestes.png" alt="Acestes Cloud" width="18" height="18"></picture>&nbsp;&nbsp;**Acestes Cloud** | 托管前沿模型与同步的 BYOK 自定义 API 连接 |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/claude-dark.svg"><img src="docs/logos/claude.svg" alt="Claude" width="18" height="18"></picture>&nbsp;&nbsp;**Claude Code** 与 **Claude Desktop** | Anthropic（自有账号，支持多账号） |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openai-dark.svg"><img src="docs/logos/openai.svg" alt="OpenAI Codex" width="18" height="18"></picture>&nbsp;&nbsp;**Codex** | OpenAI（自有账号，支持多账号） |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/cursor-dark.svg"><img src="docs/logos/cursor.svg" alt="Cursor" width="18" height="18"></picture>&nbsp;&nbsp;**Cursor** | Cursor（自有账号） |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/antigravity-dark.svg"><img src="docs/logos/antigravity.svg" alt="Antigravity" width="18" height="18"></picture>&nbsp;&nbsp;**Antigravity** | Google AI 订阅（支持多账号） |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/meta-dark.svg"><img src="docs/logos/meta.svg" alt="Meta Muse Code" width="18" height="18"></picture>&nbsp;&nbsp;**Muse Code** | Meta |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/grok-dark.svg"><img src="docs/logos/grok.svg" alt="Grok" width="18" height="18"></picture>&nbsp;&nbsp;**Grok** | xAI |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/kimi-dark.svg"><img src="docs/logos/kimi.svg" alt="Kimi" width="18" height="18"></picture>&nbsp;&nbsp;**Kimi** | Moonshot |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/mistral-dark.svg"><img src="docs/logos/mistral.svg" alt="Mistral Vibe" width="18" height="18"></picture>&nbsp;&nbsp;**Mistral Vibe** | Mistral |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/qwen-dark.svg"><img src="docs/logos/qwen.svg" alt="Qwen Code" width="18" height="18"></picture>&nbsp;&nbsp;**Qwen Code** | Alibaba |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/opencode-dark.svg"><img src="docs/logos/opencode.svg" alt="OpenCode" width="18" height="18"></picture>&nbsp;&nbsp;**OpenCode** | 开源（任意已配置的模型提供商） |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/pi-dark.svg"><img src="docs/logos/pi.svg" alt="Pi" width="18" height="18"></picture>&nbsp;&nbsp;**Pi** | 轻量智能体（任意已配置的模型提供商） |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acp-dark.svg"><img src="docs/logos/acp.svg" alt="Agent Client Protocol" width="18" height="18"></picture>&nbsp;&nbsp;**ACP 智能体** | 任意兼容 Agent Client Protocol 的命令行智能体 |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/ollama-dark.svg"><img src="docs/logos/ollama.svg" alt="Ollama 与本地模型" width="18" height="18"></picture>&nbsp;&nbsp;**本地模型** | LM Studio、Ollama、vLLM 或任意 OpenAI 兼容服务 |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openrouter-dark.svg"><img src="docs/logos/openrouter.svg" alt="OpenRouter 与自定义 API" width="18" height="18"></picture>&nbsp;&nbsp;**OpenAI / OpenRouter / 自定义 API** | 直连 API 密钥或任意 OpenAI 风格接口 |

---

<a id="download"></a>

## 下载

前往 [GitHub Releases 页面](https://github.com/BradPerbs/acestes-agent/releases/latest) 或 [tryacestes.com](https://tryacestes.com) 获取最新安装包。只需已安装并登录上述任一运行时（或登录 Acestes Cloud / 配置 API），Acestes 会自动检测。

| 平台 | 文件 |
| --- | --- |
| Windows（安装版，支持自动更新） | `AcestesAgent-Setup-x64.exe` |
| Windows（便携版） | `AcestesAgent-x64.exe` |
| macOS（Apple Silicon） | `AcestesAgent-arm64.dmg` |
| macOS（Intel） | `AcestesAgent-x64.dmg` |
| Linux | `AcestesAgent-x86_64.AppImage` |

<details>
<summary>首次启动说明（未签名构建）</summary>

- **Windows：** 首次启动时 SmartScreen 会弹出提示，点击 **更多信息**，再点击 **仍要运行**。
- **macOS：** 在“应用程序”中右键点击应用并选择 **打开**，或在终端运行：
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Acestes Agent.app"
  ```
- **Linux：** 为 AppImage 赋予可执行权限后运行：
  ```bash
  chmod +x AcestesAgent-x86_64.AppImage
  ./AcestesAgent-x86_64.AppImage
  ```

</details>

---

<a id="build-from-source"></a>

## 从源码构建

需要 **Node.js 22+**。

```bash
npm install
npm run dev
```

各平台打包脚本：

```bash
npm run build        # Windows（NSIS 安装包 + 便携版）
npm run build:mac    # macOS（DMG + ZIP）
npm run build:linux  # Linux（AppImage）
```

推送 `v*` 标签将通过 GitHub Actions 自动构建并发布全平台产物。架构说明与后续规划见 [ROADMAP.md](ROADMAP.md)。

---

## 关于名字

灵感来自维吉尔《埃涅阿斯纪》中的 **Acestes**：那位留下守望、铭记过往并悉心保管所托之物的东道主。

## 许可证

Acestes Agent 基于 CloudTerm 1.4.3 分支演进并延续其 Fair-Code 许可：源码开放可阅，软件可免费使用与修改。详见 [LICENSE](LICENSE)。
