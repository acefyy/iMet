"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { RiAddLine, RiSearchLine, RiCloseLine, RiFolderUserLine, RiStarLine } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Tabs, TabList, Tab, TabPanel } from "@/components/base/tabs/tabs";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext } from "@/components/ephemera/pagination";
import { AppButton, AppLink } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { StorageError } from "@/components/demo/demo-notice";
import { PersonCard } from "@/components/people/person-card";
import { findPeople } from "@/lib/domain/search";
import type { PersonSummary, CollectionView, SortOrder } from "@/lib/domain/person";
import { PEOPLE_PER_PAGE, collectionHref, historyStateFor, readHistoryCollection } from "@/lib/demo/collection-options";

export interface CollectionSource {
  people: PersonSummary[];
  status: "loading" | "ready" | "error";
  error?: string | null;
  toggleFavorite: (id: string) => void;
  search?: (options: { query: string; view: CollectionView; sort: SortOrder; city: string; tag: string }) => Promise<PersonSummary[]>;
  retry?: () => void;
}
export function CollectionLoading() {
  return <section className="collection-loading" aria-label="Loading collection"><p role="status" className="result-count">Opening your collection…</p><div className="people-grid" aria-hidden>{[0, 1, 2, 3].map((key) => <div key={key} className="loading-card"><span className="loading-avatar" /><span className="loading-line" /><span className="loading-line" /></div>)}</div></section>;
}

