"use client";

import { useEffect, useState } from "react";

export function ConnectionStatus() {
  const [offline, setOffline] = useState(false);
  const [fallbackUnavailable, setFallbackUnavailable] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => setFallbackUnavailable(true));
    }
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline && !fallbackUnavailable) return null;
  return <div className="connection-notice" role="status">{offline ? "You're offline. This open demo still works. Reconnect to open pages that have not loaded yet." : "Offline fallback is unavailable in this browser. Keep an internet connection when opening new pages."}</div>;
}
