---
title: "如何在桌面端与 Telegram 上部署开源 Grok 机器人"
seoTitle: "如何在桌面端与 Telegram 部署开源 Grok 机器人 | Acestes"
description: "五分钟配置一款免费开源的 Grok 机器人，通过 Telegram 或 Discord 远程指挥它操作本地应用、SSH 服务器和浏览器。"
pubDate: 2026-12-28
updatedDate: 2026-12-30
category: "guides"
tags:
  - "Grok 机器人"
  - "Telegram"
  - "桌面智能体"
  - "开源"
author: "Acestes 团队"
authorRole: "工程研发"
featured: true
coverImage: "/blog/open-source-grok-bot-desktop-guide.jpg"
ogImage: "/blog/open-source-grok-bot-desktop-guide.jpg"
coverAlt: "阳极氧化黑色桌面主机与发光紫色磨砂球体通过光弧连接，象征桌面端与 Telegram 联动的开源 Grok 机器人"
keywords:
  - "开源 Grok 机器人"
  - "Grok Telegram 机器人"
  - "桌面 AI 智能体"
  - "自托管 Grok 机器人"
  - "Acestes Grok 配置指南"
tldr:
  - "Acestes 桌面端采用 Fair-code 协议永久免费，可在同一工作区运行 Grok、Claude、Codex、Gemini 与本地模型。"
  - "绑定 Telegram、Discord、Slack 或 Matrix 后，出门在外也能用手机直接给机器人派发服务器与桌面任务。"
  - "所有 API 密钥加密保存在本地钥匙串中，绝不写入提示词、终端历史或聊天记录。"
  - "按机器人独立设置审批权限：只读排查、写操作前确认，或在授权范围内全自动执行。"
faq:
  - q: "使用 Acestes 运行 Grok 机器人需要付费订阅吗？"
    a: "不需要。Acestes 桌面端在 Windows、macOS 和 Linux 上永久免费，直接使用你自己的 Grok Build 账号、xAI API 密钥或 OpenRouter 密钥即可。"
  - q: "电脑合盖休眠时 Grok 机器人还能继续在线吗？"
    a: "如果你需要 7x24 小时全天候在线而不依赖本地开机，可以将同一个机器人运行在 Acestes Cloud 云端版，自带专属云电脑并保持 Telegram 随时响应。"
  - q: "后续可以把 Grok 机器人随时切换成 Claude 或 Gemini 吗？"
    a: "可以。Acestes 将机器人角色与底层模型完全解耦，你可以在任意对话或定时任务中随时切换模型。"
relatedSlugs:
  - "securing-autonomous-ai-agents-real-machines"
  - "mcp-connectors-ai-agent-integrations"
  - "desktop-vs-cloud-ai-agents-choosing-runtime"
---

大多数网页聊天机器人只能输出文字。遇到线上报错时，你还得复制日志、粘贴命令、切回终端自己执行，再把结果贴回对话框。在 [Acestes 桌面端](/zh/desktop) 中运行开源 Grok 机器人可以彻底省去来回复制粘贴：机器人可以直接在终端执行排查、编辑你授权目录下的代码、打开真实浏览器，还能在你离开电脑时通过 Telegram 汇报结果。

这篇指南会带你完成安装 Acestes、接入 Grok、绑定 Telegram 机器人以及配置安全审批边界的全流程。

## 为什么把 Grok 放进桌面智能体，而不是网页标签页

浏览器聊天窗口与你的真实工作环境完全隔离，它既无法通过 SSH 检查崩溃的 systemd 服务，也看不到服务器磁盘告警，更无法操作本地桌面软件。

当 Grok 运行在 Acestes 中时，它获得了一套结构化、可审计的工具能力：

- **本地工作区工具**：仅在你明确授权的目录内读取、搜索和修改文件。
- **SSH 与 RDP 会话**：使用加密钥匙串中已保存的主机凭据，安全连接 Linux 和 Windows 服务器。
- **桌面操控能力**：读取系统原生控件树，直接操作 Windows、macOS 或 Linux 桌面应用。
- **精选 MCP 连接器**：开箱对接 GitHub、Linear、Slack、Postgres、Supabase、Grafana 等 180 多个工具。
- **持久记忆与定时任务**：跨会话记住你的代码仓结构与服务器清单，按计划自动执行例行检查。

## 第一步：安装 Acestes 桌面端

前往 [Acestes 桌面端页面](/zh/desktop) 下载对应系统的原生安装包：

