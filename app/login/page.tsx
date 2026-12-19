import type { Metadata } from "next";
import { AccountForm } from "@/components/account/account-form";
export const metadata: Metadata = { title: "Log in", robots: { index: false } };
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { verified, error, reset } = await searchParams;
  const notice = error !== undefined ? "error" : verified === "1" ? "verified" : reset === "1" ? "reset" : undefined;
  return <AccountForm key={notice} mode="login" notice={notice} />;
}
