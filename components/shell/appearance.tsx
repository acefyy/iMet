"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { Select, SelectItem } from "@/components/base/select/select";
import { request } from "@/lib/client/request";

export function Appearance() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const appearanceSaveRef = useRef(Promise.resolve());
  useEffect(() => setMounted(true), []);

  function changeAppearance(value: "system" | "light" | "dark") {
    setTheme(value);
    appearanceSaveRef.current = appearanceSaveRef.current.then(async () => {
      try {
        const { settings } = await request<{ settings: { pauseMotion: boolean } }>("/api/account/account");
        await request("/api/account/settings", { method: "PUT", body: JSON.stringify({ appearance: value, pauseMotion: settings.pauseMotion }) });
      } catch {
        // Appearance remains saved locally when account preferences are unavailable.
      }
    });
  }

  return <Select label="Appearance" selectedKey={mounted ? theme ?? "system" : "system"}
    onSelectionChange={(key) => { if (key === "system" || key === "light" || key === "dark") changeAppearance(key); }}
    className="footer-theme">
    <SelectItem id="system">System</SelectItem><SelectItem id="light">Light</SelectItem><SelectItem id="dark">Dark</SelectItem>
  </Select>;
}
