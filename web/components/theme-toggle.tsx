"use client";
import { useEffect, useState } from "react";

export type Theme = "light" | "dark" | "system";
const KEY = "sb-theme";
const META = { light: "#f6f7f5", dark: "#0f1514" };   // browser / phone status bar colour
function apply(t: Theme) {
  const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const c = document.documentElement.classList; c.toggle("dark", dark); c.toggle("light", !dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? META.dark : META.light));
}
const OPTIONS: { v: Theme; icon: string; label: string }[] = [{ v: "light", icon: "☀️", label: "Light" }, { v: "dark", icon: "🌙", label: "Dark" }, { v: "system", icon: "🖥️", label: "Auto" }];

/** Light / dark / follow-the-device switch. The choice is remembered on this device (browser, desktop app and Android app alike).
 *  variant "icon": one small button that cycles through the three (for crowded headers). variant "segmented": all three side by side. */
export default function ThemeToggle({ variant = "segmented", className = "" }: { variant?: "icon" | "segmented"; className?: string }) {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    let t: Theme = "system"; try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") t = v; } catch { /* storage blocked: stay on Auto */ }
    setTheme(t);
    const mq = window.matchMedia("(prefers-color-scheme: dark)"); const follow = () => { let cur: Theme = "system"; try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") cur = v; } catch { /* ignore */ } if (cur === "system") apply("system"); };
    mq.addEventListener("change", follow); return () => mq.removeEventListener("change", follow);   // Auto really follows the device, live
  }, []);
  const choose = (t: Theme) => { setTheme(t); try { if (t === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch { /* ignore */ } apply(t); };
  if (variant === "icon") {
    const cur = OPTIONS.find((o) => o.v === theme)!, next = OPTIONS[(OPTIONS.indexOf(cur) + 1) % 3];
    return <button type="button" onClick={() => choose(next.v)} title={`Theme: ${cur.label}. Tap for ${next.label}`} aria-label={`Theme: ${cur.label}. Tap to switch to ${next.label}`}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-base hover:bg-line ${className}`}>{cur.icon}</button>;
  }
  return (
    <div role="group" aria-label="Colour theme" className={`inline-flex overflow-hidden rounded-lg border border-line text-xs ${className}`}>
      {OPTIONS.map((o) => <button key={o.v} type="button" aria-pressed={theme === o.v} onClick={() => choose(o.v)} className={`px-2.5 py-1.5 ${theme === o.v ? "bg-brand font-semibold text-white dark:text-black" : "text-mute hover:bg-line"}`}>{o.icon} {o.label}</button>)}
    </div>
  );
}
