"use client";

import { useCallback, useEffect, useState } from "react";
import { AccountForm } from "@/components/account/account-form";
import { Collection } from "@/components/people/collection";
import { AppLink } from "@/components/ui/actions";
import { request } from "@/lib/client/request";
import type { CollectionView, PersonSummary, SortOrder } from "@/lib/domain/person";
import type { InterpretedPerson } from "@/lib/domain/interpretation";

export function AccountCollection() {
  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setStatus("loading"); setError(null);
    try { const result = await request<{ people: PersonSummary[] }>("/api/people"); setPeople(result.people); setStatus("ready"); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Your collection could not open."); setStatus("error"); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const search = useCallback(async (options: { query: string; view: CollectionView; sort: SortOrder; city: string; tag: string }) => {
    const result = await request<{ people: PersonSummary[] }>("/api/people/search", { method: "POST", body: JSON.stringify(options) });
    return result.people;
  }, []);
  const interpret = useCallback(async (options: { query: string; view: CollectionView; sort: SortOrder; city: string; tag: string }) => {
    const result = await request<{ results: InterpretedPerson[] }>("/api/ai/interpret", { method: "POST", body: JSON.stringify(options) });
    return result.results;
  }, []);
  const toggleFavorite = useCallback(async (id: string) => {
    const current = people.find((person) => person.id === id);
    if (!current) return;
    const favorite = !current.favorite;
    setPeople((items) => items.map((person) => person.id === id ? { ...person, favorite } : person));
    try { await request(`/api/people/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ favorite }) }); }
    catch { setPeople((items) => items.map((person) => person.id === id ? { ...person, favorite: current.favorite } : person)); setError("That favorite was not saved. Check your connection and try again."); }
  }, [people]);
  if (error?.includes("not configured")) return <section className="empty-state"><p className="paper-label">Private collection</p><h1 className="page-heading">Accounts are not configured here yet.</h1><p>{error}</p><AppLink href="/demo/people">Open the demo</AppLink></section>;
  if (error?.includes("Log in")) return <section className="account-gate"><p className="paper-label">Your private collection</p><p className="muted">{error}</p><AccountForm mode="login" /></section>;
  return <Collection basePath="/people" source={{ people, status, error, toggleFavorite, search, interpret, retry: () => { void load(); } }} />;
}
