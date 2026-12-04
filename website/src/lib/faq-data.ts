export type FaqItem = {
  q: string;
  a: string;
  category?: "general" | "cloud" | "security" | "desktop";
};

export const faqItems: FaqItem[] = [
  {
    category: "general",
    q: "What is the difference between Acestes Desktop and Acestes Cloud?",
    a: "Acestes Desktop is a free local app for Windows, macOS, and Linux that runs on the AI subscriptions or local models you already have, with direct access to your files, screen, SSH servers, and fleet of PCs. Acestes Cloud (coming soon) is the same workspace hosted in your browser, with Spaceyard cloud computers, bundled frontier AI models, and 24/7 Telegram bots ready with zero setup.",
  },
  {
    category: "cloud",
    q: "What is included in Acestes Cloud?",
    a: "Acestes Cloud gives you the Acestes workspace in any browser: one persistent personal Spaceyard VM that sleeps when idle and wakes on chat, extra on-demand Linux and Windows sandboxes with a live desktop view embedded right inside the app, bundled frontier models (Claude, GPT, Gemini, Grok, Kimi) under one monthly credit allowance, persistent memory, encrypted secrets, scheduled jobs, and 24/7 Telegram bots.",
  },
  {
    category: "general",
    q: "How is Acestes different from Claude Code or Codex?",
    a: "On Desktop, Acestes runs on top of them. It drives the coding agents you already have and adds what a CLI or chat window lacks: persistent memory, an inventory of SSH hosts, keys, and folders, interactive approval cards for every change, Coding and Bots workspace modes, real desktop computer use, multi-PC fleet sync, and scheduled jobs.",
  },
  {
    category: "security",
    q: "Can it do security and IT work on my servers safely?",
    a: "Yes, with your exact access and nothing more. It opens the same SSH sessions you do (through jump hosts and proxies), audits multiple hosts in parallel, watches live metrics, and keeps scheduled checks running. Every command that changes a server waits on an approval card showing the exact command, and blocked commands never run regardless of approval.",
  },
  {
    category: "security",
    q: "How does computer use work, and is it safe?",
    a: "Acestes reads windows through the accessibility tree (the way a screen reader does), numbers every control, and operates the app with the real cursor and keyboard so you can watch. It stays off until you enable it, asks before touching each app, pauses the moment you move the mouse, stops on Esc, and can never click its own approval cards.",
  },
  {
    category: "security",
    q: "How does Acestes handle passwords, SSH keys, and API tokens?",
    a: "Secrets go one way. You enter them into a masked field, they are stored encrypted (in your local keychain on Desktop, or AES-256-GCM encrypted in Acestes Cloud), and the AI model only ever sees a placeholder reference like {{secret:name}}. Real values never appear in prompts, transcripts, or logs.",
  },
  {
    category: "desktop",
    q: "Do I need a new subscription or API key for Acestes Desktop?",
    a: "No. Acestes Desktop is $0 forever and automatically detects the coding agents already installed and signed in on your machine (Claude Code, Codex, Cursor, Antigravity, OpenCode, and more). Local models via Ollama, LM Studio, or vLLM work too so nothing has to leave your network.",
  },
  {
    category: "general",
    q: "Can I message my agent from my phone?",
    a: "Yes. Pair your own bot on Telegram, Discord, Slack, or Matrix to start tasks, inspect status, and approve commands from chat. On Desktop your computer runs the bot while Acestes is open in the tray; in Acestes Cloud, Telegram bots stay online 24/7 even when your browser is closed.",
  },
  {
    category: "desktop",
    q: "Which operating systems does Acestes Desktop support?",
    a: "Windows (installer and portable .exe), macOS (Apple silicon and Intel .dmg), and Linux (.AppImage). Builds are published directly on GitHub Releases under a fair-code license.",
  },
];
