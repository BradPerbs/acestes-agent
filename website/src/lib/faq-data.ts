export type FaqItem = {
  q: string;
  a: string;
  category?: "general" | "cloud" | "security" | "desktop";
};

export const faqItems: FaqItem[] = [
  {
    category: "general",
    q: "What is the difference between Acestes Desktop and Acestes Cloud?",
    a: "Acestes Desktop is a free local app (Windows, macOS, Linux) that uses your own AI subscriptions or local models. Acestes Cloud (coming soon) is the same workspace hosted in your browser with Spaceyard cloud desktops, bundled frontier models, and 24/7 Telegram bots.",
  },
  {
    category: "general",
    q: "How is Acestes different from Claude Code or Codex?",
    a: "Acestes runs on top of them, adding persistent memory, SSH and fleet inventory, approval cards, real desktop computer use, Coding and Bots modes, and scheduled jobs.",
  },
  {
    category: "security",
    q: "How does it stay safe on real machines?",
    a: "Every change waits on an approval card showing the exact command or diff. Blocked commands never run, local folders are fenced, computer use pauses when you move the mouse, and secrets are stored encrypted as {{secret:name}} references.",
  },
  {
    category: "cloud",
    q: "What comes with Acestes Cloud?",
    a: "One persistent personal Spaceyard VM plus on-demand Linux and Windows sandboxes, an embedded live desktop viewer inside chat, bundled frontier models (Claude, GPT, Gemini, Grok, Kimi) on monthly credits, and 24/7 Telegram bots.",
  },
  {
    category: "desktop",
    q: "Do I need a new subscription for Acestes Desktop?",
    a: "No. Desktop is $0 forever and automatically connects to the runtimes already signed in on your machine, plus local models via Ollama, LM Studio, or vLLM.",
  },
  {
    category: "general",
    q: "Can I message my agent from my phone?",
    a: "Yes. Pair your own bot on Telegram, Discord, Slack, or Matrix to run tasks and approve commands from chat. In Acestes Cloud, Telegram bots stay online 24/7.",
  },
];
