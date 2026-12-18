import type { Metadata } from "next";
import { Collection } from "@/components/people/collection";
export const metadata: Metadata = { title: "Demo collection", robots: { index: false, follow: false } };
export default function DemoPeoplePage() { return <Collection basePath="/demo/people" />; }
