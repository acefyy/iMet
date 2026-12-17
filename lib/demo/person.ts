export const badgeColors = ["butter", "pistachio", "peach", "lavender"] as const;
export type BadgeColor = (typeof badgeColors)[number];

export interface DemoPerson {
  id: string;
  name: string;
  role: string;
  city: string;
  place: string;
  introducedBy: string;
  memory: string;
  tags: string[];
  phone: string | null;
  metOn: string | null;
  savedAt: string;
  color: BadgeColor;
  favorite: boolean;
}

export type SortOrder = "added" | "met" | "name";
export type CollectionView = "all" | "favorites";

export function initials(name: string): string {
  return name.trim().split(/\s+/u).slice(0, 2).map((part) => part[0]).join("");
}

export function isFictionalPhone(phone: string | null): phone is string {
  // NANP reserves 555-0100 through 555-0199 for fictional use.
  return phone !== null && /^\+120255501\d{2}$/.test(phone);
}

export function displayPhone(phone: string): string {
  return `+1 (202) 555-${phone.slice(-4)}`;
}

export function displayDate(value: string): string {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}
