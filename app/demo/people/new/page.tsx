import type { Metadata } from "next";
import { PersonEditor } from "@/components/people/person-editor";
export const metadata: Metadata = { title: "Remember someone", robots: { index: false } };
export default function DemoNewPersonPage() { return <PersonEditor basePath="/demo/people" />; }
