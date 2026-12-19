import { eq } from "drizzle-orm";
import { capabilities } from "@/lib/server/config";
import { getDb } from "@/lib/server/db";
import { imageCleanup, user } from "@/lib/server/db/schema";
import { boundedBodyRequest, failure, HttpError, json, sameOrigin } from "@/lib/server/http";
import { createProfileImageKey, ownsProfileImage } from "@/lib/server/image-keys";
import { normalizeImage } from "@/lib/server/image-processing";
import { getPrivateImage, putPrivateImage } from "@/lib/server/image-storage";
import { authLimit } from "@/lib/server/rate-limit";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ORPHAN_CLEANUP_GRACE_MS = 60 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const { user: owner } = await requireSession(request);
    const [record] = await getDb().select({ image: user.image }).from(user).where(eq(user.id, owner.id));
    if (!record) throw new HttpError(404, "This account is no longer available.");
    const key = ownsProfileImage(owner.id, record.image) ? record.image : null;
    if (new URL(request.url).searchParams.get("status") === "1") {
      return json({ available: capabilities().images, hasPortrait: key !== null });
    }
    if (!key) throw new HttpError(404, "No profile portrait is saved.");
    const object = await getPrivateImage(key);
    if (!object.Body) throw new HttpError(404, "Your portrait could not be opened.");
    return new Response(object.Body.transformToWebStream(), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) { return failure(error); }
}

async function updatePortrait(ownerId: string, key: string | null) {
  await getDb().transaction(async (tx) => {
    const [record] = await tx.select({ image: user.image }).from(user).where(eq(user.id, ownerId)).for("update");
    if (!record) throw new HttpError(404, "This account is no longer available.");
    if (ownsProfileImage(ownerId, record.image)) {
      await tx.insert(imageCleanup).values({ key: record.image }).onConflictDoNothing();
    } else if (!key) {
      return; // Removing an absent portrait must not alter a provider URL.
    }
    if (key) {
      const [reservation] = await tx.delete(imageCleanup).where(eq(imageCleanup.key, key)).returning({ key: imageCleanup.key });
      if (!reservation) throw new HttpError(409, "The portrait upload expired. Choose the image again.");
    }
    await tx.update(user).set({ image: key, updatedAt: new Date() }).where(eq(user.id, ownerId));
  });
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { user: owner } = await requireSession(request);
    if (!capabilities().images) throw new HttpError(503, "Private portrait storage is not configured here.");
    await authLimit(request, "profile-portrait", owner.id);
    const bounded = await boundedBodyRequest(request, MAX_IMAGE_BYTES);
    const bytes = await normalizeImage(new Uint8Array(await bounded.arrayBuffer()), request.headers.get("content-type"));
    const key = createProfileImageKey(owner.id);
    // If R2 or the attachment fails, cleanup can recover the unclaimed object.
    await getDb().insert(imageCleanup).values({ key, createdAt: new Date(Date.now() + ORPHAN_CLEANUP_GRACE_MS) });
    await putPrivateImage(key, bytes);
    await updatePortrait(owner.id, key);
    return json({ ok: true });
  } catch (error) { return failure(error); }
}

export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const { user: owner } = await requireSession(request);
    if (!process.env.CRON_SECRET) throw new HttpError(503, "Private portrait cleanup is not configured here.");
    await updatePortrait(owner.id, null);
    return json({ ok: true });
  } catch (error) { return failure(error); }
}
