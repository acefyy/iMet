import { timingSafeEqual } from "node:crypto";
import { asc, eq, lte } from "drizzle-orm";
import { getDb } from "@/lib/server/db";
import { imageCleanup, people, user } from "@/lib/server/db/schema";
import { failure, HttpError, json } from "@/lib/server/http";
import { deletePrivateImage, isManagedImageKey } from "@/lib/server/image-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const BATCH_SIZE = 25;

function authorize(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(503, "Image cleanup is not configured on this server.");
  const provided = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ?? "";
  const expectedBytes = Buffer.from(secret);
  const providedBytes = Buffer.from(provided);
  if (expectedBytes.length !== providedBytes.length || !timingSafeEqual(expectedBytes, providedBytes)) throw new HttpError(401, "This cleanup request could not be verified.");
}

export async function POST(request: Request) {
  try {
    authorize(request);
    const counts = await getDb().transaction(async (tx) => {
      const queued = await tx.select({ key: imageCleanup.key, attempts: imageCleanup.attempts })
        .from(imageCleanup).where(lte(imageCleanup.createdAt, new Date())).orderBy(asc(imageCleanup.attempts), asc(imageCleanup.createdAt)).limit(BATCH_SIZE).for("update", { skipLocked: true });
      let deleted = 0;
      let failed = 0;
      let skipped = 0;
      for (const item of queued) {
        if (!isManagedImageKey(item.key)) {
          await tx.delete(imageCleanup).where(eq(imageCleanup.key, item.key));
          skipped += 1;
          continue;
        }
        try {
          const [attached] = item.key.split("/")[2] === "profile"
            ? await tx.select({ id: user.id }).from(user).where(eq(user.image, item.key)).limit(1)
            : await tx.select({ id: people.id }).from(people).where(eq(people.imageKey, item.key)).limit(1);
          if (attached) {
            await tx.delete(imageCleanup).where(eq(imageCleanup.key, item.key));
            skipped += 1;
            continue;
          }
          await deletePrivateImage(item.key);
          await tx.delete(imageCleanup).where(eq(imageCleanup.key, item.key));
          deleted += 1;
        } catch {
          await tx.update(imageCleanup).set({ attempts: item.attempts + 1 }).where(eq(imageCleanup.key, item.key));
          failed += 1;
        }
      }
      return { deleted, failed, skipped };
    });
    return json({ ok: counts.failed === 0, ...counts }, counts.failed ? 503 : 200);
  } catch (error) { return failure(error); }
}

export const GET = POST;
