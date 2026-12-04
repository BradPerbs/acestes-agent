import { ArrowRight01Icon, CloudIcon, Download04Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { AppVersion } from "@/components/app-version";
import { builds, downloadUrl, site } from "@/lib/site";
import { DownloadButton } from "../download-button";
import { Section } from "../frame";
import { Icon } from "../icon";
import { OSIcon } from "../os-icons";
import { Reveal } from "../reveal";
import { SectionHeader } from "../section-header";
import { Succession } from "./succession";

const desktopPoints = [
  "Bring your own AI runtimes (Claude Code, Codex, Ollama, and 10 more)",
  "Local files, SSH terminals, computer use, voice, and multi-PC fleet",
  "Coding mode & Bots mode, fair-code licensed",
];

const cloudPoints = [
  "1 persistent Spaceyard VM + on-demand Linux & Windows sandboxes",
  "Frontier AI models bundled (Claude, GPT, Gemini, Grok, Kimi)",
  "Embedded live desktop viewer & 24/7 Telegram bots",
];

export function Pricing() {
  return (
    <Section id="download" label="Pricing and downloads">
      <SectionHeader
        eyebrow="pricing & downloads"
        title="Free on desktop. Coming soon in the cloud."
        className="border-b border-line"
      />

      <div className="grid lg:grid-cols-2">
        {/* Desktop */}
        <div className="flex flex-col border-b border-line lg:border-r lg:border-b-0">
          <Reveal className="flex flex-1 flex-col justify-between gap-7 px-5 py-10 sm:px-12 sm:py-12">
            <div>
              <div data-r className="flex items-center justify-between gap-3">
                <span className="font-mono text-[12px] tracking-[0.18em] text-accent uppercase">Acestes Desktop</span>
                <span className="rounded-full border border-line bg-panel px-2.5 py-1 font-mono text-[11px] text-muted">
                  v<AppVersion />
                </span>
              </div>
              <p data-r className="mt-4 flex items-baseline gap-2">
                <span className="text-[54px] leading-none font-medium tracking-[-0.04em]">$0</span>
                <span className="text-[16px] text-muted">/ forever</span>
              </p>

              <ul data-r className="mt-6 space-y-2.5">
                {desktopPoints.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-muted">
                    <span className="mt-0.5 shrink-0 text-accent">
                      <Icon icon={Tick02Icon} size={15} strokeWidth={2.3} />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div data-r className="pt-1">
              <DownloadButton other={false} />
            </div>
          </Reveal>

          <ul className="border-t border-line">
            {builds.map((b) => (
              <li key={b.file} className="border-b border-line last:border-b-0">
                <a
                  href={downloadUrl(b.file)}
                  data-hover
                  className="group/b flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-panel sm:px-12"
                >
                  <OSIcon os={b.os} size={15} className="text-muted group-hover/b:text-fg" />
                  <span className="flex-1 text-[14px]">
                    <span className="font-medium">{b.system}</span>{" "}
                    <span className="text-muted">· {b.detail}</span>
                  </span>
                  <span className="hidden font-mono text-[11px] text-subtle sm:inline">{b.file}</span>
                  <Icon
                    icon={Download04Icon}
                    size={14}
                    nudge="y"
                    className="text-subtle transition-colors group-hover/b:text-fg"
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Cloud */}
        <Reveal className="flex flex-col justify-between gap-7 bg-panel/35 px-5 py-10 sm:px-12 sm:py-12">
          <div>
            <div data-r className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 font-mono text-[12px] tracking-[0.18em] text-accent uppercase">
                <Icon icon={CloudIcon} size={15} strokeWidth={2} />
                Acestes Cloud
              </span>
              <span className="rounded-full bg-accent/15 px-3 py-1 font-mono text-[11px] font-medium text-accent">
                Coming soon
              </span>
            </div>

            <p data-r className="mt-4 text-[42px] leading-none font-medium tracking-[-0.04em] sm:text-[48px]">
              Browser Workspace
            </p>
            <p data-r className="mt-3 max-w-[440px] text-[15px] leading-relaxed text-muted">
              Same Acestes product hosted in your browser. Zero install, Spaceyard VMs and models ready out of the box.
            </p>

            <ul data-r className="mt-6 space-y-2.5">
              {cloudPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-muted">
                  <span className="mt-0.5 shrink-0 text-accent">
                    <Icon icon={Tick02Icon} size={15} strokeWidth={2.3} />
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div data-r className="flex flex-wrap items-center gap-4 pt-1">
            <a
              href="/cloud"
              data-hover
              data-press
              className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-bg px-6 text-[14.5px] font-medium text-fg transition-colors hover:border-fg/35 hover:bg-panel-2"
            >
              <span>See Acestes Cloud</span>
              <Icon icon={ArrowRight01Icon} size={15} strokeWidth={2} nudge="x" />
            </a>
            <a
              href={site.releases}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[13.5px] text-muted hover:text-fg"
            >
              Release notes ↗
            </a>
          </div>
        </Reveal>
      </div>

      <Succession />
    </Section>
  );
}
