---
title: "How to Run an Open Source Grok Bot on Your Desktop and Telegram"
seoTitle: "How to Run an Open Source Grok Bot on Desktop & Telegram | Acestes"
description: "Set up a free, open source Grok bot that controls your desktop apps, SSH servers, and browsers from Telegram or Discord in under five minutes."
pubDate: 2026-12-28
updatedDate: 2026-12-30
category: "guides"
tags:
  - "Grok Bot"
  - "Telegram"
  - "Desktop Agent"
  - "Open Source"
author: "Acestes Team"
authorRole: "Engineering"
featured: true
coverImage: "/blog/open-source-grok-bot-desktop-guide.jpg"
ogImage: "/blog/open-source-grok-bot-desktop-guide.jpg"
coverAlt: "Anodized black desktop monolith connected by luminous violet signal arcs to a frosted glass orbital sphere representing an open source Grok bot paired with Telegram"
keywords:
  - "open source Grok bot"
  - "Grok Telegram bot"
  - "Grok AI agent desktop"
  - "self-hosted Grok bot"
  - "Acestes Grok setup"
tldr:
  - "Acestes Desktop is free forever under a fair-code license and runs Grok alongside Claude, Codex, Gemini, and local models."
  - "Pair your bot with Telegram, Discord, Slack, or Matrix so you can assign real server and desktop work from your phone."
  - "API keys stay encrypted in your local keychain and never appear in prompts, shell history, or chat transcripts."
  - "Choose your exact approval mode per bot: read-only, ask before writes, or full autonomous execution."
faq:
  - q: "Do I need a paid Acestes subscription to run a Grok bot?"
    a: "No. Acestes Desktop is free forever on Windows, macOS, and Linux. You connect your own Grok Build login, xAI API key, or OpenRouter key directly."
  - q: "Can my Grok bot run while my laptop is closed?"
    a: "For 24/7 uptime without keeping a local computer awake, run the same bot on Acestes Cloud, which includes a hosted cloud computer and always-on Telegram pairing."
  - q: "Can I switch a bot from Grok to Claude or Gemini later?"
    a: "Yes. Every bot in Acestes is decoupled from its model provider. You can change the active model per conversation or per scheduled job at any time."
relatedSlugs:
  - "securing-autonomous-ai-agents-real-machines"
  - "mcp-connectors-ai-agent-integrations"
  - "desktop-vs-cloud-ai-agents-choosing-runtime"
---

Most chatbots stop at text. You paste an error log, copy a suggested shell command, switch windows, run it yourself, and paste the output back. Running an open source Grok bot inside [Acestes Desktop](/desktop) removes that copy-paste loop: the bot runs commands in your terminal, edits files in your granted folders, opens a real browser, and answers you from Telegram when you are away from your desk.

This guide walks through installing Acestes, connecting Grok, pairing a Telegram bot, and setting safe permission boundaries so your bot can do real work without surprises.

## Why run Grok inside a desktop agent instead of a web tab

A browser chat tab is isolated from your environment. It cannot inspect a failing systemd unit over SSH, check disk usage on your home server, or click through a desktop invoice portal.

When Grok runs inside Acestes, it gains structured, auditable tools:

- **Local workspace tools** for reading, editing, and searching only the folders you explicitly grant.
- **SSH and RDP sessions** to manage Linux and Windows servers using credentials already stored in your encrypted keychain.
- **Desktop computer use** to read UI controls and drive native Windows, macOS, or Linux apps on screen.
- **Curated MCP connectors** for GitHub, Linear, Slack, Postgres, Supabase, Grafana, and 180+ other services.
- **Persistent memory and routines** so the bot remembers how your repos and servers are organized across sessions.

## Step 1: Install Acestes Desktop

Download the native installer for your operating system from the [Acestes Desktop page](/desktop):

