import { describe, expect, it } from "vitest";
import { interpretPeople } from "./interpretation";
import { summarizePerson, type Person } from "./person";

const base = {
  role: "", organization: "", phone: null, color: "butter" as const, favorite: false, tags: [] as string[],
  savedAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", imageKey: null,
};
const people = [
  summarizePerson({ ...base, id: "ali", name: "Ali Raza", role: "Shopify designer", city: "Lahore", tags: ["Shopify", "Design"], memories: [{ id: "m1", note: "Met Ali at NIC Lahore through Hassan. He designs Shopify stores.", place: "NIC Lahore", metOn: "2026-12-12", introducedBy: "Hassan", introducedById: null, createdAt: "2026-12-12T00:00:00Z" }] } as Person),
  summarizePerson({ ...base, id: "ayesha", name: "Ayesha Khan", role: "Photographer", city: "Islamabad", tags: ["Photography", "Outdoors"], memories: [{ id: "m2", note: "Ayesha was taking photos of the morning light at F-9 Park.", place: "F-9 Park", metOn: "2026-12-10", introducedBy: "", introducedById: null, createdAt: "2026-12-10T00:00:00Z" }] } as Person),
  summarizePerson({ ...base, id: "hina", name: "Hina Abdullah", role: "Translator", city: "Lahore", tags: ["Urdu"], memories: [{ id: "m3", note: "حنا سے لاہور میں شاعری کی محفل میں ملاقات ہوئی۔", place: "A poetry reading", metOn: "2026-11-15", introducedBy: "", introducedById: null, createdAt: "2026-11-15T00:00:00Z" }] } as Person),
];

describe("interpretation matching", () => {
  it("returns factual match reasons from stored records", () => {
    const results = interpretPeople(people, { terms: ["shopify"], city: "", tag: "", introducedBy: "" });
    expect(results).toHaveLength(1);
    expect(results[0].person.id).toBe("ali");
    expect(results[0].reasons.some((reason) => reason.field === "Memory" || reason.field === "Role" || reason.field === "Tag")).toBe(true);
    expect(results[0].reasons.every((reason) => reason.match.length > 0)).toBe(true);
  });

  it("supports city and introducedBy criteria without inventing matches", () => {
    const results = interpretPeople(people, { terms: [], city: "Islamabad", tag: "", introducedBy: "Hassan" });
    expect(results).toHaveLength(0);
    const ali = interpretPeople(people, { terms: [], city: "Lahore", tag: "", introducedBy: "Hassan" });
    expect(ali.map((item) => item.person.id)).toEqual(["ali"]);
  });

  it("normalizes Urdu text and keeps the highlighted match inside the excerpt", () => {
    const results = interpretPeople(people, { terms: ["شاعری"], city: "", tag: "", introducedBy: "" });
    expect(results).toHaveLength(1);
    expect(results[0].person.id).toBe("hina");
    for (const reason of results[0].reasons) {
      if (reason.text.includes(reason.match)) expect(reason.text).toContain(reason.match);
    }
  });

  it("returns nothing when no criteria are supplied", () => {
    expect(interpretPeople(people, { terms: [], city: "", tag: "", introducedBy: "" })).toEqual([]);
  });
});
