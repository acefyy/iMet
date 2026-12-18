"use client";

import { useEffect, useState } from "react";
import { PersonDetail } from "@/components/people/person-detail";
import { CollectionLoading } from "@/components/people/collection";
import { AppButton, AppLink } from "@/components/ui/actions";
import { request } from "@/lib/client/request";
import type { PersonSummary } from "@/lib/domain/person";

export function AccountPerson({ id }: { id: string }) {
  const [person, setPerson] = useState<PersonSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void request<{ person: PersonSummary }>(`/api/people/${encodeURIComponent(id)}`).then(({ person: result }) => { if (active) setPerson(result); }).catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : "This person could not be opened."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  if (loading) return <CollectionLoading />;
  if (error || !person) return <section className="empty-state"><h1 className="page-heading">This person could not open.</h1><p>{error || "They are no longer in your collection."}</p><AppLink href="/people">Your collection</AppLink>{error.includes("Log in") && <AppButton onClick={() => window.location.assign("/login")}>Log in</AppButton>}</section>;
  return <PersonDetail id={id} basePath="/people" personOverride={person} onUpdate={setPerson} />;
}
