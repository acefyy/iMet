import { afterEach, describe, expect, it, vi } from "vitest";
import { createDemoPeople } from "./fixtures";
import { DEMO_STORAGE_KEY, MAX_DEMO_MEMORIES_PER_PERSON, readDemo, writeDemo } from "./storage";

function browserStorage(initial: string | null) {
  let value = initial;
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, next: string) => { value = next; }),
    value: () => value,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("demo storage", () => {
  it("migrates the previous person shape and persists the new version", () => {
    const legacy = {
      id: "legacy-person", name: "Remembered person", role: "Designer", city: "Lahore",
      phone: null, memory: "We talked about bookshops", place: "A cafe", metOn: "2025-02-03",
      introducedBy: "Sam", tags: ["Books"], savedAt: "2025-02-04T12:00:00.000Z",
      color: "butter", favorite: false,
    };
    const storage = browserStorage(JSON.stringify({ version: 1, people: [legacy] }));
    vi.stubGlobal("window", { localStorage: storage });

    const people = readDemo();

    expect(people?.[0]).toMatchObject({
      id: "legacy-person",
      organization: "",
      memory: "We talked about bookshops",
      memories: [{ note: "We talked about bookshops", place: "A cafe", introducedBy: "Sam" }],
    });
    expect(JSON.parse(storage.value() ?? "{}")).toMatchObject({ version: 2 });
  });

  it("round-trips saved records without changing their memories", () => {
    const storage = browserStorage(null);
    vi.stubGlobal("window", { localStorage: storage });
    const [person] = createDemoPeople();

    writeDemo([person]);

    expect(readDemo()).toEqual([person]);
    expect(storage.setItem).toHaveBeenCalledWith(DEMO_STORAGE_KEY, expect.any(String));
  });

  it("rejects records above the per-person memory limit without replacing storage", () => {
    const [person] = createDemoPeople();
    const memory = person.memories[0] ?? { id: "memory", note: "", place: "", metOn: null, introducedBy: "", introducedById: null, createdAt: person.savedAt };
    const raw = JSON.stringify({ version: 2, people: [{ ...person, memories: Array.from({ length: MAX_DEMO_MEMORIES_PER_PERSON + 1 }, (_, index) => ({ ...memory, id: `memory-${index}` })) }] });
    const storage = browserStorage(raw);
    vi.stubGlobal("window", { localStorage: storage });

    expect(() => readDemo()).toThrow("Invalid demo data");
    expect(() => writeDemo([{ ...person, memories: Array.from({ length: MAX_DEMO_MEMORIES_PER_PERSON + 1 }, (_, index) => ({ ...memory, id: `new-memory-${index}` })) }])).toThrow("Invalid demo data");
    expect(storage.value()).toBe(raw);
    expect(storage.setItem).not.toHaveBeenCalled();
  });
  it("rejects malformed collections without replacing them", () => {
    const raw = JSON.stringify({ version: 2, people: [{ id: "bad" }] });
    const storage = browserStorage(raw);
    vi.stubGlobal("window", { localStorage: storage });

    expect(() => readDemo()).toThrow("Invalid demo data");
    expect(storage.value()).toBe(raw);
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
