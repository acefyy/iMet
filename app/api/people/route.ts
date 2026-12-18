import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { personInputSchema } from "@/lib/domain/validation";
import { getDb } from "@/lib/server/db";
import { memories, people, requests } from "@/lib/server/db/schema";
import { serializePeople, isUuid } from "@/lib/server/people";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const current = await requireSession(request);
    const searchParams = new URL(request.url).searchParams;
    const personRows = await getDb().select().from(people).where(eq(people.ownerId, current.user.id)).orderBy(desc(people.savedAt)).limit(2000);
    const ids = personRows.map((item) => item.id);
    const memoryRows = ids.length ? await getDb().select().from(memories).where(and(eq(memories.ownerId, current.user.id), inArray(memories.personId, ids))).orderBy(desc(memories.createdAt)) : [];
    const records = serializePeople(personRows, memoryRows);
    const data = records.filter((person) => (searchParams.get("view") !== "favorites" || person.favorite));
    return json({ people: data, total: data.length });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const input = personInputSchema.parse(await readJson(request, 12000));
    if (input.introducedById && !isUuid(input.introducedById)) throw new HttpError(400, "Choose an introducer from your saved people.");
    const keyResult = z.uuid().safeParse(request.headers.get("x-idempotency-key"));
    if (!keyResult.success) throw new HttpError(400, "Retry information is missing. Refresh and try again.");
    const key = keyResult.data;
    const payloadHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const db = getDb();
    const result = await db.transaction(async (tx) => {
      const personId = randomUUID();
      const [claim] = await tx.insert(requests).values({ ownerId: current.user.id, key, personId, payloadHash }).onConflictDoNothing().returning();
      if (!claim) {
        const [previous] = await tx.select().from(requests).where(and(eq(requests.ownerId, current.user.id), eq(requests.key, key)));
        if (!previous || previous.payloadHash !== payloadHash) throw new HttpError(409, "This save key was already used for different details. Please start a new save.");
        const [person] = await tx.select().from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, previous.personId)));
        if (!person) throw new HttpError(409, "The earlier save is still being confirmed. Refresh your collection before retrying.");
        const savedMemories = await tx.select().from(memories).where(and(eq(memories.ownerId, current.user.id), eq(memories.personId, person.id))).orderBy(desc(memories.createdAt));
        return serializePeople([person], savedMemories)[0];
      }
      if (input.introducedById) {
        const [introducer] = await tx.select({ id: people.id }).from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, input.introducedById)));
        if (!introducer) throw new HttpError(400, "Choose an introducer from your saved people.");
      }
      const [person] = await tx.insert(people).values({ id: personId, ownerId: current.user.id, name: input.name, role: input.role, organization: input.organization, city: input.city, phone: input.phone, color: input.color, tags: input.tags }).returning();
      if (input.memory || input.place || input.metOn || input.introducedBy) {
        await tx.insert(memories).values({ id: randomUUID(), ownerId: current.user.id, personId, note: input.memory, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById });
      }
      const savedMemories = await tx.select().from(memories).where(and(eq(memories.ownerId, current.user.id), eq(memories.personId, personId))).orderBy(desc(memories.createdAt));
      return serializePeople([person], savedMemories)[0];
    });
    return json({ person: result }, 201);
  } catch (error) { return failure(error); }
}
