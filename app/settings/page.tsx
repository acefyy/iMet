import type { Metadata } from "next";
import { AccountSettings } from "@/components/account/settings";

export const metadata: Metadata = { title: "Account settings", robots: { index: false } };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <AccountSettings linkError={error !== undefined} />;
}
