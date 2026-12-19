"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { RiComputerLine, RiMoonLine, RiSunLine } from "@remixicon/react";
import { Select, SelectItem } from "@/components/base/select/select";
import { request } from "@/lib/client/request";

export function Appearance() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const appearanceSaveRef = useRef(Promise.resolve());
  useEffect(() => setMounted(true), []);

  function changeAppearance(value: "system" | "light" | "dark") {
    const canAnimate = document.documentElement.dataset.motion !== "paused" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTheme(value);
    if (canAnimate) {
      document.body.animate?.([{ opacity: 0.82 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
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

  return <Select label="Appearance" className="footer-theme" menuPlacement="top end"
    popoverClassName="appearance-menu" selectedKey={mounted ? theme ?? "system" : "system"}
    onSelectionChange={(key) => {
      if (key === "system" || key === "light" || key === "dark") changeAppearance(key);
    }}>
    <SelectItem id="system" textValue="System"><RiComputerLine size={18} aria-hidden />System</SelectItem>
    <SelectItem id="light" textValue="Light"><RiSunLine size={18} aria-hidden />Light</SelectItem>
    <SelectItem id="dark" textValue="Dark"><RiMoonLine size={18} aria-hidden />Dark</SelectItem>
  </Select>;
}
