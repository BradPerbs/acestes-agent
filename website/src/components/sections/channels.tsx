"use client";

import { useRef, type ReactNode } from "react";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";
import type { SiteLocale } from "@/lib/i18n";
import { ChannelMark } from "../channel-mark";
import { Section } from "../frame";
import { SectionHeader } from "../section-header";

/**
 * Channels: the agent answering in Telegram, drawn as Telegram for iOS draws
 * a bot chat in its default day theme: the green wallpaper, white and pale
 * green bubbles with tails, ticks, an inline keyboard under the bot's
 * message and the bar with the attachment clip, the field and the mic.
 * The exchange is a plain one: the site is down, it finds why, you tap
 * Restart, it is back.
 */

const BLUE = "#007aff";
const OUT = "#e1fec6";
const TICK = "#4fae4e";

/** Telegram's default wallpaper colours, blended the way its gradient wallpaper is. */
const WALLPAPER = [
  "radial-gradient(70% 55% at 8% 6%, #dbddbb 0%, transparent 70%)",
  "radial-gradient(75% 60% at 95% 22%, #6ba587 0%, transparent 72%)",
  "radial-gradient(80% 60% at 10% 78%, #88b884 0%, transparent 72%)",
  "radial-gradient(80% 60% at 92% 96%, #d5d88d 0%, transparent 72%)",
  "linear-gradient(160deg, #c7d9a7, #9fc492)",
].join(", ");

