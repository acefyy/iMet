"use client";

import Link from "@/components/shell/navigation-link";
import Image from "next/image";
import { RiStarFill, RiStarLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { type DemoPerson } from "@/lib/demo/person";
import { PersonPortrait } from "@/components/people/person-portrait";
import { matchExcerpt } from "@/lib/domain/search";
import type { InterpretationReason } from "@/lib/domain/interpretation";

export function FavoriteButton({ person, onToggle }: { person: DemoPerson; onToggle?: (id: string) => void }) {
  const { toggleFavorite } = useDemo();
  return <AppButton variant="secondary" iconOnly className="favorite-button" leadingIcon={person.favorite ? RiStarFill : RiStarLine} aria-label={`${person.favorite ? "Unfavorite" : "Favorite"} ${person.name}`} aria-pressed={person.favorite} onClick={() => { if (onToggle) onToggle(person.id); else toggleFavorite(person.id); }} />;
}

export function PersonCard({ person, query, reasons, basePath = "/demo/people", onToggle }: { person: DemoPerson; query: string; reasons?: InterpretationReason[]; basePath?: string; onToggle?: (id: string) => void }) {
  const excerpt = !reasons?.length && query.trim() ? matchExcerpt(person, query) : null;
  const matchStart = excerpt?.text.indexOf(excerpt.match) ?? -1;
  return <li>
    <article className="person-card" data-color={person.color}>
      <Link className="person-link" href={`${basePath}/${person.id}`}>
        <span className="sr-only">Open </span>
        <span className="badge-head" aria-hidden="true"><Image src="/brand/symbol-ink.svg" width={24} height={24} alt="" /><span className="badge-slot" /><span /></span><PersonPortrait name={person.name} imageUrl={person.imageKey} />
        <h2 className="person-name" dir="auto">{person.name}</h2>
        {person.role && <p className="person-role" dir="auto">{person.role}</p>}
        <div className="person-place">{person.city && <span dir="auto">{person.city}</span>}{person.place && <span className="meeting-place" dir="auto">{person.place}</span>}</div>
      </Link>
      <div className="badge-footer"><span>iMet</span><FavoriteButton person={person} onToggle={onToggle} /></div>
    </article>
    {excerpt && <p className="match-excerpt" dir="auto"><strong>{excerpt.field}: </strong>{excerpt.text.slice(0, matchStart)}<mark>{excerpt.match}</mark>{excerpt.text.slice(matchStart + excerpt.match.length)}</p>}
    {reasons?.length ? <ul className="match-reasons" aria-label={`Why ${person.name} matched`}>{reasons.map((reason, index) => {
      const start = reason.text.indexOf(reason.match);
      return <li key={`${reason.field}-${index}`} className="match-excerpt" dir="auto"><strong>{reason.field}: </strong>{start >= 0 ? <>{reason.text.slice(0, start)}<mark>{reason.match}</mark>{reason.text.slice(start + reason.match.length)}</> : reason.text}</li>;
    })}</ul> : null}
  </li>;
}
