import type { AlternativeBaseItem } from "./alternatives-types";

export const hostedAlternatives: AlternativeBaseItem[] = [
  {
    slug: "dots",
    name: "OpenAI Dots",
    shortName: "Dots",
    maker: "OpenAI",
    category: "Hosted agents",
    brandIcon: "openai",
    accent: "#10a37f",
    featured: true,
    metaTitle: "OpenAI Dots Alternative: Acestes vs Dots | Acestes",
    metaDescription:
      "Compare Acestes and OpenAI Dots side by side. Runs on your own computer for free or in Acestes Cloud from $20/mo, with any AI model and open source code on GitHub.",
    cardSummary: "OpenAI's always-on cloud agents, compared with Acestes on your own PC or Cloud computer.",
    heroLead:
      "OpenAI Dots gives eligible ChatGPT Pro and Business Premium subscribers an always-on agent running on OpenAI's cloud with GPT-6 Astra. Acestes lets you run personal bots free on your own computer or from $20/month in Acestes Cloud, with any model you pick.",
    glance: {
      price: "Included with eligible ChatGPT Pro, Business Premium or Enterprise plans",
      whereItRuns: "OpenAI-hosted cloud computer per dot",
      models: "GPT-6 Astra only",
      sourceCode: "Closed source hosted product",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (cloud only)",
      bringYourOwnAi: "No (GPT-6 Astra)",
      startingPrice: "ChatGPT Pro / Business Premium",
      computerUse: "OpenAI cloud computer",
    },
    chooseAcestes: [
      "You want an agent that can click, type and work directly inside apps on your own Windows, Mac or Linux computer.",
      "You want to pick Grok, Claude, Codex, Gemini or local models instead of being locked to one provider.",
      "You want free desktop software with public source code on GitHub, or Cloud plans starting at $20/month with AI included.",
      "You need direct SSH access to your servers and one place to manage several machines.",
    ],
    chooseCompetitor: [
      "You already pay for ChatGPT Pro or Business Premium and want a dot tied into your ChatGPT permissions.",
      "You want OpenAI's 4,000+ plugin directory shared directly with your existing ChatGPT account.",
      "You prefer a fully managed OpenAI service with built-in Custom Rules and Activity View.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Personal AI bots on your desktop or in your browser that work across your apps, files, servers and chat channels.",
        competitor: "Always-on agents from OpenAI that learn from feedback and keep working toward ongoing goals.",
      },
      {
        topic: "Where it runs",
        acestes: "Free on your own Windows, Mac or Linux computer, or on a persistent Acestes Cloud computer you can watch live.",
        competitor: "Each dot runs on a cloud computer operated by OpenAI. No local desktop install.",
      },
      {
        topic: "Price",
        acestes: "Free forever on Desktop with your own AI accounts. Acestes Cloud starts at $20/month with $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium included.",
        competitor: "First dot is included with eligible ChatGPT Pro, Business Premium and Enterprise plans. Not available to users under 18.",
      },
      {
        topic: "AI models",
        acestes: "Use Grok, Claude, Codex, Gemini, OpenRouter or local Ollama and LM Studio models. Switch anytime per bot.",
        competitor: "Runs on GPT-6 Astra as announced by OpenAI. You cannot bring another model provider.",
      },
      {
        topic: "Computers and apps",
        acestes: "Controls real desktop apps on your PC, connects to your servers over SSH, drives a browser and runs Cloud computers.",
        competitor: "Uses its own cloud computer and browser, plus 4,000+ plugins shared with ChatGPT and optional Slack accounts.",
      },
      {
        topic: "Ongoing work",
        acestes: "Persistent memory, scheduled jobs, background tasks, subagents and 24/7 bots on Telegram, Discord, Slack and Matrix.",
        competitor: "Works in the background and runs proactive research across permitted sources, saving private notes.",
      },
      {
        topic: "Control and source",
        acestes: "Source code is public on GitHub. You decide how freely each bot runs, and blocked commands never execute.",
        competitor: "Closed source. Built-in rules and Custom Rules define what a dot can do, and core safety checks stay on.",
      },
    ],
    whySwitch: [
      {
        title: "No expensive tier required",
        body: "Run Acestes free on your own computer using the AI accounts you already have, or start on Acestes Cloud at $20/month.",
      },
      {
        title: "Works on your real machine",
        body: "Acestes reaches your local files, real desktop apps and SSH servers directly, not only an isolated cloud box.",
      },
      {
        title: "Any AI model you prefer",
        body: "Switch between Claude, Gemini, Grok, OpenAI Codex or local models whenever a better one ships.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes keep working when my laptop is closed like OpenAI Dots?",
        a: "Yes. Acestes Cloud gives your bots their own persistent Cloud computer and keeps scheduled jobs and Telegram bots running 24/7 even when your laptop is off.",
      },
      {
        q: "Can I still use OpenAI models inside Acestes?",
        a: "Yes. Acestes Desktop connects directly to your existing OpenAI Codex or ChatGPT sign-in and OpenAI API keys, alongside Claude, Grok, Gemini and local models.",
      },
      {
        q: "Does Acestes work with my own servers and local apps?",
        a: "Yes. Unlike Dots, Acestes Desktop runs right on Windows, macOS and Linux, drives apps on your screen and connects to remote servers over SSH.",
      },
    ],
    sources: [
      { label: "OpenAI: Introducing dots (September 29, 2026)", url: "https://openai.com/index/introducing-dots/" },
      {
        label: "OpenAI Help Center: Dots privacy, security and safety FAQs",
        url: "https://help.openai.com/en/articles/20001529-dots-privacy-security-and-safety-faqs",
      },
      {
        label: "OpenAI Help Center: Getting started with your dot",
        url: "https://help.openai.com/en/articles/20001530-getting-started-with-your-dot",
      },
    ],
    related: ["muse", "claude-duet", "grok-bot", "manus", "openclaw", "rakazo"],
  },
  {
    slug: "muse",
    name: "Meta Muse",
    shortName: "Muse",
    maker: "Meta",
    category: "Hosted agents",
    brandIcon: "meta",
    accent: "#0081fb",
    featured: true,
    metaTitle: "Meta Muse Alternative: Acestes vs Muse | Acestes",
    metaDescription:
      "Compare Acestes and Meta Muse side by side. Available worldwide on Windows, Mac, Linux and Cloud with any AI model and open source code on GitHub.",
    cardSummary: "Meta's hosted personal agent on Muse Secure VM, compared with Acestes anywhere in the world.",
    heroLead:
      "Meta Muse is Meta's personal AI agent running on Muse Spark and a Meta-operated cloud machine, rolling out in select countries via the Muse app and WhatsApp. Acestes works worldwide right now on Windows, Mac, Linux and in your browser, with your choice of AI models.",
    glance: {
      price: "Not publicly listed in Meta's launch posts",
      whereItRuns: "Meta's Muse Secure VM + Muse for Mac; rolling out in US, Canada, Singapore, Australia",
      models: "Meta Muse Spark",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "Mac app only",
      bringYourOwnAi: "No (Muse Spark)",
      startingPrice: "Regional rollout",
      computerUse: "Muse Secure VM + Mac",
    },
    chooseAcestes: [
      "You want an agent available in any country today across Windows, macOS, Linux and the web.",
      "You want to run Claude, Gemini, Grok, Codex or local models rather than relying on Muse Spark alone.",
      "You want public source code on GitHub and passwords kept in your own encrypted keychain.",
      "You want both real desktop control on Windows/Mac/Linux and SSH server tools in one app.",
    ],
    chooseCompetitor: [
      "You live in a supported rollout region and want a consumer agent built into WhatsApp and future Meta AI glasses.",
      "You want Meta's shopping and consumer connectors with Meta handling hosting end to end.",
      "You primarily use iOS, Android or Mac and prefer Meta's voice mode.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Open source desktop app and hosted Cloud workspace for personal AI bots that handle real work on computers and servers.",
        competitor: "Meta's personal AI agent designed to take on tasks and longer-term goals beyond single-turn chat.",
      },
      {
        topic: "Availability and platforms",
        acestes: "Available worldwide now on Windows, macOS, Linux and any web browser, plus Telegram, Discord, Slack and Matrix.",
        competitor: "Announced for US, Canada, Singapore and Australia across iOS, Android, WhatsApp, muse.ai, Mac and upcoming AI glasses.",
      },
      {
        topic: "Where it runs",
        acestes: "Free locally on your own computer, or on your own persistent Acestes Cloud computer.",
        competitor: "Runs on Meta's Muse Secure VM in the cloud, with Muse for Mac able to drive Mac apps with permission.",
      },
      {
        topic: "AI models",
        acestes: "Grok, Claude, Codex, Gemini, OpenRouter or local models on Desktop; GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium bundled in Cloud.",
        competitor: "Powered by Meta's Muse Spark model. No option to plug in outside models.",
      },
      {
        topic: "Computers and tools",
        acestes: "Real-screen desktop use on Windows/Mac/Linux, Cloud computers, Playwright browser, SSH terminals and 187+ connectors.",
        competitor: "Browser on Muse Secure VM for forms, email and travel, plus Meta-published and custom connectors.",
      },
      {
        topic: "Control and privacy",
        acestes: "Public source on GitHub, encrypted local secrets and user-chosen autonomy levels per agent.",
        competitor: "Meta says VM data is not shared with ad systems and lets you opt out of training, with prompts before sensitive actions.",
      },
    ],
    whySwitch: [
      {
        title: "No regional waitlist",
        body: "Download Acestes Desktop free anywhere in the world, or launch Acestes Cloud in your browser right away.",
      },
      {
        title: "Windows, Mac and Linux",
        body: "Muse's desktop app targets Mac; Acestes runs natively on Windows, macOS and Linux and links multiple PCs together.",
      },
      {
        title: "You own your setup",
        body: "Inspect the source code on GitHub, keep secrets encrypted and switch models anytime without lock-in.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes work outside the US and Canada?",
        a: "Yes. Both Acestes Desktop and Acestes Cloud work worldwide without country waitlists.",
      },
      {
        q: "Can Acestes drive desktop apps on Windows and Linux too?",
        a: "Yes. Acestes Desktop controls real windows, browsers and apps on Windows, macOS and Linux, and Acestes Cloud includes its own persistent Cloud computer.",
      },
      {
        q: "How does Acestes handle my passwords and API keys?",
        a: "Secrets are stored encrypted in your keychain and substituted only when needed, so raw passwords never appear in model prompts.",
      },
    ],
    sources: [
      { label: "Meta: Introducing Muse (September 8, 2026)", url: "https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/" },
      { label: "Meta: Connect 2026 recap (September 23, 2026)", url: "https://www.meta.com/blog/meta-connect-2026-everything-we-announced/" },
      { label: "Meta: Muse for Small Business (September 29, 2026)", url: "https://about.fb.com/news/2026/09/introducing-muse-small-business/" },
      {
        label: "Meta: Muse availability in Singapore",
        url: "https://about.fb.com/news/2026/10/muse-is-now-available-in-singapore-the-worlds-first-personal-ai-agent-built-for-everyone/",
      },
      {
        label: "Meta: Muse availability in Australia",
        url: "https://about.fb.com/news/2026/11/muse-is-now-available-in-australia/",
      },
    ],
    related: ["dots", "claude-duet", "grok-bot", "hark", "instinct", "rakazo"],
  },
  {
    slug: "grok-bot",
    name: "Grok Bot",
    shortName: "Grok Bot",
    maker: "xAI",
    category: "Hosted agents",
    brandIcon: "grok",
    accent: "#a78bfa",
    featured: true,
    metaTitle: "Open Source Grok Bot Alternative: Acestes vs Grok Bot | Acestes",
    metaDescription:
      "Compare Acestes and xAI's Grok Bot side by side. Run a free open source Grok bot on your own computer, or start on Acestes Cloud from $20/mo with any model.",
    cardSummary: "xAI's hosted Grok Bot on The X Subscription, compared with Acestes's free open source Grok bot.",
    heroLead:
      "Grok Bot is xAI's hosted bot product included with Premium ($30/month) and higher tiers on The X Subscription, running on US cloud computers with xAI choosing the model. Acestes is a free open source Grok bot you can run locally on your PC or in Acestes Cloud from $20/month with Grok, Claude, Codex or Gemini.",
    glance: {
      price: "From $30/month (Premium on The X Subscription)",
      whereItRuns: "Hosted US cloud computers, with optional local commands",
      models: "Chosen by Grok Bot (no model picker)",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "Optional local commands",
      bringYourOwnAi: "No (xAI managed)",
      startingPrice: "$30/mo (X Premium)",
      computerUse: "Hosted cloud computer",
    },
    chooseAcestes: [
      "You want an open source Grok bot you can inspect on GitHub and run free on your own computer.",
      "You want to pair Grok with Claude, Codex, Gemini or local models instead of being tied to one model.",
      "You want to message your bot from Telegram, Discord, Slack or Matrix without upgrading to Team tiers.",
      "You want full desktop computer use, SSH server management and Cloud plans starting at $20/month instead of $30/month.",
    ],
    chooseCompetitor: [
      "You already pay for Premium, Super or Ultra on The X Subscription and want bots native to X Chat.",
      "You want xAI to host everything inside US data residency with Team Bots for Slack and Teams.",
      "You do not need other model providers or local desktop automation.",
    ],
    rows: [
      {
        topic: "Source code",
        acestes: "Public fair-code source on GitHub. Download and run on your own machine for free.",
        competitor: "Not published for the Grok Bot service (Grok Build is a separate open source CLI).",
      },
      {
        topic: "Price",
        acestes: "$0 forever on Acestes Desktop. Acestes Cloud starts at $20/month with $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium included.",
        competitor: "Starts at $30/month with Premium on The X Subscription (plus Super and Ultra tiers). Not in the $8 Plus or Free plan.",
      },
      {
        topic: "AI models",
        acestes: "Use Grok via Grok Build or OpenRouter, plus Claude, Codex, Gemini and local Ollama models. Pick per bot.",
        competitor: "Model is selected automatically by Grok Bot with no model picker.",
      },
      {
        topic: "Where it runs",
        acestes: "Directly on your Windows, Mac or Linux computer, across your SSH servers, or on an Acestes Cloud computer.",
        competitor: "Hosted cloud computers in the US, with optional commands run on your machine.",
      },
      {
        topic: "Messaging apps",
        acestes: "Desktop app, browser on Cloud, plus Telegram, Discord, Slack and Matrix on every plan.",
        competitor: "Desktop and mobile apps, X Chat and email; Slack and Microsoft Teams on Team Bots.",
      },
      {
        topic: "Control and autonomy",
        acestes: "You set each agent's permission level from read-only to fully autonomous, with a hard command blocklist.",
        competitor: "Named bots with routines and approval prompts managed by xAI.",
      },
    ],
    whySwitch: [
      {
        title: "Open source Grok bot, $0 on desktop",
        body: "Connect Grok Build or OpenRouter in minutes without paying $30/month for an X bundle you may not use.",
      },
      {
        title: "Mix Grok with Claude, Codex and Gemini",
        body: "Use Grok for fast tasks and Claude or Gemini for deep coding or research inside the same workspace.",
      },
      {
        title: "Telegram, Discord, Slack and Matrix included",
        body: "Reach your bots from your phone on every plan, including the free desktop app and $20/month Cloud.",
      },
    ],
    faqs: [
      {
        q: "Is Grok Bot open source?",
        a: "No. While xAI published Grok Build separately, the Grok Bot service itself is closed source and hosted. Acestes publishes its source on GitHub and lets you run a Grok bot on your own machine.",
      },
      {
        q: "How do I run a Grok bot in Acestes?",
        a: "Install Acestes Desktop for free, connect Grok Build or an OpenRouter key, pick Grok for your agent, and pair Telegram or Discord if you want to message it from your phone.",
      },
      {
        q: "Is Acestes Cloud cheaper than Grok Bot?",
        a: "Acestes Cloud Pro starts at $20/month (versus $30/month for X Premium) and includes its own Cloud computer plus $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium every month.",
      },
    ],
    sources: [
      { label: "xAI Docs: Grok Bot FAQ", url: "https://docs.x.ai/grok-bot/faq" },
      { label: "xAI Docs: Grok Bot Security", url: "https://docs.x.ai/grok-bot/security" },
      { label: "xAI Docs: Grok Bot for Teams and Enterprises", url: "https://docs.x.ai/grok-bot/teams-and-enterprises" },
      { label: "xAI: Grok Build on GitHub", url: "https://github.com/xai-org/grok-build" },
    ],
    related: ["dots", "claude-duet", "openclaw", "rakazo", "hermes", "manus"],
  },
  {
    slug: "claude-duet",
    name: "Claude Duet",
    shortName: "Claude Duet",
    maker: "Anthropic",
    category: "Hosted agents",
    brandIcon: "claude",
    accent: "#d97757",
    metaTitle: "Claude Duet Alternative: Acestes vs Claude Duet | Acestes",
    metaDescription:
      "Compare Acestes and Anthropic's Claude Duet. Watch and control your Cloud computer live, pick any model, and run without a US waitlist.",
    cardSummary: "Anthropic's proactive US-waitlist assistant, compared with Acestes Desktop and Cloud.",
    heroLead:
      "Claude Duet is Anthropic's proactive personal agent with one ongoing thread and a hidden cloud browser, currently available from a US waitlist on Claude Pro and Max. Acestes works worldwide today, lets you watch and take over its Cloud computer live, and runs multiple specialized bots on any model.",
    glance: {
      price: "Included with Claude Pro ($20/mo) and Max (from $100/mo), US waitlist",
      whereItRuns: "Anthropic cloud VM (you cannot watch or take over its browser)",
      models: "Claude Opus 5.5 only (no model choice)",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (cloud only)",
      bringYourOwnAi: "No (Claude Opus 5.5)",
      startingPrice: "$20/mo (US waitlist)",
      computerUse: "Hidden cloud browser",
    },
    chooseAcestes: [
      "You want to watch your agent work on screen live and jump in whenever you want, rather than a hidden browser.",
      "You want separate bots for separate jobs (coding, servers, inbox, research) instead of one single thread.",
      "You want to use Claude Opus 5.6 and Sonnet 5.6 alongside Gemini Neon, Gemini Helium, Grok, Codex or local models, with no US-only waitlist.",
      "You want an app that also runs free on your own Windows, Mac or Linux PC and connects to SSH servers.",
    ],
    chooseCompetitor: [
      "You are in the US on Claude Pro or Max and want one simple ongoing thread tied into Claude's 6,000+ connectors.",
      "You want Anthropic's built-in shopping flow using Link by Stripe or Shop Pay virtual cards.",
      "You only need Claude Opus 5.5 and prefer mobile iOS/Android check-ins inside Anthropic's ecosystem.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Multiple named AI bots on desktop or Cloud, each with its own memory, tools, schedules and chat history.",
        competitor: "Standalone Anthropic app with one ongoing text or voice thread, morning briefs and periodic account check-ins.",
      },
      {
        topic: "Live computer visibility",
        acestes: "Watch your Cloud computer live next to chat and take control anytime, or let Desktop work right on your real screen.",
        competitor: "Runs on an Anthropic cloud VM with a browser. Anthropic's help center notes you cannot watch or take over that browser.",
      },
      {
        topic: "Availability and price",
        acestes: "Available worldwide now. Free on Desktop; Acestes Cloud is $20/month (with $50 of Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium or GPT 6.3 Astra included) or $100/month.",
        competitor: "US waitlist on Claude Pro ($20/month) and Max (from $100/month). Usage counts against your Claude plan limits.",
      },
      {
        topic: "AI models",
        acestes: "Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium, Grok, Codex, OpenRouter or local models. Choose per agent.",
        competitor: "Fixed to Claude Opus 5.5 with no model switcher.",
      },
      {
        topic: "Tools and connectors",
        acestes: "187+ curated connectors, live MCP registry, Playwright browser, SSH terminals, SFTP and real desktop apps.",
        competitor: "Claude's connector catalog (Gmail, Calendar, Drive, Slack, QuickBooks, HubSpot, Docusign, Calendly); Microsoft 365 not yet available.",
      },
      {
        topic: "Control and source",
        acestes: "Public source on GitHub. Choose whether each bot runs freely or checks in before changes.",
        competitor: "Closed source. Always asks before sending messages, paying, signing or deleting, and blocks certain financial actions.",
      },
    ],
    whySwitch: [
      {
        title: "Watch the screen, take over anytime",
        body: "Acestes shows your Cloud computer right beside the chat so you can see every click and step in when needed.",
      },
      {
        title: "$50 of frontier AI for $20/month",
        body: "Acestes Cloud Pro includes a persistent Cloud computer and $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium every month (mix and match), available globally.",
      },
      {
        title: "One agent per job, not one crowded thread",
        body: "Give your coding bot, server bot and daily briefing bot separate workspaces, memory and permissions.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes support Claude Opus 5.5 like Claude Duet?",
        a: "Yes. Acestes Cloud Pro includes $50/month of Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium and GPT 6.3 Astra (and Max includes $250/month), and Acestes Desktop connects directly to your existing Claude account.",
      },
      {
        q: "Is there a waitlist or US-only restriction for Acestes?",
        a: "No. Both Acestes Desktop and Acestes Cloud are available worldwide right now.",
      },
      {
        q: "Can I see what Acestes is doing in its browser or desktop?",
        a: "Yes. On Desktop it works visibly on your real screen, and on Acestes Cloud you get a live interactive view of its Cloud computer right next to chat.",
      },
    ],
    sources: [
      { label: "Anthropic: Introducing Claude Duet (October 21, 2026)", url: "https://claude.com/resources/articles/claude-duet" },
      { label: "Claude Duet product page", url: "https://claude.com/product/claude-duet" },
      { label: "Claude Help Center: Get started with Claude Duet", url: "https://support.claude.com/en/articles/17631495" },
      {
        label: "Anthropic: Claude Duet Safety, Privacy and Security (October 23, 2026)",
        url: "https://claude.com/resources/articles/claude-duet-safety-privacy-and-security",
      },
    ],
    related: ["claude-cowork", "dots", "muse", "grok-bot", "perplexity-teammates", "rakazo"],
  },
  {
    slug: "claude-cowork",
    name: "Claude Cowork",
    shortName: "Claude Cowork",
    maker: "Anthropic",
    category: "Hosted agents",
    brandIcon: "claude",
    accent: "#d97757",
    metaTitle: "Claude Cowork Alternative: Acestes vs Claude Cowork | Acestes",
    metaDescription:
      "Compare Acestes and Claude Cowork. Run Claude, Codex, Grok or Gemini locally for free with real desktop control, SSH servers, and 24/7 Cloud bots.",
    cardSummary: "Anthropic's agentic mode inside Claude Desktop, compared with Acestes Desktop and Cloud.",
    heroLead:
      "Claude Cowork adds multi-step local file work inside the Claude Desktop app on paid Claude plans, using Anthropic models only. Acestes is free on Windows, Mac and Linux, runs Claude alongside Codex, Grok, Gemini and local models, and keeps bots online 24/7 on Acestes Cloud.",
    glance: {
      price: "Requires Claude Pro ($20/mo), Max ($100/mo), Ultra ($200/mo) or Team",
      whereItRuns: "Claude Desktop app (Windows needs Virtual Machine Platform)",
      models: "Anthropic Claude models only",
      sourceCode: "Closed source desktop app",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "Yes (Claude Desktop)",
      bringYourOwnAi: "No (Claude only)",
      startingPrice: "$20/mo (Claude Pro)",
      computerUse: "Folder-scoped desktop tasks",
    },
    chooseAcestes: [
      "You want to use your existing Claude, Codex, Grok, Gemini or local Ollama models in one free desktop app.",
      "You need real desktop computer use across apps, SSH terminals for servers and multi-PC control.",
      "You want bots that stay online 24/7 in the cloud and reply on Telegram, Discord, Slack or Matrix when your PC sleeps.",
      "You do not want Windows Virtual Machine Platform setup hoops just to run local tasks.",
    ],
    chooseCompetitor: [
      "You already live inside the official Claude Desktop app on a paid plan and only need folder-scoped knowledge tasks.",
      "You only use Anthropic models and prefer Anthropic's native desktop interface.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Free desktop app and hosted Cloud workspace for Coding mode, autonomous bots, servers and desktop apps.",
        competitor: "Agentic mode inside Claude Desktop built for multi-step knowledge work and local folder tasks.",
      },
      {
        topic: "Price and limits",
        acestes: "$0 forever on Desktop using any model account or local LLM. Cloud starts at $20/month with $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium.",
        competitor: "Not on Claude Free. Requires Pro ($20/mo), Max ($100/mo), Ultra ($200/mo), Team ($25 or $125/seat) or Enterprise; shares plan limits.",
      },
      {
        topic: "AI models",
        acestes: "Claude Code, Codex, Grok, Gemini, Cursor, OpenRouter and local Ollama or LM Studio models.",
        competitor: "Anthropic Claude models only.",
      },
      {
        topic: "Always-on and channels",
        acestes: "Acestes Cloud keeps bots and schedules running 24/7; connect Telegram, Discord, Slack and Matrix.",
        competitor: "Tied to open Claude Desktop sessions on your local computer.",
      },
      {
        topic: "System reach",
        acestes: "Works across local folders, real desktop windows, SSH servers, multi-PC fleets and Cloud computers.",
        competitor: "Folder-scoped local access inside Claude Desktop; Windows requires Virtual Machine Platform support.",
      },
      {
        topic: "Source and control",
        acestes: "Fair-code open source on GitHub. Pick each agent's autonomy level and block commands you never want run.",
        competitor: "Proprietary Anthropic app with permission prompts inside Claude Desktop.",
      },
    ],
    whySwitch: [
      {
        title: "Keep Claude, add every other model",
        body: "Sign in with your Claude account on Acestes Desktop, and switch to Codex, Grok, Gemini or local models whenever you hit rate limits.",
      },
      {
        title: "Does not stop when your laptop closes",
        body: "Pair Desktop with Acestes Cloud so scheduled jobs and chat bots stay alive 24/7.",
      },
      {
        title: "Built for real apps and servers",
        body: "Go beyond folder edits with built-in SSH terminals, SFTP, live screen control and 187+ connectors.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes use my existing Claude Pro or Max subscription?",
        a: "Yes. Acestes Desktop runs directly on top of Claude Code and the AI accounts already signed in on your machine, with no extra seat fee.",
      },
      {
        q: "Does Acestes work on Windows without Virtual Machine Platform?",
        a: "Yes. Acestes Desktop installs as a regular Windows app (installer or portable exe) and works right away without requiring Virtual Machine Platform.",
      },
      {
        q: "How does Acestes handle scheduled tasks when I close my computer?",
        a: "On Desktop, schedules run while your computer is awake. On Acestes Cloud ($20/month), your persistent Cloud computer keeps bots and schedules running 24/7.",
      },
    ],
    sources: [
      { label: "Claude pricing", url: "https://claude.com/pricing" },
      { label: "Claude Desktop download", url: "https://claude.com/download" },
      { label: "Claude Help Center", url: "https://support.claude.com/" },
    ],
    related: ["claude-duet", "openclaw", "hermes", "manus", "devin", "rakazo"],
  },
  {
    slug: "manus",
    name: "Manus",
    shortName: "Manus",
    maker: "Manus",
    category: "Hosted agents",
    accent: "#6366f1",
    featured: true,
    metaTitle: "Open Source Manus Alternative: Acestes vs Manus | Acestes",
    metaDescription:
      "Compare Acestes and Manus side by side. Run free on your own computer with zero credit meter, or get a persistent Acestes Cloud computer from $20/mo.",
    cardSummary: "Hosted generalist agent with credit-metered cloud VMs, compared with Acestes Desktop and Cloud.",
    heroLead:
      "Manus spins up an isolated cloud machine per task for research, browsing and coding, billed through monthly and daily credit pools starting at $20/month. Acestes runs free on your own computer with no credit meter, or gives you a persistent Cloud computer from $20/month with $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium included.",
    glance: {
      price: "Free tier; Pro from $20/mo (credit-metered), up to $200/mo and Team",
      whereItRuns: "Isolated cloud machine spun up per task",
      models: "Managed by Manus (Manus Flex adds BYOK)",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (cloud per task)",
      bringYourOwnAi: "Only via Manus Flex",
      startingPrice: "Free / $20/mo Pro",
      computerUse: "Cloud VM per task",
    },
    chooseAcestes: [
      "You want a persistent Cloud computer that keeps your files, tools and logins instead of starting fresh every task.",
      "You want a free open source desktop app that uses your own AI accounts with zero credit metering.",
      "You want your agent to work on your real Windows, Mac or Linux desktop apps and SSH servers.",
      "You want clear monthly AI value ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium on the $20 Cloud plan) instead of opaque task credits.",
    ],
    chooseCompetitor: [
      "You want a quick free-tier web agent that spins up a disposable browser and hands back finished slides or reports.",
      "You prefer a task-by-task artifact viewer without keeping a persistent computer around.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Persistent personal AI bots on your desktop or in Acestes Cloud, with memory, schedules and real machine access.",
        competitor: "Hosted generalist agent that spins up an isolated cloud VM per task for research, browsing, code and files.",
      },
      {
        topic: "Price and billing",
        acestes: "Free forever on Desktop. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month ($250 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium).",
        competitor: "Free tier with daily credits. Pro starts at $20/month (4,000 monthly + 300 daily credits), with $40, $200 and Team tiers above it.",
      },
      {
        topic: "Computer setup",
        acestes: "Your own PC on Desktop, or one persistent Cloud computer (plus extra Linux and Windows computers) with live view and HTTPS previews.",
        competitor: "Ephemeral isolated cloud VM per task with headless browser, terminal and artifact downloads.",
      },
      {
        topic: "AI models",
        acestes: "Pick Claude, Gemini, Grok, Codex, OpenRouter or local models on Desktop; GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium included in Cloud.",
        competitor: "Managed by Manus by default; Manus Flex adds bring-your-own-key on top of its hosted orchestration.",
      },
      {
        topic: "Local machine and servers",
        acestes: "Drives real desktop apps, edits local repos, connects to servers via SSH/SFTP and links multiple PCs as one fleet.",
        competitor: "Runs in Manus's cloud; no direct SSH server inventory or native real-screen desktop control.",
      },
      {
        topic: "Source and privacy",
        acestes: "Public source on GitHub, local keychain secrets on Desktop and configurable autonomy per bot.",
        competitor: "Closed source hosted service operated by Manus.",
      },
    ],
    whySwitch: [
      {
        title: "One persistent computer, not disposable runs",
        body: "Your Acestes Cloud computer keeps your repos, installed packages and sessions ready whenever you come back.",
      },
      {
        title: "Transparent pricing, no credit guesswork",
        body: "Desktop is $0 forever with your own AI accounts, and Cloud tells you the exact dollar amount of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium included.",
      },
      {
        title: "Real desktop + real servers",
        body: "Use the same agent for web research, coding, local desktop apps and production servers over SSH.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes have a live preview like Manus when building web apps?",
        a: "Yes. On Acestes Cloud, your bot can start a dev server on its Cloud computer and expose a live HTTPS preview right next to the chat.",
      },
      {
        q: "Can I run Acestes without paying per-task credits?",
        a: "Yes. Acestes Desktop is free forever and connects directly to your existing AI subscriptions, API keys or local models.",
      },
      {
        q: "Can Acestes browse websites and fill out forms like Manus?",
        a: "Yes. Acestes includes both Playwright browser automation and full graphical desktop control on your PC or Cloud computer.",
      },
    ],
    sources: [
      { label: "Manus homepage", url: "https://manus.im/" },
      {
        label: "Manus Help Center: Membership pricing",
        url: "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
      },
      { label: "Manus Help Center", url: "https://help.manus.im/" },
    ],
    related: ["dots", "grok-bot", "devin", "perplexity-teammates", "openclaw", "rakazo"],
  },
  {
    slug: "perplexity-teammates",
    name: "Perplexity Teammates",
    shortName: "Perplexity Teammates",
    maker: "Perplexity",
    category: "Hosted agents",
    accent: "#20808d",
    metaTitle: "Perplexity Teammates Alternative: Acestes vs Perplexity Teammates | Acestes",
    metaDescription:
      "Compare Acestes and Perplexity Teammates. Get always-on AI bots free on desktop or from $20/month on Acestes Cloud instead of a $200/month tier.",
    cardSummary: "Perplexity's $200/month multi-agent web workspace, compared with Acestes Desktop and Cloud.",
    heroLead:
      "Perplexity Teammates is a hosted multi-agent workspace inside Perplexity Computer, requiring Perplexity Max at $200/month. Acestes gives you named bots with memory, schedules and a Cloud computer starting free on Desktop or $20/month in Acestes Cloud.",
    glance: {
      price: "$200/month (requires Perplexity Max)",
      whereItRuns: "Perplexity Computer web workspace",
      models: "Model choice per task (Claude Opus 5.5 default)",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (web only)",
      bringYourOwnAi: "No (Perplexity credits)",
      startingPrice: "$200/mo (Perplexity Max)",
      computerUse: "Perplexity Computer web",
    },
    chooseAcestes: [
      "You do not want to pay $200/month just to start using ongoing AI agents.",
      "You want free desktop software that also runs on your own Windows, Mac or Linux computer and SSH servers.",
      "You want to reach your bots in Telegram, Discord, Slack and Matrix, not only in a web tab.",
      "You want public source code on GitHub and the ability to plug in your own AI accounts or local models.",
    ],
    chooseCompetitor: [
      "You already subscribe to Perplexity Max for heavy search and research and want Teammates inside the same web app.",
      "You only need a browser-based workspace with Perplexity's search index built in.",
    ],
    rows: [
      {
        topic: "Price",
        acestes: "$0 on Desktop with your own AI accounts. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month.",
        competitor: "Requires Perplexity Max at $200/month with monthly credits for the Teammates preview.",
      },
      {
        topic: "Where it runs",
        acestes: "Native app on Windows, macOS and Linux, plus Acestes Cloud in any browser with a persistent Cloud computer.",
        competitor: "Web app inside Perplexity Computer on Perplexity Max.",
      },
      {
        topic: "AI models",
        acestes: "Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium, Grok, Codex, OpenRouter or local Ollama/LM Studio models.",
        competitor: "Per-task model picker inside Perplexity, defaulting to Claude Opus 5.5.",
      },
      {
        topic: "Computers and tools",
        acestes: "Real-screen desktop control, Cloud computers, SSH servers, Playwright browser and 187+ connectors plus MCP.",
        competitor: "Browser access inside Perplexity Computer plus integrations such as GitHub, Slack and Gmail.",
      },
      {
        topic: "Messaging channels",
        acestes: "Desktop, web, Telegram, Discord, Slack and Matrix.",
        competitor: "Ongoing workspace threads and check-ins on the Perplexity web app.",
      },
      {
        topic: "Source and self-control",
        acestes: "Fair-code open source on GitHub; run locally with encrypted secrets.",
        competitor: "Proprietary hosted Perplexity service; no self-hosting or local install.",
      },
    ],
    whySwitch: [
      {
        title: "One-tenth the entry price",
        body: "Start free on your own computer, or get Acestes Cloud Pro with a Cloud computer and $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium for $20/month.",
      },
      {
        title: "Works inside your real apps and servers",
        body: "Acestes reaches your local machine, SSH servers and chat apps instead of staying trapped inside one web workspace.",
      },
      {
        title: "Inspectable and portable",
        body: "Keep your workflows, memory and starter rules in an open source app you can run anywhere.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes run Claude Opus 5.5 like Perplexity Teammates?",
        a: "Yes. Acestes Cloud includes Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium and GPT 6.3 Astra starting at $20/month (with $50 of usage), and Acestes Desktop works with your own Claude account.",
      },
      {
        q: "Can I run multiple specialist bots in Acestes?",
        a: "Yes. You can create as many named bots as you want, pick templates for coding, research, monitoring or helpdesk, and let them delegate work to subagents.",
      },
      {
        q: "Does Acestes support web search and browsing?",
        a: "Yes. Acestes searches the web and drives real browsers via Playwright or directly on its Cloud computer.",
      },
    ],
    sources: [
      {
        label: "Perplexity: Teammates are agents for complex, ongoing work (November 4, 2026)",
        url: "https://www.perplexity.ai/hub/blog/teammates-are-agents-for-complex-ongoing-work",
      },
      { label: "Perplexity homepage", url: "https://www.perplexity.ai/" },
    ],
    related: ["claude-duet", "manus", "dots", "devin", "viktor", "rakazo"],
  },
  {
    slug: "hark",
    name: "Hark Pro",
    shortName: "Hark Pro",
    maker: "Hark Labs",
    category: "Hosted agents",
    accent: "#f59e0b",
    metaTitle: "Hark Pro Alternative: Acestes vs Hark Pro | Acestes",
    metaDescription:
      "Compare Acestes and Hark Pro side by side. Bring your own models, run locally on Windows, Mac or Linux, and inspect the source code on GitHub.",
    cardSummary: "Hosted personal web agent with Handoff virtual browsers, compared with Acestes.",
    heroLead:
      "Hark Pro is a hosted personal agent on web, iOS and Android that runs virtual browsers through Handoff and prioritizes Hark's own models. Acestes gives you full local desktop control plus Cloud computers, lets you pick any frontier or local model, and keeps its source code open on GitHub.",
    glance: {
      price: "Free tier; $20/mo (2x usage) and $100/mo (10x usage)",
      whereItRuns: "Hark-hosted service and Handoff virtual computer",
      models: "Hark prioritizes its own models; no public model picker",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (web, iOS, Android)",
      bringYourOwnAi: "No (Hark models)",
      startingPrice: "Free / $20/mo / $100/mo",
      computerUse: "Handoff virtual browsers",
    },
    chooseAcestes: [
      "You want to choose frontier models like Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium, Grok or Codex, or run local models privately.",
      "You want a native Windows, macOS and Linux app that drives local software and connects to SSH servers.",
      "You want open source code on GitHub and do not want default terms that train on your submissions unless you opt out.",
      "You want to talk to your bots in Telegram, Discord, Slack and Matrix.",
    ],
    chooseCompetitor: [
      "You want a consumer web/mobile app with Action Buttons and Panels tuned for everyday web tasks.",
      "You want a free hosted tier that can run up to 6 cloud browsers simultaneously via Handoff.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Desktop and Cloud AI agent platform for personal bots, coding, servers and real computer use.",
        competitor: "Hosted personal agent on web, iOS and Android with Projects, Panels, Action Buttons and Handoff.",
      },
      {
        topic: "Price",
        acestes: "$0 forever on Desktop. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month ($250 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium).",
        competitor: "Free tier with core features; $20/month for 2x usage and $100/month for 10x usage.",
      },
      {
        topic: "AI models",
        acestes: "Your choice of Claude, Gemini, Grok, Codex, OpenRouter or local models per bot.",
        competitor: "Hark prioritizes its own trained models alongside vetted third-party models; no public model picker.",
      },
      {
        topic: "Computer and tools",
        acestes: "Real desktop computer use on Windows/Mac/Linux, persistent Cloud computers, SSH servers, Playwright and 187+ connectors.",
        competitor: "Handoff virtual computer (up to 6 browsers, files, terminal) plus Google, Outlook, external databases and MCP.",
      },
      {
        topic: "Where you use it",
        acestes: "Windows, macOS, Linux desktop app, any browser via Acestes Cloud, plus Telegram, Discord, Slack and Matrix.",
        competitor: "Web app, iOS and Android (18+).",
      },
      {
        topic: "Source and data",
        acestes: "Public source on GitHub; secrets stay encrypted in your keychain and out of prompts.",
        competitor: "Closed source (Hark Labs, Inc.). Terms allow training on submissions unless you opt out; passwords sit in Secured by Hark.",
      },
    ],
    whySwitch: [
      {
        title: "Frontier models you actually know and choose",
        body: "Run Claude Opus 5.6, Sonnet 5.6, Gemini Neon, Gemini Helium, Grok, Codex or local weights instead of an unnamed model router.",
      },
      {
        title: "Your real computer, not just web browsers",
        body: "Acestes Desktop works across native Windows, Mac and Linux apps, local codebases and SSH servers.",
      },
      {
        title: "Transparent code and clear limits",
        body: "Public source on GitHub and clear monthly model allowances on Acestes Cloud.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes handle multi-step browser tasks like Hark Handoff?",
        a: "Yes. Acestes drives real browsers through Playwright or directly on its live desktop and Cloud computer, and you can watch or take over anytime.",
      },
      {
        q: "Does Acestes train AI models on my conversations?",
        a: "No. Acestes does not train models on your data. On Desktop your data stays on your machine and goes only to the model provider you choose.",
      },
      {
        q: "How do Acestes Cloud prices compare to Hark Pro?",
        a: "Both offer $20/month and $100/month plans, while Acestes also offers a completely free open source Desktop app and includes explicit monthly AI allowances on Cloud.",
      },
    ],
    sources: [
      { label: "Hark homepage", url: "https://hark.com/" },
      { label: "Introducing Hark Pro (October 6, 2026)", url: "https://hark.com/articles/introducing-hark-pro" },
      { label: "Introducing Hark Handoff (August 5, 2026)", url: "https://hark.com/articles/introducing-hark-handoff" },
      { label: "Hark security", url: "https://hark.com/security" },
    ],
    related: ["muse", "instinct", "dots", "poke", "town", "rakazo"],
  },
  {
    slug: "instinct",
    name: "Instinct",
    shortName: "Instinct",
    maker: "Spear Street Technology",
    category: "Hosted agents",
    accent: "#ec4899",
    metaTitle: "Instinct AI Alternative: Acestes vs Instinct | Acestes",
    metaDescription:
      "Compare Acestes and Instinct side by side. Open source on GitHub, choose your own AI models, and keep full control over what your agent can do.",
    cardSummary: "Hosted personal assistant you text or call, compared with Acestes Desktop and Cloud.",
    heroLead:
      "Instinct is a hosted personal assistant you text or call to handle everyday errands like booking rides and appointments, operated by Spear Street Technology without a public model picker or published source. Acestes is open source on GitHub, lets you pick any AI model, and runs on your own PC or Cloud computer.",
    glance: {
      price: "Not listed on Instinct's public policy pages",
      whereItRuns: "Hosted service operated by Spear Street Technology",
      models: "No public model named; terms allow training unless you opt out",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (hosted service)",
      bringYourOwnAi: "No (not disclosed)",
      startingPrice: "Not publicly listed",
      computerUse: "Hosted phone/computer",
    },
    chooseAcestes: [
      "You want to know exactly which AI model is running and switch between Claude, Gemini, Grok, Codex or local models.",
      "You want clear, upfront pricing ($0 Desktop, $20/month Cloud) and public source code you can audit on GitHub.",
      "You want full control over permissions, blocked commands and encrypted local secrets.",
      "You want an agent built for coding, servers and desktop apps in addition to everyday tasks.",
    ],
    chooseCompetitor: [
      "You mainly want a consumer concierge you can text or call to book rides, appointments or consumer purchases.",
      "You want a hosted Mac/mobile assistant tied directly into Google Workspace without configuring models.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Open source desktop app and Cloud workspace for personal AI bots across apps, browsers, code and servers.",
        competitor: "Hosted autonomous personal assistant designed to plan and act on everyday tasks via text, call or apps.",
      },
      {
        topic: "Where it runs",
        acestes: "Locally on Windows, macOS or Linux for free, or on a persistent Acestes Cloud computer.",
        competitor: "Hosted by Spear Street Technology, Inc. No self-hosted or local-engine install described.",
      },
      {
        topic: "AI models and privacy",
        acestes: "You pick Claude, Gemini, Grok, Codex, OpenRouter or local models. Acestes does not train on your data.",
        competitor: "No public model named. Terms allow model training on submissions unless you opt out (excluding Vault and Google Workspace).",
      },
      {
        topic: "Permissions and control",
        acestes: "You pick each agent's autonomy level (from read-only or asking first up to running freely) and block dangerous commands.",
        competitor: "Terms note Instinct can act on messages including purchases and that confirmation steps are not guaranteed to prevent unintended actions.",
      },
      {
        topic: "Tools and apps",
        acestes: "Real desktop computer use, Cloud computers, Playwright browser, SSH terminals and 187+ connectors.",
        competitor: "Google Workspace integration, credential sign-ins and payment methods for consumer errands.",
      },
      {
        topic: "Where you talk to it",
        acestes: "Desktop app (with push-to-talk voice), web browser on Cloud, Telegram, Discord, Slack and Matrix.",
        competitor: "Text, phone calls, web, Mac and mobile apps.",
      },
    ],
    whySwitch: [
      {
        title: "Open source and clear pricing",
        body: "See every line of code on GitHub, run Desktop free forever, or use Acestes Cloud from $20/month.",
      },
      {
        title: "You choose the boundaries",
        body: "Decide per agent whether it asks before changes or runs autonomously, with a hard blocklist for commands you forbid.",
      },
      {
        title: "Real technical power too",
        body: "Handle email, research and browser work alongside real desktop apps, coding and SSH servers.",
      },
    ],
    faqs: [
      {
        q: "Does Acestes have voice support like Instinct?",
        a: "Yes. Acestes Desktop includes built-in push-to-talk voice controls so you can speak tasks to your agent without switching windows.",
      },
      {
        q: "Can I keep my passwords private in Acestes?",
        a: "Yes. Secrets are encrypted in your keychain and injected only when a tool needs them, never exposed inside model prompts.",
      },
      {
        q: "Does Acestes work on Windows and Linux, not just Mac?",
        a: "Yes. Acestes Desktop ships native builds for Windows, macOS (Apple silicon and Intel) and Linux.",
      },
    ],
    sources: [
      { label: "Instinct homepage", url: "https://instinct.com/" },
      { label: "Instinct privacy policy (revised August 26, 2026)", url: "https://instinct.com/privacy-policy" },
      { label: "Instinct terms of service (revised August 26, 2026)", url: "https://instinct.com/terms" },
    ],
    related: ["muse", "hark", "poke", "pally", "dots", "rakazo"],
  },
  {
    slug: "poke",
    name: "Poke",
    shortName: "Poke",
    maker: "Cognition",
    category: "Hosted agents",
    accent: "#3b82f6",
    metaTitle: "Poke AI Alternative: Acestes vs Poke | Acestes",
    metaDescription:
      "Compare Acestes and Poke by Cognition. Get a full desktop and Cloud computer workspace, bring your own models, and run free on Windows, Mac or Linux.",
    cardSummary: "Cognition's messaging-first personal assistant in iMessage and Telegram, compared with Acestes.",
    heroLead:
      "Poke is Cognition's consumer personal assistant that lives inside iMessage, Telegram and SMS/RCS without a desktop workspace ($19/month Pro, $199/month Ultra). Acestes connects to Telegram, Discord, Slack and Matrix too, while giving you a full desktop app, real screen control and a persistent Cloud computer.",
    glance: {
      price: "Free tier; Pro $19/mo; Ultra $199/mo (includes Poke Human)",
      whereItRuns: "Hosted by Cognition inside iMessage, Telegram and SMS/RCS",
      models: "Hosted frontier models chosen by Poke",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (messaging only)",
      bringYourOwnAi: "No (Poke managed)",
      startingPrice: "Free / $19/mo Pro",
      computerUse: "No desktop workspace",
    },
    chooseAcestes: [
      "You want both phone messaging (Telegram, Discord, Slack, Matrix) AND a real desktop and browser workspace.",
      "You want your agent to actually use a computer (real desktop apps, browser, terminal, files and servers).",
      "You want free open source desktop software and the freedom to bring your own AI models or local LLMs.",
      "You want privacy by default without needing to toggle a separate Maximum Privacy mode.",
    ],
    chooseCompetitor: [
      "You only want to text an assistant inside iMessage or SMS without ever opening another app.",
      "You specifically want Poke Ultra's human concierge (Poke Human) for real-world errands.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Desktop and Cloud workspace for AI bots with a full computer, files, browser, SSH and chat channels.",
        competitor: "Consumer personal AI assistant that lives inside messaging apps like iMessage, Telegram and SMS/RCS.",
      },
      {
        topic: "Price",
        acestes: "$0 forever on Desktop. Acestes Cloud Pro is $20/month ($50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium) and Max is $100/month.",
        competitor: "Free tier (lighter mode after initial usage), Pro at $19/month and Ultra at $199/month.",
      },
      {
        topic: "Computer and tools",
        acestes: "Real desktop computer use, persistent Cloud computers, Playwright browser, SSH terminals and 187+ connectors.",
        competitor: "Connects to Gmail, Outlook, calendars, Notion, GitHub and text-driven Recipes. No desktop workspace.",
      },
      {
        topic: "AI models and privacy",
        acestes: "Pick Claude, Gemini, Grok, Codex, OpenRouter or local models. Acestes does not train on your chats.",
        competitor: "Hosted models chosen by Poke. Standard terms allow using interactions for model improvement unless Maximum Privacy is enabled.",
      },
      {
        topic: "Where you use it",
        acestes: "Windows, Mac and Linux desktop app, any browser via Cloud, plus Telegram, Discord, Slack and Matrix.",
        competitor: "iMessage, Telegram and SMS/RCS.",
      },
      {
        topic: "Source code",
        acestes: "Fair-code open source on GitHub.",
        competitor: "Proprietary hosted service operated by Cognition.",
      },
    ],
    whySwitch: [
      {
        title: "Telegram plus a real computer behind it",
        body: "Message your Acestes bot from Telegram on your phone and have it open real apps, run scripts or check servers.",
      },
      {
        title: "Same $20 range, way more capability",
        body: "At $20/month, Acestes Cloud Pro gives you a persistent Cloud computer plus $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium, and Desktop is free.",
      },
      {
        title: "Bring your own models, keep your data",
        body: "No opaque model routing and no default training on your personal messages.",
      },
    ],
    faqs: [
      {
        q: "Can I text my Acestes agent from my phone like Poke?",
        a: "Yes. Pair your own Telegram, Discord, Slack or Matrix bot in Acestes Desktop or Cloud to chat with your agents from your phone anytime.",
      },
      {
        q: "Why does having a Cloud computer matter compared to a messaging-only bot?",
        a: "Instead of being limited to pre-built API recipes, Acestes can browse any website, run code, edit files, generate reports and drive desktop software.",
      },
      {
        q: "Is Acestes free if I already have AI accounts?",
        a: "Yes. Acestes Desktop is $0 forever and works with the Claude, Codex, Grok, Gemini or local models you already use.",
      },
    ],
    sources: [
      { label: "Poke homepage", url: "https://poke.com/" },
      { label: "Poke pricing", url: "https://poke.com/pricing" },
    ],
    related: ["pally", "town", "instinct", "hark", "grok-bot", "rakazo"],
  },
  {
    slug: "town",
    name: "Town",
    shortName: "Town",
    maker: "Town",
    category: "Hosted agents",
    accent: "#14b8a6",
    metaTitle: "Town AI Alternative: Acestes vs Town | Acestes",
    metaDescription:
      "Compare Acestes and Town AI. Run unlimited routines on your own PC for free or get a full Cloud computer from $20/mo with any AI model.",
    cardSummary: "Hosted AI executive assistant for email, calendar and daily briefings, compared with Acestes.",
    heroLead:
      "Town is a hosted executive assistant focused on email triage, calendar prep and recurring work routines, with credit-metered tiers from $15 to $199/month. Acestes handles briefings and inbox work too, while giving you a full desktop and Cloud computer, unlimited routines and your choice of AI models.",
    glance: {
      price: "Free (30 msgs/mo); Starter $15/mo (2 routines); Pro $49/mo; Power $99-$199/mo",
      whereItRuns: "Hosted SaaS (SOC 2 Type 2)",
      models: "Chosen per task by Town (no custom model choice)",
      sourceCode: "Closed source SaaS",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (SaaS)",
      bringYourOwnAi: "No (Town managed)",
      startingPrice: "Free / $15/mo / $49/mo",
      computerUse: "SaaS integrations only",
    },
    chooseAcestes: [
      "You want unlimited scheduled routines without hitting a 2-routine cap on starter tiers.",
      "You want a real computer (browser, terminal, files, desktop apps and SSH) rather than only inbox and CRM integrations.",
      "You want free open source desktop software or predictable $20/month Cloud pricing with GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium included.",
      "You want to pick your own AI models and run local models for sensitive work.",
    ],
    chooseCompetitor: [
      "You specifically want a hosted executive assistant with a dedicated @town.com email address out of the box.",
      "You want SOC 2 Type 2 SaaS focused purely on email triage, meeting prep and CRM follow-ups.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "General-purpose personal AI bots with real desktop control, Cloud computers, coding, servers and scheduled jobs.",
        competitor: "Hosted AI executive assistant for email triage, calendar prep, daily briefings and work routines.",
      },
      {
        topic: "Price and routine limits",
        acestes: "$0 forever on Desktop (no routine caps). Acestes Cloud is $20/month Pro or $100/month Max.",
        competitor: "Free (30 messages/mo), Starter $15/mo (1,250 credits, 2 routines), Pro $49/mo annual, Power $99/mo, Power Plus $199/mo.",
      },
      {
        topic: "AI models",
        acestes: "Pick Claude, Gemini, Grok, Codex, OpenRouter or local models per bot.",
        competitor: "Town picks the model per task and opts customer data out of model training.",
      },
      {
        topic: "Computer and tools",
        acestes: "Real-screen desktop control, Cloud computers, Playwright browser, SSH terminals and 187+ connectors.",
        competitor: "Integrations with Gmail, Outlook, calendars, Slack, WhatsApp, Telegram, CRMs and an @town.com assistant email.",
      },
      {
        topic: "Autonomy and control",
        acestes: "Choose per agent whether it runs freely or asks before changes, with blocked commands enforced locally.",
        competitor: "Defaults to asking for human approval before outbound messages or sensitive actions.",
      },
      {
        topic: "Source and hosting",
        acestes: "Public fair-code source on GitHub; run locally on your own computer or on Acestes Cloud.",
        competitor: "Closed source hosted SaaS; no local or self-hosted option.",
      },
    ],
    whySwitch: [
      {
        title: "No 2-routine ceiling or message caps",
        body: "Run as many morning briefings, inbox checks and scheduled jobs as you need on Desktop or Acestes Cloud.",
      },
      {
        title: "Goes far beyond email and calendar",
        body: "Handle daily briefings plus coding, browser automation, desktop apps and server maintenance in one tool.",
      },
      {
        title: "Half the price of Town Pro, or free on Desktop",
        body: "Acestes Cloud Pro is $20/month with a Cloud computer and AI included, and Acestes Desktop is $0 forever.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes send me a morning briefing like Town?",
        a: "Yes. Acestes includes a ready-made Morning Briefing template and built-in scheduled jobs that can deliver summaries straight to Telegram, Discord, Slack or Matrix.",
      },
      {
        q: "Can Acestes connect to Gmail, calendars and Slack?",
        a: "Yes. Acestes includes 187+ connectors (including Gmail, Google Calendar, Slack, Notion, HubSpot and Linear) plus live MCP registry search.",
      },
      {
        q: "Are there per-message limits on Acestes Desktop?",
        a: "No. Acestes Desktop adds zero message or routine limits on top of your own AI accounts or local models.",
      },
    ],
    sources: [
      { label: "Town homepage", url: "https://www.town.com/" },
      { label: "Town pricing", url: "https://www.town.com/pricing" },
    ],
    related: ["lindy", "viktor", "poke", "pally", "claude-duet", "rakazo"],
  },
  {
    slug: "pally",
    name: "Pally",
    shortName: "Pally",
    maker: "Pally Technologies",
    category: "Hosted agents",
    accent: "#22c55e",
    metaTitle: "Pally Alternative: Acestes vs Pally | Acestes",
    metaDescription:
      "Compare Acestes and Pally side by side. Skip the $95/month Cloud Mac add-on: run Acestes free on your own Mac, Windows or Linux PC, or from $20/mo in Cloud.",
    cardSummary: "Text-first personal assistant with a $95/month Cloud Mac add-on, compared with Acestes.",
    heroLead:
      "Pally is a hosted text-first assistant across iMessage, WhatsApp, Telegram and Slack, with an always-on Cloud Mac add-on at $95/month. Acestes runs free on your own Mac, Windows or Linux computer, or gives you an always-on Acestes Cloud computer from $20/month with AI included.",
    glance: {
      price: "Free tier; always-on Cloud Mac add-on is $95/month",
      whereItRuns: "Hosted by Pally Technologies (with optional hosted Cloud Mac)",
      models: "Managed by Pally (no BYOK described)",
      sourceCode: "Closed source hosted service",
    },
    matrix: {
      license: "Proprietary",
      runsLocally: "No (hosted Cloud Mac)",
      bringYourOwnAi: "No (Pally managed)",
      startingPrice: "Free / $95/mo Cloud Mac",
      computerUse: "Optional $95/mo Cloud Mac",
    },
    chooseAcestes: [
      "You want an always-on Cloud computer from $20/month with GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium included, instead of paying $95/month for a Cloud Mac.",
      "You already own a Mac, Windows PC or Linux machine and want a free open source app that runs right on it.",
      "You want to choose your own AI models and link multiple real computers into one fleet.",
      "You want built-in SSH terminals, Coding mode, 187+ connectors and live desktop previews.",
    ],
    chooseCompetitor: [
      "You specifically need a hosted macOS machine with Apple Account access and iMessage integration managed for you.",
      "You want phone-call features and text-first consumer workflows managed completely by Pally.",
    ],
    rows: [
      {
        topic: "What it is",
        acestes: "Free desktop app and $20/month Cloud workspace for personal AI bots with real computers, memory and schedules.",
        competitor: "Hosted text-first personal assistant with memory, web research, phone calls and an optional hosted Cloud Mac.",
      },
      {
        topic: "Always-on computer price",
        acestes: "$0 on your own Mac/Windows/Linux PC. Acestes Cloud Pro is $20/month (Cloud computer + $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium).",
        competitor: "Pally has a Free tier; the always-on Cloud Mac add-on is $95/month.",
      },
      {
        topic: "AI models",
        acestes: "Bring your own Claude, Codex, Grok, Gemini, OpenRouter or local models on Desktop; GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon and Gemini Helium included in Cloud.",
        competitor: "Managed by Pally with no bring-your-own-key option described on pricing.",
      },
      {
        topic: "Platforms and tools",
        acestes: "Windows, macOS, Linux, any web browser, SSH servers, Playwright browser and 187+ connectors.",
        competitor: "Hosted Cloud Mac with Apple Account access plus Gmail, Google Calendar, Slack, Notion, Linear and Outlook.",
      },
      {
        topic: "Messaging channels",
        acestes: "Desktop app, browser, Telegram, Discord, Slack and Matrix.",
        competitor: "Web, iMessage, RCS, WhatsApp, Telegram and Slack.",
      },
      {
        topic: "Source code",
        acestes: "Fair-code open source on GitHub.",
        competitor: "Proprietary hosted service by Pally Technologies, Inc.",
      },
    ],
    whySwitch: [
      {
        title: "$20/month vs $95/month for an always-on computer",
        body: "Acestes Cloud Pro gives you a persistent Cloud computer plus $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium for $20/month.",
      },
      {
        title: "Use the Mac or PC you already own for free",
        body: "Install Acestes Desktop on your own Mac, Windows or Linux machine and reach it from Telegram or Discord at $0.",
      },
      {
        title: "Full model choice and open source code",
        body: "Pick any model per bot and inspect the source code on GitHub.",
      },
    ],
    faqs: [
      {
        q: "Can Acestes run natively on my own Mac?",
        a: "Yes. Acestes Desktop ships native Apple silicon (arm64) and Intel builds for macOS, free forever.",
      },
      {
        q: "Can Acestes control multiple computers I already own?",
        a: "Yes. Acestes joins your Windows, Mac and Linux computers into one fleet so an agent can hand off work to whichever machine has the right apps or files.",
      },
      {
        q: "Does Acestes Cloud include AI models in the $20/month plan?",
        a: "Yes. Pro ($20/month) includes a persistent Cloud computer plus $50 of GPT 6.3 Astra, Opus 5.6, Sonnet 5.6, Gemini Neon or Gemini Helium each month.",
      },
    ],
    sources: [
      { label: "Pally homepage", url: "https://pally.com/" },
      { label: "Pally pricing", url: "https://pally.com/pricing" },
    ],
    related: ["poke", "instinct", "town", "hark", "muse", "rakazo"],
  },
];