- **Windows**: `AcestesAgent-Setup-x64.exe` (installer) or `AcestesAgent-x64.exe` (portable)
- **macOS**: `AcestesAgent-arm64.dmg` (Apple Silicon) or `AcestesAgent-x64.dmg` (Intel)
- **Linux**: `AcestesAgent-x86_64.AppImage`

First launch opens straight into your local workspace with zero mandatory cloud account. Everything runs on your machine.

## Step 2: Connect your Grok model provider

Acestes lets you bring whichever Grok access you already have. Open **Settings > Models** and pick one of three paths:

1. **Grok Build / xAI API key**: Paste your xAI key once. Acestes stores it encrypted in your OS keychain so it is never written to plain-text config files.
2. **OpenRouter**: If you already route multiple frontier models through one OpenRouter key, select any Grok model from the live model list.
3. **Multi-model mix**: Keep Grok as your primary bot while running Claude, Codex, Gemini, or local Ollama models on specialist bots in the same workspace.

### Choosing the right default approval mode

Before handing a bot access to your files or servers, pick the approval mode that matches the task:

| Mode | What the bot can do automatically | Best for |
| --- | --- | --- |
| `read-only` | Read files, inspect logs, query metrics | Investigating incidents and auditing repos |
| `writes` | Read freely, ask before writing files or running commands | Daily coding and server troubleshooting |
| `always` | Ask approval for every tool call | Sensitive production hosts |
| `never` / `full` | Execute autonomously within your blocklist | Trusted local dev work and sandboxes |

You can override the permission level per conversation or per bot at any time. See our full [AI agent security guide](/blog/securing-autonomous-ai-agents-real-machines) for details on command blocklists and secret references.

## Step 3: Pair Telegram so you can message your bot anywhere

Pairing a personal Telegram bot takes about two minutes and gives you direct mobile control over your desktop and servers.

### Create a bot token with BotFather

1. Open Telegram and message `@BotFather`.
2. Send `/newbot`, choose a display name (for example, `Ops Grok`), and pick a unique username ending in `bot`.
3. Copy the HTTP API token BotFather returns.

### Connect the token inside Acestes

Open **Settings > Channels > Telegram** (see all supported integrations on the [Channels page](/channels)):

1. Paste your bot token into the masked token field.
2. Click **Pair Account** and send the one-time pairing code from your Telegram app to your new bot.
3. Lock the channel to your personal Telegram user ID so nobody else can message or trigger your bot.

```text
You (Telegram): Check why nginx is returning 502 on prod-web-1 and inspect the last 50 error lines.
Ops Grok: Connected to prod-web-1 via saved host key. upstream app.sock is missing because
          acestes-api.service crashed with OOM at 04:12 UTC. Memory limit is set to 512M.
          Want me to raise MemoryMax to 1G and restart the unit?
```

## Step 4: Give your bot a role and starter rules

A general assistant works fine for ad-hoc questions, but a focused role turns a Grok bot into a reliable teammate. You can start from a ready-made blueprint in the [Acestes Templates directory](/templates) such as **Server Caretaker**, **Coding Agent**, or **Night Watch**.

Store a short set of standing instructions on the bot:

```markdown
# Ops Grok Standing Rules
- Always inspect logs, config, and system resources before suggesting a restart.
- Never restart a production service or edit firewall rules without explicit confirmation.
- Report exact command exit codes and affected hostnames in every summary.
- Keep status replies concise enough to read on a phone screen without scrolling.
```

## When to move your Grok bot to Acestes Cloud

Running on your laptop is free forever and ideal when you want local folder access and your own GPU or CLI sessions. If you want your Telegram bot to stay online 24/7 while your laptop sleeps, or you want an isolated cloud Linux/Windows desktop with instant HTTPS preview URLs, compare the two runtimes in [Desktop AI Agents vs Cloud Computers](/blog/desktop-vs-cloud-ai-agents-choosing-runtime) or start a 7-day trial on [Acestes Cloud](/cloud).
