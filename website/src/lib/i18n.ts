import type { FaqItem } from "./faq-data";

export type SiteLocale = "en" | "zh";

export type HreflangAlternate = {
  hreflang: string;
  href: string;
};

export const HOME_ALTERNATES: readonly HreflangAlternate[] = [
  { hreflang: "en", href: "/" },
  { hreflang: "zh-Hans", href: "/zh" },
  { hreflang: "zh-CN", href: "/zh" },
  { hreflang: "x-default", href: "/" },
] as const;

export function htmlLangFor(locale: SiteLocale): string {
  return locale === "zh" ? "zh-Hans" : "en";
}

export function ogLocaleFor(locale: SiteLocale): string {
  return locale === "zh" ? "zh_CN" : "en_US";
}

export function ogAlternateLocalesFor(locale: SiteLocale): string[] {
  return locale === "zh" ? ["en_US"] : ["zh_CN"];
}

export function stripLocalePrefix(path: string): string {
  const hashIdx = path.indexOf("#");
  const rawPath = hashIdx >= 0 ? path.slice(0, hashIdx) : path;
  const hash = hashIdx >= 0 ? path.slice(hashIdx) : "";
  const normalized = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  let base = normalized;
  if (base === "/zh" || base === "/zh/") {
    base = "/";
  } else if (base.startsWith("/zh/")) {
    base = base.slice(3);
  }
  if (base.length > 1 && base.endsWith("/")) {
    base = base.slice(0, -1);
  }
  return `${base}${hash}`;
}

export function localePath(locale: SiteLocale, path: string): string {
  if (!path || /^(https?:|mailto:|tel:)/.test(path)) return path;
  if (path.startsWith("#")) return homeHref(locale, path);
  const enFull = stripLocalePrefix(path);
  if (locale !== "zh") return enFull;
  const hashIdx = enFull.indexOf("#");
  const base = hashIdx >= 0 ? enFull.slice(0, hashIdx) : enFull;
  const hash = hashIdx >= 0 ? enFull.slice(hashIdx) : "";
  if (base === "/") return `/zh${hash}`;
  return `/zh${base}${hash}`;
}

export function alternatesForPath(path: string): HreflangAlternate[] {
  const enPath = stripLocalePrefix(path).split("#")[0] || "/";
  const zhPath = localePath("zh", enPath);
  return [
    { hreflang: "en", href: enPath },
    { hreflang: "zh-Hans", href: zhPath },
    { hreflang: "zh-CN", href: zhPath },
    { hreflang: "x-default", href: enPath },
  ];
}

export function homeHref(locale: SiteLocale, hash = ""): string {
  const base = locale === "zh" ? "/zh" : "/";
  if (!hash) return base;
  const clean = hash.startsWith("#") ? hash : `#${hash}`;
  return `${base}${clean}`;
}

export const SEO_META: Record<
  SiteLocale,
  {
    title: string;
    description: string;
    ogAlt: string;
    keywords: string[];
    softwareKeywords: string;
    softwareOfferDesc: string;
    skipToContent: string;
  }
> = {
  en: {
    title: "Acestes | Open Source AI Agents & Grok Bot for Desktop and Cloud",
    description:
      "Run Grok, Claude, Codex, Gemini or local models across your desktop apps, servers, and cloud computers. Free open source Desktop app and 24/7 Acestes Cloud.",
    ogAlt:
      "Acestes: your personal AI bots on Desktop and Cloud. Run Grok, Claude, Codex, and Gemini across apps, servers, and cloud computers.",
    keywords: [
      "open source Grok bot",
      "Grok bot",
      "Grok AI agent",
      "open source AI agent",
      "AI agent",
      "Acestes Agent",
      "Acestes Cloud",
      "desktop AI agent",
      "browser AI agent",
      "computer use agent",
      "cloud computer AI agent",
      "multi-agent group chats",
      "AI tasks board",
      "MCP connectors",
      "Telegram AI bot",
      "IT operations automation",
      "cybersecurity AI agent",
      "SSH AI client",
      "Claude Code GUI",
      "Codex desktop app",
    ],
    softwareKeywords:
      "open source Grok bot, open source AI agent, desktop AI agent, cloud AI agent, computer use agent, multi-agent group chats, MCP connectors, Claude Code GUI, Codex desktop app",
    softwareOfferDesc: "Acestes Desktop is free forever under a fair-code license. Acestes Cloud Pro includes a 7-day free trial.",
    skipToContent: "Skip to content",
  },
  zh: {
    title: "Acestes | 开源桌面与云端 AI 智能体与 Grok 机器人",
    description:
      "使用 Grok、Claude、Codex、Gemini 或本地模型运行你的专属 AI 机器人，自动操作桌面应用、服务器与云电脑。桌面端永久免费，云端版享 7 天免费试用。",
    ogAlt: "Acestes：你的专属 AI 机器人，桌面端与云端全天候为你工作。支持 Grok、Claude、Codex 与 Gemini。",
    keywords: [
      "开源 AI 智能体",
      "AI 机器人",
      "Grok 机器人",
      "开源 Grok 机器人",
      "桌面 AI 代理",
      "云电脑 AI 代理",
      "Acestes Agent",
      "Acestes Cloud",
      "电脑操作智能体",
      "IT 运维自动化",
      "SSH AI 客户端",
      "Claude Code 桌面端",
      "Codex 桌面应用",
      "多机器人群聊",
      "共享任务看板",
      "MCP 连接器",
      "Telegram AI 机器人",
    ],
    softwareKeywords:
      "开源 AI 智能体, Grok 机器人, 桌面 AI 代理, 云电脑 AI 代理, 多机器人群聊, MCP 连接器, Claude Code 桌面端, Codex 桌面应用",
    softwareOfferDesc: "Acestes 桌面端采用 Fair-code 协议，永久免费使用；Acestes Cloud Pro 提供 7 天免费试用。",
    skipToContent: "跳至正文",
  },
};

