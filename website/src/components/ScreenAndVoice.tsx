import { useState } from "react";
import {
  CursorPointer01Icon,
  KeyboardIcon,
  Mic01Icon,
  ScanEyeIcon,
  ShieldCheckIcon,
  VolumeHighIcon,
} from "@hugeicons/core-free-icons";
import { Section } from "./frame";
import { Icon } from "./icon";
import { ScreenMock } from "./screen-mock";
import { SectionHeader } from "./section-header";
import { VoiceMock } from "./voice-mock";

const tabs = [
  {
    id: "screen" as const,
    label: "Computer Use",
    badge: "Desktop & Cloud Sandboxes",
    summary:
      "Reads any app through the accessibility tree (or numbered screenshots), then clicks, types, and scrolls in plain sight.",
  },
  {
    id: "voice" as const,
    label: "Push-to-Talk Voice",
    badge: "Desktop App",
    summary:
      "Hold Ctrl+Alt in any app, point at what you mean, and speak. Acestes captures your words plus the screen under your cursor.",
  },
];

const highlights = [
  {
    tag: "reads any app",
    icon: ScanEyeIcon,
    lead: "Accessibility tree + numbered vision.",
    body: "Every control is numbered cleanly from the OS tree, with boxed screenshots and zoom when an app draws its own canvas.",
  },
  {
    tag: "in plain sight",
    icon: CursorPointer01Icon,
    lead: "Real hands, instant override.",
    body: "You watch the real cursor move. Touch your mouse and it pauses immediately; press Esc and it stops.",
  },
  {
    tag: "per-app approval",
    icon: ShieldCheckIcon,
    lead: "Asks before touching each app.",
    body: "Off by default, approved per application, and strictly blocked from ever clicking its own approval cards.",
  },
  {
    tag: "two keys",
    icon: KeyboardIcon,
    lead: "Hold Ctrl+Alt anywhere.",
    body: "No window switching or typing. Speech is transcribed locally and paired with the screen under your pointer.",
  },
  {
    tag: "live notch",
    icon: Mic01Icon,
    lead: "Steer or stop from the notch.",
    body: "A quiet top-screen bar shows each step, accepts voice corrections mid-task, and never steals window focus.",
  },
  {
    tag: "spoken recap",
    icon: VolumeHighIcon,
    lead: "One-line voice summary.",
    body: "When a task finishes, Acestes summarizes what it did out loud using your system voice or ElevenLabs.",
  },
];

export function ScreenAndVoice() {
  const [active, setActive] = useState<"screen" | "voice">("screen");
  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  return (
    <Section id="computer-use" label="Computer use and push-to-talk voice">
      <SectionHeader
        eyebrow="computer use & voice"
        title="When there is no API, it uses the app."
        sub="Point Acestes at any desktop window or cloud sandbox. It reads controls, operates the mouse and keyboard in plain sight, and responds to push-to-talk voice commands."
        className="border-b border-line"
      >
        <div
          role="tablist"
          aria-label="Computer use and voice demos"
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-line bg-panel p-1"
        >
          {tabs.map((tab) => {
            const on = tab.id === active;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                  on ? "bg-fg text-bg" : "text-muted hover:text-fg"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`hidden rounded-full px-2 py-0.5 font-mono text-[10px] sm:inline ${
                    on ? "bg-bg/15 text-bg" : "bg-panel-2 text-subtle"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </SectionHeader>

      <div className="border-b border-line bg-panel/40 px-5 py-3.5 text-[14px] text-muted sm:px-10">
        <strong className="font-medium text-fg">{current.label}:</strong> {current.summary}
      </div>

      <div className="relative overflow-hidden px-3 py-10 sm:px-8 sm:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:linear-gradient(to_bottom,transparent,#000_70%)] [background-size:16px_16px]"
        />
        {active === "screen" ? (
          <ScreenMock
            key="screen-demo"
            className="relative grid gap-4 xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]"
          />
        ) : (
          <div key="voice-demo" className="relative mx-auto max-w-[1120px]">
            <VoiceMock />
          </div>
        )}
      </div>

      <div className="grid gap-px border-t border-line bg-line md:grid-cols-2 lg:grid-cols-3">
        {highlights.map((item) => (
          <article key={item.tag} className="group/c relative bg-bg">
            <div className="flex h-full flex-col gap-6 px-5 py-8 sm:px-9 sm:py-9">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-line px-2.5 py-1 font-mono text-[11px] text-muted">
                  {item.tag}
                </span>
                <span className="text-subtle transition-colors duration-300 group-hover/c:text-accent">
                  <Icon icon={item.icon} size={24} strokeWidth={1.45} />
                </span>
              </div>
              <p className="text-[16.5px] leading-[1.55] tracking-[-0.01em] text-muted">
                <strong className="font-medium text-fg">{item.lead}</strong> {item.body}
              </p>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}