function Ticks() {
  return (
    <svg width="17" height="11" viewBox="0 0 17 11" fill="none" aria-hidden="true">
      <path d="M1 6l3.2 3.2L11 2.2" stroke={TICK} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.8 8.6l.6.6L14.2 2.2" stroke={TICK} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The bubble's tail, drawn out of its bottom corner. */
function Tail({ side, color }: { side: "left" | "right"; color: string }) {
  return (
    <svg
      aria-hidden="true"
      width="10"
      height="17"
      viewBox="0 0 10 17"
      className={`absolute bottom-0 ${side === "left" ? "-left-[5px]" : "-right-[5px] -scale-x-100"}`}
    >
      <path d="M10 0v17H1.2C.5 17 .2 16.2.7 15.7 4.6 12.2 6.3 8.6 6.6 0z" fill={color} />
    </svg>
  );
}

function Time({ out, children }: { out?: boolean; children: ReactNode }) {
  return (
    <span
      className={`relative top-[5px] float-right ml-2.5 inline-flex items-center gap-0.5 text-[11.5px] ${
        out ? "text-[#4aa63f]" : "text-[#a3a3a8]"
      }`}
    >
      {children}
      {out && <Ticks />}
    </span>
  );
}

function Me({ children, time }: { children: ReactNode; time: string }) {
  return (
    <div data-msg className="flex shrink-0 justify-end pr-1.5 pl-12">
      <div className="relative rounded-[17px] px-3 pt-[6px] pb-[7px] text-[15.5px] leading-[1.3] text-black" style={{ background: OUT }}>
        {children}
        <Time out>{time}</Time>
        <Tail side="right" color={OUT} />
      </div>
    </div>
  );
}

function Bot({ children, time, keys }: { children: ReactNode; time: string; keys?: ReactNode }) {
  return (
    <div data-msg className="flex shrink-0 flex-col items-start pr-12 pl-1.5">
      <div className="relative rounded-[17px] bg-white px-3 pt-[6px] pb-[7px] text-[15.5px] leading-[1.3] text-black">
        {children}
        <Time>{time}</Time>
        <Tail side="left" color="#ffffff" />
      </div>
      {keys}
    </div>
  );
}

/** Status bar glyphs, iOS style. */
function StatusIcons() {
  return (
    <span className="flex items-center gap-[5px]" aria-hidden="true">
      <svg width="17" height="11" viewBox="0 0 17 11" fill="#000">
        <rect x="0" y="7" width="3" height="4" rx="0.8" />
        <rect x="4.6" y="5" width="3" height="6" rx="0.8" />
        <rect x="9.2" y="2.6" width="3" height="8.4" rx="0.8" />
        <rect x="13.8" y="0" width="3" height="11" rx="0.8" />
      </svg>
      <svg width="15" height="11" viewBox="0 0 15 11" fill="#000">
        <path d="M7.5 2.3c2 0 3.9.8 5.3 2.1l1.1-1.1A9 9 0 0 0 7.5.7 9 9 0 0 0 1.1 3.3l1.1 1.1a7.6 7.6 0 0 1 5.3-2.1z" />
        <path d="M7.5 5.4c1.2 0 2.3.5 3.1 1.2l1.1-1.1a6 6 0 0 0-8.4 0l1.1 1.1c.8-.7 1.9-1.2 3.1-1.2z" />
        <path d="M7.5 8.4c.4 0 .8.2 1 .4L7.5 10 6.5 8.8c.2-.2.6-.4 1-.4z" />
      </svg>
      <svg width="25" height="12" viewBox="0 0 25 12" fill="none">
        <rect x="0.5" y="0.5" width="21" height="11" rx="3.4" stroke="#000" strokeOpacity="0.35" />
        <rect x="2" y="2" width="18" height="8" rx="2.2" fill="#000" />
        <path d="M23 4v4c.8-.3 1.3-1.1 1.3-2S23.8 4.3 23 4z" fill="#000" fillOpacity="0.4" />
      </svg>
    </span>
  );
}

function Phone({ zh }: { zh: boolean }) {
  return (
    <div className="mx-auto w-full max-w-[360px] rounded-[54px] bg-[#0b0b0c] p-[11px] shadow-[0_40px_100px_-30px_rgb(0_0_0/0.8)] ring-1 ring-white/15">
      <div className="relative flex h-[720px] flex-col overflow-hidden rounded-[44px] bg-[#f7f7f7] font-[-apple-system,BlinkMacSystemFont,'SF_Pro_Text','Segoe_UI',Roboto,sans-serif] antialiased">
        {/* Status bar and the island */}
        <div className="relative flex h-[50px] shrink-0 items-center justify-between px-8 pt-2.5">
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-black">9:41</span>
          <span aria-hidden="true" className="absolute top-[11px] left-1/2 h-[30px] w-[102px] -translate-x-1/2 rounded-full bg-black" />
          <StatusIcons />
        </div>

        {/* Navigation bar */}
        <div className="relative z-10 flex h-[52px] shrink-0 items-center border-b border-black/[0.12] bg-[#f7f7f7]/95 px-2 backdrop-blur">
          <span className="flex items-center gap-0.5 text-[17px]" style={{ color: BLUE }}>
            <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden="true">
              <path d="M10 2L2.5 10 10 18" stroke={BLUE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {zh ? "聊天" : "Chats"}
          </span>
          <div className="absolute inset-x-0 flex flex-col items-center leading-tight">
            <span className="text-[16.5px] font-semibold text-black">Acestes</span>
            <span className="relative h-[16px] text-[13px]">
              <span data-sub-idle className="text-[#636369]">
                {zh ? "机器人" : "bot"}
              </span>
              <span data-sub-typing className="absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap opacity-0" style={{ color: BLUE }}>
                {zh ? "正在输入..." : "typing…"}
              </span>
            </span>
          </div>
          <span className="relative ml-auto grid size-[37px] place-items-center rounded-full bg-gradient-to-b from-[#a78bfa] to-[#7c3aed]">
            <span
              className="block bg-white"
              style={{
                maskImage: "url(/brand/mark.png)",
                WebkitMaskImage: "url(/brand/mark.png)",
                maskSize: "contain",
                WebkitMaskSize: "contain",
                maskRepeat: "no-repeat",
                height: 16,
                aspectRatio: "352 / 406",
              }}
            />
          </span>
        </div>

        {/* The chat, newest at the bottom */}
        <div className="relative min-h-0 flex-1" style={{ background: WALLPAPER }}>
          <div data-chat data-reveal className="absolute inset-0 flex flex-col justify-end gap-[7px] overflow-hidden px-1.5 pb-2.5">
            <div data-msg className="flex shrink-0 justify-center pb-1">
              <span className="rounded-full bg-black/[0.18] px-2.5 py-[3px] text-[13px] font-medium text-white backdrop-blur">
                {zh ? "今天" : "Today"}
              </span>
            </div>

            <Me time="9:41">
              {zh ? "商城网站是不是挂了？客户说打不开" : "Is the shop website down? A customer says it won't load"}
            </Me>

            <Bot
              time="9:42"
              keys={
                <div data-keys className="mt-[5px] grid w-full grid-cols-2 gap-[5px]">
                  <span
                    data-press-target
                    className="flex h-[38px] items-center justify-center rounded-[11px] bg-black/[0.22] text-[15px] font-medium text-white backdrop-blur"
                  >
                    {zh ? "立即重启" : "Restart it"}
                  </span>
                  <span className="flex h-[38px] items-center justify-center rounded-[11px] bg-black/[0.22] text-[15px] font-medium text-white backdrop-blur">
                    {zh ? "先等等" : "Not now"}
                  </span>
                </div>
              }
            >
              {zh
                ? "是的。昨晚更新后服务器内存耗尽，重启一下即可恢复。"
                : "It is. The server ran out of memory after last night's update. A restart fixes it."}
            </Bot>

            <Bot time="9:42">
              {zh
                ? "已处理 ✅ 网站已恢复且打开很快，今晚我会继续盯着。"
                : "Done ✅ The site is back and loading fast. I'll keep an eye on it tonight."}
            </Bot>

            <Me time="9:43">{zh ? "太靠谱了 🙏" : "Legend 🙏"}</Me>
          </div>
        </div>

        {/* Input bar */}
        <div className="flex shrink-0 items-end gap-2 border-t border-black/[0.1] bg-[#f7f7f7] px-2.5 pt-[7px] pb-[30px]">
          <svg width="26" height="34" viewBox="0 0 26 34" fill="none" aria-hidden="true" className="shrink-0">
            <path
              d="M18 11.5l-7.6 7.6a2.4 2.4 0 0 0 3.4 3.4l8-8a4.6 4.6 0 0 0-6.5-6.5l-8 8a6.8 6.8 0 0 0 9.6 9.6l7-7"
              stroke="#8e8e93"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="flex h-[34px] min-w-0 flex-1 items-center rounded-full border border-black/[0.12] bg-white pr-2 pl-3.5 text-[16px] text-[#6e6e73]">
            {zh ? "发消息" : "Message"}
            <span className="ml-auto grid size-[22px] place-items-center rounded-[6px] border-[1.6px] border-[#6e6e73] text-[13px] leading-none font-semibold text-[#6e6e73]">
              /
            </span>
          </span>
          <svg width="26" height="34" viewBox="0 0 26 34" fill="none" aria-hidden="true" className="shrink-0">
            <rect x="9" y="6" width="8" height="14" rx="4" stroke="#8e8e93" strokeWidth="1.9" />
            <path d="M5.5 16a7.5 7.5 0 0 0 15 0M13 23.5V28" stroke="#8e8e93" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </div>
        <span aria-hidden="true" className="absolute bottom-2 left-1/2 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}

export function Channels({ locale = "en" }: { locale?: SiteLocale }) {
  const zh = locale === "zh";
  const root = useRef<HTMLDivElement>(null);

  // The exchange, message by message, once the section is in view; it
  // pauses off screen and plays again after a rest.
  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      const q = gsap.utils.selector(el);
      const chat = q("[data-chat]")[0] as HTMLElement | undefined;
      if (!chat) return;
      gsap.set(chat, { autoAlpha: 1 });
      if (prefersReducedMotion()) {
        gsap.set(q("[data-keys]"), { display: "none" });
        return;
      }

      const msgs = q("[data-msg]");
      const keys = q("[data-keys]");
      const target = q("[data-press-target]");
      const idle = q("[data-sub-idle]");
      const typing = q("[data-sub-typing]");

      const tl = gsap.timeline({ paused: true, delay: 0.3, repeat: -1, repeatDelay: 3.5 });
      tl.set(msgs, { height: 0, autoAlpha: 0, overflow: "hidden" });
      tl.set(keys, { height: "auto", autoAlpha: 1, marginTop: 5 });
      tl.set(target, { backgroundColor: "rgba(0,0,0,0.22)" });

      const show = (m: Element, at: string | number = ">") =>
        tl.fromTo(m, { height: 0, autoAlpha: 0 }, { height: "auto", autoAlpha: 1, duration: 0.45, ease: "power3.out" }, at);
      const type = (seconds: number) => {
        tl.to(idle, { autoAlpha: 0, duration: 0.15 });
        tl.to(typing, { autoAlpha: 1, duration: 0.15 }, "<");
        tl.to({}, { duration: seconds });
        tl.to(typing, { autoAlpha: 0, duration: 0.15 });
        tl.to(idle, { autoAlpha: 1, duration: 0.15 }, "<");
      };

      show(msgs[0], 0.1);
      show(msgs[1], "+=0.3");
      type(1.6);
      show(msgs[2], "<");
      // The tap on Restart it, then the bot edits its message and the keyboard goes.
      tl.to(target, { scale: 0.95, backgroundColor: "rgba(0,0,0,0.34)", duration: 0.12, ease: "power2.in" }, "+=1.4")
        .to(target, { scale: 1, duration: 0.2, ease: "power2.out" })
        .to(keys, { height: 0, marginTop: 0, autoAlpha: 0, duration: 0.3, ease: "power2.inOut" }, "+=0.4");
      type(1.4);
      show(msgs[3], "<");
      show(msgs[4], "+=1.2");
      tl.to({}, { duration: 3 });

      const st = ScrollTrigger.create({
        trigger: el,
        start: "top 70%",
        end: "bottom 15%",
        onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
      });
      if (st.isActive) tl.play();
    },
    { scope: root },
  );

  return (
    <Section id="channels" label={zh ? "消息渠道" : "Channels"}>
      <SectionHeader
        eyebrow={zh ? "随时在手机上" : "on your phone"}
        title={zh ? "走到哪都能直接派活。" : "Message it from anywhere."}
        sub={
          zh
            ? "通过 Telegram、Discord、Slack 或 Matrix 随时发消息派发任务，并实时收到执行结果。"
            : "Send it work from Telegram, Discord, Slack or Matrix, and get answers back."
        }
        className="border-b border-line"
      />

      <div ref={root} className="relative overflow-hidden px-3 py-12 sm:px-8 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--dot)_1px,transparent_1.4px)] [mask-image:linear-gradient(to_bottom,transparent,#000_70%)] [background-size:16px_16px]"
        />
        <div className="relative">
          <Phone zh={zh} />
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-[14px] text-muted">
            <span>{zh ? "同样支持" : "Also in"}</span>
            {(["discord", "slack", "matrix"] as const).map((n) => (
              <span key={n} className="inline-flex items-center gap-2 text-fg">
                <ChannelMark name={n} tone="color" size={18} className="text-fg" />
                <span className="capitalize">{n}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
