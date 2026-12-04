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
  "Bring your own AI runtimes (Claude Code, Codex, Cursor, Ollama, and 9 more)",
  "Direct access to local folders, SSH/SFTP/serial terminals, and your real screen",
  "Coding mode (multi-thread workspaces) and Bots mode (ongoing per-agent chats)",
  "Push-to-talk voice, multi-PC fleet sync, and optional Spaceyard sandboxes",
  "Fair-code licensed, runs locally on Windows, macOS, and Linux",
];

const cloudPoints = [
  "Same Acestes workspace right in your browser, zero local installation",
  "1 persistent Spaceyard cloud desktop + extra on-demand Linux & Windows sandboxes",
  "Embedded live desktop viewer inside chat so you can watch or take over",
  "Frontier AI models already connected (Claude, GPT, Gemini, Grok, Kimi) on monthly credits",
  "Always-on 24/7 Telegram bots, scheduled jobs, persistent memory, and encrypted secrets",
];

export function Pricing() {
  return (
    <Section id="download" label="Pricing and downloads">
      <SectionHeader
        eyebrow="pricing & downloads"
        title="Free on your desktop. Coming soon in the cloud."
        sub="Start today with the free desktop app using the AI accounts you already own, or see what is coming with hosted Acestes Cloud."
        className="border-b border-line"
      />

      <div className="grid lg:grid-cols-2">
        {/* Left: Acestes Desktop */}
        <div className="flex flex-col border-b border-line lg:border-r lg:border-b-0">
          <Reveal className="flex flex-1 flex-col justify-between gap-8 px-5 py-10 sm:px-12 sm:py-12">
            <div>
              <div data-r className="flex items-center justify-between gap-3">
                <span className="font-mono text-[12px] tracking-[0.18em] text-accent uppercase">Acestes Desktop</span>
                <span className="rounded-full border border-line bg-panel px-2.5 py-1 font-mono text-[11px] text-muted">
                  Available now · v<AppVersion />
                </span>
              </div>
              <p data-r className="mt-5 flex items-baseline gap-2">
                <span className="text-[58px] leading-none font-medium tracking-[-0.04em]">$0</span>
                <span className="text-[17px] text-muted">/ forever</span>
              </p>
              <p data-r className="mt-3 text-[15.5px] leading-relaxed text-muted">
                Install locally and drive the coding agents already signed in on your machine.{" "}
                <a
                  href={site.license}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-fg underline decoration-line underline-offset-4 hover:decoration-fg"
                >
                  Fair-code licensed
                </a>
                .
              </p>

              <ul data-r className="mt-7 space-y-3">
                {desktopPoints.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-muted">
                    <span className="mt-0.5 shrink-0 text-accent">
                      <Icon icon={Tick02Icon} size={16} strokeWidth={2.3} />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div data-r className="flex flex-wrap items-center gap-4 pt-2">
              <DownloadButton other={false} />
              <a
                href="/desktop"
                data-hover
                className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-muted transition-colors hover:text-fg"
              >
                Desktop overview
                <Icon icon={ArrowRight01Icon} size={15} strokeWidth={2} nudge="x" />
              </a>
            </div>
          </Reveal>

          {/* Direct build links */}
          <div className="border-t border-line">
            <div className="flex items-center justify-between px-5 py-4 sm:px-12">
              <h3 className="text-[15px] font-medium tracking-[-0.01em]">All desktop builds</h3>
              <a
                href={site.releases}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[13px] text-muted hover:text-fg"
              >
                GitHub Releases ↗
              </a>
            </div>
            <ul className="border-t border-line">
              {builds.map((b) => (
                <li key={b.file} className="border-b border-line last:border-b-0">
                  <a
                    href={downloadUrl(b.file)}
                    data-hover
                    className="group/b flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-panel sm:px-12"
                  >
                    <OSIcon os={b.os} size={15} className="text-muted group-hover/b:text-fg" />
                    <span className="flex-1 text-[14.5px]">
                      <span className="font-medium">{b.system}</span>{" "}
                      <span className="text-muted">· {b.detail}</span>
                    </span>
                    <span className="hidden font-mono text-[11.5px] text-subtle sm:inline">{b.file}</span>
                    <Icon
                      icon={Download04Icon}
                      size={15}
                      nudge="y"
                      className="text-subtle transition-colors group-hover/b:text-fg"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: Acestes Cloud */}
        <Reveal className="flex flex-col justify-between gap-8 bg-panel/35 px-5 py-10 sm:px-12 sm:py-12">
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

            <p data-r className="mt-5 flex items-baseline gap-2.5">
              <span className="text-[46px] leading-none font-medium tracking-[-0.04em] sm:text-[52px]">
                Hosted SaaS
              </span>
            </p>
            <p data-r className="mt-3 text-[15.5px] leading-relaxed text-muted">
              The same Acestes product hosted for you in the browser. Spaceyard cloud desktops and frontier AI models
              come pre-connected under one monthly subscription.
            </p>

            <ul data-r className="mt-7 space-y-3">
              {cloudPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-muted">
                  <span className="mt-0.5 shrink-0 text-accent">
                    <Icon icon={Tick02Icon} size={16} strokeWidth={2.3} />
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div data-r className="mt-8 rounded-2xl border border-line bg-bg p-5">
              <p className="font-mono text-[11px] tracking-[0.16em] text-subtle uppercase">Built for zero setup</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted">
                Sign in from any browser, get a ready-to-use Spaceyard VM and bundled models right away, and keep your
                agents answering on Telegram 24/7 even after you close the tab.
              </p>
            </div>
          </div>

          <div data-r className="flex flex-wrap items-center gap-4 pt-2">
            <a
              href="/cloud"
              data-hover
              data-press
              className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-bg px-6 text-[15px] font-medium text-fg transition-colors hover:border-fg/35 hover:bg-panel-2"
            >
              <span>Explore Acestes Cloud</span>
              <Icon icon={ArrowRight01Icon} size={16} strokeWidth={2} nudge="x" />
            </a>
            <span className="font-mono text-[12px] text-subtle">Monthly plans & credit top-ups · launching soon</span>
          </div>
        </Reveal>
      </div>

      <Succession />
    </Section>
  );
}
