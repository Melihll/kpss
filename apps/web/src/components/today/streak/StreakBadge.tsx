/** ADAPTED from Trophy UI StreakBadge — MIT, Copyright (c) 2026 Trophy.
 * Source: trophyso/ui@040f56d1773568a84cb8ebf50d53807ef36d791d.
 * Full license: public/licenses/TROPHY_UI_MIT.txt. Native button/CSS replace cva/Tailwind.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Fire } from "@phosphor-icons/react/Fire";
import { Lightning } from "@phosphor-icons/react/Lightning";
import { Icon } from "../../Icon";

export interface StreakBadgeProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  length: number | null; subtitle?: string; icon?: ReactNode; demo?: boolean;
  variant?: "flame" | "bolt" | "classic";
}
export const StreakBadge = forwardRef<HTMLButtonElement, StreakBadgeProps>(function StreakBadge(
  { length, subtitle = "günlük seri", icon, demo = false, variant = "flame", className = "", ...props }, ref,
) {
  const button = useRef<HTMLButtonElement>(null);
  const [borderRunning, setBorderRunning] = useState(false);
  useImperativeHandle(ref, () => button.current!, []);
  useEffect(() => {
    if (variant === "classic" || !button.current) return;
    let visible = typeof IntersectionObserver !== "function";
    const update = () => setBorderRunning(visible && !document.hidden);
    const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting); update();
    }) : null;
    observer?.observe(button.current); update();
    document.addEventListener("visibilitychange", update);
    return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, [variant]);
  const badgeIcon = variant === "classic" ? <Icon name="repeat" /> : variant === "bolt" ? <Lightning size={18} weight="fill" /> : <Fire size={18} weight="fill" />;
  // Upstream icon → value/unit → subtitle structure retained, localized and compact.
  return <button type="button" ref={button} className={`study-streak-badge ${variant === "classic" ? "" : "study-streak-badge--premium"} ${className}`} data-badge-variant={variant} data-border-running={borderRunning && variant !== "classic" || undefined} aria-label={`${demo ? "DEMO: " : ""}${length === null ? "Seri bilgisi eksik" : `${length} günlük çalışma serisi`}, haftalık kartı aç`} {...props}>
    <span className="study-streak-badge-icon" aria-hidden="true">{icon ?? badgeIcon}</span>
    <span className="study-streak-badge-value" aria-hidden="true">{length ?? "—"}<span>{subtitle}</span></span>
    {demo && <small aria-hidden="true">DEMO</small>}
  </button>;
});
