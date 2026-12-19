import { toNextJsHandler } from "better-auth/next-js";
import { accountEvents } from "@/lib/server/account-events";
import { getAuth } from "@/lib/server/auth";
import { boundedBodyRequest, failure } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return await accountEvents(request, () => toNextJsHandler(getAuth()).GET(request)); }
  catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try { return await toNextJsHandler(getAuth()).POST(await boundedBodyRequest(request, 8000)); }
  catch (error) { return failure(error); }
}
export async function PUT(request: Request) {
  try { return await toNextJsHandler(getAuth()).PUT(await boundedBodyRequest(request, 8000)); }
  catch (error) { return failure(error); }
}
export async function DELETE(request: Request) {
  try { return await toNextJsHandler(getAuth()).DELETE(await boundedBodyRequest(request, 8000)); }
  catch (error) { return failure(error); }
}
