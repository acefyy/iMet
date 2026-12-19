"use client";

import { useEffect, useRef, useState } from "react";
import { AppButton } from "@/components/ui/actions";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const INSTALL_DISMISS_KEY = "imet:install-prompt-dismissed:v1";

export function ConnectionStatus() {
  const [offline, setOffline] = useState(false);
  const [fallbackUnavailable, setFallbackUnavailable] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const waitingWorker = useRef<ServiceWorker | null>(null);
  const reloading = useRef(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    try {
      if (window.sessionStorage.getItem(INSTALL_DISMISS_KEY) === "true") setInstallDismissed(true);
    } catch { /* ignore storage errors */ }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    let registration: ServiceWorkerRegistration | undefined;
    let onControllerChange: (() => void) | undefined;
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      // A first visit installs and claims the page without a previous worker.
      // Reloading then would interrupt the page the visitor just opened.
      const hadController = Boolean(navigator.serviceWorker.controller);
      const watchInstalling = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            waitingWorker.current = worker;
            setUpdateReady(true);
          }
        });
      };

      onControllerChange = () => {
        if (!hadController || reloading.current) return;
        reloading.current = true;
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

      navigator.serviceWorker.register("/sw.js").then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorker.current = reg.waiting;
          setUpdateReady(true);
        }
        reg.addEventListener("updatefound", () => watchInstalling(reg.installing));
      }).catch(() => setFallbackUnavailable(true));
    }

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      if (onControllerChange && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      }
      void registration;
    };
  }, []);

  async function installApp() {
    if (!installPrompt || installing) return;
    setInstalling(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setInstallPrompt(null);
      else dismissInstall();
    } catch {
      setInstallPrompt(null);
    } finally {
      setInstalling(false);
    }
  }

  function dismissInstall() {
    setInstallDismissed(true);
    try { window.sessionStorage.setItem(INSTALL_DISMISS_KEY, "true"); } catch { /* ignore */ }
  }

  function applyUpdate() {
    const worker = waitingWorker.current;
    if (!worker || updating) return;
    setUpdating(true);
    worker.postMessage({ type: "SKIP_WAITING" });
  }

  const showInstall = Boolean(installPrompt && !installDismissed);
  if (!offline && !fallbackUnavailable && !updateReady && !showInstall) return null;

  return <>
    {(offline || fallbackUnavailable) && <div className="connection-notice" role="status">{offline ? "You're offline. This open demo still works. Reconnect to open pages that have not loaded yet." : "Offline fallback is unavailable in this browser. Keep an internet connection when opening new pages."}</div>}
    {updateReady && <div className="connection-notice pwa-notice" role="status" aria-live="polite">
      <div className="page-width pwa-notice-inner">
        <span>A newer version of iMet is ready.</span>
        <div className="pwa-notice-actions">
          <AppButton type="button" variant="secondary" disabled={updating} onClick={applyUpdate}>{updating ? "Updating…" : "Reload to update"}</AppButton>
        </div>
      </div>
    </div>}
    {showInstall && <div className="connection-notice pwa-notice" role="region" aria-label="Install iMet">
      <div className="page-width pwa-notice-inner">
        <span>Add iMet to your home screen for quicker access.</span>
        <div className="pwa-notice-actions">
          <AppButton type="button" variant="secondary" disabled={installing} onClick={() => { void installApp(); }}>{installing ? "Opening…" : "Install app"}</AppButton>
          <AppButton type="button" variant="ghost" disabled={installing} onClick={dismissInstall}>Not now</AppButton>
        </div>
      </div>
    </div>}
  </>;
}
