"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createDemoPeople } from "@/lib/demo/fixtures";
import { DEMO_STORAGE_KEY, readDemo, writeDemo } from "@/lib/demo/storage";
import type { CollectionView, DemoPerson, SortOrder } from "@/lib/demo/person";

interface DemoContextValue {
  people: DemoPerson[];
  status: "loading" | "ready" | "error";
  error: string | null;
  temporary: boolean;
  query: string;
  setQuery: (query: string) => void;
  view: CollectionView;
  setView: (view: CollectionView) => void;
  sort: SortOrder;
  setSort: (sort: SortOrder) => void;
  toggleFavorite: (id: string) => void;
  reset: () => boolean;
  retry: () => void;
  useTemporary: () => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [people, setPeople] = useState<DemoPerson[]>([]);
  const [status, setStatus] = useState<DemoContextValue["status"]>("loading");
  const [error, setError] = useState<string | null>(null);
  const [temporary, setTemporary] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<CollectionView>("all");
  const [sort, setSort] = useState<SortOrder>("added");

  const load = useCallback(() => {
    try {
      const saved = readDemo();
      const next = saved ?? createDemoPeople();
      if (saved === null) writeDemo(next);
      setPeople(next);
      setStatus("ready");
      setTemporary(false);
      setError(null);
    } catch {
      setStatus("error");
      setError("We could not open the saved demo. Browser storage may be blocked, full, or contain an older copy. Retry, reset the demo, or use it without saving.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (temporary) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === DEMO_STORAGE_KEY || event.key === null) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [load, temporary]);

  function persist(next: DemoPerson[]): boolean {
    try {
      if (!temporary) writeDemo(next);
      setPeople(next);
      setStatus("ready");
      setError(null);
      return true;
    } catch {
      setError("That change was not saved. Browser storage may be blocked or full. Retry the action, or use the demo without saving.");
      return false;
    }
  }

  function toggleFavorite(id: string) {
    // Read the latest saved collection so another tab's changes are not overwritten.
    try {
      const current = temporary ? people : (readDemo() ?? people);
      persist(current.map((person) => person.id === id ? { ...person, favorite: !person.favorite } : person));
    } catch {
      setError("Your saved demo changed and could not be read. Retry before changing a favorite.");
    }
  }

  function reset(): boolean {
    if (!persist(createDemoPeople())) return false;
    setQuery("");
    setView("all");
    setSort("added");
    return true;
  }

  function useTemporary() {
    if (status !== "ready") setPeople(createDemoPeople());
    setTemporary(true);
    setStatus("ready");
    setError(null);
  }

  return <DemoContext.Provider value={{ people, status, error, temporary, query, setQuery, view, setView, sort, setSort, toggleFavorite, reset, retry: load, useTemporary }}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const context = useContext(DemoContext);
  if (!context) throw new Error("Demo controls require DemoProvider");
  return context;
}
