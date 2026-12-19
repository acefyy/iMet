"use client";

import Link from "@/components/shell/navigation-link";
import { useState } from "react";
import { RiArrowRightUpLine } from "@remixicon/react";
import { MemorySearch } from "@/components/ui/memory-search";
import { AppButton } from "@/components/ui/actions";
import { createDemoPeople } from "@/lib/demo/fixtures";
import { findPeople, matchExcerpt } from "@/lib/domain/search";
import { initials } from "@/lib/domain/person";

const examples = createDemoPeople();

export function MemorySampler() {
  const [query, setQuery] = useState("sketches");
  const matches = findPeople(examples, query, false, "added");

  return <div className="memory-sampler">
    <div className="sampler-tab stamp-meta">Demo collection</div>
    <div className="sampler-search">
      <MemorySearch label="Try a memory" value={query} onChange={setQuery} />
      <div className="search-examples">{["sketches", "Shopify", "blue backpack"].map((example) => <AppButton key={example} variant="secondary" className="example-label" aria-pressed={query === example} onClick={() => setQuery(example)}>{example}</AppButton>)}</div>
    </div>
    <p className="sampler-count" role="status">{matches.length > 3 ? `Showing 3 of ${matches.length} people` : matches.length ? `${matches.length} ${matches.length === 1 ? "person" : "people"} found` : "No match yet. Try a name or a shorter detail."}</p>
    <ul className="sampler-results">{matches.slice(0, 3).map((person) => {
      const excerpt = query.trim() ? matchExcerpt(person, query) : null;
      const matchStart = excerpt?.text.indexOf(excerpt.match) ?? -1;
      return <li key={person.id}><Link href={`/demo/people/${person.id}`} className="sampler-person">
        <span className="sampler-initials" data-color={person.color} aria-hidden>{initials(person.name)}</span>
        <div><h3>{person.name}</h3>{excerpt?.field !== "Role" && <p>{person.role || person.place}</p>}{excerpt && <p className="sampler-excerpt"><strong>{excerpt.field}: </strong>{excerpt.text.slice(0, matchStart)}<mark>{excerpt.match}</mark>{excerpt.text.slice(matchStart + excerpt.match.length)}</p>}</div>
        <RiArrowRightUpLine size={20} aria-hidden />
      </Link></li>;
    })}</ul>
    <p className="sampler-caption">Search these fictional notes without an account or AI.</p>
  </div>;
}
