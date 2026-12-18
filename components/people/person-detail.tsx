"use client";

import { useState } from "react";
import Link from "@/components/shell/navigation-link";
import { RiArrowLeftLine, RiArrowRightDownLine, RiFileCopyLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { StorageError } from "@/components/demo/demo-notice";
import { CollectionLoading } from "@/components/people/collection";
import { FavoriteButton } from "@/components/people/person-card";
import { BadgeLanyard } from "@/components/people/lanyard";
import { displayDate, displayPhone, isFictionalPhone } from "@/lib/demo/person";

export function PersonDetail({ id }: { id: string }) {
  const { people, status, view, sort } = useDemo();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "fallback">("idle");
  const person = people.find((item) => item.id === id);
  const backParams = new URLSearchParams();
  if (view === "favorites") backParams.set("view", view);
  if (sort !== "added") backParams.set("sort", sort);
  const backHref = `/people${backParams.size ? `?${backParams}` : ""}`;

  async function copyNumber(phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopyState("copied");
    } catch {
      setCopyState("fallback");
    }
  }

  return <>
    <StorageError />
    <div className="detail-navigation">
      <Link className="back-link" href={backHref}><RiArrowLeftLine size={18} aria-hidden />Your people</Link>
      {person && <FavoriteButton person={person} />}
    </div>
    {status === "loading" ? <CollectionLoading /> : status === "error" ? <div className="empty-state"><h1 className="page-heading">Your collection could not open.</h1><p>Retry above to read the saved collection.</p></div> : !person ? <div className="empty-state"><h1 className="page-heading">This person is not in your collection.</h1><p>The link may be old, or the collection may have been reset. Return to your people to choose a badge.</p></div> : <article className="person-desk" aria-labelledby="person-name">
      <div className="person-desk-stage">
        <h1 id="person-name" className="sr-only" dir="auto">{person.name}</h1>
        <BadgeLanyard person={person} />
        <p className="badge-gesture">A little more on the other side. <span>Tap the badge to turn it.</span></p>
      </div>
      <aside className="person-desk-context" aria-label="Meeting details">
        <div className="desk-annotation" aria-hidden="true"><span>The details that bring them back.</span><RiArrowRightDownLine size={40} /></div>
        <dl className="detail-facts">
          <div><dt>Where you met</dt><dd dir="auto">{person.place || "Place not recorded"}</dd></div>
          <div><dt>When you met</dt><dd>{person.metOn ? <time dateTime={person.metOn}>{displayDate(person.metOn)}</time> : "Meeting date not recorded"}</dd></div>
          {person.introducedBy && <div><dt>Introduced by</dt><dd dir="auto">{person.introducedBy}</dd></div>}
        </dl>
        {person.tags.length > 0 && <ul className="detail-tags" aria-label="Tags">{person.tags.map((tag) => <li key={tag} className="paper-label">{tag}</li>)}</ul>}
      </aside>
      <div className="person-desk-memories">
        <section className="memory-note" data-tape="true"><h2>What stayed with you</h2><p dir="auto" lang={person.id === "hina-abdullah" ? "ur" : undefined}>{person.memory || "No memory saved yet."}</p></section>
        <section className="contact-region" aria-label="Contact number">
          <h2>Keep in touch</h2>
          {isFictionalPhone(person.phone) ? <><p className="contact-number" dir="ltr">{displayPhone(person.phone)}</p><AppButton variant="secondary" leadingIcon={RiFileCopyLine} onClick={() => { if (person.phone) void copyNumber(person.phone); }}>Copy number</AppButton><p className="copy-feedback" role="status" data-success={copyState === "copied"}>{copyState === "copied" ? "Number copied." : copyState === "fallback" ? "Clipboard access is unavailable. Select the number above and copy it from your device's menu." : ""}</p></> : <p className="muted">No number saved</p>}
        </section>
      </div>
    </article>}
  </>;
}
