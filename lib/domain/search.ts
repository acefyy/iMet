import type { PersonSummary, SortOrder } from "@/lib/domain/person";

export function normalizeText(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/gu, "").replace(/[أإآٱ]/gu, "ا").replace(/ى/gu, "ي").replace(/[ًٌٍَُِّْ]/gu, "").replace(/[^\p{L}\p{N}+]+/gu, " ").trim();
}
export function comparePeople(sort: SortOrder) {
  return (a: PersonSummary, b: PersonSummary) => sort === "name" ? a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id) : sort === "met" ? (b.metOn ?? "").localeCompare(a.metOn ?? "") || b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id) : b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id);
}
function fields(person: PersonSummary): [string, string][] {
  return [["Name", person.name], ["Role", person.role], ["Organization", person.organization], ["City", person.city], ["Place", person.memories.map((memory) => memory.place).join(" ")], ["Introduced by", person.memories.map((memory) => memory.introducedBy).join(" ")], ["Memory", person.memories.map((memory) => memory.note).join(" ")], ["Tags", person.tags.join(", ")], ["Number", person.phone ?? ""]];
}
export function findPeople(people: PersonSummary[], query: string, favorites: boolean, sort: SortOrder, filters: { city?: string; tag?: string } = {}) {
  const words = normalizeText(query).split(/\s+/u).filter(Boolean);
  const city = normalizeText(filters.city ?? "");
  const tag = normalizeText(filters.tag ?? "");
  return people.filter((person) => {
    if (favorites && !person.favorite) return false;
    if (city && normalizeText(person.city) !== city) return false;
    if (tag && !person.tags.some((item) => normalizeText(item) === tag)) return false;
    const text = normalizeText(fields(person).map(([, value]) => value).join(" "));
    return words.every((word) => text.includes(word));
  }).sort(comparePeople(sort));
}
export function matchExcerpt(person: PersonSummary, query: string): { field: string; text: string; match: string } | null {
  const words = normalizeText(query).split(/\s+/u).filter(Boolean);
  for (const [field, value] of fields(person)) {
    const normalizedValue = normalizeText(value);
    const word = words.find((term) => normalizedValue.includes(term));
    if (!word) continue;
    // Normalization collapses punctuation and spaces, so its offsets may not match the printed note.
    const literalIndex = value.toLocaleLowerCase().indexOf(word);
    const index = literalIndex >= 0 ? literalIndex : normalizedValue.indexOf(word);
    const start = index > 32 ? value.lastIndexOf(" ", index - 32) + 1 : 0;
    const end = Math.max(index + word.length + 64, 100);
    const text = value.slice(start, end);
    return { field, text: `${start ? "…" : ""}${text}${end < value.length ? "…" : ""}`, match: value.slice(index, index + word.length) };
  }
  return null;
}
