import Link from "@/components/shell/navigation-link";
import { RiArrowRightLine, RiArrowRightUpLine, RiMapPinLine, RiSearchLine, RiShieldKeyholeLine, RiStarFill } from "@remixicon/react";
import { AppLink } from "@/components/ui/actions";
import { RoughAnnotation } from "@/components/ui/rough-annotation";
import { MemoryNote } from "@/components/people/memory-note";
import { BadgeLanyard } from "@/components/people/lanyard";
import { MemorySampler } from "@/components/people/memory-sampler";
import { landingPerson } from "@/lib/demo/fixtures";
import { initials } from "@/lib/domain/person";

function PenArrow() {
  return <svg className="pen-arrow" viewBox="0 0 98 56" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 6C19 35 61 39 64 19C67 1 27 17 51 38C60 46 78 48 93 42M81 35L94 42L85 53" />
  </svg>;
}

function MeetingStory() {
  return <section className="landing-story" id="how-it-works" aria-labelledby="story-title">
    <h2 id="story-title">From hello to <span className="hand-note">“Oh, I remember!”</span></h2>
    <ol className="story-steps">
      <li>
        <div className="story-sample" aria-hidden>
          <div className="story-badge" data-color={landingPerson.color}>
            <span>{initials(landingPerson.name)}</span>
            <strong>{landingPerson.name}</strong>
            <small><RiMapPinLine size={15} />{landingPerson.place}</small>
          </div>
          <PenArrow />
        </div>
        <h3>Save the introduction</h3>
        <p>Give someone a badge. Add where you met and who introduced you, even if you missed their name.</p>
      </li>
      <li>
        <div className="story-sample" aria-hidden>
          <MemoryNote attach="tape" rotate={3} size={228}>
            <p>Ali sketched tiny shops in a notebook. We talked about checkout.</p>
          </MemoryNote>
          <PenArrow />
        </div>
        <h3>Jot down the good bit</h3>
        <p>Write a line about the conversation while it’s fresh, or record a voice note when voice is available.</p>
      </li>
      <li>
        <div className="story-sample" aria-hidden>
          <div className="story-stack"><div><RiStarFill size={25} /><span>{landingPerson.name}</span><small>{landingPerson.role}</small></div></div>
        </div>
        <h3>Pick up where you left off</h3>
        <p>Search for a detail before you meet again. Star familiar faces to keep them together in a stack.</p>
      </li>
    </ol>
  </section>;
}

export default function Home() {
  return <div className="landing">
    <section className="landing-hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">Keep more<br />than a <span className="ink-swipe">name.</span></h1>
        <p>Save where you met, who introduced you, and the little thing you talked about. Find someone again by any detail you remember.</p>
        <div className="action-row">
          <AppLink href="/demo/people" trailingIcon={RiArrowRightLine}>Try demo</AppLink>
          <AppLink href="/signup" variant="secondary" trailingIcon={RiArrowRightLine}>Create account</AppLink>
        </div>
        <span className="hero-hint hand-note">No account needed to try it.</span>
      </div>
      <figure className="hero-art">
        <BadgeLanyard person={landingPerson} compact fullSwing />
        <figcaption className="hand-note"><span className="swing-hint">Drag to swing.<br /></span>Tap to flip!<PenArrow /></figcaption>
        <svg className="pen-rays" viewBox="0 0 58 58" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" aria-hidden>
          <path d="M6 27Q11 17 11 5M20 33L41 12M27 47L53 42" />
        </svg>
        <Link href={`/demo/people/${landingPerson.id}`} className="hero-clue">
          <RiSearchLine size={18} aria-hidden />
          <span>The Shopify designer<br />I met through Hassan</span>
          <RiArrowRightUpLine size={18} aria-hidden />
        </Link>
      </figure>
    </section>

    <section className="landing-recall" id="recall" aria-labelledby="recall-title">
      <div className="recall-copy">
        <h2 id="recall-title">Forgot the name?<br />Try the <RoughAnnotation type="underline" tone="focus" strokeWidth={3}>sketches.</RoughAnnotation></h2>
        <p>Hassan introduced you to a designer in Lahore. All you remember is a notebook full of tiny shop sketches. Type “sketches” and there’s Ali.</p>
        <AppLink href="/demo/people" variant="secondary" trailingIcon={RiArrowRightLine}>Explore the collection</AppLink>
      </div>
      <MemorySampler />
    </section>

    <MeetingStory />

    <section className="landing-privacy" aria-labelledby="privacy-title">
      <div>
        <h2 id="privacy-title">Give iMet a spin.</h2>
        <p>Open a badge, add a memory, or try finding someone with just a clue.</p>
        <div className="action-row">
          <AppLink href="/demo/people" trailingIcon={RiArrowRightLine}>Try demo</AppLink>
          <span className="hand-note">No signup needed.</span>
        </div>
      </div>
      <div className="privacy-copy">
        <h3><RiShieldKeyholeLine size={23} aria-hidden />Your demo data</h3>
        <p>Edits stay in this browser. Only optional AI or voice actions send demo records out of it. Page views are counted separately.</p>
        <Link href="/privacy">How privacy works <RiArrowRightUpLine size={18} aria-hidden /></Link>
      </div>
    </section>
  </div>;
}