export const CHROME_COPY: Record<
  SiteLocale,
  {
    homeAria: string;
    navAria: string;
    mobileNavAria: string;
    nav: {
      desktop: string;
      cloud: string;
      connectors: string;
      templates: string;
      security: string;
      pricing: string;
      blog: string;
      faq: string;
    };
    starsTitle: (formatted: string) => string;
    githubSr: string;
    starsSr: string;
    themeAria: string;
    langAria: string;
    openCloudAria: string;
    download: string;
    downloadFreeDesktop: string;
    openCloudMobile: string;
    openMenuAria: string;
    closeMenuAria: string;
    footerAria: string;
    footerNavAria: string;
    footerTagline: string;
    footerLinks: {
      desktop: string;
      cloud: string;
      connectors: string;
      templates: string;
      security: string;
      pricing: string;
      blog: string;
      rss: string;
      alternatives: string;
      faq: string;
      vsDots: string;
      vsMuse: string;
      vsGrok: string;
      vsOpenClaw: string;
      releases: string;
      github: string;
      devices: string;
      channels: string;
    };
    copyright: (year: number) => string;
    license: string;
    reportIssue: string;
    followX: string;
    cookies: {
      aria: string;
      message: string;
      accept: string;
      decline: string;
      footerLink: string;
    };
  }
> = {
  en: {
    homeAria: "Acestes Agent home",
    navAria: "Main",
    mobileNavAria: "Mobile",
    nav: {
      desktop: "Desktop",
      cloud: "Cloud",
      connectors: "Connectors",
      templates: "Templates",
      security: "Security",
      pricing: "Pricing",
      blog: "Blog",
      faq: "FAQ",
    },
    starsTitle: (n) => `${n} stars on GitHub`,
    githubSr: "Acestes Agent on GitHub",
    starsSr: " stars",
    themeAria: "Toggle color theme",
    langAria: "Select language",
    openCloudAria: "Open Acestes Cloud",
    download: "Download",
    downloadFreeDesktop: "Download Free Desktop App",
    openCloudMobile: "Open Acestes Cloud ↗",
    openMenuAria: "Open menu",
    closeMenuAria: "Close menu",
    footerAria: "Footer",
    footerNavAria: "Footer navigation",
    footerTagline: "Desktop (Free) · Cloud (Live)",
    footerLinks: {
      desktop: "Desktop",
      cloud: "Cloud",
      connectors: "Connectors",
      templates: "Templates",
      security: "Security",
      pricing: "Pricing",
      blog: "Blog",
      rss: "RSS Feed",
      alternatives: "Alternatives",
      faq: "FAQ",
      vsDots: "vs OpenAI Dots",
      vsMuse: "vs Meta Muse",
      vsGrok: "vs Grok Bot",
      vsOpenClaw: "vs OpenClaw",
      releases: "Releases",
      github: "GitHub",
      devices: "Devices",
      channels: "Channels",
    },
    copyright: (year) =>
      `© ${year} Acestes Agent. Fair-code licensed, built for security, IT and computer use.`,
    license: "License",
    reportIssue: "Report an issue",
    followX: "Follow Acestes on X",
    cookies: {
      aria: "Cookie consent",
      message: "We use cookies for basic analytics to improve Acestes.",
      accept: "Accept",
      decline: "Decline",
      footerLink: "Cookies",
    },
  },
  zh: {
    homeAria: "Acestes Agent 首页",
    navAria: "主导航",
    mobileNavAria: "移动端导航",
    nav: {
      desktop: "桌面端",
      cloud: "云端版",
      connectors: "连接器",
      templates: "模板",
      security: "安全",
      pricing: "定价",
      blog: "博客",
      faq: "常见问题",
    },
    starsTitle: (n) => `GitHub 上已有 ${n} 颗星`,
    githubSr: "GitHub 上的 Acestes Agent",
    starsSr: " 颗星",
    themeAria: "切换主题配色",
    langAria: "选择语言",
    openCloudAria: "打开 Acestes Cloud",
    download: "下载",
    downloadFreeDesktop: "免费下载桌面应用",
    openCloudMobile: "打开 Acestes Cloud ↗",
    openMenuAria: "打开菜单",
    closeMenuAria: "关闭菜单",
    footerAria: "页脚",
    footerNavAria: "页脚导航",
    footerTagline: "桌面端（免费）· 云端版（已上线）",
    footerLinks: {
      desktop: "桌面端",
      cloud: "云端版",
      connectors: "连接器",
      templates: "模板",
      security: "安全",
      pricing: "定价",
      blog: "博客",
      rss: "RSS 订阅",
      alternatives: "产品对比",
      faq: "常见问题",
      vsDots: "对比 OpenAI Dots",
      vsMuse: "对比 Meta Muse",
      vsGrok: "对比 Grok Bot",
      vsOpenClaw: "对比 OpenClaw",
      releases: "版本发布",
      github: "GitHub",
      devices: "设备与云电脑",
      channels: "消息渠道",
    },
    copyright: (year) =>
      `© ${year} Acestes Agent。采用 Fair-code 协议，专为安全、IT 运维与电脑操作打造。`,
    license: "许可协议",
    reportIssue: "反馈问题",
    followX: "在 X 上关注 Acestes",
    cookies: {
      aria: "Cookie 同意提示",
      message: "我们使用 Cookie 进行基础统计分析，以持续改进 Acestes。",
      accept: "接受",
      decline: "拒绝",
      footerLink: "Cookie",
    },
  },
};

