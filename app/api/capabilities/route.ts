import { capabilities } from "@/lib/server/config";
import { failure, json } from "@/lib/server/http";

export const runtime = "nodejs";

/** Public feature flags for optional server-side providers. No credentials are exposed. */
export async function GET() {
  try {
    const current = capabilities();
    return json({ extraction: current.demoAi, transcription: current.demoVoice });
  } catch (error) {
    return failure(error);
  }
}
