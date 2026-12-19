import { z } from "zod";
import { interpretSearchQuery } from "@/lib/server/groq-search";
import { interpretAccountPeople } from "@/lib/server/account-search";
import type { InterpretationCriteria } from "@/lib/domain/interpretation";
import { DAILY_LIMITS, GROQ_MODEL } from "@/lib/server/config";
import { consumeLimits, privateKey } from "@/lib/server/rate-limit";
import { failure, HttpError, json, readJson, sameOrigin } from "@/lib/server/http";
import { requireProviderActor } from "@/lib/server/provider-actor";

export const runtime = "nodejs";

const UNAVAILABLE = "Memory search is unavailable right now. Search by name, place, or tag.";

const interpretationRequestSchema = z.object({
  query: z.string().trim().min(1).max(200),
  view: z.enum(["all", "favorites"]).default("all"),
  sort: z.enum(["added", "met", "name"]).default("added"),
  city: z.string().trim().max(80).default(""),
  tag: z.string().trim().max(32).default(""),
}).strict();

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await requireProviderActor(request);
    const input = interpretationRequestSchema.parse(await readJson(request, 8000));
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (!apiKey || DAILY_LIMITS.aiGlobal <= 0 || DAILY_LIMITS.aiAccount <= 0 || DAILY_LIMITS.demoAiGlobal <= 0 || DAILY_LIMITS.demoAiSession <= 0) {
      throw new HttpError(503, UNAVAILABLE);
    }

    try {
      await consumeLimits(actor.kind === "account"
        ? [
            { key: "ai:extract:global", max: DAILY_LIMITS.aiGlobal },
            { key: `ai:interpret:account:${privateKey(actor.id)}`, max: DAILY_LIMITS.aiAccount },
          ]
        : [
            { key: "ai:demo:global", max: DAILY_LIMITS.demoAiGlobal },
            { key: `ai:demo:session:${privateKey(actor.id)}`, max: DAILY_LIMITS.demoAiSession },
          ]);
    } catch (error) {
      if (error instanceof HttpError && error.status === 429) throw new HttpError(429, UNAVAILABLE);
      throw error;
    }

    let criteria: InterpretationCriteria;
    try {
      criteria = await interpretSearchQuery(input.query, { apiKey, model: GROQ_MODEL });
    } catch (error) {
      if (error instanceof HttpError) throw new HttpError(error.status, UNAVAILABLE);
      throw error;
    }

    if (actor.kind === "account") {
      const results = await interpretAccountPeople(actor.id, criteria, {
        favorites: input.view === "favorites",
        city: input.city,
        tag: input.tag,
        sort: input.sort,
      });
      return json({ mode: "account", criteria, results });
    }

    // Demo records stay in the browser. Return only the validated criteria and let the client match its own records.
    return json({ mode: "demo", criteria, results: null });
  } catch (error) {
    return failure(error);
  }
}
