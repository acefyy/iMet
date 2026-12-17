"use client";

import { useState } from "react";
import Link from "next/link";
import { RiArrowLeftLine, RiFileCopyLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { DemoNotice, StorageError } from "@/components/demo/demo-notice";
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
    <DemoNotice /><StorageError />
    <Link className="back-link" href={backHref}><RiArrowLeftLine size={18} aria-hidden />Back to collection</Link>
    {status === "loading" ? <CollectionLoading /> : status === "error" ? <div className="empty-state"><h1 className="page-heading">This demo could not open.</h1><p>Retry above to read the saved collection.</p></div> : !person ? <div className="empty-state"><h1 className="page-heading">This person is not in your demo.</h1><p>The link may be old, or the collection may have been reset. Return to your people to choose a badge.</p></div> : <article className="detail-grid">
      <div><BadgeLanyard person={person} /></div>
      <div className="detail-content">
        <header className="detail-identity"><div><h1 className="detail-name" dir="auto">{person.name}</h1><span className="paper-label">Fictional demo person</span>{person.role && <p className="detail-role" dir="auto">{person.role}</p>}{person.city && <p className="meta muted" dir="auto">{person.city}</p>}</div><FavoriteButton person={person} /></header>
        <section className="contact-region" aria-label="Contact number">
          {isFictionalPhone(person.phone) ? <><p className="contact-number" dir="ltr">{displayPhone(person.phone)}</p><div className="action-row"><AppButton variant="secondary" leadingIcon={RiFileCopyLine} onClick={() => { if (person.phone) void copyNumber(person.phone); }}>Copy number</AppButton><span className="meta muted">Reserved fictional number. Not a real contact.</span></div><p className="copy-feedback" role="status" data-success={copyState === "copied"}>{copyState === "copied" ? "Number copied." : copyState === "fallback" ? "Clipboard access is unavailable. Select the number above and copy it from your device's menu." : "You can also select the number to copy it yourself."}</p></> : <><p>No number saved</p><p className="meta muted">This demo keeps the memory even without a number. Editing details is coming later.</p></>}
        </section>
        <section className="memory-note" data-tape="true"><h2>How you know them</h2><p dir="auto" lang={person.id === "hina-abdullah" ? "ur" : undefined}>{person.memory}</p></section>
        {person.tags.length > 0 && <ul className="detail-tags" aria-label="Tags">{person.tags.map((tag) => <li key={tag} className="paper-label">{tag}</li>)}</ul>}
        <dl className="detail-facts"><div><dt>Where you met</dt><dd dir="auto">{person.place || "Place not recorded"}</dd></div><div><dt>When you met</dt><dd>{person.metOn ? <time dateTime={person.metOn}>{displayDate(person.metOn)}</time> : "Meeting date not recorded"}</dd></div>{person.introducedBy && <div><dt>Introduced by</dt><dd dir="auto">{person.introducedBy}</dd></div>}<div><dt>Saved in demo</dt><dd><time dateTime={person.savedAt}>{displayDate(person.savedAt)}</time></dd></div></dl>
      </div>
    </article>}
  </>;
}
