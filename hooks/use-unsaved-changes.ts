"use client";

import { useEffect } from "react";

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    const follow = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.download) return;
      const next = new URL(anchor.href);
      if (next.href === window.location.href || (next.pathname === window.location.pathname && next.hash)) return;
      if (!window.confirm("Discard your unsaved changes? Choose Cancel to keep editing.")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", follow, true); };
  }, [dirty]);
}
