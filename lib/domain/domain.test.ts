import { describe, expect, it } from "vitest";
import { personInputSchema } from "./validation";
import { findPeople } from "./search";
import { toVCard } from "./export";
import { normalizePhone } from "./phone";
import { summarizePerson, type Person } from "./person";

const sample: Person = { id: "one", name: "Hina Khan", role: "Translator", organization: "", city: "Lahore", phone: null, color: "lavender", favorite: true, tags: ["Urdu"], savedAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", imageKey: null, memories: [{ id: "m1", note: "ہم اردو میں کتابوں کی بات کر رہے تھے", place: "Poetry reading", metOn: "2026-12-01", introducedBy: "Ayesha", introducedById: null, createdAt: "2026-12-01T00:00:00Z" }] };
describe("shared person domain", () => {
  it("normalizes valid phone numbers and rejects reserved demo ranges", () => {
    expect(normalizePhone("+442079460018")).toBe("+442079460018");
    expect(() => normalizePhone("+12025550101")).toThrow();
    expect(() => personInputSchema.parse({ name: "  " })).toThrow();
  });
  it("trims fields and normalizes contact details", () => {
    const result = personInputSchema.parse({ name: "  Hina  ", phone: "+442079460018", memory: " hello " });
    expect(result).toMatchObject({ name: "Hina", phone: "+442079460018", memory: "hello" });
    expect(() => normalizePhone("+12025550101")).toThrow();
    expect(() => personInputSchema.parse({ name: "  " })).toThrow();
  });
  it("rejects impossible meeting dates and preserves valid multilingual notes", () => {
    expect(() => personInputSchema.parse({ name: "Hina", metOn: "2025-02-29" })).toThrow();
    expect(personInputSchema.parse({ name: "Hina", memory: "بات" }).memory).toBe("بات");
  });
  it("searches real notes across encounters and returns only saved people", () => {
    expect(findPeople([summarizePerson(sample)], "اردو", false, "added")).toHaveLength(1);
    expect(findPeople([summarizePerson(sample)], "astronaut", false, "added")).toHaveLength(0);
  });
  it("exports safe contact fields without memory notes", () => {
    const vcard = toVCard(summarizePerson(sample));
    expect(vcard).toContain("FN:Hina Khan");
    expect(vcard).not.toContain("ہم اردو");
  });
});
