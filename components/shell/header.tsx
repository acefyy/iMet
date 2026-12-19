"use client";

import Link from "@/components/shell/navigation-link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { RiAddLine, RiFolderUserLine, RiLoginBoxLine, RiSettings3Line } from "@remixicon/react";
import { AppLink } from "@/components/ui/actions";

export function Header() {
  const path = usePathname();
  const inDemo = path.startsWith("/demo/people");
  const inAccount = path.startsWith("/people") || path.startsWith("/settings");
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
      </nav>
    </div>
  </header>;
}
