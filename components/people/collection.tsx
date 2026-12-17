"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RiAddLine, RiSearchLine, RiCloseLine, RiFolderUserLine, RiStarLine } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Tabs, TabList, Tab, TabPanel } from "@/components/base/tabs/tabs";
import { AppButton, AppLink } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { DemoNotice, StorageError } from "@/components/demo/demo-notice";
import { PersonCard } from "@/components/people/person-card";
import { findPeople } from "@/lib/demo/search";
import type { CollectionView, SortOrder } from "@/lib/demo/person";

export function CollectionLoading() {
  return <section className="collection-loading" aria-label="Loading demo"><p role="status" className="result-count">Opening your demo collection…</p><div className="people-grid" aria-hidden>{[0, 1, 2, 3].map((key) => <div key={key} className="loading-card"><span className="loading-avatar" /><span className="loading-line" /><span className="loading-line" /></div>)}</div></section>;
}

export function Collection() {
  const { people, status, query, setQuery, view, setView, sort, setSort } = useDemo();
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [composing, setComposing] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (composing) return;
    const timer = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => window.clearTimeout(timer);
  }, [query, composing]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextView = params.get("view");
    const nextSort = params.get("sort");
    if (nextView === "all" || nextView === "favorites") setView(nextView);
    if (nextSort === "added" || nextSort === "met" || nextSort === "name") setSort(nextSort);
  }, [setView, setSort]);

  function updateOptions(nextView: CollectionView, nextSort: SortOrder) {
    setView(nextView);
    setSort(nextSort);
    const params = new URLSearchParams();
    if (nextView !== "all") params.set("view", nextView);
    if (nextSort !== "added") params.set("sort", nextSort);
    window.history.replaceState(null, "", `/people${params.size ? `?${params}` : ""}`);
  }

  const matches = useMemo(() => findPeople(people, debouncedQuery, view === "favorites", sort), [people, debouncedQuery, view, sort]);
  const searching = query !== debouncedQuery;

  return <>
    <DemoNotice /><StorageError />
    <section className="collection-intro"><div><h1 className="page-heading">Your <span className="marker">people</span></h1><p>A place, a conversation, a familiar face.</p></div><span className="paper-label desktop-only">Your demo collection</span></section>
    {status === "loading" ? <CollectionLoading /> : status === "error" ? <div className="empty-state"><h2>Your demo could not open.</h2><p>Your saved data has not been replaced. Use the options above to try again.</p></div> : <>
      <section className="search-region" aria-label="Search your people">
        <div className="search-box" onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}>
          <Input ref={input} label="Who do you remember?" placeholder="A name, a place, a conversation…" type="search" inputDir="auto" value={query} onChange={setQuery} leadingIcon={RiSearchLine} className="imet-field" fieldClassName="imet-input-shell" maxLength={200} autoComplete="off" trailingAddon={query ? <AppButton iconOnly variant="ghost" leadingIcon={RiCloseLine} aria-label="Clear search" onClick={() => { setQuery(""); input.current?.focus(); }} /> : undefined} />
        </div>
        <div className="search-examples"><span>Try a demo detail:</span>{["Shopify", "Hassan", "Islamabad"].map((example) => <AppButton variant="secondary" className="example-label" key={example} aria-pressed={query === example} onClick={() => { setQuery(example); input.current?.focus(); }}>{example}</AppButton>)}</div>
        <p className="search-help">Searches the words saved in these fictional records. No AI is used.</p>
      </section>
      <Tabs selectedKey={view} onSelectionChange={(key) => { if (key === "all" || key === "favorites") updateOptions(key, sort); }} className="collection-tab-root">
        <div className="collection-toolbar">
          <TabList aria-label="Collection view" className="collection-tabs"><Tab id="all" className="collection-tab" icon={RiFolderUserLine} count={people.length}>All people</Tab><Tab id="favorites" className="collection-tab" icon={RiStarLine} count={people.filter((person) => person.favorite).length}>Favorites</Tab></TabList>
          <div className="collection-sort"><Select label="Sort by" selectedKey={sort} onSelectionChange={(key) => { if (key === "added" || key === "met" || key === "name") updateOptions(view, key); }} className="imet-select" popoverClassName="imet-select-popover"><SelectItem id="added">Recently added</SelectItem><SelectItem id="met">Recently met</SelectItem><SelectItem id="name">Name</SelectItem></Select></div>
        </div>
        {(["all", "favorites"] as const).map((tab) => <TabPanel key={tab} id={tab}>
          <p className="result-count" role="status" aria-live="polite">{searching ? "Searching…" : `${matches.length} ${matches.length === 1 ? "person" : "people"}${debouncedQuery.trim() ? " found" : view === "favorites" ? " in favorites" : " in this collection"}`}</p>
          {matches.length ? <ul className="people-grid" aria-busy={searching}>{matches.map((person) => <PersonCard key={person.id} person={person} query={debouncedQuery} />)}</ul> : <div className="empty-state">
            <h2>{people.length === 0 ? "Remember someone you just met." : debouncedQuery.trim() ? "No one matches this memory yet." : "Your favorites start here."}</h2>
            <p>{people.length === 0 ? "This demo collection is empty. Reset it to bring the fictional people back, or see what is coming next." : debouncedQuery.trim() ? "Try a shorter word, a name, or a place. Your search is still here to edit." : "Use the star on a badge to keep someone easy to find."}</p>
            <div className="action-row">{debouncedQuery.trim() && <AppButton variant="secondary" onClick={() => { setQuery(""); input.current?.focus(); }}>Clear search</AppButton>}{view === "favorites" && <AppButton variant="secondary" onClick={() => updateOptions("all", sort)}>Show all people</AppButton>}{people.length === 0 && <AppLink href="/people/new">Add person</AppLink>}</div>
          </div>}
        </TabPanel>)}
      </Tabs>
    </>}
    <div className="mobile-add"><AppLink href="/people/new" leadingIcon={RiAddLine}>Add person</AppLink></div>
  </>;
}
