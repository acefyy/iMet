"use client";

import { track } from "@vercel/analytics";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

function withoutPrivateDetails(event: BeforeSendEvent) {
  const url = new URL(event.url, window.location.origin);
  if (url.pathname.startsWith("/api/")) return null;
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/^\/people\/(?!new$)[^/]+/, "/people/person");
  return { ...event, url: url.href };
}

export function consumeAccountEvent() {
  const signal = document.cookie.split("; ").find((item) => item.startsWith("imet_event="));
  if (!signal) return;
  document.cookie = "imet_event=; Path=/; Max-Age=0; SameSite=Lax";
  switch (signal.slice("imet_event=".length)) {
    case "email_signup": track("Sign up", { method: "email" }); break;
    case "google_signup": track("Sign up", { method: "google" }); break;
    case "email_login": track("Log in", { method: "email" }); break;
    case "google_login": track("Log in", { method: "google" }); break;
    case "email_verified": track("Email verification", { result: "success" }); break;
    case "email_verification_failed": track("Email verification", { result: "failure" }); break;
  }
}

export function SiteAnalytics() {
  const pathname = usePathname();
  useEffect(() => {
    consumeAccountEvent();
  }, [pathname]);
  return <Analytics beforeSend={withoutPrivateDetails} />;
}
