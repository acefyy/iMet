import Link from "@/components/shell/navigation-link";
import Image from "next/image";
import { RiArrowRightUpLine } from "@remixicon/react";
import { Appearance } from "@/components/shell/appearance";

export function Footer() {
  return <footer className="site-footer">
    <div className="page-width footer-sheet">
      <div className="footer-top">
        <p className="footer-sentence">Good conversations.<br />Something to remember.</p>
        <nav className="footer-links" aria-label="Footer">
          <Link href="/demo/people">Explore the demo<RiArrowRightUpLine size={18} aria-hidden /></Link>
          <Link href="/privacy">Privacy<RiArrowRightUpLine size={18} aria-hidden /></Link>
          <Link href="/help">Help<RiArrowRightUpLine size={18} aria-hidden /></Link>
        </nav>
      </div>
      <div className="footer-mast" aria-hidden="true"><Image src="/brand/symbol-paper.svg" width={120} height={120} alt="" /><span>iMet</span><span className="footer-bookmark" /></div>
      <div className="footer-bottom"><p>iMet. A place for the people you remember.</p><Appearance /><Link href="#main">Back to the page</Link></div>
    </div>
  </footer>;
}
