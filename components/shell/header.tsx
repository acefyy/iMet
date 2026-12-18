"use client";

import Link from "@/components/shell/navigation-link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { RiAddLine, RiContrast2Line, RiFolderUserLine, RiLoginBoxLine, RiSettings3Line } from "@remixicon/react";
import { Modal, ModalBody, ModalHeader, ModalTrigger } from "@/components/base/modal/modal";
import { Select, SelectItem } from "@/components/base/select/select";
import { AppButton, AppLink } from "@/components/ui/actions";

export function Header() {
  const path = usePathname();
  const inDemo = path.startsWith("/demo/people");
  const inAccount = path.startsWith("/people") || path.startsWith("/settings");
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return <header className="site-header">
    <div className="page-width header-inner">
      <Link href="/" className="brand-link" aria-label="iMet Home">
        <Image src="/brand/symbol-ink.svg" width={40} height={40} alt="" className="brand-symbol symbol-light" priority />
        <Image src="/brand/symbol-paper.svg" width={40} height={40} alt="" className="brand-symbol symbol-dark" priority />
        <span className="wordmark">iMet</span>
      </Link>
      <nav className="header-nav" aria-label="Main navigation">
        <Link className="nav-link nav-collection desktop-only" href={inDemo ? "/demo/people" : "/people"} aria-current={(inDemo && path === "/demo/people") || path === "/people" ? "page" : undefined}><RiFolderUserLine size={18} aria-hidden />Your collection</Link>
        {inDemo && <AppLink href="/demo/people/new" variant="secondary" className="desktop-only" leadingIcon={RiAddLine}>Add person</AppLink>}
        {inAccount && path.startsWith("/people") && <AppLink href="/people/new" variant="secondary" className="desktop-only" leadingIcon={RiAddLine}>Add person</AppLink>}
        {inAccount && <AppLink href="/settings" variant="ghost" className="desktop-only" leadingIcon={RiSettings3Line}>Settings</AppLink>}
        {!inDemo && !inAccount && <AppLink href="/login" variant="secondary" leadingIcon={RiLoginBoxLine}>Log in</AppLink>}
        {((inDemo && path !== "/demo/people") || (inAccount && path !== "/people")) && <Link href={inDemo ? "/demo/people" : "/people"} className="nav-link mobile-collection-link">People</Link>}
        {inAccount && path !== "/settings" && <Link href="/settings" className="nav-link mobile-settings-link">Settings</Link>}
        <ModalTrigger>
          <AppButton variant="ghost" iconOnly leadingIcon={RiContrast2Line} aria-label="Appearance" />
          <Modal size="sm" className="imet-modal">
            <ModalHeader title="Appearance" description="Choose what feels right. System follows your device." />
            <ModalBody><Select label="Theme" className="imet-select" popoverClassName="imet-select-popover" selectedKey={mounted ? theme ?? "system" : "system"} onSelectionChange={(key) => { if (key === "system" || key === "light" || key === "dark") setTheme(key); }}>
              <SelectItem id="system">System</SelectItem><SelectItem id="light">Light</SelectItem><SelectItem id="dark">Dark</SelectItem>
            </Select></ModalBody>
          </Modal>
        </ModalTrigger>
      </nav>
    </div>
  </header>;
}
