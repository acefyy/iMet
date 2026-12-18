import type { CollectionView, SortOrder } from "@/lib/demo/person";

export const PEOPLE_PER_PAGE = 12;

export interface CollectionOptions {
  view: CollectionView;
  sort: SortOrder;
  page: number;
}

export interface CollectionSnapshot extends CollectionOptions {
  query: string;
  committedQuery: string;
}

const HISTORY_KEY = "imetCollection";
export const DEFAULT_COLLECTION: CollectionSnapshot = { view: "all", sort: "added", page: 1, query: "", committedQuery: "" };

export function readCollectionOptions(search: string): CollectionOptions {
  const params = new URLSearchParams(search);
  const rawPage = params.get("page") ?? "1";
  const page = /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const sort = params.get("sort");
  return {
    view: params.get("view") === "favorites" ? "favorites" : "all",
    sort: sort === "met" || sort === "name" ? sort : "added",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function collectionHref({ view, sort, page }: CollectionOptions, hash = "", basePath = "/people"): string {
  const params = new URLSearchParams();
  if (view !== "all") params.set("view", view);
  if (sort !== "added") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return `${basePath}${params.size ? `?${params}` : ""}${hash}`;
}

type HistoryState = { [HISTORY_KEY]?: Partial<CollectionSnapshot>; [key: string]: unknown } | null;

export function readHistoryCollection(state: unknown, search: string): CollectionSnapshot {
  const saved = (state as HistoryState)?.[HISTORY_KEY];
  const options = readCollectionOptions(search);
  return {
    ...options,
    query: typeof saved?.query === "string" ? saved.query : "",
    committedQuery: typeof saved?.committedQuery === "string" ? saved.committedQuery : "",
  };
}

/** Preserve Next's router fields and keep search text in history state, never in URLs. */
export function historyStateFor(current: unknown, snapshot: CollectionSnapshot): Record<string, unknown> {
  return { ...(current && typeof current === "object" ? current as Record<string, unknown> : {}), [HISTORY_KEY]: snapshot };
}
