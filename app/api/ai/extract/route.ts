import { z } from "zod";
import { extractPersonDraft } from "@/lib/server/groq-extraction";
import { positiveLimit } from "@/lib/server/config";
import { consumeLimits, privateKey } from "@/lib/server/rate-limit";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

export const runtime = "nodejs";

const extractionRequestSchema = z.object({
  sourceText: z.string().max(4000).refine((value) => value.trim().length > 0),
}).strict();

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const current = await requireSession(request);
    const input = extractionRequestSchema.parse(await readJson(request, 20_000));
    const apiKey = process.env.GROQ_API_KEY?.trim();
    const model = process.env.GROQ_MODEL?.trim();
    const globalLimit = positiveLimit("GLOBAL_AI_DAILY_LIMIT");
    const accountLimit = positiveLimit("ACCOUNT_AI_DAILY_LIMIT", 20);

    if (!apiKey || !model || !globalLimit || !accountLimit) {
      throw new HttpError(503, "Text extraction is not available right now. Your note is still here.");
    }

    await consumeLimits([
      { key: "ai:extract:global", max: globalLimit },
      { key: `ai:extract:account:${privateKey(current.user.id)}`, max: accountLimit },
    ]);

    const draft = await extractPersonDraft(input.sourceText, { apiKey, model });
    return json({ draft, editable: true, saved: false });
  } catch (error) {
    return failure(error);
  }
}
