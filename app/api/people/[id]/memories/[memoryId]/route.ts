import { and, eq } from "drizzle-orm";
import { memoryInputSchema } from "@/lib/domain/validation";
import { getDb } from "@/lib/server/db";
import { memories, people } from "@/lib/server/db/schema";
import { isUuid, serializeMemory } from "@/lib/server/people";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; memoryId: string }> };

function requirePersonId(value: string) {
  if (!isUuid(value)) throw new HttpError(404, "This person is not in your collection.");
  return value;
}

function requireMemoryId(value: string) {
  if (!isUuid(value)) throw new HttpError(404, "This memory is not in your collection.");
  return value;
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const resolved = await params;
    const personId = requirePersonId(resolved.id);
    const memoryId = requireMemoryId(resolved.memoryId);
    const input = memoryInputSchema.parse(await readJson(request, 6000));
    if (input.introducedById && !isUuid(input.introducedById)) throw new HttpError(400, "Choose an introducer from your saved people.");

    const memory = await getDb().transaction(async (tx) => {
      const [person] = await tx.select({ id: people.id }).from(people)
        .where(and(eq(people.ownerId, current.user.id), eq(people.id, personId)));
      if (!person) throw new HttpError(404, "This person is not in your collection.");
      if (input.introducedById) {
        if (input.introducedById === personId) throw new HttpError(400, "A person cannot introduce themselves.");
        const [introducer] = await tx.select({ id: people.id }).from(people)
          .where(and(eq(people.ownerId, current.user.id), eq(people.id, input.introducedById)));
        if (!introducer) throw new HttpError(400, "Choose an introducer from your saved people.");
      }
      const [updated] = await tx.update(memories)
        .set({ note: input.note, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById })
        .where(and(eq(memories.ownerId, current.user.id), eq(memories.personId, personId), eq(memories.id, memoryId)))
        .returning();
      if (!updated) throw new HttpError(404, "This memory is not in your collection.");
      await tx.update(people).set({ updatedAt: new Date() }).where(and(eq(people.ownerId, current.user.id), eq(people.id, personId)));
      return serializeMemory(updated);
    });
    return json({ memory });
  } catch (error) { return failure(error); }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const resolved = await params;
    const personId = requirePersonId(resolved.id);
    const memoryId = requireMemoryId(resolved.memoryId);

    await getDb().transaction(async (tx) => {
      const [deleted] = await tx.delete(memories)
        .where(and(eq(memories.ownerId, current.user.id), eq(memories.personId, personId), eq(memories.id, memoryId)))
        .returning({ id: memories.id });
      if (!deleted) throw new HttpError(404, "This memory is not in your collection.");
      await tx.update(people).set({ updatedAt: new Date() }).where(and(eq(people.ownerId, current.user.id), eq(people.id, personId)));
    });
    return json({ ok: true });
  } catch (error) { return failure(error); }
}
