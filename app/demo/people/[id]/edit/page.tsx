import type { Metadata } from "next";
import { PersonEditor } from "@/components/people/person-editor";
export const metadata: Metadata = { title: "Edit person", robots: { index: false } };
export default async function DemoEditPersonPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <PersonEditor personId={id} basePath="/demo/people" />; }
