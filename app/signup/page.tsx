import type { Metadata } from "next";
import { AccountForm } from "@/components/account/account-form";
export const metadata: Metadata = { title: "Create account", robots: { index: false } };
export default function SignupPage() { return <AccountForm mode="register" />; }
