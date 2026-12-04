import { useState } from "react";
import { Section } from "./frame";
import { ScreenMock } from "./screen-mock";
import { SectionHeader } from "./section-header";
import { VoiceMock } from "./voice-mock";

const tabs = [
  { id: "screen" as const, label: "Computer Use", tag: "Desktop & Cloud VMs" },
  { id: "voice" as const, label: "Push-to-Talk Voice", tag: "Desktop" },
];

export function ScreenAndVoice() {
  const [active, setActive] = useState<"screen" | "voice">("screen");

  return (
    <Section id="computer-use" label="Computer use and voice">
      <SectionHeader
        eyebrow="computer use & voice"
        title="No API? It uses the app."
        sub="Reads windows, moves the real cursor, pauses when you touch the mouse, and listens on Ctrl+Alt."
        className="border-b border-line"
      >
        <div
          role="tablist"
          aria-label="Computer use and voice demos"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-panel p-1"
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
                  {tab.tag}
                </span>
              </button>
            );
          })}
        </div>
      </SectionHeader>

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
    </Section>
  );
}
