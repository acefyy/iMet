"use client";

import { useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import Link from "@/components/shell/navigation-link";
import { RiArrowLeftLine, RiArrowRightDownLine, RiFileCopyLine, RiWhatsappLine, RiAddLine, RiEditLine, RiDeleteBinLine, RiContactsLine } from "@remixicon/react";
import { AppButton, AppLink } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { StorageError } from "@/components/demo/demo-notice";
import { CollectionLoading } from "@/components/people/collection";
import { FavoriteButton } from "@/components/people/person-card";
import { BadgeLanyard } from "@/components/people/lanyard";
import { MemoryNote } from "@/components/people/memory-note";
import { displayDate, displayPhone, isFictionalPhone, type DemoPerson, type PersonSummary } from "@/lib/demo/person";
import { collectionHref } from "@/lib/demo/collection-options";
import { toVCard } from "@/lib/domain/export";
import { memoryInputSchema } from "@/lib/domain/validation";
import { downloadFile, request } from "@/lib/client/request";

export function PersonDetail({ id, basePath = "/demo/people", personOverride, onUpdate }: { id: string; basePath?: string; personOverride?: PersonSummary; onUpdate?: (person: PersonSummary) => void }) {
  const pathname = usePathname();
  const isDemo = pathname.startsWith("/demo/people");
  const demo = useDemo();
  const { people, status, view, sort, page } = demo;
  const [localPerson, setLocalPerson] = useState<PersonSummary | null>(personOverride ?? null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "fallback">("idle");
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryNote, setMemoryNote] = useState("");
  const [memoryPlace, setMemoryPlace] = useState("");
  const [memoryDate, setMemoryDate] = useState("");
  const [memoryIntroducer, setMemoryIntroducer] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryError, setMemoryError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [actionError, setActionError] = useState("");
  const person = personOverride ?? localPerson ?? people.find((item) => item.id === id);
  const backHref = collectionHref({ view, sort, page }, "", basePath);
  const latest = person?.memories[0];
  const validPhone = Boolean(person?.phone && /^\+[1-9]\d{7,14}$/.test(person.phone) && !isFictionalPhone(person.phone));

  async function copyNumber(phone: string) {
    try { await navigator.clipboard.writeText(phone); setCopyState("copied"); }
    catch { setCopyState("fallback"); }
  }
  async function syncPerson(next: PersonSummary) { setLocalPerson(next); onUpdate?.(next); }
  async function toggleFavorite() {
    if (!person) return;
    const next = { ...person, favorite: !person.favorite };
    if (isDemo) { if (demo.toggleFavorite(id)) await syncPerson(next); }
    else {
      await syncPerson(next);
      try { await request(`/api/people/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ favorite: next.favorite }) }); }
      catch (error) { await syncPerson(person); setActionError(error instanceof Error ? error.message : "Favorite could not be saved."); }
    }
  }
  async function addMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!person || memoryBusy) return;
    const parsed = memoryInputSchema.safeParse({ note: memoryNote, place: memoryPlace, metOn: memoryDate || null, introducedBy: memoryIntroducer, introducedById: null });
    if (!parsed.success) { setMemoryError(parsed.error.issues[0]?.message ?? "Check this memory and try again."); return; }
    setMemoryBusy(true); setMemoryError("");
    try {
      if (isDemo) {
        if (!demo.addMemory(id, parsed.data)) throw new Error("The memory was not saved. Check the demo storage message and try again.");
        const now = new Date().toISOString();
        await syncPerson({ ...person, memories: [{ id: `${id}-memory-${Date.now()}`, ...parsed.data, createdAt: now }, ...person.memories], memory: parsed.data.note, place: parsed.data.place, metOn: parsed.data.metOn, introducedBy: parsed.data.introducedBy, updatedAt: now });
      } else {
        await request(`/api/people/${encodeURIComponent(id)}/memories`, { method: "POST", body: JSON.stringify(parsed.data) });
        const result = await request<{ person: PersonSummary }>(`/api/people/${encodeURIComponent(id)}`);
        await syncPerson(result.person);
      }
      setMemoryNote(""); setMemoryPlace(""); setMemoryDate(""); setMemoryIntroducer(""); setMemoryOpen(false);
    } catch (error) { setMemoryError(error instanceof Error ? error.message : "That memory could not be saved. Your text is still here."); }
    finally { setMemoryBusy(false); }
  }
  async function deletePerson() {
    setDeleteBusy(true); setDeleteError("");
    try {
      if (isDemo) { if (!demo.deletePerson(id)) throw new Error("The person was not deleted. Check the demo storage message and try again."); }
      else await request(`/api/people/${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
      window.location.assign(backHref);
    } catch (error) { setDeleteError(error instanceof Error ? error.message : "This person could not be deleted."); setDeleteBusy(false); }
  }

  return <>
    {isDemo && <StorageError />}
    <div className="detail-navigation">
      <Link className="back-link" href={backHref}><RiArrowLeftLine size={18} aria-hidden />Your people</Link>
      {person && <FavoriteButton person={person} onToggle={() => { void toggleFavorite(); }} />}
    </div>
    {status === "loading" && isDemo ? <CollectionLoading /> : !person ? <div className="empty-state"><h1 className="page-heading">This person is not in your collection.</h1><p>The link may be old, or the collection may have been reset. Return to your people to choose a badge.</p><AppLink href={basePath}>Your people</AppLink></div> : <article className="person-detail-page" aria-labelledby="person-name">
      <header className="detail-heading"><div><p className="paper-label">Someone you remember</p><h1 id="person-name" className="detail-name" dir="auto">{person.name}</h1>{person.role && <p className="detail-role" dir="auto">{person.role}{person.organization ? ` · ${person.organization}` : ""}</p>}</div><div className="detail-heading-actions"><AppLink href={`${basePath}/${encodeURIComponent(person.id)}/edit`} variant="secondary" leadingIcon={RiEditLine}>Edit</AppLink><AppButton variant="ghost" leadingIcon={RiDeleteBinLine} onClick={() => setDeleteOpen(true)}>Delete</AppButton></div></header>
      <div className="person-desk" aria-label="Person details">
        <div className="person-desk-stage"><BadgeLanyard person={person} /><p className="badge-gesture">A little more on the other side. <span>Tap the badge to turn it.</span></p></div>
        <aside className="person-desk-context" aria-label="Meeting details">
          <div className="desk-annotation" aria-hidden="true"><span>The details that bring them back.</span><RiArrowRightDownLine size={40} /></div>
          {latest ? <dl className="detail-facts"><div><dt>Where you met</dt><dd dir="auto">{latest.place || "Place not recorded"}</dd></div><div><dt>When you met</dt><dd>{latest.metOn ? <time dateTime={latest.metOn}>{displayDate(latest.metOn)}</time> : "Meeting date not recorded"}</dd></div>{latest.introducedBy && <div><dt>Introduced by</dt><dd dir="auto">{latest.introducedBy}</dd></div>}</dl> : <p className="muted">No meeting details saved yet.</p>}
          {person.tags.length > 0 && <ul className="detail-tags" aria-label="Tags">{person.tags.map((tag) => <li key={tag} className="paper-label">{tag}</li>)}</ul>}
        </aside>
        <div className="person-desk-memories">
          <MemoryNote heading="What stayed with you" attach="tape" rotate={1} className="detail-memory-note"><p dir="auto">{latest?.note || "No memory saved yet."}</p></MemoryNote>
          <section className="contact-region" aria-label="Contact details"><h2>Keep in touch</h2>
            {person.phone ? <><p className="contact-number" dir="ltr">{displayPhone(person.phone)}</p><div className="detail-actions"><AppButton variant="secondary" leadingIcon={RiFileCopyLine} onClick={() => { if (person.phone) void copyNumber(person.phone); }}>Copy number</AppButton>{validPhone && <a className="imet-button ephemera-button ephemera-button--paper ephemera-button--md" href={`https://wa.me/${person.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"><RiWhatsappLine aria-hidden />WhatsApp</a>}<AppButton variant="secondary" leadingIcon={RiContactsLine} onClick={() => downloadFile(`${person.name.replace(/[^\p{L}\p{N}-]+/gu, "-")}.vcf`, toVCard(person), "text/vcard;charset=utf-8")}>Download contact</AppButton></div><p className="copy-feedback" role="status" data-success={copyState === "copied"}>{copyState === "copied" ? "Number copied." : copyState === "fallback" ? "Clipboard access is unavailable. Select the number above and copy it from your device’s menu." : ""}</p></> : <p className="muted">No number saved. <AppLink href={`${basePath}/${encodeURIComponent(person.id)}/edit`} variant="ghost">Add a number</AppLink></p>}
          </section>
          <section className="timeline-region" aria-labelledby="memory-timeline-title"><div className="section-heading-row"><h2 id="memory-timeline-title">Moments you remember</h2><AppButton variant="secondary" leadingIcon={RiAddLine} onClick={() => setMemoryOpen(!memoryOpen)} aria-expanded={memoryOpen}>Add memory</AppButton></div>
            {memoryOpen && <form onSubmit={(event) => { void addMemory(event); }} className="form-stack memory-add-form"><div><label className="form-label" htmlFor="memory-text">What happened this time?</label><textarea id="memory-text" className="form-textarea" dir="auto" maxLength={4000} value={memoryNote} onChange={(event) => setMemoryNote(event.target.value)} /></div><div className="form-two-columns"><label className="form-field"><span className="form-label">Where</span><input className="imet-native-field" maxLength={160} value={memoryPlace} onChange={(event) => setMemoryPlace(event.target.value)} /></label><label className="form-field"><span className="form-label">When</span><input className="imet-native-field" type="date" value={memoryDate} onChange={(event) => setMemoryDate(event.target.value)} /></label></div><label className="form-field"><span className="form-label">Who introduced you</span><input className="imet-native-field" maxLength={160} value={memoryIntroducer} onChange={(event) => setMemoryIntroducer(event.target.value)} /></label>{memoryError && <p className="form-error" role="alert">{memoryError}</p>}<div className="action-row"><AppButton type="submit" disabled={memoryBusy}>{memoryBusy ? "Saving…" : "Save memory"}</AppButton><AppButton type="button" variant="secondary" onClick={() => setMemoryOpen(false)}>Cancel</AppButton></div></form>}
            {person.memories.length ? <ol className="encounter-timeline">{person.memories.map((memory) => <li key={memory.id}><div className="timeline-meta">{memory.metOn ? <time dateTime={memory.metOn}>{displayDate(memory.metOn)}</time> : <span>Meeting date not recorded</span>}{memory.place && <span dir="auto">{memory.place}</span>}</div>{memory.introducedBy && <p className="muted">Introduced by {memory.introducedBy}</p>}<p dir="auto">{memory.note || "No note saved for this encounter."}</p></li>)}</ol> : <p className="muted">Add a memory whenever a new detail comes back.</p>}
          </section>
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
        </div>
      </div>
      {deleteOpen && <section className="delete-confirm" aria-labelledby="delete-title"><h2 id="delete-title">Delete {person.name}?</h2><p>This removes this person and all their saved memories from your collection.</p>{deleteError && <p className="form-error" role="alert">{deleteError}</p>}<div className="action-row"><AppButton variant="secondary" disabled={deleteBusy} onClick={() => { setDeleteOpen(false); setDeleteError(""); }}>Keep person</AppButton><AppButton variant="danger" disabled={deleteBusy} onClick={() => { void deletePerson(); }}>{deleteBusy ? "Deleting…" : "Delete person"}</AppButton></div></section>}
    </article>}
  </>;
}
