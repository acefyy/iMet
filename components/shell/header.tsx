"use client";

import Link from "@/components/shell/navigation-link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { RiLoginBoxLine, RiSettings3Line } from "@remixicon/react";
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
      {!inDemo && <nav className="header-nav" aria-label="Main navigation">
        {inAccount && path !== "/settings" && <AppLink href="/settings" variant="secondary" leadingIcon={RiSettings3Line}>Settings</AppLink>}
        {path === "/settings" && <AppLink href="/people" variant="secondary">Back to people</AppLink>}
        {!inAccount && path !== "/login" && <AppLink href="/login" variant="secondary" leadingIcon={RiLoginBoxLine}>Log in</AppLink>}
        {path === "/login" && <AppLink href="/signup">Create account</AppLink>}
      </nav>}
    </div>
  </header>;
}
