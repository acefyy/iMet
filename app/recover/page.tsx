import type { Metadata } from "next";
import { AccountForm } from "@/components/account/account-form";
export const metadata: Metadata = { title: "Recover account", robots: { index: false } };
export default function RecoverPage() { return <AccountForm mode="recover" />; }
