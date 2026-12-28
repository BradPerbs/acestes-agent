import { ComputerIcon, Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import "@/styles/theme-wave.css";
import { useTheme } from "@/lib/theme";
import { useMounted } from "@/lib/use-client-info";
import { Icon } from "./icon";

/** One-tap light/dark flip. Both icons render; CSS shows the right one, so no hydration flicker. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      onClick={(e) => setTheme(resolvedTheme === "dark" ? "light" : "dark", e)}
      className={`relative grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-panel-2 hover:text-fg ${className}`}
    >
      <span data-theme-icon className="hidden dark:inline-flex">
        <Icon icon={Sun03Icon} size={18} />
      </span>
      <span data-theme-icon className="inline-flex dark:hidden">
        <Icon icon={Moon02Icon} size={18} />
      </span>
    </button>
  );
}

const options = [
  { value: "system", label: "System", icon: ComputerIcon },
  { value: "light", label: "Light", icon: Sun03Icon },
  { value: "dark", label: "Dark", icon: Moon02Icon },
] as const;

/** System / Light / Dark segmented switch for the footer. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex items-center gap-0.5 rounded-full bg-control p-0.5"
    >
      {options.map((o) => {
        const active = mounted && theme === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={(e) => setTheme(o.value, e)}
            className={`grid size-7 place-items-center rounded-full transition-colors ${
              active ? "bg-panel text-fg shadow-sm" : "text-subtle hover:text-fg"
            }`}
          >
            <Icon icon={o.icon} size={14} />
          </button>
        );
      })}
    </div>
  );
}