- **Windows**：`AcestesAgent-Setup-x64.exe`（安装版）或 `AcestesAgent-x64.exe`（便携版）
- **macOS**：`AcestesAgent-arm64.dmg`（Apple 芯片）或 `AcestesAgent-x64.dmg`（Intel 芯片）
- **Linux**：`AcestesAgent-x86_64.AppImage`

安装完成后直接进入本地工作区，无需强制注册云账号，全部操作均在你的电脑上完成。

## 第二步：接入你的 Grok 模型来源

打开 **设置 > 模型**，按你已有的方式选择一种接入路径：

1. **Grok Build / xAI API 密钥**：粘贴一次密钥即可。Acestes 会将其加密存入操作系统钥匙串，不会落盘到明文配置文件。
2. **OpenRouter**：如果你已经通过 OpenRouter 统一管理多个前沿模型，直接从实时模型列表中选中 Grok 即可。
3. **多模型混搭**：让 Grok 担任主力响应机器人，同时在同一个工作区为其他专职机器人配置 Claude、Codex、Gemini 或本地 Ollama 模型。

### 为机器人挑选合适的审批模式

在开放文件或服务器权限前，先按风险级别设定默认权限模式：

| 权限模式 | 机器人可自动执行的操作 | 适用场景 |
| --- | --- | --- |
| `read-only` | 仅读取文件、查看日志与指标 | 线上故障排查与代码审计 |
| `writes` | 自由读取，写入文件或运行修改命令前先询问 | 日常开发与服务器排障 |
| `always` | 每次调用工具前都等待你确认 | 关键生产主机操作 |
| `never` / `full` | 在高危命令拦截列表内全自动执行 | 受控本地开发与隔离沙箱 |

你可以随时针对单个对话或单个机器人调整权限。更多安全细节请阅读[真实机器上的 AI 智能体安全实践](/zh/blog/securing-autonomous-ai-agents-real-machines)。

## 第三步：配对 Telegram，随时随地给机器人派活

绑定个人 Telegram 机器人只需两分钟，让你在手机上就能遥控桌面和服务器。

### 通过 BotFather 创建机器人 Token

1. 在 Telegram 中搜索并打开 `@BotFather`。
2. 发送 `/newbot`，输入显示名称（例如 `Ops Grok`）以及一个以 `bot` 结尾的唯一用户名。
3. 复制 BotFather 返回的 HTTP API Token。

### 在 Acestes 中完成安全绑定

进入 **设置 > 渠道 > Telegram**（查看全部支持的渠道请访问 [消息渠道页面](/zh/channels)）：

1. 将 Token 粘贴到掩码输入框中。
2. 点击 **配对账号**，用你的 Telegram 向新机器人发送一次性配对码。
3. 将该渠道锁定为你的个人 Telegram 用户 ID，防止任何陌生人触发机器人。

```text
你 (Telegram)：检查一下 prod-web-1 上 nginx 返回 502 的原因，看最近 50 行错误日志。
Ops Grok：已通过已保存主机密钥连接 prod-web-1。upstream app.sock 缺失，原因是
          acestes-api.service 在 04:12 UTC 因 OOM 崩溃，当前内存上限为 512M。
          需要我将 MemoryMax 提高到 1G 并重启服务吗？
```

## 第四步：赋予机器人清晰的角色与常驻规则

通用助手适合临时问答，而专职角色才能让 Grok 机器人真正变成靠谱队友。你可以直接从 [Acestes 模板库](/zh/templates) 中选取 **服务器管家**、**代码助手** 或 **夜间值守** 等现成模板，再附上几条简短规则：

```markdown
# Ops Grok 常驻规则
- 建议重启服务前，必须先检查日志、配置文件与系统资源占用。
- 未经明确确认，禁止重启生产服务或修改防火墙规则。
- 每次汇报都要写明准确的命令退出码和涉及的主机名。
- 汇报保持精炼，方便在手机屏幕上无需翻页即可读完。
```

## 何时把 Grok 机器人迁移到 Acestes Cloud

本地桌面端永久免费，非常适合需要直接读写本地代码、访问内网或使用本地算力的场景。如果你希望 Telegram 机器人在电脑合盖时依然 7x24 小时在线，或需要随时打开的 Linux/Windows 云电脑与实时预览链接，可以阅读 [桌面端 AI 智能体对比云端电脑](/zh/blog/desktop-vs-cloud-ai-agents-choosing-runtime)，或直接开启 [Acestes Cloud](/zh/cloud) 7 天免费试用。
