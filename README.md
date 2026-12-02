<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Every server. Every screen. One agent on guard.</strong><br>
  An agentic desktop workspace for code, servers, computer use, and IT operations.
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

## Why Acestes

Most AI tools are chat boxes that forget everything when you close the tab. Acestes lives on your desktop with its own inventory, persistent memory, real terminals, and native computer use, driven by the coding agent you already pay for.

| Capability | What it does |
| --- | --- |
| **Code & local work** | Reads, searches, and edits projects inside granted folders. Shows inline diffs, tracks turn changes, and lets you undo any turn in one click. |
| **SSH & terminals** | Built on [CloudTerm](https://github.com/BradPerbs/cloudterm) with tabs, split panes, SFTP drag-and-drop, port forwarding, jump hosts, proxies, and serial consoles. Agents run commands right in your live terminal. |
| **Computer use** | Operates real desktop apps via native UI Automation and vision, with a live cursor mark and desktop notch while the agent drives your screen. |
| **Multi-agent & Octopus mode** | Create specialized agents with separate memory, inventory, folders, and models. Fire parallel prompts to multiple agents from Home or any new tab without switching away. |
| **Fleet & Devices** | Link your other PCs and Windows servers over Tailscale or LAN and hand tasks off (`run_on_device`) that execute natively on that machine and mirror back as a tab. |
| **Cloud sandboxes** | Launch isolated Linux or Windows desktops on Spaceyard with live slide-out screens beside your chat for untrusted installers, testing, or isolated browsing. |
| **Persistent memory & procedures** | Semantic notes (rules, facts, events), searchable conversation history, and procedural graphs that map how apps and websites work step by step. |
| **Schedules & channels** | Run automated checks on a schedule, webhook, or host-down trigger. Talk to your agents from Telegram, Discord, Slack, or Matrix. |
| **Buddy & voice** | Push-to-talk dictation, spoken recaps, and a live desktop notch so you can work hands-free. |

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
