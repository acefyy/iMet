import { displayPhone as formatPhone } from "@/lib/domain/phone";
import { badgeColors, displayDate, initials, summarizePerson, type BadgeColor, type Memory, type Person, type PersonSummary, type SortOrder, type CollectionView } from "@/lib/domain/person";

export { badgeColors, displayDate, initials, type BadgeColor, type Memory, type Person, type PersonSummary, type SortOrder, type CollectionView };
export type DemoPerson = PersonSummary;

export function isFictionalPhone(phone: string | null): phone is string {
  return phone !== null && /^\+120255501\d{2}$/.test(phone);
}
export function displayPhone(phone: string): string {
  return formatPhone(phone);
}
export function fromLegacyDemoPerson(value: unknown): DemoPerson {
  if (!value || typeof value !== "object") throw new Error("Invalid saved demo person");
  const old = value as Record<string, unknown>;
  if (typeof old.id !== "string" || typeof old.name !== "string" || typeof old.role !== "string" || typeof old.city !== "string" || typeof old.memory !== "string" || typeof old.place !== "string" || typeof old.introducedBy !== "string" || typeof old.savedAt !== "string" || !Array.isArray(old.tags) || typeof old.color !== "string" || typeof old.favorite !== "boolean") throw new Error("Invalid saved demo person");
  const savedAt = old.savedAt;
  const person: Person = {
    id: old.id, name: old.name, role: old.role, organization: "", city: old.city, phone: typeof old.phone === "string" ? old.phone : null,
    color: old.color as BadgeColor, favorite: old.favorite, tags: old.tags as string[], savedAt,
    updatedAt: savedAt, imageKey: null,
    memories: [{ id: `${old.id}-first-memory`, note: old.memory, place: old.place, metOn: typeof old.metOn === "string" ? old.metOn : null, introducedBy: old.introducedBy, introducedById: null, createdAt: savedAt }],
  };
  return summarizePerson(person);
}
