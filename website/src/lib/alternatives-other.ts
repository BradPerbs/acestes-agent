import type { AlternativeBaseItem } from "./alternatives-types";

export const otherAlternatives: AlternativeBaseItem[] = [
  {
    slug: "openclaw",
    name: "OpenClaw",
    shortName: "OpenClaw",
    maker: "OpenClaw Foundation",
    category: "Open source",
    accent: "#ef4444",
    featured: true,
    metaTitle: "OpenClaw Alternative: Acestes vs OpenClaw | Acestes",
    metaDescription:
      "Compare Acestes and OpenClaw side by side. Skip CLI gateway setup and JSON configs with a native desktop app, real screen use and optional $20/mo Cloud.",
    cardSummary: "MIT self-hosted CLI gateway for chat apps, compared with Acestes's desktop app and Cloud.",
    heroLead:
      "OpenClaw is an MIT-licensed self-hosted gateway you install from the CLI and configure through JSON files to connect chat apps to an assistant on your machine. Acestes gives you a native desktop app with real-screen computer use, SSH terminals and visual setup right out of the box, plus optional 24/7 Cloud hosting.",
    glance: {
      price: "Free MIT software (you pay models and hardware)",
      whereItRuns: "Self-hosted Gateway on your PC or server (CLI + background service)",
      models: "Many providers, OAuth for Codex, Ollama, vLLM, LM Studio",
      sourceCode: "MIT open source on GitHub",
    },
    matrix: {
      license: "MIT",
      runsLocally: "Yes (CLI Gateway)",
      bringYourOwnAi: "Yes",
      startingPrice: "$0 (self-hosted)",
      computerUse: "Browser + exec (sandbox opt-in)",
    },
    chooseAcestes: [
      "You want a clean native desktop app you download and open in 30 seconds instead of configuring a CLI gateway and openclaw.json.",
      "You want real-screen desktop computer use on Windows, Mac and Linux, plus built-in SSH terminals, Coding diffs and push-to-talk voice.",
      "You want an optional hosted Cloud tier ($20/month with Cloud computer and GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium included) when you do not want to keep a box running.",
      "You want 187+ built-in connectors and multi-PC fleet handoff without maintaining separate plugins.",
    ],
    chooseCompetitor: [
      "You want a pure MIT-licensed gateway stewarded by a 501(c)(3) foundation with zero hosted cloud component.",
      "You want built-in channels like Signal, WhatsApp, iMessage, Google Chat and Zalo routed through one terminal gateway.",
      "You enjoy managing your agent through CLI tools (openclaw configure, openclaw doctor) and JSON config files.",
    ],
    rows: [
      {
        topic: "Setup and daily use",
        acestes: "Download the Windows, Mac or Linux installer and start chatting right away, or open Acestes Cloud in any browser.",
        competitor: "CLI installer, Quick start or Custom setup, background LaunchAgent/systemd/Scheduled Task gateway and ~/.openclaw/openclaw.json.",
      },
      {
        topic: "License",
        acestes: "Fair-code open source on GitHub.",
        competitor: "MIT license, stewarded by the OpenClaw Foundation.",
      },
      {
        topic: "Hosted option",
        acestes: "Acestes Cloud starts at $20/month with a persistent Cloud computer and $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium included.",
        competitor: "No hosted service. You run and maintain the Gateway on your own computer or server.",
      },
      {
        topic: "Desktop and server tools",
        acestes: "Native real-screen computer use, SSH/SFTP terminals, local code diffs, multi-PC fleet sync and push-to-talk voice.",
        competitor: "Browser automation and shell exec; sandboxing is off by default (Docker, Podman, SSH, OpenShell, Crabbox when enabled).",
      },
      {
        topic: "Chat channels",
        acestes: "Native desktop app, Cloud browser workspace, Telegram, Discord, Slack and Matrix.",
        competitor: "Chat-app first: Discord, Google Chat, iMessage, Matrix, Teams, Signal, Slack, Telegram, WhatsApp, Zalo and WebChat.",
      },
      {
        topic: "AI models",
        acestes: "Grok, Claude Code, Codex, Gemini, Cursor, OpenRouter, Ollama, LM Studio and vLLM.",
        competitor: "Anthropic, OpenAI, Google, Codex OAuth, vLLM, SGLang, Ollama, llama.cpp and LM Studio.",
      },
    ],
    whySwitch: [
      {
        title: "No gateway daemon or JSON files to babysit",
        body: "Install Acestes Desktop like any normal app, pick your models in the UI and start handing off real tasks.",
      },
      {
        title: "Built-in desktop control and SSH workspace",
        body: "Watch your agent click real desktop apps, review diffs side by side and manage your servers from one window.",
      },
      {
        title: "Cloud ready whenever you want 24/7 uptime",
        body: "Sign in to Acestes Cloud inside Desktop so your bots stay online even when your computer is asleep.",
      },
    ],
    faqs: [
      {
        q: "Do I need to install Node, Docker or a background gateway to run Acestes?",
        a: "No. Acestes Desktop ships as a standalone installer or portable app for Windows, macOS and Linux.",
      },
      {
        q: "Can Acestes still connect to Telegram, Discord, Slack and Matrix like OpenClaw?",
        a: "Yes. You can pair Telegram, Discord, Slack or Matrix directly inside Acestes without running a separate CLI gateway process.",
      },
      {
        q: "Does Acestes support local models like Ollama and LM Studio?",
        a: "Yes. Acestes Desktop connects to Ollama, LM Studio and vLLM alongside cloud subscriptions and OpenRouter.",
      },
    ],
    sources: [
      { label: "OpenClaw documentation", url: "https://docs.openclaw.ai/" },
      { label: "OpenClaw getting started", url: "https://docs.openclaw.ai/start/getting-started" },
      { label: "OpenClaw sandboxing docs", url: "https://docs.openclaw.ai/gateway/sandboxing" },
      { label: "OpenClaw on GitHub", url: "https://github.com/openclaw/openclaw" },
    ],
    related: ["hermes", "rakazo", "paperclip", "grok-bot", "claude-cowork", "manus"],
  },
  {
    slug: "hermes",
    name: "Hermes Agent",
    shortName: "Hermes Agent",
    maker: "Nous Research",
    category: "Open source",
    accent: "#f97316",
    metaTitle: "Hermes Agent Alternative: Acestes vs Hermes Agent | Acestes",
    metaDescription:
      "Compare Acestes and Nous Research's Hermes Agent. One desktop app for chat, channels, real screen control and SSH servers, plus optional 24/7 Cloud.",
    cardSummary: "Nous Research's MIT self-improving agent with CLI and separate gateway, compared with Acestes.",
    heroLead:
      "Hermes Agent is Nous Research's MIT-licensed self-improving agent with a desktop chat window, terminal UI and a separate messaging gateway process. Acestes keeps desktop apps, SSH servers, real screen control, chat channels and optional 24/7 Cloud computers in one unified workspace.",
    glance: {
      price: "Free MIT software (optional Nous Portal credits)",
      whereItRuns: "Local machine, Docker, SSH or cloud sandboxes; separate gateway for chat apps",
      models: "Nous Portal, OpenAI, Anthropic, Google, OpenRouter, Ollama (64k+ context)",
      sourceCode: "MIT open source on GitHub",
    },
    matrix: {
      license: "MIT",
      runsLocally: "Yes (Desktop + CLI)",
      bringYourOwnAi: "Yes (64k+ context)",
      startingPrice: "$0 (self-hosted)",
      computerUse: "Terminal backends + browser",
    },
    chooseAcestes: [
      "You want Telegram, Discord, Slack and Matrix built right in without running a separate gateway process.",
      "You want real-screen graphical computer use on Windows, Mac and Linux apps, not only terminal backends.",
      "You want a ready-to-go Cloud option ($20/month with a persistent Cloud computer and bundled GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium).",
      "You want 187+ visual connectors, multi-PC fleet handoff and push-to-talk voice without hand-editing config.yaml.",
    ],
    chooseCompetitor: [
      "You want Nous Research's skill-creation loop that writes new reusable skills automatically from completed tasks.",
      "You want a pure MIT-licensed terminal-first workflow (hermes --tui) with backends like Singularity or Modal.",
      "You want to connect Signal or Email through Hermes's messaging gateway.",
    ],
    rows: [
      {
        topic: "Setup and messaging",
        acestes: "One desktop app with built-in Telegram, Discord, Slack and Matrix pairing, or zero-install Acestes Cloud.",
        competitor: "Desktop app shares ~/.hermes/ with the CLI; messaging platforms require running a separate hermes gateway process.",
      },
      {
        topic: "Desktop and computer use",
        acestes: "Controls real desktop windows on Windows, Mac and Linux, drives Playwright browsers and includes Cloud computers.",
        competitor: "Seven terminal backends (local, Docker, SSH, Singularity, Modal, Daytona, Vercel Sandbox) plus browser automation.",
      },
      {
        topic: "Connectors and config",
        acestes: "187+ curated connectors with visual setup plus live MCP registry search and encrypted keychain secrets.",
        competitor: "MCP servers configured via config.yaml, plus Nous Portal Tool Gateway for search, vision and TTS.",
      },
      {
        topic: "Memory and learning",
        acestes: "Persistent notes across conversations plus automatic app-procedure maps that learn how each desktop app works.",
        competitor: "Agent-curated memory, self-generated skills from experience, built-in cron scheduler and isolated subagents.",
      },
      {
        topic: "Hosted Cloud option",
        acestes: "Acestes Cloud Pro ($20/mo) and Max ($100/mo) include a persistent Cloud computer and monthly AI allowance.",
        competitor: "Self-hosted software with optional Nous Portal model/tool credits.",
      },
      {
        topic: "License",
        acestes: "Fair-code open source on GitHub.",
        competitor: "MIT open source on GitHub by Nous Research.",
      },
    ],
    whySwitch: [
      {
        title: "One app, no separate gateway to keep alive",
        body: "Chat channels, schedules, desktop control and SSH servers all run cleanly inside Acestes.",
      },
      {
        title: "Real GUI desktop automation",
        body: "Acestes sees and clicks real Windows, Mac and Linux apps and builds procedure maps of your software as it works.",
      },
      {
        title: "Instant Cloud upgrade when you need 24/7",
        body: "Keep your desktop free, or turn on Acestes Cloud for $20/month with a Cloud computer and AI included.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes learn how to use my apps over time like Hermes?",
        a: "Yes. Acestes keeps persistent memory across conversations and automatically builds app procedure maps from what worked in your desktop apps.",
      },
      {
        q: "Does Acestes require a 64,000-token minimum context model?",
        a: "No. Acestes works with frontier models and local Ollama, LM Studio or vLLM models without a hard 64k context requirement.",
      },
      {
        q: "Can Acestes connect to SSH servers like Hermes's SSH backend?",
        a: "Yes. SSH terminals, SFTP file transfers, host inventory and multi-host fan-out are built directly into Acestes.",
      },
    ],
    sources: [
      { label: "Hermes Agent homepage", url: "https://hermes-agent.nousresearch.com/" },
      { label: "Hermes Agent quickstart", url: "https://hermes-agent.nousresearch.com/docs/getting-started/quickstart" },
      { label: "Hermes Desktop guide", url: "https://hermes-agent.nousresearch.com/docs/user-guide/desktop" },
      { label: "Hermes Agent on GitHub", url: "https://github.com/NousResearch/hermes-agent" },
    ],
    related: ["openclaw", "rakazo", "paperclip", "grok-bot", "claude-cowork", "devin"],
  },
  {
    slug: "rakazo",
    name: "Rakazo",
    shortName: "Rakazo",
    maker: "Inbox Zero",
    category: "Open source",
    accent: "#7c3aed",
    featured: true,
    metaTitle: "Rakazo Alternative: Acestes vs Rakazo | Acestes",
    metaDescription:
      "Compare Acestes and Rakazo side by side. Native desktop computer use, SSH servers, multi-PC fleet control, and Acestes Cloud with AI included from $20/mo.",
    cardSummary: "Apache-2.0 self-hosted AI bot app ($15/mo hosted BYOK), compared with Acestes Desktop and Cloud.",
    heroLead:
      "Rakazo is an Apache-2.0 open source app for AI bots you self-host with Docker or run hosted from $15/month using your own AI keys or subscriptions. Acestes Desktop runs natively without Docker with real-screen desktop use and SSH servers, and Acestes Cloud ($20/month) bundles $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium right in.",
    glance: {
      price: "Free to self-host (BYOK); hosted Rakazo from $15/mo (bring your own AI)",
      whereItRuns: "Docker self-host, Electron desktop + Expo mobile, or Rakazo Cloud",
      models: "Bring your own ChatGPT/Claude plan, API keys or local models",
      sourceCode: "Apache-2.0 open source on GitHub",
    },
    matrix: {
      license: "Apache-2.0",
      runsLocally: "Yes (Docker / Desktop)",
      bringYourOwnAi: "Yes (required)",
      startingPrice: "$0 self-host / $15/mo BYOK",
      computerUse: "Docker / cloud sandboxes",
    },
    chooseAcestes: [
      "You want Acestes Cloud to include your AI models ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium inside the $20/month plan) instead of paying $15/month plus separate AI bills.",
      "You want native real-screen desktop computer use on Windows, Mac and Linux without installing Docker first.",
      "You manage servers over SSH/SFTP, want Coding and Bots modes, push-to-talk voice and multi-PC fleet sync.",
      "You want 187+ built-in connectors ready out of the box without configuring Composio or Pipedream.",
    ],
    chooseCompetitor: [
      "You specifically want an Apache-2.0 server you self-host via Docker for a team, with EU hosted cloud options.",
      "You want a dedicated native mobile app (Expo) and WhatsApp or iMessage via Sendblue connectors.",
      "You already prefer Markdown routines and Composio or Pipedream connector catalogs.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Native desktop app and hosted Cloud workspace for personal AI bots, real desktop use, coding and SSH servers.",
        competitor: "Open source chat-first app for persistent AI bots with Docker sandboxes, Markdown routines and web/desktop/mobile clients.",
      },
      {
        topic: "Desktop setup",
        acestes: "Standalone Windows, Mac and Linux installer. Runs directly on your machine with no Docker required.",
        competitor: "Docker installer or Electron desktop local stack (Docker is the default local computer).",
      },
      {
        topic: "Hosted Cloud pricing",
        acestes: "$20/month Pro includes a persistent Cloud computer AND $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium ($100/mo Max includes 5x).",
        competitor: "Hosted plans start at $15/month, and you still bring your own ChatGPT/Claude subscription or API keys on top.",
      },
      {
        topic: "Real desktop and servers",
        acestes: "Built-in real-screen desktop control on Windows/Mac/Linux, SSH/SFTP host inventory, multi-PC fleet handoff and push-to-talk voice.",
        competitor: "Default local Docker or remote E2B/Daytona/CreateOS/Boat containers; explicit host desktop provider is optional.",
      },
      {
        topic: "Connectors and channels",
        acestes: "187+ curated connectors + live MCP registry; Telegram, Discord, Slack and Matrix.",
        competitor: "Composio, Pipedream Connect, Treg, MCP and OpenAPI; Slack, Teams, WhatsApp, Telegram, iMessage via Sendblue and Feishu/Lark.",
      },
      {
        topic: "License",
        acestes: "Fair-code open source on GitHub ($0 forever on Desktop).",
        competitor: "Apache-2.0 open source on GitHub by Inbox Zero Inc.",
      },
    ],
    whySwitch: [
      {
        title: "Cloud includes the AI models too",
        body: "Pay $20/month on Acestes Cloud and get both a persistent Cloud computer and $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium included.",
      },
      {
        title: "No Docker needed on your desktop",
        body: "Acestes Desktop installs cleanly on Windows, macOS and Linux and drives your real apps and SSH servers right away.",
      },
      {
        title: "Built for coding, IT and everyday bots",
        body: "Switch between Coding mode diffs, SSH terminals, multi-PC fleets and autonomous bots in one native app.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes Cloud require me to bring my own AI subscription like Rakazo?",
        a: "No. Acestes Cloud includes $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium on Pro ($20/month) and 5x that on Max ($100/month). On Acestes Desktop ($0), you can bring any AI account or local model.",
      },
      {
        q: "Do I need Docker installed to run Acestes Desktop?",
        a: "No. Acestes Desktop runs natively on Windows, macOS and Linux without Docker.",
      },
      {
        q: "Can Acestes manage multiple computers and SSH servers?",
        a: "Yes. Acestes includes saved SSH hosts, SFTP, multi-host fan-out and multi-PC fleet handoff out of the box.",
      },
    ],
    sources: [
      { label: "Rakazo homepage", url: "https://rakazo.com/" },
      { label: "Rakazo on GitHub", url: "https://github.com/elie222/rakazo" },
    ],
    related: ["openclaw", "hermes", "grok-bot", "dots", "muse", "manus"],
  },
  {
    slug: "paperclip",
    name: "Paperclip",
    shortName: "Paperclip",
    maker: "Paperclip AI",
    category: "Open source",
    accent: "#eab308",
    metaTitle: "Paperclip AI Alternative: Acestes vs Paperclip | Acestes",
    metaDescription:
      "Compare Acestes and Paperclip side by side. Get a built-in Tasks board and multi-bot group chats inside a fast desktop and Cloud app without managing an org-chart server.",
    cardSummary: "MIT org-chart and Kanban control plane for agent harnesses, compared with Acestes.",
    heroLead:
      "Paperclip is an MIT-licensed self-hosted control plane that models multiple AI agents like a company with org charts, Kanban issues, heartbeats and budgets. Acestes gives you a direct desktop and Cloud workspace with its own built-in Kanban Tasks board, multi-bot group chats with @mentions and handoffs, plus real-screen computer use and SSH servers.",
    glance: {
      price: "Free MIT software (you pay underlying models and hosting)",
      whereItRuns: "Self-hosted server and web dashboard",
      models: "Plugs into Claude Code, Codex and API models via adapters",
      sourceCode: "MIT code on GitHub",
    },
    matrix: {
      license: "MIT (code)",
      runsLocally: "Yes (self-hosted server)",
      bringYourOwnAi: "Yes",
      startingPrice: "$0 (self-hosted)",
      computerUse: "Via underlying harnesses",
    },
    chooseAcestes: [
      "You want both direct chat (including multi-bot group rooms with @mentions) and a built-in Kanban Tasks board in one app.",
      "You want built-in real-screen desktop computer use, SSH terminals, Playwright browser and 187+ connectors.",
      "You want a standalone desktop app on Windows, Mac or Linux plus an optional $20/month hosted Cloud plan.",
      "You want chained task plans, background workers and bot-to-bot handoffs without self-hosting a company org chart.",
    ],
    chooseCompetitor: [
      "You specifically want an org-chart and Kanban issue tracker with heartbeat loops and per-role budgets for fleets of coding agents.",
      "You want an MIT-licensed web control plane purely to orchestrate external harnesses like Claude Code and Codex.",
    ],
    rows: [
      {
        topic: "Product shape",
        acestes: "Direct desktop and Cloud workspace for chat, voice, Coding mode, real computer use, SSH servers and scheduled jobs.",
        competitor: "Control plane that organizes multiple AI agents into company org charts, roles, Kanban issues, heartbeats and budgets.",
      },
      {
        topic: "Setup and hosting",
        acestes: "Download the native Desktop app ($0) or open Acestes Cloud in your browser ($20/month with AI included).",
        competitor: "Self-hosted server and web dashboard run from GitHub (paperclipai/paperclip).",
      },
      {
        topic: "Models and runtimes",
        acestes: "Drives Claude Code, Codex, Grok, Gemini, Cursor, OpenRouter and local models directly inside the app.",
        competitor: "Orchestration layer that plugs into Claude Code, OpenAI Codex and API models through adapters.",
      },
      {
        topic: "Built-in computer and tools",
        acestes: "Real-screen desktop control, persistent Cloud computers, SSH/SFTP, Playwright browser and 187+ curated connectors.",
        competitor: "Relies on the underlying agent runtimes, MCP tools and plugins configured in your workspace.",
      },
      {
        topic: "Multi-agent work",
        acestes: "Built-in Kanban Tasks board with dependencies, multi-bot group chats with @mentions and handoffs, subagents, and multi-host fan-out.",
        competitor: "Formal role hierarchy, issue assignments, approvals and budget controls in a web dashboard.",
      },
      {
        topic: "Daily surface",
        acestes: "Native desktop app, Cloud browser workspace, Telegram, Discord, Slack and Matrix.",
        competitor: "Web dashboard centered on org charts, issues and agent budgets.",
      },
    ],
    whySwitch: [
      {
        title: "Just tell a bot what to do",
        body: "Skip setting up org charts and ticket boards when you simply want work finished on your computer or servers.",
      },
      {
        title: "Batteries included for computers and apps",
        body: "Desktop screen control, Cloud computers, SSH terminals and 187+ connectors work right out of the box.",
      },
      {
        title: "Desktop free, Cloud ready",
        body: "Install on your own PC in seconds, or move to Acestes Cloud for 24/7 uptime with AI included.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes run multiple agents in parallel like Paperclip?",
        a: "Yes. Acestes includes a shared Kanban Tasks board (Queued, Running, Needs you, Done) with task dependencies, multi-bot group chats with @mentions and handoffs, and multi-host fan-out.",
      },
      {
        q: "Does Acestes work with Claude Code and Codex too?",
        a: "Yes. Acestes Desktop runs right on top of Claude Code, Codex, Cursor, Grok and local models, adding memory, schedules, SSH and computer use.",
      },
      {
        q: "Do I have to host a server to use Acestes?",
        a: "No. Acestes Desktop runs directly as a native app on your computer, and Acestes Cloud handles hosting if you want 24/7 bots in the browser.",
      },
    ],
    sources: [
      { label: "Paperclip website", url: "https://paperclip.ing/" },
      { label: "Paperclip on GitHub", url: "https://github.com/paperclipai/paperclip" },
      { label: "Paperclip documentation repository", url: "https://github.com/paperclipai/paperclip-docs" },
    ],
    related: ["openclaw", "hermes", "rakazo", "devin", "claude-cowork", "viktor"],
  },
  {
    slug: "devin",
    name: "Devin",
    shortName: "Devin",
    maker: "Cognition",
    category: "Work and coding",
    accent: "#2563eb",
    metaTitle: "Open Source Devin Alternative: Acestes vs Devin | Acestes",
    metaDescription:
      "Compare Acestes and Devin by Cognition. Run free locally on your own repos and servers, bring any AI model, or use Acestes Cloud from $20/mo.",
    cardSummary: "Cognition's autonomous software engineering agent, compared with Acestes Coding & Bots.",
    heroLead:
      "Devin is Cognition's proprietary cloud software engineering agent with sessions, Review and DeepWiki, priced from $20/month Pro up to $200/month Max and ACU-billed Enterprise tiers. Acestes is free on your own computer for Coding mode, servers and desktop apps, lets you pick any model, and handles non-coding personal bot jobs too.",
    glance: {
      price: "Free tier; Pro $20/mo; Teams $80+/mo; Max $200/mo; Enterprise ACUs",
      whereItRuns: "Cognition-managed cloud developer environment",
      models: "Managed by Cognition (no BYOK)",
      sourceCode: "Closed source platform",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "Desktop client / cloud env",
      bringYourOwnAi: "No (Cognition managed)",
      startingPrice: "Free / $20/mo / $200/mo",
      computerUse: "Cloud dev shell + browser",
    },
    chooseAcestes: [
      "You want Coding mode on your own local repos and SSH servers at $0 using your existing Claude, Codex, Grok or Gemini accounts.",
      "You want one agent platform that handles software engineering AND server ops, desktop apps, research and daily routines.",
      "You want open source code on GitHub and transparent $20/month or $100/month Cloud plans instead of ACU metering.",
      "You want real-screen desktop computer use on Windows, Mac and Linux.",
    ],
    chooseCompetitor: [
      "You want Cognition's specialized PR review, DeepWiki repo indexing and Enterprise/Federal engineering deployment.",
      "Your team only wants an asynchronous cloud software engineer plugged into GitHub, Linear and Slack.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Coding mode plus general-purpose AI bots for local repos, SSH servers, desktop apps, browsers and schedules.",
        competitor: "Autonomous software engineering agent with Devin sessions, CLI, Desktop, Review and DeepWiki.",
      },
      {
        topic: "Price",
        acestes: "$0 forever on Desktop. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month ($250 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium).",
        competitor: "Limited free tier, Pro $20/month, Teams from $80/month, Max $200/month and Enterprise billed in ACUs.",
      },
      {
        topic: "AI models",
        acestes: "Bring Claude Code, Codex, Grok, Gemini, Cursor, OpenRouter or local models. Switch per project or bot.",
        competitor: "Managed by Cognition; you cannot plug in your own model keys.",
      },
      {
        topic: "Where code runs",
        acestes: "Directly on your local PC, over SSH on your own servers, or on a persistent Acestes Cloud computer with live HTTPS previews.",
        competitor: "Managed cloud developer environment with shell, editor and browser.",
      },
      {
        topic: "Beyond coding",
        acestes: "Real desktop computer use, IT ops, backups, monitoring, inbox briefings and 187+ connectors.",
        competitor: "Focused specifically on software engineering workflows across GitHub, Slack, Linear and MCP.",
      },
      {
        topic: "Source code",
        acestes: "Fair-code open source on GitHub.",
        competitor: "Closed source commercial platform by Cognition.",
      },
    ],
    whySwitch: [
      {
        title: "Code locally for free on any frontier model",
        body: "Use Claude Code, Codex, Grok or Gemini inside Acestes Desktop with zero ACU meter and zero seat fee.",
      },
      {
        title: "Half the price of Devin Max on Cloud",
        body: "Acestes Cloud Max is $100/month with $250 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium and a persistent Cloud computer.",
      },
      {
        title: "Works after the PR is merged too",
        body: "Deploy over SSH, inspect live logs, test desktop UIs and keep monitoring bots running 24/7.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes have a dedicated coding workflow like Devin?",
        a: "Yes. Acestes Desktop includes a dedicated Coding mode with local file diffs, terminal execution, browser testing and live previews on Acestes Cloud.",
      },
      {
        q: "Can Acestes work directly on my private servers and local repos?",
        a: "Yes. Acestes runs directly on your machine and connects to your servers over SSH/SFTP using keys kept in your encrypted store.",
      },
      {
        q: "Can I use my existing Claude or Codex subscription with Acestes?",
        a: "Yes. Acestes Desktop connects directly to Claude Code, Codex, Cursor, Grok and local models with no extra subscription.",
      },
    ],
    sources: [
      { label: "Devin homepage", url: "https://devin.ai/" },
      { label: "Devin documentation", url: "https://docs.devin.ai/" },
      { label: "Cognition", url: "https://cognition.ai/" },
    ],
    related: ["manus", "claude-cowork", "paperclip", "perplexity-teammates", "openclaw", "rakazo"],
  },
  {
    slug: "lindy",
    name: "Lindy",
    shortName: "Lindy",
    maker: "Lindy",
    category: "Work and coding",
    accent: "#8b5cf6",
    metaTitle: "Lindy AI Alternative: Acestes vs Lindy | Acestes",
    metaDescription:
      "Compare Acestes and Lindy AI side by side. Skip $49.99/user/month expiring credit packs with free open source desktop software or $20/mo Acestes Cloud.",
    cardSummary: "Hosted no-code AI workflow builder from $49.99/user/month, compared with Acestes.",
    heroLead:
      "Lindy is a hosted no-code AI agent builder for email, CRM and support automations, priced from $49.99/user/month with 5,000 monthly credits that do not roll over. Acestes lets you describe jobs in plain language, gives every bot a real computer, and starts free on Desktop or $20/month in Acestes Cloud.",
    glance: {
      price: "Free trial; Team from $49.99/user/month (5,000 monthly credits)",
      whereItRuns: "Hosted SaaS web builder and Chrome extension",
      models: "Pick OpenAI, Claude, Gemini or DeepSeek on Lindy credits",
      sourceCode: "Closed source SaaS",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (SaaS)",
      bringYourOwnAi: "No (Lindy credits)",
      startingPrice: "$49.99/user/mo",
      computerUse: "SaaS integrations + Chrome ext",
    },
    chooseAcestes: [
      "You want to avoid $49.99/user/month seat pricing and expiring credit packs.",
      "You want bots that can use a real computer (desktop apps, browser, files, terminal and SSH) instead of brittle no-code flowcharts.",
      "You want free open source desktop software using your own AI accounts, or $20/month Cloud with AI included.",
      "You want to manage bots from Desktop, browser, Telegram, Discord, Slack or Matrix.",
    ],
    chooseCompetitor: [
      "You prefer a drag-and-drop visual workflow builder with pre-built templates for sales, CRM and support teams.",
      "You want a hosted Chrome extension and webhook automation platform managed completely in the browser.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Open source desktop app and Cloud workspace for AI bots that use real computers, browsers, terminals and connectors.",
        competitor: "Hosted no-code AI agent builder for email, calendar, CRM, support and multi-app automations.",
      },
      {
        topic: "Price and credits",
        acestes: "$0 forever on Desktop. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month.",
        competitor: "Free trial, then Team from $49.99/user/month with 5,000 shared monthly credits (credits do not roll over; top-ups extra).",
      },
      {
        topic: "AI models",
        acestes: "Bring your own Claude, Codex, Grok, Gemini, OpenRouter or local models with zero markup, or use bundled Cloud models.",
        competitor: "Choose OpenAI, Claude, Gemini or DeepSeek per task billed against Lindy credits.",
      },
      {
        topic: "Tools and computer",
        acestes: "Real-screen desktop control, persistent Cloud computers, Playwright browser, SSH terminals and 187+ connectors + MCP.",
        competitor: "SaaS catalog across email, calendar, Slack, CRMs, webhooks and Chrome extension.",
      },
      {
        topic: "Where you use it",
        acestes: "Windows, Mac and Linux desktop app, any browser on Cloud, Telegram, Discord, Slack and Matrix.",
        competitor: "Web app, Slack, iMessage and Chrome extension.",
      },
      {
        topic: "Source code",
        acestes: "Fair-code open source on GitHub.",
        competitor: "Proprietary hosted SaaS.",
      },
    ],
    whySwitch: [
      {
        title: "No $49.99/seat fee or expiring credits",
        body: "Run unlimited bots free on Acestes Desktop with your own models, or start on Acestes Cloud at $20/month.",
      },
      {
        title: "Works even when an app has no API",
        body: "When a tool lacks a webhook or connector, Acestes simply opens it in a browser or on the desktop and finishes the job.",
      },
      {
        title: "Plain instructions instead of fragile flowcharts",
        body: "Describe what you want done in plain English, pick a template and adjust the rules anytime.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes have ready-made templates like Lindy?",
        a: "Yes. Acestes includes ready-made agent templates for briefings, helpdesk triage, server maintenance, backups, coding and monitoring that you can copy and customize.",
      },
      {
        q: "Can Acestes connect to HubSpot, Slack, Gmail and Notion?",
        a: "Yes. Acestes includes 187+ curated connectors plus live search across the official MCP registry.",
      },
      {
        q: "Do I have to pay per seat for Acestes?",
        a: "No. Acestes Desktop is $0 forever on your own computer, and Acestes Cloud plans start at $20/month.",
      },
    ],
    sources: [
      { label: "Lindy homepage", url: "https://www.lindy.ai/" },
      { label: "Lindy pricing", url: "https://www.lindy.ai/pricing" },
    ],
    related: ["viktor", "town", "manus", "perplexity-teammates", "claude-cowork", "rakazo"],
  },
  {
    slug: "viktor",
    name: "Viktor",
    shortName: "Viktor",
    maker: "Zeta Labs",
    category: "Work and coding",
    accent: "#06b6d4",
    metaTitle: "Viktor AI Alternative: Acestes vs Viktor | Acestes",
    metaDescription:
      "Compare Acestes and Viktor by Zeta Labs. Run free on desktop or from $20/mo in Acestes Cloud with your choice of AI models, real desktop control and SSH.",
    cardSummary: "Hosted Slack and Teams AI coworker from $50/month, compared with Acestes Desktop and Cloud.",
    heroLead:
      "Viktor is Zeta Labs's hosted AI coworker that you @mention inside Slack, Microsoft Teams and email, starting at $50/month for 20,000 shared workspace credits after a trial. Acestes gives you Slack, Telegram, Discord and Matrix alongside a dedicated desktop app and Cloud workspace, starting free on Desktop or $20/month in Cloud.",
    glance: {
      price: "$100 trial, then from $50/month (20,000 shared workspace credits)",
      whereItRuns: "Hosted SaaS in Slack, Microsoft Teams and email",
      models: "Managed inside Viktor's credit pool (no model picker)",
      sourceCode: "Closed source SaaS (Zeta Labs)",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (SaaS)",
      bringYourOwnAi: "No (Viktor credits)",
      startingPrice: "$50/mo (20k credits)",
      computerUse: "Cloud compute for tasks",
    },
    chooseAcestes: [
      "You want a dedicated desktop and browser app in addition to Slack, Telegram, Discord and Matrix.",
      "You want to start free on your own computer or $20/month on Cloud rather than $50/month for shared credits.",
      "You want to choose your own AI models (Claude, Gemini, Grok, Codex or local) and inspect the source code on GitHub.",
      "You need real desktop computer use, SSH server access and multi-PC control.",
    ],
    chooseCompetitor: [
      "Your whole team already lives in Slack or Microsoft Teams and wants one shared coworker you @mention in channels.",
      "You want Zeta Labs to manage SaaS business integrations and workspace credits with zero local software.",
    ],
    rows: [
      {
        topic: "Where you use it",
        acestes: "Native Windows, Mac and Linux desktop app, browser on Cloud, plus Slack, Telegram, Discord and Matrix.",
        competitor: "Slack, Microsoft Teams and email only.",
      },
      {
        topic: "Daily experience",
        acestes: "Dedicated workspace with multi-bot group chats (@mentions, silent routing, handoffs), a Kanban Tasks board, live screen view, Coding mode, and SSH terminals.",
        competitor: "Shared coworker you @mention inside team channels or email threads.",
      },
      {
        topic: "Price",
        acestes: "$0 forever on Desktop. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month.",
        competitor: "$100 trial, then from $50/month for 20,000 shared workspace credits.",
      },
      {
        topic: "AI models",
        acestes: "Pick Claude, Gemini, Grok, Codex, OpenRouter or local models per bot.",
        competitor: "Managed inside Viktor's credit pool; no custom model selection.",
      },
      {
        topic: "Computer and tools",
        acestes: "Real desktop computer use, persistent Cloud computers, SSH/SFTP, Playwright browser and 187+ connectors.",
        competitor: "Hosted cloud compute for code and browser tasks plus SaaS business integrations.",
      },
      {
        topic: "Source and hosting",
        acestes: "Fair-code open source on GitHub; run free locally or hosted on Acestes Cloud.",
        competitor: "Closed source SaaS by Zeta Labs; no self-hosting.",
      },
    ],
    whySwitch: [
      {
        title: "More than a Slack bot",
        body: "Chat in Slack or Telegram when you are on the go, and open the full desktop or Cloud screen when you want to see live work.",
      },
      {
        title: "Free on Desktop, $20/month on Cloud",
        body: "Start with zero commitment on your own computer, or run 24/7 on Acestes Cloud for less than half Viktor's starting tier.",
      },
      {
        title: "Pick the exact model you want",
        body: "Use Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium, Grok, Codex or local models instead of an opaque credit pool.",
      },
    ],
    faqs: [
      {
        q: "Can I use Acestes inside Slack like Viktor?",
        a: "Yes. Acestes connects to Slack (as well as Telegram, Discord and Matrix) so you can assign tasks and get updates right in chat.",
      },
      {
        q: "Can Acestes run code and browse the web on a cloud computer?",
        a: "Yes. Every Acestes Cloud account includes a persistent Cloud computer with a live desktop view, browser, terminal and instant HTTPS previews.",
      },
      {
        q: "Is Acestes open source?",
        a: "Yes. The source code is public on GitHub under a fair-code license, and Acestes Desktop is free forever.",
      },
    ],
    sources: [{ label: "Viktor homepage", url: "https://viktor.com/" }],
    related: ["lindy", "town", "perplexity-teammates", "devin", "manus", "rakazo"],
  },
];
