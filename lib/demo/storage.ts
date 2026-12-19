import { badgeColors, type DemoPerson } from "@/lib/demo/person";
import { sortMemories } from "@/lib/domain/person";
import { fromLegacyDemoPerson } from "@/lib/demo/person";

export const DEMO_STORAGE_KEY = "imet:demo:v1";
export const MAX_DEMO_PEOPLE = 100;
export const MAX_DEMO_MEMORIES_PER_PERSON = 500;
const SCHEMA_VERSION = 2;
const personIdPattern = /^(?:[a-z0-9-]{1,100}|[0-9a-f]{8}-[0-9a-f-]{27})$/i;

function isMemory(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const memory = value as Record<string, unknown>;
  return typeof memory.id === "string" && memory.id.length <= 100
    && typeof memory.note === "string" && memory.note.length <= 4000
    && typeof memory.place === "string" && memory.place.length <= 160
    && (memory.metOn === null || (typeof memory.metOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(memory.metOn) && Number.isFinite(Date.parse(memory.metOn))))
    && typeof memory.introducedBy === "string" && memory.introducedBy.length <= 160
    && (memory.introducedById === null || typeof memory.introducedById === "string")
    && typeof memory.createdAt === "string" && Number.isFinite(Date.parse(memory.createdAt));
}
function isPerson(value: unknown): value is DemoPerson {
  if (!value || typeof value !== "object") return false;
  const person = value as Record<string, unknown>;
  const bounded = (field: unknown, max: number) => typeof field === "string" && field.length <= max;
  return bounded(person.id, 100) && personIdPattern.test(person.id as string)
    && bounded(person.name, 100) && (person.name as string).trim().length > 0
    && bounded(person.role, 120) && bounded(person.organization, 120) && bounded(person.city, 80)
    && (person.phone === null || (typeof person.phone === "string" && /^\+[1-9]\d{7,14}$/.test(person.phone)))
    && badgeColors.some((color) => color === person.color) && typeof person.favorite === "boolean"
    && Array.isArray(person.tags) && person.tags.length <= 8 && person.tags.every((tag) => bounded(tag, 32))
    && bounded(person.savedAt, 40) && Number.isFinite(Date.parse(person.savedAt as string))
    && bounded(person.updatedAt, 40) && Number.isFinite(Date.parse(person.updatedAt as string))
    && (person.imageKey === null || bounded(person.imageKey, 500))
    && Array.isArray(person.memories) && person.memories.length <= MAX_DEMO_MEMORIES_PER_PERSON && person.memories.every(isMemory);
}
function isCollection(data: unknown): data is { version: number; people: unknown[] } {
  return Boolean(data && typeof data === "object" && "version" in data && "people" in data && Array.isArray(data.people));
}
function normalizePerson(person: DemoPerson): DemoPerson {
  const memories = sortMemories(person.memories);
  const latest = memories[0];
  return { ...person, memories, memory: latest?.note ?? "", place: latest?.place ?? "", metOn: latest?.metOn ?? null, introducedBy: latest?.introducedBy ?? "" };
}

export function readDemo(): DemoPerson[] | null {
  const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
  if (raw === null) return null;
  const data: unknown = JSON.parse(raw);
  if (!isCollection(data) || data.people.length > MAX_DEMO_PEOPLE) throw new Error("Invalid demo data");
  if (data.version === 1) {
    const migrated = data.people.map(fromLegacyDemoPerson);
    if (!migrated.every(isPerson) || new Set(migrated.map((person) => person.id)).size !== migrated.length) throw new Error("Invalid saved demo data");
    writeDemo(migrated);
    return migrated;
  }
  if (data.version !== SCHEMA_VERSION || !data.people.every(isPerson) || new Set(data.people.map((person) => (person as DemoPerson).id)).size !== data.people.length) throw new Error("Invalid demo data");
  return data.people.map((person) => normalizePerson(person as DemoPerson));
}
export function writeDemo(people: DemoPerson[]): void {
  if (people.length > MAX_DEMO_PEOPLE || !people.every(isPerson) || new Set(people.map((person) => person.id)).size !== people.length) throw new Error("Invalid demo data");
  window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, people }));
}
