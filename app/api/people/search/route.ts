import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { findPeople } from "@/lib/domain/search";
import type { CollectionView, SortOrder } from "@/lib/domain/person";
import { getDb } from "@/lib/server/db";
import { memories, people } from "@/lib/server/db/schema";
import { serializePeople } from "@/lib/server/people";
import { failure, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";

const searchSchema = z.object({
  query: z.string().trim().max(200),
  view: z.enum(["all", "favorites"]),
  sort: z.enum(["added", "met", "name"]),
  city: z.string().trim().max(80),
  tag: z.string().trim().max(32),
}).strict();

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const input = searchSchema.parse(await readJson(request, 8000));
    const db = getDb();
    const personRows = await db.select().from(people).where(eq(people.ownerId, current.user.id)).orderBy(desc(people.savedAt)).limit(2000);
    const ids = personRows.map((person) => person.id);
    const memoryRows = ids.length
      ? await db.select().from(memories).where(and(eq(memories.ownerId, current.user.id), inArray(memories.personId, ids))).orderBy(desc(memories.createdAt))
      : [];
    const records = serializePeople(personRows, memoryRows);
    const filtered = findPeople(records, input.query, input.view === "favorites", input.sort, { city: input.city, tag: input.tag });
    return json({ people: filtered, total: filtered.length });
  } catch (error) {
    return failure(error);
  }
}

export type AccountSearchOptions = { query: string; view: CollectionView; sort: SortOrder; city: string; tag: string };
