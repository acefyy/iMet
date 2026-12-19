"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { RiAddLine, RiEqualizerLine, RiFolderUserLine, RiLayoutGridLine, RiSparklingLine, RiStackLine, RiStarLine } from "@remixicon/react";
import { MemorySearch } from "@/components/ui/memory-search";
import { Select, SelectItem } from "@/components/base/select/select";
import { Tabs, TabList, Tab, TabPanel } from "@/components/base/tabs/tabs";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext } from "@/components/ephemera/pagination";
import { AppButton, AppLink } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { StorageError } from "@/components/demo/demo-notice";
import { PersonCard } from "@/components/people/person-card";
import { PeopleStack } from "@/components/people/people-stack";
import { findPeople } from "@/lib/domain/search";
import { describeCriteria, interpretPeople, type InterpretationCriteria, type InterpretedPerson } from "@/lib/domain/interpretation";
import type { PersonSummary, CollectionView, SortOrder } from "@/lib/domain/person";
import { PEOPLE_PER_PAGE, collectionHref, historyStateFor, readHistoryCollection } from "@/lib/demo/collection-options";
import { request } from "@/lib/client/request";
import { ensureDemoSession } from "@/lib/client/demo-session";

export interface CollectionSource {
  people: PersonSummary[];
  status: "loading" | "ready" | "error";
  error?: string | null;
  toggleFavorite: (id: string) => void;
  search?: (options: { query: string; view: CollectionView; sort: SortOrder; city: string; tag: string }) => Promise<PersonSummary[]>;
  interpret?: (options: { query: string; view: CollectionView; sort: SortOrder; city: string; tag: string }) => Promise<InterpretedPerson[]>;
  retry?: () => void;
}
export function CollectionLoading() {
  return <section className="collection-loading" aria-label="Loading collection"><p role="status" className="result-count">Opening your collection…</p><div className="people-grid" aria-hidden>{[0, 1, 2, 3].map((key) => <div key={key} className="loading-card"><span className="loading-avatar" /><span className="loading-line" /><span className="loading-line" /></div>)}</div></section>;
}

interface InterpretationState {
  key: string;
  results: InterpretedPerson[];
  criteria: InterpretationCriteria;
}
const INTERPRET_UNAVAILABLE = "Memory search is unavailable right now. Search by name, place, or tag.";

