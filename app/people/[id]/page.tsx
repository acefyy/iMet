import type { Metadata } from "next";
import { PersonDetail } from "@/components/people/person-detail";

export const metadata: Metadata = { title: "Person", robots: { index: false, follow: false } };
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PersonDetail key={id} id={id} />;
}
