<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Every server. Every screen. One agent on guard.</strong><br>
  An agentic desktop workspace for code, servers, computer use, and IT operations.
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
</p>

<p align="center">
  <a href="https://tryacestes.com">Website</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>Download Latest Release</strong></a> ·
  <a href="#supported-runtimes">Runtimes</a> ·
  <a href="#build-from-source">Build from Source</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Acestes Agent fixing a failing test suite: diff view, tool calls, edited file card, live speed and cache stats, and multi-account plan meters" width="960">
</p>

---

## Features

- Persistent memory, searchable conversation history, and procedural graphs for apps and websites
- Real SSH/SFTP/serial terminals (built on [CloudTerm](https://github.com/BradPerbs/cloudterm)) plus local code editing with inline diffs and one-click undo
- Native desktop computer use via UI Automation and vision
- Multi-agent workspaces with Octopus mode for parallel prompts across specialized agents
- Fleet & Devices over Tailscale or LAN (`run_on_device`), plus [Spaceyard](https://spaceyard.dev/) cloud desktops, [Microsandbox](https://microsandbox.dev) local/cloud microVMs, and [Judge0](https://www.judge0.com) multi-language code execution
- Schedules (cron, webhooks, host-down triggers), Telegram/Discord/Slack/Matrix channels, and push-to-talk Buddy voice
- Any runtime you already use (Claude Code, Codex, Cursor, Antigravity, local models, and more)

<table>
<tr>
<td width="50%" valign="top">

### Octopus mode & multi-agent Home

Send prompts to specialized agents from Home or any new tab. Each runs in its own background tab across SSH, Remote Desktop, or your whole fleet while you keep working.

<img src="./docs/screenshots/octopus.png" alt="Acestes Home in Octopus mode running parallel SSH, Remote Desktop, and fleet audit tasks across three agents" width="100%">

</td>
<td width="50%" valign="top">

### Code, diffs & live terminals

Edits show inline diffs with one-click undo, commands run in real terminals, and live speed, cache hit rate, and multi-account plan meters sit right in the window.

<img src="./docs/screenshots/workspace.png" alt="Acestes conversation showing inline code diff, Edited 1 file card, live speed and cache stats, and multi-account plan meters" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Native computer use

Reads real desktop apps through UI Automation and numbered overlays, clicking and typing through Event Viewer, admin consoles, and legacy Windows tools.

<img src="./docs/screenshots/computer-use.png" alt="Acestes driving Windows Event Viewer with numbered UI Automation overlays" width="100%">

</td>
<td width="50%" valign="top">

### Voice & desktop notch

Hold a shortcut to speak from anywhere on your screen. A live desktop notch tracks progress, asks before making changes, and speaks back recaps.

<img src="./docs/screenshots/voice.png" alt="Acestes desktop notch asking for confirmation while managing Windows Services" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Fleet & Devices

Link your other PCs and Windows servers over Tailscale or LAN. Hand tasks off with `run_on_device` and watch the remote agent work in a mirrored tab.

<img src="./docs/screenshots/devices.png" alt="Acestes Settings Devices page showing connected Tailscale fleet machines" width="100%">

</td>
<td width="50%" valign="top">

### Chat from anywhere

Reach your desktop agents from Telegram, Discord, Slack, or Matrix. Approve commands, switch models or effort, and check status right from your phone.

<img src="./docs/screenshots/channels.png" alt="Acestes Telegram bot showing command approval and /status controls on mobile" width="100%">

</td>
</tr>
</table>

---

## Supported Sandboxes & Code Execution

<table>
<tr>
<td width="33%" align="center" valign="top">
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
<td width="33%" align="center" valign="top">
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
<td width="33%" align="center" valign="top">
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
</tr>
</table>

---

## Built-in Guardrails

- **You set the autonomy:** Choose **Ask every time**, **Workspace only**, or **Yolo Mode** per agent. Dangerous commands (like `rm -rf`) can be blocked outright.
- **Open approvals:** Every gated command or file edit waits on a card showing the exact command or diff before running.
- **One-way secrets:** API keys, passwords, and SSH keys live encrypted in your OS keychain and pass as `{{secret:name}}` references at execution time. Secrets never enter a transcript or log.
- **Isolated agents:** Each agent has its own memory, inventory, granted folders, and MCP servers. One agent cannot reach into another's workspace.

---

## Supported Runtimes

Acestes drives the coding agents already installed and signed in on your machine, keeping their native tools behind one interface and one approval flow. Multiple accounts per runtime are supported, with live 5-hour and weekly usage meters in the status bar.

| Runtime | Provider / Source |
| --- | --- |
| **Claude Code** & **Claude Desktop** | Anthropic (your own accounts) |
| **Codex** | OpenAI (your own accounts) |
| **Cursor** | Cursor (your own account) |
| **Antigravity** | Google AI plan (multi-account) |
| **Muse Code** | Meta |
| **Grok** | xAI |
| **Kimi** | Moonshot |
| **Mistral Vibe** | Mistral |
| **Qwen Code** | Alibaba |
| **OpenCode** | Open source (any configured provider) |
| **Pi** | Minimal agent (any configured provider) |
| **Local models** | LM Studio, Ollama, vLLM, or any OpenAI-compatible server |
| **OpenRouter / Custom API** | Any OpenAI-shaped API with your key |

---

## Download

Grab the latest build from the [GitHub Releases page](https://github.com/BradPerbs/acestes-agent/releases/latest) or [tryacestes.com](https://tryacestes.com). You only need at least one runtime above installed and signed in; Acestes detects it automatically.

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

Pushing a `v*` tag builds and publishes all platforms via GitHub Actions. See [ROADMAP.md](ROADMAP.md) for upcoming work.

---

## About the Name

Named after **Acestes** from Virgil's *Aeneid*: the host who stays, remembers, and keeps what you leave in his care.

## License

Acestes Agent is a fork of CloudTerm 1.4.3 and keeps its fair-code license: the source is open to read, and the software is free to use and modify. See [LICENSE](LICENSE).
