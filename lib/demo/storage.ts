import { badgeColors, isFictionalPhone, type DemoPerson } from "@/lib/demo/person";

export const DEMO_STORAGE_KEY = "imet:demo:v1";
const SCHEMA_VERSION = 1;

function isPerson(value: unknown): value is DemoPerson {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  const strings = ["id", "name", "role", "city", "place", "introducedBy", "memory", "savedAt"];
  return strings.every((key) => typeof p[key] === "string" && p[key].length <= 4000)
    && typeof p.id === "string" && /^[a-z0-9-]{1,100}$/.test(p.id)
    && typeof p.name === "string" && p.name.trim().length > 0 && p.name.length <= 100
    && typeof p.savedAt === "string" && Number.isFinite(Date.parse(p.savedAt))
    && (p.metOn === null || (typeof p.metOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.metOn) && Number.isFinite(Date.parse(p.metOn))))
    && (p.phone === null || (typeof p.phone === "string" && isFictionalPhone(p.phone)))
    && typeof p.favorite === "boolean"
    && badgeColors.some((color) => color === p.color)
    && Array.isArray(p.tags) && p.tags.length <= 8 && p.tags.every((tag) => typeof tag === "string" && tag.length <= 32);
}

export function readDemo(): DemoPerson[] | null {
  const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
  if (raw === null) return null;
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || !("version" in data) || !("people" in data)
    || data.version !== SCHEMA_VERSION || !Array.isArray(data.people) || data.people.length > 100
    || !data.people.every(isPerson) || new Set(data.people.map((p) => p.id)).size !== data.people.length) {
    throw new Error("Invalid demo data");
  }
  return data.people;
}

export function writeDemo(people: DemoPerson[]): void {
  window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, people }));
}
