import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { memoryInputSchema } from "@/lib/domain/validation";
import { getDb } from "@/lib/server/db";
import { memories, people } from "@/lib/server/db/schema";
import { serializeMemory, isUuid } from "@/lib/server/people";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new HttpError(404, "This person is not in your collection.");
    const input = memoryInputSchema.parse(await readJson(request, 6000));
    if (input.introducedById && !isUuid(input.introducedById)) throw new HttpError(400, "Choose an introducer from your saved people.");
    const memory = await getDb().transaction(async (tx) => {
      const [person] = await tx.select().from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
      if (!person) throw new HttpError(404, "This person is not in your collection.");
      if (input.introducedById) {
        if (input.introducedById === id) throw new HttpError(400, "A person cannot introduce themselves.");
        const [introducer] = await tx.select({ id: people.id }).from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, input.introducedById)));
        if (!introducer) throw new HttpError(400, "Choose an introducer from your saved people.");
      }
      const now = new Date();
      const [created] = await tx.insert(memories).values({ id: randomUUID(), ownerId: current.user.id, personId: person.id, ...input, metOn: input.metOn, createdAt: now }).returning();
      await tx.update(people).set({ updatedAt: now }).where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
      return serializeMemory(created);
    });
    return json({ memory });
  } catch (error) { return failure(error); }
}
