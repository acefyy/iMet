"use client";

import { ThemeProvider } from "next-themes";
import { PageTransition, usePageNavigation } from "@/components/shell/page-transition";
import { RouterProvider } from "react-aria-components";
import { DemoProvider } from "@/components/demo/demo-provider";
import type { ReactNode } from "react";

function AppProviders({ children }: { children: ReactNode }) {
  const navigate = usePageNavigation();
  return <RouterProvider navigate={navigate}>{children}</RouterProvider>;
}

export function Providers({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="imet:appearance:v1" disableTransitionOnChange>
    <DemoProvider><PageTransition><AppProviders>{children}</AppProviders></PageTransition></DemoProvider>
  </ThemeProvider>;
}
