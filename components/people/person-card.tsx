"use client";

import Link from "@/components/shell/navigation-link";
import Image from "next/image";
import { RiStarFill, RiStarLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { initials, type DemoPerson } from "@/lib/demo/person";
import { matchExcerpt } from "@/lib/demo/search";

export function FavoriteButton({ person, onToggle }: { person: DemoPerson; onToggle?: (id: string) => void }) {
  const { toggleFavorite } = useDemo();
  return <AppButton variant="ghost" iconOnly className="favorite-button" leadingIcon={person.favorite ? RiStarFill : RiStarLine} aria-label={`${person.favorite ? "Unfavorite" : "Favorite"} ${person.name}`} aria-pressed={person.favorite} onClick={() => { if (onToggle) onToggle(person.id); else toggleFavorite(person.id); }} />;
}

export function PersonCard({ person, query, basePath = "/demo/people", onToggle }: { person: DemoPerson; query: string; basePath?: string; onToggle?: (id: string) => void }) {
  const excerpt = query.trim() ? matchExcerpt(person, query) : null;
  const matchStart = excerpt?.text.indexOf(excerpt.match) ?? -1;
  return <li>
    <article className="person-card" data-color={person.color}>
      <Link className="person-link" href={`${basePath}/${person.id}`} aria-label={`Open ${person.name}`}>
        <span className="badge-head" aria-hidden="true"><Image src="/brand/symbol-ink.svg" width={24} height={24} alt="" /><span className="badge-slot" /><span /></span><span className="person-initials" aria-hidden>{initials(person.name)}</span>
        <h2 className="person-name" dir="auto">{person.name}</h2>
        {person.role && <p className="person-role" dir="auto">{person.role}</p>}
        <div className="person-place">{person.city && <span dir="auto">{person.city}</span>}{person.place && <span className="meeting-place" dir="auto">{person.place}</span>}</div>
      </Link>
      <div className="badge-footer"><span>iMet</span><FavoriteButton person={person} /></div>
    </article>
    {excerpt && <p className="match-excerpt" dir="auto"><strong>{excerpt.field}: </strong>{excerpt.text.slice(0, matchStart)}<mark>{excerpt.match}</mark>{excerpt.text.slice(matchStart + excerpt.match.length)}</p>}
  </li>;
}
