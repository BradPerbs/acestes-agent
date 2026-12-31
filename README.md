<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Every server. Every screen. One agent on guard.</strong><br>
  An agentic desktop workspace for code, servers, multi-bot teamwork, computer use, and IT operations.
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.pt.md">Português</a>
</p>

<p align="center">
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><img src="https://img.shields.io/github/v/release/BradPerbs/acestes-agent?style=for-the-badge&label=release&labelColor=0a0a0a&color=7C3AED&logo=github" alt="Latest release"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/stargazers"><img src="https://img.shields.io/github/stars/BradPerbs/acestes-agent?style=for-the-badge&labelColor=0a0a0a&color=27272a&logo=github" alt="GitHub stars"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/releases"><img src="https://img.shields.io/github/downloads/BradPerbs/acestes-agent/total?style=for-the-badge&labelColor=0a0a0a&color=27272a" alt="Total downloads"></a>
  <a href="#download"><img src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Windows, macOS, and Linux"></a>
  <a href="https://tryacestes.com"><img src="https://img.shields.io/badge/Website-tryacestes.com-7C3AED?style=for-the-badge&labelColor=0a0a0a" alt="tryacestes.com"></a>
  <a href="https://cloud.tryacestes.com"><img src="https://img.shields.io/badge/Cloud-cloud.tryacestes.com-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Acestes Cloud"></a>
</p>

<p align="center">
  <a href="https://tryacestes.com">Website</a> ·
  <a href="https://cloud.tryacestes.com">Acestes Cloud</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>Download Latest Release</strong></a> ·
  <a href="#supported-runtimes">Runtimes</a> ·
  <a href="#build-from-source">Build from Source</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Acestes Agent 3.5 borderless matte workspace fixing a failing test suite with inline diff, tool calls, edited file card, live speed and cache stats, and 5-hour plan meter" width="960">
</p>

---

## Desktop & Cloud

