import { AccountCollection } from "@/components/people/account-collection";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Your people", robots: { index: false, follow: false } };
export default function PeoplePage() { return <AccountCollection />; }
