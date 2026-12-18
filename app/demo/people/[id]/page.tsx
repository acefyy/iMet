import type { Metadata } from "next";
import { PersonDetail } from "@/components/people/person-detail";
export const metadata: Metadata = { title: "Person details", robots: { index: false } };
export default async function DemoPersonPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <PersonDetail id={id} basePath="/demo/people" />; }
