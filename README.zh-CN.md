<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>每台服务器，每块屏幕，一个常驻守护的智能体。</strong><br>
  面向代码开发、服务器运维、桌面操控与 IT 自动化的智能体桌面工作区。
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
</p>

<p align="center">
  <a href="https://tryacestes.com">官方网站</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>下载最新版本</strong></a> ·
  <a href="#supported-runtimes">支持的运行时</a> ·
  <a href="#build-from-source">从源码构建</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Acestes Agent 修复失败测试套件的界面：内联差异、工具调用、已编辑文件卡片、实时速度与缓存统计以及用量仪表" width="960">
</p>

---

## 核心特性

- 持久化记忆、可检索的历史对话，以及面向桌面应用与网站的操作流程图谱
- 真实的 SSH/SFTP/串口终端（基于 [CloudTerm](https://github.com/BradPerbs/cloudterm)），搭配本地代码编辑、内联差异对比与一键撤销
- 通过 UI Automation 与视觉识别实现的原生桌面操控（Computer Use）
- 多智能体工作区与章鱼模式（Octopus Mode），可向多个专职智能体并行派发任务
- 基于 Tailscale 或局域网的设备集群（`run_on_device`），并内置支持 [Spaceyard](https://spaceyard.dev/) 云端沙盒与侧滑实时画面
- 定时任务（Cron、Webhook、主机离线触发器）、Telegram/Discord/Slack/Matrix 聊天渠道，以及按键说话的 Buddy 语音助手
- 兼容你已经在用的任意运行时（Claude Code、Codex、Cursor、Antigravity、本地模型等）

<table>
<tr>
<td width="50%" valign="top">

### 章鱼模式与多智能体主页

从主页或任意新标签页直接向不同专职智能体发送指令。每个任务都在各自的后台标签页中跨 SSH、远程桌面或整套设备集群运行，不打断当前工作。

<img src="./docs/screenshots/octopus.png" alt="Acestes 主页在章鱼模式下通过三个智能体并行执行 SSH、远程桌面与集群审计任务" width="100%">

</td>
<td width="50%" valign="top">

### 代码编辑、差异对比与实时终端

文件修改提供内联差异视图与一键撤销，命令直接在真实终端中执行，实时速率、缓存命中率与订阅额度用量直接呈现在窗口内。

<img src="./docs/screenshots/workspace.png" alt="Acestes 对话界面展示内联代码差异、已编辑 1 个文件卡片、实时速度、缓存统计与订阅额度仪表" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 原生桌面操控

通过 UI Automation 与编号覆盖层直接读取真实桌面应用，在事件查看器、管理控制台和传统 Windows 工具中精准点击与输入。

<img src="./docs/screenshots/computer-use.png" alt="Acestes 通过编号 UI Automation 覆盖层操作 Windows 事件查看器" width="100%">

</td>
<td width="50%" valign="top">

### 语音控制与桌面悬浮条

在屏幕任意位置按住快捷键即可语音下达指令。实时桌面悬浮条会跟踪进度、在执行变更前向你确认，并语音播报结果摘要。

<img src="./docs/screenshots/voice.png" alt="Acestes 桌面悬浮条在管理 Windows 服务时请求用户确认" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 设备集群（Fleet & Devices）

通过 Tailscale 或局域网连接你的其他电脑和 Windows 服务器。使用 `run_on_device` 将任务交接过去，并在镜像标签页中实时观看远程智能体操作。

<img src="./docs/screenshots/devices.png" alt="Acestes 设置中的设备页面，显示已通过 Tailscale 连接的集群主机" width="100%">

</td>
<td width="50%" valign="top">

### 随时随地通过聊天控制

通过 Telegram、Discord、Slack 或 Matrix 远程连接桌面智能体。在手机上即可审批命令、切换模型或推理强度，并查看运行状态。

<img src="./docs/screenshots/channels.png" alt="移动端 Acestes Telegram 机器人展示命令审批与 /status 控制按钮" width="100%">

</td>
</tr>
</table>

---

<p align="center">
  <a href="https://spaceyard.dev/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/spaceyard-dark.svg">
      <img src="docs/brand/spaceyard-light.svg" alt="Spaceyard" height="40">
    </picture>
  </a>
</p>

<p align="center">
  Acestes 内置支持 <a href="https://spaceyard.dev/"><strong>Spaceyard AI Sandboxes</strong></a>。<br>
  直接在对话中启动 Linux 或 Windows 云端桌面，让智能体在云端而不是你的本机上工作，并可随时观看实时画面或亲自接管。<br>
  <a href="https://spaceyard.dev/">spaceyard.dev</a>
</p>

---

## 内置安全护栏

- **自主权由你决定：** 可按智能体分别设置 **每一步操作**、**仅工作区** 或 **Yolo 模式**，并可直接封禁高危命令（如 `rm -rf`）。
- **透明审批：** 每个受限命令或文件修改都会停在审批卡片上，执行前完整展示具体命令或代码差异。
- **单向密钥保管：** API 密钥、密码和 SSH 私钥均加密存储在操作系统钥匙串中，仅在执行瞬间通过 `{{secret:name}}` 引用注入，绝不进入对话记录或日志。
- **智能体隔离：** 每个智能体拥有独立的记忆、资产清单、授权目录与 MCP 服务器，彼此无法越权访问工作区。

---

<a id="supported-runtimes"></a>

## 支持的运行时

Acestes 直接驱动你本机已安装并登录的各类编程智能体，在统一界面与统一审批流下保留它们的原生工具能力。支持同一运行时配置多账号，并实时展示 5 小时与每周额度用量。

| 运行时 | 提供商 / 来源 |
| --- | --- |
| **Claude Code** 与 **Claude Desktop** | Anthropic（使用你自己的账号） |
| **Codex** | OpenAI（使用你自己的账号） |
| **Cursor** | Cursor（使用你自己的账号） |
| **Antigravity** | Google AI 订阅（支持多账号） |
| **Muse Code** | Meta |
| **Grok** | xAI |
| **Kimi** | Moonshot |
| **Mistral Vibe** | Mistral |
| **Qwen Code** | 阿里巴巴 |
| **OpenCode** | 开源（任意已配置的提供商） |
| **Pi** | 极简智能体（任意已配置的提供商） |
| **本地模型** | LM Studio、Ollama、vLLM 或任意 OpenAI 兼容服务 |
| **OpenRouter / 自定义 API** | 任意 OpenAI 格式 API（配合你的密钥） |

---

<a id="download"></a>

## 下载

前往 [GitHub Releases 页面](https://github.com/BradPerbs/acestes-agent/releases/latest) 或 [tryacestes.com](https://tryacestes.com) 获取最新安装包。你只需提前安装并登录上方任意一个运行时，Acestes 会自动检测。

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
- **macOS：** 在应用程序文件夹中右键点击应用并选择 **打开**，或在终端执行：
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

推送 `v*` 标签后将通过 GitHub Actions 自动构建并发布全平台版本。后续规划请参阅 [ROADMAP.md](ROADMAP.md)。

---

## 关于名称

名称源自维吉尔《埃涅阿斯纪》中的 **Acestes**：那位始终守候、铭记一切并妥善照看你所托付之物的主人。

## 许可证

Acestes Agent 基于 CloudTerm 1.4.3 分支开发，延续其 fair-code 许可协议：源码公开可阅读，软件可免费使用与修改。详见 [LICENSE](LICENSE)。
