import { z } from "zod";
import type { PersonSummary, SortOrder } from "@/lib/domain/person";
import { comparePeople, normalizeText } from "@/lib/domain/search";

// AI interpretation only produces these constrained fields. The records
// themselves are always retrieved and matched locally or on the server.
export const interpretationCriteriaSchema = z.object({
  terms: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  city: z.string().trim().max(80).default(""),
  tag: z.string().trim().max(32).default(""),
  introducedBy: z.string().trim().max(160).default(""),
}).strict();
export type InterpretationCriteria = z.infer<typeof interpretationCriteriaSchema>;

export interface InterpretationReason {
  field: string;
  text: string;
  match: string;
}

export interface InterpretedPerson {
  person: PersonSummary;
  reasons: InterpretationReason[];
}

interface ReasonField {
  label: string;
  values: (person: PersonSummary) => string[];
}

const reasonFields: ReasonField[] = [
  { label: "Name", values: (person) => [person.name] },
  { label: "Role", values: (person) => [person.role] },
  { label: "Organization", values: (person) => [person.organization] },
  { label: "City", values: (person) => [person.city] },
  { label: "Place", values: (person) => person.memories.map((memory) => memory.place) },
  { label: "Introduced by", values: (person) => person.memories.map((memory) => memory.introducedBy) },
  { label: "Memory", values: (person) => person.memories.map((memory) => memory.note) },
  { label: "Tag", values: (person) => person.tags },
  { label: "Number", values: (person) => [person.phone ?? ""] },
];

function searchIndex(value: string, normalizedTerm: string): { index: number; length: number } | null {
  if (!normalizedTerm) return null;
  let normalized = "";
  const positions: number[] = [];
  let offset = 0;
  for (const char of value) {
    const folded = normalizeText(char);
    if (folded) {
      for (const part of folded) { normalized += part; positions.push(offset); }
    } else if (normalized && !normalized.endsWith(" ")) {
      normalized += " ";
      positions.push(offset);
    }
    offset += char.length;
  }
  while (normalized.endsWith(" ")) { normalized = normalized.slice(0, -1); positions.pop(); }
  const at = normalized.indexOf(normalizedTerm);
  if (at === -1) return null;
  const start = positions[at] ?? 0;
  const end = (positions[at + normalizedTerm.length - 1] ?? start) + 1;
  return { index: start, length: Math.max(1, end - start) };
}

function excerpt(value: string, normalizedTerm: string): InterpretationReason | null {
  const found = searchIndex(value, normalizedTerm);
  if (!found) return null;
  const start = Math.max(0, found.index - 32);
  const end = Math.min(value.length, Math.max(found.index + found.length + 64, found.index + 100));
  return {
    field: "",
    text: `${start ? "…" : ""}${value.slice(start, end)}${end < value.length ? "…" : ""}`,
    match: value.slice(found.index, found.index + found.length),
  };
}

function findReason(person: PersonSummary, term: string, preferredLabel?: string): InterpretationReason | null {
  const normalizedTerm = normalizeText(term);
  if (!normalizedTerm) return null;
  for (const field of reasonFields) {
    if (preferredLabel && field.label !== preferredLabel) continue;
    for (const value of field.values(person)) {
      if (!value) continue;
      const reason = excerpt(value, normalizedTerm);
      if (reason) return { ...reason, field: field.label };
    }
  }
  return null;
}

function findCityReason(person: PersonSummary, city: string): InterpretationReason | null {
  const normalizedCity = normalizeText(city);
  if (!normalizedCity) return null;
  const cityReason = excerpt(person.city, normalizedCity);
  if (cityReason) return { ...cityReason, field: "City" };
  for (const memory of person.memories) {
    const placeReason = memory.place ? excerpt(memory.place, normalizedCity) : null;
    if (placeReason) return { ...placeReason, field: "Place" };
  }
  return null;
}

function findTagReason(person: PersonSummary, tag: string): InterpretationReason | null {
  const normalizedTag = normalizeText(tag);
  if (!normalizedTag) return null;
  for (const item of person.tags) {
    const reason = excerpt(item, normalizedTag);
    if (reason) return { ...reason, field: "Tag" };
  }
  return null;
}

function findIntroducerReason(person: PersonSummary, name: string): InterpretationReason | null {
  const normalizedName = normalizeText(name);
  if (!normalizedName) return null;
  for (const memory of person.memories) {
    const reason = memory.introducedBy ? excerpt(memory.introducedBy, normalizedName) : null;
    if (reason) return { ...reason, field: "Introduced by" };
  }
  return null;
}

function dedupe(reasons: InterpretationReason[], limit = 4) {
  const seen = new Set<string>();
  const result: InterpretationReason[] = [];
  for (const reason of reasons) {
    const key = `${reason.field}:${reason.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(reason);
    if (result.length >= limit) break;
  }
  return result;
}

/** Match saved records against the constrained criteria and derive factual reasons from those records. */
export function interpretPeople(
  people: PersonSummary[],
  criteria: InterpretationCriteria,
  options: { favorites?: boolean; city?: string; tag?: string; sort?: SortOrder } = {},
): InterpretedPerson[] {
  const terms = [...new Set(criteria.terms.map(normalizeText).filter(Boolean))];
  const cityCriterion = criteria.city.trim();
  const tagCriterion = criteria.tag.trim();
  const introducerCriterion = criteria.introducedBy.trim();
  if (!terms.length && !cityCriterion && !tagCriterion && !introducerCriterion) return [];

  const filterCity = normalizeText(options.city ?? "");
  const filterTag = normalizeText(options.tag ?? "");
  const matches: InterpretedPerson[] = [];

  for (const person of people) {
    if (options.favorites && !person.favorite) continue;
    if (filterCity && normalizeText(person.city) !== filterCity) continue;
    if (filterTag && !person.tags.some((item) => normalizeText(item) === filterTag)) continue;

    const reasons: InterpretationReason[] = [];
    let matched = true;

    if (cityCriterion) {
      const reason = findCityReason(person, cityCriterion);
      if (!reason) matched = false;
      else reasons.push(reason);
    }
    if (matched && tagCriterion) {
      const reason = findTagReason(person, tagCriterion);
      if (!reason) matched = false;
      else reasons.push(reason);
    }
    if (matched && introducerCriterion) {
      const reason = findIntroducerReason(person, introducerCriterion);
      if (!reason) matched = false;
      else reasons.push(reason);
    }
    if (matched && terms.length) {
      let termMatched = false;
      for (const term of terms) {
        const reason = findReason(person, term);
        if (!reason) continue;
        termMatched = true;
        reasons.push(reason);
      }
      if (!termMatched) matched = false;
    }
    if (!matched) continue;

    // Prefer memory, place, and introduction reasons before identity fields.
    const priority = ["Memory", "Place", "Introduced by", "Role", "Tag", "City", "Organization", "Name", "Number"];
    reasons.sort((a, b) => priority.indexOf(a.field) - priority.indexOf(b.field));
    matches.push({ person, reasons: dedupe(reasons) });
  }

  if (options.sort) matches.sort((a, b) => comparePeople(options.sort!)(a.person, b.person));
  return matches;
}

export function describeCriteria(criteria: InterpretationCriteria): string[] {
  const parts = [...criteria.terms];
  if (criteria.city.trim()) parts.push(criteria.city.trim());
  if (criteria.tag.trim()) parts.push(criteria.tag.trim());
  if (criteria.introducedBy.trim()) parts.push(`introduced by ${criteria.introducedBy.trim()}`);
  return parts;
}