export function Collection({ basePath = "/demo/people", source }: { basePath?: string; source?: CollectionSource }) {
  const demo = useDemo();
  const { query, setQuery, committedQuery, setCommittedQuery, view, setView, sort, setSort, page, setPage } = demo;
  const sourcePeople = source?.people ?? demo.people;
  const sourceStatus = source?.status ?? demo.status;
  const toggleFavorite = source?.toggleFavorite ?? ((id: string) => { demo.toggleFavorite(id); });
  const [remoteResult, setRemoteResult] = useState<{ key: string; people: PersonSummary[] } | null>(null);
  const [remoteStatus, setRemoteStatus] = useState<"loading" | "ready" | "error">("ready");
  const [remoteStatusKey, setRemoteStatusKey] = useState("");
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [searchRevision, setSearchRevision] = useState(0);
  const [interpretation, setInterpretation] = useState<InterpretationState | null>(null);
  const [interpretStatus, setInterpretStatus] = useState<"idle" | "loading" | "error">("idle");
  const [interpretError, setInterpretError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [filterCity, setFilterCity] = useState("");
  const [filterTag, setFilterTag] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = [filterCity, filterTag, sort !== "added"].filter(Boolean).length;
  const [layoutMode, setLayoutMode] = useState<"grid" | "stack">("grid");
  const input = useRef<HTMLInputElement>(null);
  const pagination = useRef<HTMLElement>(null);
  const statusMessage = useRef<HTMLParagraphElement>(null);
  const initialized = useRef(false);
  const suppression = useRef<string | null>(null);
  const committed = useRef(committedQuery);
  committed.current = committedQuery;
  const interpretRequest = useRef(0);

  useEffect(() => {
    if (composing) return;
    const timer = window.setTimeout(() => {
      const next = query;
      const searchChanged = next !== committed.current;
      committed.current = next;
      setCommittedQuery(next);
      if (searchChanged) {
        supersede({ view, sort, page: 1, query: next, committedQuery: next });
        setPage(1);
        if (pagination.current?.contains(document.activeElement)) statusMessage.current?.focus();
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, composing, page, view, sort, setPage, setCommittedQuery]);

  useEffect(() => {
    const restore = () => {
      const next = readHistoryCollection(window.history.state, window.location.search);
      setView(next.view); setSort(next.sort); setPage(next.page); setQuery(next.query); setCommittedQuery(next.committedQuery); committed.current = next.committedQuery;
    };
    restore(); initialized.current = true;
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [setView, setSort, setPage, setQuery, setCommittedQuery]);

  const remoteSearch = source?.search;
  const searchKey = JSON.stringify([committedQuery, view, sort, filterCity, filterTag, searchRevision]);
  useEffect(() => {
    if (!remoteSearch) {
      setRemoteResult(null);
      setRemoteStatus("ready");
      setRemoteError(null);
      return;
    }
    let active = true;
    setRemoteStatusKey(searchKey);
    setRemoteStatus("loading");
    setRemoteError(null);
    void remoteSearch({ query: committedQuery, view, sort, city: filterCity, tag: filterTag }).then((next) => {
      if (!active) return;
      setRemoteResult({ key: searchKey, people: next });
      setRemoteStatus("ready");
    }).catch((failure: unknown) => {
      if (!active) return;
      setRemoteStatus("error");
      setRemoteError(failure instanceof Error ? failure.message : "Your search could not be completed.");
    });
    return () => { active = false; };
  }, [remoteSearch, committedQuery, view, sort, filterCity, filterTag, searchKey]);

  const cities = useMemo(() => [...new Set(sourcePeople.map((person) => person.city.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en")), [sourcePeople]);
  const tags = useMemo(() => [...new Set(sourcePeople.flatMap((person) => person.tags.map((tag) => tag.trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en")), [sourcePeople]);
  const people = sourcePeople;
  const currentRemoteStatus = remoteStatusKey === searchKey ? remoteStatus : "loading";
  const remoteInterpret = source?.interpret;
  const interpretationKey = JSON.stringify([committedQuery, view, sort, filterCity, filterTag]);
  const activeInterpretation = interpretation && interpretation.key === interpretationKey ? interpretation : null;
  const resultPeople = remoteSearch && remoteResult?.key === searchKey
    ? remoteResult.people.map((person) => ({ ...person, favorite: sourcePeople.find((current) => current.id === person.id)?.favorite ?? person.favorite })).filter((person) => view !== "favorites" || person.favorite)
    : remoteSearch ? [] : sourcePeople;
  const status = sourceStatus;
  const ordinaryMatches = useMemo(() => remoteSearch ? resultPeople : findPeople(resultPeople, committedQuery, view === "favorites", sort, { city: filterCity, tag: filterTag }), [remoteSearch, resultPeople, committedQuery, view, sort, filterCity, filterTag]);
  const matches = activeInterpretation
    ? activeInterpretation.results.map((item) => item.person)
    : ordinaryMatches;
  const reasonPersonIds = activeInterpretation ? new Set(activeInterpretation.results.filter((item) => item.reasons.length).map((item) => item.person.id)) : null;
  const totalPages = Math.max(1, Math.ceil(matches.length / PEOPLE_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const firstIndex = (currentPage - 1) * PEOPLE_PER_PAGE;
  const visible = matches.slice(firstIndex, firstIndex + PEOPLE_PER_PAGE);
  const searching = query !== committedQuery || (Boolean(remoteSearch) && currentRemoteStatus === "loading") || interpretStatus === "loading";
  const pageHref = (next: number) => collectionHref({ view, sort, page: next }, "#people-results", basePath);

  async function runInterpretation() {
    const text = query.trim();
    if (!text || interpretStatus === "loading") return;
    const key = JSON.stringify([text, view, sort, filterCity, filterTag]);
    const requestId = ++interpretRequest.current;
    if (committedQuery !== text) {
      committed.current = text;
      setCommittedQuery(text);
      supersede({ view, sort, page: 1, query: text, committedQuery: text });
      setPage(1);
    }
    setInterpretStatus("loading");
    setInterpretError(null);
    try {
      if (!remoteInterpret && !(await ensureDemoSession())) throw new Error(INTERPRET_UNAVAILABLE);
      const options = { query: text, view, sort, city: filterCity, tag: filterTag };
      const response = remoteInterpret
        ? { criteria: null as InterpretationCriteria | null, results: await remoteInterpret(options) }
        : await request<{ criteria: InterpretationCriteria; results: InterpretedPerson[] | null }>("/api/ai/interpret", { method: "POST", body: JSON.stringify(options) }).then((data) => ({
            criteria: data.criteria,
            results: data.results ?? interpretPeople(resultPeople, data.criteria, { favorites: view === "favorites", city: filterCity, tag: filterTag, sort }),
          }));
      if (requestId !== interpretRequest.current) return;
      if (!response.criteria) throw new Error(INTERPRET_UNAVAILABLE);
      setInterpretation({ key, results: response.results ?? [], criteria: response.criteria });
      setInterpretStatus("idle");
      setPage(1);
    } catch (failure) {
      if (requestId !== interpretRequest.current) return;
      setInterpretStatus("error");
      setInterpretError(failure instanceof Error && failure.message !== INTERPRET_UNAVAILABLE ? failure.message : INTERPRET_UNAVAILABLE);
    }
  }
  function clearInterpretation() {
    interpretRequest.current += 1;
    setInterpretation(null);
    setInterpretStatus("idle");
    setInterpretError(null);
  }

  useEffect(() => {
    if (!initialized.current) return;
    const snapshot = { view, sort, page: currentPage, query, committedQuery };
    const entries = JSON.stringify(snapshot);
    if (suppression.current) {
      if (entries === suppression.current) { suppression.current = null; return; }
      suppression.current = null;
    }
    window.history.replaceState(historyStateFor(window.history.state, snapshot), "", collectionHref(snapshot, "", basePath));
    if (page !== currentPage) { setPage(currentPage); if (pagination.current?.contains(document.activeElement)) statusMessage.current?.focus(); }
  }, [status, page, currentPage, view, sort, query, committedQuery, basePath]);

  function updateOptions(nextView: CollectionView, nextSort: SortOrder) {
    const snapshot = { view: nextView, sort: nextSort, page: 1, query, committedQuery };
    supersede(snapshot); setView(nextView); setSort(nextSort); setPage(1);
  }
  function selectPage(event: MouseEvent<HTMLAnchorElement>, next: number) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    const snapshot = { view, sort, page: next, query, committedQuery };
    window.history.pushState(historyStateFor(window.history.state, snapshot), "", collectionHref(snapshot, "#people-results", basePath));
    setPage(next);
  }
  function supersede(snapshot: { view: CollectionView; sort: SortOrder; page: number; query: string; committedQuery: string }) {
    suppression.current = JSON.stringify(snapshot);
    window.history.replaceState(historyStateFor(window.history.state, snapshot), "", collectionHref(snapshot, "", basePath));
  }
  function clearSearch() {
    const snapshot = { view, sort, page: 1, query: "", committedQuery: "" };
    clearInterpretation();
    supersede(snapshot); setQuery(""); setCommittedQuery(""); committed.current = ""; setPage(1); input.current?.focus();
  }

  return <>
    {!source && <StorageError />}
    <section className="collection-intro">
      <h1 className="page-heading">Your <span className="ink-swipe">people</span></h1>
      <AppLink href={`${basePath}/new`} leadingIcon={RiAddLine}>Add person</AppLink>
    </section>
    {status === "loading" ? <CollectionLoading /> : status === "error" ? <section className="empty-state"><h2>Your collection could not open.</h2><p>{source?.error ?? remoteError ?? "Your saved data has not been replaced. Use the options above to try again."}</p>{source?.retry && <AppButton variant="secondary" onClick={source.retry}>Try again</AppButton>}</section> : <>
      <section className="search-region" aria-label="Search your people">
        <div className="memory-search-row" onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}>
          <MemorySearch label="Who do you remember?" value={query} onChange={(value) => { setQuery(value); setInterpretError(null); if (activeInterpretation) clearInterpretation(); }} inputRef={input} onClear={clearSearch} onEnter={() => { void runInterpretation(); }} />
          {query.trim() && <AppButton type="button" className="interpret-action" leadingIcon={RiSparklingLine}
            disabled={interpretStatus === "loading" || searching} onClick={() => { void runInterpretation(); }}>
            {interpretStatus === "loading" ? "Finding…" : "Find from memory"}
          </AppButton>}
          <AppButton variant="secondary" className="filter-toggle" leadingIcon={RiEqualizerLine}
            aria-expanded={filtersOpen} aria-controls="collection-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            Filters &amp; sort{activeFilters > 0 && ` (${activeFilters})`}
          </AppButton>
        </div>
        {interpretError && <p className="memory-search-note" role="alert">{interpretError} Ordinary search still works above.</p>}
        {activeInterpretation && <p className="memory-search-note" role="status">Memory search interpreted this as: {describeCriteria(activeInterpretation.criteria).join(", ") || "no clear search terms"}. <AppButton type="button" variant="ghost" size="small" onClick={clearInterpretation}>Clear memory search</AppButton></p>}
        <div id="collection-filters" className="collection-filters" hidden={!filtersOpen}>
          <Select label="City" selectedKey={filterCity ? `city-option-value:${encodeURIComponent(filterCity)}` : "city-option:all"} onSelectionChange={(key) => { const next = typeof key === "string" && key.startsWith("city-option-value:") ? decodeURIComponent(key.slice("city-option-value:".length)) : ""; setFilterCity(next); setPage(1); }}>
            <SelectItem id="city-option:all">All cities</SelectItem>
            {cities.map((city) => <SelectItem key={city} id={`city-option-value:${encodeURIComponent(city)}`}>{city}</SelectItem>)}
          </Select>
          <Select label="Tag" selectedKey={filterTag ? `tag-option-value:${encodeURIComponent(filterTag)}` : "tag-option:all"} onSelectionChange={(key) => { const next = typeof key === "string" && key.startsWith("tag-option-value:") ? decodeURIComponent(key.slice("tag-option-value:".length)) : ""; setFilterTag(next); setPage(1); }}>
            <SelectItem id="tag-option:all">All tags</SelectItem>
            {tags.map((tag) => <SelectItem key={tag} id={`tag-option-value:${encodeURIComponent(tag)}`}>{tag}</SelectItem>)}
          </Select>
          <Select label="Sort by" selectedKey={sort} onSelectionChange={(key) => { if (key === "added" || key === "met" || key === "name") updateOptions(view, key); }}><SelectItem id="added">Recently added</SelectItem><SelectItem id="met">Recently met</SelectItem><SelectItem id="name">Name</SelectItem></Select>
          {activeFilters > 0 && <AppButton variant="ghost" onClick={() => {
            setFilterCity(""); setFilterTag(""); updateOptions(view, "added");
          }}>Reset filters</AppButton>}
        </div>
      </section>
      <Tabs selectedKey={view} onSelectionChange={(key) => { if (key === "all" || key === "favorites") updateOptions(key, sort); }} className="collection-tab-root">
        <div className="collection-toolbar">
          <TabList aria-label="Collection view" className="collection-tabs"><Tab id="all" className="collection-tab" icon={RiFolderUserLine} count={people.length}>All people</Tab><Tab id="favorites" className="collection-tab" icon={RiStarLine} count={people.filter((person) => person.favorite).length}>Favorites</Tab></TabList>
          <div className="collection-toolbar-actions">
            <div className="layout-switch" role="group" aria-label="Layout mode">
              <AppButton type="button" variant={layoutMode === "grid" ? "primary" : "ghost"} iconOnly aria-label="Grid" title="Grid" leadingIcon={RiLayoutGridLine} aria-pressed={layoutMode === "grid"} onClick={() => setLayoutMode("grid")} />
              <AppButton type="button" variant={layoutMode === "stack" ? "primary" : "ghost"} iconOnly aria-label="Stack" title="Stack" leadingIcon={RiStackLine} aria-pressed={layoutMode === "stack"} onClick={() => setLayoutMode("stack")} />
            </div>
          </div>
        </div>
        {(["all", "favorites"] as const).map((tab) => <TabPanel key={tab} id={tab}>
          <p ref={statusMessage} tabIndex={-1} id="people-results" className="result-count collection-result-count" role="status" aria-live="polite">{searching ? "Searching…" : `${matches.length && layoutMode === "grid" && totalPages > 1 ? `${firstIndex + 1}–${firstIndex + visible.length} of ` : ""}${matches.length} ${matches.length === 1 ? "person" : "people"}${activeInterpretation ? " found from memory" : committedQuery.trim() ? " found" : filterCity || filterTag ? " match these filters" : view === "favorites" ? " in favorites" : " in this collection"}`}</p>
          {remoteSearch && currentRemoteStatus === "error" && <div className="empty-state" role="alert"><p>{remoteError ?? "Your search could not be completed."}</p><AppButton variant="secondary" onClick={() => setSearchRevision((revision) => revision + 1)}>Try search again</AppButton></div>}
          {searching || (remoteSearch && currentRemoteStatus === "error") ? null : visible.length ? layoutMode === "stack" ? (
            <PeopleStack people={matches} basePath={basePath} onToggle={source ? toggleFavorite : undefined} />
          ) : <>
            <ul className="people-grid" aria-busy={searching}>{visible.map((person) => <PersonCard key={person.id} person={person} query={committedQuery} reasons={reasonPersonIds?.has(person.id) ? activeInterpretation?.results.find((item) => item.person.id === person.id)?.reasons : undefined} basePath={basePath} onToggle={source ? toggleFavorite : undefined} />)}</ul>
            {currentPage > 1 && <p className="page-position">Page {currentPage} of {totalPages}</p>}
            {totalPages > 1 && <Pagination ref={pagination} aria-label="Collection pages" className="collection-pagination"><PaginationContent>
              <PaginationItem><PaginationPrevious href={currentPage > 1 ? pageHref(currentPage - 1) : undefined} aria-disabled={currentPage === 1 || undefined} tabIndex={currentPage === 1 ? -1 : undefined} onClick={(event) => { if (currentPage > 1) selectPage(event, currentPage - 1); else event.preventDefault(); }} /></PaginationItem>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => <PaginationItem key={number}><PaginationLink href={pageHref(number)} isActive={number === currentPage} onClick={(event) => selectPage(event, number)}>{number}</PaginationLink></PaginationItem>)}
              <PaginationItem><PaginationNext href={currentPage < totalPages ? pageHref(currentPage + 1) : undefined} aria-disabled={currentPage === totalPages || undefined} tabIndex={currentPage === totalPages ? -1 : undefined} onClick={(event) => { if (currentPage < totalPages) selectPage(event, currentPage + 1); else event.preventDefault(); }} /></PaginationItem>
            </PaginationContent></Pagination>}
          </> : <div className="empty-state">
            <h2>{people.length === 0 ? "Remember someone you just met." : activeInterpretation ? "No one matches that description yet." : committedQuery.trim() ? "No one matches this memory yet." : filterCity || filterTag ? "No one matches these filters." : view === "favorites" ? "Your favorites start here." : "No one matches these filters."}</h2>
            <p>{people.length === 0 ? source ? "Your collection is ready for someone new." : "This demo collection is empty. Reset it to bring the fictional people back, or see what is coming next." : activeInterpretation ? "Try different words, or clear the memory search to see ordinary matches." : committedQuery.trim() ? "Try a shorter word, a name, or a place. Your search is still here to edit." : filterCity || filterTag ? "Try another city or tag, or clear the filters to see everyone." : view === "favorites" ? "Use the star on a badge to keep someone easy to find." : "There are no people to show with these options."}</p>
            <div className="action-row">{activeInterpretation && <AppButton variant="secondary" onClick={clearInterpretation}>Clear memory search</AppButton>}{committedQuery.trim() && <AppButton variant="secondary" onClick={clearSearch}>Clear search</AppButton>}{(filterCity || filterTag) && <AppButton variant="secondary" onClick={() => { setFilterCity(""); setFilterTag(""); setPage(1); }}>Clear filters</AppButton>}{view === "favorites" && <AppButton variant="secondary" onClick={() => updateOptions("all", sort)}>Show all people</AppButton>}{people.length === 0 && <AppLink href={`${basePath}/new`}>Add person</AppLink>}</div>
          </div>}
        </TabPanel>)}
      </Tabs>
    </>}
  </>;
}
