import type { Metadata } from "next";
import { AccountForm } from "@/components/account/account-form";
export const metadata: Metadata = { title: "Reset password", referrer: "no-referrer", robots: { index: false } };
export default async function RecoverPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token, error } = await searchParams;
  if (error === undefined && typeof token === "string" && token.trim() && token.length <= 512) {
    return <AccountForm key="reset" mode="reset" token={token} />;
  }
  const invalidLink = error !== undefined || token !== undefined;
  return <AccountForm key={invalidLink ? "invalid" : "recover"} mode="recover" invalidLink={invalidLink} />;
}
