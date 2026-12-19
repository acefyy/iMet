import Link from "@/components/shell/navigation-link";
import { RiArrowRightLine, RiSearchLine, RiShieldKeyholeLine, RiBookmarkLine, RiStarLine, RiFileTextLine } from "@remixicon/react";
import { AppLink } from "@/components/ui/actions";
import { MemoryNote } from "@/components/people/memory-note";
import { BadgeLanyard } from "@/components/people/lanyard";
import { MemorySampler } from "@/components/people/memory-sampler";
import { landingPerson } from "@/lib/demo/fixtures";

export default function Home() {
  return <>
    <section className="landing-hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title" className="hero-heading">Keep more than a <span className="marker">name.</span></h1>
        <p className="hero-description">Save who they are, where you met, and what you talked about.</p>
        <div className="action-row"><AppLink href="/demo/people" trailingIcon={RiArrowRightLine}>Try demo</AppLink><AppLink href="/signup" variant="secondary">Create account</AppLink></div>
        <p className="hero-hint">No account needed to look around.</p>
        <div className="hero-example"><span className="meta muted">A small detail can bring someone back.</span><Link href="/demo/people/ali-raza"><RiSearchLine size={20} aria-hidden /><span>The Shopify designer I met through Hassan</span><RiArrowRightLine size={20} aria-hidden /></Link></div>
      </div>
      <figure className="hero-art">
        <div className="hero-stage-label" aria-hidden="true"><RiBookmarkLine size={18} />Worth remembering</div>
        <BadgeLanyard person={landingPerson} compact />
        <MemoryNote heading="A detail worth keeping" attach="tape" rotate={-2} className="hero-memory-note"><p>Met Ali at NIC Lahore through Hassan. He designs Shopify stores.</p></MemoryNote>
        <figcaption className="hero-art-caption">Keep the little things that make someone familiar.</figcaption>
      </figure>
    </section>
    <section className="landing-recall" aria-labelledby="recall-title">
      <div className="recall-copy"><h2 id="recall-title">The name is only the beginning.</h2><p>You might remember a place, an introduction, or a conversation before you remember a name. Keep those details together.</p><p className="recall-annotation">Start with the bit that stuck.</p><AppLink href="/demo/people" variant="secondary" trailingIcon={RiArrowRightLine}>Look through the collection</AppLink></div>
      <MemorySampler />
    </section>
    <section className="landing-story" aria-labelledby="story-title">
      <h2 id="story-title">Keep the person.<br />Keep the context.</h2>
      <ol className="story-steps">
        <li><RiFileTextLine size={24} aria-hidden /><div><h3>Start with a little context</h3><p>Open a badge to see who they are and where you met.</p></div></li>
        <li><RiSearchLine size={24} aria-hidden /><div><h3>Find the familiar detail</h3><p>Search for a name, place, tag, or word from a memory.</p></div></li>
        <li><RiStarLine size={24} aria-hidden /><div><h3>Keep them close</h3><p>Favorite a person to find them again.</p></div></li>
      </ol>
    </section>
    <section className="landing-privacy" aria-labelledby="privacy-title">
      <div className="privacy-heading"><RiShieldKeyholeLine size={32} aria-hidden /><h2 id="privacy-title">A little space to try it.</h2></div>
      <div className="privacy-copy"><p>Your demo edits stay in this browser. Add people and memories, then search them by a familiar detail. AI suggestions and voice are optional when configured, with a small daily demo allowance.</p><p>Page views are counted with Vercel Web Analytics. Your demo records leave this browser only when you choose an AI or voice action.</p><Link href="/privacy" className="privacy-link">Read about your demo data<RiArrowRightLine size={18} aria-hidden /></Link></div>
      <div className="privacy-demo"><AppLink href="/demo/people" trailingIcon={RiArrowRightLine}>Try demo</AppLink><span>No signup to explore.</span></div>
    </section>
  </>;
}
