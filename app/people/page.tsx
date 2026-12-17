import type { Metadata } from "next";
import { Collection } from "@/components/people/collection";

export const metadata: Metadata = { title: "Your people", robots: { index: false, follow: false } };
export default function PeoplePage() { return <Collection />; }
