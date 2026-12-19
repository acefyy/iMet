export const badgeColors = ["butter", "pistachio", "peach", "lavender"] as const;
export type BadgeColor = (typeof badgeColors)[number];
export type SortOrder = "added" | "met" | "name";
export type CollectionView = "all" | "favorites";

export interface Memory {
  id: string;
  note: string;
  place: string;
  metOn: string | null;
  introducedBy: string;
  introducedById: string | null;
  createdAt: string;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  organization: string;
  city: string;
  phone: string | null;
  color: BadgeColor;
  favorite: boolean;
  tags: string[];
  savedAt: string;
  updatedAt: string;
  imageKey: string | null;
  memories: Memory[];
}

export type PersonSummary = Person & { memory: string; place: string; metOn: string | null; introducedBy: string };

export function sortMemories(memories: Memory[]): Memory[] {
  return [...memories].sort((a, b) => (b.metOn ?? "").localeCompare(a.metOn ?? "") || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function summarizePerson(person: Person): PersonSummary {
  const memories = sortMemories(person.memories);
  const latest = memories[0];
  return { ...person, memories, memory: latest?.note ?? "", place: latest?.place ?? "", metOn: latest?.metOn ?? null, introducedBy: latest?.introducedBy ?? "" };
}

export function initials(name: string): string {
  return name.trim().split(/\s+/u).slice(0, 2).map((part) => Array.from(part)[0]).join("");
}

export function displayDate(value: string): string {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}
