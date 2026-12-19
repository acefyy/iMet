import Link from "@/components/shell/navigation-link";
import { RiArrowRightLine, RiSearchLine, RiShieldKeyholeLine, RiBookmarkLine, RiStarLine, RiFileTextLine, RiSparklingLine } from "@remixicon/react";
import { AppLink } from "@/components/ui/actions";
import { RoughAnnotation } from "@/components/ui/rough-annotation";
import { MemoryNote } from "@/components/people/memory-note";
import { BadgeLanyard } from "@/components/people/lanyard";
import { MemorySampler } from "@/components/people/memory-sampler";
import { landingPerson } from "@/lib/demo/fixtures";

export default function Home() {
  return <>
    <section className="landing-hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <span className="hero-kicker stamp-meta">Personal memory desk</span>
        <h1 id="hero-title" className="hero-heading">
          Keep <RoughAnnotation type="circle" tone="peach" strokeWidth={2.5} immediate delay={260}>more</RoughAnnotation> than a{" "}
          <RoughAnnotation type="highlight" tone="butter" immediate delay={120}>name.</RoughAnnotation>
        </h1>
        <p className="hero-description">Save who they are, where you met, and the one detail that brings them right back.</p>
        <div className="action-row">
          <AppLink href="/demo/people" trailingIcon={RiArrowRightLine}>Try demo</AppLink>
          <AppLink href="/signup" variant="secondary">Create account</AppLink>
        </div>
        <p className="hero-hint hand-note">No account needed to look around — just open a badge.</p>
        <div className="hero-example">
          <span className="meta muted stamp-meta">Try a real memory search</span>
          <Link href="/demo/people/ali-raza">
            <RiSearchLine size={18} aria-hidden />
            <span>The Shopify designer I met through Hassan</span>
            <RiArrowRightLine size={18} aria-hidden />
          </Link>
        </div>
      </div>
      <figure className="hero-art">
        <div className="hero-stage-label" aria-hidden="true">
          <RiBookmarkLine size={16} />
          <span className="hand-note">Drag to swing · Click to flip</span>
        </div>
        <BadgeLanyard person={landingPerson} />
        <MemoryNote heading="A detail worth keeping" attach="tape" rotate={-2} className="hero-memory-note">
          <p>Met Ali at NIC Lahore through Hassan. He designs Shopify stores.</p>
        </MemoryNote>
        <figcaption className="hero-art-caption">Keep the little things that make someone familiar.</figcaption>
      </figure>
    </section>

    <section className="landing-recall" aria-labelledby="recall-title">
      <div className="recall-copy">
        <span className="paper-label stamp-meta"><RiSparklingLine size={15} aria-hidden /> Instant recall</span>
        <h2 id="recall-title">
          The name is only the <RoughAnnotation type="underline" tone="focus" strokeWidth={2.5}>beginning.</RoughAnnotation>
        </h2>
        <p>You might remember a place, an introduction, or a passing conversation long before a name. Keep those fragments together on one card.</p>
        <p className="recall-annotation hand-note">Start with the bit that stuck.</p>
        <AppLink href="/demo/people" variant="secondary" trailingIcon={RiArrowRightLine}>Look through the collection</AppLink>
      </div>
      <MemorySampler />
    </section>

    <section className="landing-story" aria-labelledby="story-title">
      <div className="story-header">
        <span className="paper-label stamp-meta">How it works</span>
        <h2 id="story-title">
          Keep the person.<br />Keep the <RoughAnnotation type="highlight" tone="pistachio">context.</RoughAnnotation>
        </h2>
      </div>
      <ol className="story-steps">
        <li className="story-card">
          <div className="story-card-top">
            <span className="stamp-meta story-step-num">01</span>
            <RiFileTextLine size={20} aria-hidden />
          </div>
          <h3>Start with a little context</h3>
          <p>Open a badge to see who they are, where you met, and the note you left for yourself.</p>
        </li>
        <li className="story-card">
          <div className="story-card-top">
            <span className="stamp-meta story-step-num">02</span>
            <RiSearchLine size={20} aria-hidden />
          </div>
          <h3>Find the familiar detail</h3>
          <p>Search by a name, city, tag, or describe someone from memory in plain words.</p>
        </li>
        <li className="story-card">
          <div className="story-card-top">
            <span className="stamp-meta story-step-num">03</span>
            <RiStarLine size={20} aria-hidden />
          </div>
          <h3>Keep them close</h3>
          <p>Star people you meet often, flip through them as a stack, or record a quick voice note.</p>
        </li>
      </ol>
    </section>

    <section className="landing-privacy" aria-labelledby="privacy-title">
      <div className="privacy-heading">
        <RiShieldKeyholeLine size={32} aria-hidden />
        <h2 id="privacy-title">
          A <RoughAnnotation type="underline" tone="ink" strokeWidth={2.2}>private</RoughAnnotation> space to try it.
        </h2>
      </div>
      <div className="privacy-copy">
        <p>Your demo edits stay right in this browser. Add people, record memories, and search by any detail. AI suggestions and voice are optional when configured.</p>
        <p>Page views are counted with Vercel Web Analytics. Your demo records leave this browser only when you choose an AI or voice action.</p>
        <Link href="/privacy" className="privacy-link">Read about your demo data<RiArrowRightLine size={18} aria-hidden /></Link>
      </div>
      <div className="privacy-demo">
        <AppLink href="/demo/people" trailingIcon={RiArrowRightLine}>Try demo</AppLink>
        <span className="hand-note">No signup to explore.</span>
      </div>
    </section>
  </>;
}
