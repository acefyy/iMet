import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/server/db";
import { imageCleanup, people } from "@/lib/server/db/schema";
import { boundedBodyRequest, failure, HttpError, json, sameOrigin } from "@/lib/server/http";
import { normalizeImage } from "@/lib/server/image-processing";
import { createImageKey, getPrivateImage, putPrivateImage } from "@/lib/server/image-storage";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ORPHAN_CLEANUP_GRACE_MS = 60 * 60 * 1000;

function personId(value: string) {
  if (!UUID_PATTERN.test(value)) throw new HttpError(404, "This person is not in your collection.");
  return value;
}

function requireCleanupConfiguration() {
  if (!process.env.CRON_SECRET) throw new HttpError(503, "Private image management is not configured on this server.");
}

export async function GET(request: Request, { params }: Context) {
  try {
    const current = await requireSession(request);
    const id = personId((await params).id);
    const [person] = await getDb().select({ imageKey: people.imageKey }).from(people).where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
    if (!person) throw new HttpError(404, "This person is not in your collection.");
    if (!person.imageKey) throw new HttpError(404, "This person does not have an image.");
    const object = await getPrivateImage(person.imageKey);
    if (!object.Body) throw new HttpError(404, "This person does not have an image.");
    const headers = new Headers({
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    });
    if (object.ContentLength !== undefined) headers.set("Content-Length", String(object.ContentLength));
    return new Response(object.Body.transformToWebStream(), { status: 200, headers });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    requireCleanupConfiguration();
    const id = personId((await params).id);
    const [owned] = await getDb().select({ id: people.id }).from(people)
      .where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
    if (!owned) throw new HttpError(404, "This person is not in your collection.");
    const bounded = await boundedBodyRequest(request, MAX_IMAGE_BYTES);
    const bytes = new Uint8Array(await bounded.arrayBuffer());
    const normalized = await normalizeImage(bytes, request.headers.get("content-type"));
    const key = createImageKey(current.user.id, id);
    // Reserve cleanup before writing to R2. Only a committed attachment cancels it.
    await getDb().insert(imageCleanup).values({ key, createdAt: new Date(Date.now() + ORPHAN_CLEANUP_GRACE_MS) }).onConflictDoNothing();
    await putPrivateImage(key, normalized);

    await getDb().transaction(async (tx) => {
      const [existing] = await tx.select({ id: people.id, imageKey: people.imageKey }).from(people)
        .where(and(eq(people.ownerId, current.user.id), eq(people.id, id))).for("update");
      if (!existing) throw new HttpError(404, "This person is not in your collection.");
      await tx.update(people).set({ imageKey: key, updatedAt: new Date() }).where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
      if (existing.imageKey) await tx.insert(imageCleanup).values({ key: existing.imageKey }).onConflictDoNothing();
      const [pending] = await tx.delete(imageCleanup).where(eq(imageCleanup.key, key)).returning({ key: imageCleanup.key });
      if (!pending) throw new HttpError(409, "The portrait upload expired. Choose the image again.");
    });
    return json({ ok: true }, 200);
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    requireCleanupConfiguration();
    const id = personId((await params).id);
    await getDb().transaction(async (tx) => {
      const [person] = await tx.select({ id: people.id, imageKey: people.imageKey }).from(people)
        .where(and(eq(people.ownerId, current.user.id), eq(people.id, id))).for("update");
      if (!person) throw new HttpError(404, "This person is not in your collection.");
      if (person.imageKey) {
        await tx.update(people).set({ imageKey: null, updatedAt: new Date() }).where(and(eq(people.ownerId, current.user.id), eq(people.id, id)));
        await tx.insert(imageCleanup).values({ key: person.imageKey }).onConflictDoNothing();
      }
    });
    return json({ ok: true });
  } catch (error) { return failure(error); }
}
