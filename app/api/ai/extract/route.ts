import { z } from "zod";
import { extractPersonDraft } from "@/lib/server/groq-extraction";
import { DAILY_LIMITS, GROQ_MODEL } from "@/lib/server/config";
import { consumeLimits, privateKey } from "@/lib/server/rate-limit";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireProviderActor } from "@/lib/server/provider-actor";

export const runtime = "nodejs";

const extractionRequestSchema = z.object({
  sourceText: z.string().max(4000).refine((value) => value.trim().length > 0),
}).strict();

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await requireProviderActor(request);
    const input = extractionRequestSchema.parse(await readJson(request, 20_000));
    const apiKey = process.env.GROQ_API_KEY?.trim();

    if (!apiKey || DAILY_LIMITS.aiGlobal <= 0 || DAILY_LIMITS.aiAccount <= 0 || DAILY_LIMITS.demoAiGlobal <= 0 || DAILY_LIMITS.demoAiSession <= 0) {
      throw new HttpError(503, "Text extraction is not available right now. Your note is still here.");
    }

    try {
      await consumeLimits(actor.kind === "account"
        ? [
            { key: "ai:extract:global", max: DAILY_LIMITS.aiGlobal },
            { key: `ai:extract:account:${privateKey(actor.id)}`, max: DAILY_LIMITS.aiAccount },
          ]
        : [
            { key: "ai:demo:global", max: DAILY_LIMITS.demoAiGlobal },
            { key: `ai:demo:session:${privateKey(actor.id)}`, max: DAILY_LIMITS.demoAiSession },
          ]);
    } catch (error) {
      if (error instanceof HttpError && error.status === 429) throw new HttpError(429, "Text extraction has reached its limit for now. Your note is still here.");
      throw error;
    }

    const draft = await extractPersonDraft(input.sourceText, { apiKey, model: GROQ_MODEL });
    return json({ draft, editable: true, saved: false });
  } catch (error) {
    return failure(error);
  }
}
