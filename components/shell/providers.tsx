"use client";

import { ThemeProvider } from "next-themes";
import { useRouter } from "next/navigation";
import { RouterProvider } from "react-aria-components";
import { DemoProvider } from "@/components/demo/demo-provider";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  return <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="imet:appearance:v1" disableTransitionOnChange>
    <RouterProvider navigate={router.push}><DemoProvider>{children}</DemoProvider></RouterProvider>
  </ThemeProvider>;
}
