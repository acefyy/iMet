import type { DemoPerson, SortOrder } from "@/lib/demo/person";

function fields(person: DemoPerson): [string, string][] {
  return [["Name", person.name], ["Role", person.role], ["City", person.city], ["Place", person.place], ["Introduced by", person.introducedBy], ["Memory", person.memory], ["Tags", person.tags.join(", ")], ["Number", person.phone ?? ""]];
}

export function findPeople(people: DemoPerson[], query: string, favorites: boolean, sort: SortOrder): DemoPerson[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  return people.filter((person) => {
    if (favorites && !person.favorite) return false;
    const text = fields(person).map(([, value]) => value).join(" ").toLocaleLowerCase();
    return words.every((word) => text.includes(word));
  }).sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "en");
    if (sort === "met") return (b.metOn ?? "").localeCompare(a.metOn ?? "") || b.savedAt.localeCompare(a.savedAt);
    return b.savedAt.localeCompare(a.savedAt);
  });
}

export function matchExcerpt(person: DemoPerson, query: string): { field: string; text: string; match: string } | null {
  const words = query.trim().split(/\s+/u).filter(Boolean);
  for (const [field, value] of fields(person)) {
    const word = words.find((term) => value.toLocaleLowerCase().includes(term.toLocaleLowerCase()));
    if (!word) continue;
    const index = value.toLocaleLowerCase().indexOf(word.toLocaleLowerCase());
    const start = Math.max(0, index - 32);
    const end = Math.min(value.length, Math.max(index + word.length + 64, 100));
    return { field, text: `${start ? "…" : ""}${value.slice(start, end)}${end < value.length ? "…" : ""}`, match: value.slice(index, index + word.length) };
  }
  return null;
}