export function Collection({ basePath = "/demo/people", source }: { basePath?: string; source?: CollectionSource }) {
  const demo = useDemo();
  const { query, setQuery, committedQuery, setCommittedQuery, view, setView, sort, setSort, page, setPage } = demo;
  const sourcePeople = source?.people ?? demo.people;
  const sourceStatus = source?.status ?? demo.status;
  const toggleFavorite = source?.toggleFavorite ?? ((id: string) => { demo.toggleFavorite(id); });
  const [remotePeople, setRemotePeople] = useState<PersonSummary[] | null>(null);
  const [remoteStatus, setRemoteStatus] = useState<"loading" | "ready" | "error">("ready");
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [filterCity, setFilterCity] = useState("");
  const [filterTag, setFilterTag] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const pagination = useRef<HTMLElement>(null);
  const statusMessage = useRef<HTMLParagraphElement>(null);
  const initialized = useRef(false);
  const suppression = useRef<string | null>(null);
  const committed = useRef(committedQuery);
  committed.current = committedQuery;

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
  useEffect(() => {
    if (!remoteSearch) {
      setRemotePeople(null);
      setRemoteStatus("ready");
      setRemoteError(null);
      return;
    }
    let active = true;
    setRemoteStatus("loading");
    setRemoteError(null);
    void remoteSearch({ query: committedQuery, view, sort, city: filterCity, tag: filterTag }).then((next) => {
      if (!active) return;
      setRemotePeople(next);
      setRemoteStatus("ready");
    }).catch((failure: unknown) => {
      if (!active) return;
      setRemoteStatus("error");
      setRemoteError(failure instanceof Error ? failure.message : "Your search could not be completed.");
    });
    return () => { active = false; };
  }, [remoteSearch, committedQuery, view, sort, filterCity, filterTag]);

  const people = remoteSearch ? (remotePeople ?? []) : sourcePeople;
  const status = remoteSearch ? remoteStatus : sourceStatus;
  const cities = useMemo(() => [...new Set(sourcePeople.map((person) => person.city.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en")), [sourcePeople]);
  const tags = useMemo(() => [...new Set(sourcePeople.flatMap((person) => person.tags.map((tag) => tag.trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en")), [sourcePeople]);
  const matches = useMemo(() => remoteSearch ? people : findPeople(people, committedQuery, view === "favorites", sort, { city: filterCity, tag: filterTag }), [remoteSearch, people, committedQuery, view, sort, filterCity, filterTag]);
  const totalPages = Math.max(1, Math.ceil(matches.length / PEOPLE_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const firstIndex = (currentPage - 1) * PEOPLE_PER_PAGE;
  const visible = matches.slice(firstIndex, firstIndex + PEOPLE_PER_PAGE);
  const searching = query !== committedQuery || remoteStatus === "loading";
  const pageHref = (next: number) => collectionHref({ view, sort, page: next }, "#people-results", basePath);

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
    supersede(snapshot); setQuery(""); setCommittedQuery(""); committed.current = ""; setPage(1); input.current?.focus();
  }

  return <>
    {!source && <StorageError />}
    <section className="collection-intro"><div><h1 className="page-heading">Your <span className="marker">people</span></h1><p>A place, a conversation, a familiar face.</p></div></section>
    {status === "loading" ? <CollectionLoading /> : status === "error" ? <section className="empty-state"><h2>Your collection could not open.</h2><p>{source?.error ?? remoteError ?? "Your saved data has not been replaced. Use the options above to try again."}</p>{source?.retry && <AppButton variant="secondary" onClick={source.retry}>Try again</AppButton>}</section> : <>
      <section className="search-region" aria-label="Search your people">
        <div className="search-box" onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}>
          <Input ref={input} label="Who do you remember?" placeholder="A name, a place, a conversation…" type="search" inputDir="auto" value={query} onChange={setQuery} leadingIcon={RiSearchLine} className="imet-field" fieldClassName="imet-input-shell" maxLength={200} autoComplete="off" trailingAddon={query ? <AppButton iconOnly variant="ghost" leadingIcon={RiCloseLine} aria-label="Clear search" onClick={clearSearch} /> : undefined} />
        </div>
        <div className="search-examples"><span>Try a detail:</span>{["Shopify", "Hassan", "Islamabad"].map((example) => <AppButton variant="secondary" className="example-label" key={example} aria-pressed={query === example} onClick={() => { setQuery(example); input.current?.focus(); }}>{example}</AppButton>)}</div>
        <p className="search-help">Search by name, place, or a word from a memory.</p>
      </section>
      <div className="collection-filters" aria-label="Filter your people">
        <Select label="City" selectedKey={filterCity || "all"} onSelectionChange={(key) => { const next = typeof key === "string" && key !== "all" ? key : ""; setFilterCity(next); setPage(1); }} className="imet-select" popoverClassName="imet-select-popover">
          <SelectItem id="all">All cities</SelectItem>
          {cities.map((city) => <SelectItem key={city} id={city}>{city}</SelectItem>)}
        </Select>
        <Select label="Tag" selectedKey={filterTag || "all"} onSelectionChange={(key) => { const next = typeof key === "string" && key !== "all" ? key : ""; setFilterTag(next); setPage(1); }} className="imet-select" popoverClassName="imet-select-popover">
          <SelectItem id="all">All tags</SelectItem>
          {tags.map((tag) => <SelectItem key={tag} id={tag}>{tag}</SelectItem>)}
        </Select>
      </div>
      <Tabs selectedKey={view} onSelectionChange={(key) => { if (key === "all" || key === "favorites") updateOptions(key, sort); }} className="collection-tab-root">
        <div className="collection-toolbar">
          <TabList aria-label="Collection view" className="collection-tabs"><Tab id="all" className="collection-tab" icon={RiFolderUserLine} count={people.length}>All people</Tab><Tab id="favorites" className="collection-tab" icon={RiStarLine} count={people.filter((person) => person.favorite).length}>Favorites</Tab></TabList>
          <div className="collection-sort"><Select label="Sort by" selectedKey={sort} onSelectionChange={(key) => { if (key === "added" || key === "met" || key === "name") updateOptions(view, key); }} className="imet-select" popoverClassName="imet-select-popover"><SelectItem id="added">Recently added</SelectItem><SelectItem id="met">Recently met</SelectItem><SelectItem id="name">Name</SelectItem></Select></div>
        </div>
        {(["all", "favorites"] as const).map((tab) => <TabPanel key={tab} id={tab}>
          <p ref={statusMessage} tabIndex={-1} id="people-results" className="result-count collection-result-count" role="status" aria-live="polite">{searching ? "Searching…" : `${matches.length ? `${firstIndex + 1}–${firstIndex + visible.length} of ` : ""}${matches.length} ${matches.length === 1 ? "person" : "people"}${committedQuery.trim() ? " found" : view === "favorites" ? " in favorites" : " in this collection"}`}</p>
          {visible.length ? <>
            <ul className="people-grid" aria-busy={searching}>{visible.map((person) => <PersonCard key={person.id} person={person} query={committedQuery} basePath={basePath} onToggle={source ? toggleFavorite : undefined} />)}</ul>
            {currentPage > 1 && <p className="page-position">Page {currentPage} of {totalPages}</p>}
            {totalPages > 1 && <Pagination ref={pagination} aria-label="Collection pages" className="collection-pagination"><PaginationContent>
              <PaginationItem><PaginationPrevious href={currentPage > 1 ? pageHref(currentPage - 1) : undefined} aria-disabled={currentPage === 1 || undefined} tabIndex={currentPage === 1 ? -1 : undefined} onClick={(event) => { if (currentPage > 1) selectPage(event, currentPage - 1); else event.preventDefault(); }} /></PaginationItem>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => <PaginationItem key={number}><PaginationLink href={pageHref(number)} isActive={number === currentPage} onClick={(event) => selectPage(event, number)}>{number}</PaginationLink></PaginationItem>)}
              <PaginationItem><PaginationNext href={currentPage < totalPages ? pageHref(currentPage + 1) : undefined} aria-disabled={currentPage === totalPages || undefined} tabIndex={currentPage === totalPages ? -1 : undefined} onClick={(event) => { if (currentPage < totalPages) selectPage(event, currentPage + 1); else event.preventDefault(); }} /></PaginationItem>
            </PaginationContent></Pagination>}
          </> : <div className="empty-state">
            <h2>{people.length === 0 ? "Remember someone you just met." : committedQuery.trim() ? "No one matches this memory yet." : "Your favorites start here."}</h2>
            <p>{people.length === 0 ? source ? "Your collection is ready for someone new." : "This demo collection is empty. Reset it to bring the fictional people back, or see what is coming next." : committedQuery.trim() ? "Try a shorter word, a name, or a place. Your search is still here to edit." : "Use the star on a badge to keep someone easy to find."}</p>
            <div className="action-row">{committedQuery.trim() && <AppButton variant="secondary" onClick={clearSearch}>Clear search</AppButton>}{view === "favorites" && <AppButton variant="secondary" onClick={() => updateOptions("all", sort)}>Show all people</AppButton>}{people.length === 0 && <AppLink href={`${basePath}/new`}>Add person</AppLink>}</div>
          </div>}
        </TabPanel>)}
      </Tabs>
    </>}
    <div className="mobile-add"><AppLink href={`${basePath}/new`} leadingIcon={RiAddLine}>Add person</AppLink></div>
  </>;
}
