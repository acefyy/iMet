"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createDemoPeople } from "@/lib/demo/fixtures";
import { DEMO_STORAGE_KEY, MAX_DEMO_MEMORIES_PER_PERSON, MAX_DEMO_PEOPLE, readDemo, writeDemo } from "@/lib/demo/storage";
import { sortMemories, summarizePerson } from "@/lib/domain/person";
import type { CollectionView, DemoPerson, Memory, SortOrder } from "@/lib/demo/person";
import type { MemoryInput, PersonInput } from "@/lib/domain/validation";

interface DemoContextValue {
  people: DemoPerson[];
  status: "loading" | "ready" | "error";
  error: string | null;
  temporary: boolean;
  query: string;
  setQuery: (query: string) => void;
  committedQuery: string;
  setCommittedQuery: (query: string) => void;
  view: CollectionView;
  setView: (view: CollectionView) => void;
  sort: SortOrder;
  setSort: (sort: SortOrder) => void;
  page: number;
  setPage: (page: number) => void;
  toggleFavorite: (id: string) => boolean;
  addPerson: (input: PersonInput) => string | null;
  updatePerson: (id: string, input: PersonInput) => boolean;
  deletePerson: (id: string) => boolean;
  addMemory: (id: string, input: MemoryInput) => boolean;
  updateMemory: (personId: string, memoryId: string, input: MemoryInput) => boolean;
  deleteMemory: (personId: string, memoryId: string) => boolean;
  reset: () => boolean;
  retry: () => void;
  useTemporary: () => void;
}
const DemoContext = createContext<DemoContextValue | null>(null);
function memoryId(personId: string) {
  const suffix = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${personId}-memory-${suffix}`;
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [people, setPeople] = useState<DemoPerson[]>([]);
  const [status, setStatus] = useState<DemoContextValue["status"]>("loading");
  const [error, setError] = useState<string | null>(null);
  const [temporary, setTemporary] = useState(false);
  const [query, setQuery] = useState("");
  const [committedQuery, setCommittedQuery] = useState("");
  const [view, setView] = useState<CollectionView>("all");
  const [sort, setSort] = useState<SortOrder>("added");
  const [page, setPage] = useState(1);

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
  useEffect(load, [load]);
  useEffect(() => {
    if (temporary) return;
    const onStorage = (event: StorageEvent) => { if (event.key === DEMO_STORAGE_KEY || event.key === null) load(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [load, temporary]);

  const persist = useCallback((next: DemoPerson[]) => {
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
  }, [temporary]);
  const latest = useCallback(() => temporary ? people : (readDemo() ?? people), [people, temporary]);

  const toggleFavorite = useCallback((id: string) => {
    try { return persist(latest().map((person) => person.id === id ? { ...person, favorite: !person.favorite, updatedAt: new Date().toISOString() } : person)); }
    catch { setError("Your saved demo changed and could not be read. Retry before changing a favorite."); return false; }
  }, [latest, persist]);
  const addPerson = useCallback((input: PersonInput) => {
    try {
      const current = latest();
      if (current.length >= MAX_DEMO_PEOPLE) { setError("The demo collection has reached its 100 person limit. Delete someone before adding another person."); return null; }
      const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `person-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const now = new Date().toISOString();
      const memories: Memory[] = input.memory || input.place || input.metOn || input.introducedBy ? [{ id: memoryId(id), note: input.memory, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById, createdAt: now }] : [];
      const person = summarizePerson({ id, name: input.name, role: input.role, organization: input.organization, city: input.city, phone: input.phone, color: input.color, favorite: false, tags: input.tags, savedAt: now, updatedAt: now, imageKey: null, memories });
      return persist([...current, person]) ? id : null;
    } catch { setError("The demo could not read your saved people. Retry before adding someone."); return null; }
  }, [latest, persist]);
  const updatePerson = useCallback((id: string, input: PersonInput) => {
    try {
      const current = latest();
      const existing = current.find((person) => person.id === id);
      if (!existing) { setError("That person is no longer in this collection. Reload the page and try again."); return false; }
      const now = new Date().toISOString();
      const memories = [...existing.memories];
      const recent = memories[0];
      if (recent && (input.memory !== recent.note || input.place !== recent.place || input.metOn !== recent.metOn || input.introducedBy !== recent.introducedBy || input.introducedById !== recent.introducedById)) {
        memories[0] = { ...recent, note: input.memory, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById };
      } else if (!recent && (input.memory || input.place || input.metOn || input.introducedBy)) {
        memories.push({ id: memoryId(id), note: input.memory, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById, createdAt: now });
      }
      const updated = summarizePerson({ ...existing, name: input.name, role: input.role, organization: input.organization, city: input.city, phone: input.phone, color: input.color, tags: input.tags, memories: sortMemories(memories), updatedAt: now });
      return persist(current.map((person) => person.id === id ? updated : person));
    } catch { setError("The demo could not read your saved people. Retry before editing."); return false; }
  }, [latest, persist]);
  const deletePerson = useCallback((id: string) => {
    try { return persist(latest().filter((person) => person.id !== id)); }
    catch { setError("The demo could not read your saved people. Nothing was deleted."); return false; }
  }, [latest, persist]);
  const addMemory = useCallback((id: string, input: MemoryInput) => {
    try {
      const current = latest();
      const existing = current.find((person) => person.id === id);
      if (!existing) { setError("That person is no longer in this collection. Reload and try again."); return false; }
      if (existing.memories.length >= MAX_DEMO_MEMORIES_PER_PERSON) { setError("This person has reached the 500 memory limit. Edit an existing memory before adding another."); return false; }
      const now = new Date().toISOString();
      const memory: Memory = { id: memoryId(id), note: input.note, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById, createdAt: now };
      return persist(current.map((person) => person.id === id ? summarizePerson({ ...person, memories: sortMemories([memory, ...person.memories]), updatedAt: now }) : person));
    } catch { setError("The demo could not read your saved people. Nothing was changed."); return false; }
  }, [latest, persist]);
  const updateMemory = useCallback((personId: string, targetMemoryId: string, input: MemoryInput) => {
    try {
      const current = latest();
      const existing = current.find((person) => person.id === personId);
      if (!existing || !existing.memories.some((item) => item.id === targetMemoryId)) { setError("That memory is no longer in this collection. Reload and try again."); return false; }
      const now = new Date().toISOString();
      const memories = existing.memories.map((item) => item.id === targetMemoryId
        ? { ...item, note: input.note, place: input.place, metOn: input.metOn, introducedBy: input.introducedBy, introducedById: input.introducedById }
        : item);
      return persist(current.map((person) => person.id === personId ? summarizePerson({ ...person, memories: sortMemories(memories), updatedAt: now }) : person));
    } catch { setError("The demo could not read your saved people. Nothing was changed."); return false; }
  }, [latest, persist]);
  const deleteMemory = useCallback((personId: string, targetMemoryId: string) => {
    try {
      const current = latest();
      const existing = current.find((person) => person.id === personId);
      if (!existing || !existing.memories.some((item) => item.id === targetMemoryId)) { setError("That memory is no longer in this collection. Reload and try again."); return false; }
      const now = new Date().toISOString();
      const memories = existing.memories.filter((item) => item.id !== targetMemoryId);
      return persist(current.map((person) => person.id === personId ? summarizePerson({ ...person, memories: sortMemories(memories), updatedAt: now }) : person));
    } catch { setError("The demo could not read your saved people. Nothing was changed."); return false; }
  }, [latest, persist]);
  function reset() {
    if (!persist(createDemoPeople())) return false;
    setQuery(""); setCommittedQuery(""); setView("all"); setSort("added"); setPage(1);
    return true;
  }
  function useTemporary() { if (status !== "ready") setPeople(createDemoPeople()); setTemporary(true); setStatus("ready"); setError(null); }
  const value: DemoContextValue = { people, status, error, temporary, query, setQuery, committedQuery, setCommittedQuery, view, setView, sort, setSort, page, setPage, toggleFavorite, addPerson, updatePerson, deletePerson, addMemory, updateMemory, deleteMemory, reset, retry: load, useTemporary };
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}
export function useDemo(): DemoContextValue {
  const context = useContext(DemoContext);
  if (!context) throw new Error("Demo controls require DemoProvider");
  return context;
}
