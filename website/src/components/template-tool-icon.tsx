"use client";

import {
  Clock01Icon,
  ComputerIcon,
  ComputerTerminal01Icon,
  Globe02Icon,
  HardDriveIcon,
} from "@hugeicons/core-free-icons";
import type { TemplateToolId } from "@/lib/bot-templates";
import { ChannelMark } from "./channel-mark";
import { BrandIcon, Icon } from "./icon";

/**
 * Renders the icon for a tool/platform on a bot template card or detail page.
 * Real brand marks for known apps and OSes; clean Hugeicons for generic tools.
 */
export function TemplateToolIcon({
  tool,
  size = 15,
  color = false,
  className = "",
}: {
  tool: TemplateToolId;
  size?: number;
  color?: boolean;
  className?: string;
}) {
  switch (tool) {
    case "github":
      return <BrandIcon name="github" size={size} className={className} />;
    case "windows":
      return <BrandIcon name="windows" size={Math.round(size * 0.9)} className={className} />;
    case "mac":
      return <BrandIcon name="apple" size={size} className={className} />;
    case "linux":
      return <BrandIcon name="linux" size={Math.round(size * 1.05)} className={className} />;
    case "telegram":
      return <ChannelMark name="telegram" tone={color ? "color" : "mono"} size={size} className={className} />;
    case "discord":
      return <ChannelMark name="discord" tone={color ? "color" : "mono"} size={size} className={className} />;
    case "slack":
      return <ChannelMark name="slack" tone={color ? "color" : "mono"} size={size} className={className} />;
    case "ssh":
      return <Icon icon={ComputerTerminal01Icon} size={size} strokeWidth={1.8} className={className} />;
    case "desktop":
      return <Icon icon={ComputerIcon} size={size} strokeWidth={1.8} className={className} />;
    case "web":
      return <Icon icon={Globe02Icon} size={size} strokeWidth={1.8} className={className} />;
    case "backups":
      return <Icon icon={HardDriveIcon} size={size} strokeWidth={1.8} className={className} />;
    case "schedule":
      return <Icon icon={Clock01Icon} size={size} strokeWidth={1.8} className={className} />;
  }
}
