import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { personInputSchema } from "@/lib/domain/validation";
import { getDb } from "@/lib/server/db";
import { imageCleanup, memories, people } from "@/lib/server/db/schema";
import { serializePerson, isUuid } from "@/lib/server/people";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
function uuid(value: string) { if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new HttpError(404, "This person is not in your collection."); return value; }
async function loadPerson(ownerId: string, id: string) {
  const [person] = await getDb().select().from(people).where(and(eq(people.ownerId, ownerId), eq(people.id, uuid(id))));
  if (!person) throw new HttpError(404, "This person is not in your collection.");
  const stored = await getDb().select().from(memories).where(and(eq(memories.ownerId, ownerId), eq(memories.personId, person.id))).orderBy(desc(memories.metOn), desc(memories.createdAt));
  return serializePerson(person, stored);
}
export async function GET(request: Request, { params }: Context) {
  try { const current = await requireSession(request); return json({ person: await loadPerson(current.user.id, (await params).id) }); }
  catch (error) { return failure(error); }
}
export async function PATCH(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const id = uuid((await params).id);
    const body = await readJson(request, 12000);
    if (body && typeof body === "object" && "favorite" in body && typeof body.favorite === "boolean" && Object.keys(body).length === 1) {
      const [updated] = await getDb().update(people).set({ favorite: body.favorite, updatedAt: new Date() }).where(and(eq(people.ownerId, current.user.id), eq(people.id, id))).returning({ id: people.id });
      if (!updated) throw new HttpError(404, "This person is not in your collection.");
      return json({ person: await loadPerson(current.user.id, id) });
    }
    const input = personInputSchema.parse(body);
    if (input.introducedById && !isUuid(input.introducedById)) throw new HttpError(400, "Choose an introducer from your saved people.");
    await getDb().transaction(async (tx) => {
      if (input.introducedById) {
        if (input.introducedById === id) throw new HttpError(400, "A person cannot introduce themselves.");
        const [introducer] = await tx.select({ id: people.id }).from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, input.introducedById)));
        if (!introducer) throw new HttpError(400, "Choose an introducer from your saved people.");
      }
      const [updated] = await tx.update(people).set({ name: input.name, role: input.role, organization: input.organization, city: input.city, phone: input.phone, color: input.color, tags: input.tags, updatedAt: new Date() }).where(and(eq(people.ownerId, current.user.id), eq(people.id, id))).returning({ id: people.id });
      if (!updated) throw new HttpError(404, "This person is not in your collection.");
      const [latest] = await tx.select().from(memories).where(and(eq(memories.ownerId, current.user.id), eq(memories.personId, id))).orderBy(desc(memories.metOn), desc(memories.createdAt)).limit(1);
      if (latest && (latest.note !== input.memory || latest.place !== input.place || latest.metOn !== input.metOn || latest.introducedBy !== input.introducedBy || latest.introducedById !== input.introducedById)) {
        await tx.update(memories).set({ note: input.memory, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById }).where(and(eq(memories.ownerId, current.user.id), eq(memories.id, latest.id)));
      } else if (!latest && (input.memory || input.place || input.metOn || input.introducedBy)) {
        await tx.insert(memories).values({ id: randomUUID(), ownerId: current.user.id, personId: id, note: input.memory, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById });
      }
    });
    return json({ person: await loadPerson(current.user.id, id) });
  } catch (error) { return failure(error); }
}
export async function DELETE(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const id = uuid((await params).id);
    await getDb().transaction(async (tx) => {
      const [record] = await tx.select({ imageKey: people.imageKey }).from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, id))).for("update");
      if (!record) throw new HttpError(404, "This person is not in your collection.");
      if (record.imageKey) await tx.insert(imageCleanup).values({ key: record.imageKey }).onConflictDoNothing();
      await tx.update(memories).set({ introducedById: null }).where(and(eq(memories.ownerId, current.user.id), eq(memories.introducedById, id)));
      await tx.delete(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
    });
    return json({ ok: true });
  } catch (error) { return failure(error); }
}
