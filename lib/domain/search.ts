import type { PersonSummary, SortOrder } from "@/lib/domain/person";

function normalize(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/gu, "").replace(/[أإآٱ]/gu, "ا").replace(/ى/gu, "ي").replace(/[ًٌٍَُِّْ]/gu, "").replace(/[^\p{L}\p{N}+]+/gu, " ").trim();
}
function fields(person: PersonSummary): [string, string][] {
  return [["Name", person.name], ["Role", person.role], ["Organization", person.organization], ["City", person.city], ["Place", person.memories.map((memory) => memory.place).join(" ")], ["Introduced by", person.memories.map((memory) => memory.introducedBy).join(" ")], ["Memory", person.memories.map((memory) => memory.note).join(" ")], ["Tags", person.tags.join(", ")], ["Number", person.phone ?? ""]];
}
export function findPeople(people: PersonSummary[], query: string, favorites: boolean, sort: SortOrder, filters: { city?: string; tag?: string } = {}) {
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  const city = normalize(filters.city ?? "");
  const tag = normalize(filters.tag ?? "");
  return people.filter((person) => {
    if (favorites && !person.favorite) return false;
    if (city && normalize(person.city) !== city) return false;
    if (tag && !person.tags.some((item) => normalize(item) === tag)) return false;
    const text = normalize(fields(person).map(([, value]) => value).join(" "));
    return words.every((word) => text.includes(word));
  }).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id) : sort === "met" ? (b.metOn ?? "").localeCompare(a.metOn ?? "") || b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id) : b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id));
}
export function matchExcerpt(person: PersonSummary, query: string): { field: string; text: string; match: string } | null {
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  for (const [field, value] of fields(person)) {
    const normalizedValue = normalize(value);
    const word = words.find((term) => normalizedValue.includes(term));
    if (!word) continue;
    const index = normalizedValue.indexOf(word);
    return { field, text: value.slice(Math.max(0, index - 32), Math.min(value.length, Math.max(index + word.length + 64, 100))), match: value.slice(index, index + word.length) };
  }
  return null;
}
