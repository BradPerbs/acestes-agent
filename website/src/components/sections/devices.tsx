"use client";

import { useRef, type ReactNode } from "react";
import { CloudIcon, Home01Icon } from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import type { OS } from "@/lib/site";
import type { SiteLocale } from "@/lib/i18n";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { Section } from "../frame";
import { Icon } from "../icon";
import { OSIcon } from "../os-icons";
import { SectionHeader } from "../section-header";

/**
 * Your computers: the ones at home, and throwaway cloud computers
 * (sandboxes) that start in seconds. Each card is a small live screen with
 * the agent's cursor at work on it and one line on what it is doing there.
 * The last cloud card starts a new sandbox while you watch.
 */

/** A window inside a small screen: a title bar and lines of content being filled in. */
function Win({ dark, className = "", lines = 4 }: { dark?: boolean; className?: string; lines?: number }) {
  const bar = dark ? "bg-white/[0.07]" : "bg-black/[0.06]";
  const ink = dark ? "bg-white/25" : "bg-black/15";
  return (
    <div
      className={`absolute overflow-hidden rounded-[5px] shadow-[0_6px_18px_-6px_rgb(0_0_0/0.45)] ${dark ? "bg-[#16161a] ring-1 ring-white/10" : "bg-white"} ${className}`}
    >
      <div className={`flex h-[9px] items-center gap-[3px] px-[5px] ${bar}`}>
        <span className="size-[3px] rounded-full bg-[#ff5f57]" />
        <span className="size-[3px] rounded-full bg-[#febc2e]" />
        <span className="size-[3px] rounded-full bg-[#28c840]" />
      </div>
      <div className="space-y-[5px] p-[7px]">
        {Array.from({ length: lines }, (_, i) => (
          <span
            key={i}
            data-line
            className={`block h-[4px] rounded-full ${ink}`}
            style={{ width: `${[78, 56, 88, 64, 72, 48][i % 6]}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** The agent's pointer: the cursor with a violet ring, drifting about the screen. */
function Pointer() {
  return (
    <span data-pointer className="absolute top-[38%] left-[52%] z-10" aria-hidden="true">
      <span className="absolute -top-[5px] -left-[5px] size-[14px] rounded-full bg-violet-500/30 ring-1 ring-violet-400/70" />
      <svg width="11" height="14" viewBox="0 0 11 14" className="relative drop-shadow">
        <path d="M1 1l8.5 7.2H5.3L3 12.6z" fill="#fff" stroke="#111" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function MacScreen() {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_20%_10%,#a78bfa_0%,#6d28d9_45%,#1e1b4b_100%)]">
      <div className="h-[7px] bg-white/25 backdrop-blur" />
      <Win className="top-[22%] left-[12%] w-[62%]" lines={5} />
      <Win className="top-[44%] left-[46%] w-[44%]" lines={3} />
    </div>
  );
}

function WindowsScreen() {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(90%_80%_at_50%_95%,#4cc2ff_0%,#0a66c2_45%,#071a3a_100%)]">
      <Win className="top-[12%] left-[10%] w-[58%]" lines={5} />
      <Win className="top-[30%] left-[44%] w-[46%]" lines={3} />
      <div className="absolute inset-x-0 bottom-0 flex h-[11px] items-center justify-center gap-[4px] bg-[#101624]/85">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`size-[5px] rounded-[1.5px] ${i === 0 ? "bg-[#4cc2ff]" : "bg-white/40"}`} />
        ))}
      </div>
    </div>
  );
}

function LinuxScreen() {
  return (
    <div className="absolute inset-0 bg-[#0d0f12]">
      <div className="absolute inset-[9%] rounded-[5px] bg-black ring-1 ring-white/10">
        <div className="space-y-[5px] p-[8px]">
          {[70, 52, 84, 40, 66, 58].map((w, i) => (
            <span
              key={i}
              data-line
              className={`block h-[4px] rounded-full ${i % 3 === 2 ? "bg-emerald-400/60" : "bg-white/25"}`}
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** A cloud computer as it boots: dark, the spinner, then its desktop. */
function NewSandbox() {
  return (
    <div className="absolute inset-0 bg-[#0d0d10]">
      <div data-boot className="absolute inset-0 grid place-items-center">
        <span className="size-5 animate-spin rounded-full border-2 border-white/15 border-t-white/70" />
      </div>
      <div data-booted className="absolute inset-0 opacity-0">
        <div className="absolute inset-0 bg-[radial-gradient(100%_90%_at_80%_100%,#34d399_0%,#065f46_45%,#04130f_100%)]" />
        <Win className="top-[16%] left-[14%] w-[66%]" lines={5} />
      </div>
    </div>
  );
}

type Machine = { os: OS | "cloud"; name: string; task: ReactNode; screen: ReactNode; fresh?: boolean };

const HOME: Machine[] = [
  { os: "mac", name: "MacBook", task: "Planning your week", screen: <MacScreen /> },
  { os: "windows", name: "Living room PC", task: "Installing updates", screen: <WindowsScreen /> },
  { os: "linux", name: "Home server", task: "Backing up the family photos", screen: <LinuxScreen /> },
];

const CLOUD: Machine[] = [
  { os: "windows", name: "Windows sandbox", task: "Trying a sketchy installer", screen: <WindowsScreen /> },
  { os: "linux", name: "Linux sandbox", task: "Testing the new website", screen: <LinuxScreen /> },
  { os: "cloud", name: "New sandbox", task: "", screen: <NewSandbox />, fresh: true },
];

const HOME_ZH: Machine[] = [
  { os: "mac", name: "MacBook", task: "正在整理本周日程", screen: <MacScreen /> },
  { os: "windows", name: "客厅电脑", task: "正在安装系统更新", screen: <WindowsScreen /> },
  { os: "linux", name: "家用服务器", task: "正在备份家庭相册", screen: <LinuxScreen /> },
];

const CLOUD_ZH: Machine[] = [
  { os: "windows", name: "Windows 云电脑", task: "正在试装未知安装包", screen: <WindowsScreen /> },
  { os: "linux", name: "Linux 云电脑", task: "正在测试新网站", screen: <LinuxScreen /> },
  { os: "cloud", name: "新建云电脑", task: "", screen: <NewSandbox />, fresh: true },
];

function Card({ m, zh }: { m: Machine; zh: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-panel/50 p-2.5">
      <div className="relative aspect-[16/10] overflow-hidden rounded-[10px] ring-1 ring-black/10 dark:ring-white/10">
        {m.screen}
        <Pointer />
      </div>
      <div className="mt-3 flex items-center gap-2 px-1">
        {m.os === "cloud" ? (
          <Icon icon={CloudIcon} size={15} strokeWidth={1.8} className="shrink-0 text-muted" />
        ) : (
          <OSIcon os={m.os} size={14} className="shrink-0 text-muted" />
        )}
        <span className="truncate text-[14.5px] font-medium tracking-[-0.01em]">{m.name}</span>
        <span data-live className="ml-auto size-1.5 shrink-0 rounded-full bg-emerald-400" />
      </div>
      <p className="mt-1 min-h-[20px] truncate px-1 text-[13.5px] text-muted">
        {m.fresh ? (
          <span className="relative">
            <span data-boot>{zh ? "正在启动一台新电脑..." : "Starting a fresh one…"}</span>
            <span data-booted className="absolute top-0 left-0 whitespace-nowrap opacity-0">
              {zh ? "6 秒内就绪" : "Ready in 6 seconds"}
            </span>
          </span>
        ) : (
          m.task
        )}
      </p>
    </div>
  );
}

function Group({
  icon,
  label,
  note,
  machines,
  zh,
}: {
  icon: IconSvgElement;
  label: string;
  note: string;
  machines: Machine[];
  zh: boolean;
}) {
  return (
    <div className="px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex items-baseline gap-3">
        <span className="inline-flex items-center gap-2 text-[14.5px] font-medium text-accent">
          <Icon icon={icon} size={14} strokeWidth={2} />
          {label}
        </span>
        <span className="text-[13.5px] text-muted">{note}</span>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {machines.map((m) => (
          <Card key={m.name} m={m} zh={zh} />
        ))}
      </div>
    </div>
  );
}

export function Devices({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const q = gsap.utils.selector(el);
      const booted = q("[data-booted]");
      const boot = q("[data-boot]");
      if (prefersReducedMotion()) {
        gsap.set(boot, { autoAlpha: 0 });
        gsap.set(booted, { autoAlpha: 1 });
        return;
      }

      const tweens: gsap.core.Animation[] = [];
      // Each pointer wanders its screen at its own pace.
      q("[data-pointer]").forEach((p, i) => {
        const wander = gsap.timeline({ repeat: -1, delay: i * 0.4 });
        for (let k = 0; k < 4; k++) {
          wander.to(p, {
            left: `${gsap.utils.random(18, 78)}%`,
            top: `${gsap.utils.random(20, 72)}%`,
            duration: gsap.utils.random(1.1, 1.9),
            ease: "power2.inOut",
          });
          wander.to(p, { scale: 0.85, duration: 0.08, yoyo: true, repeat: 1 }, "+=0.25");
        }
        tweens.push(wander);
      });
      // Lines being written, over and over.
      const lines = q("[data-line]");
      tweens.push(
        gsap.fromTo(
          lines,
          { scaleX: 0.15, transformOrigin: "left center" },
          { scaleX: 1, duration: 1.4, ease: "power2.out", stagger: { each: 0.12, repeat: -1, repeatDelay: 2.2 } },
        ),
      );
      tweens.push(gsap.to(q("[data-live]"), { opacity: 0.35, duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut" }));

      // The new sandbox: a few seconds of booting, then ready; and again.
      const sandbox = gsap.timeline({ repeat: -1, repeatDelay: 5 });
      sandbox
        .set(boot, { autoAlpha: 1 })
        .set(booted, { autoAlpha: 0 })
        .to(boot, { autoAlpha: 0, duration: 0.3 }, 2.6)
        .to(booted, { autoAlpha: 1, duration: 0.5 }, "<");
      tweens.push(sandbox);

      tweens.forEach((t) => t.pause());
      const st = ScrollTrigger.create({
        trigger: el,
        start: "top 85%",
        end: "bottom 10%",
        onToggle: (self) => tweens.forEach((t) => (self.isActive ? t.play() : t.pause())),
      });
      if (st.isActive) tweens.forEach((t) => t.play());
    },
    { scope: root },
  );

  return (
    <Section id="devices" label={zh ? "你的所有电脑" : "Your computers"}>
      <SectionHeader
        eyebrow={zh ? "你的电脑" : "your computers"}
        title={zh ? "跨所有电脑协同工作。" : "Works across all your computers."}
        sub={
          zh
            ? "既能操控家里的电脑，也能在几秒内启动随用随停的云电脑。"
            : "The ones at home, plus throwaway cloud computers that start in seconds."
        }
        className="border-b border-line"
      />

      <div ref={root} className="grid lg:grid-cols-2">
        <div className="border-b border-line lg:border-r lg:border-b-0">
          <Group
            icon={Home01Icon}
            label={zh ? "在本地" : "At home"}
            note={zh ? "输入配对码即可连接。" : "Connect them with a code."}
            machines={zh ? HOME_ZH : HOME}
            zh={zh}
          />
        </div>
        <Group
          icon={CloudIcon}
          label={zh ? "在云端" : "In the cloud"}
          note={zh ? "用完即停，按需启动。" : "Gone when you're done."}
          machines={zh ? CLOUD_ZH : CLOUD}
          zh={zh}
        />
      </div>
    </Section>
  );
}
