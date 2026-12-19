import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { interpretPeople, type InterpretedPerson, type InterpretationCriteria } from "@/lib/domain/interpretation";
import type { SortOrder } from "@/lib/domain/person";
import { getDb } from "./db";
import { memories, people } from "./db/schema";
import { serializePeople } from "./people";

interface InterpretOptions {
  favorites?: boolean;
  city?: string;
  tag?: string;
  sort?: SortOrder;
}

/** Retrieve the signed-in owner's records, then match them against the constrained criteria. */
export async function interpretAccountPeople(ownerId: string, criteria: InterpretationCriteria, options: InterpretOptions = {}): Promise<InterpretedPerson[]> {
  const db = getDb();
  const personRows = await db.select().from(people).where(eq(people.ownerId, ownerId)).orderBy(desc(people.savedAt)).limit(2000);
  const ids = personRows.map((person) => person.id);
  const memoryRows = ids.length
    ? await db.select().from(memories).where(and(eq(memories.ownerId, ownerId), inArray(memories.personId, ids))).orderBy(desc(memories.createdAt))
    : [];
  const records = serializePeople(personRows, memoryRows);
  return interpretPeople(records, criteria, options);
}