export const HERO_COPY: Record<
  SiteLocale,
  {
    eyebrow: string;
    titleLine1: string;
    titleLine2: string;
    subPrefix: string;
    subSuffix: string;
    cloudCta: string;
    cloudTrialBadge: string;
    statusSuffix: string;
    downloadDefault: string;
    downloadForOs: string;
    otherPlatforms: string;
    otherDownloads: string;
    allReleases: string;
    buildDetails: Record<string, string>;
  }
> = {
  en: {
    eyebrow: "Open source Grok bot",
    titleLine1: "Your personal AI bots.",
    titleLine2: "Always working for you.",
    subPrefix: "Run ",
    subSuffix: "and your own models as one open source bot that works your servers and desktop apps.",
    cloudCta: "Acestes Cloud",
    cloudTrialBadge: "7-day free trial",
    statusSuffix: "Free Desktop · Cloud 7-day free trial",
    downloadDefault: "Download",
    downloadForOs: "Download for {os}",
    otherPlatforms: "Other platforms",
    otherDownloads: "Other downloads",
    allReleases: "All releases ↗",
    buildDetails: {
      Installer: "Installer",
      Portable: "Portable",
      "Apple silicon": "Apple silicon",
      Intel: "Intel",
      AppImage: "AppImage",
    },
  },
  zh: {
    eyebrow: "开源 Grok 与 AI 智能体机器人",
    titleLine1: "你的专属 AI 机器人，",
    titleLine2: "全天候为你干活。",
    subPrefix: "用 ",
    subSuffix: "或你自己的本地模型，以一个开源机器人同时操作你的服务器与桌面应用。",
    cloudCta: "Acestes Cloud 云端版",
    cloudTrialBadge: "7 天免费试用",
    statusSuffix: "桌面端免费 · 云端 7 天免费试用",
    downloadDefault: "下载",
    downloadForOs: "下载 {os} 版",
    otherPlatforms: "其他平台",
    otherDownloads: "其他版本下载",
    allReleases: "所有发行版 ↗",
    buildDetails: {
      Installer: "安装版",
      Portable: "便携版",
      "Apple silicon": "Apple 芯片",
      Intel: "Intel 芯片",
      AppImage: "AppImage",
    },
  },
};

