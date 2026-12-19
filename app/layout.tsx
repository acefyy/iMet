import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Caveat, IBM_Plex_Mono } from "next/font/google";
import { SiteAnalytics } from "@/components/shell/site-analytics";
import { Footer } from "@/components/shell/footer";
import { ThemeIcons } from "@/components/shell/theme-icons";
import { Providers } from "@/components/shell/providers";
import { Header } from "@/components/shell/header";
import { ConnectionStatus } from "@/components/shell/connection-status";
import { DemoNotice } from "@/components/demo/demo-notice";
import "@/styles/globals.css";

const geist = localFont({ src: "../public/fonts/geist-variable.ttf", variable: "--font-geist", weight: "100 900", display: "swap" });
const bricolage = localFont({ src: "../public/fonts/bricolage-grotesque-variable.ttf", variable: "--font-bricolage", weight: "200 800", display: "swap" });
const caveat = Caveat({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-caveat", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "iMet | Keep more than a name.", template: "%s | iMet" },
  description: "Save who they are, where you met, and what you talked about. Explore a fictional collection in the iMet demo.",
  applicationName: "iMet",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
      { url: "/favicon-light.svg", type: "image/svg+xml", sizes: "any", media: "(prefers-color-scheme: light)" },
      { url: "/favicon-dark.svg", type: "image/svg+xml", sizes: "any", media: "(prefers-color-scheme: dark)" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "iMet" },
  referrer: "strict-origin-when-cross-origin",
};

export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F7F6F2" }, { media: "(prefers-color-scheme: dark)", color: "#191B18" }],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning className={`${geist.variable} ${bricolage.variable} ${caveat.variable} ${plexMono.variable}`}>
    <body><Providers>
      <ThemeIcons />
      <a className="skip-link" href="#main">Skip to content</a>
      <DemoNotice /><Header /><ConnectionStatus />
      <main id="main" className="page-width">{children}</main>
      <Footer />
      <SiteAnalytics />
    </Providers></body>
  </html>;
}
