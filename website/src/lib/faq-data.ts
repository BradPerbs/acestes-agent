export type FaqItem = {
  q: string;
  a: string;
  category?: "general" | "cloud" | "security" | "desktop";
};

export const faqItems: FaqItem[] = [
  {
    category: "general",
    q: "Is Acestes an open source Grok bot?",
    a: "Yes. It runs Grok, Claude, Codex, Gemini or local models, and you can chat with it on Telegram, Discord, Slack or Matrix. The source is on GitHub under a fair-code license.",
  },
  {
    category: "general",
    q: "How do I run my own Grok bot with Acestes?",
    a: "Install Acestes, sign in to Grok Build or add an OpenRouter key, and pick Grok. Pair a Telegram or Discord bot to reach it from your phone.",
  },
  {
    category: "general",
    q: "What is the difference between Acestes Desktop and Acestes Cloud?",
    a: "Desktop is a free app that uses your own AI accounts. Cloud runs in your browser with its own cloud computer, included AI models, and a 7-day free trial on Pro.",
  },
  {
    category: "general",
    q: "How is Acestes different from Claude Code or Codex?",
    a: "Acestes runs on top of them and adds multi-bot group chats, a shared Tasks board, memory, server access, computer use, and schedules.",
  },
  {
    category: "general",
    q: "Can multiple bots collaborate in the same chat?",
    a: "Yes. Put up to 12 specialist bots in one group chat, tag one with @Name or @everyone, reply directly to any message, and let bots hand work to each other while unaddressed bots stay quiet.",
  },
  {
    category: "general",
    q: "How does the Tasks board work?",
    a: "The Tasks board keeps one-off background jobs, chained multi-step plans, and recurring routines in one place across Board (Queued, Running, Needs you, Done), List, and Recurring views.",
  },
  {
    category: "security",
    q: "How does it stay safe on real machines?",
    a: "You decide how much it does on its own. Commands you block never run, and secrets stay encrypted.",
  },
  {
    category: "cloud",
    q: "What comes with Acestes Cloud?",
    a: "A cloud computer that is always on, extra Linux and Windows sandboxes, AI models included and Telegram bots online 24/7.",
  },
  {
    category: "desktop",
    q: "Do I need a new subscription for Acestes Desktop?",
    a: "No. Desktop is free and uses the AI accounts already signed in on your machine, or local models.",
  },
  {
    category: "general",
    q: "Can I message my agent from my phone?",
    a: "Yes. Pair your own Telegram, Discord, Slack or Matrix bot to give it tasks and approve changes.",
  },
];
