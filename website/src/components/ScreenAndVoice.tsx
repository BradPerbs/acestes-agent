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
    <Section id="computer-use" label="Computer use and voice" wide>
      <SectionHeader
        eyebrow="Computer use & voice"
        title="No API? It uses the app."
        sub="Reads windows, moves the real cursor, pauses when you touch the mouse, and listens on Ctrl+Alt."
      >
        <div
          role="tablist"
          aria-label="Computer use and voice demos"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-panel p-1.5"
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

      <div className="surface-card relative overflow-hidden rounded-[32px] p-3 sm:p-6">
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
