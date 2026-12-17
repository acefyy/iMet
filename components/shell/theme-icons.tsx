"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";

export function ThemeIcons() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const browserTheme = window.matchMedia("(prefers-color-scheme: dark)");
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/svg+xml";
    icon.sizes.add("any");
    icon.dataset.imetThemeIcon = "";

    // Browser chrome follows the device, even when the page theme is overridden.
    const updateIcon = () => {
      icon.href = browserTheme.matches ? "/favicon-dark.svg" : "/favicon-light.svg";
    };

    updateIcon();
    document.head.append(icon);
    browserTheme.addEventListener("change", updateIcon);

    return () => {
      browserTheme.removeEventListener("change", updateIcon);
      icon.remove();
    };
  }, [resolvedTheme]);

  return null;
}