- **Acestes Desktop (Free, fair-code):** Runs locally on Windows, macOS, and Linux using the AI subscriptions, API keys, or local models you already have, with full access to your local files, terminals, desktop apps, and multi-PC fleet.
- **Acestes Cloud ([cloud.tryacestes.com](https://cloud.tryacestes.com)):** Run the same workspace hosted in your browser with persistent Spaceyard cloud desktops, bundled frontier models, and 24/7 messaging bots. Sign in from Desktop to sync models, custom API connections, and plan usage.

---

## Features

- **Multi-bot group chats:** Put specialized agents in one room, tag them with `@agent` or `@everyone`, reply to specific messages, let agents hand work off to each other, and keep unrelated bots quiet automatically.
- **Shared Tasks board & plans:** Track background work across `Queued`, `Running`, `Needs you`, and `Done`. Chain dependent steps (`create_plan`) so downstream tasks start automatically once prerequisites finish, schedule delayed one-shot runs, and approve blocked tasks in one click.
- **Octopus mode & parallel workspaces:** Send prompts to specialized agents from Home into background tabs without leaving your screen, branch conversations, delegate briefs, or run read-only and write `fan_out` jobs across your host fleet.
- **Code editing, live app previews & Project panel:** Inline diffs with one-click undo/checkpoints, embedded live app previews (`localhost`, `*.local`, and Spaceyard ports) directly in chat or docked side-by-side, plus a Project panel for live Git changes and per-project to-dos.
- **Real terminals & full infrastructure inventory:** Built on [CloudTerm](https://github.com/BradPerbs/cloudterm) with SSH, SFTP, Telnet, and serial sessions, jump hosts, port-forwarding tunnels, proxies, PuTTY/MobaXterm imports, encrypted vaults, Windows Hello lock, reusable playbooks/specs, and an agent file store (`{{file:name}}`).
- **Persistent memory & procedural graphs:** Local vector memory (MiniLM via ONNX), searchable conversation history, and self-improving procedural maps that remember how desktop apps and websites work.
- **Native computer use & browser automation:** Drives real desktop apps via Windows UI Automation, macOS Accessibility, and numbered visual overlays, paired with Playwright browser automation and desktop captcha solving.
- **Buddy voice & live screen annotations:** Hold `Ctrl+Alt` (Windows) or `Ctrl+S` from anywhere to talk to your agent, backed by a live desktop notch, cursor mark, local speech (Whisper, Parakeet, PersonaPlex full-duplex), spoken recaps, and on-screen pointers, highlights, circles, and arrows.
- **188+ curated connectors & official MCP registry:** One-click connectors for Gmail, Slack, Notion, Linear, GitHub, Stripe, Supabase, Cloudflare, Grafana, Postgres, Docker, and more, plus live search of the official MCP Registry with scrubbed environments.
- **Inline charts & live streaming metrics:** Render 10 chart types (`bar`, `line`, `area`, `meter`, `stats`, `donut`, `treemap`, `heatmap`, `uptime`, `timeline`) in chat and stream real-time metrics (`watch_metric`) for ping, load, queues, or log rates.
- **Fleet & Devices (`run_on_device`):** Link your other PCs and Windows servers over Tailscale or LAN, hand tasks off (borrowing models when a remote machine has none), and watch remote agents work in mirrored tabs.
- **Schedules, channels, hooks & crash failover:** Cron, interval, webhook, and host-down jobs, mobile control and approvals over Telegram, Discord, Slack, and Matrix, pre/post-tool lifecycle hooks, and an optional background watchdog that recovers from crashes or hangs and resumes interrupted turns safely.
- **Any runtime you already use:** Claude Code, Claude Desktop, Codex, Cursor, Antigravity, Muse Code, Grok, Kimi, Mistral Vibe, Qwen Code, OpenCode, Pi, ACP agents, local models, OpenRouter, or Acestes Cloud.

<table>
<tr>
<td width="50%" valign="top">

### Multi-bot group chats

Put specialized agents in one room. Mention `@agent` or `@everyone`, reply to any message, and let bots hand investigations, fixes, and verification off to each other.

<img src="./docs/screenshots/group-chats.png" alt="Acestes multi-bot group chat showing Release squad agents collaborating with @mentions, replies, and handoffs" width="100%">

</td>
<td width="50%" valign="top">

### Shared Tasks board & plans

Queue background work, chain dependent steps together, schedule delayed or recurring runs, and step in with one-click approvals only when a task needs you.

<img src="./docs/screenshots/tasks-board.png" alt="Acestes Tasks board with Queued, Running, Needs you, and Done columns plus one-click approval footer" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Octopus mode & multi-agent Home

Send prompts to specialized agents from Home or any new tab. Each runs in its own background tab across SSH, Remote Desktop, or your whole fleet while you keep working.

<img src="./docs/screenshots/octopus.png" alt="Acestes Home in Octopus mode running parallel SSH, Remote Desktop, and fleet audit tasks across three agents" width="100%">

</td>
<td width="50%" valign="top">

### 188+ connectors & MCP registry

Connect Gmail, Slack, Notion, Linear, GitHub, Cloudflare, Grafana, Supabase, and more in seconds, or search the official MCP Registry live with secret injection built in.

<img src="./docs/screenshots/connectors.png" alt="Acestes Connectors directory showcasing one-click MCP integrations across productivity, developer, data, and ops apps" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Native computer use

Reads real desktop apps through UI Automation and numbered overlays, clicking and typing through Event Viewer, admin consoles, and legacy Windows tools.

<img src="./docs/screenshots/computer-use.png" alt="Acestes driving Windows Event Viewer with numbered UI Automation overlays" width="100%">

</td>
<td width="50%" valign="top">

### Buddy voice & desktop notch

Hold a shortcut to speak from anywhere on your screen. A live desktop notch tracks progress, asks before making changes, draws screen callouts, and speaks back recaps.

<img src="./docs/screenshots/voice.png" alt="Acestes desktop notch asking for confirmation while managing Windows Services" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Fleet & Devices

Link your other PCs and Windows servers over Tailscale or LAN. Hand tasks off with `run_on_device` and watch the remote agent work in a mirrored tab.

<img src="./docs/screenshots/devices.png" alt="Acestes Settings Devices page showing connected Tailscale fleet machines on version 3.5.7" width="100%">

</td>
<td width="50%" valign="top">

### Chat from anywhere

Reach your desktop agents from Telegram, Discord, Slack, or Matrix (plus Teams, WhatsApp, Google Chat, and Webhooks on Cloud). Approve commands and check status from your phone.

<img src="./docs/screenshots/channels.png" alt="Acestes Channels panel showing Telegram, Slack, Discord, Matrix, and one-tap approval flow" width="100%">

</td>
</tr>
</table>

---

## Supported Sandboxes & Code Execution

In addition to an opt-in **hardened local Docker container sandbox** (read-only root filesystem, dropped Linux capabilities, optional network isolation, and granted workspace mounts), Acestes includes native integrations for four sandbox providers:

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
  Linux and Windows cloud desktops with live slide-out screens, native file tools, and HTTPS port previews.<br>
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
  Hardware-isolated local microVMs and Microsandbox Cloud VMs through one unified provider for safe command and code execution.<br>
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
  Bring-your-own-key sandboxed execution across 60+ programming languages via self-hosted Judge0 CE/Extra or RapidAPI.<br>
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
  Zero-setup portable WebAssembly/WASIX sandboxes with composable packages (Python, EdgeJS, PHP, Bash) via embedded SDK or local CLI.<br>
  <a href="https://wasmer.io/">wasmer.io</a>
</td>
</tr>
</table>

---

## Built-in Guardrails

- **You set the autonomy:** Choose **Ask every time**, **Workspace only**, or **Yolo Mode** per agent (and per background task or scheduled job). Dangerous commands (like `rm -rf`) can be blocked outright.
- **Open approvals:** Every gated command, file edit, or server action waits on a card showing the exact command, target host, or inline diff before running.
- **One-way secrets:** API keys, passwords, and SSH keys live encrypted in your OS keychain and pass as `{{secret:name}}` references at execution time. Secrets are masked out of transcripts, titles, and logs.
- **Isolated agents & lifecycle hooks:** Each agent keeps its own memory, inventory, granted folders, and MCP servers with scrubbed environments. Attach custom before/after-tool and run start/end hooks across every runtime.

---

## Supported Runtimes

Acestes drives the coding agents already installed and signed in on your machine, keeping their native tools behind one interface and one approval flow. Multiple accounts per runtime are supported, with live 5-hour and weekly usage meters in the composer and Usage page.

| Runtime | Provider / Source |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acestes-dark.png"><img src="docs/logos/acestes.png" alt="Acestes Cloud" width="18" height="18"></picture>&nbsp;&nbsp;**Acestes Cloud** | Managed frontier models & synced BYOK custom API connections |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/claude-dark.svg"><img src="docs/logos/claude.svg" alt="Claude" width="18" height="18"></picture>&nbsp;&nbsp;**Claude Code** & **Claude Desktop** | Anthropic (your own accounts, multi-account) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openai-dark.svg"><img src="docs/logos/openai.svg" alt="OpenAI Codex" width="18" height="18"></picture>&nbsp;&nbsp;**Codex** | OpenAI (your own accounts, multi-account) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/cursor-dark.svg"><img src="docs/logos/cursor.svg" alt="Cursor" width="18" height="18"></picture>&nbsp;&nbsp;**Cursor** | Cursor (your own account) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/antigravity-dark.svg"><img src="docs/logos/antigravity.svg" alt="Antigravity" width="18" height="18"></picture>&nbsp;&nbsp;**Antigravity** | Google AI plan (multi-account) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/meta-dark.svg"><img src="docs/logos/meta.svg" alt="Meta Muse Code" width="18" height="18"></picture>&nbsp;&nbsp;**Muse Code** | Meta |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/grok-dark.svg"><img src="docs/logos/grok.svg" alt="Grok" width="18" height="18"></picture>&nbsp;&nbsp;**Grok** | xAI |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/kimi-dark.svg"><img src="docs/logos/kimi.svg" alt="Kimi" width="18" height="18"></picture>&nbsp;&nbsp;**Kimi** | Moonshot |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/mistral-dark.svg"><img src="docs/logos/mistral.svg" alt="Mistral Vibe" width="18" height="18"></picture>&nbsp;&nbsp;**Mistral Vibe** | Mistral |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/qwen-dark.svg"><img src="docs/logos/qwen.svg" alt="Qwen Code" width="18" height="18"></picture>&nbsp;&nbsp;**Qwen Code** | Alibaba |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/opencode-dark.svg"><img src="docs/logos/opencode.svg" alt="OpenCode" width="18" height="18"></picture>&nbsp;&nbsp;**OpenCode** | Open source (any configured provider) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/pi-dark.svg"><img src="docs/logos/pi.svg" alt="Pi" width="18" height="18"></picture>&nbsp;&nbsp;**Pi** | Minimal agent (any configured provider) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acp-dark.svg"><img src="docs/logos/acp.svg" alt="Agent Client Protocol" width="18" height="18"></picture>&nbsp;&nbsp;**ACP agents** | Any Agent Client Protocol compatible CLI agent |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/ollama-dark.svg"><img src="docs/logos/ollama.svg" alt="Ollama and local models" width="18" height="18"></picture>&nbsp;&nbsp;**Local models** | LM Studio, Ollama, vLLM, or any OpenAI-compatible server |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openrouter-dark.svg"><img src="docs/logos/openrouter.svg" alt="OpenRouter and Custom API" width="18" height="18"></picture>&nbsp;&nbsp;**OpenAI / OpenRouter / Custom API** | Direct API key or any OpenAI-shaped endpoint |

---

## Download

Grab the latest build from the [GitHub Releases page](https://github.com/BradPerbs/acestes-agent/releases/latest) or [tryacestes.com](https://tryacestes.com). You only need at least one runtime above installed and signed in (or an Acestes Cloud / API account); Acestes detects installed runtimes automatically.

| Platform | File |
| --- | --- |
| Windows (installer, auto-updates) | `AcestesAgent-Setup-x64.exe` |
| Windows (portable) | `AcestesAgent-x64.exe` |
| macOS (Apple Silicon) | `AcestesAgent-arm64.dmg` |
| macOS (Intel) | `AcestesAgent-x64.dmg` |
| Linux | `AcestesAgent-x86_64.AppImage` |

<details>
<summary>First-launch notes (unsigned builds)</summary>

- **Windows:** SmartScreen will warn on first launch. Click **More info**, then **Run anyway**.
- **macOS:** Right-click the app in Applications and select **Open**, or run:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Acestes Agent.app"
  ```
- **Linux:** Make the AppImage executable, then run it:
  ```bash
  chmod +x AcestesAgent-x86_64.AppImage
  ./AcestesAgent-x86_64.AppImage
  ```

</details>

---

## Build from Source

Requires **Node.js 22+**.

```bash
npm install
npm run dev
```

Platform packaging scripts:

```bash
npm run build        # Windows (NSIS + portable)
npm run build:mac    # macOS (DMG + ZIP)
npm run build:linux  # Linux (AppImage)
```

Pushing a `v*` tag builds and publishes all platforms via GitHub Actions. See [ROADMAP.md](ROADMAP.md) for architecture notes and upcoming work.

---

## About the Name

Named after **Acestes** from Virgil's *Aeneid*: the host who stays, remembers, and keeps what you leave in his care.

## License

Acestes Agent is a fork of CloudTerm 1.4.3 and keeps its fair-code license: the source is open to read, and the software is free to use and modify. See [LICENSE](LICENSE).
