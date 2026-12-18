import type { Metadata } from "next";
import { AccountPerson } from "@/components/people/account-person";

export const metadata: Metadata = { title: "Person", robots: { index: false, follow: false } };
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AccountPerson key={id} id={id} />;
}
