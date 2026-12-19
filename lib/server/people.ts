import "server-only";
import { summarizePerson, type Memory, type Person, type PersonSummary } from "@/lib/domain/person";
import type { memories, people } from "./db/schema";

type PersonRow = typeof people.$inferSelect;
type MemoryRow = typeof memories.$inferSelect;

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function serializeMemory(row: MemoryRow): Memory {
  return {
    id: row.id,
    note: row.note,
    place: row.place,
    metOn: row.metOn,
    introducedBy: row.introducedBy,
    introducedById: row.introducedById,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializePerson(row: PersonRow, memoryRows: MemoryRow[]): PersonSummary {
  const person: Person = {
    id: row.id,
    name: row.name,
    role: row.role,
    organization: row.organization,
    city: row.city,
    phone: row.phone,
    color: row.color,
    favorite: row.favorite,
    tags: row.tags,
    savedAt: row.savedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    imageKey: row.imageKey ? `/api/people/${encodeURIComponent(row.id)}/image` : null,
    memories: memoryRows.map(serializeMemory),
  };
  return summarizePerson(person);
}

export function serializePeople(personRows: PersonRow[], memoryRows: MemoryRow[]): PersonSummary[] {
  const memoriesByPerson = new Map<string, MemoryRow[]>();
  for (const row of memoryRows) {
    const values = memoriesByPerson.get(row.personId) ?? [];
    values.push(row);
    memoriesByPerson.set(row.personId, values);
  }
  return personRows.map((row) => serializePerson(row, memoriesByPerson.get(row.id) ?? []));
}