export const ROLES_ZH: {
  sectionLabel: string;
  heading1: string;
  heading2: string;
  cta: string;
  worksBestWith: string;
  categories: Record<string, string>;
  templates: Record<string, { title: string; summary: string }>;
} = {
  sectionLabel: "机器人模板",
  heading1: "给每个机器人一份专职工作。",
  heading2: "各自拥有名字、记忆与规则。",
  cta: "查看全部模板",
  worksBestWith: "适用工具",
  categories: {
    "IT & Desktop": "IT 与桌面",
    Servers: "服务器",
    Engineering: "工程研发",
    Operations: "运维监控",
    Reports: "定时简报",
  },
  templates: {
    "it-helpdesk": {
      title: "IT 桌面支持",
      summary: "处理 Windows 和 Mac 上的日常电脑故障。清理卡住的打印队列、解锁账号、排查开机卡顿，修好后用简洁的话向你汇报。",
    },
    "server-caretaker": {
      title: "服务器管家",
      summary: "通过 SSH 连接你的服务器并保持健康运行。盯住磁盘空间、安装系统更新、排查异常服务，每次跑完汇报改动内容。",
    },
    "coding-agent": {
      title: "代码助手",
      summary: "直接在你的项目目录里排查 Bug、写出聚焦的修改并跑通测试套件。保持分支整洁，并总结修改过的每个文件。",
    },
    "night-watch": {
      title: "夜间值守",
      summary: "在你睡觉时盯住服务器和服务，避免小异常拖成早高峰事故。检查健康探针、重启卡死进程，只在真正需要人介入时叫醒你。",
    },
    "backup-checker": {
      title: "备份巡检员",
      summary: "确认每晚的备份按时完成、校验文件大小与哈希值，并定期做恢复演练，绝不让备份在真正需要时失效。",
    },
    "website-minder": {
      title: "网站看护",
      summary: "按计划打开你的网站，检查响应速度和 SSL 证书过期时间，在客户发现前揪出报错页面或失效表单。",
    },
    "office-assistant": {
      title: "办公助理",
      summary: "直接操作你的真实桌面软件和浏览器，替你搞定重复杂活。填报网页表单、下载账单发票、整理表格并归档文件夹。",
    },
    "morning-briefing": {
      title: "晨间简报",
      summary: "在你打开电脑前汇总一整晚的重点。检查服务器状态、GitHub 新议题、失败构建和告警，发来一条 30 秒就能读完的短消息。",
    },
  },
};

export const FAQ_ZH: FaqItem[] = [
  {
    category: "general",
    q: "Acestes 是开源的 Grok 机器人吗？",
    a: "是的。它支持运行 Grok、Claude、Codex、Gemini 或本地模型，并可通过 Telegram、Discord、Slack 或 Matrix 对话。源码以 Fair-code 协议托管在 GitHub 上。",
  },
  {
    category: "general",
    q: "如何用 Acestes 运行自己的 Grok 机器人？",
    a: "安装 Acestes，登录 Grok Build 或填写 OpenRouter 密钥并选择 Grok，再配对 Telegram 或 Discord 机器人，即可随时在手机上给它派活。",
  },
  {
    category: "general",
    q: "Acestes 桌面端和 Acestes Cloud 云端版有什么区别？",
    a: "桌面端是永久免费的本地应用，直接使用你已有的 AI 账号。云端版直接在浏览器中运行，自带专属云电脑并内置前沿模型额度，Pro 套餐提供 7 天免费试用。",
  },
  {
    category: "general",
    q: "Acestes 与 Claude Code 或 Codex 有什么不同？",
    a: "Acestes 可以直接驱动它们，并在其之上增加多机器人群聊、共享任务看板、持久记忆、服务器连接、桌面操作和定时任务。",
  },
  {
    category: "general",
    q: "多个机器人可以在同一个聊天室协作吗？",
    a: "可以。最多可将 12 位专职机器人放进同一个群聊，用 @名称 或 @everyone 指定执行，直接回复任意消息，机器人之间可自动交接任务，未被点名的机器人会保持安静。",
  },
  {
    category: "general",
    q: "任务看板是如何工作的？",
    a: "任务看板将一次性后台任务、多步骤联动计划和定时例行任务统一管理，支持看板（排队中、运行中、需你确认、已完成）、列表和定时视图。",
  },
  {
    category: "security",
    q: "在真实机器上运行如何保障安全？",
    a: "自动化程度完全由你按需设定。你拦截的危险命令绝不会执行，所有密钥都以加密方式保存。",
  },
  {
    category: "cloud",
    q: "Acestes Cloud 云端版包含哪些内容？",
    a: "包含一台随时待命的专属云电脑，可按需增购更多 Linux 与 Windows 云电脑，内置前沿 AI 模型额度，且 Telegram 等机器人全天候 24/7 在线。",
  },
  {
    category: "desktop",
    q: "使用 Acestes 桌面端需要额外订阅吗？",
    a: "不需要。桌面端完全免费，直接使用你电脑上已经登录的 AI 账号，或连接本地运行的模型。",
  },
  {
    category: "general",
    q: "可以在手机上给我的机器人发消息吗？",
    a: "可以。绑定你自己的 Telegram、Discord、Slack 或 Matrix 机器人，随时随地派发任务并接收结果。",
  },
];
