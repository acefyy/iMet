"use client";

import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { RiArrowDownSLine } from "@remixicon/react";
import { request } from "@/lib/client/request";

export function Appearance() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const appearanceSaveRef = useRef(Promise.resolve());
  useEffect(() => setMounted(true), []);

  function changeAppearance(value: "system" | "light" | "dark") {
    const canAnimate = typeof document.startViewTransition === "function" &&
      document.documentElement.dataset.motion !== "paused" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (canAnimate) {
      document.startViewTransition(() => flushSync(() => setTheme(value)));
    } else {
      setTheme(value);
    }
    appearanceSaveRef.current = appearanceSaveRef.current.then(async () => {
      try {
        const { settings } = await request<{ settings: { pauseMotion: boolean } }>("/api/account/account");
        await request("/api/account/settings", { method: "PUT", body: JSON.stringify({ appearance: value, pauseMotion: settings.pauseMotion }) });
      } catch {
        // Appearance remains saved locally when account preferences are unavailable.
      }
    });
  }

  return <label className="footer-theme">
    Appearance
    <span>
      <select value={mounted ? theme ?? "system" : "system"} onChange={(event) => {
        const value = event.currentTarget.value;
        if (value === "system" || value === "light" || value === "dark") changeAppearance(value);
      }}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
      <RiArrowDownSLine size={18} aria-hidden />
    </span>
  </label>;
}
